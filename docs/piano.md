# Piano: teclado del hero y laboratorio

Todo lo que toca el teclado 3D del cover y el laboratorio publicado. La geometría es
la misma en los dos: `piano-lab/` es el banco de pruebas del sitio.

Archivos: `piano.js` (entry del hero), `stage.js` (pantalla completa del hero),
`piano/` (core compartido), `piano-lab/` (laboratorio), `vendor/three/`,
`vendor/piano/`, `vendor/samples/`, `vendor/tracks.js`, y en `styles/` las reglas
del keybed, del pie del cover y del stage (`styles/cover.css`).

## Módulos

El teclado está partido en un core sin DOM (`piano/`) y dos entries que deciden el
layout: `piano.js` (sitio) y `piano-lab/piano-lab.js` (laboratorio).

| Archivo | Qué hace |
|---|---|
| `piano/config.js` | Constantes y `createConfig(overrides)` → `{ P, COLOR, HOVER, PRESS }`. |
| `piano/geometry.js` | `keyShape`, `blockGeometry`, `whiteLayout`, `midiOf`, `clamp`. |
| `piano/audio.js` | Mezcla, voz de piano, sampler, motor de notas, `createAudio`. |
| `piano/music.js` | Piezas de `vendor/tracks.js` y el bucle visual de las teclas. |
| `piano/labels.js` | Canvas de las letras y su tamaño en pantalla. |
| `piano/input.js` | Puntero multitouch y teclado de la computadora. |
| `piano/scene.js` | `createScene(...)`: keybed, cámara, letras, el mapeo de puntero opcional y frame loop. |

El hero suma `stage.js` (solo sitio, no lo carga el lab): mueve el keybed y la
fila de controles a un overlay fijo y maneja el Fullscreen API, la rotación en
vertical y el mapeo del puntero. No es parte del core porque solo el sitio tiene
cover y pie.

Reglas que sostienen el split:

- **Sin build**: módulos ES nativos. `piano.js` y `piano-lab.js` se cargan con
  `type="module"`; nada de `document` ni `window` a nivel de módulo en `piano/`, para
  que el arnés de paridad los importe en Node.
- **La config se inyecta**: `createConfig()` devuelve objetos mutables. El sitio usa
  los defaults y el lab los muta desde los sliders; `build()` los lee en cada llamada.
- **La escena renderiza, el entry decide el layout**: el sitio deriva la cantidad de
  teclas del ancho (`round(width / 39)`, 7–28); el lab de `P.keys` + `P.start` +
  `P.caps` + `P.bleed`.
- **Las voces de sintetizador se inyectan**: `createAudio({ voices })` recibe
  `{ piano, rhodes, hammond }`. El sitio pasa **solo** la voz de piano, así que Rhodes
  y Hammond siguen mudos hasta que carga su sample; el lab agrega las suyas desde
  `piano-lab/lab-voices.js`. La voz de piano es siempre la del sitio
  (`createPianoVoice`: `PeriodicWave` + ruido de martillo + reverb por convolución +
  pan), también en el lab: ahí reemplaza al triángulo simple que había antes.
- **Un objeto `keys`** (`{ byMidi, target, held }`) rompe el ciclo escena ↔ música: la
  música avisa qué teclas pisa y la escena las pinta.
- El arnés `tools/piano-parity.mjs` (`npm run check:piano`) compara geometría, keybed,
  cámara, proyección, presets del lab y secuencias contra el código anterior.
- `tools/piano-music-check.mjs` (`npm run check:music`) simula la música con un
  `window.Piano` falso y afirma que nunca suena más de una secuencia a la vez. Cubre el
  caso que se colaba: cambiar a un sampler que falló dejaba sonando el anterior, y el
  siguiente cambio creaba un instrumento nuevo sin parar el viejo. `ensureMusicInstrument`
  para el instrumento saliente antes de reemplazarlo y `setInstrument` para la música
  cuando el sampler elegido no puede cargar.
- `tools/audio-check.mjs` (`npm run check:audio`) reproduce la matemática del sampler
  y suma los envelopes de acordes y de las diez piezas; aplica la cadena maestra y
  afirma que la salida nunca pasa de 1.0. También avisa de las notas fuera del rango
  del sampler.

