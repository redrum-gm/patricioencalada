# Spec — Teclado del hero interactivo (PianoKeys sobre la imagen)

| | |
|---|---|
| Estado | v0.5 — responsive + hover sound implementados, pendiente revisión visual |
| Fecha | 2026-12-02 |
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

### 3.2 Geometría alineada a la imagen

La capa tiene que usar la misma escala que la imagen, no la del contenedor recortado:

- La imagen mide 1600×393 y se muestra a `width: 100%` (1040px en desktop), o sea 1040×255. El contenedor la recorta a 200px de alto (`aspect-ratio: 5.2/1`).
- El SVG de la capa usa `viewBox` 1040×255, también recortado por el contenedor. Así las teclas de la capa y las del dibujo comparten posición y escala.
- Opciones de PianoKeys:
  - `lowest: 'C3'`, `highest: 'C5'` → 15 teclas blancas.
  - `keyStrokeWidth: 0`, `keyHeight: 255`, `keyWidth: 69.3333` → `viewBox` 1040×255.
  - `blackKeyWidth: 40`, `blackKeyHeightRatio: 0.59`, `spacing: 0`.
  - `keyStroke: 'transparent'`, `whiteKeyFill: 'transparent'`, `blackKeyFill: 'transparent'`.
  - `keysAreRounded: true`; después de montar, `rx/ry = 5`.
- La primera tecla empieza en `x=0` y la última termina en `x=1040`; las negras caen en los límites de las blancas, igual que el dibujo. La librería reserva 1px para el stroke aunque `keyStrokeWidth` sea 0, así que `piano.js` resta 1 al `x` de cada `rect` para que la capa cubra 0..1040 y calce con el dibujo. El pequeño desfase vertical del trazo a mano (la capa empieza en `y=0` y el dibujo deja unos píxeles de rojo arriba) queda sobre el fondo crimson y no se nota con el highlight translúcido.
- El círculo C4 se elimina después de montar.

### 3.3 Colores y highlight

- La capa base es transparente: no pinta teclas ni contornos, solo los highlights.
- Hover: `rgba(220, 38, 38, 0.32)` (hot red translúcido) sobre la tecla; pressed: `rgba(185, 28, 28, 0.5)`.
- El dibujo, sus contornos negros y el grano siguen visibles a través del highlight.
- El fondo del contenedor sigue `var(--crimson)`.
- Si el highlight se ve muy fuerte o muy débil, se ajusta la opacidad (0.2–0.4 hover, 0.4–0.6 pressed) en la revisión visual.

### 3.4 Interacción

- Pointer events delegados en el `<svg>` (mouse + touch), no los callbacks de mouse de la librería:
  - `pointerover` / `pointerout` (solo `pointerType === 'mouse'`): hover con `fillKey(name, HOVER)` / `clearKey(name)`. En `pointerover` también suena una nota suave (`HOVER_LEVEL = 0.08`) con throttle de 60ms.
  - `pointerdown`: press con `fillKey(name, PRESS)`, `setPointerCapture` y `play(note)`.
  - `pointerup` / `pointercancel`: release; si sigue hover, vuelve a `HOVER`; si no, `clearKey`.
  - `pointerleave`: limpia hover/press y `clearAllKeys()`.
- Los `rect` de la capa necesitan `pointer-events: all` y `cursor: pointer`; el `<svg>` raíz puede quedar en `pointer-events: none` para no bloquear el resto.
- `nameFor(id)` mapea el id interno del `rect` a `C3`/`Db3`/… (la librería usa bemoles).
- `touch-action: pan-y` en el contenedor para no bloquear el scroll vertical; sin `preventDefault` en `pointerdown`.
- En touch, el sonido se dispara en `pointerup` y se cancela si el dedo se mueve más de 10px (`TOUCH_SLOP`), para que un scroll que empieza sobre una tecla no suene.
- Sin glissando (arrastrar entre teclas) en v1; se puede agregar después.
- Sin soporte de teclado/ARIA por tecla en v1: el bloque queda `aria-hidden="true"` como enhancement decorativo. Si se agrega, se quita el `aria-hidden` y se ponen roles/labels.

### 3.5 Sonido

- Web Audio API, sin assets: oscilador `triangle` + envelope corto (ataque ~10ms, decay ~0.9s), y una segunda oscilación suave una octava arriba.
- Click/tap: nivel 0.15. Hover de mouse: nivel 0.08 y throttle de 60ms para que un barrido no dispare una ametralladora de notas.
- `AudioContext` se crea/reanuda en el primer `pointerdown` (gesto del usuario) en cualquier parte de la página. Antes de ese gesto el hover puede quedar silencioso por la política de autoplay del navegador.
- Sin toggle de mute en v1; si molesta, se agrega un botón pequeño.
- Frecuencia: `440 * 2^((midi - 69) / 12)` con `midi = Number(rect.id) + 12` (corregir el offset de octava de la librería).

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
- Hover sobre cada tecla blanca/negra: el highlight cae sobre la tecla dibujada, sin quedar pegado ni desalineado, y suena una nota suave después del primer click que desbloquea el audio.
- Click/mousedown/up: press/release; una nota por click, sin doble disparo.
- Touch: tap en mobile, scroll vertical sigue funcionando; sin notas al hacer scroll.
- Redimensionar 320/375/480/767/768/1040/1440: la cantidad de teclas cambia con el ancho, la imagen y la capa mantienen el mismo calce y el fade del borde derecho se ve parejo.
- Sin JS: se ve la imagen completa y nada más.
- ES/EN intacto; consola sin errores; los otros cuatro spirals siguen.
- Si el sonido no convence, se puede quitar sin tocar el render.

