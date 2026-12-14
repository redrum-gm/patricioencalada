# Estructura y responsabilidades

Un archivo por responsabilidad. Nada se compila: se sirve tal cual.

```
index.html          404.html
styles/tokens.css   styles/cover.css    styles/contents.css
styles/about.css    styles/works.css    styles/method.css
styles/contact.css  styles/viewer.css   styles/sheets.css
styles/not-found.css   (solo del 404)
i18n/en.js          (window.EN, script clásico, se carga antes de script.js)
script.js
stage.js            (pantalla completa del hero)
piano.js            piano/{config,geometry,audio,music,labels,input,scene}.js
piano-lab/{index.html,piano-lab.css,piano-lab.js,lab-voices.js}
api/contact.js
img/  vendor/  tools/{dev-server.js,piano-parity.mjs}
specs/  refs/  docs/
```

## `index.html`

- La página entera, en un solo archivo.
- Secciones en orden: `#cover` (con `.cover-head`, `#collage`, `.cover-foot` y
  `.cover-keys`), `#contents`, `#about`, `#videos`, `#classes` y `#live`.
- Al final del documento viven las cuatro `<template>` de las fichas de clase, la
  `<template id="photo-archive">` (fotos fuera del hero, para el visor), el
  `<dialog id="viewer">` y `#piano-stage` (el overlay de pantalla completa del hero).
- En el `<head>` van los metadatos y el JSON-LD (ver `docs/deploy.md`).
- Carga las **9 hojas en este orden**: `tokens`, `cover`, `contents`, `about`, `works`,
  `method`, `contact`, `viewer`, `sheets`. El orden importa: `tokens.css` define las
  variables que el resto consume y `viewer.css` / `sheets.css` cierran la cascada.
- Al final del body, en orden: `i18n/en.js` (clásico), `script.js`,
  `vendor/piano/piano.js` y `piano.js` (`type="module"`).

## `404.html`

- La página de error. Vercel sirve la `404.html` de la raíz, con estado **404 real**, en
  cualquier ruta que no exista; no hay rewrite en `vercel.json` porque devolvería 200.
- Carga solo `tokens.css` y `not-found.css` (no las hojas de las secciones) y, al final,
  `i18n/en.js` + `script.js`: el idioma, el grano y el reveal de `.page` vienen de ahí.
- **Todas las rutas son absolutas** (`/styles/…`, `/img/…`, `/`): se sirve a cualquier
  profundidad (`/a/b/c`), así que `./` se resolvería contra la ruta inexistente.
- `noindex, follow`, fuera de `sitemap.xml` y con `Disallow: /404` en `robots.txt`
  (`cleanUrls` deja `/404` accesible con 200).

## `styles/*.css`

- `tokens.css` — custom properties (color, tipografía, espaciado), reset, base y piezas
  compartidas: `.page` / `.page-grain` / `.binder` / `.spiral`, `.sr-only`,
  `.procedural-visual`.
- `cover.css` — `#cover`: head, `.cover-foot` con sus controles (`.cover-tool`), el
  collage (`.collage`, `.fig`), `.cover-keys` y el stage de pantalla completa
  (`.piano-stage`). El collage vive dentro de `#cover` en el markup, así que sus
  reglas van acá.
- `contents.css` — `#contents` (el índice `.toc*`) y el switch de idioma
  (`.lang-switch`); también agrupa el pie del cover en mobile y sus ajustes de
  puntero coarse.
- `about.css` — `#about` (`.intro`).
- `works.css` — `#videos`: `.works`, `.work*`, `.glow-orb`, stills, duotono y la franja
  "Más videos".
- `method.css` — `#classes` (`.method*`) y `.method-cutout` (la silueta).
- `contact.css` — `#live`, `#book`, `.btn*`, el formulario (`.query`, `.q-submit`,
  `.q-note`) y el `.fab`.
- `viewer.css` — el `<dialog id="viewer">`, sus tres modos y los wrappers que convierten
  una imagen en link (`.contents-open`, `.contact-open`).
- `sheets.css` — el modo `.viewer--class` y la hoja (`.class-sheet`, `.class-copy`,
  `.class-photo`).
- `not-found.css` — solo `404.html`: la tarjeta (`.not-found*`), el switch de idioma
  sobre papel y el enlace de vuelta.

## `i18n/en.js`

- Script clásico que define **`window.EN`**: el diccionario español → inglés.
- Se carga **antes** de `script.js`, que lo lee de `window`.
- Las claves son el texto español (para nodos de texto) o el HTML de `data-en` (para
  bloques con markup). Cómo lo consume el motor: `docs/content.md`.

## `script.js`

- IIFE sin dependencias. Responsabilidades, en orden:
  - motor i18n (diccionario, `data-en`, atributos, `<template>`, `localStorage`);
  - año dinámico (`[data-year]`);
  - visor de medios (`<dialog>`);
  - anillado SVG de cada `.spiral`;
  - grano de papel: genera un canvas de ruido y lo expone como `--noise`;
  - reveal de `.page` con `IntersectionObserver` (clase `in-view`);
  - filas del índice (`.toc-row`) y botón flotante (`#fab`);
  - menús del pie del cover (lista de papel sobre los `<select>`);
  - envío del formulario con aviso de error en `#q-note` (sin fallback a `mailto`).

## `piano.js` y `piano/`

- `piano.js` es el **entry** del sitio (~130 líneas): crea el renderer, decide el
  layout (cantidad de teclas según el ancho), ata los controles del pie del cover,
  monta el stage y arranca la escena. `index.html` lo carga igual que antes, con
  `type="module"`.
