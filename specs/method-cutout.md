# Recorte de Pato en “Clases Online”

Sección: `#classes` (`.method`), columna izquierda (`.method-lead`), el espacio libre
bajo el párrafo (el cuadrado azul del mockup).

Objetivo: incorporar un recorte de Patricio que se lea como parte de la página, no
como una foto rectangular pegada encima.

## 1. Candidatos revisados en `refs/`

| Foto | Tamaño | A favor | En contra |
|------|--------|---------|-----------|
| `refs/Fotos Músico/7.JPG` | 824×1280 | B&N, guitarra y micrófono, fondo casi negro, perfil 3/4 muy definido. El recorte automático sale limpio. | El encuadre corta las piernas; conviene usarlo de busto o apoyado en el borde inferior. |
| `refs/Fotos Músico/12.jpeg` | 1280×853 | En vivo, brazo alzado, camisa estampada, ángulo frontal dinámico. | El recorte incluye al segundo guitarrista; hay que aislar a Pato. El color compite con el crimson. |
| `refs/Fotos Músico/6.jpg` | 2048×1365 | B&N, teclado Kurzweil, rostro y manos visibles. Es el que mejor representa “clases de piano”. | El recorte incluye al bajista del fondo y parte del teclado; requiere limpieza manual. |
| `refs/Fotos Músico/9.jpeg` | 1032×774 | Perfil sentado al piano de cola, elegante. | rembg segmenta a Pato pero no el piano: queda sentado en el aire. El piano habría que recortarlo aparte. |
| `refs/Fotos Músico/5.jpg`, `3.jpg`, `4.jpg` | 3648×2736 / 3144×2684 | Alta resolución, buen detalle. | Fondos cargados (pared de madera, cuadros); el recorte pide trabajo manual. |
| `refs/Fotos Músico/13.jpeg` | 1280×853 | De espaldas al teclado, camisa estampada muy legible como silueta. | Sin rostro. |

**Elegido: `7.JPG`.** Es el único con fondo casi negro, perfil claro y guitarra
completa; el recorte automático queda presentable sin retoque.

## 2. Cómo se generó el PNG

- Segmentación: `rembg` con el modelo `u2net_human_seg` (176 MB, on-device; el
  modelo queda en `~/.rembg/models/`).
- Limpieza del alpha: `-threshold 45% -blur 0x0.6` para borrar el halo del pie
  del micrófono.
- Crop de busto: `620×640` desde `+40+10` del recorte completo.
- Assets de trabajo en `/tmp/cutout/` (temporales): `pato7-full.png`,
  `pato7-bust.png`, `sticker-bust.png`, `silhouette-bust.png`,
  `halftone-bust.png`, `duotone-bust.png`.

Comandos base (reproducibles):

```python
# rembg con la API de Python (el CLI necesita el extra "cli")
from rembg import remove, new_session
session = new_session("u2net_human_seg")
with open("refs/Fotos Músico/7.JPG", "rb") as f:
    data = f.read()
with open("/tmp/cutout/rembg-7.png", "wb") as f:
    f.write(remove(data, session=session))
```

```bash
magick rembg-7.png \( -clone 0 -alpha extract -threshold 45% -blur 0x0.6 \) \
  -alpha off -compose copy_opacity -composite clean-7.png
```

## 3. Propuestas

Preview con la sección a escala real: `/tmp/cutout/preview/index.html`.

### A · Sticker die-cut (recomendada)

Recorte B&N con contorno blanco grueso, sombra dura y rotación leve, apoyado
sobre el borde izquierdo de la sección.

- **A favor**: se lee como objeto físico, no como foto; el contorno blanco lo
  separa del crimson y dialoga con las tarjetas negras.
- **En contra**: el contorno blanco compite con el borde negro de 4px de
  `.method-lead` si se superponen mucho.

### B · Silueta negra

La misma silueta rellena de negro, sin detalle fotográfico.

- **A favor**: la opción más gráfica; dialoga con las tarjetas negras y el borde.
  No compite con el texto y aguanta bien cualquier escala.
- **En contra**: pierde el rostro y la guitarra se vuelve una forma; si se agranda
  demasiado puede parecer un manchón.

### C · Halftone (trama de puntos)

