/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Primer correo con el SDK de Resend (prueba de la API key y del remitente)
 * Archivo: server/scripts/send-test-email.js
 * =============================================================================
 *
 * Uso (desde la carpeta server):
 *   npm run mail:test                          → envía a delivered@resend.dev
 *   npm run mail:test -- usted@correo.com      → envía a esa dirección
 *
 * delivered@resend.dev es una dirección de PRUEBA de Resend: simula una entrega
 * correcta sin enviar nada a una persona real. Cuenta contra la cuota diaria.
 */

import 'dotenv/config';
import { Resend } from 'resend';

const apiKey = process.env.RESEND_API_KEY?.trim();
const mailFrom = process.env.MAIL_FROM?.trim();
if (!apiKey || !mailFrom) {
  console.error('Faltan RESEND_API_KEY o MAIL_FROM en server/.env');
  process.exit(1);
}
if (!/^re_[A-Za-z0-9_]{10,}$/.test(apiKey)) {
  console.error('RESEND_API_KEY debe empezar por "re_" y no tener espacios.');
  process.exit(1);
}

const to = process.argv[2]?.trim() || 'delivered@resend.dev';
if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(to)) {
  console.error('El destinatario debe ser una dirección de correo válida.');
  process.exit(1);
}
const resend = new Resend(apiKey);

// El SDK NO lanza excepciones por errores de la API: devuelve { data, error }.
let data;
let error;
try {
  ({ data, error } = await resend.emails.send({
    from: mailFrom,
    to: [to],
    subject: 'Mi primer correo con Resend',
    html: '<p>Hola desde <strong>Plataforma ADSO</strong>. Si lee esto, la API key funciona.</p>',
    text: 'Hola desde Plataforma ADSO. Si lee esto, la API key funciona.'
  }));
} catch (err) {
  console.error(`No se pudo contactar con Resend: ${err?.name || 'Error'}`);
  process.exit(1);
}

if (error || !data?.id) {
  // Aquí SÍ se muestra el detalle: es una herramienta para el desarrollador, no una respuesta de la API
  console.error(`Resend rechazó el envío (HTTP ${error?.statusCode ?? 'sin respuesta'}): ${error?.name ?? 'empty_response'}`);
  if (error?.message) console.error(error.message);
  process.exit(1);
}

console.log(`Correo aceptado por Resend. id: ${data.id}`);
console.log('Revise su estado en https://resend.com/emails (Delivered, Bounced...).');
