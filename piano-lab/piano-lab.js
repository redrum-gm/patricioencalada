// Laboratorio del teclado del hero: la misma escena que el sitio (`piano/`) con
// todos sus parámetros en sliders, presets y mediciones.
//
// Deployed as /piano-lab/ (noindex); see specs/piano-3d.md. Este archivo es solo
// la UI: la escena, el audio y la música vienen del core compartido, y lo único
// propio del lab son las voces de Rhodes y Hammond (`lab-voices.js`).

import * as THREE from "../vendor/three/three.module.min.js";
import { TRACKS } from "../vendor/tracks.js";
import { MAX_VELOCITY, MAX_WHITES, WHITE_KEYS, createConfig } from "../piano/config.js";
import { audioContext, createAudio, createPianoVoice, voiceOutput } from "../piano/audio.js";
import { createMusic } from "../piano/music.js";
import { createScene } from "../piano/scene.js";
import { createLabVoices } from "./lab-voices.js";

const config = createConfig();
const P = config.P;
const COLOR = config.COLOR;

// El lab tocaba siempre a velocity 100; el motor trabaja en la escala del sitio.
const LAB_VELOCITY = (MAX_VELOCITY * 100) / 127;

const container = document.getElementById("keys");
const sound = document.getElementById("sound");

const keys = { byMidi: new Map(), target: () => {}, held: new Set() };
const audio = createAudio({
  base: "../",
  enabled: () => sound.checked,
  voices: {
    piano: createPianoVoice(),
    ...createLabVoices({ context: audioContext, destination: voiceOutput })
  }
});
const music = createMusic({ audio, keys, tracks: TRACKS, enabled: () => sound.checked });

let scene = null;
let builtStart = -1;

// --- rango ----------------------------------------------------------------

// The keybed has to end on a whole octave above its first white key, so the
// window can only start on a C and cannot run past B5.
function maxStart(count) {
  return Math.max(0, Math.floor((MAX_WHITES - count) / 7) * 7);
}

function rangeText() {
  const count = scene ? scene.count : 0;
  const first = WHITE_KEYS[P.start] || WHITE_KEYS[0];
  const last = WHITE_KEYS[Math.min(P.start + count - 1, MAX_WHITES - 1)] || first;
  return `${first} – ${last} · ${count} teclas`;
}

function updateRange() {
  const out = document.getElementById("range-value");
  if (out) out.textContent = rangeText();

  const count = scene ? scene.count : P.keys;
  const limit = maxStart(count || P.keys);
  const down = document.getElementById("oct-down");
  const up = document.getElementById("oct-up");
  if (down) down.disabled = P.start <= 0;
  if (up) up.disabled = P.start >= limit;

  for (const chip of document.querySelectorAll("[data-octaves]")) {
    const whites = Number(chip.dataset.octaves) * 7;
    chip.classList.toggle("is-active", whites === count);
    chip.disabled = whites > MAX_WHITES;
  }
}

function shiftRange(octaves) {
  const next = Math.min(maxStart(P.keys), Math.max(0, P.start + octaves * 7));
  if (next === P.start) return;
  P.start = next;
  markPreset(null);
  layout(true);
  refreshOutput();
}

// With a crop the frame sits inside the first and last key, so the caps are out
// of view: the toggle has nothing to do until the crop goes back to zero.
function updateCaps() {
  const toggle = document.getElementById("caps");
  if (!toggle) return;
  toggle.disabled = P.bleed > 0;
  toggle.title = P.bleed > 0 ? "Con recorte, las tapas quedan fuera de cuadro" : "";
}

function setOctaves(count) {
  const input = document.getElementById("count");
  if (!input) return;
  input.value = String(count);
  input.dispatchEvent(new Event("input"));
}

// --- cámara ---------------------------------------------------------------

function viewDepthOf() {
  const elevation = (P.elevation * Math.PI) / 180;
  return (P.thickness + 0.2) * Math.sin(elevation) + P.depth * Math.cos(elevation);
}

function keystoneOf(fov) {
  const distance = scene.distanceFor(fov);
  const viewDepth = viewDepthOf();
  return viewDepth / (distance + viewDepth / 2);
}

// --- layout ---------------------------------------------------------------

function layout(force) {
  const width = container.clientWidth;
  if (!width) return;
  P.start = Math.min(P.start, maxStart(P.keys));
  const count = Math.min(P.keys, MAX_WHITES - P.start);
  if (force || count !== scene.count || builtStart !== P.start) {
    builtStart = P.start;
    scene.build(count, P.start);
  } else {
    scene.sizeScene();
  }
  updateRange();
}

