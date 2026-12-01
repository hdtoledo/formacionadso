# Guía de Montaje en Aula · Sesión 11: Hash de Contraseñas con bcrypt & Registro Seguro
**Centro Agroempresarial y Desarrollo Pecuario del Huila (CADPH) · Regional Huila**  
**Programa:** Análisis y Desarrollo de Software (ADSO) — Desarrollo Web Full Stack MERN

---

## Objetivo de la Sesión
Construir `POST /api/auth/register`: la contraseña se guarda como hash **bcrypt** (sal propia, coste 12), el token de verificación se guarda solo como **SHA-256**, usuario y token se escriben en una **transacción**, la respuesta es **siempre la misma 202** exista o no el correo (anti-enumeración) y el endpoint tiene **rate limiting**.

**Requisitos:** Sesión 06 (tablas `users` y `verification_tokens`), Sesión 09 (`UserRepository`) y Sesión 10 cerrada (servidor con `asyncHandler`, `AppError` y validadores).

Alcance de hoy: la cuenta queda **pendiente** (`is_verified = false`). El correo con el token llega en la Sesión 12 y el login en la Sesión 14.

---

## 0. Preparación

Se trabaja con **dos terminales, ambas en la carpeta `server`** (salvo `psql` y el reinicio de pruebas, que se ejecutan desde la raíz del proyecto).

```powershell
# Terminal 1 · server
npm run dev
# Terminal 2 · server
(Invoke-RestMethod http://localhost:3000/api/health).services   # postgres y mongodb → healthy
```

**Dependencias nuevas** (Terminal 2, carpeta `server`):

```powershell
npm install bcryptjs@^3.0.2 express-rate-limit@^8.2.1
npm ls bcryptjs express-rate-limit --depth=0
```

**Variables de entorno.** Las rutas de laboratorio `/api/dev/*` ahora exigen una bandera explícita. Agregue a su `server/.env` (y a `server/.env.example`):

```text
ENABLE_DEV_ROUTES=true
```

y compruebe que `server/.env` tiene escrito `NODE_ENV=development`. Sin esa línea las colecciones Bruno de las Sesiones 09 y 10 dejan de responder. Nunca copie `ENABLE_DEV_ROUTES=true` a un servidor desplegado.

---

## 1. Archivos de la sesión

```text
database/seeds/99_reset_pruebas_sesion_11.sql     (Hito 6: CREAR)
server/
├── package.json                                  (Hito 1: lo modifica npm install)
├── .env.example                                  (Hito 5: MODIFICAR)
├── bruno-registro/                               (Hito 6: 8 peticiones)
└── src/
    ├── config/environment.js                     (Hito 5: MODIFICAR)
    ├── controllers/authController.js             (Hito 4: CREAR)
    ├── middlewares/rateLimiter.js                (Hito 5: CREAR)
    ├── repositories/UserRepository.js            (Hito 3: MODIFICAR)
    ├── routes/authRoutes.js                      (Hito 5: CREAR)
    ├── services/authService.js                   (Hito 4: CREAR · carpeta nueva)
    ├── utils/password.js                         (Hito 1: CREAR)
    ├── utils/tokens.js                           (Hito 1: CREAR)
    ├── utils/validators.js                       (Hito 2: MODIFICAR)
    └── app.js                                    (Hito 5: MODIFICAR)
```

---

## 2. Conceptos clave

| Concepto | Idea central |
|---|---|
| Hash vs cifrado | El hash es unidireccional: no se recupera la contraseña, solo se compara. |
| Sal y coste | `$2b$12$` + 22 caracteres de sal + 31 de hash = 60 caracteres. La sal es distinta por contraseña y viaja dentro del hash. Subir el coste en 1 duplica el tiempo. |
| 72 bytes | bcrypt ignora lo que pase de 72 **bytes** (la `ñ` ocupa 2). Se rechaza con 400, no se corta. |
| SHA-256 del token | El token tiene 256 bits aleatorios: un hash rápido basta. Una contraseña humana se adivina: necesita bcrypt. |
| Anti-enumeración | Misma 202 con correo nuevo o repetido, hash calculado siempre y tiempo mínimo de respuesta (400 ms). |
| Rate limiting | 10 peticiones por IP cada 15 minutos, contando **todas** las de `/register`. Contador en memoria (con varias instancias se usa Redis). |

