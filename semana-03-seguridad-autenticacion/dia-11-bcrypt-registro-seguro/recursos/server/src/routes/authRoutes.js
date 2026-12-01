/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Rutas de autenticación
 * Archivo: server/src/routes/authRoutes.js
 * =============================================================================
 */

import { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { registerLimiter } from '../middlewares/rateLimiter.js';
import { register } from '../controllers/authController.js';

const router = Router();

// El limitador va ANTES del controlador: si se agotó el cupo, el bcrypt ni se ejecuta
router.post('/register', registerLimiter, asyncHandler(register));

export default router;
