/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Validadores de entrada reutilizables
 * Archivo: server/src/utils/validators.js  ·  Versión al cierre de la Sesión 11
 * =============================================================================
 *
 * Validamos en el servidor ANTES de llegar a la base de datos. En la Semana 7
 * estos validadores se reemplazan por esquemas Zod.
 */

import { AppError } from '../middlewares/errorHandler.js';

// Sesión 11: además de espacios y @, se excluyen los caracteres de control
// (\u0000-\u001F, \u007F: PostgreSQL rechaza el byte nulo) y < > " (el correo
// se mostrará dentro de la plantilla HTML del correo de la Sesión 12).
const EMAIL_REGEX = /^[^\s@<>"\u0000-\u001F\u007F]+@[^\s@<>"\u0000-\u001F\u007F]+\.[^\s@<>"\u0000-\u001F\u007F]{2,}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OBJECT_ID_REGEX = /^[0-9a-f]{24}$/i;

// Forma única del correo: sin espacios, Unicode NFC (una "é" escrita en macOS y
// en Windows queda igual) y en minúsculas, como exige chk_users_email_lower.
export const normalizeEmail = (value) => value.trim().normalize('NFC').toLowerCase();

// Solo caracteres ASCII visibles (del ! al ~). Con ASCII, toLowerCase() de JavaScript
// y LOWER() de PostgreSQL (chk_users_email_lower) dan siempre el mismo resultado.
const PRINTABLE_ASCII = /^[\x21-\x7E]+$/;

// Texto, máximo 150 caracteres (VARCHAR(150) de la tabla users) y formato de correo.
// Se mide el correo YA normalizado: es el que se guarda en la base de datos.
export const isValidEmail = (value) => {
  if (typeof value !== 'string') return false;
  const email = normalizeEmail(value);
  return email.length <= 150 && PRINTABLE_ASCII.test(email) && EMAIL_REGEX.test(email);
};

// Un id inválido se rechaza con 400 aquí; si llegara a PostgreSQL provocaría el error 22P02 (500)
export const isUuid = (value) => typeof value === 'string' && UUID_REGEX.test(value);

// ObjectId de MongoDB: exactamente 24 caracteres hexadecimales.
// (mongoose.isValidObjectId también acepta cualquier texto de 12 caracteres, por eso usamos regex)
export const isObjectId = (value) => typeof value === 'string' && OBJECT_ID_REGEX.test(value);

/**
 * Límite de resultados para listados: entero entre 1 y max.
 * Ningún listado devuelve la colección completa: sin tope, una petición podría traer millones de documentos.
 */
export function parseLimit(value, { defaultLimit = 20, max = 50 } = {}) {
  if (value === undefined) return defaultLimit;
  const limit = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > max) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Los datos enviados no son válidos.', {
      limit: `Debe ser un número entero entre 1 y ${max}.`
    });
  }
  return limit;
}

// Contraseña (Sesión 11). bcrypt solo usa los primeros 72 BYTES: lo que pase de
// ahí se ignora en silencio. Por eso se mide en bytes UTF-8 (una tilde ocupa 2)
// y se rechaza lo que exceda, en lugar de cortarlo sin avisar al usuario.
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

/**
 * Devuelve el motivo por el que la contraseña no es válida, o null si es válida.
 */
export function passwordProblem(value) {
  if (typeof value !== 'string') return 'Debe ser un texto.';
  const password = value.normalize('NFC'); // Se mide igual que la hashea password.js
  if (password.length < PASSWORD_MIN_LENGTH) return `Debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) return `Debe ocupar como máximo ${PASSWORD_MAX_BYTES} bytes (unos 72 caracteres sin tildes).`;
  if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(password) || !/\d/.test(password)) return 'Debe combinar letras y números.';
  return null;
}
