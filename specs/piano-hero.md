# Spec — Teclado de piano al pie del hero

| | |
|---|---|
| Estado | Borrador v0.2 — decisiones base cerradas (iterable) |
| Fecha | 2026-12-02 |
| Fuente visual | `refs/design/piano.jpeg` (1600×533) y `refs/design/hero.jpeg` (mockup) |
| Archivos | `index.html`, `styles.css`, `img/piano-keys.jpg` (nuevo), `.vercelignore` |
| Fuera de deploy | `refs/` y `specs/` quedan excluidos por `.vercelignore` |

Iteración interactiva con la librería PianoKeys: ver `specs/archive/piano-hero-interactive.md`.

## 1. Objetivo

Reemplazar el **primer** `.spiral` —el que separa `#cover` de `#contents`— por una banda de teclado de piano derivada de `refs/design/piano.jpeg`, para que el hero termine en un teclado y la página de Contents continúe sin anillado. Los otros cuatro `.spiral` no se tocan.

La referencia `refs/design/hero.jpeg` ya muestra el resultado buscado: el teclado ocupa el pie del póster rojo, a todo el ancho, con las teclas cortadas por el borde inferior y las esquinas redondeadas del póster.

## 2. Estado actual

- `#cover` es `.page.cover`: fondo `--crimson` `#c83d32`, radio 26px, `overflow: hidden`, flex column con `justify-content: space-between`, padding `28px 22px` (mobile) / `52px 56px` (≥768px). Hijos: `.cover-head`, `.collage`, `.cover-foot`.
- El primer `.spiral` es un `<div>` de 58px de alto con `margin: -22px 0` y z-index 5; el coil es un SVG generado en `script.js` (`--coil`). Deja un gap neto de 14px entre páginas y se superpone 22px sobre cada una.
- Hay cinco `.spiral` en total: después de cover, contents, about, videos y classes. Solo se reemplaza el primero.
- `refs/design/piano.jpeg`: 1600×533. Rojo `#DC3129` en la banda superior (112px) y en el margen inferior (28px); teclas crema `#F8EAD5` con contornos negros. El área de teclas es 1600×393 desde `y=112`.
- El rojo del asset no coincide con `--crimson` (`#DC3129` vs `#c83d32`): si se pega tal cual, se ve una costura. Hay que recolorear el rojo o volverlo transparente.
- `refs/` está excluido del deploy por `.vercelignore`; el asset final va en `img/`.

## 3. Propuesta v1

### 3.1 Composición

```
#cover
  cover-head
  collage
  cover-foot
  cover-keys   ← teclado full-bleed, pegado al borde inferior
(gap 14px)
#contents
```

- El teclado es el último hijo de `#cover` y llega a los bordes de la página con márgenes negativos que cancelan el padding; el `border-radius` + `overflow: hidden` del cover lo recortan.
- `.cover-foot` queda arriba del teclado, como en el mockup.
- Se elimina el primer `.spiral`. El gap neto de 14px se conserva con `margin-bottom: 14px` en `.cover` (ajustable).
- Sin interacción ni audio en v1: es decorativo.

### 3.2 Asset

Crear `img/piano-keys.jpg` recortando la fuente al área de teclas y recoloreando el rojo al crimson del sitio:

```sh
magick refs/design/piano.jpeg \
  -crop 1600x393+0+112 +repage \
  -fuzz 20% -fill '#c83d32' -opaque '#dc3129' \
  -quality 92 img/piano-keys.jpg
```

- Resultado: 1600×393, ~70 KB, rojo dominante ≈ `#C73D32`, prácticamente igual a `#c83d32`.
- El `-fuzz 20%` solo alcanza rojos; el crema y el negro quedan intactos (verificado con histograma).
- Alternativa exacta si se nota la costura: PNG/WebP con el rojo transparente y `background: var(--crimson)` en el contenedor. WebP q90 ≈ 38 KB. Se evalúa solo si hace falta.
- Mantener `refs/design/piano.jpeg` como fuente; no se sirve.
- Si se itera el recorte, cambiar el nombre del archivo (`piano-keys-v2.jpg`) para evitar la caché de 7 días de `/img/`.

### 3.3 HTML

- Quitar `<div class="spiral"></div>` entre `#cover` y `#contents`.
- Agregar al final de `#cover`, después de `.cover-foot`:

```html
<div class="cover-keys" aria-hidden="true">
  <img src="img/piano-keys.jpg" alt="" width="1600" height="393">
</div>
```

### 3.4 CSS