## Render: three.js y materiales

- **three.js r186** vendorizado en `vendor/three/` (`three.module.min.js` +
  `three.core.min.js`, MIT).
- Las teclas son **procedurales, sin textura**.
- Cada blanca es un bloque crema extruido con bisel, apoyado en una **placa negra**
  más ancha: el borde de la placa es la línea de tinta entre teclas y el borde
  inferior es el labio bajo el canto.
- Cada negra es un bloque redondeado encima, con sombra de contacto.
- Materiales `MeshBasicMaterial` planos, **sin luces** (el color del dibujo se
  mantiene exacto):
  - tapa `#f7ead3`
  - canto `#dcc49c`
  - negras `#352b26` / `#16100f`
  - tinta `#120d0c`
- `img/piano-keys.jpg` sigue siendo el fallback sin JS. El vendor de PianoKeys
  (`@jesperdj/pianokeys`, la versión SVG) ya no está en el repo.

## Cantidad de teclas y ancho del keybed

- La cantidad de teclas visibles se adapta al **ancho del keybed**: 7–28, objetivo
  39px por blanca, rango C2–B5.
- El canvas es el contenido del cover más `--keys-bleed-x` por lado (el spill
  clampeado a `(100vw - 100%) / 2`).
- A 1440 son **28 teclas de 39px sobre 1096px** (56px más ancho que el cover de
  1040).
- En mobile el keybed queda full-bleed de 0 al viewport y no ensancha el documento.
- `piano/scene.js` reconstruye las mallas cuando cambia la cantidad.

## Geometría (medida en anchos de tecla blanca, `P`)

Todo se mide en `P` = ancho de una tecla blanca (`piano/config.js`):

- elevación **58°**
- campo de visión horizontal **28°** (el ojo de pez: a 19° casi no hay abanico, a 53°
  los extremos se acuestan)
- profundidad **4.4**
- canto **0.96**
- negra **0.58**
- tinta **0.045**
- bisel **0.05**
- redondeo **0.085**
- presión **3°**

El keybed termina en la primera y la última tecla, **sin tapas de caja**: el borde se
lee como un corte del póster.

La tabla calibrada del raster queda como referencia histórica en
`specs/archive/piano-tracing-eval.md`. La implementación vigente está en
`specs/piano-3d.md`.

## Cámara

- `PerspectiveCamera` con **frustum asimétrico armado a mano**
  (`projectionMatrix.makePerspective` sobre las esquinas del keybed en espacio
  tangente): así el keystone queda exacto y el teclado entra completo en cualquier
  ancho.
- La distancia sale del FOV (`visible / 2 / tan(fov/2)`).
- La cámara va **centrada en el keybed** (`x = keys / 2`): con la cámara en el borde
  la perspectiva sale asimétrica.
- Si se toca la cámara, recalcular `tanExtents()` y **no** llamar
  `updateProjectionMatrix()` después.

## Teclas: press y hover

- El efecto es 3D: cada tecla (con su placa de tinta y su sombra de contacto) gira
  sobre su borde trasero (`rotation.x` positivo, spring de **240/24**), **3°** las
  blancas y **2.52°** las negras.
- El color también cambia, con **dos paletas** en `piano/config.js`: `HOVER` para el
  puntero que pasa por arriba y `PRESS` para la nota que está sonando (click,
  teclado de la computadora o música de fondo).
- El hover es el tono claro: cada tecla tiene materiales propios y `state.h`
  interpola de la tapa/canto base al tono de hover. Las negras pasan de `#352b26` a
  `#584840`, que es lo que las hace legibles.
- La pisada va al revés que el hover, para que no se confundan: la blanca se
  **sombrea** (`#dcc396` de tapa, `#bfa06e` de canto) y la negra se **aclara**
  (`#74604f` / `#3a2e27`). Contra el reposo son unos 13 puntos de L* en la blanca y
  24 en la negra: la tecla que suena se separa de sus vecinas de un vistazo.
