/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Servicio de autenticación: reglas de negocio del registro
 * Archivo: server/src/services/authService.js
 * =============================================================================
 *
 * Capa de SERVICIO: decide QUÉ pasa (hashear, generar token, guardar).
 * No sabe de HTTP (req/res) ni escribe SQL: eso es del controlador y del repositorio.
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { UserRepository } from '../repositories/UserRepository.js';
import { hashPassword } from '../utils/password.js';
import { createVerificationToken } from '../utils/tokens.js';

// Duración mínima del registro. Un correo nuevo hace INSERT + INSERT + COMMIT y uno
// repetido solo un ROLLBACK: unos milisegundos de diferencia que, medidos muchas
// veces, delatarían qué correos existen. Rellenar hasta un mínimo fijo los iguala.
// Debe quedar por encima de lo que tarda el hash (unos cientos de ms con coste 12, según el equipo):
// en un servidor más lento se sube. Si la petición falla (500), no se rellena.
const MIN_RESPONSE_MS = 400;

/**
 * Registra una cuenta pendiente de verificación.
 * No devuelve nada a propósito: el controlador responde igual exista o no el correo.
 */
async function registerUser({ email, password }) {
  const startedAt = performance.now();

  // 1. El hash se calcula SIEMPRE, también si el correo ya existe:
  //    es el trabajo más costoso y ambas ramas deben hacerlo.
  const passwordHash = await hashPassword(password);

  // 2. Token de verificación: a la base de datos solo va su hash.
  //    El token original (propiedad token) se enviará por correo con Resend
  //    en la Sesión 12; hoy no sale del servidor ni se imprime en ningún log.
  const { tokenHash, expiresAt } = createVerificationToken();

  // 3. Usuario pendiente + token en una sola transacción.
  //    Si el correo ya existía, el repositorio devuelve null y no guarda nada.
  await UserRepository.createUserWithVerificationToken({ email, passwordHash, tokenHash, expiresAt });

  // 4. Ambas ramas terminan, como pronto, a los MIN_RESPONSE_MS
  const elapsed = performance.now() - startedAt;
  if (elapsed < MIN_RESPONSE_MS) await sleep(MIN_RESPONSE_MS - elapsed);
}

export const AuthService = { registerUser };