- `stage.js` es **solo del sitio** (el lab no lo carga): mueve el keybed y la fila de
  controles a `#piano-stage`, pide fullscreen nativo con fallback CSS, rota el stage
  en vertical touch, bloquea el scroll de la página y mapea el puntero del canvas
  rotado (`pointer.map`). Su icono solo se muestra en puntero coarse: en desktop el
  stage no se abre.
- `piano/` es el core compartido con el laboratorio, sin build y sin DOM a nivel de
  módulo (se puede importar en Node):
  - `config.js` — constantes (`PITCH`, `WHITE_KEYS`, `TYPED_*`, `MAX_KEYS`,
    `TARGET_KEY_WIDTH`, `TOUCH_SLOP`, `HOVER_GAP`, velocity, `TAP_MS`) y
    `createConfig(overrides)`, que devuelve `{ P, COLOR, HOVER, PRESS }` mutables.
  - `geometry.js` — `clamp`, `midiOf`, `keyShape`, `blockGeometry`,
    `topSideMaterials`, `whiteLayout`.
  - `audio.js` — contexto y mezcla (bus maestro con dry + reverb, limitador y
    soft-clip), voz de piano sintetizada, sampler, motor de notas
    (`playNote` / `stopNote` / `releaseLater` / `silence`) y
    `createAudio({ voices, base, enabled })`.
  - `music.js` — piezas de `vendor/tracks.js`, `play` / `stop` / `toggle`,
    `setInstrument` y el bucle visual de las teclas.
  - `labels.js` — texturas de las letras y su tamaño.
  - `input.js` — puntero multitouch y teclado de la computadora.
  - `scene.js` — `createScene(...)`: keybed, cámara, letras, puntero, el mapeo de
    puntero opcional (`pointer.map`) y frame loop.
- Detalle de comportamiento en `docs/piano.md`.

## `piano-lab/`

- `index.html`, `piano-lab.css` y `piano-lab.js`: laboratorio publicado en
  `/piano-lab/` (noindex). Es la **UI** del core (`piano/`): sliders, presets, rango,
  recorte, tapas, medidas y el objeto copiable.
- `lab-voices.js`: sintetizadores de Rhodes y Hammond, que solo usa el laboratorio
  (el sitio los deja en silencio hasta que carga el sample).
- Detalle en `docs/piano.md`.

## `api/contact.js`

- Función serverless (CommonJS, `nodemailer`) que manda el formulario por Gmail SMTP.
  Variables, límites y códigos de error en `docs/deploy.md`.

## `img/`

- Assets del sitio: fotos con nombre `proyecto-escena` (`cuerda-floja-plaza.jpg`,
  `neo-sol-jet-rec.jpg`…), fotos sueltas (`big-band.jpg`, `trio-casa-de-salud.jpg`,
  `neo-sol-jet.jpg`), stills de video en `img/videos/`, favicons, `og.jpg`,
  `piano-keys.jpg` (fallback sin JS) y `piano-silhouette.png`.

## `vendor/`

- `three/` — three.js r186 (`three.module.min.js` + `three.core.min.js`, MIT).
- `piano/` — sampler MIT de musictheory.net + `piano.mp3` (CC BY 4.0).
- `samples/` — samples de Rhodes y Hammond del laboratorio.
- `tracks.js` — secuencias de la música de fondo (~340 KB).
- Licencias en `THIRD_PARTY_NOTICES.md`.

## `tools/piano-parity.mjs`

- Arnés de paridad (`npm run check:piano`): compara `piano/` y `piano-lab/` contra un
  fixture capturado del código monolítico anterior (geometría, keybed, cámara,
  proyección, presets del lab y secuencias de las seis piezas) con tolerancia `1e-9`.
- Corre en Node con un DOM y un renderer falsos; no necesita navegador.
- El fixture va embebido en el archivo, así que no hay dependencias ni datos aparte.

## `tools/audio-check.mjs`

- Arnés de niveles (`npm run check:audio`): reproduce en Node la matemática del
  sampler (`vendor/piano/piano.js`), suma los envelopes de acordes y de las diez
  piezas de `vendor/tracks.js`, aplica la cadena maestra de `piano/audio.js`
  (dry, limitador y soft-clip) y afirma que la salida nunca pasa de 1.0.
- Lee las constantes de la mezcla del código real: si cambia `dry`, el limitador o
  `music.gain`, falla con un mensaje explícito.
- No necesita navegador ni decodifica el MP3; el MP3 solo aporta el punto de loop.

## `tools/dev-server.js`

- Servidor estático sin dependencias con live reload (`npm run dev`, puerto 3000).
- Inyecta un cliente SSE: los cambios en HTML/JS recargan el navegador y los de CSS se
  aplican sin recargar. Vigila la raíz más `styles/` e `i18n/`.
- No sirve `/api/contact`: para el formulario real, `vercel dev`.

## `specs/`

- Specs de cambios de diseño, una por tema. Excluido del deploy.
- Vigentes: `piano-3d.md`, `piano-hero.md`, `video-thumbnails.md` y `method-cutout.md`.
- `specs/archive/` guarda las históricas: `piano-hero-interactive.md` y
  `piano-tracing-eval.md`.

## `refs/`

- Material de archivo y referencia: sitio viejo, `Fotos Músico/`, snapshot de Lessonface,
  `design/hero.jpeg`, `design/piano.jpeg` y `piano3d/`.
- Excluido del deploy por `.vercelignore` (y del versionado por `.gitignore`); no se
  sirve públicamente.

## `docs/`

- `piano.md`, `content.md`, `deploy.md` y este `layout.md`. `AGENTS.md` es el índice
  operativo que enlaza a estos documentos.
