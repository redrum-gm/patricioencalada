# Contenido: idioma, visor, fichas, collage, videos y reserva

Lo que se edita en el markup y en `script.js` cuando cambia el contenido del sitio.
El teclado y el laboratorio viven en `docs/piano.md`.

## Idioma (ES/EN)

- **Español por defecto.** El switch ES/EN está en el cover, arriba a la derecha.
- El diccionario `EN` vive en `i18n/en.js`: script clásico que define `window.EN` y se
  carga **antes** de `script.js`.
- Para bloques con markup se usa el atributo `data-en` con el HTML inglés; para texto
  plano, la clave es el propio texto español.
- Es **un solo `<button id="lang">`**: click en cualquier parte del control cambia de
  idioma y los spans internos (`data-lang="en|es"`) solo marcan el activo con
  `is-active`.
- El botón se excluye del motor i18n con `data-i18n-skip` y su `aria-pressed` refleja
  si el inglés está activo.
- El valor visible de los menús del pie (`.cover-select-value`) también se excluye con
  `data-i18n-skip`: es un espejo de la opción elegida, y el componente lo reescribe
  cuando el motor traduce el `<select>` oculto.
- El motor recorre `document.body` **y el contenido de cada `<template>`** (las fichas
  de clase viven ahí), así que sus `data-en` y textos también se traducen.
- Detalles del motor:
  - Guarda el HTML español de cada `[data-en]` en `data-es` y lo reemplaza entero, así
    sobreviven `<br>` y `<span>`.
  - Las claves de texto se normalizan (whitespace colapsado), porque el markup envuelve
    las frases en varias líneas.
  - Traduce también los atributos `aria-label`, `alt`, `placeholder` y `title`.
  - Salta lo que está dentro de `script`, `style`, `[data-en]`, `[data-i18n-skip]` y
    del visor (`#viewer-body`, `#viewer-title`); el visor se refresca aparte.
  - Cambia `document.title` y `document.documentElement.lang`, y guarda la elección en
    `localStorage.lang`. Al cargar, si no hay valor guardado, queda en español: **no**
    autodetecta el idioma del navegador, porque Googlebot renderiza en `en-US` y se
    llevaría la copia inglesa.
- En punteros coarse el botón conserva 44px de alto de área táctil, pero el chip
  visible ES/EN mantiene el tamaño de desktop (51×20): el fondo, borde y sombra pasan a
  los spans y el botón queda transparente.
- El toggle **no cambia la URL**, así que los metadatos sociales quedan en español (ver
  `docs/deploy.md`).

## Visor de medios

- Es un único `<dialog id="viewer">` que abre:
  - imágenes — `data-viewer="image"`
  - videos de YouTube — `data-viewer="video"` + `data-video`
  - fichas de clase — `data-viewer="class"` + `data-sheet`
- Navegación: prev/next y ←/→, con **wrap-around dentro del mismo tipo**, contador y
  `aria-live`; cierra con botón, Escape o backdrop y devuelve el foco al trigger.
- Cada trigger es un link real: sin JS el click navega al `href`. Los clicks con
  modificador o botón central se dejan al navegador.
- El set de imágenes es **todo** `[data-viewer="image"]` en orden de DOM, **sin repetir
  el mismo `href`**: el retrato del índice apunta a la misma foto del collage, así que
  abre esa entrada en vez de sumar una segunda. Después de los visibles vienen los de
  `<template id="photo-archive">`, que guarda las fotos que no caben en el hero
  (`acoustic-duo-back-to-back.jpg` y `patricio-guitar-bw.jpg`).
- Videos: iframe a `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0`; el
  `src` se setea al final, así que no se pide nada hasta abrir. Incluye el link
  "Watch on YouTube".
- El ancho de la barra se sincroniza con el del media (`syncInnerWidth`), no con el
  caption más ancho; en modo `class` se suelta y manda el `max-width` de la hoja.
- Los títulos se leen del DOM (`h3`, `span` de `.fig`, `.name-tag` o el `alt`) para que
  sigan el idioma activo.
- El contador `n / total` se oculta cuando hay un solo ítem, y cada cambio se anuncia
  una vez en `#viewer-status`.

## Fichas de clase

- Las fichas de `#classes` son
  `<a class="method-card" href="#book" data-viewer="class" data-sheet="sheet-…">`: sin
  JS el click cae al formulario de reserva.
