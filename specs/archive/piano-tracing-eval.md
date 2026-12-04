# Spec — Trazado de las teclas del hero (evaluación)

> Archivado: reemplazado por specs/piano-3d.md.

| | |
|---|---|
| Estado | v0.1 — evaluación terminada; implementada en `piano.js` v0.6 (escala `1040 / boundary`, N limpios 7/10/14/16, sin fade) |
| Fecha | 2026-12-03 |
| Rama | `piano-hero-interactive` (evaluación sin commits; implementación posterior en la misma rama) |
| Base | `specs/piano-hero.md` v0.2, `specs/piano-hero-interactive.md` v0.6 (implementación) |
| Archivos tocados | ninguno del sitio durante la evaluación (`piano.js`, `styles.css`, `index.html`, `vendor/` y las specs existentes quedaron intactos) |
| Artefactos | `/tmp/ptrace/` (fuera del repo; se pierden al reiniciar) |

> Implementación: `piano.js` aplica `DRAWN_KEYS` con `scale = 1040 / boundary` (no `16/keys`) para que el borde de la N-ésima blanca caiga en 1040; N ∈ {7,10,14,16} y sin fade. El resto del informe queda como medición de referencia.

## 1. Resumen ejecutivo

1. **El dibujo no tiene 15 teclas blancas: tiene 16** (C3–D5) y **11 negras**. La grilla de
   `piano.js` asume 15 blancas y 10 negras (C3–C5). Ese es el error dominante, no la falta de
   precisión del trazado.
2. El dibujo es **irregular a propósito** (hecho a mano): los anchos de las blancas van de 68 a
   114,5 px con una desviación de ±13 % sobre la media. Ninguna grilla uniforme puede calzar.
3. Con la grilla actual el límite de una tecla blanca queda, en promedio, a **24,6 px de viewBox
   del límite dibujado (38 % de una tecla)** y hasta **48,8 px (76 %)**. Una tecla negra trazada
   queda **17 % más angosta** y corrida hasta **37,0 px**. Resultado: un click al azar dentro de
   una tecla blanca dibujada suena bien el **66 %** de las veces; dentro de una negra, el **41 %**.
4. **No hace falta un path por tecla.** Los separadores dibujados son rectos dentro de ±3 px
   (2 px de viewBox, 3 % de una tecla) en el tramo donde se ven, así que un `rect` con el borde
   correcto es indistinguible de un path exacto. Un trazado con paths costaría ~7,8 KB de `d=`
   contra ~250 B de tabla, para ganar ≤1,5 px de imagen.
5. **Recomendación: opción C** — tabla calibrada por tecla (27 pares `[x, ancho]`) generada una vez
   con ImageMagick y aplicada a los `rect` que ya genera PianoKeys. De paso, extender el rango a
   16 teclas para que D5 y C#5 dejen de ser teclas visibles pero muertas.

## 2. Método de medición

Herramientas disponibles: `magick`/`identify` 7.1.2, `python3` 3.14. **No** hay `numpy`, `cv2`,
`PIL`, `potrace`, `autotrace` ni `inkscape` (sí `rsvg-convert`). Toda la medición se hizo con
ImageMagick + Python puro sobre el PPM crudo (`/tmp/ptrace/rgb.ppm`, `magick … rgb.ppm`).

