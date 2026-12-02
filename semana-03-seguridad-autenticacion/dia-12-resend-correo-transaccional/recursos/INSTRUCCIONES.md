# Guía de Montaje en Aula · Sesión 12: Correo Transaccional con Resend
**Centro Agroempresarial y Desarrollo Pecuario del Huila (CADPH) · Regional Huila**  
**Programa:** Análisis y Desarrollo de Software (ADSO) — Desarrollo Web Full Stack MERN

---

## Objetivo de la Sesión
Conectar `POST /api/auth/register` con el SDK de **Resend** para enviar correos transaccionales reales: plantillas HTML responsivas (con respaldo en texto plano y escape HTML), claves de idempotencia, timeout, reintento selectivo, enfriamiento por destinatario y envío **en segundo plano** fuera de la transacción de PostgreSQL para mantener intacta la respuesta `202 Accepted` anti-enumeración.

**Requisitos:** Sesión 11 cerrada (`POST /api/auth/register` con bcrypt y tokens SHA-256), **Node.js 20 o superior** y una cuenta gratuita en [resend.com](https://resend.com) con una API key de permiso **Sending access**.

Alcance de hoy: el enlace `<CLIENT_URL>/verify-email?token=...` ya sale por correo y al correo verificado se le envía un aviso. El endpoint que recibe ese token y activa la cuenta llega en la Sesión 13.

---

## 0. Preparación

Se trabaja con **dos terminales, ambas en la carpeta `server`** (salvo `psql`, el reinicio de pruebas y el commit del Hito 6, que se ejecutan desde la raíz del proyecto).

```powershell
# Terminal 2 · carpeta server
node -v                                                         # v20.x o superior
(Invoke-RestMethod http://localhost:3000/api/health).services   # postgres y mongodb → healthy
```

**Dependencia nueva** (Terminal 2, carpeta `server`):

```powershell
npm install resend@^6.41.0
npm ls resend --depth=0
```

**Scripts y requisitos en `server/package.json`:** agregue `"engines": { "node": ">=20" }` y los scripts:

```json
"mail:test": "node scripts/send-test-email.js",
"mail:preview": "node scripts/preview-emails.js"
```

**Variables de entorno.** Cree su API key en `resend.com` → **API Keys → Create API Key** con permiso **Sending access** (solo se muestra una vez). Agregue estas líneas a `server/.env` (y el marcador de posición a `server/.env.example`):

```text
RESEND_API_KEY=<su_api_key_que_empieza_por_re_>
MAIL_FROM=ADSO SENA <onboarding@resend.dev>
```

Nunca escriba la clave real en `.env.example` ni suba `server/.env` a GitHub.

> **Sobre `onboarding@resend.dev`:** sirve solo para pruebas en desarrollo. Esta guía no comprobó a qué destinatarios reales deja enviar sin dominio propio: compruébelo en su cuenta (`npm run mail:test` mostrará el rechazo si lo hay). En las pruebas de hoy usamos las direcciones de prueba de Resend (`delivered@resend.dev`, `bounced@resend.dev`, etc.); para enviar a usuarios reales en producción se verifica un dominio propio en Resend.

---

## 1. Archivos de la sesión

```text
database/seeds/99_reset_pruebas_sesion_12.sql     (Hito 6: CREAR)
server/
├── package.json                                  (Hito 1: MODIFICAR · resend + scripts)
├── .env.example                                  (Hito 1: MODIFICAR · RESEND_API_KEY, MAIL_FROM)
├── bruno-correo/                                 (Hito 6: 4 peticiones)
├── scripts/                                      (carpeta nueva)
│   ├── send-test-email.js                        (Hito 1: CREAR)
│   └── preview-emails.js                         (Hito 2: CREAR)
└── src/
    ├── config/environment.js                     (Hito 1: MODIFICAR)
    ├── repositories/UserRepository.js            (Hito 4: MODIFICAR)
    ├── services/emailService.js                  (Hito 3: CREAR)
    ├── services/authService.js                   (Hito 5: MODIFICAR)
    └── utils/
        ├── emailTemplates.js                     (Hito 2: CREAR)
        └── cooldown.js                           (Hito 4: CREAR)
```

---

## 2. Conceptos clave

| Concepto | Idea central |
|---|---|
| Transaccional vs marketing | 1 a 1 disparado por una acción del usuario (registro, factura, alerta) frente a campañas masivas. |
| API HTTPS vs SMTP propio | Un único `POST /emails` por puerto 443 delega firma DKIM, reputación de IPs y métricas de entrega a Resend. |
| SPF · DKIM · DMARC | SPF lista IPs autorizadas, DKIM firma el mensaje para probar integridad y DMARC define qué hacer si fallan. |
| Clave de idempotencia | Generada una vez fuera del bucle de reintentos: si un reintento llega cuando el primero ya salió, Resend no duplica el correo. |
| Fuera de la transacción | Nunca se llama a un tercero con la transacción abierta; el correo sale en segundo plano con `setImmediate` tras el `COMMIT`. |
| Límite por destinatario | 60 s para reemitir token a una cuenta pendiente (`COOLDOWN`) y 15 min para avisos a cuentas ya verificadas (`cooldown.js`). |

---

## 3. Hitos paso a Paso

Todos los comandos de los Hitos 1 a 5 se ejecutan en la **Terminal 2, carpeta `server`**.

### Hito 1 · Configuración fail-fast y primer correo (`environment.js`, `.env.example`, `scripts/send-test-email.js`)

1. Actualice `server/.env.example` (`ENABLE_DEV_ROUTES=false` por defecto, más `RESEND_API_KEY` y `MAIL_FROM`) y copie las dos variables nuevas con su clave real a `server/.env`.
2. Actualice `server/src/config/environment.js` para validar formato de `RESEND_API_KEY`, `MAIL_FROM` y `CLIENT_URL` (solo origen limpio; `https://` obligatorio en producción) y exponer `config.mail`.
3. Cree `server/scripts/send-test-email.js` y pruebe su primer envío a `delivered@resend.dev`.

```powershell
New-Item -ItemType Directory -Force scripts
node --input-type=module -e "const { config } = await import('./src/config/environment.js'); console.log(config.clientUrl, config.mail.from, config.mail.apiKey.startsWith('re_'));"
# → http://localhost:5173 ADSO SENA <onboarding@resend.dev> true
npm run mail:test
# → Correo aceptado por Resend. id: ... (compruebe estado Delivered en https://resend.com/emails)
git add package.json package-lock.json .env.example src/config/environment.js scripts/send-test-email.js ; git commit -m "feat(mail): configuracion de resend y script de primer correo"
```

### Hito 2 · Plantillas HTML responsivas y vista previa (`src/utils/emailTemplates.js`, `scripts/preview-emails.js`)

Cree las plantillas `buildVerificationEmail` y `buildAccountExistsEmail` (tablas con `role="presentation"`, estilos en línea, texto plano, `escapeHtml`, saneamiento del asunto y validación `http(s):` en enlaces) y el script de vista previa en carpeta temporal única.

```powershell
npm run mail:preview
# Ejecute el comando Invoke-Item "..." que muestra la consola para revisar ambas plantillas en el navegador
git add src/utils/emailTemplates.js scripts/preview-emails.js ; git commit -m "feat(mail): plantillas html responsivas y vista previa local"
```

### Hito 3 · Servicio de correo (`src/services/emailService.js`)

Cree `emailService.js` con el SDK de Resend: contrato "nunca lanza", timeout de 8 s por intento con `.unref()`, reintento selectivo (sin respuesta, timeout, 5xx o `429 rate_limit_exceeded`; nunca 4xx de cuota o credenciales) y claves de idempotencia generadas fuera del bucle (`verify-email/<tokenHash>` y `account-exists/<uuid>`).

```powershell
node --input-type=module -e "const { EmailService } = await import('./src/services/emailService.js'); console.log(Object.keys(EmailService));"
# → [ 'sendVerificationEmail', 'sendAccountExistsEmail' ]
git add src/services/emailService.js ; git commit -m "feat(mail): servicio resend con idempotencia, timeout y reintento"
```

### Hito 4 · Enfriamiento por destinatario y repositorio (`src/utils/cooldown.js`, `src/repositories/UserRepository.js`)

1. Cree `src/utils/cooldown.js` (`createCooldown({ windowMs, maxEntries })` con purga de vencidos antes de expulsar entradas vigentes).
2. En `src/repositories/UserRepository.js`, sustituya `createUserWithVerificationToken` por `registerPendingUser` con los 5 resultados (`CREATED`, `REFRESHED`, `COOLDOWN`, `ALREADY_VERIFIED`, `UNAVAILABLE`) y `SELECT ... FOR UPDATE`. Actualice el objeto `export const UserRepository`.

```powershell
node --input-type=module -e "const { createCooldown } = await import('./src/utils/cooldown.js'); const c = createCooldown({ windowMs: 1000 }); console.log(c.tryAcquire('a@b.co'), c.tryAcquire('a@b.co'));"
# → true false
node --input-type=module -e "const { UserRepository } = await import('./src/repositories/UserRepository.js'); console.log(Object.keys(UserRepository)); process.exit(0);"
# → [ 'createUser', 'registerPendingUser', 'findByEmail', 'findById', 'verifyUser' ]
git add src/utils/cooldown.js src/repositories/UserRepository.js ; git commit -m "feat(users): enfriamiento por destinatario y registerPendingUser"
```

### Hito 5 · Envío en segundo plano (`src/services/authService.js`)

Actualice `authService.js`: normalice el correo al inicio de `registerUser`, llame a `UserRepository.registerPendingUser`, dispare `sendMailInBackground` con `setImmediate` sin `await`, aplique `accountExistsNotices` (1 aviso cada 15 min por correo) y registre en consola solo categoría e `id`/error (cero PII).

```powershell
node --check src/services/authService.js
# Terminal 1: Ctrl+C y vuelva a ejecutar npm run dev para cargar las variables de .env
git add src/services/authService.js ; git commit -m "feat(auth): envio de verificacion y aviso en segundo plano"
```

**Errores frecuentes**

| Mensaje o síntoma | Causa |
|---|---|
| `Faltan variables en server/.env: RESEND_API_KEY, MAIL_FROM` | Agregó las variables a `.env.example` pero olvidó copiarlas a `server/.env`. |
| `RESEND_API_KEY debe empezar por "re_"` | Quedó el marcador `<su_api_key...>` o un espacio/salto de línea en `.env`. |
| Editó `.env` pero el servidor sigue fallando | `node --watch` no vigila `.env`: detenga con `Ctrl+C` y reinicie `npm run dev`. |
| `HTTP 401` o `403` en `npm run mail:test` | Clave revocada, mal copiada o sin permiso *Sending access*. |
| El caso 03 de Bruno no imprime `[mail] account-exists` | No ejecutó `99_reset_pruebas_sesion_12.sql` antes, o no reinició el servidor tras una corrida previa (cooldown de 15 min en memoria). |
| `429 TOO_MANY_REQUESTS` al repetir Bruno | El contador de `registerLimiter` vive en memoria: reinicie `npm run dev`. |

---

## 4. Hito 6 · Pruebas con Bruno, Resend y PostgreSQL

### 4.1 Crear la semilla de reinicio (carpeta raíz)

Cree `database/seeds/99_reset_pruebas_sesion_12.sql` (borra `*.s12@resend.dev` y crea la cuenta verificada `delivered+verificada.s12@resend.dev` en una transacción `BEGIN/COMMIT`) y ejecútela:

```powershell
# Carpeta raíz del proyecto
psql -U postgres -d adso_auth_db -f database/seeds/99_reset_pruebas_sesion_12.sql
# → 1 fila: delivered+verificada.s12@resend.dev · is_verified = t · tokens = 0
```

Luego reinicie el servidor en la Terminal 1 (`Ctrl+C` y `npm run dev`).

### 4.2 Crear la colección Bruno

1. Bruno → **Create Collection**. *Name:* `ADSO Backend - Sesión 12 Correo con Resend` · *Location:* `mi-proyecto-adso\server` · *Folder Name:* `bruno-correo`.
2. **Settings → Environments → Create** → `Local` con `baseUrl = http://localhost:3000` → **Save**.
3. **Seleccione el entorno `Local`** en la esquina superior derecha.
4. En la petición 01, pestaña **Script → Post Response**: `if (res.status === 202) bru.setVar("registerMessage", res.body.message);`.

### 4.3 Qué envía y qué debe responder cada caso

| # | Envía | Debe responder | Consola / Resend / psql |
|---|---|---|---|
| 01 | `delivered+laura.s12@resend.dev` + `Clave2026segura` | 202 · mensaje genérico sin `data` | Consola: `[mail] verification enviado` · Resend: `Delivered` (`category: verification`) · psql: 1 pendiente + 1 token |
| 02 | Mismo correo con `OtraClave2026` (< 60 s) | 202 · **idéntica** a la 01 | Consola: **sin** nuevo `[mail]` · psql: sigue el mismo token y la contraseña no cambió (`COOLDOWN`) |
| 03 | `delivered+verificada.s12@resend.dev` + `IntentoDeTercero2026` | 202 · **idéntica** a la 01 | Consola: `[mail] account-exists enviado` · Resend: `Delivered` (`category: account-exists`) · psql: intacta y 0 tokens |
| 04 | `sin-arroba` + `Clave2026segura` | 400 · `VALIDATION_ERROR` (`fieldErrors.email`) | Sin correo en consola ni en Resend: lo inválido no gasta cuota |

### 4.4 Ejecutar y comprobar en los 3 lugares

1. **Bruno:** **Run Collection** → **4 Passed, 0 Failed**.
2. **Consola (Terminal 1):** exactamente 2 líneas `[mail] … enviado (id …)` y ningún correo ni token impreso.
3. **Panel de Resend:** abra `https://resend.com/emails` y compruebe los 2 correos en estado **Delivered** con sus etiquetas y HTML.
4. **PostgreSQL (carpeta raíz):**

```powershell
psql -U postgres -d adso_auth_db -x -c "SELECT u.email, u.is_verified, (SELECT COUNT(*) FROM verification_tokens t WHERE t.user_id = u.id) AS tokens FROM users u WHERE u.email LIKE '%.s12@resend.dev' ORDER BY u.email;"
```

### 4.5 Repetir las pruebas y commit del Hito 6

Para repetir la colección desde cero, ejecute de nuevo `99_reset_pruebas_sesion_12.sql` y reinicie el servidor (`Ctrl+C` y `npm run dev`). Luego haga el commit final desde la **carpeta raíz**:

```powershell
git add server/bruno-correo database/seeds/99_reset_pruebas_sesion_12.sql ; git commit -m "test(api): coleccion bruno de correo y reinicio de pruebas" ; git push
```

---

## 5. Sustentación Individual (Live Mod sin IA)

**Rúbrica:** Entregabilidad 25% · Servicio y plantillas 30% · Bruno y Resend 20% · Live Mod y Git 25%.

**Preguntas:**
1. ¿Por qué la llamada a Resend ocurre **después** del `COMMIT` y sin `await` dentro de `registerUser`?
2. ¿Qué problema evita la clave de idempotencia y por qué falla si se genera dentro del bucle `for`?
3. ¿Qué diferencia hay entre el resultado `REFRESHED` y `ALREADY_VERIFIED` en `UserRepository`?

**Reto en caliente:** cambie temporalmente `REISSUE_COOLDOWN_SECONDS` en `UserRepository.js` de `60` a `5`, reinicie el servidor, ejecute el caso 01 de Bruno, espere 6 segundos y ejecute el caso 02. Demuestre en consola y en `psql` que salió un nuevo correo y que cambió el `token_hash` (`REFRESHED`). Luego vuelva a dejarlo en `60`.  
**Bonus:** ejecute `npm run mail:test -- bounced@resend.dev` y muestre el estado **Bounced** en el panel de Resend.
