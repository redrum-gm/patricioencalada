# Spec — Teclado del hero en 3D (bloque de tinta + samples)

| | |
|---|---|
| Estado | v3.6 — implementado; pendiente revisión visual del usuario |
| Fecha | 2026-12-09 |
| Base | `specs/archive/piano-hero-interactive.md` (histórica, superseded), `specs/archive/piano-tracing-eval.md` (geometría del raster, histórica) y v1.0 de esta spec (raster como textura) |
| Archivos | `piano.js`, `styles.css`, `index.html`, `script.js`, `vendor/three/`, `vendor/piano/`, `piano-lab/`, `vercel.json`, `THIRD_PARTY_NOTICES.md`, `AGENTS.md` |
| Fuera de deploy | `refs/` (prototipos históricos: CSS 3D, three.js con raster y `toon.html`) y `specs/`; el laboratorio vivo es `piano-lab/` (publicado en `/piano-lab/`, noindex) |

## 1. Objetivo

Que el teclado del hero se lea **cartoonish y blocky** como las ilustraciones de
referencia (`refs/design/hero.jpeg`, `refs/design/piano.jpeg` y el póster 3D de
`refs/design/`), y que las teclas puedan **salirse del contenedor**: el keybed es
más ancho que la portada y baja por debajo de su borde inferior, con el canto
apoyado en el fondo oscuro de la página.

La v1.0 montaba el raster `img/piano-keys.jpg` como textura sobre mallas 3D. El
resultado se leía como tablas planas: la luz bajaba la crema `#f8e8d0` a
`rgb(145,132,115)` (58 % del original), la tapa y el canto compartían tono (el
grosor no se veía) y el contorno fino del dibujo se perdía al escorzar.

## 2. Diagnóstico que motivó el cambio

| Síntoma medido | Causa |
|---|---|
| Crema `#f8e8d0` renderizada `rgb(145,132,115)` | `MeshStandardMaterial` + `AmbientLight 0.55` + `DirectionalLight 0.6` + grano `multiply` al 28 % encima |
| Grosor invisible | canto de 0.12 unidades sobre 48 px de ancho (0.25) y sin contraste con la tapa |
| Teclas de los extremos abiertas en diagonal | `PerspectiveCamera(30)` a distancia 4.15 sobre 1040 px de ancho |
| Negras metálicas | respuesta especular del `MeshStandardMaterial` |
| Teclas cortadas en seco | `overflow: hidden` en `.cover-keys` y en `.page` |

## 3. Referencias y costo