Recorte convertido a trama de puntos negros, una sola tinta.

- **A favor**: se lee como impreso en la página, no como imagen encima; es el que
  más acerca la sección al lenguaje de prensa/press kit.
- **En contra**: hay que regenerar la trama al tamaño final para evitar moiré; a
  tamaño chico los puntos pueden empastarse.

### D · Duotono risograph

Sombras en negro y medios tonos en el mismo crimson del fondo.

- **A favor**: el cuerpo se funde con la página y solo queda la tinta negra; muy
  sutil y coherente con el resto.
- **En contra**: puede quedar demasiado oscuro; hay que subir el punto blanco del
  nivel para que respire.

### E · Sticker recortado por el borde inferior

Variante de A más grande, apoyada en el borde inferior de la tarjeta para que la
página la recorte.

- **A favor**: integra el recorte al “papel” y evita que quede flotando en el
  cuadro vacío.
- **En contra**: depende de la altura de la sección; en viewports bajos puede
  comerse el párrafo.

## 4. Implementación

- `<img class="method-cutout" src="img/pato-cutout.png" alt="" aria-hidden="true">`
  como hijo directo de `.method`, antes de `.page-content`.
- `.method` ya es `position: relative` (viene de `.page`); el corte se posiciona
  absoluto y no mueve nada del layout.
- `.method-cutout { position: absolute; z-index: 2; height: clamp(130px, 20vh, 220px);
  width: auto; left: 42px; bottom: 26px; pointer-events: none; }`
  El `.page-content` tiene `z-index: 3`, así que el texto queda siempre arriba.
- Variante E: `bottom: -30px` y `height: 260px`; el `overflow: hidden` de `.page`
  hace el recorte por el borde.
- `alt=""` + `aria-hidden="true"`: es decorativo, no necesita traducción `ES`.
- **Móvil**: a menos de 768px la grilla pasa a una columna y el absoluto se
  montaría sobre las tarjetas. Opciones: `display: none` (simple) o pasarlo a
  flujo después del párrafo, centrado. Decidir.

## 5. Decisiones pendientes

1. ¿Cuál tratamiento: A, B, C, D o E?
2. ¿Busto (como el preview) o figura completa?
3. ¿A la izquierda, sobre el borde, o más centrado bajo el párrafo?
4. ¿Qué hacemos en móvil: ocultar o pasar a flujo?
5. Si se prefiere `12.jpeg` (más dinámico), hay que aislar a Pato del segundo
   guitarrista antes de aplicar el tratamiento.

## 6. Decisión implementada

- Tratamiento **B (silueta negra)**, con el busto de `7.JPG` recortado y anclado al
  borde inferior: la página hace el corte y la figura emerge del pie de la tarjeta.
- Asset final: `img/pato-silhouette.png` (563×620, PNG con alpha, 4.6 KB), retirado
  el 2026-12-09 al pasar al piano de cola (§7).
- CSS: `.method-cutout { position: absolute; left: 42px; bottom: -8px;
  height: clamp(140px, 22vh, 260px); z-index: 2; }`. El contenido tiene `z-index: 3`,
  así que el texto queda siempre arriba y el layout no se mueve.
- En móvil (<768px) se oculta: la grilla pasa a una columna y no hay espacio libre
  bajo el párrafo.
- Barrido de posiciones con Playwright en `/tmp/cutout/shots/` (1440×900,
  1440×1200, 1280×800, 1024×768, 390×844). Se compararon `left` 24/42/70 y quedó
  42: rompe el borde de 4px sin pegarse al radio de la esquina.

## 7. Actualización (2026-12-09): piano de cola

- Se reemplaza la silueta de la guitarra por la del piano de cola
  (`img/piano-silhouette.png`, 577×658, recorte de `refs/Fotos Músico/9.jpeg`),
  elegida entre cuatro propuestas (carpeta local `refs/propuestas-clases/`, ya
  eliminada tras la decisión).
- `.method-cutout` pasa a `left: 88px` para alinearse con el texto de `.method-lead`
  y dejar 28px de aire con su trazo negro de 4px; alto `clamp(170px, 26vh, 300px)`.
- Se mantiene `bottom: -8px`, el recorte por el `overflow: hidden` de `.page` y el
  ocultado bajo 768px.