---

## 3. Hitos paso a Paso

Todos los comandos se ejecutan en la **Terminal 2, carpeta `server`**.

### Hito 1 · `src/utils/password.js` y `src/utils/tokens.js` (CREAR)

```powershell
node --input-type=module -e "const { hashPassword, verifyPassword } = await import('./src/utils/password.js'); const t = Date.now(); const h = await hashPassword('Clave2026segura'); console.log(h.length, h.slice(0, 7), Date.now() - t, 'ms'); console.log(await verifyPassword('Clave2026segura', h), await verifyPassword('otra', h));"
# → 60 $2b$12$ (unos cientos de ms) · true false
node --input-type=module -e "const t = await import('./src/utils/tokens.js'); const r = t.createVerificationToken(); console.log(r.token.length, r.tokenHash.length, r.tokenHash === t.hashToken(r.token), r.expiresAt > new Date());"
# → 43 64 true true
git add package.json package-lock.json src/utils/password.js src/utils/tokens.js ; git commit -m "feat(auth): utilidades de hash bcrypt y tokens sha-256"
```

### Hito 2 · `src/utils/validators.js` (MODIFICAR)

`normalizeEmail` (recorta, NFC y minúsculas), `isValidEmail` (longitud sobre el correo normalizado, solo ASCII visible, sin `<`, `>` ni `"`) y `passwordProblem` (texto, mínimo 8, máximo 72 bytes, letras y números).

```powershell
node --input-type=module -e "const v = await import('./src/utils/validators.js'); console.log(v.normalizeEmail(' Laura.S11@Example.COM '), v.isValidEmail('laura-sin-arroba')); console.log(v.passwordProblem('Clave2026segura'), v.passwordProblem('abc1'), v.passwordProblem('ñ'.repeat(36) + '1'));"
# → laura.s11@example.com false
# → null · Debe tener al menos 8 caracteres. · Debe ocupar como máximo 72 bytes ...
git add src/utils/validators.js ; git commit -m "feat(auth): validadores de correo y contrasena con limite de 72 bytes"
```

### Hito 3 · `src/repositories/UserRepository.js` (MODIFICAR)

Agregue `createUserWithVerificationToken` (transacción con `pool.connect`, `ON CONFLICT (email) DO NOTHING`, `RETURNING` con 0 filas si el correo existe) y expórtela. El rol nunca se recibe: queda el `DEFAULT 'user'`.

```powershell
node --input-type=module -e "const { UserRepository } = await import('./src/repositories/UserRepository.js'); console.log(Object.keys(UserRepository)); process.exit(0);"
git add src/repositories/UserRepository.js ; git commit -m "feat(users): registro transaccional con on conflict do nothing"
```

### Hito 4 · `src/services/authService.js` y `src/controllers/authController.js` (CREAR)

```powershell
New-Item -ItemType Directory -Force src/services
node --check src/services/authService.js
node --input-type=module -e "const c = await import('./src/controllers/authController.js'); console.log(Object.keys(c)); process.exit(0);"
# → [ 'register' ]
git add src/services src/controllers/authController.js ; git commit -m "feat(auth): servicio y controlador de registro con respuesta generica"
```

### Hito 5 · Limitador, ruta, `environment.js`, `.env.example` y `app.js`

- **`rateLimiter.js`** y **`authRoutes.js`** (CREAR). El limitador va **antes** del controlador.
- **`environment.js`** (MODIFICAR): `enableDevRoutes` y `idle_in_transaction_session_timeout`.
- **`.env.example`** (MODIFICAR): bloque con `ENABLE_DEV_ROUTES=true`.
- **`app.js`** (MODIFICAR): import de `authRoutes`, `app.use('/api/auth', authRoutes)` fuera del `if`, y las rutas `/api/dev/*` dentro de `if (config.enableDevRoutes)`.

