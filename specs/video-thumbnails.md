# Thumbnails de video — diagnóstico y propuestas

Sección afectada: `#videos` (`index.html` líneas 261-372), estilos en `styles.css`
`.works` / `.work*` (líneas 672-893).

## 1. Cómo está hoy

Cada tarjeta es un `<a data-viewer="video">` con una `<img>` que apunta al thumbnail
de YouTube:

```html
<img class="procedural-visual"
     src="https://img.youtube.com/vi/BVpChuTALRk/maxresdefault.jpg"
     style="object-position:30% 45%"
     onerror="this.onerror=null;this.src='…/hqdefault.jpg'">
```

y el recorte lo hace CSS: `.work-media` es `aspect-ratio: 4/5` (o `1/1` para Calle
Autista), la imagen es `object-fit: cover` y `object-position` se ajusta inline por
tarjeta.

En desktop la tarjeta mide ~447×559 px (binder 1040 − padding 56×2 = 928, dos
columnas con gap 34). El origen es 1280×720: al cubrir un marco 4:5 solo sobrevive
**~45 % del ancho**. Ese recorte, y no la foto, es el problema principal.

### Lo que se ve hoy

| # | Video | Duración | Qué pasa |
|---|-------|----------|----------|
| 1 | `BVpChuTALRk` — Sunset acoustic session | 12:11 | Es un plano de dos (guitarra + trompeta). El recorte 4:5 deja **solo al guitarrista**: el trompetista desaparece por completo, aunque el pie de la tarjeta lo nombra. |
| 2 | `-LJb8rKNplU` — Cuerda Floja, live | 8:49 | Frame con un peatón y autos estacionados de fondo, sujeto descentrado y poca luz; el pie dice "piano" pero la imagen muestra al baterista. |
| 3 | `7AAXXZAqIAY` — With Calle Autista | 14:17 | El thumbnail subido tiene **"CALLE AUTISTA" quemado** arriba a la derecha, justo debajo del chip "VIDEO". El recorte 1:1 lo corta en "CA / AU". |

Otros puntos:

- **Peso y formato**: 111 KB / 132 KB / 198 KB de JPEG 1280×720 para un slot de
  447 px, desde un tercer origen (`img.youtube.com`), sin AVIF/WebP ni `srcset`.
  El fallback `hqdefault` (480×360, 4:3 con barras negras) se vería blando y con
  barras si el `maxresdefault` falla.
- **`maxresdefault` no es confiable**: para algunos videos YouTube devuelve un
  placeholder gris de 120×90 con HTTP 200, y el `onerror` no lo detecta.
- **Placeholder morado**: el `<style>` inline del `<head>` (líneas 52-54) pinta
  `linear-gradient(125deg, #291d34, #904586)` detrás de `.procedural-visual`
  mientras carga la imagen. Es un resto del template y no pega con la paleta.
- **Botón de play**: círculo blanco de 54 px al centro exacto; en la tarjeta 3 cae
  sobre la cara. El chip "VIDEO" es redundante con el triángulo.
- **Dos lenguajes visuales**: la grilla de fotos (`#collage`) es gris y se colorea
  al hover; las tarjetas de video son a color con desaturación leve.

### Material disponible

Los tres videos están disponibles hasta 1080p y tienen mucho material mejor que
el frame automático: en `BVpChuTALRk` el minuto 3:00 tiene el plano completo de
los dos músicos con la trompeta levantada; en `7AAXXZAqIAY` el minuto 8:00 es un
primer plano del guitarrista, sin texto quemado; en `-LJb8rKNplU` el minuto 1:15
es un detalle de las manos en el teclado (y calza con el pie "piano").

## 2. Propuestas

### A — Still curado, misma grilla

Elegir el segundo exacto de cada video y exportar la imagen **ya compuesta** en la
proporción de la tarjeta (4:5 o 1:1), sin recorte de CSS. Guardar en `img/videos/`
en AVIF + WebP + JPEG de respaldo, 1x y 2x (`447×559` / `894×1118`).

- **Arregla**: encuadre, texto quemado, tercer origen, peso (~30-50 KB AVIF vs
  110-200 KB JPEG), placeholder morado, y el riesgo del placeholder gris.
- **No arregla**: en 4:5 el plano de dos no entra; la tarjeta 1 sigue mostrando a
  un solo músico.
- **Costo**: ~10 min por video la primera vez. Un `tools/make-video-thumbs.sh` con
  el segundo y el crop de cada tarjeta lo deja reproducible si se cambia un video.
- **Riesgo**: si el video se reemplaza, el still queda viejo (se nota en la
  duración del chip si se usa C).

### B — Primer video destacado en 16:9

La tarjeta 1 pasa a `grid-column: 1 / -1` con `aspect-ratio: 16/9`; las otras dos
siguen en 4:5 / 1:1 y el bloque "Más Videos" se convierte en una franja de cierre
a todo el ancho.

- **Arregla**: el recorte de la tarjeta 1 sin tocar la imagen — el plano completo
  de los dos músicos entra tal cual. Da jerarquía: hoy las tres tarjetas pesan
  igual y la sección no tiene foco.
- **Costo**: ~10 líneas de CSS y mover el `<article>` de archivo; el alto se
  mantiene (928 px de ancho en 16:9 = 522 px, vs. 559 px de la tarjeta 4:5
  actual), así que el ritmo vertical de la sección no cambia.
- **Funciona con o sin A**: se puede aplicar sobre los thumbnails de YouTube.
- **Riesgo**: en móvil (una columna) la tarjeta 1 queda más baja que las otras;
  aceptable, o se deja 4:5 bajo 768 px.

### C — Duotono crimson + metadata real

