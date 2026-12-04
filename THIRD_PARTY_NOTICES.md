# Third-party notices

## Crimson Press Kit

The layout in `index.html`, `styles.css` and `script.js` is derived from the
"Crimson Press Kit" experiment in
[pulkitxm/claude-directory](https://github.com/pulkitxm/claude-directory/tree/main/portfolios/crimson-press-kit-h25),
used under the MIT License reproduced below.

The upstream project ships no third-party assets: its visuals are CSS gradients,
canvas-generated noise, data-URI SVG and inline SVG icons, and its typography uses
system fonts. Its `ASSET_PROVENANCE.json` declares `"assets": []` and
`"remote_dependencies": []`.

Content, photographs and copy in this repository are Patricio Encalada's own and
are not covered by the license below.

---

MIT License

Copyright (c) 2026 Pulkit

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Scope notice: This license covers material that the contributors are
authorized to license. Third-party materials remain subject to their
applicable licenses and notices. See LICENSING.md, ASSET_PROVENANCE.json
and THIRD_PARTY_NOTICES.md.

---

## three.js

`vendor/three/three.module.min.js` and `vendor/three/three.core.min.js` are
copies of [three.js](https://threejs.org/) r186 (0.186.1), used under the MIT
License. The copyright and SPDX header is included in each file.

Copyright 2010-2026 Three.js Authors.

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## piano.js sampler and piano samples

`vendor/piano/piano.js` is a copy of
[`musictheory/piano.js`](https://github.com/musictheory/piano.js), used under
the MIT License. The full license text is included in the file header.

Copyright (c) 2015 musictheory.net, LLC.
Copyright (c) 2007 Mats Helgesson.

`vendor/piano/piano.mp3` contains the piano samples from that project,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The recordings are by Mats Helgesson (a Yamaha CF-3 grand piano). Attribution:
piano samples by Mats Helgesson, via
[musictheory/piano.js](https://github.com/musictheory/piano.js), CC BY 4.0.

## Piano lab background sequences

`vendor/tracks.js` contains note sequences (no audio recordings) for six
public-domain compositions, played through the sampled piano:

- Erik Satie, *Gymnopédie No. 1*, derived from
  [gymnopedie_1.mid](https://www.mutopiaproject.org/ftp/SatieE/gymnopedie_1/gymnopedie_1.mid)
  on the Mutopia Project (typeset by Evin Robertson, public domain).
- Ludwig van Beethoven, *Für Elise* (WoO 59), derived from
  [File:Für Elise.mid](https://commons.wikimedia.org/wiki/File:F%C3%BCr_Elise.mid)
  by Michael Bednarek on Wikimedia Commons (public domain).
- Claude Debussy, *Clair de Lune* (the first 16 bars), derived from
  [debussy_Ste_Bergamesq_Clair.mid](https://www.mutopiaproject.org/ftp/DebussyC/L75/debussy_Ste_Bergamesq_Clair/debussy_Ste_Bergamesq_Clair.mid)
  on the Mutopia Project (typeset by Keith OHara, public domain).
- Robert Schumann, *Träumerei* (Kinderszenen Op. 15 No. 7), derived from
  [SchumannOp15No07.mid](https://www.mutopiaproject.org/ftp/SchumannR/O15/SchumannOp15No07/SchumannOp15No07.mid)
  on the Mutopia Project (typeset by Ying-Chun Liu, public domain).
- Johann Sebastian Bach, *Preludio en Do mayor* (BWV 846), derived from
  [wtk1-prelude1.mid](https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid)
  on the Mutopia Project (typeset by Tobias Erbsland, public domain).
- Frédéric Chopin, *Preludio Op. 28 No. 4*, derived from
  [Chop-28-4.mid](https://www.mutopiaproject.org/ftp/ChopinFF/O28/Chop-28-4/Chop-28-4.mid)
  on the Mutopia Project (typeset by Magnus Lewis-Smith, public domain).

The Rhodes and Hammond sounds in the lab are sampled; their sources are listed
below.

## Piano lab Rhodes samples

`vendor/samples/rhodes.mp3` and `vendor/samples/rhodes.json` are derived
from **jRhodes3c** (1977 Rhodes Mark I Stage 73) by Jeffrey Learman, used under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution:
jRhodes3d — <https://github.com/sfzinstruments/jlearman.jRhodes3d>.

The sprite uses the mono, looped FLAC samples from the 73–95 velocity layer,
concatenated into one MP3 with the same zone format as the piano.

## Piano lab Hammond samples

`vendor/samples/hammond.mp3` and `vendor/samples/hammond.json` are derived
from the [Keyboardia](https://github.com/adewale/keyboardia) conversion of the
FreePats **Drawbar Organ Emulation** (setBfree) bank, released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Source:
<https://freepats.zenvoid.org/Organ/electric-organ.html>.

## PianoKeys (no longer used)

`vendor/pianokeys/` is kept in the repository but is no longer loaded by the
hero keyboard, which now uses three.js. It remains a copy of
[`@jesperdj/pianokeys`](https://github.com/jesperdj/pianokeys) version 1.0.7,
used under the MIT License. The full license text is included in the file
header and in `vendor/pianokeys/LICENSE`.

Copyright (c) 2021 Jesper de Jong.