```powershell
node --input-type=module -e "const m = await import('./src/middlewares/rateLimiter.js'); console.log(typeof m.registerLimiter); process.exit(0);"
# → function
node --check src/routes/authRoutes.js
node --input-type=module -e "const { config } = await import('./src/config/environment.js'); console.log(config.enableDevRoutes);"
# → true
try { Invoke-WebRequest http://localhost:3000/api/auth/register -Method Post -ContentType 'application/json' -Body '{}' -UseBasicParsing } catch { $_.Exception.Response.StatusCode.value__ }
# → 400
git add src/config/environment.js .env.example src/middlewares/rateLimiter.js src/routes/authRoutes.js src/app.js ; git commit -m "feat(auth): rate limiting, ruta post register y rutas dev bajo bandera"
```

**Errores frecuentes**

| Mensaje o síntoma | Causa |
|---|---|
| `Cannot find package 'bcryptjs'` | Falta `npm install` en la carpeta `server`. |
| `404 ROUTE_NOT_FOUND` en `/api/auth/register` | Falta montar `authRoutes` en `app.js` o quedó después de `notFoundHandler`. |
| Bruno de S09/S10 responde 404 | Falta `ENABLE_DEV_ROUTES=true` o `NODE_ENV=development` en `server/.env`. |
| `429 TOO_MANY_REQUESTS` en la segunda corrida de Bruno | El contador vive en memoria: reinicie el servidor. |
| `429` en la primera corrida de Bruno | Las peticiones que probó sueltas al armar la colección gastaron el cupo: reinicie el servidor justo antes de **Run Collection**. |
| Cambió `server/.env` y no pasa nada | `node --watch` no vigila `.env`: reinicie el servidor. |
| `relation "verification_tokens" does not exist` | No ejecutó la migración de la Sesión 06 en `adso_auth_db`. |

---

## 4. Hito 6 · Pruebas con Bruno

### 4.1 Crear la colección

1. Bruno → **Create Collection**. *Name:* `ADSO Backend - Sesión 11 Registro Seguro` · *Location:* `mi-proyecto-adso\server` · *Folder Name:* `bruno-registro`.
2. **Settings → Environments → Create** → `Local` con `baseUrl = http://localhost:3000` → **Save**.
3. **Seleccione el entorno `Local`** en la esquina superior derecha.
4. Por cada caso: clic derecho en la colección → **New Request** → nombre, método y URL; **Body → JSON**; aserciones en **Tests**.
5. En la 01, pestaña **Script → Post Response**: `if (res.status === 202) bru.setVar("registerMessage", res.body.message);`. Las peticiones 02 y 07 comparan su mensaje con `bru.getVar("registerMessage")`.

### 4.2 Qué envía y qué debe responder cada caso

| # | Envía | Debe responder | Demuestra |
|---|---|---|---|
| 01 | `Laura.S11@Example.COM` + `Clave2026segura` | 202 · mensaje genérico, sin id ni token | Cuenta pendiente; guarda `registerMessage` |
| 02 | Mismo correo, contraseña `OtraClave2026` | 202 · **idéntica** a la 01 | Anti-enumeración: sin 409 |
| 03 | Correo sin `@` | 400 · `fieldErrors.email` | Se valida antes de bcrypt |
| 04 | Contraseña `abc1` | 400 · `fieldErrors.password` (mínimo 8) | Longitud mínima |
| 05 | Contraseña `solamenteletras` | 400 · «Debe combinar letras y números.» | Composición mínima |
| 06 | 36 `ñ` y un `1` (37 caracteres, 73 bytes) | 400 · límite de 72 bytes | Se mide en bytes |
| 07 | Válido + `"role": "admin"` e `"is_verified": true` | 202 · la de siempre | Sin asignación masiva |
| 08 | `"password": { "$gt": "" }` | 400 · «Debe ser un texto.» | Un objeto no llega a bcrypt |

