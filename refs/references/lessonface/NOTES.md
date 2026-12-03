# Lessonface profile — reference snapshot

## What this is

A saved copy of Patricio Encalada's public Lessonface instructor profile:

- Upstream URL: <https://www.lessonface.com/instructors/patricio-encalada>
- Captured: as committed in `050cd39` ("lesson face")
- Files: `Patricio Encalada _ Lessonface.html` (145 KB) plus its asset directory
  `Patricio Encalada _ Lessonface_files/` (53 files, 9.4 MB)

Filenames are kept exactly as saved so the snapshot still renders if opened
directly from this folder.

## Why it is not published

It is excluded from the deployment by the root `.vercelignore` (the whole `refs/`
tree is). Two reasons beyond it being an archive:

1. **It carries third-party tracking code.** The asset directory includes
   `posthog-recorder.js`, `datadog-logs-v4.js` and `ad_status.js`, among 35 scripts
   and 7 stylesheets from the Lessonface platform. None of that should be served
   from Patricio's own domain.
2. It is a 9.4 MB snapshot of someone else's page, not site content.

## What was extracted from it, and where it went

| Source (line in the saved HTML) | Content | Destination in the live site |
|---|---|---|
| L495–L496 | 10+ years teaching and live performance; multi-instrumentalist (piano, guitar, voice); 5+ years as pianist in a jazz big band; Berklee Latin Music summer camp 2018, Santiago | `#about`, first paragraph |
| L498, L507 | Flexible, goal-based teaching; understanding over memorising; plays along with the student (guitar accompaniment while they play piano) | `#about`, second paragraph |
| L514 | Curriculum: Thompson, Bastien, Bartók, Czerny; repertoire from Bach to Chopin, Satie and Scott Joplin | `#classes`, the lead paragraph next to the heading |
| L497 | 7 years in an inclusive school for ASD children, group music workshops and theory lessons | `#classes`, fourth card ("Inclusive music") |
| L466–467, L477, L479 | $30 USD / 30 minutes; 5% off for 5+ lessons, 10% off for 10+ | `#live` blurb and the form label |
| L438 | Public profile URL | The "Lessonface" link in the social list |

The original text contains typos (`Conservaroty`, `trough`, `rythm`, `accuaretly`,
`tenchnique`, `begginners`, `repertoir`). It was corrected while adapting, not
copied verbatim.

## What was deliberately left out

- **Credentials block (L521–L525)**: only Berklee Latin 2018 and the Conservatorio
  Laurencia Contreras made it in, folded into `#about`. The industrial engineering
  degree (Universidad del Desarrollo) and the international business degree
  (Cologne Business School) are not music-related and were dropped.
- **Certificate links (L526)**: they point at Lessonface's CDN
  (`/sites/default/files/teaching-materials/155792/...`) and include personal
  documents (degree certificate, transcript). Not linked from the site.
- **Reviews block (L533)**: the container is empty in this snapshot; the reviews are
  loaded by JavaScript and were not captured. Nothing to reuse.
- **The two images**: `foto-pianista-big-band.jpg` (150×150, 4.4 KB) and
  `foto-pianista-big-band(1).jpg` (720×405) were evaluated for the site's image
  slots and discarded. The first is too small and too compressed; the second is
  16:9 and would need a 58% width crop to fit a 3:4 slot, while `img/big-band.jpg`
  already covers the same subject at a better ratio. They stay here as reference.

## Videos

The profile embeds a single YouTube video, `BVpChuTALRk`. It matches the first
video already linked from the site ("Sunset acoustic session"), which confirms
that link. No additional video IDs, and no personal YouTube or Instagram profile,
appear anywhere in the page.