// --- controles ------------------------------------------------------------

function bindSlider(id, apply, format) {
  const input = document.getElementById(id);
  const output = document.getElementById(id + "-value");
  const update = () => {
    const value = Number(input.value);
    apply(value);
    if (output) output.textContent = format(value);
    refreshOutput();
  };
  input.addEventListener("input", update);
  update();
}

// Estado del sitio, tal cual sale de los inputs del panel.
const DEFAULTS = {
  elevation: 58, fov: 28, bleed: 0, count: 28,
  depth: 4.4, thickness: 0.96,
  "black-height": 0.58, "black-width": 0.58, "black-depth": 0.62,
  ink: 0.045, bevel: 0.05, radius: 0.085,
  press: 3, letter: 0.44,
  "spill-x": 84, "spill-y": 40,
  "color-white-top": "#f7ead3", "color-white-side": "#dcc49c",
  "color-black-top": "#352b26", "color-black-side": "#16100f",
  "color-ink": "#120d0c", "color-shadow": "#d2bd9b",
  shadow: true, caps: false, letters: false, sound: true
};

const COLOR_FIELDS = {
  "color-white-top": "whiteTop",
  "color-white-side": "whiteSide",
  "color-black-top": "blackTop",
  "color-black-side": "blackSide",
  "color-ink": "ink",
  "color-shadow": "shadow"
};

// Partial overrides on top of the site values. They only touch the keys and the
// camera, so two presets can be compared without the palette changing under
// them; "Sitio" is the reset, not an entry here.
const PRESETS = {
  comic: { bevel: 0.05, radius: 0.09, ink: 0.08, thickness: 0.8, "black-width": 0.58, press: 1.6 },
  poster: {
    elevation: 30, bleed: 0.35, caps: false,
    depth: 6.5, thickness: 0.85, bevel: 0.03, radius: 0.07
  },
  bloque: { bevel: 0.008, radius: 0.02, ink: 0.05, thickness: 0.9 },
  finas: { depth: 4.5, thickness: 0.6, "black-depth": 0.62, "black-width": 0.54 }
};

const SAVED_KEY = "piano-lab:presets";

// Full input states that live in the lab, not in localStorage: they show up
// first among the saved presets and cannot be deleted. "Comic Piano" is Pato's
// config (the one the site now uses), so a local preset with the same name is
// renamed to "-1", "-2"… by normalizeSaved().
const PINNED_PRESETS = { "Comic Piano": { start: 0, ...DEFAULTS } };

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch (error) {
    return {};
  }
}

function storeSaved(saved) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  } catch (error) {
    // Private mode: the preset lives for this session only.
  }
}

// The pinned names are canonical, so a local preset that already uses one is
// moved to the next free "-N" and the rename is persisted once.
function normalizeSaved() {
  const saved = loadSaved();
  const taken = new Set([...Object.keys(PINNED_PRESETS), ...Object.keys(saved)]);
  let changed = false;
  const next = {};

  for (const [name, values] of Object.entries(saved)) {
    if (!PINNED_PRESETS[name]) {
      next[name] = values;
      continue;
    }

    let i = 1;
    while (taken.has(`${name}-${i}`)) i++;
    const renamed = `${name}-${i}`;
    taken.add(renamed);
    next[renamed] = values;
    changed = true;
  }

  if (changed) storeSaved(next);
}

function inputValues() {
  const values = { start: P.start };
  for (const id of Object.keys(DEFAULTS)) {
    const input = document.getElementById(id);
    if (!input) continue;
    values[id] = input.type === "checkbox" ? input.checked : Number(input.value);
  }
  for (const id of Object.keys(COLOR_FIELDS)) {
    const input = document.getElementById(id);
    if (input) values[id] = input.value;
  }
  return values;
}

function applyInputs(values) {
  for (const [id, value] of Object.entries(values)) {
    if (id === "start") continue;
    const input = document.getElementById(id);
    if (!input) continue;
    if (input.type === "checkbox") {
      input.checked = Boolean(value);
      input.dispatchEvent(new Event("change"));
    } else {
      input.value = String(value);
      input.dispatchEvent(new Event("input"));
    }
  }
  if (Number.isInteger(values.start)) P.start = values.start;
  layout(true);
  refreshOutput();
}

function markPreset(name) {
  for (const chip of document.querySelectorAll("[data-preset]")) {
    chip.classList.toggle("is-active", chip.dataset.preset === name);
  }
}

