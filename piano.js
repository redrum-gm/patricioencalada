// Interactive piano layer over the hero keyboard drawing.
// The raster (img/piano-keys.jpg) stays the visible keyboard; PianoKeys draws a
// transparent SVG with matching key geometry on top, and pointer events on that
// SVG play synthesised notes through Web Audio. Narrow screens show only the
// first N keys so a white key never drops below ~48px.
// See specs/piano-hero-interactive.md.

import PianoKeys from "./vendor/pianokeys/index.js";

// --- constants -------------------------------------------------------------

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const WHITE_PITCHES = [0, 2, 4, 5, 7, 9, 11];
const HOVER = "rgba(220, 38, 38, 0.32)";
const PRESS = "rgba(185, 28, 28, 0.5)";
const HOVER_LEVEL = 0.08; // softer than a press
const HOVER_THROTTLE = 60; // ms between hover notes while sweeping
const TOUCH_SLOP = 10; // px a touch may drift before the tap counts as a scroll
const MIN_KEYS = 7;
const MAX_KEYS = 15;
const TARGET_KEY_WIDTH = 48; // px per white key before showing fewer keys

// Geometry copied from the drawing: 15 white keys of ~69.33px at 1040px wide,
// black keys 40px wide and 59% as tall, no strokes and no gaps. The layer shows
// the first N keys; keyWidth/keyHeight/blackKeyWidth scale with 15/N so the
// visible keys keep the drawing's proportions.
const KEY_OPTIONS = {
  lowest: "C3",
  keyStroke: "transparent",
  whiteKeyFill: "transparent",
  blackKeyFill: "transparent",
  whiteKeyHighlightFill: HOVER,
  blackKeyHighlightFill: HOVER,
  keysAreRounded: true,
  blackKeyHeightRatio: 0.59,
  spacing: 0,
  keyStrokeWidth: 0
};

// --- sound -----------------------------------------------------------------

let audio = null;

function audioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) audio = new Ctor();
  if (audio.state !== "running") audio.resume().catch(() => {});
  return audio;
}