### 4.3 Ejecutar

**Run Collection** → **8 Passed, 0 Failed**. La colección gasta 8 de las 10 peticiones del cupo.

### 4.4 Comprobar en PostgreSQL (carpeta raíz del proyecto)

```powershell
psql -U postgres -d adso_auth_db -x -c "SELECT u.email, u.role, u.is_verified, LEFT(u.password_hash, 7) AS hash, t.token_hash, t.expires_at FROM users u JOIN verification_tokens t ON t.user_id = u.id WHERE u.email LIKE '%.s11@example.com';"
```

Debe ver **2** registros (`laura.s11@example.com` e `intruso.s11@example.com`), con `role = user`, `is_verified = f`, `hash = $2b$12$`, `token_hash` de 64 caracteres hexadecimales y `expires_at` a 24 horas.

### 4.5 Demostrar el 429 (PowerShell 5.1, justo después de la colección)

```powershell
1..6 | ForEach-Object { try { (Invoke-WebRequest -Uri http://localhost:3000/api/auth/register -Method Post -ContentType 'application/json' -Body ("{""email"":""rl$_.s11@example.com"",""password"":""Clave2026segura""}") -UseBasicParsing).StatusCode } catch { $_.Exception.Response.StatusCode.value__ } }
```

Salida esperada, una por línea: `202 202 429 429 429 429` (quedaban 2 del cupo de 10). Las peticiones 429 no llegan al controlador. Con el servidor recién reiniciado y sin haber ejecutado Bruno, use `1..12`: diez 202 y dos 429.

Versión equivalente más legible:

```powershell
1..6 | ForEach-Object {
  $body = @{ email = "rl$_.s11@example.com"; password = 'Clave2026segura' } | ConvertTo-Json
  try { (Invoke-WebRequest -Uri http://localhost:3000/api/auth/register -Method Post -ContentType 'application/json' -Body $body -UseBasicParsing).StatusCode }
  catch { $_.Exception.Response.StatusCode.value__ }
}
```

### 4.6 Repetir las pruebas

Hay **dos** cosas que reiniciar:

```powershell
# Carpeta raíz del proyecto: borra las cuentas *.s11@example.com (sus tokens se borran por CASCADE)
psql -U postgres -d adso_auth_db -f database/seeds/99_reset_pruebas_sesion_11.sql   # → cuentas_de_prueba = 0
# Terminal 1: Ctrl+C y luego
npm run dev   # reinicia el contador del limitador
```

### 4.7 Commit del Hito 6 (carpeta raíz)

```powershell
git add server/bruno-registro database/seeds/99_reset_pruebas_sesion_11.sql ; git commit -m "test(api): coleccion bruno de registro y reinicio de pruebas" ; git push
```

---

## 5. Sustentación Individual (Live Mod sin IA)

**Rúbrica:** Hash y tokens 30% · Registro seguro 25% · Bruno y psql 20% · Live Mod y Git 25%.

**Preguntas:**
1. ¿Por qué un correo ya registrado recibe la misma 202 y por qué el servidor también cuida el **tiempo** de respuesta?
2. ¿Por qué SHA-256 es suficiente para el token de verificación pero no para una contraseña?
3. ¿Qué pasaría con una contraseña de 80 bytes si el validador la cortara en lugar de rechazarla?

**Reto en caliente:** suba `SALT_ROUNDS` a 13 y mida cuánto tarda `hashPassword`. Explique por qué los hashes guardados con coste 12 siguen funcionando con `verifyPassword`. Si el hash pasa de 400 ms, suba también `MIN_RESPONSE_MS` por encima del tiempo medido y explique qué se rompería si no lo hiciera.  
**Bonus:** rechace en `passwordProblem` una lista corta de contraseñas comunes (`Password123`) y pruébelo con Bruno.