- Cada tecla lleva un factor por efecto —`state.h` y `state.press`— y los materiales
  se pintan encadenados `base → hover → press`: una nota sostenida se lee como
  pisada aunque el puntero siga encima, y al soltarla vuelve al hover si el mouse
  está ahí o al reposo si no.
- La música solo escribe en `keys.held` / `keys.target`, así que las teclas que pisa
  sola salen con la paleta pisada sin código extra.
- La escena mapea cada nota a su `THREE.Group` y `keyStates`; no hay SVG ni clases
  `is-hover` / `is-pressed`.
- La escena solo renderiza cuando una tecla se mueve (`dirty` / spring) y respeta
  `prefers-reduced-motion` (salto instantáneo, también en el color).

## Letras de las teclas

- Son **decals**: `PlaneGeometry` + `CanvasTexture` de 64×64, cacheadas, hijas del
  `Group` de cada tecla.
- Siguen la perspectiva y el press; el plano se estira en z por `1/sin(58°)` para
  compensar el escorzo.
- El "grabado" es una sombra horneada en el canvas.
- Se muestran con el botón de letras (`#letters-toggle`), **apagadas por defecto**.

## Teclado de la computadora

- El hero responde al teclado físico mientras el keybed esté en pantalla o hasta
  medio viewport por debajo.
- Usa el **layout de tres filas del 3D Piano Player**
  (borjamorales.com/3d-piano-player), el estándar de "musical typing": la negra va
  en la fila de arriba de su blanca, así que **no hace falta Shift**. El layout va
  en su base natural C2: la fila `Z S X D C V G B H N J M` (con `S D G H J` como
  negras) cubre **C2–B2**, la fila `Q 2 W 3 E R 5 T 6 Y 7 U` cubre **C3–B3** y la
  fila `I 9 O 0 P [ = ]` cubre **C4–G4**; la coma repite el C3 de `Q`.
- No hay ajuste manual de octava: ni menú en el pie ni flechas.
- Todo por `event.code` (posición física; las leyendas de puntuación `[`, `=`, `]`
  siguen el layout US).
- A4–B5 quedan sin atajo (solo puntero) y conservan un plano de letra en blanco, así
  que el grafo del keybed no cambia. A 1440 hay 32 notas con etiqueta: las 12 de
  C2–B2, las 12 de C3–B3 y las 8 de C4–G4.
- Ignora `event.repeat`, `meta`/`ctrl`/`alt`, campos de texto
  (`document.activeElement`) y `<dialog open>`; `blur` / `visibilitychange` liberan
  todo.
- `keydown` / `keyup` llaman a `press` / `unpress`, y una nota sostenida se pinta con
  la paleta pisada (`PRESS`) porque el giro solo no basta.

## Sonido

- Piano **sampleado**: `vendor/piano/piano.js` (MIT de musictheory.net) +
  `piano.mp3` de 314 KB (CC BY 4.0 de Mats Helgesson).
- Todo entra a un **bus maestro** (`piano/audio.js`): dry 0.85 + reverb 0.2, limitador
  (-3 dB, 20:1, ataque 1 ms) y soft-clip de seguridad. El sampler del teclado, la
  música y las voces sintetizadas comparten la cadena; antes el teclado iba directo a
  `ctx.destination` y un acorde de tres notas recortaba.
- Fallback sintetizado Web Audio (`PeriodicWave`, reverb por convolución) mientras el
  MP3 carga o si falla; el hover usa el sintetizado.
- **No hay librería de audio**: Tone.js se descartó por peso y el sampler es el módulo
  MIT copiado en `vendor/piano/`.
- El MP3 se precarga al cargar la página; el `AudioContext` se desbloquea en el primer
  `pointerdown`.
- El hover de mouse también suena (más suave, al cambiar de tecla y con un piso de
  **40ms**). El primer `pointerdown` en cualquier parte desbloquea el `AudioContext`,
  así que el hover previo a ese gesto puede quedar silencioso.
