# `old/` — archived material

This directory is **not part of the published site**. It is excluded from the
Vercel deployment by the root `.vercelignore`, so nothing here is served publicly.

It exists so the previous design and the source references stay recoverable
without keeping them in the live tree.

## Contents

| Path | What it is |
|---|---|
| `index.html` | The previous single-page site (26 KB), self-contained: inline CSS, inline ES translation dictionary, dark mode, mailto booking form. Kept **verbatim** as the source of truth for the original copy. |
| `Index/index.html` | An older, smaller copy of the page (13 KB). Superseded by `index.html`; kept only for history. |
| `Fotos Músico/` | 16 photographs that were byte-identical duplicates of the files in `/img`. Archived rather than deleted. |
| `references/lessonface/` | Saved snapshot of Patricio's public Lessonface profile, used as a source for the current copy. See its own `NOTES.md`. |

## Viewing the archived page

`old/index.html` keeps its original relative image paths (`img/...`), which resolve
against `old/` and therefore 404 from here. To preview it with working images,
serve the repository root and copy the file up temporarily:

```sh
cp old/index.html ./_old-preview.html
python3 -m http.server 8000
# open http://localhost:8000/_old-preview.html
rm ./_old-preview.html
```

Do not commit `_old-preview.html`.

## Note on the images

`/img` at the repository root still holds the 19 photographs the live site uses.
They were re-encoded (max 1600 px on the long edge, JPEG quality 80, metadata
stripped) when the current design was introduced, so the files archived in
`Fotos Músico/` are the original, heavier versions.