- Su contenido vive en cuatro `<template>` inertes: **las fotos no se descargan hasta
  abrir**.
- El visor las renderiza en modo `class` (`viewer--class`): hoja paper, foto 4:5, copy,
  meta strip negra y CTA.
- El frame tiene altura fija (`min(820px, alto disponible)`) y la hoja la llena, así
  que al pasar de ficha no cambian ni la altura ni la posición de la barra; si el copy
  no entra, scrollea dentro de la columna.
- En mobile (<900px) la hoja se apila y scrollea entera; el close es `absolute` (el que
  scrollea es `.viewer-body`) y la barra queda fija.
- Fotos: `neo-sol-jet-keyboards.jpg` (instrumento), `patricio-guitar-bw.jpg`
  (composición), `cuerda-floja-plaza.jpg` (niños) y `calle-autista-xylophone.jpg`
  (inclusiva, recorte 4:5). Salvo `patricio-guitar-bw.jpg`, las otras tres también
  están en el collage.

## Cover: Reservar

- `a.cover-cta` ("Reservar") va arriba a la izquierda, espejo del switch ES/EN en la
  misma fila (`.cover-top`), y baja al formulario de reserva (`href="#book"`).
- Usa el mismo chip de papel que el switch (borde, sombra y mono del cover) y conserva su
  tamaño en touch: el área de toque de 44px va en un `::after` invisible, igual que el
  contenedor del switch, así los dos chips quedan simétricos.
- El texto es un nodo plano, así que la traducción es la clave `Reservar` de
  `i18n/en.js` ("Book Now").

## Collage del cover

- `#collage` vive dentro de `#cover` y es una grilla de `.fig`:
  `<a class="fig-open" href="img/<proyecto>-<escena>.jpg" data-viewer="image">` + `<span>` con el nombre
  del proyecto.
- Cada `<img>` lleva sus dimensiones intrínsecas y un `object-position` inline para el
  recorte; las últimas cargan con `loading="lazy"`.
- Los nombres visibles (Cuerda Floja, Big Band Concepción, Dúo acústico, Piano
  clásico, Calle Autista, Fábula, Neo Sol Jet) se traducen por el diccionario `EN`.

## Tarjetas de video (`#videos`)

- Usan stills locales curados en `img/videos/` (AVIF + WebP + JPEG, 1x y 2x, `<picture>`
  con `srcset` y `picture { display: contents }`), ya compuestos en la proporción de la
  tarjeta; **no** se usa el `maxresdefault` de YouTube.
- La primera es destacada 16:9 (`.work.featured`), las otras siguen 4:5 / 1:1, y el
  bloque "Más videos" es una franja de cierre (`.work-archive.banner`) que enlaza al
  canal de YouTube (`https://www.youtube.com/@Patricio.encaladar`) en pestaña nueva.
- Las imágenes llevan duotono crimson (`.work-media.duotone`, se apaga en hover) y el
  play es una pastilla abajo a la izquierda con la duración real (`12:11`, `8:49`,
  `14:17`); el tag "Sesión en vivo" va arriba a la izquierda y se traduce con `data-en`.
- Los stills salen de frames de 1080p elegidos a mano: 3:00 en `BVpChuTALRk`, 1:15 en
  `-LJb8rKNplU` y 8:00 en `7AAXXZAqIAY`.
- Para re-exportar:
  `yt-dlp -f 137 --download-sections "*00:03:00-00:03:01"` + `ffmpeg -ss 0.4 -frames:v 1`
  y el crop de `specs/video-thumbnails.md`.

## Silueta de `#classes`

- `#classes` lleva una silueta decorativa del piano de cola (`img/piano-silhouette.png`,
  recorte de `refs/Fotos Músico/9.jpeg`) anclada al borde inferior de la tarjeta:
  `.method-cutout` con `left: 88px` (alineado con el texto, sin tocar el trazo de 4px
  de `.method-lead`), `bottom: -8px` y alto `clamp(170px, 26vh, 300px)`.
- El `overflow: hidden` de `.page` la recorta y se oculta bajo 768px.
- Es absoluta con `z-index: 2`, así que no mueve el layout ni tapa el texto
  (`z-index: 3`). Detalle en `specs/method-cutout.md`.

## Reserva (`#live` y `#book`)

