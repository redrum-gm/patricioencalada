# AGENTS.md

Contexto del proyecto para agentes que trabajen en este repo.

## Proyecto

- Sitio estático de una página para **Patricio Encalada** (pianista, compositor y profesor de música, Concepción, Chile).
- **Sin build ni tests.** El sitio usa `index.html` + `styles.css` + `script.js` (template Crimson Press Kit, vanilla HTML/CSS/JS). La única dependencia npm es `nodemailer`, usada por la función `api/contact.js` que envía el formulario; `package.json`/`package-lock.json` existen solo para eso.
- El formulario de reserva (`#query-form`) hace `POST /api/contact` y, si falla, cae a `mailto:patricioencaladar@gmail.com`. La función valida nombre/email/mensaje, descarta el honeypot `company` y envía por Gmail SMTP a `CONTACT_TO` (por defecto `GMAIL_USER`).
- Todas las direcciones visibles y los `mailto:` del sitio usan `patricioencaladar@gmail.com`; la única referencia vieja a `patosnw@gmail.com` queda en `refs/` (material de archivo, fuera del deploy).
- Inglés por defecto; el switch EN/ES está en el cover, arriba a la derecha, y alterna con el diccionario `ES` de `script.js` y atributos `data-es` para headings partidos. Es **un solo `<button id="lang">`**: click en cualquier parte del control cambia de idioma y los spans internos (`data-lang="en|es"`) solo marcan el activo con `is-active`; el botón se excluye del motor i18n con `data-i18n-skip` y su `aria-pressed` refleja si el español está activo.
- El visor de medios es un único `<dialog id="viewer">`: abre imágenes (`data-viewer="image"`) y videos de YouTube (`data-viewer="video"` + `data-video`), con prev/next y ←/→, wrap-around dentro del mismo tipo, contador y `aria-live`; cierra con botón, Escape o backdrop y devuelve el foco al trigger.
- Las tarjetas de `#videos` usan stills locales curados en `img/videos/` (AVIF + WebP + JPEG, 1x y 2x), ya compuestos en la proporción de la tarjeta; no se usa el `maxresdefault` de YouTube. La primera es destacada 16:9 (`.work.featured`), las otras siguen 4:5 / 1:1, y el bloque "Más videos" es una franja de cierre (`.work-archive.banner`).
- Las imágenes de video llevan duotono crimson (`.work-media.duotone`, se apaga en hover) y el play es una pastilla abajo a la izquierda con la duración real (`12:11`, `8:49`, `14:17`); el tag "Live session" se traduce con `data-es`.
- Los stills salen de frames de 1080p elegidos a mano: 3:00 en `BVpChuTALRk`, 1:15 en `-LJb8rKNplU` y 8:00 en `7AAXXZAqIAY`. Para re-exportar: `yt-dlp -f 137 --download-sections "*00:03:00-00:03:01"` + `ffmpeg -ss 0.4 -frames:v 1` y el crop de `specs/video-thumbnails.md`.
- Assets del sitio en `img/`. Todo el material de archivo/referencia vive en `refs/` (sitio viejo, `Fotos Músico/`, snapshot de Lessonface, `design/hero.jpeg`, `design/piano.jpeg`, `pianokeys/`).
- `refs/` está excluido del deploy por `.vercelignore`; no se sirve públicamente.
- Las specs de cambios de diseño viven en `specs/` (también excluido del deploy); las del teclado del hero son `specs/piano-hero.md` y `specs/piano-hero-interactive.md`.
- El teclado interactivo del hero usa `@jesperdj/pianokeys` (MIT) copiado en `vendor/pianokeys/`; `piano.js` monta una capa SVG transparente sobre `img/piano-keys.jpg`, que sigue siendo la visual y el fallback sin JS.
- La cantidad de teclas visibles del hero se adapta al ancho (7–16, objetivo 48px por blanca, N limpios 7/10/14/16): la imagen y la capa usan una tabla calibrada de 16 teclas (`DRAWN_KEYS`), se recortan en el borde de la N-ésima blanca (sin fade) y `piano.js` reconstruye el SVG cuando cambia la cantidad.
- La geometría se midió de `img/piano-keys.jpg`; ver `specs/piano-tracing-eval.md` y `specs/piano-hero-interactive.md`.
- El sonido es Web Audio puro: `PeriodicWave` armónico por nota y reverb por convolución generada en runtime. **No hay librería de animación ni de audio**: Motion (65 KB gzip sin bundler) y Tone.js (80 KB gzip + samples) se evaluaron con Context7 y se descartaron por peso; ver `specs/piano-hero-interactive.md` §3.5.1.
- El hover de mouse también suena (más suave, al cambiar de tecla y con un piso de 40ms); el primer `pointerdown` en cualquier parte desbloquea el `AudioContext`, así que el hover previo a ese gesto puede quedar silencioso. Una nota dura lo que dura el click (con release real) y su volumen depende de dónde se golpee la tecla verticalmente.
- El efecto de tecla usa clases `is-hover`/`is-pressed` y `is-white`/`is-black`: relleno con el gradiente `#key-shade`, `translateY(2px)` en el press y un contorno de marcador de 3–5px que se apaga en el 18% superior (`#key-edge-*`); no hay relleno rojo ni `scale`. Las **blancas son `<path>` con una muesca bajo cada negra** (el contorno sigue la forma real de la tecla y no cruza por debajo de las negras) y las **negras son `<rect>`**; `piano.js` mapea cada nota a su elemento en `keysByName` y los selectores de `styles.css` son `.cover-keys svg .key…` para cubrir ambos tipos.

