/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Vista previa de las plantillas de correo en el navegador (sin enviar nada)
 * Archivo: server/scripts/preview-emails.js
 * =============================================================================
 *
 * Diseñar un correo enviándolo cada vez es lento y gasta cuota. Este script
 * genera los HTML con datos de ejemplo en una carpeta temporal (fuera del
 * repositorio) para abrirlos con el navegador.
 *
 * Uso (desde la carpeta server):  npm run mail:preview
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildVerificationEmail, buildAccountExistsEmail } from '../src/utils/emailTemplates.js';

const outDir = mkdtempSync(path.join(tmpdir(), 'adso-mail-preview-'));

const previews = {
  'verificacion.html': buildVerificationEmail({
    appName: 'Plataforma ADSO',
    verifyUrl: 'http://localhost:5173/verify-email?token=TOKEN_DE_EJEMPLO_NO_ES_REAL',
    expiresInHours: 24
  }),
  'cuenta-existente.html': buildAccountExistsEmail({
    appName: 'Plataforma ADSO',
    loginUrl: 'http://localhost:5173/login'
  })
};

for (const [fileName, { subject, html }] of Object.entries(previews)) {
  const filePath = path.join(outDir, fileName);
  writeFileSync(filePath, html, 'utf8');
  console.log(`${subject}\n  Invoke-Item "${filePath}"\n`);
}
