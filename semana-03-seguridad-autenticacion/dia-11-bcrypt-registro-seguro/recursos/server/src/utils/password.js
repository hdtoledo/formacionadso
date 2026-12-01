/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Hash de contraseñas con bcrypt (función unidireccional con sal y coste)
 * Archivo: server/src/utils/password.js
 * =============================================================================
 *
 * REGLAS DE ORO DE ESTE ARCHIVO
 * 1. La contraseña en texto plano NUNCA se guarda, ni se imprime en logs.
 * 2. bcrypt genera una sal aleatoria por contraseña y la guarda dentro del hash.
 * 3. El coste (salt rounds) hace lento cada intento: barato para un login,
 *    carísimo para quien prueba millones de contraseñas robadas.
 */

import bcrypt from 'bcryptjs';

// Coste 12 = 2^12 iteraciones (unos cientos de milisegundos por hash, según el equipo).
// Subirlo en 1 duplica el tiempo: se ajusta según el servidor, nunca por debajo de 12.
export const SALT_ROUNDS = 12;

// Una "é" puede escribirse como 1 carácter (Windows) o como "e" + tilde (macOS, iOS):
// se ven iguales pero son bytes distintos. NFC las unifica antes de hashear y de
// comparar, para que la misma contraseña funcione desde cualquier dispositivo.
const toNfc = (plainPassword) => plainPassword.normalize('NFC');

/**
 * Convierte la contraseña en un hash bcrypt de 60 caracteres ($2b$12$...).
 */
export async function hashPassword(plainPassword) {
  return bcrypt.hash(toNfc(plainPassword), SALT_ROUNDS);
}

/**
 * Compara una contraseña con un hash guardado (se usa en el login de la Sesión 14).
 * bcrypt extrae la sal del propio hash y compara en tiempo constante.
 */
export async function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(toNfc(plainPassword), passwordHash);
}