function applyPreset(name) {
  if (name === "sitio") {
    resetSettings();
    return;
  }
  const values = PRESETS[name] || PINNED_PRESETS[name] || loadSaved()[name];
  if (!values) return;
  applyInputs(values);
  markPreset(name);
  setCopyStatus(`Preset “${name}” aplicado.`);
}

function chipLabel(name) {
  const label = document.createElement("button");
  label.type = "button";
  label.className = "chip-label";
  label.dataset.preset = name;
  label.textContent = name;
  label.addEventListener("click", () => applyPreset(name));
  return label;
}

function renderSaved() {
  const host = document.getElementById("saved-presets");
  if (!host) return;
  host.textContent = "";

  for (const name of Object.keys(PINNED_PRESETS)) {
    const wrap = document.createElement("span");
    wrap.className = "chip chip--saved chip--pinned";
    wrap.title = "Preset fijo del laboratorio";
    wrap.append(chipLabel(name));
    host.append(wrap);
  }

  for (const name of Object.keys(loadSaved())) {
    const wrap = document.createElement("span");
    wrap.className = "chip chip--saved";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "chip-x";
    remove.setAttribute("aria-label", `Borrar ${name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      const saved = loadSaved();
      delete saved[name];
      storeSaved(saved);
      renderSaved();
      markPreset(null);
    });

    wrap.append(chipLabel(name), remove);
    host.append(wrap);
  }

  host.hidden = host.children.length === 0;
}

function savePreset() {
  const input = document.getElementById("preset-name");
  let name = (input ? input.value : "").trim();
  if (!name) {
    setCopyStatus("Pon un nombre al preset antes de guardar.");
    return;
  }
  if (name === "sitio" || PRESETS[name]) {
    setCopyStatus("Ese nombre ya lo usa un preset fijo.");
    return;
  }

  const saved = loadSaved();
  if (PINNED_PRESETS[name]) {
    let i = 1;
    while (PINNED_PRESETS[`${name}-${i}`] || saved[`${name}-${i}`]) i++;
    name = `${name}-${i}`;
  }

  saved[name] = inputValues();
  storeSaved(saved);
  if (input) input.value = "";
  renderSaved();
  markPreset(name);
  setCopyStatus(`Preset “${name}” guardado.`);
}

// --- ajustes --------------------------------------------------------------

function hexColor(value) {
  return "#" + value.toString(16).padStart(6, "0");
}

// El objeto que se copia al chat: mismos nombres y orden que antes del split.
function settingsObject() {
  return {
    elevation: P.elevation, fov: P.fov, bleed: P.bleed, keys: P.keys,
    start: WHITE_KEYS[P.start] || "C2", caps: P.caps,
    depth: P.depth, thickness: P.thickness,
    blackHeight: P.blackHeight, blackWidth: P.blackWidth, blackDepth: P.blackDepth,
    ink: P.ink, bevel: P.bevel, radius: P.radius,
    pressAngle: P.pressAngle, letterWidth: P.letterWidth,
    spillX: P.spillX, spillY: P.spillY, shadow: P.shadow,
    letters: lettersAlways, sound: sound.checked,
    instrument: audio.current(), music: music.state.track || "none",
    colors: {
      whiteTop: hexColor(COLOR.whiteTop), whiteSide: hexColor(COLOR.whiteSide),
      blackTop: hexColor(COLOR.blackTop), blackSide: hexColor(COLOR.blackSide),
      ink: hexColor(COLOR.ink), shadow: hexColor(COLOR.shadow)
    }
  };
}

function settingsSource() {
  return "const PIANO_LAB = " + JSON.stringify(settingsObject(), null, 2) + ";\n";
}

function refreshOutput() {
  const pre = document.getElementById("settings-output");
  if (!pre || pre.hidden) return;
  pre.textContent = settingsSource();
}

let copyStatusTimer = 0;

function setCopyStatus(text) {
  const el = document.getElementById("copy-status");
  if (!el) return;
  el.textContent = text;
  clearTimeout(copyStatusTimer);
  if (text) {
    copyStatusTimer = setTimeout(() => {
      el.textContent = "";
    }, 4000);
  }
}

async function copySettings() {
  const pre = document.getElementById("settings-output");
  const text = settingsSource();
  if (pre) Object.assign(pre, { hidden: false, textContent: text });

  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("clipboard");
    await navigator.clipboard.writeText(text);
    setCopyStatus("Copiado. Pegalo en el chat.");
    return;
  } catch (error) {
    // Fall through to the selection fallback.
  }

  if (pre) {
    const range = document.createRange();
    range.selectNodeContents(pre);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch (error) {
    copied = false;
  }
  setCopyStatus(copied ? "Copiado. Pegalo en el chat." : "No se pudo copiar: copiá el objeto de abajo.");
}

function resetSettings() {
  P.start = 0;
  for (const [id, value] of Object.entries(DEFAULTS)) {
    const input = document.getElementById(id);
    if (!input) continue;
    if (input.type === "checkbox") {
      input.checked = value;
      input.dispatchEvent(new Event("change"));
    } else {
      input.value = String(value);
      input.dispatchEvent(new Event("input"));
    }
  }
  layout(true);
  setSoundPreset("piano");
  music.stop();
  const trackSelect = document.getElementById("music-track");
  if (trackSelect) trackSelect.value = "";
  music.setTrack("");
  music.updateUI();
  refreshOutput();
  markPreset("sitio");
  setCopyStatus("Valores del sitio restablecidos.");
}

// --- letras ---------------------------------------------------------------

let lettersAlways = false, lettersOn = false;

function syncLetters() {
  scene.setLetters(lettersOn || lettersAlways);
}

// --- audio / música -------------------------------------------------------

function setSoundPreset(name) {
  music.setInstrument(name);
  const soundSelect = document.getElementById("sound-select");
  if (soundSelect) soundSelect.value = name;
  refreshOutput();
}

// --- arranque -------------------------------------------------------------

function boot() {
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    return;
  }

  let frameAvg = 0, lastMove = 0, fpsSince = performance.now();

  scene = createScene({
    container,
    renderer,
    config,
    audio,
    music,
    keys,
    motion: { hover: 0.12, spring: 260, damping: 26, min: -0.06, max: 1.1 },
    pointer: {
      glide: false,
      capture: true,
      releaseAll: true,
      preventDefault: true,
      hoverPluck: false,
      velocity: LAB_VELOCITY,
      onEnter: () => {
        lettersOn = true;
        syncLetters();
      },
      onLeave: () => {
        lettersOn = false;
        syncLetters();
      }
    },
    keyboard: { velocity: LAB_VELOCITY, unlock: () => audio.unlock() },
    hooks: {
      onResize: () => layout(false),
      onMetrics: ({ camera, extents, aspect, whitePx, count }) => {
        const metrics = document.getElementById("metrics");
        if (metrics) {
          metrics.textContent =
            `${whitePx.toFixed(1)} px/blanca · ${Math.round(whitePx * count)} px keybed · ` +
            `aspecto ${aspect.toFixed(2)} · ${count} blancas`;
        }
        // Gancho de depuración (y del arnés de paridad): la escena viva.
        window.__toon = { camera, P, keys: count, extents, root: scene.root };
      },
      onFrame: ({ dt, now, moving }) => {
        // The lab only renders when something moves, so the useful number is the
        // frame rate of an animation, not how many frames the last second had.
        if (moving) {
          frameAvg = frameAvg ? frameAvg * 0.85 + dt * 0.15 : dt;
          lastMove = now;
        }
        if (now - fpsSince > 600) {
          const out = document.getElementById("fps");
          if (out) {
            out.textContent =
              frameAvg && now - lastMove < 700 ? `${Math.round(1 / frameAvg)} fps` : "—";
          }
          fpsSince = now;
        }
      }
    }
  });
  if (!scene) return;
  keys.target = scene.setTarget;

  // Slider id → propiedad de P, qué recalcular, formato del <output> y extra.
  const clampStart = (v) => {
    P.start = Math.min(P.start, maxStart(v));
  };
  const spill = (property) => (v) => document.documentElement.style.setProperty(property, v + "px");

  const SLIDERS = [
    ["elevation", "elevation", "camera", (v) => v + "°"],
    ["fov", "fov", "camera", (v) => `${v}° · ${Math.round(keystoneOf(v) * 100)}%`],
    ["bleed", "bleed", "camera", (v) => v.toFixed(2), updateCaps],
    ["count", "keys", "layout", (v) => v + " teclas", clampStart],
    ["depth", "depth", "layout", (v) => v.toFixed(1)],
    ["thickness", "thickness", "layout", (v) => v.toFixed(2)],
    ["black-height", "blackHeight", "layout", (v) => v.toFixed(2)],
    ["black-width", "blackWidth", "layout", (v) => v.toFixed(2)],
    ["black-depth", "blackDepth", "layout", (v) => v.toFixed(2)],
    ["ink", "ink", "layout", (v) => v.toFixed(3)],
    ["bevel", "bevel", "layout", (v) => v.toFixed(3)],
    ["radius", "radius", "layout", (v) => v.toFixed(3)],
    ["press", "pressAngle", "layout", (v) => v.toFixed(2) + "°"],
    ["letter", "letterWidth", "camera", (v) => v.toFixed(2)],
    ["spill-x", "spillX", "camera", (v) => v + " px", spill("--spill-x")],
    ["spill-y", "spillY", "none", (v) => v + " px", spill("--spill-y")]
  ];

  for (const [id, key, refresh, format, extra] of SLIDERS) {
    bindSlider(id, (value) => {
      P[key] = value;
      if (extra) extra(value);
      if (refresh === "layout") layout(true);
      else if (refresh === "camera") scene.sizeScene();
    }, format);
  }

  for (const [id, key] of Object.entries(COLOR_FIELDS)) {
    const input = document.getElementById(id);
    const update = () => {
      COLOR[key] = parseInt(input.value.slice(1), 16);
      layout(true);
      refreshOutput();
    };
    input.addEventListener("input", update);
    update();
  }

  const lettersToggle = document.getElementById("letters");
  lettersAlways = lettersToggle.checked;

  const lettersButton = document.getElementById("letters-toggle");

  function updateToolButtons() {
    if (lettersButton) lettersButton.setAttribute("aria-pressed", String(lettersToggle.checked));
  }

  lettersButton?.addEventListener("click", () => {
    lettersToggle.checked = !lettersToggle.checked;
    lettersToggle.dispatchEvent(new Event("change", { bubbles: true }));
  });
  updateToolButtons();

  lettersToggle.addEventListener("change", () => {
    lettersAlways = lettersToggle.checked;
    syncLetters();
    updateToolButtons();
    refreshOutput();
  });

  const shadowToggle = document.getElementById("shadow");
  P.shadow = shadowToggle.checked;
  shadowToggle.addEventListener("change", () => {
    P.shadow = shadowToggle.checked;
    layout(true);
    refreshOutput();
  });

  sound.addEventListener("change", () => {
    if (!sound.checked) {
      audio.silence();
      music.stop();
    }
    updateToolButtons();
    music.updateUI();
    refreshOutput();
  });

  const soundSelect = document.getElementById("sound-select");
  if (soundSelect) {
    soundSelect.addEventListener("change", () => setSoundPreset(soundSelect.value));
  }
  setSoundPreset(audio.current());

  const musicTrack = document.getElementById("music-track");
  if (musicTrack) {
    music.setTrack(musicTrack.value);
    musicTrack.addEventListener("change", () => {
      music.selectTrack(musicTrack.value);
      refreshOutput();
    });
  }
  document.getElementById("music-toggle")?.addEventListener("click", () => music.toggle());
  music.updateUI();

  const capsToggle = document.getElementById("caps");
  if (capsToggle) {
    P.caps = capsToggle.checked;
    capsToggle.addEventListener("change", () => {
      P.caps = capsToggle.checked;
      layout(true);
      refreshOutput();
    });
  }

  document.getElementById("oct-down")?.addEventListener("click", () => shiftRange(-1));
  document.getElementById("oct-up")?.addEventListener("click", () => shiftRange(1));

  for (const chip of document.querySelectorAll("[data-octaves]")) {
    chip.addEventListener("click", () => setOctaves(Number(chip.dataset.octaves) * 7));
  }

  for (const chip of document.querySelectorAll("[data-preset]")) {
    chip.addEventListener("click", () => applyPreset(chip.dataset.preset));
  }

  const saveButton = document.getElementById("preset-save");
  if (saveButton) saveButton.addEventListener("click", savePreset);

  const nameInput = document.getElementById("preset-name");
  if (nameInput) {
    nameInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") savePreset();
    });
  }

  // Any hand-made tweak leaves the preset: the chips only stay lit while the
  // values are still the ones the preset set.
  const panel = document.getElementById("panel");
  if (panel) {
    panel.addEventListener("input", () => markPreset(null));
    panel.addEventListener("change", () => markPreset(null));
  }

  normalizeSaved();
  renderSaved();
  markPreset("sitio");

  document.getElementById("reset").addEventListener("click", resetSettings);
  document.getElementById("copy").addEventListener("click", copySettings);

  document.addEventListener("pointerdown", () => audio.unlock(), { once: true, capture: true });
  window.addEventListener("keydown", () => audio.unlock(), { once: true, capture: true });

  layout(true);
  scene.start();
  audio.ensureSound();
}

boot();
