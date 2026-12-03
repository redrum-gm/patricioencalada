# Spec — Teclado del hero interactivo (PianoKeys sobre la imagen)

| | |
|---|---|
| Estado | v0.8 — geometría calibrada + corte limpio + hover sound + efecto de tecla + blancas con muescas, pendiente revisión visual |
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

El dibujo tiene **16 teclas blancas (C3–D5) y 11 negras**, no 15/10. La grilla uniforme anterior dejaba el límite de una blanca a ~38% de tecla de promedio (hasta 76% en D5) y las negras 17% más angostas; ver `specs/piano-tracing-eval.md`.

- `DRAWN_KEYS` guarda los 27 pares `[x, ancho]` medidos en unidades del `viewBox` de 16 teclas, y `KEY_BOTTOM`/`BLACK_KEY_BOTTOM` las alturas. La geometría de los rects de PianoKeys se sobreescribe después de construir: las blancas pasan a `<path>` y las negras siguen como `<rect>`.
- **Blancas como `<path>` con muescas**: en el dibujo la tecla blanca es un rectángulo completo que sigue por debajo de las negras, pero su forma visible termina en el fondo de cada negra que la cubre. `whiteKeyPath(name, scale)` arma el `d` con una muesca por cada negra que se solapa (`[max(b.x, x), min(b.x + ancho, x1)]`), así las negras "restan" área en vez de taparla. D3, G3, A3, D4, G4 y A4 tienen dos muescas; el resto una.
  - Si una negra cubre el borde izquierdo de la blanca, el path no sube hasta `y = 0` por ese lado: el borde exterior empieza en el fondo de la negra (`BLACK_KEY_BOTTOM * scale`). Lo mismo cuando la negra llega al borde derecho (ahí el path cierra directo contra `KEY_BOTTOM`).
  - Las esquinas inferiores interiores de cada muesca se redondean con `Q` de radio `KEY_RADIUS = 5` (unidades del `viewBox`, sin escalar, igual que el `rx`/`ry` de las negras), así el arco de la blanca calza con la esquina redondeada de la negra.
  - El path cierra en `KEY_BOTTOM * scale` aunque el contenedor recorte el 21,6% inferior del SVG: el borde inferior de la blanca queda fuera de vista y el `bbox` del path (que usa `transform-box: fill-box` para el zoom) sigue siendo el de la tecla completa.
- **Negras como `<rect>`**: se mantienen, con `x`/`ancho`/`alto` medidos y `rx`/`ry = 5`.
- Para mostrar N teclas, el borde derecho es el de la N-ésima blanca (`boundary = x + ancho`). La escala es `1040 / boundary`: la imagen se dibuja a `scale × 100%`, el contenedor usa `aspect-ratio: 5.2 × boundary / 1040` y el overlay `keyHeight = 255 × scale`; el `viewBox` sigue midiendo 1040 de ancho.
- N se limita a los valores limpios **7/10/14/16** (B3/E4/B4/D5): esos límites no tienen tecla negra, así el corte derecho termina en una blanca completa, sin media negra y sin fade.
- `keyWidth: 1040 / keys` se mantiene solo para fijar el ancho del `viewBox`; `x`/`ancho`/`alto` de cada tecla salen de la tabla. Se eliminó el ajuste `x - 1`.
- El círculo C4 se elimina después de montar; las negras conservan `rx`/`ry = 5`.

### 3.3 Colores y efecto de tecla

- La capa base es transparente: no pinta teclas ni rellenos.
- Hover: la tecla escala 1.025 y recibe un contorno; pressed: escala 0.98 y un contorno más marcado. Blancas: tinta `rgba(26, 21, 19, …)`; negras: crema `rgba(248, 234, 213, …)`. No hay overlay rojo.
- El contorno sigue la **forma real** de cada tecla: en las blancas es el path con muescas, así que el trazo baja hasta el fondo de la negra, rodea la muesca y vuelve a subir por el otro lado en vez de cruzar por debajo de la negra. El zoom también parte del `bbox` real de la tecla, así que no arrastra área que no existe.
- El dibujo, sus contornos negros y el grano siguen visibles; el efecto es de zoom/contorno, no de fill.
- El fondo del contenedor sigue `var(--crimson)`.
- Si el efecto se ve muy fuerte o muy suave, se ajustan la escala y el `stroke-width` (2.5–3) en la revisión visual.