```css
.cover {
  margin-bottom: 14px;
}

.cover-keys {
  flex-shrink: 0;
  aspect-ratio: 5.2 / 1;
  min-height: 64px;
  margin: 28px -22px -28px;
  overflow: hidden;
  background: var(--crimson);
}

.cover-keys img {
  display: block;
  width: 100%;
  height: auto;
}

@media (min-width: 768px) {
  .cover-keys {
    margin: 34px -56px -52px;
  }
}
```

- `aspect-ratio: 5.2/1` da ~200px de alto a 1040px de ancho; el `<img>` mide `width / 4.07` (~255px), así que el contenedor recorta la parte inferior de las teclas, igual que el mockup (ratio visible medido ~5.26:1).
- `min-height: 64px` evita que en mobile quede demasiado fina. A 300px de ancho, 300/64 = 4.69 > 4.07, así que no recorta los costados.
- `background: var(--crimson)` cubre subpíxeles del borde superior.
- `.cover-keys` queda estático, debajo del `.page-grain` del cover (el grain es `position: absolute`), así el teclado recibe la misma textura que el resto del póster. Si se prefiere nítido, agregar `position: relative; z-index: 3;`.
- El `margin-top` garantiza separación del `.cover-foot`; `justify-content: space-between` reparte el resto del aire.
- No se toca el resto de `.spiral` ni el JS.

### 3.5 Responsive

| Ancho del teclado | Alto aprox. |
|---|---|
| 300px (mobile 320) | 64px (min-height) |
| 355px (mobile 375) | 68px |
| 712px (tablet 768) | 137px |
| 1040px (desktop máx.) | 200px |

Mismo asset en todos los tamaños; no hay versión mobile aparte.

### 3.6 Accesibilidad, i18n y performance

- Decorativo: `alt=""` (y `aria-hidden="true"` en el wrapper). No agrega texto, así que no hay claves nuevas en `ES`.
- Sin JS nuevo, sin animación, sin audio. `prefers-reduced-motion` no cambia.
- `width`/`height` en el `<img>` evitan CLS; el asset pesa ~70 KB y se cachea 7 días como el resto de `/img/`.
- `refs/` sigue fuera del deploy; `specs/` se agrega a `.vercelignore` para no publicar esta spec.

### 3.7 Verificación

- `python3 -m http.server` desde la raíz y revisar en el navegador. La verificación visual la hace el usuario; no se corre Playwright ni capturas (regla del repo).
- Desktop (1040/1440) y mobile (320/375): teclado full-bleed, sin costura de rojo, teclas cortadas abajo, `.cover-foot` arriba, sin spiral entre cover y contents, gap de 14px legible.
- Los otros cuatro spirals siguen igual.
- Toggle ES/EN intacto.
- Consola sin errores y `img/piano-keys.jpg` carga.
- Si se nota la costura del rojo, pasar a la variante transparente (3.2).

## 4. Decisiones cerradas (2026-12-02)

| Tema | Decisión |
|---|---|
| Ubicación | Teclado dentro del cover, full-bleed al borde inferior; se elimina el primer spiral. |
| Alto desktop | ~200px a 1040px de ancho (`aspect-ratio: 5.2/1`). |
| Rojo | Recolorear el asset a `#c83d32`; no se cambia el rojo del cover. |
| Gap cover→contents | 14px. |
| Teclas | Cortadas por el borde inferior, como el mockup. |
| Otros anillados | Se mantienen los cuatro restantes. |

Las alternativas (banda entre páginas, alto 140/250px, cambiar el cover a `#DC3129`, asset transparente, gap 0/overlap) quedan descartadas para v1, pero siguen documentadas arriba por si la iteración visual pide volver a ellas.

## 5. Decisiones abiertas (detalles menores)

1. **Grain sobre el teclado**: dejarlo debajo del `.page-grain` (misma textura que el póster) vs. levantarlo con `position: relative; z-index: 3` (teclas más nítidas). Se decide al verlo en el navegador.
2. **Nombre del asset**: `img/piano-keys.jpg` vs. `img/hero-piano.jpg`.
3. **Interacción**: estático en v1 vs. hover/sonido/parallax (fuera de alcance por ahora).
4. **Ajuste fino del alto**: 200px es el punto de partida; se puede mover entre ~180 y ~220px después de la primera pasada visual.

## 6. Fuera de alcance

- Reemplazar los otros cuatro anillados.
- Cambiar textos, collage, i18n o el formulario.
- Audio o interacción por tecla.
- WebP/AVIF como formato principal (se puede evaluar después).
- Cambios de deploy más allá de ignorar `specs/`.

## 7. Historial

- **v0.1** (2026-12-02): borrador inicial. Asset validado con ImageMagick; composición y CSS propuestos sin implementar.
- **v0.2** (2026-12-02): se cierran ubicación (dentro del cover), alto (~200px), rojo (recolorear el asset) y gap (14px). Quedan solo detalles menores.
