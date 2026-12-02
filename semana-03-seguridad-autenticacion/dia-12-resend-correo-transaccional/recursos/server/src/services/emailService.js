/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Servicio de correo: envío transaccional con Resend
 * Archivo: server/src/services/emailService.js
 * =============================================================================
 *
 * ¿Qué hace Resend por nosotros? Recibe el correo por API (HTTPS), lo firma con
 * DKIM, lo entrega a los servidores del destinatario desde su propia
 * infraestructura de envío y nos deja ver en su panel qué pasó con cada
 * mensaje (entregado, rebotado, marcado como spam).
 *
 * REGLAS DE ORO DE ESTE ARCHIVO
 * 1. El SDK NO lanza excepciones por errores de la API: devuelve { data, error }.
 *    Siempre se revisa `error`.
 * 2. Solo se reintenta lo que puede arreglarse solo (sin respuesta, timeout,
 *    error 5xx o 429 por límite por segundo). Un 4xx de cuota agotada, clave
 *    inválida o remitente no permitido se repetiría igual.
 * 3. Cada correo lleva una clave de idempotencia: si un reintento llega a Resend
 *    cuando el primer envío sí se hizo, NO se manda dos veces.
 * 4. Nada de esto se escribe en los logs: la dirección del destinatario, el token
 *    ni la API key. Un log con esos datos es una fuga de datos personales.
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Resend } from 'resend';
import { config } from '../config/environment.js';
import { VERIFICATION_TOKEN_TTL_MS } from '../utils/tokens.js';
import { buildVerificationEmail, buildAccountExistsEmail } from '../utils/emailTemplates.js';

const resend = new Resend(config.mail.apiKey);

const MAX_ATTEMPTS = 2;       // el intento original + 1 reintento
const RETRY_DELAY_MS = 1000;
const RATE_LIMIT_DELAY_MS = 1000;
const SEND_TIMEOUT_MS = 8000; // un tercero colgado no debe quedar esperando minutos

// statusCode null/undefined = sin respuesta; 5xx = fallo del proveedor;
// 429 rate_limit_exceeded = límite por segundo (no se reintenta cuota diaria/mensual)
const isRetryable = (error) =>
  error.statusCode == null ||
  error.statusCode >= 500 ||
  (error.statusCode === 429 && error.name === 'rate_limit_exceeded');

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Tiempo de espera agotado');
      err.name = 'timeout_error';
      reject(err);
    }, ms);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Envía un correo. Nunca lanza: devuelve { ok, id } o { ok: false, errorName, statusCode }.
 */
async function sendEmail({ to, subject, html, text, category, idempotencyKey }) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let data = null;
    let error = null;

    try {
      ({ data, error } = await withTimeout(
        resend.emails.send(
          {
            from: config.mail.from,
            to: [to],
            subject,
            html,
            text,
            tags: [{ name: 'category', value: category }] // permite filtrar en el panel de Resend
          },
          { idempotencyKey } // misma clave en el reintento: Resend no duplica el envío
        ),
        SEND_TIMEOUT_MS
      ));
    } catch (err) {
      error = { name: err?.name || 'network_error', statusCode: null };
    }

    if (!error && data?.id) return { ok: true, id: data.id, attempts: attempt };

    const normalizedError = error ?? { name: 'empty_response', statusCode: null };
    if (attempt < MAX_ATTEMPTS && isRetryable(normalizedError)) {
      const waitMs = normalizedError.statusCode === 429 ? RATE_LIMIT_DELAY_MS : RETRY_DELAY_MS;
      await sleep(waitMs);
      continue;
    }
    return {
      ok: false,
      errorName: normalizedError.name,
      statusCode: normalizedError.statusCode ?? null,
      attempts: attempt
    };
  }
}

/**
 * Correo con el enlace de activación. El token ORIGINAL viaja solo aquí.
 */
export async function sendVerificationEmail({ to, token, tokenHash }) {
  // URL y searchParams codifican el token: nunca se concatena a mano
  const verifyUrl = new URL('/verify-email', config.clientUrl);
  verifyUrl.searchParams.set('token', token);

  const message = buildVerificationEmail({
    appName: config.mail.appName,
    verifyUrl: verifyUrl.toString(),
    expiresInHours: VERIFICATION_TOKEN_TTL_MS / 3_600_000
  });

  return sendEmail({
    to,
    ...message,
    category: 'verification',
    // Una clave por token: el mismo token siempre produce el mismo correo
    idempotencyKey: `verify-email/${tokenHash.slice(0, 40)}`
  });
}

/**
 * Aviso a quien ya tiene cuenta verificada. Sin token: no hay nada que activar.
 */
export async function sendAccountExistsEmail({ to }) {
  const loginUrl = new URL('/login', config.clientUrl);

  const message = buildAccountExistsEmail({
    appName: config.mail.appName,
    loginUrl: loginUrl.toString()
  });

  return sendEmail({
    to,
    ...message,
    category: 'account-exists',
    // Se genera UNA vez por aviso (fuera del bucle de reintentos): si se generara
    // en cada intento, la clave no serviría para evitar duplicados.
    idempotencyKey: `account-exists/${randomUUID()}`
  });
}

export const EmailService = { sendVerificationEmail, sendAccountExistsEmail };