| Referencia | Aporte |
|---|---|
| Póster 3D (imagen del usuario) | Teclas como bloques con canto visible, contorno de tinta, keybed más ancho que el póster y colgando por debajo |
| `refs/design/hero.jpeg`, `refs/design/piano.jpeg` | Paleta exacta (crema `#f8e8d0`, tinta `#282020`), contorno grueso, esquinas redondeadas |
| [musictheory/piano.js](https://github.com/musictheory/piano.js) | Sampler MIT + 314 KB de samples (sin cambios respecto de v1.0) |

Peso: three.js r186 vendorizado ~194 KB gzip + `piano.js` ~11 KB + sampler
~3.4 KB + MP3 314 KB. El cambio no agrega dependencias ni assets: las teclas son
geometría procedural y el raster queda solo como fallback.

## 4. Implementación

### 4.1 Geometría

- Unidades: **anchos de tecla blanca**. El keybed mide `keys` unidades de ancho;
  el resto son proporciones (`P` en `piano.js`):

| Parámetro | Valor | Qué controla |
|---|---:|---|
| `elevation` | 58° | ángulo de cámara sobre el plano del keybed |
| `fov` | 28° | campo de visión horizontal: el abanico (ojo de pez) |
| `bleed` | 0 | teclas recortadas a cada lado del encuadre |
| `depth` | 4.4 | largo de la blanca |
| `thickness` | 0.96 | canto frontal de la blanca |
| `blackHeight` | 0.58 | cuánto sobresale la negra |
| `blackDepth` | 0.62 | largo de la negra como fracción del de la blanca |
| `blackWidth` | 0.58 | ancho de la negra |
| `ink` | 0.045 | línea de tinta entre teclas |
| `bevel` | 0.05 | bisel de las aristas (esquinas redondeadas) |
| `radius` | 0.085 | redondeo del frente de la blanca |
| `pressAngle` | 3° | cuánto baja la tecla al pulsarla (las negras 0.84×) |

- Cada blanca es un `ExtrudeGeometry` de un rectángulo redondeado con bisel, y
  una **placa negra** (`BoxGeometry(1.002, thickness + 0.09 - 0.01, depth - 0.01)`)
  en el mismo `Group`. La placa es 0.045 más ancha que la tecla, así que su borde
  asoma como línea de tinta entre teclas, como borde del canto y como labio de
  0.09 bajo las blancas. La placa gira con la tecla.
- Cada negra es otro `ExtrudeGeometry` con las esquinas delanteras redondeadas,
  elevado `thickness / 2 + blackHeight / 2 + 0.015` sobre el keybed.
- **Sombra de contacto**: un `ShapeGeometry` plano (barra de 0.14 de profundidad
  con el frente redondeado) en `thickness / 2 + 0.004`, en `#d2bd9b` sólido, en
  una capa estática por negra.
- **Sin tapas de caja**: el keybed termina en la primera y la última tecla y el
  borde del encuadre se lee como un corte del póster. El laboratorio conserva
  las tapas de 0.45 (fuera del keybed, en `[-0.45, 0]` y `[keys, keys + 0.45]`)
  como opción para comparar.
- `ExtrudeGeometry` separa las tapas (grupo 0) de las paredes (grupo 1), así que
  dos materiales planos bastan para el look a dos tonos.

### 4.2 Materiales y color

`MeshBasicMaterial` (sin luces, sin tone mapping) para que el color sea el del
dibujo:

| Uso | Reposo | Hover | Pisada |
|---|---|---|---|
| Tapa de blanca | `#f7ead3` | `#fff7e8` | `#dcc396` |
| Canto y laterales de blanca | `#dcc49c` | `#eed9b6` | `#bfa06e` |
| Tapa de negra | `#352b26` | `#584840` | `#74604f` |
| Frente y laterales de negra | `#16100f` | `#2e241f` | `#3a2e27` |
| Tinta (placa, labio, tapas) | `#120d0c` | — | — |
| Sombra de contacto | `#d2bd9b` | — | — |

Cada tecla tiene su propio par de materiales: el hover interpola el color con
`state.h` (además de la rotación), que es lo que hace visible el hover en las
negras, donde un giro de 0.4° no se nota. La tecla pisada usa una paleta propia
(`config.PRESS`, factor `state.press`) que va al revés que el hover —la blanca se
sombrea y la negra se aclara—, así una nota sostenida se lee de un vistazo y no
se confunde con el puntero encima. La música de fondo escribe en `keys.held`, así
que recibe el mismo tono sin tocar `piano/music.js`.

### 4.3 Cámara

- `PerspectiveCamera` con **frustum asimétrico armado a mano**. La distancia sale
  del campo de visión horizontal: `distance = visible / 2 / tan(fov / 2)`, con
  `visible = keys - 2·bleed`. Así el abanico es el mismo con 7 o 28 teclas.
- La cámara va **centrada en el keybed** (`x = keys / 2`, mirando a
  `(keys / 2, 0, -depth / 2)`). Con la cámara en el borde izquierdo el frustum
  desplazado da una perspectiva asimétrica: el lado derecho se deforma mucho más
  que el izquierdo.
- El encuadre proyecta las 8 esquinas del keybed a espacio tangente
  (`u = x / -z`, `v = y / -z`), calcula el aspecto y arma la matriz con
  `projectionMatrix.makePerspective(left, right, top, bottom, near, far)`.
  **No se llama `updateProjectionMatrix()` después**: la matriz es la fuente de
  verdad y el raycaster usa `projectionMatrixInverse`.
- `near = max(0.5, distance * 0.2)`, `far = distance + 60`.
- `--keys-aspect` se escribe en el contenedor desde esas mismas extensiones, así
  el alto del canvas y el encuadre coinciden siempre.

### 4.4 Salida del contenedor

- `.cover` (que es `.page`) pasa a `overflow: visible`, `padding-bottom: 0` y
  `margin-bottom: calc(var(--keys-spill-y) + 14px)`.
- `.cover` define `--keys-spill-x: 84px` y `--keys-spill-y: 40px`.
- `.cover-keys` usa `margin: 28px calc(-1 * var(--keys-spill-x)) calc(-1 * var(--keys-spill-y))`
  y, con `.is-3d`, `overflow: visible`. El `padding-bottom: 0` del cover es
  necesario: con el padding normal (52 px) la salida inferior se comía 52 px.
- `.cover-keys` ya no tiene fondo rojo (el raster trae el suyo) y el grano
  `::after` se apaga en 3D.
- Medido: keybed de 1096 × 178 contra un cover de 1040 a 1440 (**28 px de salida
  por lado**, 56 px más ancho en total) y 40 px por debajo; 900 contra 844 a 900;
  390 contra 370 a 390 (el `min()` con `(100vw - 100%) / 2` lo deja full-bleed).
- **No es full-bleed**: se probó `100vw` y el teclado se lee como una banda
  gigante. La salida es deliberadamente corta.
- Los extremos terminan en la primera y la última tecla, sin tapas: por eso
  `P.bleed` va en 0 y el encuadre va de 0 a `keys`.

### 4.5 Responsive

- N de teclas: `round(ancho / 39)`, acotado a 7–28 (C2–B5, MIDI 36–83, dentro
  del rango del sampler). A 1440 son 28 teclas de 39 px sobre 1096; a 900, 23 de
  39; a 390, 10 de 39. El objetivo de 39 px es el que deja las 28 blancas en el
  keybed máximo, como en el laboratorio.
- La escena se reconstruye solo cuando cambia N; en resize se recalcula el
  frustum.

### 4.6 Interacción

- `Raycaster` contra las tapas. La UV del `ExtrudeGeometry` para las tapas es
  `(x, y)` en unidades de la forma, así que la profundidad del impacto es
  `uv.y / userData.depth` (0 en el borde frontal, 1 en la bisagra):
  `velocity = MAX - fromFront · (MAX - MIN)`.
- Mouse: press al bajar, release al soltar, glissando al arrastrar, hover visual
  (target 0.14) y sonido sintetizado con piso de 40 ms.
- Touch: cada dedo es un puntero propio y suena al bajar, así que dos o tres dedos
  hacen acorde. Al soltar, un toque de menos de 700 ms conserva la cola hasta
  `TAP_MS`; si el dedo se mueve más de 10 px el gesto pasa a glissando y la nota
  cambia de tecla al deslizar (un scroll la corta con el `pointercancel`).
- Spring 240/24 sobre `group.rotation.x`; blancas 3° (0.052 rad), negras 2.52°
  (0.044 rad). Con `prefers-reduced-motion: reduce` el salto es instantáneo.
- Hover: rotación a 0.3 de la pulsación **más** un lerp de color por tecla
  (`state.h`, `dt * 18`). En las negras el color es el que se nota.
- Pisada: la rotación completa **más** su propia paleta (`state.press`, mismo
  `dt * 18`); con `press` en 1 manda sobre el hover, y al soltar vuelve al hover
  o al reposo. La música de fondo la recibe por `keys.held`.

### 4.7 Sonido

Sin cambios respecto de v1.0: sampler por defecto (`vendor/piano/piano.mp3`),
fallback sintetizado (`PeriodicWave` + ruido de martillo + reverb por
convolución), hover siempre sintetizado, `noteEngine` para liberar el motor que
inició la nota y `AudioContext` desbloqueado en el primer `pointerdown`.

### 4.8 Fallback y accesibilidad

- Sin JS o sin WebGL, `#cover-keys` sigue mostrando `img/piano-keys.jpg` con
  `overflow: hidden` y `aspect-ratio: 4.07` (el del raster). El grano se mantiene.
- `#cover-keys` sigue `aria-hidden="true"`; el teclado es decorativo.
- `touch-action: pan-y`: el scroll vertical sigue funcionando.
- `user-select: none` (+ `-webkit-user-select`, `-webkit-touch-callout` y
  `-webkit-tap-highlight-color: transparent`) en `.cover`, `.cover-keys` y el
  canvas: un touch sobre las teclas no selecciona el texto del cover ni deja el
  highlight del tap.

### 4.9 Teclado de la computadora

- **Mapa**: el layout de tres filas del **3D Piano Player**
  (borjamorales.com/3d-piano-player), el estándar de "musical typing": la negra
  va en la fila de arriba de su blanca, así que **no hace falta Shift**. El
  layout va en su base natural C2, con las tres filas continuas:

  | teclas | `Z S X D C V G B H N J M` | `Q 2 W 3 E R 5 T 6 Y 7 U` | `I 9 O 0 P [ = ]` |
  |---|---|---|---|
  | notas | C2–C3 | C3–B3 | C4–G4 |

  La coma repite el C3 de `Q`. A4–B5 quedan sin atajo y conservan su plano de
  letra en blanco para que el grafo del keybed no cambie. No hay ajuste manual
  de octava: ni menú en el pie ni flechas.

  Las negras se etiquetan con su propia tecla (`S` = C#2, `2` = C#3, `9` = C#4).
  Se usa `event.code` (posición física), no `event.key`: en LatAm la puntuación
  cambia (`;` es `ñ`), así que el mapa usa la posición de las teclas y las
  leyendas de puntuación (`[`, `=`, `]`) siguen el layout US.
- **Cobertura**: las tres filas cubren C2–G4. A 1440 el keybed son 28 blancas
  C2–B5 (48 teclas) y hay 32 notas con etiqueta; a 390 son 10 blancas C2–E3.
- **Activación**: `window` `keydown`/`keyup` mientras el keybed esté en pantalla
  o hasta medio viewport por debajo (`IntersectionObserver` con
  `rootMargin: "0px 0px 50% 0px"`, así el teclado funciona al cargar en ventanas
  bajas y se apaga al scrollear a Contents). Se ignora si `event.repeat`, si hay
  `meta/ctrl/alt`, si `document.activeElement` es un campo de texto o
  `[contenteditable]`, o si hay un `<dialog open>` (el visor). `preventDefault()`
  solo en las teclas mapeadas.
- **Release**: `keyup` llama a `unpress`; `blur` y `visibilitychange` liberan
  todo para no dejar notas colgadas. `resetInteraction` (resize) limpia el mapa.
- **Feedback**: `keydown`/`keyup` llaman a `press`/`unpress`, el mismo camino que
  el mouse. Una nota sostenida se pinta con la **paleta pisada** además del giro,
  porque el giro solo no basta sin el hover del mouse.
- **Letras**: cada tecla lleva un decal (`PlaneGeometry` + `CanvasTexture` de
  64×64) hijo de su `Group`, apoyado 0.002 sobre la tapa. Sigue la perspectiva,
  el dip de la pulsación y la oclusión de la escena; el plano se estira en z por
  `1/sin(58°)` para compensar el escorzo. El "grabado" es una sombra
  clara/oscura horneada en el canvas (no hay luces). Las texturas se cachean por
  etiqueta y el hover hace fade de `material.opacity`. Blancas: su tecla (`Q`,
  `W`, …); negras: su propia tecla (`2`, `3`, …). Se muestran con el botón de
  letras (apagadas por defecto).
- **Controles**: `.cover-tools` en el pie del cover, arriba a la derecha del
  teclado: sonido, tema, play/stop y letras, en ese orden. Sonido y tema son
  `.cover-select` (botón con el valor + lista de papel; el `<select>` nativo queda
  oculto como fuente del valor y como fallback sin `script.js`); play y letras son
  iconos de 24 px (32 px en touch). El de letras (`aria-pressed` = visibles) hace
  fade de los decals. En touch (`hover: none` + `pointer: coarse`) se ocultan las
  letras: mapean el teclado físico y la fila no debe desbordarse. Todo se oculta
  hasta que la escena 3D arranca.

### 4.10 Laboratorio de ajustes

`piano-lab/` publica el playground en `/piano-lab/` (noindex): sliders de cámara
(elevación, FOV, recorte), teclas (cantidad 7–28, profundidad, canto, alto/ancho/largo
de negra, tinta, bisel, redondeo, presión), colores, sombra, letras fijas, spills y
audio. Los valores iniciales son los del sitio (la config de Pato: 58° de
elevación, 28° de FOV, 28 teclas C2–B5, sin tapas, spill 84/40).
**Restablecer** vuelve a esos valores; **Copiar ajustes** copia
`const PIANO_LAB = {…}` con todas las settings para pegarlo en el chat. El
prototipo original queda en `refs/piano3d/toon.html` y `vercel.json` redirige esa
URL a `/piano-lab/`.

Encima de eso, el laboratorio permite explorar dos decisiones que el sitio todavía
no toma:

- **Rango visible.** `P.start` es el índice de la primera blanca (múltiplo de 7) y
  `whiteLayout(count, start)` corta `WHITE_KEYS` desde ahí, así que el keybed puede
  ir de C2 a B5 sin tocar la geometría. Los chips eligen 1–4 octavas (7/14/21/28
  blancas) y `◀ 8va` / `8va ▶` mueven la ventana una octava; `maxStart(count)`
  acota el desplazamiento para que `start + count ≤ 28`. La ventana siempre empieza
  en un C: las negras se calculan por octava relativa a la ventana. Las letras no
  se recalculan porque el mapa MAX es absoluto desde C2.
- **Recorte sin tapas.** `P.bleed` (0–1) mete el encuadre dentro de la primera y la
  última blanca, así que el canvas las corta a mitad de tecla como el póster de
  `refs/design/hero.jpeg`; `P.caps` prende o apaga las tapas de tinta. Con
  `bleed = 0`, `tanExtents()` incluye los 0.45 de cada lado solo si las tapas
  están prendidas; el sitio no las dibuja, así que su encuadre va de 0 a `keys`.
  Con `bleed > 0` el encuadre arranca en las teclas y las tapas quedan fuera de
  cuadro (el checkbox de tapas se deshabilita mientras haya recorte).

Además:

- **Presets** (`Sitio`, `Cómic`, `Poster`, `Bloque`, `Finas`) aplican solo teclas y
  cámara sobre los valores del sitio; `Guardar` serializa el estado de los inputs en
  `localStorage` (`piano-lab:presets`) con un nombre, y `×` lo borra. Cualquier
  ajuste a mano apaga el chip activo.
- **Comic Piano** es un preset fijo (hardcoded) entre los guardados, con la config
  de Pato: va primero, no tiene `×` y no se puede pisar. Un preset local que ya
  use ese nombre se renombra a `Comic Piano-1`, `-2`, … al cargar; si se guarda
  uno nuevo con el nombre fijo, se le agrega el primer sufijo libre.
- **Audio**: tres sonidos sobre el mismo teclado. `Yamaha CF-3` usa el sampler
  sampleado (Maestro Concert Grand, no Steinway); `Rhodes` usa el sprite
  jRhodes3c (CC BY 4.0) y `Hammond` el sprite FreePats (CC0), ambos en
  `vendor/samples/`. Los motores FM/aditivos quedan como fallback mientras
  carga un sprite o si falla.
  **Música de fondo** toca `vendor/tracks.js` (Gymnopédie No. 1 y Für Elise,
  dominio público, secuencias derivadas de MIDI de Mutopia y Wikimedia Commons)
  con un segundo `Piano.Instrument` que comparte el buffer del sonido elegido,
  así `stop()` no corta las notas del teclado; las teclas se animan desde
  `audio.ctx.currentTime` (no con `setTimeout`) y el loop también se decide en
  el loop de animación. El icono de sonido (checkbox `#sound` oculto) mutea
  teclado y música.
  `settingsObject()` agrega `instrument` y `music` para portar la elección al
  sitio.
- **Controles del póster**: el pie concentra los controles. Sonido y tema son
  selects nativos estilizados como texto (`appearance:none`, chevron propio,
  `aria-label`, `color-scheme:dark`); el play/stop es un icono con
  `aria-pressed` y dos SVGs (triángulo y cuadrado). Si el sonido elegido está
  cargando, el play queda habilitado y deja el tema **pendiente**: arranca solo
  cuando termina la carga (un segundo click cancela). Los iconos de sonido y
  letras son los mismos del landing. Los checkboxes `#sound` y `#letters` del
  panel quedan ocultos como estado y los botones los togglean con un `change`
  sintético.
- **Teclado de la computadora** con el mismo layout de tres filas que `piano.js`
  (`event.code`, sin Shift), activo mientras no haya foco en un campo de texto;
  las notas fuera de la ventana se ignoran. Una nota sostenida se pinta con la
  paleta pisada.
- **Medidas**: px por blanca (descontando tapas y recorte), ancho del keybed,
  `--keys-aspect`, cantidad de blancas y fps mientras hay animación (el lab solo
  renderiza cuando algo se mueve, así que en reposo muestra `—`).

## 5. Verificación

- `node --check piano.js`, `node --check script.js` y
  `node --check piano-lab/piano-lab.js`.
- Visual en navegador real (sin Playwright ni capturas):
  - 8/10/12/17/22/27/28 teclas al redimensionar 320/375/480/672/840/1040/1440; el
    keybed entra completo, sin tapas, con el corte en la primera y la última tecla.
  - El keybed se sale del cover a los lados y por abajo, sin tapar la página de
    Contents.
  - Press, glissando, release fuera, hover, touch tap, acordes de 2–3 dedos y scroll.
  - Teclado de la computadora: `Z S X D C V G B H N J M` (C2–C3),
    `Q 2 W 3 E R 5 T 6 Y 7 U` (C3–B3) e `I 9 O 0 P [ = ]` (C4–G4), sin Shift;
    A4–B5 no tienen atajo; acordes de 3–4 notas; mantener una tecla y soltarla
    fuera de la ventana; escribir en `#query-form` no suena; con el visor abierto
    las letras no suenan; al scrollear a Contents el teclado deja de responder;
    Firefox no abre el quick-find; las letras aparecen al hover y se van al
    salir.
  - En touch no se ve el botón de letras y la fila de controles no se desborda a
    320/390; en una ventana angosta con mouse la fila tampoco envuelve.
  - En touch, un scroll que empieza sobre una tecla suena un instante y se corta
    con el `pointercancel`; en el stage (`touch-action: none`) no pasa.
  - Sin JS (o sin WebGL): se ve el raster completo y el cover no cambia de layout.
  - ES/EN, visor y formulario intactos; consola sin errores.

## 6. Decisiones abiertas

1. **FOV**: 28° (config de Pato), con la cámara alta a 58° y teclas cortas (4.4).
   El laboratorio `piano-lab/` tiene el slider: 19° casi sin abanico, 53° ojo de
   pez fuerte; el prototipo histórico queda en `refs/piano3d/toon.html`.
2. **Tinta**: 0.045 (≈1.8 px a 39 px de tecla). Subir a 0.08 si se quiere más
   cómic.
3. **Salida**: 84 px lateral y 40 px inferior. Subir el lateral si se quiere más
   bleeding, pero con `100vw` el teclado se lee como una banda gigante.
4. **Tapas de caja**: el sitio no las usa; el laboratorio las conserva a 0.45 para
   comparar. Si se quieren más finas, bajar a 0.3 y ajustar el borde del bbox.
5. **Peso**: three.js completo (194 KB gzip) vs un bundle tree-shaken (~139 KB) si
   el proyecto adopta un build step. Hoy no hay build.
6. **`vendor/pianokeys/`**: quedó sin uso; se puede borrar en un cambio aparte.

## 7. Historial

- 2026-12-03: v1.0 — raster como textura sobre mallas 3D, cámara en perspectiva,
  luces y sombras reales, sampler.
- 2026-12-03: v2.0 — teclas procedurales con placa de tinta y materiales planos,
  cámara con frustum asimétrico y keystone ajustable, keybed que se sale del
  cover. Prototipo comparativo en `refs/piano3d/toon.html`.
- 2026-12-03: v2.1 — cámara centrada (antes estaba en el borde y la perspectiva
  salía asimétrica); control de ojo de pez por FOV; hover con cambio de color.
- 2026-12-03: v2.2 — keybed de 1160 contra un cover de 1040 (no full-bleed: a
  `100vw` se lee como una banda gigante), rango a C2–B5 y 21 teclas de 53 px, y
  tapas de caja fuera del keybed en vez de encima de la primera tecla.
- 2026-12-03: v2.3 — teclado de la computadora con el layout MAX de Virtual
  Piano / ScreenPiano: blancas `1–0`, `Q–P`, `A–L`, `Z–M` de C2 a C7 y `Shift`
  para las negras (`event.code`), activo mientras el keybed esté en pantalla,
  letras como decals con textura de canvas sobre la tapa y color de hover
  mientras la nota está sostenida.
- 2026-12-03: v2.4 — controles de sonido y letras en el cover; las letras dejan
  de aparecer al hover y pasan a un toggle apagado por defecto.
- 2026-12-03: v2.5 — el laboratorio gana rango visible por octavas con `8va`
  (C2–B5, la ventana siempre empieza en un C), recorte a mitad de tecla con tapas
  opcionales, presets con guardado local, teclado de la computadora y medidas de
  px/aspecto/fps; las tapas del lab pasan a estar fuera del keybed (0.45) como en
  el sitio.
- 2026-12-04: v2.6 — el hero adopta la config de Pato del laboratorio: elevación
  58°, FOV 28°, 28 teclas C2–B5 (objetivo 39 px por blanca), profundidad 4.4,
  canto 0.96, negras 0.58/0.62, tinta 0.045, bisel 0.05, redondeo 0.085, presión
  3° y spill 84/40; el sitio deja de dibujar tapas y el lab pasa a estos valores
  como "Sitio".
- 2026-12-04: v2.7 — el lab gana tres sonidos sobre el mismo teclado (piano
  sampleado, Rhodes y Hammond sintetizados) y música de fondo con dos piezas
dominio público secuenciadas con el sampler y las teclas animadas; `settingsObject()` incluye `instrument` y `music`.
- 2026-12-04: v2.8 — Rhodes y Hammond pasan de síntesis a samples (jRhodes3c
  CC BY 4.0 y FreePats CC0) en `vendor/samples/`; la música de fondo usa el
  sonido elegido y las teclas se animan desde el reloj de audio, con el loop
  decidido en el loop de animación.
- 2026-12-04: v2.9 — el pie del póster concentra los controles: selects nativos
  de sonido/tema estilizados como texto, play/stop (cuadrado) y los iconos de
  sonido/letras del landing; el panel de Audio queda solo con el estado y se
  retiran los chips y el select/play duplicados.
- 2026-12-04: v3.0 — los controles del pie llegan al landing: sonido y tema como
  `<select>` nativos con tipografía del cover (texto a la derecha, opacidad como
  único hover/foco), play/stop y letras como iconos de 24 px con gap de 16, y el
  mute del hero se retira. El hero gana los tres samplers y el motor de música
  del lab (segundo `Performer` sobre el buffer compartido, `musicOffset()` para
  retomar la pieza al cambiar de sonido) y `tracks.js` + `vendor/samples/` pasan
  a ser compartidos por el sitio y el laboratorio.
- 2026-12-09: v3.1 — la tecla pisada estrena paleta `PRESS` (la blanca se sombrea,
  la negra se aclara) independiente de `HOVER`; la música la recibe por
  `keys.held`, sin tocar `piano/music.js`.
- 2026-12-09: v3.2 — el teclado de la computadora pasa al layout de tres filas del
  3D Piano Player (la negra sobre su blanca, sin Shift), cubre C2–G4 y deja
  Ab4–B5 para el puntero; las teclas sin atajo conservan un plano de letra en
  blanco.
- 2026-12-09: v3.3 — las flechas `←`/`→` corren la octava del layout (C2/C3/C4)
  y las letras se reetiquetan, así toda tecla tiene atajo en alguna posición.
- 2026-12-09: v3.4 — la octava se vuelve visible y usable desde el pie: un tercer
  `.cover-select` (`#octave-picker` / `#octave-select`, `8va 0` / `8va 1` /
  `8va 2`) entre el tema y el play, oculto en touch como el botón de letras.
  Flechas y select comparten `setOctave()` en `piano/input.js` (clamp 0–2, no-op
  si no cambia) y `piano.js` sincroniza el select cuando el cambio viene de las
  flechas. `controlTarget()` deja de rendir las flechas ante un `button` con foco:
  siguen funcionando después de clickear "Letras" o play.
- 2026-12-09: v3.5 — el ajuste manual de octava se retira: el layout queda fijo
  una octava abajo (`TYPED_SHIFT = -12`), con la fila QWERTY/números en C2–B2 y la
  fila `I 9 O 0...` en C3–G3; la fila `Z S X D...` cae en C1 y no se usa, y A3–B5
  quedan solo para el puntero. Se van el menú `8va`, las flechas, `setOctave()` y
  `refreshLetters()`.
- 2026-12-09: v3.6 — el layout vuelve a su base natural C2, con las tres filas
  continuas: `Z S X D C V G B H N J M` (con `S D G H J` como negras) en C2–C3,
  `Q 2 W 3 E R 5 T 6 Y 7 U` en C3–B3 e `I 9 O 0 P [ = ]` en C4–G4. Sin ajuste
  manual; A4–B5 quedan para el puntero.
