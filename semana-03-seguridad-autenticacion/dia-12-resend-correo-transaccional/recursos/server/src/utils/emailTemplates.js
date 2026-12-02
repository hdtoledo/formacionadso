/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Plantillas de correo HTML responsivas (verificación y cuenta existente)
 * Archivo: server/src/utils/emailTemplates.js
 * =============================================================================
 *
 * Los clientes de correo (Gmail, Outlook, Apple Mail) NO son navegadores:
 *   - Ignoran muchas reglas de CSS modernas (flex, grid, variables, fuentes web).
 *   - Por eso el diseño usa TABLAS, estilos EN LÍNEA y un ancho máximo fluido.
 * Cada correo lleva una versión HTML y una de TEXTO PLANO: si el HTML falla o el
 * cliente lo bloquea, el usuario aún puede leerlo y los filtros anti-spam
 * suelen desconfiar menos de los correos que incluyen ambas.
 */

// Todo valor que se inserte en el HTML pasa por aquí: sin esto, un texto con
// <script> o comillas rompería el diseño o inyectaría HTML en el correo.
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

// Quita saltos de línea y caracteres de control antes de usar un texto en el asunto
const sanitizeSubjectText = (value) => String(value).replace(/[\r\n\x00-\x1F\x7F]/g, '').trim();

// Solo se permiten enlaces http(s) en los botones del correo (nunca javascript: ni data:)
function assertHttpUrl(rawUrl) {
  const parsed = new URL(String(rawUrl));
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new TypeError('El enlace del correo debe usar protocolo http:// o https://.');
  }
  return parsed.toString();
}

// Contraste medido (WCAG AA exige 4.5:1 en texto normal): blanco sobre azul 13.4:1,
// azul sobre el gris del pie 12.3:1 y gris del pie (#475569) sobre su fondo 6.9:1.
const BRAND_DARK = '#00324D';

/**
 * Estructura común: cabecera, tarjeta con título, texto y botón, y pie.
 * Los textos llegan ya escapados desde las funciones públicas.
 */
function renderLayout({ appName, preheader, title, paragraphsHtml, buttonLabel, buttonUrl, afterButtonHtml, footerHtml }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .card { padding: 24px 18px !important; }
      .button { display: block !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;">
  <!-- Preheader: texto que el cliente muestra junto al asunto en la bandeja -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1f5f9;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
          <tr>
            <td style="background-color:${BRAND_DARK};padding:18px 28px;border-radius:12px 12px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:bold;color:#ffffff;">${appName}</td>
          </tr>
          <tr>
            <td class="card" style="background-color:#ffffff;padding:32px 28px;border-radius:0 0 12px 12px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#0f172a;">
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:${BRAND_DARK};">${title}</h1>
              ${paragraphsHtml}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td style="background-color:${BRAND_DARK};border-radius:8px;">
                    <a class="button" href="${buttonUrl}" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${buttonLabel}</a>
                  </td>
                </tr>
              </table>
              ${afterButtonHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#475569;">${footerHtml}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const paragraph = (html) => `<p style="margin:0 0 14px 0;">${html}</p>`;

/**
 * Correo de verificación: botón con el enlace de activación (/verify-email?token=...).
 */
export function buildVerificationEmail({ appName, verifyUrl, expiresInHours }) {
  const cleanName = sanitizeSubjectText(appName);
  const safeUrl = assertHttpUrl(verifyUrl);
  const name = escapeHtml(cleanName);
  const url = escapeHtml(safeUrl);
  const hours = Number(expiresInHours);
  if (!Number.isFinite(hours) || hours <= 0) throw new RangeError('expiresInHours debe ser un número positivo.');

  const subject = `Confirme su cuenta en ${cleanName}`;

  const html = renderLayout({
    appName: name,
    preheader: `Confirme su correo para activar su cuenta. El enlace vence en ${hours} horas.`,
    title: 'Confirme su correo electrónico',
    paragraphsHtml:
      paragraph('Hola, recibimos una solicitud para crear una cuenta con este correo.') +
      paragraph(`Para activarla, confirme su dirección con el siguiente botón. El enlace vence en <strong>${hours} horas</strong> y solo funciona una vez.`),
    buttonLabel: 'Confirmar mi cuenta',
    buttonUrl: url,
    afterButtonHtml:
      paragraph('Si el botón no funciona, copie y pegue este enlace en su navegador:') +
      `<p style="margin:0 0 14px 0;word-break:break-all;font-size:14px;"><a href="${url}" style="color:${BRAND_DARK};">${url}</a></p>`,
    footerHtml:
      `Si usted no creó esta cuenta, ignore este mensaje: no se activará nada.<br>` +
      `Nunca le pediremos su contraseña por correo.<br><span style="color:${BRAND_DARK};font-weight:bold;">SENA · CADPH Garzón · ADSO</span>`
  });

  const text = [
    'Confirme su correo electrónico',
    '',
    'Hola, recibimos una solicitud para crear una cuenta con este correo.',
    `Para activarla, abra este enlace. Vence en ${hours} horas y solo funciona una vez:`,
    '',
    safeUrl,
    '',
    'Si usted no creó esta cuenta, ignore este mensaje: no se activará nada.',
    'Nunca le pediremos su contraseña por correo.'
  ].join('\n');

  return { subject, html, text };
}

/**
 * Aviso para quien ya tiene una cuenta verificada y alguien intentó registrarse con su correo.
 * No incluye ningún token: no hay nada que activar.
 */
export function buildAccountExistsEmail({ appName, loginUrl }) {
  const cleanName = sanitizeSubjectText(appName);
  const safeUrl = assertHttpUrl(loginUrl);
  const name = escapeHtml(cleanName);
  const url = escapeHtml(safeUrl);

  const subject = `Ya existe una cuenta con este correo en ${cleanName}`;

  const html = renderLayout({
    appName: name,
    preheader: 'Alguien intentó registrarse con su correo, pero usted ya tiene una cuenta.',
    title: 'Usted ya tiene una cuenta',
    paragraphsHtml:
      paragraph('Alguien (quizá usted) intentó registrarse con este correo, pero ya existe una cuenta activa.') +
      paragraph('Si fue usted, inicie sesión con su contraseña de siempre.'),
    buttonLabel: 'Ir a iniciar sesión',
    buttonUrl: url,
    afterButtonHtml: paragraph('Si no reconoce este intento, ignore este mensaje: su cuenta sigue segura y su contraseña no cambió.'),
    footerHtml:
      `Nunca le pediremos su contraseña por correo.<br><span style="color:${BRAND_DARK};font-weight:bold;">SENA · CADPH Garzón · ADSO</span>`
  });

  const text = [
    'Usted ya tiene una cuenta',
    '',
    'Alguien (quizá usted) intentó registrarse con este correo, pero ya existe una cuenta activa.',
    'Si fue usted, inicie sesión con su contraseña de siempre:',
    '',
    safeUrl,
    '',
    'Si no reconoce este intento, ignore este mensaje: su cuenta sigue segura y su contraseña no cambió.'
  ].join('\n');

  return { subject, html, text };
}
