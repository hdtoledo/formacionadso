/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Servicio de autenticación: reglas de negocio del registro
 * Archivo: server/src/services/authService.js  ·  Versión al cierre de la Sesión 12
 * =============================================================================
 *
 * Capa de SERVICIO: decide QUÉ pasa (hashear, generar token, guardar, avisar).
 * No sabe de HTTP (req/res) ni escribe SQL: eso es del controlador y del repositorio.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { UserRepository } from '../repositories/UserRepository.js';
import { EmailService } from './emailService.js';
import { hashPassword } from '../utils/password.js';
import { createVerificationToken } from '../utils/tokens.js';
import { createCooldown } from '../utils/cooldown.js';
import { normalizeEmail } from '../utils/validators.js';

// Duración mínima del registro. Cada resultado (cuenta nueva, repetida, verificada...)
// hace un trabajo distinto en la base de datos: unos milisegundos de diferencia que,
// medidos muchas veces, delatarían qué correos existen. Rellenar hasta un mínimo fijo
// los iguala. Debe quedar por encima de lo que tarda el hash (unos cientos de ms con
// coste 12, según el equipo): en un servidor más lento se sube.
const MIN_RESPONSE_MS = 400;

// Como máximo un aviso de "ya tiene cuenta" por correo cada 15 minutos, venga de
// la IP que venga: sin esto, cualquiera podría llenar la bandeja de otra persona.
const accountExistsNotices = createCooldown({ windowMs: 15 * 60 * 1000 });

/**
 * Registra una cuenta pendiente de verificación.
 * No devuelve nada a propósito: el controlador responde igual pase lo que pase.
 */
async function registerUser({ email, password }) {
  const startedAt = performance.now();
  const normalizedEmail = normalizeEmail(email);

  try {
    // 1. El hash se calcula SIEMPRE, también si el correo ya existe:
    //    es el trabajo más costoso y todos los resultados deben hacerlo.
    const passwordHash = await hashPassword(password);

    // 2. Token de verificación: a la base de datos solo va su hash.
    //    El token original (propiedad token) solo sale del servidor dentro del correo.
    const { token, tokenHash, expiresAt } = createVerificationToken();

    // 3. La transacción decide el resultado (cuenta nueva, renovada, repetida o verificada).
    //    Termina ANTES de hablar con Resend: nunca se llama a un tercero con la
    //    transacción abierta.
    const { outcome } = await UserRepository.registerPendingUser({
      email: normalizedEmail,
      passwordHash,
      tokenHash,
      expiresAt
    });

    // 4. El correo se envía en segundo plano. Si se esperara aquí, la respuesta tardaría
    //    distinto según el resultado (con correo o sin él) y se podría averiguar si el
    //    correo existe. Además, una caída de Resend no debe romper el registro.
    sendMailInBackground({ outcome, email: normalizedEmail, token, tokenHash });
  } finally {
    // 5. Todos los resultados (también un error) terminan, como pronto, a los MIN_RESPONSE_MS
    const elapsed = performance.now() - startedAt;
    if (elapsed < MIN_RESPONSE_MS) await sleep(MIN_RESPONSE_MS - elapsed);
  }
}

/**
 * Decide qué correo corresponde al resultado y lo manda sin hacer esperar a nadie.
 */
function sendMailInBackground({ outcome, email, token, tokenHash }) {
  let category;
  let send;

  if (outcome === 'CREATED' || outcome === 'REFRESHED') {
    category = 'verification';
    send = () => EmailService.sendVerificationEmail({ to: email, token, tokenHash });
  } else if (outcome === 'ALREADY_VERIFIED' && accountExistsNotices.tryAcquire(email)) {
    category = 'account-exists';
    send = () => EmailService.sendAccountExistsEmail({ to: email });
  } else {
    return; // COOLDOWN, UNAVAILABLE o aviso ya enviado hace poco: no se manda nada
  }

  // setImmediate: el envío empieza en el siguiente ciclo, sin bloquear la respuesta.
  // El log NO incluye el correo, el token ni la API key (datos personales y secretos).
  setImmediate(() => {
    send()
      .then((result) => {
        if (result.ok) {
          console.info(`[mail] ${category} enviado (id ${result.id})`);
        } else {
          console.error(`[mail] ${category} NO enviado: ${result.errorName} (HTTP ${result.statusCode ?? 'sin respuesta'}, intentos ${result.attempts})`);
        }
      })
      .catch((err) => console.error(`[mail] ${category} NO enviado: ${err?.name || 'error inesperado'}`));
  });
}

export const AuthService = { registerUser };
