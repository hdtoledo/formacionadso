-- ==============================================================================
-- SENA CADPH Garzón · Regional Huila · ADSO
-- Sesión 12 · Reinicio de las pruebas de correo (SOLO desarrollo)
-- Archivo: database/seeds/99_reset_pruebas_sesion_12.sql
-- ==============================================================================
-- 1. Borra las cuentas de prueba de esta sesión (sus tokens se borran solos por
--    ON DELETE CASCADE de fk_tokens_user, Sesión 06).
-- 2. Vuelve a crear UNA cuenta ya verificada para probar el aviso "ya tiene cuenta".
--
-- Las direcciones usan el dominio resend.dev: son direcciones de PRUEBA de Resend
-- (delivered@resend.dev admite etiquetas con "+"). Nunca se envía un correo real
-- a una persona durante las pruebas.
--
-- La contraseña de la cuenta de prueba es Verificada2026* y el hash es un bcrypt
-- real de coste 12: es una semilla de desarrollo, jamás se usa en producción.
--
-- Ejecución (psql):  \i database/seeds/99_reset_pruebas_sesion_12.sql
-- ==============================================================================

BEGIN;

DELETE FROM users
 WHERE email LIKE '%.s12@resend.dev';

INSERT INTO users (email, password_hash, is_verified)
VALUES ('delivered+verificada.s12@resend.dev',
        '$2b$12$5NfTedp3b1kuqLz4t5vkH.9xQEsjHfZO1f7fjYezLUjmF1Bpl6hY6',
        TRUE);

COMMIT;

-- Verificación: debe devolver 1 fila, verificada y sin tokens
SELECT email, is_verified,
       (SELECT COUNT(*) FROM verification_tokens t WHERE t.user_id = u.id) AS tokens
  FROM users u
 WHERE email LIKE '%.s12@resend.dev';
