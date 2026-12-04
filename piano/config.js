// Constantes del teclado y configuración mutable.
//
// El sitio usa los valores por defecto; el laboratorio los muta desde los
// sliders. `createConfig()` devuelve objetos planos y mutables, y cada módulo
// lee `config.P` / `config.COLOR` / `config.HOVER` en el momento de usarlos, así
// que reconstruir después de cambiar un valor es suficiente.

export const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

export const WHITE_KEYS = [
  "C2", "D2", "E2", "F2", "G2", "A2", "B2",
  "C3", "D3", "E3", "F3", "G3", "A3", "B3",
  "C4", "D4", "E4", "F4", "G4", "A4", "B4",
  "C5", "D5", "E5", "F5", "G5", "A5", "B5"
];

// Rango que cubre el sampler: C2-B5.
export const MAX_WHITES = WHITE_KEYS.length;

// Black key centre, in white-key units from the left edge of the octave.
export const BLACK_CENTER = { C: 0.9, D: 2.05, F: 3.9, G: 4.95, A: 6.05 };
export const BLACK_NAME = { C: "Db", D: "Eb", F: "Gb", G: "Ab", A: "Bb" };

export const TARGET_KEY_WIDTH = 39;
export const MAX_KEYS = 28;
export const TOUCH_SLOP = 10;
export const HOVER_GAP = 40;

// Computer keyboard: the MAX layout of Virtual Piano / ScreenPiano (the one
// letter sheets are written for). White keys run 1-0, Q-P, A-L, Z-M from C2 to
// C7; Shift plays the black key above (E and B have no sharp). The keybed stops
// at B5, so only the first 28 whites are reachable. Physical `code`s are used so
// the letters stay put on a Latin American keyboard; the mapping avoids
// punctuation there (`;` is `ñ`).
export const TYPED_WHITE = [
  ["Digit1", 0], ["Digit2", 2], ["Digit3", 4], ["Digit4", 5],
  ["Digit5", 7], ["Digit6", 9], ["Digit7", 11],
  ["Digit8", 12], ["Digit9", 14], ["Digit0", 16], ["KeyQ", 17],
  ["KeyW", 19], ["KeyE", 21], ["KeyR", 23],
  ["KeyT", 24], ["KeyY", 26], ["KeyU", 28], ["KeyI", 29],
  ["KeyO", 31], ["KeyP", 33], ["KeyA", 35],
  ["KeyS", 36], ["KeyD", 38], ["KeyF", 40], ["KeyG", 41],
  ["KeyH", 43], ["KeyJ", 45], ["KeyK", 47],
  ["KeyL", 48], ["KeyZ", 50], ["KeyX", 52], ["KeyC", 53],
  ["KeyV", 55], ["KeyB", 57], ["KeyN", 59],
  ["KeyM", 60]
];
export const TYPED_WHITE_SEMITONE = new Map(TYPED_WHITE);
export const TYPED_SHARP = new Set([0, 2, 5, 7, 9]);

// C2, la blanca a la que apunta el primer semitono de TYPED_WHITE.
export const TYPED_BASE = 36;

// Everything is measured in white-key widths, so the keybed is `keys` units
// wide and the camera can frame it without knowing the pixel size.
export const DEFAULT_P = {
  elevation: 58, // degrees above the keybed
  fov: 28, // horizontal field of view: wider fans the keys out (fisheye)
  bleed: 0, // keys cut at each side of the frame
  depth: 4.4, // white key length
  thickness: 0.96, // white key body: the canto
  blackHeight: 0.58,
  blackDepth: 0.62, // fraction of the white key length
  blackWidth: 0.58,
  ink: 0.045, // black line between keys
  bevel: 0.05,
  radius: 0.085, // front rounding of the white key
  pressAngle: 3, // degrees the key dips when played
  letterWidth: 0.44 // label width in white-key units
};

export const DEFAULT_COLOR = {
  whiteTop: 0xf7ead3,
  whiteSide: 0xdcc49c,
  blackTop: 0x352b26,
  blackSide: 0x16100f,
  ink: 0x120d0c,
  shadow: 0xd2bd9b
};

export const DEFAULT_HOVER = {
  whiteTop: 0xfff7e8,
  whiteSide: 0xeed9b6,
  blackTop: 0x584840,
  blackSide: 0x2e241f
};

// --- velocity --------------------------------------------------------------
// A pointer strike is louder at the front of the key; the computer keyboard
// always plays at a fixed level.

export const MIN_VELOCITY = 0.07;
export const MAX_VELOCITY = 0.26;
export const TYPED_VELOCITY = MAX_VELOCITY * 0.8;
export const HOVER_LEVEL = 0.06;

// A tap (touch without drag) has no release gesture: the sample rings this long.
export const TAP_MS = 700;

export function createConfig(overrides = {}) {
  return {
    P: { ...DEFAULT_P, ...overrides.P },
    COLOR: { ...DEFAULT_COLOR, ...overrides.COLOR },
    HOVER: { ...DEFAULT_HOVER, ...overrides.HOVER }
  };
}
