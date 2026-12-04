# Spec — Teclado del hero interactivo (PianoKeys sobre la imagen)

> Archivado: reemplazado por specs/piano-3d.md.

> **Superseded (2026-12-03):** la implementación actual es three.js + samples;
> ver `specs/piano-3d.md`. Este documento se conserva como historial de la
> versión con capa SVG.

| | |
|---|---|
| Estado | v0.10 — glissando, sustain, velocity, contorno cartoon y blancas con muescas bajo las negras, pendiente revisión visual |
| Fecha | 2026-12-03 |
| Base | `specs/piano-hero.md` v0.2, implementada en el PR #6 |
| Librería | `refs/pianokeys/` — `@jesperdj/pianokeys` 1.0.7, MIT, ES module, ~11 KB, sin dependencias |
| Archivos previstos | `piano.js` (nuevo), `vendor/pianokeys/index.js` + `LICENSE` (nuevo), `index.html`, `styles.css`, `THIRD_PARTY_NOTICES.md`, `AGENTS.md` |
| Fuera de deploy | `refs/` y `specs/` siguen excluidos por `.vercelignore` |

## 1. Objetivo

Mantener el teclado dibujado a mano del pie del cover (`img/piano-keys.jpg`) y sumarle una capa SVG transparente generada con PianoKeys, alineada con las teclas del dibujo. La capa aporta hit areas y highlights vectoriales translúcidos al pasar el mouse o presionar; el sonido sintetizado es parte de la interacción. La imagen sigue siendo la que se ve.

## 2. Estado actual

