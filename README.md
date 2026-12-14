# patricioencalada

Sitio de una página para **Patricio Encalada**, pianista, compositor y profesor
de música en Concepción, Chile. HTML, CSS y JS sin build: se sirve tal cual.
Español por defecto, con switch ES/EN en el cover.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html` | La página entera (una sola). |
| `styles/*.css` | Estilos, partidos por sección. |
| `i18n/en.js` | Diccionario EN que consume el motor de idioma. |
| `script.js` | Idioma, visor de medios, anillado, formulario. |
| `piano.js`, `stage.js`, `piano/` | Teclado 3D del hero (three.js, teclas procedurales), su core y la pantalla completa en mobile. |
| `piano-lab/` | Laboratorio del teclado, en `/piano-lab/` (noindex). |
| `api/contact.js` | Función serverless que manda el formulario por Gmail SMTP. |
| `img/`, `vendor/` | Fotos del sitio y terceros (`three/`, `piano/`, `samples/`, `tracks.js`). |
| `tools/dev-server.js` | Servidor local con live reload (`npm run dev`). |
| `tools/piano-parity.mjs` | Arnés de paridad del piano (`npm run check:piano`). |

## En local

```sh
npm run dev              # http://localhost:3000
python3 -m http.server   # alternativa sin live reload, en :8000
```

`api/contact.js` necesita `GMAIL_USER` y `GMAIL_APP_PASSWORD` (app password de
Gmail; ver `.env.example`). Con `npm run dev` el POST a `/api/contact` falla y el
formulario muestra el error; para probar el envío real usa `vercel dev`, que sí
levanta `api/`.

## Deploy

Vercel zero-config: importar el repo, sin build ni output directory. `refs/`,
`specs/`, `docs/` y `tools/` quedan fuera del deploy por `.vercelignore`.

El detalle de la implementación (teclado, i18n, visor, fichas de clase,
thumbnails de video) está en `AGENTS.md`, en `docs/` y en las specs de `specs/`.
