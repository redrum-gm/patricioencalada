# AGENTS.md

Contexto del proyecto para agentes que trabajen en este repo.

## Proyecto

- Sitio estático de una página para **Patricio Encalada** (pianista, compositor y profesor de música, Concepción, Chile).
- **Sin build ni tests.** El sitio usa `index.html` + `styles.css` + `script.js` (template Crimson Press Kit, vanilla HTML/CSS/JS). La única dependencia npm es `nodemailer`, usada por la función `api/contact.js` que envía el formulario; `package.json`/`package-lock.json` existen solo para eso.
- El formulario de reserva (`#query-form`) hace `POST /api/contact` y, si falla, cae a `mailto:patricioencaladar@gmail.com`. La función valida nombre/email/mensaje, descarta el honeypot `company` y envía por Gmail SMTP a `CONTACT_TO` (por defecto `GMAIL_USER`).
- Todas las direcciones visibles y los `mailto:` del sitio usan `patricioencaladar@gmail.com`; la única referencia vieja a `patosnw@gmail.com` queda en `refs/` (material de archivo, fuera del deploy).
- Inglés por defecto; el switch EN/ES está en el cover, arriba a la derecha, y alterna con el diccionario `ES` de `script.js` y atributos `data-es` para los bloques con markup. Es **un solo `<button id="lang">`**: click en cualquier parte del control cambia de idioma y los spans internos (`data-lang="en|es"`) solo marcan el activo con `is-active`; el botón se excluye del motor i18n con `data-i18n-skip` y su `aria-pressed` refleja si el español está activo.
- El año de "Available for live dates" en el cover no se edita a mano: `<span data-year>` lo rellena `script.js` con `new Date().getFullYear()`; el valor del HTML es solo el fallback sin JS.
- El anillado entre secciones es un SVG generado en `script.js` para cada `.spiral`: una anilla vertical de 18×52 px (rx 9, ry 30), paso 34, alambre 4.2 y perforación 3.4 a 10 px del borde, dibujada sobre las tarjetas. `.spiral` mide 68 px con margen -18 (gap neto 32) y un mask que desvanece los extremos (34–56 px); se re-renderiza al cambiar el ancho.
- El visor de medios es un único `<dialog id="viewer">`: abre imágenes (`data-viewer="image"`) y videos de YouTube (`data-viewer="video"` + `data-video`), con prev/next y ←/→, wrap-around dentro del mismo tipo, contador y `aria-live`; cierra con botón, Escape o backdrop y devuelve el foco al trigger.
- Las tarjetas de `#videos` usan stills locales curados en `img/videos/` (AVIF + WebP + JPEG, 1x y 2x, `<picture>` con `srcset` y `picture { display: contents }`), ya compuestos en la proporción de la tarjeta; no se usa el `maxresdefault` de YouTube. La primera es destacada 16:9 (`.work.featured`), las otras siguen 4:5 / 1:1, y el bloque "Más videos" es una franja de cierre (`.work-archive.banner`).
- Las imágenes de video llevan duotono crimson (`.work-media.duotone`, se apaga en hover) y el play es una pastilla abajo a la izquierda con la duración real (`12:11`, `8:49`, `14:17`); el tag "Live session" va arriba a la izquierda y se traduce con `data-es`.
- Los stills salen de frames de 1080p elegidos a mano: 3:00 en `BVpChuTALRk`, 1:15 en `-LJb8rKNplU` y 8:00 en `7AAXXZAqIAY`. Para re-exportar: `yt-dlp -f 137 --download-sections "*00:03:00-00:03:01"` + `ffmpeg -ss 0.4 -frames:v 1` y el crop de `specs/video-thumbnails.md`.
- La sección `#classes` lleva una silueta decorativa de Pato (`img/pato-silhouette.png`, recorte de `refs/Fotos Músico/7.JPG`) anclada al borde inferior de la tarjeta (`.method-cutout`: `left: 42px`, `bottom: -8px`, alto `clamp(140px, 22vh, 260px)`); el `overflow: hidden` de `.page` la recorta y se oculta bajo 768px. Es absoluta con `z-index: 2`, así que no mueve el layout ni tapa el texto (`z-index: 3`).
- Assets del sitio en `img/`. Todo el material de archivo/referencia vive en `refs/` (sitio viejo, `Fotos Músico/`, snapshot de Lessonface, `design/hero.jpeg`, `design/piano.jpeg`, `pianokeys/`, `piano3d/`).
- `refs/` está excluido del deploy por `.vercelignore`; no se sirve públicamente.
- Las specs de cambios de diseño viven en `specs/` (también excluido del deploy); las del teclado del hero son `specs/piano-hero.md`, `specs/piano-hero-interactive.md` (histórica, superseded) y `specs/piano-3d.md` (implementación actual), la de los videos es `specs/video-thumbnails.md` y la del recorte de clases es `specs/method-cutout.md`.
- El teclado interactivo del hero usa **three.js r186** vendorizado en `vendor/three/` (`three.module.min.js` + `three.core.min.js`, MIT), pero las teclas son **procedurales, sin textura**: cada blanca es un bloque crema extruido con bisel apoyado en una **placa negra** más ancha (el borde de la placa es la línea de tinta entre teclas, el borde inferior el labio bajo el canto) y cada negra un bloque redondeado encima con sombra de contacto. Materiales `MeshBasicMaterial` planos (tapa `#f7ead3`, canto `#dcc49c`, negras `#352b26`/`#16100f`, tinta `#120d0c`), sin luces: el color del dibujo se mantiene exacto. `img/piano-keys.jpg` sigue siendo el fallback sin JS y `vendor/pianokeys/` quedó sin uso.
- La cantidad de teclas visibles del hero se adapta al **ancho del viewport** (7–21, objetivo 73px por blanca), no al del cover: el keybed mide `100vw` y la cámara recorta 0.6 teclas por lado (`P.bleed`), así que las teclas se cortan contra el borde de la pantalla y nunca se ve una tapa ni un corte dentro del canvas. `piano.js` reconstruye las mallas cuando cambia la cantidad.
- La geometría es procedural y se mide en **anchos de tecla blanca** (`P` en `piano.js`): elevación 28°, campo de visión horizontal 34° (el ojo de pez: a 19° casi no hay abanico, a 53° los extremos se acuestan), profundidad 6, canto 0.70, negra 0.55, tinta 0.065. La tabla calibrada del raster (`specs/piano-tracing-eval.md`) queda como referencia histórica; ver `specs/piano-3d.md`.
- El sonido de las teclas usa un piano **sampleado** (`vendor/piano/piano.js`, MIT de musictheory.net, + `piano.mp3` de 314 KB, CC BY 4.0 de Mats Helgesson) con fallback sintetizado Web Audio (`PeriodicWave`, reverb por convolución) mientras el MP3 carga o si falla; el hover usa el sintetizado. **No hay librería de audio**: Tone.js se descartó por peso y el sampler es el módulo MIT copiado en `vendor/piano/`; ver `specs/piano-3d.md`. El MP3 se precarga al cargar la página; el `AudioContext` se desbloquea en el primer `pointerdown`.
- El hover de mouse también suena (más suave, al cambiar de tecla y con un piso de 40ms); el primer `pointerdown` en cualquier parte desbloquea el `AudioContext`, así que el hover previo a ese gesto puede quedar silencioso. Una nota dura lo que dura el click (con release real) y su volumen depende de dónde se golpee la tecla (UV del raycaster); un tap en touch se amortigua a los 700ms.
- El efecto de tecla es 3D: cada tecla (con su placa de tinta y su sombra de contacto) gira sobre su borde trasero (`rotation.x` positivo, spring de 240/24), 1.37° las blancas y 1.15° las negras. El hover suma un **cambio de color** además de la rotación: cada tecla tiene materiales propios y `state.h` interpola de la tapa/canto base al tono de hover (las negras pasan de `#352b26` a `#584840`, que es lo que las hace legibles). `piano.js` mapea cada nota a su `THREE.Group` y `keyStates`; no hay SVG ni clases `is-hover`/`is-pressed`.
- El teclado **se sale del cover**: `.cover` usa `overflow: visible`, `padding-bottom: 0` y un `margin-bottom` que reserva la salida inferior; `.cover-keys` mide `100vw` (recentrado con `margin-left: calc(-50vw + 50%)`), así el keybed cruza la página de lado a lado, y baja `--keys-spill-y` por debajo con el canto sobre el fondo oscuro. El grano del papel (`.cover-keys::after`) se apaga en 3D.
- La cámara es una `PerspectiveCamera` con **frustum asimétrico armado a mano** (`projectionMatrix.makePerspective` sobre las esquinas del keybed en espacio tangente): así el keystone queda exacto y el teclado entra completo en cualquier ancho. La distancia sale del FOV (`visible / 2 / tan(fov/2)`) y la cámara va **centrada en el keybed** (`x = keys / 2`): con la cámara en el borde la perspectiva sale asimétrica. Si se toca la cámara, recalcular `tanExtents()` y no llamar `updateProjectionMatrix()` después.
- El peso es deliberado: three.js ~194 KB gzip + `piano.js` ~11 KB + sampler ~3.4 KB + MP3 314 KB; la escena solo renderiza cuando una tecla se mueve (`dirty`/spring) y respeta `prefers-reduced-motion` (salto instantáneo). Si el peso importa, la alternativa liviana es el prototipo CSS 3D de `refs/piano3d/` (~7 KB de JS, sin three.js); el prototipo del look actual es `refs/piano3d/toon.html`.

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

