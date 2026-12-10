// Constantes del teclado y configuración mutable.
//
// El sitio usa los valores por defecto; el laboratorio los muta desde los
// sliders. `createConfig()` devuelve objetos planos y mutables, y cada módulo
// lee `config.P` / `config.COLOR` / `config.HOVER` / `config.PRESS` en el momento
// de usarlos, así que reconstruir después de cambiar un valor es suficiente.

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

// Computer keyboard: the three-row piano layout of the 3D Piano Player
// (borjamorales.com/3d-piano-player), the musical-typing standard: the black
// key sits on the row above its white, so no Shift is needed. Codes map to
// semitones from C2; the layout reaches G4, and the rest of the keybed is
// played with the pointer. Physical `code`s keep the letters in place on a
// Latin American keyboard (the punctuation legends follow the US layout).
export const TYPED_SEMITONE = [
  ["KeyZ", 0], ["KeyS", 1], ["KeyX", 2], ["KeyD", 3], ["KeyC", 4],
  ["KeyV", 5], ["KeyG", 6], ["KeyB", 7], ["KeyH", 8], ["KeyN", 9],
  ["KeyJ", 10], ["KeyM", 11], ["Comma", 12],
  ["KeyQ", 12], ["Digit2", 13], ["KeyW", 14], ["Digit3", 15], ["KeyE", 16],
  ["KeyR", 17], ["Digit5", 18], ["KeyT", 19], ["Digit6", 20], ["KeyY", 21],
  ["Digit7", 22], ["KeyU", 23],
  ["KeyI", 24], ["Digit9", 25], ["KeyO", 26], ["Digit0", 27], ["KeyP", 28],
  ["BracketLeft", 29], ["Equal", 30], ["BracketRight", 31]
];
export const TYPED_SEMITONE_MAP = new Map(TYPED_SEMITONE);

// C2, the semitone the table is relative to.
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

// Tecla pisada: el tono que la separa de sus vecinas mientras suena (click,
// teclado de la computadora o música de fondo). Va al revés que el hover —la
// blanca se sombrea y la negra se aclara—, así una nota sostenida no se confunde
// con el puntero encima. Medido contra la tapa en reposo: -13 de L* en la blanca
// y +24 en la negra.
export const DEFAULT_PRESS = {
  whiteTop: 0xdcc396,
  whiteSide: 0xbfa06e,
  blackTop: 0x74604f,
  blackSide: 0x3a2e27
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
    HOVER: { ...DEFAULT_HOVER, ...overrides.HOVER },
    PRESS: { ...DEFAULT_PRESS, ...overrides.PRESS }
  };
}