### 3.4 Interacción

- Pointer events delegados en el `<svg>` (mouse + touch), no los callbacks de mouse de la librería:
  - `pointerover` / `pointerout` (solo `pointerType === 'mouse'`): hover con la clase `is-hover` (zoom + contorno + pulso) y sonido suave (`HOVER_LEVEL = 0.08`) con throttle de 60ms.
  - `pointerdown`: press con la clase `is-pressed`, `setPointerCapture` y `play(note)`.
  - `pointerup` / `pointercancel`: release; si sigue hover, vuelve a `is-hover`; si no, limpia las clases.
  - `pointerleave`: limpia hover/press y las clases de todas las teclas.
- Las teclas de la capa necesitan `pointer-events: all` y `cursor: pointer`; el `<svg>` raíz puede quedar en `pointer-events: none` para no bloquear el resto. Como hay dos tipos de elemento (path en las blancas, rect en las negras), los selectores de `styles.css` son de clase (`.cover-keys svg .key…`), no de tag.
- `keysByName` mapea cada nota a su elemento (`<path>` en las blancas, `<rect>` en las negras) para togglear `is-hover` / `is-pressed`; las clases `is-white` / `is-black` eligen el color del contorno.
- `keyOf(event)` resuelve la tecla con `closest("rect, path")` y exige `id`; devuelve `{ el, id, name }`. Los pointer events siguen delegados en el `<svg>`, así que reemplazar los rects blancos por paths no pierde listeners.
- El pulso es un `animation: key-pulse 700ms` de una sola vez al entrar en hover; con `prefers-reduced-motion: reduce` se desactivan animación y transición.
- `nameFor(id)` mapea el id interno de la tecla (rect o path) a `C3`/`Db3`/… (la librería usa bemoles).
- `touch-action: pan-y` en el contenedor para no bloquear el scroll vertical; sin `preventDefault` en `pointerdown`.
- En touch, el sonido se dispara en `pointerup` y se cancela si el dedo se mueve más de 10px (`TOUCH_SLOP`), para que un scroll que empieza sobre una tecla no suene.
- Sin glissando (arrastrar entre teclas) en v1; se puede agregar después.
- Sin soporte de teclado/ARIA por tecla en v1: el bloque queda `aria-hidden="true"` como enhancement decorativo. Si se agrega, se quita el `aria-hidden` y se ponen roles/labels.

### 3.5 Sonido

- Web Audio API, sin assets: oscilador `triangle` + envelope corto (ataque ~10ms, decay ~0.9s), y una segunda oscilación suave una octava arriba.
- Click/tap: nivel 0.15. Hover de mouse: nivel 0.08 y throttle de 60ms para que un barrido no dispare una ametralladora de notas.
- `AudioContext` se crea/reanuda en el primer `pointerdown` (gesto del usuario) en cualquier parte de la página. Antes de ese gesto el hover puede quedar silencioso por la política de autoplay del navegador.
- Sin toggle de mute en v1; si molesta, se agrega un botón pequeño.
- Frecuencia: `440 * 2^((midi - 69) / 12)` con `midi = Number(id) + 12` (corregir el offset de octava de la librería).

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
- Hover sobre cada tecla blanca/negra: el zoom/contorno cae sobre la tecla dibujada, sin quedar pegado ni desalineado, y suena una nota suave después del primer click que desbloquea el audio.
- En una blanca, el contorno baja hasta el fondo de la negra, rodea la muesca y vuelve a subir: ninguna línea del contorno cruza la negra. Revisar sobre todo D3 (dos muescas, Db3 y Eb3), E3, F3 y D5 (borde derecho de la capa).
- Click/mousedown/up: press/release; la tecla baja a 0.98 y el contorno se marca; una nota por click, sin doble disparo.
- Con `prefers-reduced-motion: reduce` no hay pulso ni transición, pero el zoom/contorno final sigue visible.
- Touch: tap en mobile, scroll vertical sigue funcionando; sin notas al hacer scroll.
- Redimensionar 320/375/480/672/840/1040/1440: N cambia entre 7/10/14/16, la imagen y la capa mantienen el mismo calce y el corte derecho termina en una blanca completa (B3/E4/B4/D5), sin media negra ni fade.
- Alinear el highlight con las teclas dibujadas: el error esperado es ≤1,5 px de imagen (≤1 VB) según `specs/piano-tracing-eval.md`.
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
| Look | El dibujo se mantiene; la capa aporta zoom/pulso/contorno y el grain sigue sobre el conjunto. |
| Efecto | Zoom 1.025 + pulso único de 700ms + press 0.98, con contorno ink en blancas y crema en negras; sin relleno rojo. |
| Sonido | Visual + nota sintetizada suave al click y al hover de mouse (más suave, con throttle). |
| Touch | Mouse + touch con pointer events. |
| Responsive | Fit con objetivo de 48px, N limpios 7/10/14/16; la imagen y la capa se escalan por el borde de la N-ésima blanca (`1040 / boundary`). |
| Borde | Corte limpio en el borde de la N-ésima blanca (B3/E4/B4/D5), sin fade ni media tecla negra. |
| PR | PR nuevo desde `main` en la rama `piano-key-effects`, porque el #8 ya se mergeó. |