- **Duotono**: `filter: grayscale(1)` en la imagen y un `::after` con
  `background: var(--hot-red)` + `mix-blend-mode: color`, que se apaga en hover
  (el color vuelve). `isolation: isolate` en `.work-media` para que el blend no
  se escape al fondo.
- **Metadata**: reemplazar el chip "VIDEO" por la duración real (`12:11`, `8:49`,
  `14:17`) y mover el play a una pastilla abajo a la izquierda (`▶ 12:11`, fondo
  negro translúcido con blur) para no tapar caras.
- **Arregla**: unifica con la grilla de fotos (que ya es gris → color al hover),
  disimula el texto quemado y el chip deja de ser redundante.
- **Costo**: solo CSS + 3 valores de duración; cero assets.
- **Riesgo**: el duotono esconde color y caras por defecto. Si se percibe frío,
  bajar la opacidad del layer o dejarlo solo en hover inverso (color → duotono).

### D — Solo el tratamiento, sin tocar los stills

C aplicado sobre los thumbnails de YouTube tal como están.

- **Costo**: cero assets, ~20 líneas de CSS.
- **Arregla**: consistencia visual y el chip.
- **No arregla**: el recorte (tarjeta 1 sin trompetista, tarjeta 3 con "CA / AU")
  ni el peso ni el tercer origen.

## 3. Recomendación

**A + B + C**, en ese orden de impacto:

1. **B** es la mayor ganancia por línea de código: recupera el plano de dos en la
   tarjeta 1 y le da foco a la sección. Si hay que elegir una sola cosa, es esta.
2. **A** es lo que hace que las otras dos tarjetas se vean intencionales (manos en
   el teclado para Cuerda Floja, primer plano sin texto para Calle Autista) y saca
   la dependencia de `img.youtube.com`.
3. **C** es barato y cierra la brecha con la grilla de fotos.

Si no se quiere producir assets todavía: **B + D** ya mejora bastante y es ~30
líneas de CSS.

## 4. Implementación

### Assets (A)

```
img/videos/
  sunset-16x9.avif       sunset-16x9@2x.avif      (928×522 / 1856×1044)
  sunset-16x9.webp       sunset-16x9@2x.webp
  sunset-16x9.jpg        sunset-16x9@2x.jpg
  cuerda-floja-4x5.…     (447×559 / 894×1118)
  calle-autista-1x1.…    (447×447 / 894×894)
```

Origen: frame de 1080p (formato `137` en yt-dlp) para que el 2x no quede blando;
720p alcanza justo para 1x. Exportar sin recorte de CSS: la imagen ya sale en
16:9, 4:5 o 1:1.

### HTML

```html
<div class="work-media duotone">
  <div class="work-wash"></div>
  <span class="work-tag" data-en="Live session">Sesión en vivo</span>
  <span class="work-pill">…▶ 12:11</span>
  <picture>
    <source type="image/avif" srcset="img/videos/sunset-16x9.avif 1x, img/videos/sunset-16x9@2x.avif 2x">
    <source type="image/webp" srcset="img/videos/sunset-16x9.webp 1x, img/videos/sunset-16x9@2x.webp 2x">
    <img class="procedural-visual" src="img/videos/sunset-16x9.jpg"
         alt="…" width="928" height="522" loading="lazy" decoding="async">
  </picture>
</div>
```

`picture { display: contents }` para que el `img` siga llenando `.work-media` sin
el hueco de baseline que deja el wrapper inline. Quitar el `onerror` inline y el
`<style>` del `<head>`; si ya no queda ninguna imagen remota, quitar también el
`preconnect` a `img.youtube.com`. El `aspect-ratio: 4/3` y el `min-height: 1px`
de ese `<style>` se movieron a `.procedural-visual` en `styles.css` para no
cambiar el retrato de Contents en móvil; del bloque solo se eliminó el degradado.

### CSS (B y C)

```css
.work-media { isolation: isolate; }
.work.featured { grid-column: 1 / -1; }
.work.featured .work-media { aspect-ratio: 16 / 9; }
.work-archive.banner { grid-column: 1 / -1; aspect-ratio: auto; flex-direction: row; }

.work-media.duotone::after {
  content: ""; position: absolute; inset: 0;
  background: var(--hot-red); mix-blend-mode: color;
  opacity: .72; z-index: 1; pointer-events: none;
  transition: opacity .45s ease;
}
.work:hover .work-media.duotone::after { opacity: 0; }
```

### Documentación

- Actualizar `AGENTS.md` §Proyecto con la convención de `img/videos/` y el script
  de exportación.
- Actualizar el `alt` de cada tarjeta si cambia el still. Hoy el de Cuerda Floja
  dice "Patricio playing drums…" y el pie dice "piano": describen cosas distintas
  (imagen vs. video) y con una imagen nueva hay que reescribirlo igual.
- Las duraciones (`12:11`, `8:49`, `14:17`) no se traducen; el tag "Sesión en vivo"
  usa `data-en="Live session"` y el título del banner `data-en="More videos"`.

## 5. Decisiones tomadas

- **B + A + C**, implementado: tarjeta 1 destacada 16:9, stills locales curados,
  duotono crimson + pastilla de duración + tag "Live session".
- Stills: `sunset-16x9` (3:00, plano completo de los dos), `cuerda-floja-4x5`
  (1:15, manos en el teclado, calza con el pie "piano") y `calle-autista-1x1`
  (8:00, guitarrista sin texto quemado).
- Se mantuvo el 1:1 con stagger para Calle Autista; el banner reemplaza la
  tarjeta cuadrada de archivo.
- Pendiente: el link al canal de YouTube en el banner (TODO en `index.html`).

Preview temporal de las variantes (ya no necesario, se puede borrar):
`/tmp/video-thumbs-preview/index.html`.