// PianoKeys numbers notes an octave below standard MIDI (its C4 is 48), so
// callers pass rect.id + 12.
function play(midi, level = 0.15) {
  try {
    const ctx = audioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    // Master envelope. Exponential ramps never reach 0, so they cannot throw.
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(level, now + 0.01);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    master.connect(ctx.destination);

    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(freq, now);
    body.connect(master);
    body.start(now);
    body.stop(now + 1);

    // A sine an octave up adds brightness; it tracks a third of the master
    // level and runs through the master envelope so the attack fades its onset.
    const overtone = ctx.createOscillator();
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(level / 3, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    overtone.connect(overtoneGain);
    overtoneGain.connect(master);
    overtone.start(now);
    overtone.stop(now + 0.7);
  } catch (e) {
    // Audio is an enhancement; a blocked or unsupported context is not fatal.
  }
}

// --- keyboard layer --------------------------------------------------------

// "48" -> "C4": a rect id is a note number and PianoKeys spells sharps as flats.
function nameFor(id) {
  const note = Number(id);
  return NAMES[note % 12] + Math.floor(note / 12);
}

// The N-th white key starting at C3, e.g. 7 -> "B3", 8 -> "C4", 15 -> "C5".
function highestFor(keys) {
  const index = keys - 1;
  return NAMES[WHITE_PITCHES[index % 7]] + (3 + Math.floor(index / 7));
}

function start(container) {
  if (container.querySelector("svg")) return;

  let keyboard = null;
  let svg = null;
  let currentKeys = 0;

  const pressed = new Set();
  const hovered = new Set();
  let touchStart = null;
  let lastHover = -HOVER_THROTTLE;

  function paint(name) {
    if (pressed.has(name)) keyboard.fillKey(name, PRESS);
    else if (hovered.has(name)) keyboard.fillKey(name, HOVER);
    else keyboard.clearKey(name);
  }

  function release(name) {
    pressed.delete(name);
    paint(name);
  }

  function reset() {
    touchStart = null;
    pressed.clear();
    hovered.clear();
    if (keyboard) keyboard.clearAllKeys();
  }

  function keyOf(event) {
    const rect = event.target.closest?.("rect");
    if (!rect || !rect.id) return null;
    return { rect, id: Number(rect.id), name: nameFor(rect.id) };
  }

  function bind(svg) {
    svg.addEventListener("pointerover", (event) => {
      if (event.pointerType !== "mouse") return;
      const key = keyOf(event);
      if (!key) return;
      hovered.add(key.name);
      paint(key.name);

      const now = performance.now();
      if (now - lastHover < HOVER_THROTTLE) return;
      lastHover = now;
      play(key.id + 12, HOVER_LEVEL);
    });

    svg.addEventListener("pointerout", (event) => {
      if (event.pointerType !== "mouse") return;
      const key = keyOf(event);
      if (!key) return;
      hovered.delete(key.name);
      paint(key.name);
    });

    svg.addEventListener("pointerdown", (event) => {
      const key = keyOf(event);
      if (!key) return;

      pressed.add(key.name);
      paint(key.name);
      key.rect.setPointerCapture?.(event.pointerId);

      if (event.pointerType === "touch") {
        // Wait for the release: a scroll starting on a key must not sound.
        touchStart = { x: event.clientX, y: event.clientY, id: key.id, name: key.name };
      } else {
        play(key.id + 12);
      }
    });

    svg.addEventListener("pointermove", (event) => {
      if (!touchStart) return;
      const dx = event.clientX - touchStart.x;
      const dy = event.clientY - touchStart.y;
      if (Math.hypot(dx, dy) > TOUCH_SLOP) {
        release(touchStart.name);
        touchStart = null;
      }
    });

    // Shared release path: a tap sounds only if it ends on the key it started on,
    // and a mouse note already played on pointerdown.
    function finish(event, sound) {
      const key = keyOf(event);
      if (!key) {
        reset();
        return;
      }

      const pending = touchStart;
      touchStart = null;
      if (pending) {
        if (sound && pending.id === key.id) play(key.id + 12);
        release(pending.name);
      }
      release(key.name);
    }

    svg.addEventListener("pointerup", (event) => finish(event, true));
    svg.addEventListener("pointercancel", (event) => finish(event, false));
    svg.addEventListener("pointerleave", () => reset());
  }

  function build(keys) {
    if (svg) {
      svg.remove();
      svg = null;
    }
    pressed.clear();
    hovered.clear();
    touchStart = null;

    keyboard = new PianoKeys.Keyboard(container, {
      ...KEY_OPTIONS,
      highest: highestFor(keys),
      keyWidth: 1040 / keys,
      keyHeight: (255 * 15) / keys,
      blackKeyWidth: (40 * 15) / keys
    });

    svg = container.querySelector("svg");
    if (!svg) return;

    // Stretch the layer to the box the image occupies, drop the library's grey
    // C4 marker and soften the corners to match the drawing.
    svg.setAttribute("preserveAspectRatio", "none");
    svg.querySelector("circle")?.remove();
    for (const rect of svg.querySelectorAll("rect")) {
      rect.setAttribute("x", Number(rect.getAttribute("x")) - 1);
      rect.setAttribute("rx", "5");
      rect.setAttribute("ry", "5");
    }

    bind(svg);
  }

  function layout() {
    const width = container.clientWidth;
    const keys = Math.max(MIN_KEYS, Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH)));
    if (keys === currentKeys) return;
    currentKeys = keys;
    container.style.setProperty("--keys-aspect", String((5.2 * keys) / 15));
    container.style.setProperty("--keys-image-width", `${(15 / keys) * 100}%`);
    container.style.setProperty("--keys-fade", `${30 / keys}%`);
    build(keys);
  }

  layout();

  function unlockAudio() {
    const ctx = audioContext();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  if (document.addEventListener) {
    document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(layout);
    observer.observe(container);
  } else if (window.addEventListener) {
    window.addEventListener("resize", layout);
  }
}

// --- bootstrap -------------------------------------------------------------

const container = document.getElementById("cover-keys");
if (container) start(container);
