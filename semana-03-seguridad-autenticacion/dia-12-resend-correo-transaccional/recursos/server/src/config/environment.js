/**
 * =============================================================================
 * SENA CADPH Garzón · Regional Huila
 * Módulo de Configuración de Variables de Entorno (Fail-Fast)
 * Archivo: server/src/config/environment.js  ·  Versión al cierre de la Sesión 12
 * =============================================================================
 */

import dotenv from 'dotenv';
dotenv.config();

// 1. Validación fail-fast: si falta una variable crítica, el servidor NO arranca.
//    Es mejor fallar al iniciar que fallar en plena petición de un usuario.
const REQUIRED_VARS = [
  'PG_HOST', 'PG_DATABASE', 'PG_USER', 'PG_PASSWORD', 'MONGO_URI', 'CLIENT_URL',
  'RESEND_API_KEY', 'MAIL_FROM'
];
const missingVars = REQUIRED_VARS.filter((name) => !process.env[name]);

if (missingVars.length > 0) {
  console.error(`❌ [ADSO CONFIG] Faltan variables en server/.env: ${missingVars.join(', ')}`);
  console.error('   Copie server/.env.example como server/.env y complete los valores.');
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV || 'development';

// 1b. Formato de las variables de correo (Sesión 12). Nunca se imprime el VALOR de
//     la API key: si el mensaje la mostrara, quedaría guardada en los logs.
const configErrors = [];
const resendApiKey = process.env.RESEND_API_KEY.trim();
const mailFrom = process.env.MAIL_FROM.trim();
const rawClientUrl = process.env.CLIENT_URL.trim();

if (!/^re_[A-Za-z0-9_]{10,}$/.test(resendApiKey)) {
  configErrors.push('RESEND_API_KEY debe empezar por "re_" y no tener espacios (cópiela de Resend → API Keys).');
}

// Remitente: "correo@dominio.com" o "Nombre <correo@dominio.com>" (sin caracteres de control)
const MAIL_FROM_REGEX = /^(?:[^\x00-\x1F\x7F<>",:;\\]+\s<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/;
if (!MAIL_FROM_REGEX.test(mailFrom)) {
  configErrors.push('MAIL_FROM debe ser "correo@dominio.com" o "Nombre <correo@dominio.com>".');
}

// CLIENT_URL es origen CORS y base de los enlaces de correo: solo origen http(s) sin ruta ni credenciales
let clientOrigin = '';
try {
  const parsedUrl = new URL(rawClientUrl);
  const validProtocol = nodeEnv === 'production'
    ? parsedUrl.protocol === 'https:'
    : parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
  const cleanOrigin = !parsedUrl.username && !parsedUrl.password &&
    parsedUrl.pathname === '/' && !parsedUrl.search && !parsedUrl.hash;
  if (!validProtocol || !cleanOrigin) throw new Error('url');
  clientOrigin = parsedUrl.origin;
} catch {
  configErrors.push(
    nodeEnv === 'production'
      ? 'CLIENT_URL en producción debe ser un origen https:// sin ruta ni credenciales.'
      : 'CLIENT_URL debe ser un origen http:// o https:// válido sin ruta (ej. http://localhost:5173).'
  );
}

if (configErrors.length > 0) {
  configErrors.forEach((message) => console.error(`❌ [ADSO CONFIG] ${message}`));
  process.exit(1);
}

// 2. Conversión segura de texto a número (process.env siempre entrega strings)
const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

// 3. Objeto de configuración único e inmutable para toda la aplicación
export const config = Object.freeze({
  port: toInt(process.env.PORT, 3000),
  nodeEnv,
  isProduction: nodeEnv === 'production',

  // Sesión 11: las rutas /api/dev/* (sin autenticación) solo existen si se piden
  // EXPLÍCITAMENTE: NODE_ENV=development escrito en .env (no el valor por defecto)
  // y ENABLE_DEV_ROUTES=true. Si falta cualquiera de las dos, quedan apagadas.
  enableDevRoutes: process.env.NODE_ENV === 'development' && process.env.ENABLE_DEV_ROUTES === 'true',

  // Único origen autorizado por CORS (el frontend React de la Semana 4)
  clientUrl: clientOrigin,

  // Sesión 12: correo transaccional con Resend
  mail: {
    apiKey: resendApiKey,
    from: mailFrom,
    appName: 'Plataforma ADSO'
  },

  // PostgreSQL Pool Config
  postgres: {
    host: process.env.PG_HOST,
    port: toInt(process.env.PG_PORT, 5432),
    database: process.env.PG_DATABASE,
    user: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    max: toInt(process.env.PG_MAX_POOL, 10),                 // Máximo de conexiones físicas abiertas
    idleTimeoutMillis: toInt(process.env.PG_IDLE_TIMEOUT, 30000), // Cierra conexiones ociosas tras 30 s
    connectionTimeoutMillis: 5000,                           // No esperar eternamente por una conexión libre
    statement_timeout: 5000,                                 // Ninguna consulta puede tardar más de 5 s
    idle_in_transaction_session_timeout: 10000               // Una transacción abierta y ociosa se corta a los 10 s
  },

  // MongoDB Atlas Config
  mongo: {
    uri: process.env.MONGO_URI
  }
});