- Al agregar o cambiar texto visible en inglés, agregar también su clave en `ES` (`script.js`) o su `data-es` (sirve en cualquier elemento: el motor guarda el HTML inglés y lo reemplaza entero); si falta, la versión en español queda en inglés. Lo mismo para `alt`/`aria-label`/`placeholder`.
- Preview con hot reload: `npm run dev` (equivale a `node tools/dev-server.js`; puerto 3000, o `node tools/dev-server.js 8080`). Sirve el sitio estático e inyecta un cliente SSE: los cambios en HTML/JS recargan el navegador y los de `styles.css` se aplican sin recargar. No sirve `/api/contact`; para probar el envío usar `vercel dev` con `.env.local`. Alternativa sin reload: `python3 -m http.server` desde la raíz. `tools/` está excluido del deploy por `.vercelignore`.
- No hay lint/typecheck/tests. Verificación rápida: `node --check api/contact.js`, `node --check script.js` y `node --check piano.js`. La verificación visual la hace el usuario en un navegador real; no correr Playwright ni capturas salvo que se pida explícitamente.
- Deploy: Vercel zero-config (preset Other, sin build), proyecto en la cuenta de Pato. Vercel detecta `api/contact.js` y lo compila como función Node. `vercel.json` define `cleanUrls` y cache de `/img/` y `/vendor/`.