## 5. Decisiones abiertas

1. **Contraste del contorno**: ink/crema y `stroke-width` 2.5–3 (punto de partida) vs. más sutil o más marcado. Se ajusta en la revisión visual.
2. **Accesibilidad**: dejar `aria-hidden` en v1 (recomendado) vs. agregar roles/tabindex por tecla desde el principio.
3. **Glissando**: no en v1 (recomendado) vs. arrastrar entre teclas.
4. **Ajuste del fit**: 48px de objetivo, N limpios 7/10/14/16 y escala por borde de tecla; el salto de ancho promedio en los umbrales (~65 → 46px al pasar de 7 a 10) es el trade-off del corte limpio. Se puede volver al fit continuo + fade si molesta.
5. **Hover sound**: nivel 0.08 y throttle 60ms son el punto de partida; se pueden subir/bajar o apagar sin tocar el render.
6. **Efecto**: escala 1.025/1.04/0.98, `stroke-width` 2.5–3 y pulso de 700ms son el punto de partida; se ajustan en la revisión visual.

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
- **v0.6** (2026-12-03): geometría calibrada de 16 blancas (C3–D5) y 11 negras (`DRAWN_KEYS`), escala `1040 / boundary` y N limpios 7/10/14/16; se elimina el fade y el corte termina en una blanca completa. Harness 40/40 (27 rects a 16 teclas, 12 a 7, borde 1040).
- **v0.7** (2026-12-03): efecto de tecla con clases `is-hover`/`is-pressed`: zoom 1.025, pulso único de 700ms y press 0.98, con contorno ink/crema; se elimina el relleno rojo. Harness 40/40 (clases en hover/press/touch, sin fills).
- **v0.8** (2026-12-03): las blancas pasan de `<rect>` completo a `<path>` con muescas (`whiteKeyPath`), con las esquinas inferiores interiores redondeadas con radio 5 para calzar con el `rx` de las negras; las negras siguen como `<rect>`. Motivo: el rect completo hacía que el contorno del hover/press (y el zoom) dibujara líneas por debajo de las negras, porque la tecla blanca sigue existiendo detrás de ellas. Con la muesca el contorno rodea la forma real y la negra "resta" área. Además `rectsByName` → `keysByName` (guarda path o rect), `keyOf` acepta `closest("rect, path")` y los selectores de `styles.css` pasan de `svg rect` a `svg .key` para cubrir ambos tipos de elemento. Verificación sin navegador: `node --check`, geometría de las 16 blancas validada contra "rect menos negras redondeadas" (grilla de cobertura sin diferencias) y preview SVG compuesto sobre `img/piano-keys.jpg`. Pendiente revisión visual en navegador.