| Paso | Cómo |
|---|---|
| Máscaras | tinta = R,G,B < 110; crema = R>195 ∧ G>185 ∧ B>145; papel rojo ≈ 40 % de gris (por eso un umbral de gris al 45 % **incluye** el rojo y arruina el análisis: hay que usar 30 %) |
| Teclas blancas | componentes conexas 4-conexas de la máscara crema → **16 caras**, una por tecla. El límite entre dos teclas es el punto medio del hueco de tinta entre caras contiguas; los bordes externos son 5,0 y 1593,0 |
| Teclas negras | la tinta es **un solo componente** (las negras se funden con el borde superior y con los separadores). Se aísla con `-crop 1600x205+0+25` + `-morphology Erode Disk:2` + umbral 30 % → **11 componentes**; el ancho y el centro se confirmaron además con barridos de fila en y = 60…160 |
| Fondo de las negras | para cada negra, mediana del fondo de la columna de tinta en las columnas interiores (las columnas del separador llegan hasta el borde inferior y se descartan por la mediana) |
| Grosores de contorno | ancho de los tramos de tinta entre caras contiguas, y perfil del fondo de una negra columna a columna |
| Validación visual | los PNG de `/tmp/ptrace/` se revisaron con la tool `read` (grilla actual, geometría medida, componentes conexas y un simulacro del highlight) |

Coordenadas: **img** = píxeles del raster (1600×393); **VB** = unidades del `viewBox` de
`piano.js` (1040×255); a 15 teclas, 1 VB = 1,538 img (img × 0,65).

## 3. Geometría medida

### 3.1 Conteo y rango

