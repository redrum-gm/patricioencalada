# AGENTS.md

Contexto del proyecto para agentes que trabajen en este repo.

## Proyecto

- Sitio estático de una página para **Patricio Encalada** (pianista, compositor y profesor de música, Concepción, Chile).
- **Sin build, sin package manager, sin tests.** El sitio usa `index.html` + `styles.css` + `script.js` (template Crimson Press Kit, vanilla HTML/CSS/JS). No hay dependencias npm.
- Inglés por defecto; el switch EN/ES está en el cover, arriba a la derecha, y alterna con el diccionario `ES` de `script.js` y atributos `data-es` para headings partidos. Los botones usan `data-lang` y el switch se excluye del motor i18n con `data-i18n-skip`.
- El visor de medios es un único `<dialog id="viewer">`: abre imágenes (`data-viewer="image"`) y videos de YouTube (`data-viewer="video"` + `data-video`), con prev/next y ←/→, wrap-around dentro del mismo tipo, contador y `aria-live`; cierra con botón, Escape o backdrop y devuelve el foco al trigger.
- Assets del sitio en `img/`. Todo el material de archivo/referencia vive en `refs/` (sitio viejo, `Fotos Músico/`, snapshot de Lessonface, `design/hero.jpeg`, `design/piano.jpeg`, `pianokeys/`).
- `refs/` está excluido del deploy por `.vercelignore`; no se sirve públicamente.
- Las specs de cambios de diseño viven en `specs/` (también excluido del deploy); las del teclado del hero son `specs/piano-hero.md` y `specs/piano-hero-interactive.md`.
- El teclado interactivo del hero usa `@jesperdj/pianokeys` (MIT) copiado en `vendor/pianokeys/`; `piano.js` monta una capa SVG transparente sobre `img/piano-keys.jpg`, que sigue siendo la visual y el fallback sin JS.
- La cantidad de teclas visibles del hero se adapta al ancho (7–16, objetivo 48px por blanca, N limpios 7/10/14/16): la imagen y la capa usan una tabla calibrada de 16 teclas (`DRAWN_KEYS`), se recortan en el borde de la N-ésima blanca (sin fade) y `piano.js` reconstruye el SVG cuando cambia la cantidad.
- La geometría se midió de `img/piano-keys.jpg`; ver `specs/piano-tracing-eval.md` y `specs/piano-hero-interactive.md`.
- El hover de mouse también suena (más suave y con throttle de 60ms); el primer `pointerdown` en cualquier parte desbloquea el `AudioContext`, así que el hover previo a ese gesto puede quedar silencioso.
- El efecto de tecla usa clases `is-hover`/`is-pressed` y `is-white`/`is-black`: zoom 1.025, pulso único de 700ms, press 0.98 y contorno ink/crema; no hay relleno rojo. `piano.js` mapea cada nota a su `rect` en `rectsByName`.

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
- `.env.example` es la plantilla versionable de esa variable.
- Git **no** lee `.env` automáticamente: cualquier script que lo use debe cargarlo explícito (p. ej. `set -a; . ./.env; set +a`) o pasarlo vía credential helper / `GIT_ASKPASS`. No incrustar el token en la URL del remote.
- `.gitignore` ignora `.DS_Store`; ya no hay `.DS_Store` trackeados en el sitio (el de `refs/Fotos Músico/` queda dentro de `refs/`).

## Edición y verificación

- Al agregar o cambiar texto visible en inglés, agregar también su clave en `ES` (`script.js`) o su `data-es` si es un heading con `<br>`/`<span>`; si falta, la versión en español queda en inglés. Lo mismo para `alt`/`aria-label`/`placeholder`.
- Preview: `python3 -m http.server` desde la raíz del repo.
- No hay lint/typecheck/tests. La verificación visual la hace el usuario en un navegador real; no correr Playwright ni capturas salvo que se pida explícitamente.
- Deploy: Vercel zero-config (preset Other, sin build), proyecto en la cuenta de Pato. `vercel.json` solo define `cleanUrls` y cache de `/img/`.