## SEO y metadata

- `index.html` `<head>`: title/description, canonical (`https://patricioencalada.vercel.app/`), robots, Open Graph y Twitter Card (`summary_large_image`).
- Imagen social `img/og.jpg` (1200×630): foto B&N de `img/6.jpg` + panel crimson con el wordmark. Favicons: `img/favicon.svg`, `img/favicon-32.png` y `img/apple-touch-icon.png`.
- JSON-LD (`WebSite`, `Person`, `Service`) embebido en `index.html`; validar con el Rich Results Test después de cada deploy.
- `robots.txt` y `sitemap.xml` en la raíz; `cleanUrls` no los afecta.
- Si el sitio pasa a un dominio propio, actualizar canonical, `og:url`, `og:image`, `twitter:image`, `sitemap.xml` y el `Sitemap:` de `robots.txt`.
- El toggle ES no cambia la URL, así que los metadatos sociales quedan en inglés; solo `<title>` se traduce vía `ES`.

## Git y cuentas

- Remote: `git@github.com:redrum-gm/patricioencalada.git` (público), branch por defecto `main`.
- Dueño del repo: cuenta `redrum-gm` (Patricio). El clon local vive en `~/jnazar/patricioencalada`, así que aplica la identidad personal: `JP Nazar <jp.nazar@gmail.com>` y `~/.ssh/id_ed25519_personal` (no la de ICE).
- No commitear ni pushear sin que el usuario lo pida.

## Secretos y env

- `.env` (ignorado por git) contiene el placeholder `GITHUB_PAT` para el PAT de la cuenta `redrum-gm`. Se rellena solo en local y **nunca se versiona**.
- `.env.example` es la plantilla versionable de `GITHUB_PAT` y de las variables del formulario.
- El formulario usa `GMAIL_USER` (la cuenta de Pato) y `GMAIL_APP_PASSWORD` (App Password de 16 caracteres, no la contraseña normal) como env vars del proyecto Vercel de Pato. `CONTACT_TO` es opcional. Se cargan en Vercel → Settings → Environment Variables y requieren redeploy; nunca se commitean.
- El App Password se genera en https://myaccount.google.com/apppasswords y requiere 2FA activa en la cuenta. Si se filtra, se revoca en la misma página.
- Para probar el formulario en local hace falta `vercel dev` con `.env.local` (ignorado por git) o las variables exportadas en la shell. Sin `GMAIL_APP_PASSWORD`, la función responde 500 y el cliente abre el `mailto` como fallback.
- Git **no** lee `.env` automáticamente: cualquier script que lo use debe cargarlo explícito (p. ej. `set -a; . ./.env; set +a`) o pasarlo vía credential helper / `GIT_ASKPASS`. No incrustar el token en la URL del remote.
- `.gitignore` ignora `.DS_Store`, `node_modules/` y `.vercel/`; ya no hay `.DS_Store` trackeados en el sitio (el de `refs/Fotos Músico/` queda dentro de `refs/`).

## Edición y verificación

- Al agregar o cambiar texto visible en inglés, agregar también su clave en `ES` (`script.js`) o su `data-es` si es un heading con `<br>`/`<span>`; si falta, la versión en español queda en inglés. Lo mismo para `alt`/`aria-label`/`placeholder`.
- Preview con hot reload: `npm run dev` (equivale a `node tools/dev-server.js`; puerto 3000, o `node tools/dev-server.js 8080`). Sirve el sitio estático e inyecta un cliente SSE: los cambios en HTML/JS recargan el navegador y los de `styles.css` se aplican sin recargar. No sirve `/api/contact`; para probar el envío usar `vercel dev` con `.env.local`. Alternativa sin reload: `python3 -m http.server` desde la raíz. `tools/` está excluido del deploy por `.vercelignore`.
- No hay lint/typecheck/tests. Verificación rápida: `node --check api/contact.js` y `node --check script.js`. La verificación visual la hace el usuario en un navegador real; no correr Playwright ni capturas salvo que se pida explícitamente.
- Deploy: Vercel zero-config (preset Other, sin build), proyecto en la cuenta de Pato. Vercel detecta `api/contact.js` y lo compila como función Node. `vercel.json` define `cleanUrls` y cache de `/img/`.