- Una nota dura lo que dura el click (con release real) y su volumen depende de dónde
  se golpee la tecla (UV del raycaster). En touch suena al presionar y cada dedo es un
  puntero propio, así que dos o tres dedos hacen acorde; un toque de menos de **700ms**
  conserva la cola hasta `TAP_MS` (`audio.releaseLater`). Si el dedo se mueve más de
  10px el gesto pasa a glissando y la nota cambia de tecla al deslizar; un scroll la
  corta con el `pointercancel`.

## Música de fondo

- Toca diez piezas de dominio público: Gymnopédie No. 1, Clair de Lune (16 compases),
  Träumerei, Preludio BWV 846, Preludio Op. 28 No. 4, Für Elise, The Entertainer,
  Maple Leaf Rag, Kitten on the Keys y 12th Street Rag (las cuatro últimas son el
  lado jazz-age de la lista).
- Suena con el sampler del sonido elegido, en un segundo `Performer`, y anima las
  teclas desde el reloj del `AudioContext`.
- Las secuencias viven en `vendor/tracks.js` (sin audio grabado, ~340 KB), compartidas
  por el lab y el landing; se cargan con `import()` en tiempo ocioso.
- Salen de MIDI de Mutopia/Commons convertidos con
  `[midi, velocity, start, duration]`.
- Los MIDI de Mutopia traen velocidad fija y ningún CC64, así que al generarlas se les
  sintetiza el pedal y la dinámica por acento métrico + voz superior. En las piezas
  clásicas es **un pedal por compás** (tope 2–3 s); en las rags y las piezas de
  jazz-age, cuyos compases 2/4 son cortos y cromáticos, va **uno por tiempo**
  (tope 1.5–2.5 s) para que no se apelmacen las disonancias.
- Las notas fuera del sampler (34–96) se mueven de octava.
- Elegir otro tema mientras suena cambia de tema sin parar.
- Cambiar de sonido retoma la misma pieza **en el mismo punto** con el sampler nuevo:
  `musicOffset()` arma una secuencia parcial desde el compás en curso; si el sampler
  todavía carga, queda en cola y arranca sola.
- Abrir un video en el visor de medios la detiene: `script.js` emite
  `piano:music-pause` en `document` y `piano.js` llama a `music.stop()`.

## Controles del pie del cover

- El pie del cover tiene la misma fila de controles que el lab —`#sound-select`,
  `#music-track`, `#music-toggle` y `#letters-toggle`— más `#fullscreen-toggle`,
  todos **ocultos hasta que la escena 3D arranca**.
- Sonido y tema son menús propios (`.cover-select`): un botón con el valor en
  la tipografía del cover y una lista de papel (`.cover-select-menu`) en lugar del popup
  del sistema. El `<select>` nativo queda oculto como fuente del valor —elegir una
  opción le escribe el valor y dispara `change`— y es el fallback si `script.js` no
  corre. El play/stop y las letras son iconos de 24px (32px en touch).
- **Pantalla completa** (`#fullscreen-toggle`) es solo icono: expandir en reposo y
  contraer en el stage, sin texto visible ni tooltip. `aria-pressed` dice si el
  stage está abierto y el `aria-label` invisible se traduce en `i18n/en.js`. Va al
  final de la fila, después de las letras, y **solo se muestra en puntero coarse**
  (mobile/tablet): en desktop queda oculto y el stage no se abre.
- El menú abre hacia arriba (las teclas están abajo) y se voltea si no hay espacio;
  en mobile se ancla a la izquierda y en desktop a la derecha. Se arma al abrir, así
  que toma el idioma vigente, y el ancho del botón se fija al de la opción más larga
  para que el pie no se mueva al elegir.
- En mobile (≤767px) el botón de letras **no se muestra**, y tampoco en cualquier
  pantalla touch: mapea el teclado físico, que un teléfono no tiene. La fila tampoco
  envuelve, y el preludio se abrevia `Op. 28/4` para que el botón no reserve el ancho
  de su nombre completo.
- En mobile (≤767px) el pie se lee en tres líneas: `Concepción, Chile · Clases
  online` (el `·` del kicker), la fecha y los controles.
- El **mute del hero se quitó**: el visitante silencia el teclado con el volumen del
  dispositivo.

## Pantalla completa

