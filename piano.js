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
const HOVER_LEVEL = 0.06; // softer than a press
const HOVER_LENGTH = 0.55; // seconds a hover note rings
const HOVER_GAP = 40; // ms between hover notes while sweeping
const TOUCH_SLOP = 10; // px a touch may drift before the tap counts as a scroll
const MIN_VELOCITY = 0.07; // struck near the top of a key
const MAX_VELOCITY = 0.26; // struck near the bottom, where a finger has leverage
const ATTACK = 0.006; // seconds
const DECAY_TAU = 1.1; // seconds; a held string keeps fading
const RELEASE = 0.35; // seconds to fade a released key
const MAX_VOICES = 12; // a held key plus its release tail counts as one voice
const REVERB_SECONDS = 1.2;
const REVERB_DECAY = 2.6;
const REVERB_MIX = 0.22;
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

// A white key is a full rectangle in the raster, but its visible shape stops at
// the bottom of every black key that overlaps it. Building the outline as a
// path with those notches keeps the hover/press contour on the real key instead
// of running underneath the black keys.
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
let bus = null;

function audioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) {
    try {
      audio = new Ctor();
    } catch (e) {
      // Audio is an enhancement; a blocked or unsupported context is not fatal.
      return null;
    }
  }
  if (audio.state !== "running") audio.resume?.().catch?.(() => {});
  return audio;
}

// A decaying noise burst stands in for a small room. Generating it costs a few
// milliseconds once; shipping an impulse response would cost more bytes than
// the whole rest of this file.
function impulse(ctx) {
  const rate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(rate * REVERB_SECONDS));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, REVERB_DECAY);
    }
  }
  return buffer;
}

// A struck string is a fundamental with a fast-falling harmonic series. One
// PeriodicWave gets there in a single oscillator, where the old triangle plus
// an octave overtone only approximated it.
const HARMONICS = [0, 1, 0.45, 0.24, 0.14, 0.09, 0.055, 0.035, 0.02];

function mixer(ctx) {
  if (bus) return bus;

  const wave = ctx.createPeriodicWave(
    new Float32Array(HARMONICS.length),
    new Float32Array(HARMONICS)
  );

  const dry = ctx.createGain();
  dry.gain.value = 0.9;
  dry.connect(ctx.destination);

  const send = ctx.createConvolver();
  send.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = REVERB_MIX;
  send.connect(wet);
  wet.connect(ctx.destination);

  bus = { wave, dry, send };
  return bus;
}

function frequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Oscillator plus envelope wired into the dry and reverb buses.
function voice(ctx, midi, now) {
  const mix = mixer(ctx);
  const gain = ctx.createGain();
  const osc = ctx.createOscillator();

  osc.setPeriodicWave(mix.wave);
  osc.frequency.setValueAtTime(frequency(midi), now);
  osc.connect(gain);
  gain.connect(mix.dry);
  gain.connect(mix.send);
  osc.start(now);

  return { osc, gain };
}

// Held notes, keyed by MIDI number, so a release can fade what still sounds.
const voices = new Map();

function noteOn(midi, velocity) {
  const ctx = audioContext();
  if (!ctx) return;

  try {
    noteOff(midi); // a repeat press retriggers instead of stacking
    while (voices.size >= MAX_VOICES) noteOff(voices.keys().next().value);

    const now = ctx.currentTime;
    const held = voice(ctx, midi, now);

    held.gain.gain.setValueAtTime(0.0001, now);
    held.gain.gain.exponentialRampToValueAtTime(velocity, now + ATTACK);
    // Held keys keep fading, so a note never sits at full level forever.
    held.gain.gain.setTargetAtTime(0.0001, now + ATTACK, DECAY_TAU);

    voices.set(midi, held);
  } catch (e) {
    // A failed node graph must not break the pointer interaction.
  }
}

function noteOff(midi, release = RELEASE) {
  const held = voices.get(midi);
  if (!held || !audio) return;
  voices.delete(midi);

  const now = audio.currentTime;
  const param = held.gain.gain;
  try {
    // Freezes whatever the decay reached, so the release starts from there.
    param.cancelAndHoldAtTime(now);
  } catch (e) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(param.value || 0.0001, 0.0001), now);
  }
  param.exponentialRampToValueAtTime(0.0001, now + release);

  try {
    held.osc.stop(now + release + 0.05);
  } catch (e) {
    // Already stopped.
  }
  held.osc.onended = () => disconnect(held.gain);
}