### 3.9 Responsive (fit continuo)

- La cantidad de teclas visibles se calcula con `N = clamp(round(ancho / 48), 7, 15)`: se muestran solo las primeras N teclas desde C3 y el resto queda fuera de cuadro.
- `piano.js` recalcula N con `ResizeObserver` (fallback `window.resize`) y reconstruye la capa SVG solo cuando N cambia. Los pointer events se vuelven a enganchar en cada reconstrucción.
- La imagen se escala a `15/N × 100%` y el contenedor la recorta por la derecha; el `aspect-ratio` del contenedor pasa a `5.2 × N/15`.
- La capa usa `keyWidth = 1040/N`, `keyHeight = 255 × 15/N`, `blackKeyWidth = 40 × 15/N` y `highest` = la N-ésima tecla blanca desde C3. El `viewBox` sigue midiendo 1040 de ancho.
- Un `mask-image` con `--keys-fade = 30/N %` desvanece ~0.3 tecla en el borde derecho; así la media tecla negra que queda en el corte no se ve dura.
- Sin JS, los defaults de CSS muestran la imagen completa de 15 teclas sin fade.

| Ancho del contenedor | N | Tecla blanca | Rango visible |
|---|---|---|---|
| 300px | 7 | 42.9px | C3–B3 |
| 355px | 7 | 50.7px | C3–B3 |
| 460px | 10 | 46.0px | C3–E4 |
| 480px | 10 | 48.0px | C3–E4 |
| 712px | 15 | 47.5px | C3–C5 |
| 1040px | 15 | 69.3px | C3–C5 |

## 4. Decisiones tomadas (2026-12-02)

| Tema | Decisión |
|---|---|
| Render | Imagen a mano + overlay SVG transparente de PianoKeys. |
| Look | El dibujo se mantiene; la capa aporta highlights vectoriales limpios y el grain sigue sobre el conjunto. |
| Sonido | Visual + nota sintetizada suave al click y al hover de mouse (más suave, con throttle). |
| Touch | Mouse + touch con pointer events. |
| Responsive | Fit continuo con objetivo de 48px por tecla blanca, entre 7 y 15 teclas; la imagen y la capa se recortan por la derecha con un fade angosto. |
| PR | Mismo PR #8 (`piano-hero-interactive`), porque sigue abierto. |

## 5. Decisiones abiertas

1. **Opacidad del highlight**: 0.32 hover / 0.5 pressed (punto de partida) vs. más sutil o más marcado. Se ajusta en la revisión visual.
2. **Accesibilidad**: dejar `aria-hidden` en v1 (recomendado) vs. agregar roles/tabindex por tecla desde el principio.
3. **Glissando**: no en v1 (recomendado) vs. arrastrar entre teclas.
4. **Ajuste del fit**: 48px de objetivo, rango 7–15 y fade de ~0.3 tecla son el punto de partida; se pueden mover después de la revisión visual.
5. **Hover sound**: nivel 0.08 y throttle 60ms son el punto de partida; se pueden subir/bajar o apagar sin tocar el render.

## 6. Fuera de alcance

- Samples de piano reales o un instrumento completo; solo síntesis Web Audio.
- Glissando, acordes por multitouch, pedal o grabación.
- Soporte completo de teclado/ARIA por tecla.
- Cambiar el resto del hero, los otros spirals o el layout.
- Build/npm: todo sigue siendo estático.

## 7. Historial

- **v0.1** (2026-12-02): plan inicial con reemplazo del raster por el SVG de la librería.
- **v0.2** (2026-12-02): se elige imagen + overlay SVG transparente; geometría recalculada a 1040×255 para calzar con el dibujo; sonido y touch incluidos.
- **v0.3** (2026-12-02): implementado en `piano-hero-interactive`: vendor MIT, `piano.js` (overlay, pointer events, Web Audio), HTML/CSS, `THIRD_PARTY_NOTICES.md` y `AGENTS.md`. Harness headless 32/32; `piano.js` y el vendor se sirven 200 como módulos. Pendiente revisión visual en navegador.
- **v0.4** (2026-12-02): responsive con fit continuo (48px, 7–15 teclas), recorte de la imagen y la capa por la derecha y fade angosto. Harness 40/40 (incluye reconstrucción a 7 teclas y reenganche de pointer events).
- **v0.5** (2026-12-02): el hover de mouse suena (nivel 0.08, throttle 60ms); el primer `pointerdown` en cualquier parte desbloquea el `AudioContext`. Harness 41/41 con el check de hover sound.