| | Dibujo | `piano.js` hoy |
|---|---|---|
| Blancas | **16** (C3…D5) | 15 (C3…C5) |
| Negras | **11** (C#3, D#3, F#3, G#3, A#3, C#4, D#4, F#4, G#4, A#4, C#5) | 10 |
| Grupos de negras | 2 · 3 · 2 · 3 · 1 | 2 · 3 · 2 · 3 |

Los cuatro huecos sin negra arriba (E3|F3, B3|C4, E4|F4, B4|C5) y el patrón 2-3-2-3-1 confirman
que el dibujo es C3–D5 y que la 16.ª blanca es un D5 completo (su contorno derecho está dibujado).

### 3.2 Límites y anchos de las blancas (img px)

```
límites  5.0  80.0 176.5 275.5 383.5 487.0 601.5 713.5 818.5 927.0 1031.0 1142.0 1245.5 1348.5 1444.5 1525.0 1593.0
anchos   75.0  96.5  99.0 108.0 103.5 114.5 112.0 105.0 108.5 104.0  111.0  103.5  103.0   96.0   80.5   68.0
teclas    C3    D3    E3    F3    G3    A3    B3    C4    D4    E4     F4     G4     A4     B4     C5     D5
```

Media 99,25 img px (**64,5 VB**, contra los 69,33 VB que usa el código), mediana 103,5,
desviación 13,08 (**13,2 %**), mínimo 68 (D5), máximo 114,5 (A3).

### 3.3 Verticales

| Métrica | Dibujo | Código | Delta |
|---|---|---|---|
| Alto total del teclado | 382 img = **248 VB** | `keyHeight` 255 VB | +2,8 % (no se ve: el contenedor recorta el 21,6 % inferior) |
| Techo de las negras | 4…11 img (2,6…7,2 VB) | y = 0 | ~3 VB px de más arriba, invisible |
| Fondo de las negras | 232…237 img, media **234,3 = 152,3 VB** | 255 × 0,59 = 150,4 VB | **−1,8 VB (−2,8 img)**: correcto |
| Alto de las negras | 228,7 img = **148,7 VB** | 150,4 VB | +1,2 %: correcto |
| Ancho de las negras | 74,1 img = **48,2 VB** (66…85, sd 4,5) | `blackKeyWidth` 40 VB = 61,5 img | **−17 %**: demasiado angostas |
| Grosor del trazo | 4…8 img, media 6,3 = **4,1 VB** | — | el `rx=5` actual ya calza con el radio dibujado (~8–10 img) |

**Conclusión vertical: las constantes de altura y de `blackKeyHeightRatio` ya están bien.** Todo el
error está en la horizontal.

### 3.4 ¿Los separadores son rectos?

Deriva del centro del separador medida solo donde el trazo se ve (y = 245…365, debajo de las negras):

| | Máx. deriva en y | Residual vs. recta |
|---|---|---|
| Peor separador (F4\|G4) | 3,0 img px = 2,0 VB | 0,6 img px = 0,4 VB |
| Resto | 0,0…2,5 img px | ≤0,5 img px |

**Un `rect` (línea vertical en la mediana) se desvía como máximo 1,5 img px (1 VB, 2 % de una
tecla) del trazo dibujado.** Un path no puede mejorar eso de forma perceptible.

## 4. Error de la grilla actual

`piano.js` pone el límite de la blanca *i* en `i × 1040/15` VB = `i × 106,67` img px, y las negras
centradas en esos límites con 40 VB de ancho.

### 4.1 Blancas (límite i contra límite dibujado i)

| i | tecla | dibujado | overlay | error img | error VB | % de tecla |
|---|---|---|---|---|---|---|
| 0 | C3 | 5,0 | 0,0 | −5,0 | −3,2 | −5 % |
| 1 | D3 | 80,0 | 106,7 | +26,7 | +17,3 | +27 % |
| 2 | E3 | 176,5 | 213,3 | +36,8 | +23,9 | +37 % |
| 3 | F3 | 275,5 | 320,0 | +44,5 | +28,9 | +45 % |
| 4 | G3 | 383,5 | 426,7 | +43,2 | +28,1 | +44 % |
| 5 | A3 | 487,0 | 533,3 | +46,3 | +30,1 | +47 % |
| 6 | B3 | 601,5 | 640,0 | +38,5 | +25,0 | +39 % |
| 7 | C4 | 713,5 | 746,7 | +33,2 | +21,6 | +33 % |
| 8 | D4 | 818,5 | 853,3 | +34,8 | +22,6 | +35 % |
| 9 | E4 | 927,0 | 960,0 | +33,0 | +21,4 | +33 % |
| 10 | F4 | 1031,0 | 1066,7 | +35,7 | +23,2 | +36 % |
| 11 | G4 | 1142,0 | 1173,3 | +31,3 | +20,4 | +32 % |
| 12 | A4 | 1245,5 | 1280,0 | +34,5 | +22,4 | +35 % |
| 13 | B4 | 1348,5 | 1386,7 | +38,2 | +24,8 | +39 % |
| 14 | C5 | 1444,5 | 1493,3 | +48,8 | +31,7 | +49 % |
| 15 | D5 | 1525,0 | **no existe** | +75,0 | +48,8 | +76 % |

**Error medio 37,8 img px = 24,6 VB = 38 % de una tecla; máximo 75,0 img = 48,8 VB = 76 %.**

Cobertura por tecla (fracción del ancho dibujado que cae en el `rect` de la misma nota):
C3 100 %, D3 72 %, E3 63 %, F3 59 %, G3 58 %, A3 60 %, B3 66 %, C4 68 %, D4 68 %, E4 68 %,
F4 68 %, G4 70 %, A4 67 %, B4 60 %, C5 39 %; **media 65,7 %**. D5 no tiene hit area.

### 4.2 Negras

| nota | centro dibujado | centro overlay | Δx img | ancho dibujado | ancho overlay | cobertura |
|---|---|---|---|---|---|---|
| C#3 | 76,5 | 106,7 | +30,2 | 73 | 61,5 | 51 % |
| D#3 | 185,8 | 213,3 | +27,6 | 74 | 61,5 | 55 % |
| F#3 | 369,8 | 426,7 | +56,9 | 66 | 61,5 | **11 %** |
| G#3 | 479,2 | 533,3 | +54,1 | 76 | 61,5 | 20 % |
| A#3 | 609,0 | 640,0 | +31,0 | 85 | 61,5 | 50 % |
| C#4 | 807,5 | 853,3 | +45,8 | 76 | 61,5 | 31 % |
| D#4 | 924,5 | 960,0 | +35,5 | 77 | 61,5 | 44 % |
| F#4 | 1136,8 | 1173,3 | +36,6 | 70 | 61,5 | 42 % |
| G#4 | 1248,5 | 1280,0 | +31,5 | 73 | 61,5 | 49 % |
| A#4 | 1357,8 | 1386,7 | +28,9 | 74 | 61,5 | 54 % |
| C#5 | 1522,0 | **no existe** | — | 72 | — | 0 % |

Δx medio 37,8 img px (**24,6 VB**), máximo 56,9 img (**37,0 VB**, en F#3); **cobertura media
40,7 %** sobre las 10 negras que sí tienen hit area.

### 4.3 Impacto en la interacción

- Un click al azar dentro de una tecla blanca dibujada suena la nota correcta el **66 %** de las
  veces; dentro de una negra, el **41 %**.
- El centro de la tecla dibujada cae dentro del `rect` de su misma nota en 14 de las 15 teclas
  (falla en C5): el error es una *deriva*, así que se nota sobre todo en los bordes y en el
  highlight, donde el wash cubre media tecla dibujada y media vecina.
- Las teclas C#5 y D5 se ven pero no responden.
- En píxeles CSS: **31,7 px de error máximo a 1040** (N=15), **20,9 px a 320** (N=7), 43,9 px a
  1440. El error relativo es **siempre 45,8 % de una tecla**, porque el overlay pone la tecla *i* en
  *i*/15 de la imagen sea cual sea N. **Sí se ve a 320 y a 1040.**

## 5. Artefactos de diagnóstico (`/tmp/ptrace/`)

| Archivo | Qué muestra |
|---|---|
| `piano-keys.jpg`, `rgb.ppm` | copia y PPM crudo del raster medido |
| `measure2.py` … `measure4.py`, `overlays.py`, `cc.py`, `calibrated.py`, `paths2.py` | scripts de medición y de generación de los PNG |
| `check-plan.mjs` | harness Node con un stub de DOM que corre `vendor/pianokeys/index.js` real y verifica ids, cantidad de `rect` y `viewBox` para 7/10/15/16 teclas (§8.3) |
| `overlay-both.png` + `zoom-left/mid/right.png` | **la grilla actual (azul/verde) contra la geometría medida (magenta/cian)**; se ve la deriva crecer hacia la derecha |
| `overlay-current.png` | solo la grilla actual |
| `overlay-measured.png` | solo la geometría medida |
| `overlay-fit16.png`, `overlay-uni16.png` | la mejor grilla uniforme de 16 teclas |
| `overlay-calibrated.png` (+ `-small`) | **la tabla calibrada**: los rects caen sobre el dibujo |
| `cc-labeled.png` (+ `-small`) | las 16 caras crema y las 11 negras detectadas por componentes conexas, numeradas |
| `hl-compare.png`, `hl-current.png`, `hl-calibrated.png`, `hl-*-zoom.png` | simulacro del highlight (`rgba(220,38,38,0.32)`) sobre E3, G3, F#3 y A#3: arriba con la grilla actual, abajo con la calibrada |
| `piano-keys-small.png`, `left-edge.png`, `right-edge.png`, `middle.png` | la imagen completa y los extremos ampliados |

`hl-compare.png` es el artefacto más elocuente: con la grilla actual el wash de E3 cubre el 63 %
derecho de E3 y el 41 % izquierdo de F3, y el de F#3 cae casi entero fuera de la negra dibujada
(cobertura 11 %).

## 6. Opciones

### A. Trazado manual en SVG (un path/polygon por tecla)

| | |
|---|---|
| Precisión | Exacta en el contorno real (esquinas redondeadas incluidas), pero el separador ya es recto a ±1,5 px: **la ganancia sobre C es ≤1,5 img px** |
| Esfuerzo | 27 teclas × ~45 puntos ≈ **1.200 puntos, ~7,8 KB de `d=`** (medido: la cara de una blanca da 37–60 puntos tras simplificar con Douglas-Peucker a 0,75 px, ~288 B por tecla) |
| Mantenimiento | Si cambia `img/piano-keys.jpg` hay que retrazar a mano; no hay fuente de verdad |
| Integración | Hay que abandonar los `rect`: `fillKey`/`clearKey` de PianoKeys trabajan sobre `rect`, y el highlight pasaría a `path`. Audio y fit no cambian |
| Problema extra | **Las negras no se pueden trazar automáticamente**: la tinta es un único componente conexo (un flood fill desde dentro de C#3 alcanza el 37,9 % de la imagen, o sea toda la red de trazos). Un tracer devuelve la silueta del teclado entero, no 27 formas; las negras habría que recortarlas a mano en el borde superior y en los separadores |

**Veredicto: no.** Mucho esfuerzo y mantenimiento para una ganancia que el ojo no distingue bajo un
wash translúcido.

### B. Extracción automática de contornos

| | |
|---|---|
| `magick -connected-components` | **Funciona y ya está instalado**: 16/16 caras crema limpias y 11/11 negras tras `-crop y≥25` + `Erode Disk:2` + umbral 30 %. Entrega *bounding boxes*, o sea exactamente la tabla de la opción C |
| `potrace` / `autotrace` / `inkscape` / `OpenCV` / `PIL` | **no instalados**; habría que agregar una dependencia solo para una tarea de una vez |
| Ruido / limpieza | Tres perillas (umbral, recorte superior, radio de erosión) y el detalle de que el papel rojo cae en ~40 % de gris: con un umbral de 45 % el rojo entra en la máscara de tinta y todo se fusiona. Documentado en §2 |
| Licencia | ImageMagick es Apache-2.0 y se usa **offline**: no agrega nada al sitio ni a `THIRD_PARTY_NOTICES.md` |

**Veredicto: sí, pero como herramienta de medición de una vez (alimenta la opción C), no como
generador de paths en runtime.**

### C. Grilla calibrada por tecla (rects con x/ancho variables)

| | |
|---|---|
| Precisión | **≤1,5 img px (1 VB) en las blancas** (la mitad de la deriva del separador) y 0 en las negras por construcción; el fondo de las negras queda a ±4,7 img si se usa una constante o exacto si se guarda por tecla |
| Esfuerzo | 27 pares `[x, ancho]` (~250 B) + ~30 líneas en `piano.js` |
| Mantenimiento | La tabla se documenta como “medida de `img/piano-keys.jpg` v1”; si cambia la imagen se vuelve a correr el script. Sin dependencias |
| Integración | Mínima: PianoKeys sigue generando el SVG, los `id` de nota y el `viewBox`; se sobreescriben `x`/`width`/`height` de cada `rect` después de construir. `fillKey`/`clearKey` (highlight) y `play(id + 12)` (audio) no cambian |

**Veredicto: es la recomendada.**

### D. Mantener la grilla uniforme y ajustar solo constantes

Lo mejor que se puede hacer sin tabla es `keyWidth = 1040/16`, `blackKeyWidth = 48`, offset
−11,3 VB (ajuste por mínimos cuadrados: `x = −17,35 + i × 103,62` img px).

| Métrica | Actual (15) | Mejor uniforme 16 | Tabla por tecla |
|---|---|---|---|
| Error medio del límite de blanca | 37,8 img / 24,6 VB / 38 % | 15,0 / 9,7 / 15 % | **≤1,5 / 1,0 / 1,5 %** |
| Error máximo (separadores interiores) | 48,8 img / 31,7 VB / 49 % | 20,0 / 13,0 / **20 %** | **≤1,5 / 1,0 / 1,5 %** |
| Cobertura de la tecla blanca | 65,7 % | 88,6 % (peor G4 81 %) | ~100 % |
| Cobertura de la tecla negra | 40,7 % | 80,2 % (peor A#4 61 %) | ~100 % |
| Teclas sin hit area | C#5, D5 | ninguna | ninguna |

**Veredicto: mejora mucho (2,5×) y es un cambio de tres constantes, pero deja 1 de cada 5 clicks
cerca de un separador sonando la nota vecina.** Sirve como paso intermedio si se quiere partir por
lo barato; no como destino.

## 7. Recomendación

**Opción C, con la tabla generada por la medición de la opción B**, y **extender el rango a 16
teclas** para que el dibujo completo sea interactivo. Es ~30 líneas en `piano.js`, sin tocar
`styles.css`, `index.html` ni `vendor/`, y baja el error de 38 % a ≤1,5 % de una tecla.

La razón de fondo: el problema **no es la forma de las teclas, es que el dibujo tiene 16 blancas
irregulares y el overlay asume 15 uniformes.** Un path resuelve la forma (que ya está bien) y no
resuelve el conteo ni la irregularidad.

## 8. Plan de implementación (no implementado)

### 8.1 Tabla de geometría (lista para pegar)

Valores `[x, ancho]` en unidades de `viewBox` para la vista completa de 16 teclas
(img px × 0,65). Ordenados por x; los bemoles coinciden con los nombres que ya usa
`nameFor()`/PianoKeys.

```js
// Geometría medida de img/piano-keys.jpg (1600x393): 16 blancas C3..D5 y 11 negras.
// [x, ancho] en unidades de viewBox para la vista de 16 teclas (px de imagen x 0.65).
// Ver specs/piano-tracing-eval.md §3 y /tmp/ptrace/overlay-calibrated.png.
const DRAWN_KEYS = {
  C3:  [   3.25, 48.75], Db3: [  26.00, 47.45], D3:  [  52.00, 62.73],
  Eb3: [  97.50, 47.45], E3:  [ 114.73, 64.35], F3:  [ 179.08, 70.20],
  Gb3: [ 219.05, 42.90], G3:  [ 249.28, 67.28], Ab3: [ 287.30, 49.40],
  A3:  [ 316.55, 74.42], Bb3: [ 368.55, 55.25], B3:  [ 390.98, 72.80],
  C4:  [ 463.78, 68.25], Db4: [ 500.50, 49.40], D4:  [ 532.02, 70.53],
  Eb4: [ 575.90, 50.05], E4:  [ 602.55, 67.60], F4:  [ 670.15, 72.15],
  Gb4: [ 716.30, 45.50], G4:  [ 742.30, 67.28], Ab4: [ 787.80, 47.45],
  A4:  [ 809.58, 66.95], Bb4: [ 859.30, 47.45], B4:  [ 876.52, 62.40],
  C5:  [ 938.93, 52.33], Db5: [ 965.90, 47.45], D5:  [ 991.25, 44.20]
};
const KEY_BOTTOM = 253.5;       // fondo dibujado de las blancas
const BLACK_KEY_BOTTOM = 152.3; // fondo dibujado de las negras
```

### 8.2 Archivos

| Archivo | Cambio |
|---|---|
| `piano.js` | `TOTAL_KEYS = 16`, `MAX_KEYS = 16`, la tabla `DRAWN_KEYS`, `KEY_BOTTOM`, `BLACK_KEY_BOTTOM`, y en `build()` sobreescribir `x`/`width`/`height` de cada `rect` después de `new PianoKeys.Keyboard(...)` |
| `styles.css` | **sin cambios**: los defaults `var(--keys-aspect, 5.2)`, `var(--keys-image-width, 100%)` y `var(--keys-fade, 0%)` siguen sirviendo para el fallback sin JS |
| `index.html` | sin cambios (el `<img>` ya declara 1600×393) |
| `vendor/pianokeys/index.js` | sin cambios (solo se posprocesan los `rect`) |
| `specs/piano-hero-interactive.md` | **pendiente**: subir a v0.5 con la geometría corregida (§3.2 de esta spec). No se tocó en esta evaluación |
| `AGENTS.md` | opcional: una línea sobre la tabla medida |

### 8.3 Integración con el fit continuo (7–16 teclas)

La tabla está expresada para la vista completa (16 teclas). Cuando se muestran `keys < 16`, la
imagen se dibuja a `(16/keys) × 100 %` de ancho y el `viewBox` sigue midiendo 1040 de ancho, así que
**la escala horizontal es `16 / keys`**. La escala **vertical también** es `16 / keys`, porque hoy
`keyHeight` vale `(255 × 15) / keys` para que el alto del SVG iguale el alto de la imagen mostrada
(verificado: a 7 teclas el `viewBox` es `0 0 1040 546.4`, y la imagen mide 0,526 W de alto contra
0,525 W del SVG). O sea: con `TOTAL_KEYS = 16` hay que pasar `keyHeight: (255 * 16) / keys` y
multiplicar **x, ancho y alto** de la tabla por el mismo factor.

```js
const scale = TOTAL_KEYS / keys;                       // 16 / keys
const [x, w] = DRAWN_KEYS[name];
rect.setAttribute("x", (x * scale).toFixed(2));
rect.setAttribute("width", (w * scale).toFixed(2));
rect.setAttribute("height", (isBlack ? BLACK_KEY_BOTTOM : KEY_BOTTOM) * scale);
```

Además:

- `keyWidth: 1040 / keys` se mantiene: es lo único que fija el ancho del `viewBox` (1040).
- `blackKeyWidth: (40 * 16) / keys` da igual, porque el ancho se sobreescribe; dejarlo por claridad.
- cambiar `--keys-image-width` a `(16 / keys) * 100 %`;
- cambiar `--keys-aspect` a `(5.2 * keys) / 16` (la fracción de alto visible se mantiene en 78,4 %);
- dejar `--keys-fade` en `30 / keys %`;
- **quitar el `x - 1`** de `build()`: existía para compensar el píxel que la librería reserva al
  stroke; con la tabla la x es explícita y el −1 descuadraría todo 1 px;
- mantener `rx`/`ry = 5` y el borrado del círculo de C4.

`highestFor(keys)` ya funciona para 16 (`index 15 → D5`), no hay que tocarlo. Verificado con un
harness Node sobre `vendor/pianokeys/index.js` (stub de DOM, sin navegador):

| keys | highest | rects | blancas / negras | ids | última nota | viewBox |
|---|---|---|---|---|---|---|
| 7 | B3 | 12 | 7 / 5 | 36…46 | Bb3 | 0 0 1040 546.4 |
| 10 | E4 | 17 | 10 / 7 | 36…51 | Eb4 | 0 0 1040 382.5 |
| 15 | C5 | 25 | 15 / 10 | 36…58 | Bb4 | 0 0 1040 255 |
| 16 | D5 | 27 | 16 / 11 | 36…61 | Db5 | 0 0 1040 239.1 |

Las 27 notas de la tabla existen como `rect` a 16 teclas (`missingInTable = none`), el `x` máximo
tras el posproceso es 991,25 (< 1040) y `D5` queda con id 62 → MIDI 74 → 587,3 Hz, correcto.

Efecto secundario a verificar: para anchos < 744 px el fit no cambia (N < 16); para 744 px o más
ahora se muestran 16 teclas en vez de 15, y a 320 px las teclas dibujadas pasan de 42,5 a 45,4 px
CSS (+6,7 %) porque el dibujo tiene 16 y no 15. Es una mejora (se acerca al objetivo de 48 px), pero
es un cambio visual de la imagen de fondo.

### 8.4 Highlight, audio y fallback

- **Highlight**: no cambia. `keyboard.fillKey(name, HOVER)` / `clearKey(name)` siguen funcionando
  porque los `rect` conservan su `id` de nota y solo se movieron. El wash pasa a caer dentro de la
  tecla dibujada.
- **Audio**: no cambia (`play(id + 12)`). El rango de ids se extiende hasta D5 (62 → MIDI 74), que
  la fórmula `440·2^((midi−69)/12)` ya resuelve.
- **Fallback sin JS**: no cambia. La imagen sigue siendo la visual y el `aspect-ratio`/`width` por
  defecto de CSS muestran las 16 teclas completas sin fade.
- **Accesibilidad**: sigue `aria-hidden="true"`; no hay texto nuevo, así que no hay claves `ES`.

### 8.5 Riesgos

| Riesgo | Mitigación |
|---|---|
| La tabla queda atada a `img/piano-keys.jpg` | Comentario en `piano.js` apuntando a esta spec + guardar el script de medición (p. ej. `specs/measure-piano-keys.py`, fuera del deploy) |
| El paso de 15 a 16 cambia el recorte a ≥744 px | Revisar 712 / 744 / 768 / 1040 / 1440 antes de mergear |
| Los rects de las últimas teclas se salen del `viewBox` cuando `keys < 16` (p. ej. B3 a 7 teclas termina en x = 1060 VB) | Es correcto: el SVG raíz y el contenedor recortan en el mismo punto que la imagen; verificar que no quede una franja clickeable fuera del fade |
| Si se cambia `keyWidth` en las opciones, el `viewBox` deja de ser 1040 y todo se corre | Dejar un comentario: `keyWidth` solo controla el `viewBox`; la geometría real es la tabla |
| `keyHeight` también tiene que escalar por `16/keys`; si queda fijo en 255 el alto del SVG no iguala el de la imagen y las negras caen a la altura equivocada | Es la trampa más fácil de cometer: la tabla escala en x **y** en y (§8.3) |
| Redondeo a 2 decimales | Error máximo 0,005 VB px, despreciable |

### 8.6 Criterio de aceptación

1. Sobre `overlay-calibrated.png` (o un overlay equivalente generado con la tabla ya en `piano.js`),
   **las 27 teclas quedan dentro de ±2 VB px (≈3 img px) de su contorno dibujado**.
2. Hover sobre cada una de las 27 teclas a 1040 px: el wash no cruza el separador dibujado más de
   2 px y no toca la tecla vecina.
3. Click en el centro y en los dos cuartos de cada tecla: suena siempre la nota dibujada
   (C3…D5, con bemoles en las negras).
4. A 320 / 375 / 480 / 712 / 768 / 1040 / 1440 el highlight sigue calzando (la tabla escala por
   `16/keys`) y la cantidad de teclas visibles es 7…16.
5. Sin JS se ve exactamente lo de hoy.
6. Consola sin errores; ES/EN intacto; los cuatro spirals y el resto del hero sin cambios.
7. Verificación **manual en navegador** (regla del repo: sin Playwright ni capturas de agente).

## 9. Próximo paso

1. Aprobar la opción C y el paso a 16 teclas.
2. Implementar §8.1–8.3 en `piano.js` (una sola función nueva, `applyDrawnGeometry(svg, keys)`).
3. Actualizar `specs/piano-hero-interactive.md` a v0.5 con la tabla y el cambio 15 → 16.
4. Revisión visual del usuario en navegador con el criterio de §8.6.
5. Si se quiere dejar reproducible la medición, copiar `measure2.py`/`cc.py`/`calibrated.py` a
   `specs/` (excluido del deploy) con una nota de uso.

## 10. Historial

- **v0.1** (2026-12-03): evaluación completa. Se mide el raster con ImageMagick + Python puro, se
  descubre que el dibujo tiene 16 blancas (C3–D5) y 11 negras, se cuantifica el error de la grilla
  actual (38 % medio / 76 % máximo de una tecla), se comparan las cuatro alternativas y se
  recomienda la tabla calibrada por tecla. Nada implementado.
