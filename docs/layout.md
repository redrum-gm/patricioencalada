# Estructura y responsabilidades

Un archivo por responsabilidad. Nada se compila: se sirve tal cual.

```
index.html
styles/tokens.css   styles/cover.css    styles/contents.css
styles/about.css    styles/works.css    styles/method.css
styles/contact.css  styles/viewer.css   styles/sheets.css
i18n/es.js          (window.ES, script clásico, se carga antes de script.js)
script.js
piano.js
piano-lab/{index.html,piano-lab.css,piano-lab.js}
api/contact.js
img/  vendor/  tools/dev-server.js
specs/  refs/  docs/
```

## `index.html`

- La página entera, en un solo archivo.
- Secciones en orden: `#cover` (con `.cover-head`, `#collage`, `.cover-foot` y
  `.cover-keys`), `#contents`, `#about`, `#videos`, `#classes` y `#live`.
- Al final del documento viven las cuatro `<template>` de las fichas de clase y el
  `<dialog id="viewer">`.
- En el `<head>` van los metadatos y el JSON-LD (ver `docs/deploy.md`).
- Carga las **9 hojas en este orden**: `tokens`, `cover`, `contents`, `about`, `works`,
  `method`, `contact`, `viewer`, `sheets`. El orden importa: `tokens.css` define las
  variables que el resto consume y `viewer.css` / `sheets.css` cierran la cascada.
- Al final del body, en orden: `i18n/es.js` (clásico), `script.js`,
  `vendor/piano/piano.js` y `piano.js` (`type="module"`).

## `styles/*.css`

- `tokens.css` — custom properties (color, tipografía, espaciado), reset, base y piezas
  compartidas: `.page` / `.page-grain` / `.binder` / `.spiral`, `.sr-only`,
  `.procedural-visual`.
- `cover.css` — `#cover`: head, `.cover-foot` con sus controles (`.cover-tool`), el
  collage (`.collage`, `.fig`) y `.cover-keys`. El collage vive dentro de `#cover` en el
  markup, así que sus reglas van acá.
- `contents.css` — `#contents` (el índice `.toc*`) y el switch de idioma
  (`.lang-switch`); también agrupa los ajustes de puntero coarse del pie del cover.
- `about.css` — `#about` (`.intro`).
- `works.css` — `#videos`: `.works`, `.work*`, `.glow-orb`, stills, duotono y la franja
  "Más videos".
- `method.css` — `#classes` (`.method*`) y `.method-cutout` (la silueta).
- `contact.css` — `#live`, `#book`, `.btn*`, el formulario (`.query`, `.q-send`,
  `.q-note`) y el `.fab`.
- `viewer.css` — el `<dialog id="viewer">`, sus tres modos y los wrappers que convierten
  una imagen en link (`.contents-open`, `.contact-open`).
- `sheets.css` — el modo `.viewer--class` y la hoja (`.class-sheet`, `.class-copy`,
  `.class-photo`).

## `i18n/es.js`

- Script clásico que define **`window.ES`**: el diccionario inglés → español.
- Se carga **antes** de `script.js`, que lo lee de `window`.
- Las claves son el texto inglés (para nodos de texto) o el HTML de `data-es` (para
  bloques con markup). Cómo lo consume el motor: `docs/content.md`.

## `script.js`

- IIFE sin dependencias. Responsabilidades, en orden:
  - motor i18n (diccionario, `data-es`, atributos, `<template>`, `localStorage`);
  - año dinámico (`[data-year]`);
  - visor de medios (`<dialog>`);
  - anillado SVG de cada `.spiral`;
  - grano de papel: genera un canvas de ruido y lo expone como `--noise`;
  - reveal de `.page` con `IntersectionObserver` (clase `in-view`);
  - filas del índice (`.toc-row`) y botón flotante (`#fab`);
  - envío del formulario con fallback a `mailto`.

## `piano.js`

- Módulo ES: escena three.js del teclado del hero. Detalle completo en
  `docs/piano.md`.

## `piano-lab/`

- `index.html`, `piano-lab.css` y `piano-lab.js`: laboratorio publicado en
  `/piano-lab/` (noindex), independiente del sitio. Detalle en `docs/piano.md`.

## `api/contact.js`

- Función serverless (CommonJS, `nodemailer`) que manda el formulario por Gmail SMTP.
  Variables, límites y códigos de error en `docs/deploy.md`.

## `img/`

- Assets del sitio: fotos numeradas (`0.jpg`…`15.jpg`), fotos sueltas
  (`big-band.jpg`, `trio-casa-de-salud.jpg`, `neo-sol-jet.png`), stills de video en
  `img/videos/`, favicons, `og.jpg`, `piano-keys.jpg` (fallback sin JS) y
  `pato-silhouette.png`.

## `vendor/`

- `three/` — three.js r186 (`three.module.min.js` + `three.core.min.js`, MIT).
- `piano/` — sampler MIT de musictheory.net + `piano.mp3` (CC BY 4.0).
- `samples/` — samples de Rhodes y Hammond del laboratorio.
- `tracks.js` — secuencias de la música de fondo (~65 KB).
- Licencias en `THIRD_PARTY_NOTICES.md`.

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