// Hover notes carry their own envelope: nothing holds them, so they fade out on
// their own and never enter the voice map.
function pluck(midi, velocity) {
  const ctx = audioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const held = voice(ctx, midi, now);

    held.gain.gain.setValueAtTime(0.0001, now);
    held.gain.gain.exponentialRampToValueAtTime(velocity, now + ATTACK);
    held.gain.gain.exponentialRampToValueAtTime(0.0001, now + HOVER_LENGTH);

    held.osc.stop(now + HOVER_LENGTH + 0.05);
    held.osc.onended = () => disconnect(held.gain);
  } catch (e) {
    // A failed node graph must not break the pointer interaction.
  }
}

function disconnect(node) {
  try {
    node.disconnect();
  } catch (e) {
    // Nothing left to disconnect.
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

// Paints the rects use. #key-shade is the fill: the shadow a key casts when it
// goes down, strongest at the top. #key-edge-* are the outlines, and they fade
// out over the top of the key so the highlight blends into the drawing instead
// of ruling a line where the keyboard meets the rest of the hero.
const INK = "#1a1513";
const CREAM = "#f8ead5";
const SHADE_ID = "key-shade";
const SHADE_STOPS = [[0, 0.55], [0.35, 0.16], [1, 0]];
const EDGE_INK_ID = "key-edge-ink";
const EDGE_CREAM_ID = "key-edge-cream";
const EDGE_FADE = 0.18; // fraction of the key height where the outline is solid
const SVG_NS = "http://www.w3.org/2000/svg";

function verticalGradient(id, stops) {
  const gradient = document.createElementNS(SVG_NS, "linearGradient");
  gradient.setAttribute("id", id);
  gradient.setAttribute("x1", "0");
  gradient.setAttribute("y1", "0");
  gradient.setAttribute("x2", "0");
  gradient.setAttribute("y2", "1");
  for (const [offset, opacity, color] of stops) {
    const stop = document.createElementNS(SVG_NS, "stop");
    stop.setAttribute("offset", String(offset));
    stop.setAttribute("stop-color", color);
    stop.setAttribute("stop-opacity", String(opacity));
    gradient.appendChild(stop);
  }
  return gradient;
}

function edgeStops(color) {
  return [[0, 0], [EDGE_FADE, 1], [1, 1]].map(([offset, opacity]) => [offset, opacity, color]);
}

function addDefs(svg) {
  const defs = document.createElementNS(SVG_NS, "defs");
  defs.appendChild(verticalGradient(SHADE_ID, SHADE_STOPS.map(([o, a]) => [o, a, INK])));
  defs.appendChild(verticalGradient(EDGE_INK_ID, edgeStops(INK)));
  defs.appendChild(verticalGradient(EDGE_CREAM_ID, edgeStops(CREAM)));
  svg.insertBefore(defs, svg.firstChild);
}

function start(container) {
  if (container.querySelector("svg")) return;

  let svg = null;
  let currentKeys = 0;
  let keysByName = new Map();

  const held = new Set();
  const hovered = new Set();
  let drag = null;
  let lastHover = -HOVER_GAP;

  function paint(name) {
    const key = keysByName.get(name);
    if (!key) return;
    key.classList.toggle("is-hover", hovered.has(name) && !held.has(name));
    key.classList.toggle("is-pressed", held.has(name));
  }

  function midiOf(name) {
    const key = keysByName.get(name);
    return key ? Number(key.id) + 12 : null;
  }

  function press(name, velocity) {
    if (held.has(name)) return;
    held.add(name);
    paint(name);
    noteOn(midiOf(name), velocity);
  }

  function unpress(name) {
    if (!held.delete(name)) return;
    paint(name);
    noteOff(midiOf(name));
  }

  function clearHeld() {
    for (const name of [...held]) unpress(name);
  }

  function clearHover() {
    for (const name of [...hovered]) {
      hovered.delete(name);
      paint(name);
    }
  }

  function detach() {
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
  }

  function reset() {
    clearHeld();
    clearHover();
    drag = null;
    detach();
  }

  // Only keys this keyboard drew count; anything else bubbling up is ignored.
  // White keys are paths and black keys are rects, so both tags resolve here.
  function keyAt(target) {
    const el = target?.closest?.("rect, path");
    if (!el || !el.id) return null;
    const name = nameFor(el.id);
    if (!keysByName.has(name)) return null;
    return { el, name, midi: Number(el.id) + 12 };
  }

  // Where the key was struck vertically: near the top it is a light touch, near
  // the bottom the finger has leverage and the note is loud.
  function velocityFor(event, el) {
    const box = el.getBoundingClientRect?.();
    if (!box || !box.height) return (MIN_VELOCITY + MAX_VELOCITY) / 2;
    const depth = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    return MIN_VELOCITY + depth * (MAX_VELOCITY - MIN_VELOCITY);
  }

  function onOver(event) {
    const key = keyAt(event.target);
    if (!key) return;

    // Sliding across the keys with the button down is a glissando.
    if (drag) {
      if (!drag.armed || drag.name === key.name) return;
      if (drag.name) unpress(drag.name);
      drag.name = key.name;
      press(key.name, velocityFor(event, key.el));
      return;
    }

    if (event.pointerType !== "mouse") return;
    hovered.add(key.name);
    paint(key.name);

    // A change of key is what earns a hover note, so sweeping slowly does not
    // repeat one note and the gap keeps a fast sweep from becoming a rattle.
    const now = performance.now();
    if (now - lastHover < HOVER_GAP) return;
    lastHover = now;
    pluck(key.midi, HOVER_LEVEL);
  }

  function onOut(event) {
    const key = keyAt(event.target);
    if (!key) return;

    if (drag) {
      if (drag.name === key.name) {
        unpress(key.name);
        drag.name = null;
      }
      return;
    }

    if (event.pointerType !== "mouse") return;
    hovered.delete(key.name);
    paint(key.name);
  }

  function onDown(event) {
    const key = keyAt(event.target);
    if (!key || drag) return;

    drag = {
      id: event.pointerId,
      name: key.name,
      x: event.clientX,
      y: event.clientY,
      // A mouse note sounds on contact; a touch waits for the release so that a
      // scroll starting on a key stays silent.
      armed: event.pointerType !== "touch",
      moved: false
    };

    if (drag.armed) {
      press(key.name, velocityFor(event, key.el));
    } else {
      held.add(key.name);
      paint(key.name);
    }

    // The release can land outside the keyboard, so listen on the window.
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
  }

  function onMove(event) {
    if (!drag || event.pointerId !== drag.id || drag.armed) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) <= TOUCH_SLOP) return;

    // The touch is a scroll, not a tap.
    drag.moved = true;
    if (drag.name) unpress(drag.name);
    drag.name = null;
  }

  function onUp(event) {
    if (!drag || event.pointerId !== drag.id) return;

    const key = keyAt(event.target);
    // A tap sounds only if it ends on the key it started on.
    const tap = !drag.armed && !drag.moved && key && key.name === drag.name;
    const released = key && event.pointerType === "mouse" ? key.name : null;

    // Released before the tap sounds, or its own noteOff would cut the new note.
    clearHeld();
    drag = null;
    detach();

    if (tap) noteOn(key.midi, velocityFor(event, key.el));

    // The pointer is still over that key, so it keeps its hover state.
    if (released) {
      hovered.add(released);
      paint(released);
    }
  }

  function onCancel(event) {
    if (!drag || event.pointerId !== drag.id) return;
    reset();
  }

  function onLeave() {
    if (drag) {
      if (drag.armed && drag.name) {
        unpress(drag.name);
        drag.name = null;
      }
      return;
    }
    clearHover();
  }

  function bind(layer) {
    layer.addEventListener("pointerover", onOver);
    layer.addEventListener("pointerout", onOut);
    layer.addEventListener("pointerdown", onDown);
    layer.addEventListener("pointermove", onMove);
    layer.addEventListener("pointerleave", onLeave);
  }

  function build(keys, scale) {
    reset();
    if (svg) {
      svg.remove();
      svg = null;
    }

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
    addDefs(svg);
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
        // Keeps the outline the same weight at every breakpoint instead of
        // shrinking with the viewBox.
        rect.setAttribute("vector-effect", "non-scaling-stroke");
        rect.classList.add("key", "is-black");
        keysByName.set(name, rect);
        continue;
      }

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("id", rect.id);
      path.setAttribute("d", whiteKeyPath(name, scale));
      path.setAttribute("fill", "transparent");
      path.setAttribute("stroke", "transparent");
      path.setAttribute("stroke-width", "0");
      path.setAttribute("vector-effect", "non-scaling-stroke");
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
