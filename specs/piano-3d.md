# Spec — Teclado del hero en 3D (three.js + samples)

| | |
|---|---|
| Estado | v1.0 — implementado; pendiente revisión visual del usuario |
| Fecha | 2026-12-03 |
| Base | `specs/piano-hero-interactive.md` (histórica, superseded) y `specs/piano-tracing-eval.md` (geometría medida) |
| Archivos | `piano.js`, `styles.css`, `index.html`, `vendor/three/`, `vendor/piano/`, `vercel.json`, `THIRD_PARTY_NOTICES.md`, `AGENTS.md` |
| Fuera de deploy | `refs/` (prototipos CSS 3D y three.js) y `specs/` |

## 1. Objetivo

Reemplazar la capa SVG plana sobre `img/piano-keys.jpg` por un teclado 3D real,
manteniendo el dibujo a mano como textura y el look cartoonish. La escena usa
three.js para la cámara en perspectiva, las luces y las sombras; el sonido pasa
de síntesis pura a un piano sampleado, con la síntesis como fallback y para el
hover. La imagen sigue siendo el fallback sin JS.

## 2. Referencias evaluadas

| Referencia | Aporte | Costo medido |
|---|---|---|
| [Animorio — The piano keyboard](https://animorio.com/en/animations/piano-keyboard/) | Teclas que bajan girando sobre su cola, canto frontal, laterales, sombras y spring en CSS 3D | Demo 9.8 KB + GSAP 28 KB |
| [Ryosuke — Making a 3D Piano with Three.js](https://whoisryosuke.com/blog/2024/making-a-3d-piano-in-threejs/) | El pivote de la tecla va en la parte trasera, no en el centro | three.js |
| [Three.js Piano Visualizer](https://threejsdemos.com/demos/audio/piano) | Bisagra + Raycaster + Web Audio | three.js |
| [CSS 3D Lab — keycaps](https://css3dlab.edgarasneverdauskas.com/models/keycaps/) | Caras laterales extruidas con `clip-path`; útil para el prototipo CSS | MIT, 194 líneas |
| [musictheory/piano.js](https://github.com/musictheory/piano.js) | Sampler MIT + 314 KB de samples (13 zonas, 22.05 kHz, loops) | 314 KB + 11 KB |
| [smplr / SplendidGrandPiano](https://github.com/danigb/smplr) | Samples de Steinway por nota | ~30 KB de librería + cientos de KB de samples |

Medición propia de three.js r186 vendorizado: `three.module.min.js` 89.9 KB gzip +
`three.core.min.js` 104.3 KB gzip = **194 KB gzip**. Un bundle tree-shaken ronda
139 KB según benchmarks. El sitio actual pesa ~30 KB gzip en total.

## 3. Decisión

Se compararon cuatro combinaciones:

| Opción | JS | Audio | Total aprox. |
|---|---:|---:|---:|
| CSS 3D + synth | 6.9 KB | — | ~7 KB |
| CSS 3D + samples | 10.3 KB | 314 KB | ~324 KB |
| three.js + synth | 205 KB | — | ~205 KB |
| **three.js + samples** | **205 KB** | **314 KB** | **~519 KB** |

Se eligió **three.js + samples** por el salto visual (perspectiva, luces y sombras
reales) y el sonido sampleado. El peso es deliberado: three.js se vendoriza sin
build y el MP3 se cachea 7 días. La alternativa liviana queda documentada en
`refs/piano3d/` (prototipo CSS 3D, ~7 KB de JS).

## 4. Implementación

### 4.1 Vendor

- `vendor/three/three.module.min.js` + `vendor/three/three.core.min.js`: three.js
  r186 (0.186.1), MIT. El import del módulo se reescribió de `./three.core.js` a
  `./three.core.min.js` para usar el core minificado. Se importa desde `piano.js`
  con `import * as THREE from "./vendor/three/three.module.min.js"`.
- `vendor/piano/piano.js`: copia del sampler MIT de musictheory/piano.js.
- `vendor/piano/piano.mp3` (314 KB) + `piano.json` (710 B): samples CC BY 4.0 de
  Mats Helgesson. El sampler se carga como script clásico en `index.html` (deja
  `window.Piano`) antes del módulo `piano.js`.
- `vendor/pianokeys/` queda en el repo pero ya no se carga.

### 4.2 Escena

- Unidades: 1 unidad = 100 unidades de viewBox (`VB = 0.01`). El teclado mide
  `boundary * VB` de ancho y `KEY_BOTTOM * VB = 2.535` de profundidad.
- Cada tecla es un `THREE.Group` con pivote en su borde trasero:
  - **Blanca:** cuerpo `BoxGeometry(width, 0.12, depth)` con la cara superior en
    `y = 0`; tapa `ShapeGeometry` con la forma medida y muescas bajo cada negra;
    franja de tinta en el borde frontal inferior.
  - **Negra:** cuerpo `BoxGeometry(width, 0.09, depth)` elevado (`y = 0..0.09`);
    tapa `ShapeGeometry` de rectángulo redondeado; laterales y frente oscuros.
- Las tapas usan `CanvasTexture` con el recorte del raster:
  - `IMG_SCALE = 1600 / 1040`; blanca `[x, 0, w, KEY_BOTTOM]`; negra
    `[x, BLACK_KEY_TOP, w, BLACK_KEY_BOTTOM - BLACK_KEY_TOP]`.
  - UVs `u = x / width`, `v = 1 - y / height` (la imagen tiene el fondo de la
    tecla arriba); `SRGBColorSpace` y anisotropía del renderer.
- Cámara `PerspectiveCamera(30, aspect, 0.1, 50)` a distancia 4.15 y elevación
  **42°**; target `(0, 0, depth / 2)`. La escena se centra en x.
- Luz `AmbientLight(0xffffff, 0.55)` + `DirectionalLight(0xfff2dd, 0.6)` desde
  `(-3.5, 7, -4.5)`, con `PCFSoftShadowMap` 2048, `bias -0.0005` y
  `normalBias 0.02`. Las negras proyectan sombra sobre las blancas y el keybed.
- Keybed: caja oscura bajo las blancas (`y = -0.12`), con margen de 0.2 unidades;
  el fondo rojo del cover queda alrededor.
- Renderer `alpha: true`, `setClearColor(0, 0)`, `SRGBColorSpace`,
  `NoToneMapping`, `devicePixelRatio` cap 2. El canvas es transparente; el
  crimson y el grain del cover siguen visibles.
- La escena solo renderiza cuando una tecla se mueve (`active`) o hay un cambio
  (`dirty`); no hay loop de render continuo.

### 4.3 Responsive

- N de teclas visibles: objetivo 48 px por blanca, N limpios 7/10/14/16; el corte
  es el borde de la N-ésima blanca (sin fade).
- `--keys-aspect = 5.2 * boundary / 1040` en el contenedor; la cámara actualiza
  su `aspect` con el tamaño real. La escena se reconstruye solo cuando cambia N;
  en resize se actualizan renderer y cámara.
- El keybed y las teclas se centran; el ancho visible de la cámara queda ~90% del
  ancho del teclado y el alto proyectado llena el contenedor.

### 4.4 Interacción

- `Raycaster` contra las tapas (no contra los cuerpos): la tapa de la negra está
  elevada y gana sobre la blanca. La UV del impacto da la profundidad:
  `velocity = MIN + (1 - uv.y) * (MAX - MIN)`.
- `pointerdown` / `pointermove` / `pointerleave` en el contenedor; `pointerup` y
  `pointercancel` en `window` (capture), porque el release puede caer fuera.
- Mouse: press al bajar, release al soltar; glissando al arrastrar (unpress de la
  anterior + press de la nueva). Hover con `is-hover` visual (target 0.14) y
  sonido sintetizado suave, con piso de 40 ms.
- Touch: el press visual ocurre al bajar; el sonido al soltar si el dedo no se
  movió más de 10 px (tap). El tap se amortigua a los 700 ms.
- Cada tecla tiene un spring (`stiffness 240`, `damping 24`) que mueve
  `group.rotation.x` entre 0 y `-angle` (2.6° blancas, 2.2° negras). Con
  `prefers-reduced-motion: reduce` el salto es instantáneo.
- El primer `pointerdown` en cualquier parte desbloquea el `AudioContext`.

### 4.5 Sonido

- Default: sampler. `playNote` usa samples si `sample.ready`; si no, cae al synth
  (`PeriodicWave` + ruido de martillo + filtro por velocity + reverb por
  convolución). El hover usa siempre el synth (`synthPluck`).
- `noteEngine: Map<midi, "samples" | "synth">` garantiza que `stopNote` libere el
  motor que inició la nota, aunque los samples terminen de cargar a mitad.
- `loadSamples()` se llama al cargar la página: el `Piano.Instrument` crea el
  `AudioContext` suspendido, el XHR baja el MP3 y el JSON se aplica con
  `loadPreset`. `sampleNoteOn` reanuda el contexto en el gesto.
- El sampler usa `start(midi, velocity * 127)` y `stop(midi)`; el MP3 tiene 13
  zonas con loops y cubre MIDI 34–85 (el hero usa 48–74).
- El tap de touch programa `stopNote` a los 700 ms para no dejar voces sampleadas
  vivas.

### 4.6 Fallback y accesibilidad

- Sin JS, con WebGL no disponible o si la imagen no carga, se ve el `<img>`
  original de 16 teclas.
- `#cover-keys` sigue `aria-hidden="true"`; el teclado es decorativo y el sonido
  es un enhancement. No hay controles nuevos en el hero.
- El canvas tiene `touch-action: pan-y`; no se llama `preventDefault` en touch,
  así que el scroll vertical sigue funcionando.

### 4.7 Peso y cache

- three.js ~194 KB gzip + `piano.js` ~8 KB + sampler ~3.4 KB + MP3 314 KB.
- `vercel.json` cachea `/img/` y `/vendor/` 7 días.
- El MP3 se precarga en la carga de la página (decisión explícita: el usuario
  eligió samples). Si se quiere priorizar el peso inicial, se puede mover
  `loadSamples()` al primer `pointerdown` y aceptar el synth en la primera nota.

## 5. Verificación

- `node --check piano.js` y `node --check script.js`.
- Visual en navegador real (sin Playwright ni capturas):
  - 7/10/14/16 teclas al redimensionar 320/375/480/672/840/1040/1440; el corte
    derecho termina en una blanca completa.
  - Las blancas tienen la muesca bajo cada negra; las negras se elevan, proyectan
    sombra y bajan con la bisagra; el release vuelve con spring.
  - Glissando con el botón apretado; release fuera del teclado; touch tap y scroll.
  - El sonido sampleado suena al click después de cargar; el hover usa el synth;
    el tap no queda sonando.
  - `prefers-reduced-motion: reduce`: sin spring, salto instantáneo.
  - Sin JS: se ve la imagen completa; el cover no cambia de layout.
  - ES/EN, visor y formulario intactos; consola sin errores.

## 6. Decisiones abiertas

1. **Cámara**: 42° es el punto de partida; se ajusta en la revisión visual.
2. **Altura de negras**: 0.09 unidades (~9 px a 1040) y grosor blanco 0.12.
3. **Sombras**: 2048 y la dirección actual; si lavan el dibujo, bajar la luz
   direccional o subir la ambiental.
4. **Samples**: 314 KB a 22.05 kHz; si el timbre no convence, se puede volver al
   synth puro o evaluar un subset de SplendidGrandPiano (más pesado).
5. **Peso**: three.js completo (194 KB gzip) vs un bundle tree-shaken (~139 KB)
   si el proyecto adopta un build step. Hoy no hay build.
6. **`vendor/pianokeys/`**: quedó sin uso; se puede borrar en un cambio aparte.

## 7. Historial

- 2026-12-03: prototipos aislados en `refs/piano3d/` (CSS 3D y three.js, con
  selector synth/samples); el usuario eligió three.js + samples; se integró al
  sitio y se agregó este spec.