- v1 (PR #6): `.cover-keys` contiene un `<img src="img/piano-keys.jpg">` full-bleed, 1600×393, rojo recoloreado a `#c83d32`; `aspect-ratio: 5.2/1`, `min-height: 64px`, márgenes negativos; el primer `.spiral` se eliminó y quedan los otros cuatro.
- La imagen es un dibujo a mano: 15 teclas blancas, negras con altura ~59% de la blanca; a 1040px de ancho cada blanca mide ~69.3px. El asset está recortado al área de teclas, sin las bandas rojas superior/inferior de la fuente.
- La librería está en `refs/pianokeys/`, excluida del deploy. Es un módulo ES vanilla:
  - `new PianoKeys.Keyboard(container, options)` renderiza un `<svg>` con `viewBox`, sin `width`/`height`.
  - Opciones: `lowest`, `highest`, `keyStroke`, `whiteKeyFill`, `blackKeyFill`, `whiteKeyHighlightFill`, `blackKeyHighlightFill`, `keysAreRounded`, `keyWidth`, `keyHeight`, `blackKeyWidth`, `blackKeyHeightRatio`, `spacing`, `keyStrokeWidth`.
  - Métodos: `fillKey(name, fill?)`, `clearKey(name)`, `clearAllKeys()`, `setOnKeyClick`, `setOnKeyMouseDown`, `setOnKeyMouseUp`.
  - Detalles: marca C4 con un círculo gris `#EEE`; las teclas tienen `rx=2` fijo; los callbacks son de mouse, no pointer/touch; no trae estilos ni accesibilidad.
  - Los números de nota internos están una octava corridos respecto de MIDI estándar: `C4` interno = 48, MIDI estándar = 60. Para audio hay que sumar 12.
- El sitio no tiene build; `script.js` es un IIFE clásico. La librería es un módulo ES, así que se carga con `<script type="module">` y un archivo `piano.js` aparte.

## 3. Propuesta

### 3.1 Render híbrido

- El `.cover-keys` mantiene la imagen visible y suma la capa SVG:

```html
<div class="cover-keys" id="cover-keys" aria-hidden="true">
  <img src="img/piano-keys.jpg" alt="" width="1600" height="393">
</div>
```

- `piano.js` importa `PianoKeys` desde `vendor/pianokeys/index.js`, monta el teclado en `#cover-keys` y mueve el `<svg>` generado a una capa absoluta sobre la imagen.
- Sin JS se sigue viendo la imagen; la capa es un enhancement progresivo. No hace falta `<noscript>`.
- El contenedor pasa a `position: relative`; la imagen queda estática y el SVG se posiciona con `position: absolute; top: 0; left: 0; width: 100%; height: auto;`.
- El grano del cover no llega a la capa si el contenedor se posiciona; se agrega un grano local con `.cover-keys::after` (`var(--noise)`, `mix-blend-mode: multiply`, `opacity: 0.28`, `pointer-events: none`, `z-index: 2`) para que la imagen y el highlight mantengan la textura del póster.

### 3.2 Geometría calibrada sobre la imagen

El dibujo tiene **16 teclas blancas (C3–D5) y 11 negras**, no 15/10. La grilla uniforme anterior dejaba el límite de una blanca a ~38% de tecla de promedio (hasta 76% en D5) y las negras 17% más angostas; ver `specs/archive/piano-tracing-eval.md`.

- `DRAWN_KEYS` guarda los 27 pares `[x, ancho]` medidos en unidades del `viewBox` de 16 teclas, y `KEY_BOTTOM`/`BLACK_KEY_BOTTOM` las alturas. La geometría de los rects de PianoKeys se sobreescribe después de construir: las blancas pasan a `<path>` y las negras siguen como `<rect>`.
- **Blancas como `<path>` con muescas**: en el dibujo la tecla blanca es un rectángulo completo que sigue por debajo de las negras, pero su forma visible termina en el fondo de cada negra que la cubre. `whiteKeyPath(name, scale)` arma el `d` con una muesca por cada negra que se solapa (`[max(b.x, x), min(b.x + ancho, x1)]`), así las negras "restan" área en vez de taparla.
  - Como cada blanca es exactamente el hueco entre dos negras, cada muesca toca uno de los bordes de la tecla: por ese lado el path no sube hasta `y = 0` sino que arranca en el fondo de la negra (`BLACK_KEY_BOTTOM * scale`) y necesita **una sola** esquina redondeada, no dos. D3, G3, A3, D4, G4 y A4 tienen dos muescas (una por lado); el resto una.
  - Las esquinas de cada muesca se redondean con `Q` de radio `KEY_RADIUS = 5` (unidades del `viewBox`, sin escalar, igual que el `rx`/`ry` de las negras), así el arco de la blanca calza con la esquina redondeada de la negra.
  - El path cierra en `KEY_BOTTOM * scale` aunque el contenedor recorte el 21,5% inferior del SVG: el borde inferior de la blanca queda fuera de vista, pero el `bbox` del path sigue siendo el de la tecla completa.
- **Negras como `<rect>`**: se mantienen, con `x`/`ancho`/`alto` medidos y `rx`/`ry = 5`.
- Para mostrar N teclas, el borde derecho es el de la N-ésima blanca (`boundary = x + ancho`). La escala es `1040 / boundary`: la imagen se dibuja a `scale × 100%`, el contenedor usa `aspect-ratio: 5.2 × boundary / 1040` y el overlay `keyHeight = 255 × scale`; el `viewBox` sigue midiendo 1040 de ancho.
- N se limita a los valores limpios **7/10/14/16** (B3/E4/B4/D5): esos límites no tienen tecla negra, así el corte derecho termina en una blanca completa, sin media negra y sin fade.
- `keyWidth: 1040 / keys` se mantiene solo para fijar el ancho del `viewBox`; `x`/`ancho`/`alto` de cada tecla salen de la tabla. Se eliminó el ajuste `x - 1`.
- El círculo C4 se elimina después de montar; las negras conservan `rx`/`ry = 5`.

### 3.3 Colores y efecto de tecla

- La capa base es transparente: no pinta teclas ni rellenos permanentes.
- Una tecla que baja no se encoge: se oscurece bajo su propia sombra y se hunde. El relleno es un gradiente vertical `#key-shade` (tinta `#1a1513` de 0.55 a 0 arriba→abajo) que `piano.js` inyecta en `<defs>` y el CSS enciende por `fill-opacity`: 0 en reposo, 0.5 en hover, 1 en pressed.
- Press: `translateY(2px)`, contorno más marcado y el gradiente a full. Ya no hay `scale`, que encogía hacia el centro y solo movía el contorno hacia adentro.
- El contorno es una línea gruesa de marcador, no un rectángulo completo: `#key-edge-ink` / `#key-edge-cream` son degradados verticales con `stop-opacity` 0 arriba, 1 a partir de `EDGE_FADE = 0.18` de la altura. Así la marca superior desaparece y el trazo se funde con el dibujo en vez de cruzar una línea donde el teclado se junta con el resto del hero. La opacidad del estado va por `stroke-opacity` (0.55/0.7 hover, 0.8/0.9 pressed), que multiplica sobre el degradado.
- Grosor: 3px en hover y 5px en pressed, con `stroke-linecap/linejoin: round`. Todas las teclas (`rect` y `path`) llevan `vector-effect="non-scaling-stroke"`, así el trazo pesa lo mismo en desktop y en mobile en vez de encogerse con el `viewBox`.
- El contorno sigue la **forma real** de cada tecla: en las blancas es el path con muescas, así que el trazo baja hasta el fondo de la negra, rodea la muesca y vuelve a subir por el otro lado en vez de cruzar por debajo de la negra.
- Blancas: tinta; negras: crema. El dibujo, sus contornos negros y el grano siguen visibles; el efecto es de sombra/contorno, no de color plano.
- El fondo del contenedor sigue `var(--crimson)`.
- Si el efecto se ve muy fuerte o muy suave, se ajustan `SHADE_STOPS`, `EDGE_FADE`, los `stroke-width` (3–5) y los `stroke-opacity` en la revisión visual.

### 3.4 Interacción

- Pointer events delegados en el `<svg>` (mouse + touch), no los callbacks de mouse de la librería:
  - `pointerover` / `pointerout`: hover con la clase `is-hover` y sonido suave (`HOVER_LEVEL = 0.06`) cuando cambia la tecla, con un piso de `HOVER_GAP = 40ms` para que un barrido rápido no se vuelva una ametralladora. Solo el sonido exige `pointerType === 'mouse'`.
  - `pointerdown`: press con la clase `is-pressed` y `noteOn(note, velocity)`; en touch no suena todavía.
  - `pointermove`: en touch, si el dedo se mueve más de 10px el gesto es scroll y se cancela la nota pendiente.
  - `pointerup` / `pointercancel`: escuchados en `window` (capture), porque el release puede caer fuera del teclado. `noteOff` con release de 0.35s; si el puntero sigue sobre la tecla, vuelve a `is-hover`.
  - `pointerleave`: corta la nota en curso y limpia hover/press.
- **Glissando**: sin `setPointerCapture`. Al arrastrar con el botón apretado, el `pointerout` de la tecla que se deja y el `pointerover` de la que se pisa mueven la nota: `unpress` vieja + `press` nueva. El capture de puntero, que fijaba todos los eventos a la tecla inicial, era lo que lo impedía.
- Las teclas de la capa necesitan `pointer-events: all` y `cursor: pointer`; el `<svg>` raíz puede quedar en `pointer-events: none` para no bloquear el resto. Como hay dos tipos de elemento (path en las blancas, rect en las negras), los selectores de `styles.css` son de clase (`.cover-keys svg .key…`), no de tag.
- `keysByName` mapea cada nota a su elemento (`<path>` en las blancas, `<rect>` en las negras) para togglear `is-hover` / `is-pressed`; las clases `is-white` / `is-black` eligen el color del contorno.
- `keyAt(event)` resuelve la tecla con `closest("rect, path")` y exige `id`; devuelve `{ el, name, midi }`. Los pointer events siguen delegados en el `<svg>`, así que reemplazar los rects blancos por paths no pierde listeners.
- El pulso es `animation: key-glow 620ms` de una sola vez al entrar en hover, sobre `fill-opacity` (no sobre geometría); con `prefers-reduced-motion: reduce` se desactivan animación y transición.
- `nameFor(id)` mapea el id interno de la tecla (rect o path) a `C3`/`Db3`/… (la librería usa bemoles).
- `touch-action: pan-y` en el contenedor para no bloquear el scroll vertical; sin `preventDefault` en `pointerdown`.
- En touch, el sonido se dispara en `pointerup` y se cancela si el dedo se mueve más de 10px (`TOUCH_SLOP`), para que un scroll que empieza sobre una tecla no suene.
- Sin soporte de teclado/ARIA por tecla: el bloque queda `aria-hidden="true"` como enhancement decorativo. Si se agrega, se quita el `aria-hidden` y se ponen roles/labels.

### 3.5 Sonido

- Web Audio API, sin assets ni librería:
  - Un `PeriodicWave` por armónicos (`HARMONICS`, caída ~1/n^1.5) en vez de triángulo + octava: una cuerda percutida en un solo oscilador.
  - `noteOn` mantiene la nota en un `Map` de voces (tope `MAX_VOICES = 12`); el envelope tiene ataque de 6ms y `setTargetAtTime` con `DECAY_TAU = 1.1s`, así una tecla mantenida sigue decayendo.
  - `noteOff` usa `cancelAndHoldAtTime` (con fallback a `cancelScheduledValues`) y baja a 0.0001 en `RELEASE = 0.35s`. Antes toda nota decaía 0.9s fijo y soltar no hacía nada.
  - Reverb: `ConvolverNode` con un impulso de ruido generado en runtime (1.2s, decaimiento 2.6) y mezcla `REVERB_MIX = 0.22`. Cuesta ~3ms una vez y 0 bytes de descarga.
- **Velocity**: el nivel depende de dónde se golpea la tecla verticalmente, `MIN_VELOCITY = 0.07` arriba y `MAX_VELOCITY = 0.26` abajo, donde el dedo tiene palanca. Es lo que hace que el teclado responda a la mano.
- Hover de mouse: `HOVER_LEVEL = 0.06` con envelope propio (`HOVER_LENGTH = 0.55s`), sin entrar al mapa de voces.
- `AudioContext` se crea/reanuda en el primer `pointerdown` (gesto del usuario) en cualquier parte de la página. Antes de ese gesto el hover puede quedar silencioso por la política de autoplay del navegador. Si el constructor o el grafo fallan, se traga el error: el audio es un enhancement.
- Sin toggle de mute; si molesta, se agrega un botón pequeño.
- Frecuencia: `440 * 2^((midi - 69) / 12)` con `midi = Number(id) + 12` (corregir el offset de octava de la librería).

### 3.5.1 Librerías evaluadas (Context7) y descartadas

| Librería | Aporte | Costo medido | Veredicto |
|---|---|---|---|
| Motion 14.14 (`hover`, `press`, `animate` con springs) | Semántica de gesture ya resuelta (incluido el flag "el pointerup cayó dentro") y springs interrumpibles | El ESM es un grafo de módulos con imports bare (`motion-dom`, `motion-utils`): sin bundler no se puede vendorear. El único artefacto listo es el UMD `dist/motion.js`, 191 KB / **65 KB gzip** | No. El sitio entero pesa ~26 KB gzip |
| Tone.js 15.1 (`Tone.Sampler` + Salamander) | Piano grabado real, `triggerAttack(note, time, velocity)` | 345 KB / **80 KB gzip** + varios MB de samples | No para el hero |
| @use-gesture/vanilla | Modelo unificado de gestures | Duplicaría lo ya escrito a mano | No |

El umbral para revisar esto es que aparezca un build step en el proyecto: con bundler, Motion entra tree-shakeado en unos pocos KB y `hover`/`press` reemplazan el bloque de punteros completo.

### 3.6 Vendor y licencia

- Copiar `refs/pianokeys/index.js` a `vendor/pianokeys/index.js` sin modificar; copiar `refs/pianokeys/LICENSE` a `vendor/pianokeys/LICENSE`.
- `THIRD_PARTY_NOTICES.md`: agregar sección de PianoKeys (MIT, Copyright 2021 Jesper de Jong, upstream, versión 1.0.7, ruta del vendor).
- `AGENTS.md`: anotar que el teclado usa el módulo vendoreado como capa interactiva sobre `img/piano-keys.jpg`.

### 3.7 i18n, accesibilidad y performance

- Sin texto nuevo visible no hay claves ES; si se agrega un hint (“Click a key”) o un mute, agregar su clave en `script.js`.
- `aria-hidden="true"` en el bloque (decorativo); el contenido esencial no depende del teclado.
- Sin JS se ve la imagen; la capa SVG es solo un enhancement.
- La librería pesa ~11 KB y el SVG se genera en runtime; la imagen de 70 KB ya estaba en v1 y sigue siendo la visual principal.
- El contenedor conserva `aspect-ratio` y `min-height`, así que no hay CLS.
- Sin animación ni `prefers-reduced-motion` nuevo; el highlight es instantáneo.

### 3.8 Verificación

- Manual en navegador (sin Playwright ni capturas, regla del repo).
- Hover sobre cada tecla blanca/negra: la sombra/contorno cae sobre la tecla dibujada, sin quedar pegado ni desalineado, y suena una nota suave después del primer click que desbloquea el audio.
- En una blanca, el contorno baja hasta el fondo de la negra, rodea la muesca y vuelve a subir: ninguna línea del contorno cruza la negra. Revisar sobre todo D3 (dos muescas, Db3 y Eb3), E3, F3 y D5 (borde derecho de la capa).
- Click: la nota dura lo que dura el click y suena más fuerte mientras más abajo se golpea la tecla.
- Arrastrar con el botón apretado a lo largo del teclado: el glissando suena tecla por tecla, sin quedarse pegado en la primera.
- Soltar el mouse fuera del teclado: la nota se corta igual, no queda sonando.
- Con `prefers-reduced-motion: reduce` no hay pulso ni transición, pero la sombra/contorno final sigue visible.
- Touch: tap en mobile, scroll vertical sigue funcionando; sin notas al hacer scroll.
- Redimensionar 320/375/480/672/840/1040/1440: N cambia entre 7/10/14/16, la imagen y la capa mantienen el mismo calce y el corte derecho termina en una blanca completa (B3/E4/B4/D5), sin media negra ni fade.
- Alinear el highlight con las teclas dibujadas: el error esperado es ≤1,5 px de imagen (≤1 VB) según `specs/archive/piano-tracing-eval.md`.
- Sin JS: se ve la imagen completa de 16 teclas y nada más.
- ES/EN intacto; consola sin errores; los otros cuatro spirals siguen.
- Si el sonido no convence, se puede quitar sin tocar el render.

### 3.9 Responsive (fit con corte limpio)

- `target = clamp(round(ancho / 48), 7, 16)`; N se baja al mayor valor limpio ≤ target: **7, 10, 14 o 16**.
- `piano.js` recalcula N con `ResizeObserver` (fallback `window.resize`) y reconstruye la capa SVG solo cuando N cambia. Los pointer events se vuelven a enganchar en cada reconstrucción.
- Para cada N, `boundary` = borde derecho de la N-ésima blanca en `DRAWN_KEYS`; `scale = 1040 / boundary`. La imagen se dibuja a `scale × 100%`, el contenedor usa `aspect-ratio: 5.2 × boundary / 1040`, y el overlay escala `x`/ancho/alto por `scale`.
- El corte derecho es el borde de la N-ésima blanca: **sin `mask`, sin fade y sin media tecla negra**. La esquina redondeada del cover cierra el borde.
- Sin JS, los defaults de CSS muestran la imagen completa de 16 teclas.
- Trade-off: los N limpios son 7/10/14/16; el ancho promedio de la blanca salta en los umbrales (p. ej. ~65 → 46px al pasar de 7 a 10 teclas). Es el precio del corte limpio; si molesta, se puede volver al fit continuo + fade.

| Ancho del contenedor | N | Rango visible | Promedio de blanca |
|---|---|---|---|
| 300px | 7 | C3–B3 | 42.9px |
| 355px | 7 | C3–B3 | 50.7px |
| 460px | 10 | C3–E4 | 46.0px |
| 480px | 10 | C3–E4 | 48.0px |
| 672px | 14 | C3–B4 | 48.0px |
| 840px | 16 | C3–D5 | 52.5px |
| 1040px | 16 | C3–D5 | 65.0px |

Los anchos dibujados varían ±13% alrededor del promedio (A3 es la más ancha, D5 la más angosta); la tabla muestra el promedio `ancho / N`.

## 4. Decisiones tomadas (2026-12-02)

| Tema | Decisión |
|---|---|
| Render | Imagen a mano + overlay SVG transparente de PianoKeys. |
| Geometría | Tabla calibrada `DRAWN_KEYS` de 16 blancas (C3–D5) y 11 negras, medida de `img/piano-keys.jpg`; blancas como `<path>` con muescas bajo cada negra, negras como `<rect>`. |
| Look | El dibujo se mantiene; la capa aporta sombra/pulso/contorno y el grain sigue sobre el conjunto. |
| Efecto | Gradiente `#key-shade` con `fill-opacity` 0/0.5/1, pulso único de 620ms y press con `translateY(2px)`; contorno ink/crema de 3–5px que se apaga en el 18% superior. |
| Sonido | `PeriodicWave` por armónicos + reverb por convolución generada en runtime; velocity según la altura del golpe, sustain mientras se mantiene y release al soltar. |
| Touch | Mouse + touch con pointer events. |
| Responsive | Fit con objetivo de 48px, N limpios 7/10/14/16; la imagen y la capa se escalan por el borde de la N-ésima blanca (`1040 / boundary`). |
| Borde | Corte limpio en el borde de la N-ésima blanca (B3/E4/B4/D5), sin fade ni media tecla negra. |
| PR | PR nuevo desde `main` en la rama `piano-key-effects`, porque el #8 ya se mergeó. |

## 5. Decisiones abiertas

1. **Contraste del contorno**: ink/crema y `stroke-width` 2.5–3 (punto de partida) vs. más sutil o más marcado. Se ajusta en la revisión visual.
2. **Accesibilidad**: dejar `aria-hidden` en v1 (recomendado) vs. agregar roles/tabindex por tecla desde el principio.
3. **Glissando**: resuelto en v0.8 — se quitó `setPointerCapture` y arrastrar entre teclas mueve la nota.
4. **Ajuste del fit**: 48px de objetivo, N limpios 7/10/14/16 y escala por borde de tecla; el salto de ancho promedio en los umbrales (~65 → 46px al pasar de 7 a 10) es el trade-off del corte limpio. Se puede volver al fit continuo + fade si molesta.
5. **Hover sound**: nivel 0.06 con `HOVER_GAP` 40ms son el punto de partida; se pueden subir/bajar o apagar sin tocar el render.
6. **Efecto**: `SHADE_STOPS`, `fill-opacity` 0.5/1, `translateY(2px)`, `stroke-width` 3–5 y `EDGE_FADE` 0.18 son el punto de partida; se ajustan en la revisión visual.
7. **Velocity**: `MIN_VELOCITY` 0.07 / `MAX_VELOCITY` 0.26 y el rango vertical de la tecla como control. Si el rango se siente poco expresivo, se abre el delta antes de tocar el motor.
8. **Librerías**: descartadas por peso (3.5.1). Si el proyecto adopta un bundler, Motion vuelve a la mesa para reemplazar el bloque de punteros.

## 6. Fuera de alcance

- Samples de piano reales o un instrumento completo; solo síntesis Web Audio.
- Acordes por multitouch, pedal o grabación.
- Soporte completo de teclado/ARIA por tecla.
- Cambiar el resto del hero, los otros spirals o el layout.
- Build/npm: todo sigue siendo estático.

## 7. Historial

- **v0.1** (2026-12-02): plan inicial con reemplazo del raster por el SVG de la librería.
- **v0.2** (2026-12-02): se elige imagen + overlay SVG transparente; geometría recalculada a 1040×255 para calzar con el dibujo; sonido y touch incluidos.
- **v0.3** (2026-12-02): implementado en `piano-hero-interactive`: vendor MIT, `piano.js` (overlay, pointer events, Web Audio), HTML/CSS, `THIRD_PARTY_NOTICES.md` y `AGENTS.md`. Harness headless 32/32; `piano.js` y el vendor se sirven 200 como módulos. Pendiente revisión visual en navegador.
- **v0.4** (2026-12-02): responsive con fit continuo (48px, 7–15 teclas), recorte de la imagen y la capa por la derecha y fade angosto. Harness 40/40 (incluye reconstrucción a 7 teclas y reenganche de pointer events).
- **v0.5** (2026-12-02): el hover de mouse suena (nivel 0.08, throttle 60ms); el primer `pointerdown` en cualquier parte desbloquea el `AudioContext`. Harness 41/41 con el check de hover sound.
- **v0.6** (2026-12-03): geometría calibrada de 16 blancas (C3–D5) y 11 negras (`DRAWN_KEYS`), escala `1040 / boundary` y N limpios 7/10/14/16; se elimina el fade y el corte termina en una blanca completa. Harness 40/40 (27 rects a 16 teclas, 12 a 7, borde 1040).
- **v0.7** (2026-12-03): efecto de tecla con clases `is-hover`/`is-pressed`: zoom 1.025, pulso único de 700ms y press 0.98, con contorno ink/crema; se elimina el relleno rojo. Harness 40/40 (clases en hover/press/touch, sin fills).
- **v0.8** (2026-12-03): se ataca el modelo de interacción, no el easing. Glissando (fuera `setPointerCapture`, release escuchado en `window`), sustain real con `Map` de voces y `cancelAndHoldAtTime`, velocity según la altura del golpe, hover disparado por cambio de tecla, press con gradiente `#key-shade` + `translateY` en vez de `scale`, y sonido con `PeriodicWave` armónico + reverb por convolución generada en runtime. Motion, Tone.js y @use-gesture evaluados con Context7 y descartados por peso (3.5.1). Harness 59/59.
- **v0.9** (2026-12-03): contorno cartoon. Los degradados `#key-edge-ink`/`#key-edge-cream` apagan el trazo en el 18% superior (`EDGE_FADE`), así la tecla ya no queda encerrada en una caja; grosor 3/5px con uniones redondeadas y `vector-effect="non-scaling-stroke"` para que pese lo mismo en todo breakpoint. Harness 59/59 (tres degradados, tope del trazo en 0, `non-scaling-stroke`).
- **v0.10** (2026-12-03): merge del PR #12 (`piano-key-shapes`) sobre la v0.9. Las blancas pasan a ser `<path>` con una muesca bajo cada negra, así el contorno baja hasta el fondo de la negra y rodea la muesca en vez de cruzar por debajo; las negras siguen como `<rect>`. `rectsByName` pasa a `keysByName` y los selectores de `styles.css` a `.cover-keys svg .key…` para cubrir ambos tags. Harness 64/64 (16 paths + 11 rects, muescas por tecla, `d` de C3 y borde 1040).
