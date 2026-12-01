/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Tokens criptográficos de un solo uso (verificación de correo)
 * Archivo: server/src/utils/tokens.js
 * =============================================================================
 *
 * El token ORIGINAL viaja solo en el enlace del correo (Sesión 12).
 * En la base de datos se guarda únicamente su hash SHA-256: si alguien roba
 * la tabla verification_tokens, no puede activar cuentas con lo que encuentre.
 */

import { randomBytes, createHash } from 'node:crypto';

// 24 horas: el usuario puede no abrir el correo enseguida.
// (La recuperación de contraseña usará una vigencia mucho más corta.)
export const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * SHA-256 en hexadecimal: siempre 64 caracteres (columna token_hash CHAR(64)).
 * Aquí basta SHA-256 (rápido) porque el token ya es aleatorio de 256 bits:
 * no se puede adivinar probando, a diferencia de una contraseña humana.
 */
export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Genera un token aleatorio de 32 bytes (256 bits) apto para una URL,
 * su hash para la base de datos y su fecha de caducidad.
 */
export function createVerificationToken() {
  const token = randomBytes(32).toString('base64url'); // 43 caracteres sin + / =
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS)
  };
}
