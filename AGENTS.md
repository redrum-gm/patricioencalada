# AGENTS.md

Contexto del proyecto para agentes que trabajen en este repo. Este archivo es el índice
operativo; el detalle vive en `docs/`.

## Proyecto

- Sitio estático de una página para **Patricio Encalada** (pianista, compositor y
  profesor de música, Concepción, Chile).
- **Sin build ni tests.** HTML, CSS y JS vanilla (template Crimson Press Kit), servidos
  tal cual.
- La única dependencia npm es `nodemailer`, usada por `api/contact.js`;
  `package.json` / `package-lock.json` existen solo para eso.
- Español por defecto, con switch ES/EN en el cover.
- Todas las direcciones visibles usan `patricioencaladar@gmail.com`; la
  única referencia vieja a `patosnw@gmail.com` queda en `refs/` (fuera del deploy).

## Archivos

| Ruta | Qué es |
|---|---|
| `index.html` | La página entera (una sola). |
| `404.html` | Página de error; Vercel la sirve con estado 404 en cualquier ruta. Rutas de assets **absolutas**. |
| `styles/*.css` | 9 hojas por sección; `tokens` primero, `viewer`/`sheets` al final. `not-found` es solo del 404. |
| `i18n/en.js` | Diccionario `EN` (`window.EN`), script clásico antes de `script.js`. |
| `script.js` | Idioma, visor, anillado, grano, formulario y menús del pie. |
| `piano.js` | Entry del teclado 3D del hero (three.js): layout y controles del pie. |
| `stage.js` | Pantalla completa del hero (solo mobile, puntero coarse): mueve el keybed y los controles a un overlay fijo, Fullscreen API, rotación en vertical y bloqueo del scroll. |
| `piano/` | Core del teclado, compartido con el lab: config, geometría, audio, música, letras, input y escena. |
| `piano-lab/` | Laboratorio del teclado, en `/piano-lab/` (noindex); `lab-voices.js` es su Rhodes/Hammond. |
| `api/contact.js` | Función serverless del formulario (Turnstile + Gmail SMTP). |
| `img/` `vendor/` | Fotos del sitio y terceros. |
| `tools/dev-server.js` | Servidor local con live reload. |
| `tools/piano-parity.mjs` | Arnés de paridad del piano (`npm run check:piano`). |
| `tools/audio-check.mjs` | Arnés de niveles del sampler y la música (`npm run check:audio`). |
| `specs/` `refs/` `docs/` | Specs de diseño, archivo y documentación. `refs/` es **local**: está en `.gitignore` y no se versiona ni se despliega. |

Responsabilidades de cada archivo: `docs/layout.md`.

## Correr y verificar

- `npm run dev` (equivale a `node tools/dev-server.js`; puerto 3000, o
  `node tools/dev-server.js 8080`). Live reload por SSE; vigila la raíz, `styles/` e
  `i18n/`.
- No sirve `/api/contact`: para probar el envío usar `vercel dev` con `.env.local`.
- Alternativa sin reload: `python3 -m http.server` desde la raíz.
- No hay lint ni typecheck. Verificación rápida: `node --check script.js`,
  `node --check i18n/en.js`, `node --check api/contact.js`, `node --check piano.js`,
  `node --check stage.js`, `node --check piano-lab/piano-lab.js` y
  `for f in piano/*.js; do node --check "$f"; done`.
- **`npm run check:piano`** corre el arnés de paridad: compara `piano/` y `piano-lab/`
  contra el fixture del código monolítico anterior (geometría, keybed, cámara,
  proyección, presets y secuencias) con tolerancia `1e-9`. Tarda un par de segundos y
  no necesita navegador; dejarlo en verde al tocar el teclado.
- **`npm run check:music`** simula la música de fondo con un `window.Piano` falso y
  afirma que nunca suena más de una secuencia a la vez (cambio de sampler, cambio de
  pista, play/pausa rápido, cargas tardías y samplers que fallan). También sin navegador.
- **`npm run check:audio`** reproduce la matemática del sampler y suma los envelopes
  de acordes y de las diez piezas, aplica la cadena maestra (dry, limitador y soft-clip)
  y afirma que la salida nunca pasa de 1.0. También sin navegador.
- La verificación visual la hace el usuario en un navegador real. No correr Playwright
  ni capturas salvo que se pida explícitamente.
- Deploy: Vercel zero-config, sin build; detalle en `docs/deploy.md`.

## Reglas de edición

- **El inglés es obligatorio** en texto nuevo: toda cadena visible en español necesita
  su clave en `i18n/en.js` o su `data-en` en el markup, y lo mismo para `alt`,
  `aria-label`, `placeholder` y `title`. Si falta, la versión en inglés queda en
  español.
- Nada de commit ni push sin que el usuario lo pida.

## Git y cuentas

- Remote: `git@github.com:redrum-gm/patricioencalada.git` (público), branch por defecto
  `main`.
- Dueño del repo: cuenta `redrum-gm` (Patricio). El clon local vive en
  `~/jnazar/patricioencalada`, así que aplica la identidad personal:
  `JP Nazar <jp.nazar@gmail.com>` y `~/.ssh/id_ed25519_personal` (no la de ICE).

## Secretos y env

- `.env` (ignorado por git) contiene el placeholder `GITHUB_PAT` para el PAT de la
  cuenta `redrum-gm`. Se rellena solo en local y **nunca se versiona**.
- `.env.example` es la plantilla versionable de `GITHUB_PAT` y de las variables del
  formulario.
- El formulario usa `GMAIL_USER` y `GMAIL_APP_PASSWORD` (App Password de 16 caracteres,
  no la contraseña normal) como env vars del proyecto Vercel de Pato. La App Password
  pertenece a la cuenta de `GMAIL_USER`; si esa cuenta no es el buzón del sitio,
  `CONTACT_TO` debe apuntar a él. Requieren redeploy y nunca se commitean. Detalle en
  `docs/deploy.md`.
- El formulario está protegido por Turnstile (`#q-turnstile` en `index.html`, widget
  `patricioencalada` en la cuenta Cloudflare de JP, modo managed + interaction-only). El
  sitekey es público; `TURNSTILE_SECRET_KEY` va solo en Vercel y en `.env.local`. La
  verificación **falla cerrado**: sin secret responde 500 y sin token válido 400, y el
  formulario solo muestra el error (no hay fallback a `mailto`).
- Git **no** lee `.env` automáticamente: cualquier script que lo use debe cargarlo
  explícito (p. ej. `set -a; . ./.env; set +a`) o pasarlo vía credential helper /
  `GIT_ASKPASS`. No incrustar el token en la URL del remote.

## Documentación

- `docs/piano.md` — teclado del hero y laboratorio: módulos de `piano/`, geometría,
  cámara, teclas, letras, teclado de la computadora, sonido, música de fondo, controles
  del pie, `piano-lab/`, pesos y alternativas.
- `docs/content.md` — i18n, visor de medios, fichas de clase, collage, tarjetas de
  video, silueta, formulario, año dinámico y anillado.
- `docs/deploy.md` — Vercel, variables de entorno, `api/contact.js`, SEO y metadata,
  cache, `.vercelignore` y dominio propio.
- `docs/layout.md` — estructura de archivos y responsabilidades.
- `specs/` — specs de diseño (excluido del deploy). Vigentes: `piano-3d.md`,
  `piano-hero.md`, `video-thumbnails.md` y `method-cutout.md`; históricas en
  `specs/archive/`.
