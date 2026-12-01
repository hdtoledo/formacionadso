-- ==============================================================================
-- SENA CADPH Garzón · Regional Huila · ADSO
-- Sesión 11 · Reinicio de las pruebas de registro (SOLO desarrollo)
-- Archivo: database/seeds/99_reset_pruebas_sesion_11.sql
-- ==============================================================================
-- Borra las cuentas que crea la colección Bruno de esta sesión para poder
-- repetir las pruebas desde cero. Sus tokens se borran solos gracias a
-- ON DELETE CASCADE de fk_tokens_user (Sesión 06).
--
-- Ejecución (psql):  \i database/seeds/99_reset_pruebas_sesion_11.sql
-- ==============================================================================

DELETE FROM users
 WHERE email LIKE '%.s11@example.com';

-- Verificación: debe devolver 0
SELECT COUNT(*) AS cuentas_de_prueba
  FROM users
 WHERE email LIKE '%.s11@example.com';
