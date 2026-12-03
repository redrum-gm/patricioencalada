// Interactive piano layer over the hero keyboard drawing.
// The raster (img/piano-keys.jpg) stays the visible keyboard; PianoKeys draws a
// transparent SVG with matching key geometry on top (white keys as paths with a
// notch under every black key, black keys as rects), and pointer events on that
// SVG play synthesised notes through Web Audio. Narrow screens show only the
// first N keys so a white key never drops below ~48px.
// See specs/piano-hero-interactive.md.

import PianoKeys from "./vendor/pianokeys/index.js";

// --- constants -------------------------------------------------------------

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const WHITE_PITCHES = [0, 2, 4, 5, 7, 9, 11];
const HOVER_LEVEL = 0.08; // softer than a press
const HOVER_THROTTLE = 60; // ms between hover notes while sweeping
const TOUCH_SLOP = 10; // px a touch may drift before the tap counts as a scroll
const MIN_KEYS = 7;
const TOTAL_KEYS = 16;
const MAX_KEYS = TOTAL_KEYS;
const CLEAN_KEYS = [7, 10, 14, 16]; // ends on a white-key boundary with no black key
const TARGET_KEY_WIDTH = 48; // px per white key before showing fewer keys

// Geometry measured from img/piano-keys.jpg: 16 white keys (C3..D5) and 11
// black keys. DRAWN_KEYS holds the measured [x, width] for the full 16-key
// view; the layer shows the first N clean keys scaled by 1040 / boundary so the
// last visible white key ends at the container edge. Heights come from the same
// measurement. See specs/piano-tracing-eval.md.
const KEY_OPTIONS = {
  lowest: "C3",
  keyStroke: "transparent",
  whiteKeyFill: "transparent",
  blackKeyFill: "transparent",
  keysAreRounded: true,
  blackKeyHeightRatio: 0.59,
  spacing: 0,
  keyStrokeWidth: 0
};

const WHITE_KEYS = [
  "C3", "D3", "E3", "F3", "G3", "A3", "B3", "C4",
  "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5"
];

const DRAWN_KEYS = {
  C3: [3.25, 48.75], Db3: [26.0, 47.45], D3: [52.0, 62.73],
  Eb3: [97.5, 47.45], E3: [114.73, 64.35], F3: [179.08, 70.2],
  Gb3: [219.05, 42.9], G3: [249.28, 67.28], Ab3: [287.3, 49.4],
  A3: [316.55, 74.42], Bb3: [368.55, 55.25], B3: [390.98, 72.8],
  C4: [463.78, 68.25], Db4: [500.5, 49.4], D4: [532.02, 70.53],
  Eb4: [575.9, 50.05], E4: [602.55, 67.6], F4: [670.15, 72.15],
  Gb4: [716.3, 45.5], G4: [742.3, 67.28], Ab4: [787.8, 47.45],
  A4: [809.58, 66.95], Bb4: [859.3, 47.45], B4: [876.52, 62.4],
  C5: [938.93, 52.33], Db5: [965.9, 47.45], D5: [991.25, 44.2]
};

const KEY_BOTTOM = 253.5; // measured bottom of the white keys
const BLACK_KEY_BOTTOM = 152.3; // measured bottom of the black keys
const KEY_RADIUS = 5; // rx/ry of the black rects, in viewBox units

// Black keys sorted by x, used to cut notches out of the white key outlines.
const BLACK_KEYS = Object.entries(DRAWN_KEYS)
  .filter(([name]) => name.includes("b"))
  .map(([, [x, width]]) => ({ x, width }))
  .sort((a, b) => a.x - b.x);

// The white keys are drawn as full rectangles in the raster, but the visible
// shape stops at the bottom of every black key that overlaps it. This builds a
// path with those notches so the hover/press contour follows the real key
// instead of running under the black keys.
function whiteKeyPath(name, scale) {
  const [x, width] = DRAWN_KEYS[name];
  const x1 = x + width;
  const notchBottom = BLACK_KEY_BOTTOM * scale;
  const r = KEY_RADIUS;
  const px = (v) => (v * scale).toFixed(2);
  const notches = BLACK_KEYS
    .filter((b) => b.x < x1 && b.x + b.width > x)
    .map((b) => ({ left: Math.max(b.x, x), right: Math.min(b.x + b.width, x1) }))
    .filter((n) => n.right > n.left);

  let d = `M${px(x)} ${px(KEY_BOTTOM)}`;
  const leftCovered = notches.length > 0 && notches[0].left === x;
  d += ` L${px(x)} ${leftCovered ? notchBottom.toFixed(2) : "0"}`;

  for (const n of notches) {
    const leftEdge = n.left === x;
    const rightEdge = n.right === x1;
    if (!leftEdge) {
      d += ` L${px(n.left)} 0`;
      if (rightEdge) {
        d += ` L${px(n.left)} ${(notchBottom - r).toFixed(2)}`;
        d += ` Q${px(n.left)} ${notchBottom.toFixed(2)} ${(n.left * scale + r).toFixed(2)} ${notchBottom.toFixed(2)}`;
        d += ` L${px(x1)} ${notchBottom.toFixed(2)}`;
        d += ` L${px(x1)} ${px(KEY_BOTTOM)} Z`;
        return d;
      }
      d += ` L${px(n.left)} ${(notchBottom - r).toFixed(2)}`;
      d += ` Q${px(n.left)} ${notchBottom.toFixed(2)} ${(n.left * scale + r).toFixed(2)} ${notchBottom.toFixed(2)}`;
      d += ` L${(n.right * scale - r).toFixed(2)} ${notchBottom.toFixed(2)}`;
      d += ` Q${px(n.right)} ${notchBottom.toFixed(2)} ${px(n.right)} ${(notchBottom - r).toFixed(2)}`;
      d += ` L${px(n.right)} 0`;
    } else {
      if (rightEdge) {
        d += ` L${px(x1)} ${notchBottom.toFixed(2)}`;
        d += ` L${px(x1)} ${px(KEY_BOTTOM)} Z`;
        return d;
      }
      d += ` L${(n.right * scale - r).toFixed(2)} ${notchBottom.toFixed(2)}`;
      d += ` Q${px(n.right)} ${notchBottom.toFixed(2)} ${px(n.right)} ${(notchBottom - r).toFixed(2)}`;
      d += ` L${px(n.right)} 0`;
    }
  }

  d += ` L${px(x1)} 0`;
  d += ` L${px(x1)} ${px(KEY_BOTTOM)} Z`;
  return d;
}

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