- `#fullscreen-toggle` mueve el keybed y `#cover-tools` a `#piano-stage`, un overlay
  fijo hijo de `<body>` con `role="dialog"`, `aria-modal` y
  `aria-label="Piano a pantalla completa"`. Al salir vuelven a `#cover` y al pie, en
  la misma posición (los padres y hermanos se guardan al crear el stage). El icono
  **solo se muestra en puntero coarse**: en desktop queda oculto y el stage no se
  abre.
- En el stage el keybed llena el alto disponible (`aspect-ratio: auto`, `margin: 0`,
  `overflow: hidden`, `touch-action: none`) y la fila queda en una barra al pie con
  la tipografía del cover. Los menús del pie abren hacia arriba y a la izquierda
  —el flip de `script.js` mide en pantalla y la rotación lo invalida— y su alto se
  limita a `calc(100dvw - 120px)` en vertical.
- **Fullscreen nativo** (`requestFullscreen` sobre el stage) donde existe:
  Chrome/Edge/Android y Safari moderno de desktop/iPad. En Android con puntero
  coarse se pide `screen.orientation.lock("landscape")`; si falla, se ignora.
- **iPhone**: Safari no soporta `Element.requestFullscreen` ni el lock, así que el
  overlay CSS (`position: fixed`, `100dvh`, z-index 1000) es el fallback y el chrome
  del navegador sigue visible.
- **Vertical en touch** (`@media (orientation: portrait) and (pointer: coarse)`): el
  stage se rota 90° (`width: 100dvh`, `height: 100dvw`,
  `translate(-50%, -50%) rotate(90deg)`) para que el keybed ya quede landscape; el
  usuario gira el teléfono para tocarlo. La cantidad de teclas sigue saliendo del
  ancho local (`round(width / 39)`, 7–28), así que se ven todas las del keybed,
  adaptadas al largo de la pantalla. En landscape el stage vuelve a `inset: 0` con
  el mismo tamaño local, así que el keybed no se reconstruye al girar.
- La rotación rompe `getBoundingClientRect()` del canvas (devuelve el AABB del
  elemento rotado), así que `piano.js` pasa `pointer.map` a `createScene` y
  `keyAtPoint` usa coordenadas locales cuando el mapa devuelve un punto:
  `x = clientY - rect.top`, `y = rect.width - (clientX - rect.left)`, tamaño
  `canvas.clientWidth/clientHeight`. Sin mapa (cover, lab) el camino es el rect de
  siempre. La media query está duplicada en `stage.js` y `cover.css`.
- Mientras el stage está abierto, `stage.js` fija el `body` (`position: fixed`,
  `top: -scrollY`) para que la página no scrollee, marca `inert` a los demás hijos
  de `<body>`, enfoca el toggle y encierra el foco ahí. Al salir restaura el scroll
  con `scroll-behavior: auto` para que no anime el salto.
- Se sale con el mismo icono (contraer), con `Esc` (listener en burbuja que respeta
  el `defaultPrevented` de los menús) o con el gesto/tecla nativa
  (`fullscreenchange`); el flag `closing` evita el doble teardown.
- En mobile la fila del pie pasa a cuatro controles; a 320px entra por un par de
  píxeles en el padding y `@media (max-width: 359px)` baja el gap a 8px.

## El teclado se sale del cover

- `.cover` usa `overflow: visible`, `padding-bottom: 0` y un `margin-bottom` que
  reserva la salida inferior.
- `.cover-keys` toma márgenes negativos (`--keys-bleed-x` / `--keys-spill-y`), con
  `--keys-bleed-x: min(var(--keys-spill-x), (100vw - 100%) / 2)`, y baja por debajo
  del borde con el canto sobre el fondo oscuro.
- **No es full-bleed a 1440**: el keybed solo sobresale ~28px por lado (84px de spill
  sobre el contenido, 56px más ancho que el cover de 1040).
- En mobile el clamp lo deja full-bleed (0…viewport) para que no se corten las teclas.
- `html { overflow-x: hidden }` evita que un overflow ensanche el layout y descoloque
  los `fixed`.
- El grano del papel (`.cover-keys::after`) se apaga en 3D.

