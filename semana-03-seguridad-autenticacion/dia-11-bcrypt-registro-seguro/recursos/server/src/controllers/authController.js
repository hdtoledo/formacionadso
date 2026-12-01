/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Controlador de autenticación (capa HTTP)
 * Archivo: server/src/controllers/authController.js
 * =============================================================================
 *
 * El controlador valida la entrada, llama al servicio y arma la respuesta HTTP.
 * Las reglas de negocio viven en services/authService.js.
 */

import { AuthService } from '../services/authService.js';
import { AppError } from '../middlewares/errorHandler.js';
import { isValidEmail, normalizeEmail, passwordProblem } from '../utils/validators.js';

// Mismo mensaje para correo nuevo y correo ya registrado (anti-enumeración):
// si respondiéramos 409 "ya existe", cualquiera podría comprobar qué correos
// tienen cuenta en la plataforma.
const REGISTER_ACCEPTED_MESSAGE =
  'Si el correo puede registrarse, recibirá un enlace de verificación. Revise su bandeja de entrada.';

// POST /api/auth/register   Body: { "email": "...", "password": "..." }
export async function register(req, res) {
  // Solo se leen email y password: un "role": "admin" en el body se ignora
  const { email, password } = req.body ?? {};

  const fieldErrors = {};
  if (!isValidEmail(email)) {
    fieldErrors.email = 'Debe ser un correo válido de máximo 150 caracteres, sin espacios, tildes ni ñ.';
  }
  const passwordError = passwordProblem(password);
  if (passwordError) fieldErrors.password = passwordError;

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Los datos enviados no son válidos.', fieldErrors);
  }

  // Se trabaja con el correo normalizado: el mismo que se validó y el que se guardará
  await AuthService.registerUser({ email: normalizeEmail(email), password });

  // 202 Accepted: la solicitud se aceptó; la cuenta se activa más tarde con el enlace del correo
  res.status(202).json({ success: true, message: REGISTER_ACCEPTED_MESSAGE });
}
