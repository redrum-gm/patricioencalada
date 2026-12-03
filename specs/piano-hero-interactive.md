# Spec — Teclado del hero interactivo (PianoKeys sobre la imagen)

| | |
|---|---|
| Estado | v0.3 — implementado, pendiente revisión visual |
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
  - `pointerover` / `pointerout` (solo `pointerType === 'mouse'`): hover con `fillKey(name, HOVER)` / `clearKey(name)`.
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

- Web Audio API, sin assets: oscilador `triangle` + envelope corto (ataque ~10ms, decay ~0.9s), volumen bajo (~0.15), y una segunda oscilación suave una octava arriba.
- `AudioContext` se crea/reanuda en el primer `pointerdown` (gesto del usuario).
- Solo suena al presionar/clickear, no al hover. Sin toggle de mute en v1; si molesta, se agrega un botón pequeño.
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
- Hover sobre cada tecla blanca/negra: el highlight cae sobre la tecla dibujada, sin quedar pegado ni desalineado.
- Click/mousedown/up: press/release; una nota por click, sin doble disparo.
- Touch: tap en mobile, scroll vertical sigue funcionando; sin notas al hacer scroll.
- Redimensionar 320/375/768/1040/1440: la imagen y la capa mantienen el mismo calce; el corte inferior es consistente.
- Sin JS: se ve la imagen y nada más.
- ES/EN intacto; consola sin errores; los otros cuatro spirals siguen.
- Si el sonido no convence, se puede quitar sin tocar el render.

## 4. Decisiones tomadas (2026-12-02)

| Tema | Decisión |
|---|---|
| Render | Imagen a mano + overlay SVG transparente de PianoKeys. |
| Look | El dibujo se mantiene; la capa aporta highlights vectoriales limpios y el grain sigue sobre el conjunto. |
| Sonido | Visual + nota sintetizada suave al click. |
| Touch | Mouse + touch con pointer events. |
| PR | PR nuevo desde `main` en la rama `piano-hero-interactive`, porque el #6 ya se mergeó. |

## 5. Decisiones abiertas

1. **Opacidad del highlight**: 0.32 hover / 0.5 pressed (punto de partida) vs. más sutil o más marcado. Se ajusta en la revisión visual.
2. **Accesibilidad**: dejar `aria-hidden` en v1 (recomendado) vs. agregar roles/tabindex por tecla desde el principio.
3. **Glissando**: no en v1 (recomendado) vs. arrastrar entre teclas.
4. **Alto mobile**: mantener `min-height: 64px` (la imagen y la capa se recortan igual) vs. bajarlo a 56px.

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