## Peso y alternativas

- three.js ~194 KB gzip + `piano.js` + `piano/` ~20 KB gzip (core compartido, algo
  más pesado que el `piano.js` monolítico porque ahora también trae lo que usa el lab)
  + sampler ~3.4 KB + MP3 314 KB.
- El peso es deliberado. Si importa, la alternativa liviana es el prototipo CSS 3D de
  `refs/piano3d/` (~7 KB de JS, sin three.js); el prototipo del look actual es
  `refs/piano3d/toon.html`.

## `piano-lab/`

- Laboratorio publicado del teclado en `/piano-lab/` (**noindex**): la UI del mismo
  core (`piano/`), con los sliders, presets, rango y medidas que el sitio no tiene.
- Controles: sliders de cámara/teclas/color/layout, toggles de sombra/letras/audio,
  **Restablecer** a los valores del sitio y **Copiar ajustes**, que copia
  `const PIANO_LAB = {…}` con todas las settings.
- **Medidas** muestra px por blanca, ancho del keybed, aspecto y fps.
- El **teclado de la computadora** del lab toca con el mismo layout de tres filas
  del sitio.

### Rango, recorte y tapas

- **Rango** elige 1–4 octavas y mueve la ventana con los botones `◀ 8va` / `8va ▶`
  (tope C2–B5, el del sampler; la ventana siempre empieza en un C).
- **Recorte** corta a mitad de tecla en cada borde.
- **Tapas** prende/apaga los bloques de tinta de los extremos (apagadas, el borde se
  lee como un corte del póster). Cuando están prendidas van **fuera del keybed
  (0.45)**; el sitio ya no las usa.

### Presets

- Los presets **Sitio / Cómic / Poster / Bloque / Finas** cambian solo teclas y cámara.
- Se pueden guardar con nombre en `localStorage` (`piano-lab:presets`).
- **Comic Piano** (la config de Pato) va fijo entre los guardados y no se borra; si un
  preset local ya usa ese nombre se renombra a `Comic Piano-1`, `-2`, … al cargar.

### Sonidos del lab

El pie del póster elige el sonido del mismo teclado:

- **Yamaha CF-3** — Maestro Concert Grand de Mats Helgesson, CC BY 4.0.
- **Rhodes** — jRhodes3c de Jeff Learman, CC BY 4.0.
- **Hammond** — FreePats Drawbar Organ, CC0.

Los samples de Rhodes/Hammond viven en `vendor/samples/` y los sintetizadores Web Audio
(`piano-lab/lab-voices.js`) quedan como fallback mientras cargan. Esos dos
sintetizadores son **solo del lab**: en el sitio solo el piano tiene fallback.

### Pie del póster

- Es una sola línea tipográfica, de izquierda a derecha: **sonido** y **tema** como
  `<select>` nativos vestidos con la tipografía del póster.
- El rótulo muestra la elección y cambia al click; la opacidad es el único hover y
  foco (sin subrayado ni anillo: los dos dibujaban la caja, que es más ancha que el
  texto, y Chrome marca `:focus-visible` en un select incluso al clickear).
- Sin chevron ni menú propio, con el texto alineado a la derecha para que el hueco de
  la opción más larga no rompa el gap.
- Al final van los dos iconos, **play/stop** (cuadrado al sonar) y **letras**; todo en
  cajas de 24px con el mismo `gap`, así que los iconos y los rótulos comparten línea
  base y ritmo.
- El pie del lab **no** lleva la línea superior que sí tiene `.cover-foot` en el sitio.
- El **mute** ya no vive en el pie: es el checkbox **Sonido del teclado y la música**
  del panel de Audio.

## Referencias

- `specs/piano-3d.md` — implementación actual (three.js + samples).
- `specs/piano-hero.md` — spec del teclado al pie del hero.
- `specs/archive/piano-hero-interactive.md` — versión con capa SVG (superseded).
- `specs/archive/piano-tracing-eval.md` — tabla calibrada del raster (histórica).
- `refs/piano3d/toon.html` — prototipo histórico del look; `vercel.json` redirige esa
  URL a `/piano-lab/`.