- La última tarjeta (`#live`) usa `min-height: 62vh`; `.contact` es flex column y
  `.contact-grid` toma `flex: 1`.
- Dos columnas (1fr/1fr en 768–1023 y 1.2fr/0.8fr desde 1024) y una fila de pie
  full-width.
- Desde 1024 la foto (220×290) y el copy van lado a lado y centrados; el form vive en
  `.contact-right` con la regla de 4px a la izquierda, y los links/copyright forman la
  franja al pie con `border-top` (socials a la izquierda, copyright a la derecha desde
  768).
- Bajo 768 el grid es una columna y todo se apila.
- Todo lo que aterriza en `#book` —el CTA del cover, la fila "Hablemos" del índice y el
  CTA de la ficha de clase— deja el cursor en `#query-name`. El foco va con
  `preventScroll` para que el navegador no corte el scroll suave hacia `#book`; en touch
  el teclado se abre con el gesto, así que el foco se pide en el click y no después.

### Formulario

- `#query-form` hace `POST /api/contact` con `name`, `email`, `message`, el honeypot
  `company` (que la función descarta) y `turnstileToken`. El formulario atiende clases
  **y** shows: el eyebrow dice "Classes & bookings" y el submit es el botón sólido
  "Send message" (`.q-submit`), de ancho completo; no hay botones `mailto:` aparte, el
  correo del pie es la alternativa.
- `#q-turnstile` monta el widget de Turnstile en `interaction-only`: no ocupa espacio ni
  se ve salvo que Cloudflare pida una comprobación. Si ya cargó y no hay token, el submit
  se frena con "Please confirm you're not a robot."; si el script no cargó, el envío
  sigue y el servidor decide. El widget se resetea después de cada intento.
- `message` es un `<textarea rows="3">` que crece con el contenido (`input`) hasta
  180 px y después scrollea; se recalcula al limpiar el form después de un envío.
- Los placeholders son "Name", "Email" y un ejemplo en el mensaje
  ("E.g. piano lessons, or a gig"). Las etiquetas son `.sr-only`. Los campos no fuerzan
  mayúsculas: se muestra tal cual lo que escribe el visitante.
- Valida en cliente nombre y email con la misma forma de regex que la función; mientras
  envía, deshabilita el botón y evita doble submit.
- Los mensajes de estado van a `#q-note` (clase `is-ok` cuando sale bien) y se traducen
  con el diccionario: "Sending…", "Thanks! I'll get back to you soon.",
  "Couldn't send. Please try again.".
- Si el POST falla no hay fallback a `mailto:`: el aviso queda en `#q-note` y el botón
  se reactiva para reintentar.
- En punteros coarse los campos suben a 16px para evitar el auto-zoom de iOS.
- El servidor está en `docs/deploy.md` y `api/contact.js`.
- Todas las direcciones visibles del sitio usan
  `patricioencaladar@gmail.com`; la única referencia vieja a `patosnw@gmail.com` queda
  en `refs/` (material de archivo, fuera del deploy).
- El correo del pie (`.socials`) no es un `mailto:`: es un `button` que copia la
  dirección con `navigator.clipboard` (fallback `execCommand`) y muestra el tooltip
  `.copy-tip` (`role="status"`) con "Copied" / "Copiado", que se limpia solo a los
  1.6 s. Es la única alternativa al formulario.

## Año dinámico

- El año de "Available for live dates" en el cover no se edita a mano: `<span
  data-year>` lo rellena `script.js` con el año de la fecha actual + 1 mes, así que
  en diciembre ya muestra el año siguiente (`new Date(y, m + 1, 1).getFullYear()`).
- El valor del HTML es solo el fallback sin JS, y debe ir con el año que toca hoy.

## Anillado entre secciones

- Es un SVG generado en `script.js` para cada `.spiral`: una anilla vertical de 18×52 px
  (rx 9, ry 30), paso 34, alambre 4.2 y perforación 3.4 a 10 px del borde, dibujada
  sobre las tarjetas.
- `.spiral` mide 76 px con margen -18/-26 (gap neto 32; los 8 px extra de abajo dejan
  salir la sombra, que va corrida 2.4 px hacia abajo).
- No hay mask: solo se dibujan las anillas que entran completas, con 28 px de margen
  mínimo por extremo y el sobrado repartido entre ambos (el borde queda simétrico en
  todos los anchos); se re-renderiza al cambiar el ancho.