// The N-th white key starting at C3, e.g. 7 -> "B3", 8 -> "C4", 16 -> "D5".
function highestFor(keys) {
  const index = keys - 1;
  return NAMES[WHITE_PITCHES[index % 7]] + (3 + Math.floor(index / 7));
}

// Right edge of the N-th white key in the full 16-key view.
function keyBoundary(keys) {
  const [x, width] = DRAWN_KEYS[WHITE_KEYS[keys - 1]];
  return x + width;
}

function start(container) {
  if (container.querySelector("svg")) return;

  let svg = null;
  let currentKeys = 0;
  let keysByName = new Map();

  const pressed = new Set();
  const hovered = new Set();
  let touchStart = null;
  let lastHover = -HOVER_THROTTLE;

  function paint(name) {
    const key = keysByName.get(name);
    if (!key) return;
    key.classList.toggle("is-hover", hovered.has(name) && !pressed.has(name));
    key.classList.toggle("is-pressed", pressed.has(name));
  }

  function release(name) {
    pressed.delete(name);
    paint(name);
  }

  function reset() {
    touchStart = null;
    pressed.clear();
    hovered.clear();
    for (const key of keysByName.values()) {
      key.classList.remove("is-hover", "is-pressed");
    }
  }

  function keyOf(event) {
    const el = event.target.closest?.("rect, path");
    if (!el || !el.id) return null;
    return { el, id: Number(el.id), name: nameFor(el.id) };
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
      key.el.setPointerCapture?.(event.pointerId);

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

  function build(keys, scale) {
    if (svg) {
      svg.remove();
      svg = null;
    }
    pressed.clear();
    hovered.clear();
    touchStart = null;

    new PianoKeys.Keyboard(container, {
      ...KEY_OPTIONS,
      highest: highestFor(keys),
      keyWidth: 1040 / keys,
      keyHeight: 255 * scale,
      blackKeyWidth: 40 * scale
    });

    svg = container.querySelector("svg");
    if (!svg) return;

    // Stretch the layer to the box the image occupies, drop the library's grey
    // C4 marker, apply the measured key geometry and soften the corners. Black
    // keys stay rects; white keys become paths with a notch under every black
    // key, so their contour never runs beneath a black key.
    svg.setAttribute("preserveAspectRatio", "none");
    svg.querySelector("circle")?.remove();
    keysByName = new Map();
    for (const rect of svg.querySelectorAll("rect")) {
      const name = nameFor(rect.id);
      const [x, width] = DRAWN_KEYS[name];
      const black = name.includes("b");

      if (black) {
        rect.setAttribute("x", (x * scale).toFixed(2));
        rect.setAttribute("width", (width * scale).toFixed(2));
        rect.setAttribute("height", (BLACK_KEY_BOTTOM * scale).toFixed(2));
        rect.setAttribute("rx", String(KEY_RADIUS));
        rect.setAttribute("ry", String(KEY_RADIUS));
        rect.classList.add("key", "is-black");
        keysByName.set(name, rect);
        continue;
      }

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("id", rect.id);
      path.setAttribute("d", whiteKeyPath(name, scale));
      path.setAttribute("fill", "transparent");
      path.setAttribute("stroke", "transparent");
      path.setAttribute("stroke-width", "0");
      path.classList.add("key", "is-white");
      rect.replaceWith(path);
      keysByName.set(name, path);
    }

    bind(svg);
  }

  function layout() {
    const width = container.clientWidth;
    const target = Math.max(MIN_KEYS, Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH)));
    const keys = CLEAN_KEYS.filter((k) => k <= target).pop() || CLEAN_KEYS[0];
    if (keys === currentKeys) return;
    currentKeys = keys;

    const boundary = keyBoundary(keys);
    const scale = 1040 / boundary;
    container.style.setProperty("--keys-aspect", String((5.2 * boundary) / 1040));
    container.style.setProperty("--keys-image-width", `${scale * 100}%`);
    build(keys, scale);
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
