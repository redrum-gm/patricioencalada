// Isolated prototype: the hand-drawn keyboard raster sliced into 3D keys.
// Not part of the deployed site. See refs/piano3d/index.html.

// --- geometry (measured from img/piano-keys.jpg) ---------------------------

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const WHITE_PITCHES = [0, 2, 4, 5, 7, 9, 11];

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

const KEY_BOTTOM = 253.5;
const BLACK_KEY_BOTTOM = 152.3;
const BLACK_KEY_TOP = 4;
const KEY_RADIUS = 5;
const TOTAL_KEYS = 16;
const MIN_KEYS = 7;
const MAX_KEYS = TOTAL_KEYS;
const CLEAN_KEYS = [7, 10, 14, 16];
const TARGET_KEY_WIDTH = 48;
const TOUCH_SLOP = 10;
const HOVER_GAP = 40;

const BLACK_KEYS = Object.entries(DRAWN_KEYS)
  .filter(([name]) => name.includes("b"))
  .map(([, [x, width]]) => ({ x, width }))
  .sort((a, b) => a.x - b.x);

function keyBoundary(keys) {
  const [x, width] = DRAWN_KEYS[WHITE_KEYS[keys - 1]];
  return x + width;
}

function midiOf(name) {
  return (Number(name.slice(-1)) + 1) * 12 + PITCH[name.replace(/\d/g, "")];
}

// The white key outline in the key's own box (0..width, 0..KEY_BOTTOM), with a
// notch under every black key. Used as a CSS clip-path so the baked black key
// art in the raster does not show under the raised 3D black keys.
function whiteKeyLocalPath(name, s) {
  const [x, width] = DRAWN_KEYS[name];
  const x1 = x + width;
  const notchBottom = BLACK_KEY_BOTTOM * s;
  const r = KEY_RADIUS * s;
  const nx = (v) => (v - x) * s;
  const ny = (v) => v * s;
  const f = (v) => v.toFixed(2);

  const notches = BLACK_KEYS
    .filter((b) => b.x < x1 && b.x + b.width > x)
    .map((b) => ({ left: Math.max(b.x, x), right: Math.min(b.x + b.width, x1) }))
    .filter((n) => n.right > n.left);

  let d = `M0 ${f(ny(KEY_BOTTOM))}`;
  const leftCovered = notches.length > 0 && notches[0].left === x;
  d += ` L0 ${leftCovered ? f(notchBottom) : "0"}`;

  for (const n of notches) {
    const leftEdge = n.left === x;
    const rightEdge = n.right === x1;
    if (!leftEdge) {
      d += ` L${f(nx(n.left))} 0`;
      if (rightEdge) {
        d += ` L${f(nx(n.left))} ${f(notchBottom - r)}`;
        d += ` Q${f(nx(n.left))} ${f(notchBottom)} ${f(nx(n.left) + r)} ${f(notchBottom)}`;
        d += ` L${f(nx(x1))} ${f(notchBottom)}`;
        d += ` L${f(nx(x1))} ${f(ny(KEY_BOTTOM))} Z`;
        return d;
      }
      d += ` L${f(nx(n.left))} ${f(notchBottom - r)}`;
      d += ` Q${f(nx(n.left))} ${f(notchBottom)} ${f(nx(n.left) + r)} ${f(notchBottom)}`;
      d += ` L${f(nx(n.right) - r)} ${f(notchBottom)}`;
      d += ` Q${f(nx(n.right))} ${f(notchBottom)} ${f(nx(n.right))} ${f(notchBottom - r)}`;
      d += ` L${f(nx(n.right))} 0`;
    } else {
      if (rightEdge) {
        d += ` L${f(nx(x1))} ${f(notchBottom)}`;
        d += ` L${f(nx(x1))} ${f(ny(KEY_BOTTOM))} Z`;
        return d;
      }
      d += ` L${f(nx(n.right) - r)} ${f(notchBottom)}`;
      d += ` Q${f(nx(n.right))} ${f(notchBottom)} ${f(nx(n.right))} ${f(notchBottom - r)}`;
      d += ` L${f(nx(n.right))} 0`;
    }
  }

  d += ` L${f(nx(x1))} 0`;
  d += ` L${f(nx(x1))} ${f(ny(KEY_BOTTOM))} Z`;
  return d;
}

// --- sound -----------------------------------------------------------------

const HOVER_LEVEL = 0.06;
const HOVER_LENGTH = 0.55;
const MIN_VELOCITY = 0.07;
const MAX_VELOCITY = 0.26;
const ATTACK = 0.006;
const DECAY_TAU = 1.1;
const RELEASE = 0.35;
const MAX_VOICES = 10;
const REVERB_SECONDS = 1.2;
const REVERB_DECAY = 2.6;
const REVERB_MIX = 0.2;

const HARMONICS = [0, 1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.04, 0.025, 0.016];

let audio = null;
let bus = null;
let soundOn = true;
let hoverSound = true;

function audioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) {
    try {
      audio = new Ctor();
    } catch (e) {
      return null;
    }
  }
  if (audio.state !== "running") audio.resume?.().catch?.(() => {});
  return audio;
}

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

function noiseBuffer(ctx) {
  const rate = ctx.sampleRate || 44100;
  const length = Math.floor(rate * 0.3);
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function mixer(ctx) {
  if (bus) return bus;

  const wave = ctx.createPeriodicWave(
    new Float32Array(HARMONICS.length),
    new Float32Array(HARMONICS)
  );

  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.knee.value = 24;
  master.ratio.value = 4;
  master.attack.value = 0.003;
  master.release.value = 0.25;
  master.connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 0.85;
  dry.connect(master);

  const send = ctx.createConvolver();
  send.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = REVERB_MIX;
  send.connect(wet);
  wet.connect(master);

  bus = { wave, dry, send, noise: noiseBuffer(ctx) };
  return bus;
}

function frequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Two slightly detuned strings + a velocity-dependent lowpass + a short hammer
// noise burst. No samples.
function voice(ctx, midi, now, velocity) {
  const mix = mixer(ctx);
  const f = frequency(midi);
  const level = clamp(velocity / MAX_VELOCITY, 0, 1);

  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.4;
  filter.frequency.setValueAtTime(900 + level * 7000, now);
  filter.frequency.exponentialRampToValueAtTime(600, now + 1.6);

  filter.connect(gain);
  let pan = null;
  if (ctx.createStereoPanner) {
    pan = ctx.createStereoPanner();
    pan.pan.value = clamp((midi - 60) / 60, -0.35, 0.35);
    gain.connect(pan);
    pan.connect(mix.dry);
    pan.connect(mix.send);
  } else {
    gain.connect(mix.dry);
    gain.connect(mix.send);
  }

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.setPeriodicWave(mix.wave);
  osc2.setPeriodicWave(mix.wave);
  osc1.frequency.setValueAtTime(f, now);
  osc2.frequency.setValueAtTime(f * Math.pow(2, 0.9 / 1200), now);
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = 0.5;
  osc1.connect(filter);
  osc2.connect(osc2Gain);
  osc2Gain.connect(filter);
  osc1.start(now);
  osc2.start(now);

  const hammer = ctx.createBufferSource();
  hammer.buffer = mix.noise;
  const hammerFilter = ctx.createBiquadFilter();
  hammerFilter.type = "bandpass";
  hammerFilter.frequency.value = 2200 + level * 3500;
  hammerFilter.Q.value = 0.8;
  const hammerGain = ctx.createGain();
  hammerGain.gain.setValueAtTime(0.0001, now);
  hammerGain.gain.exponentialRampToValueAtTime(Math.max(0.004, velocity * 0.12), now + 0.002);
  hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
  hammer.connect(hammerFilter);
  hammerFilter.connect(hammerGain);
  hammerGain.connect(mix.dry);
  hammerGain.connect(mix.send);
  hammer.start(now, Math.random() * 0.15);
  hammer.stop(now + 0.06);

  return { oscs: [osc1, osc2], gain, filter, pan };
}

const voices = new Map();

function synthNoteOn(midi, velocity) {
  if (!soundOn) return;
  const ctx = audioContext();
  if (!ctx) return;

  try {
    synthNoteOff(midi);
    while (voices.size >= MAX_VOICES) synthNoteOff(voices.keys().next().value);

    const now = ctx.currentTime;
    const held = voice(ctx, midi, now, velocity);

    held.gain.gain.setValueAtTime(0.0001, now);
    held.gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, velocity), now + ATTACK);
    held.gain.gain.setTargetAtTime(0.0001, now + ATTACK, DECAY_TAU);

    voices.set(midi, held);
  } catch (e) {
    // Audio is an enhancement.
  }
}

function synthNoteOff(midi, release = RELEASE) {
  const held = voices.get(midi);
  if (!held || !audio) return;
  voices.delete(midi);

  const now = audio.currentTime;
  const param = held.gain.gain;
  try {
    param.cancelAndHoldAtTime(now);
  } catch (e) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(param.value || 0.0001, 0.0001), now);
  }
  param.exponentialRampToValueAtTime(0.0001, now + release);

  for (const osc of held.oscs) {
    try {
      osc.stop(now + release + 0.05);
    } catch (e) {
      // Already stopped.
    }
  }
  held.oscs[0].onended = () => {
    disconnect(held.gain);
    disconnect(held.filter);
    if (held.pan) disconnect(held.pan);
  };
}

function synthPluck(midi, velocity) {
  if (!soundOn) return;
  const ctx = audioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const held = voice(ctx, midi, now, velocity);

    held.gain.gain.setValueAtTime(0.0001, now);
    held.gain.gain.exponentialRampToValueAtTime(velocity, now + ATTACK);
    held.gain.gain.exponentialRampToValueAtTime(0.0001, now + HOVER_LENGTH);

    for (const osc of held.oscs) osc.stop(now + HOVER_LENGTH + 0.05);
    held.oscs[0].onended = () => {
      disconnect(held.gain);
      disconnect(held.filter);
      if (held.pan) disconnect(held.pan);
    };
  } catch (e) {
    // Audio is an enhancement.
  }
}

function disconnect(node) {
  try {
    node.disconnect();
  } catch (e) {
    // Nothing left to disconnect.
  }
}

function releaseSynth() {
  for (const midi of [...voices.keys()]) synthNoteOff(midi);
}

// --- sound: sampled --------------------------------------------------------

let source = "synth";
const sample = { instrument: null, ready: false, failed: false, loading: false };

function loadSamples(statusEl) {
  if (sample.loading || sample.ready || sample.failed) return;
  if (!window.Piano) {
    sample.failed = true;
    if (statusEl) statusEl.textContent = "Samples no disponibles";
    return;
  }

  sample.loading = true;

  try {
    const instrument = new window.Piano.Instrument();

    instrument.loadAudioFile("../../vendor/piano/piano.mp3", () => {
      fetch("../../vendor/piano/piano.json")
        .then((res) => res.json())
        .then((preset) => {
          instrument.loadPreset(preset);
          sample.instrument = instrument;
          sample.ready = true;
          if (statusEl) statusEl.textContent = "Samples listos · 314 KB";
        })
        .catch(() => {
          sample.failed = true;
          if (statusEl) statusEl.textContent = "Samples no disponibles";
        });
    });
  } catch (e) {
    sample.failed = true;
    if (statusEl) statusEl.textContent = "Samples no disponibles";
  }
}

function sampleNoteOn(midi, velocity) {
  if (!sample.ready || !sample.instrument) return;
  try {
    const ctx = sample.instrument._getContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    sample.instrument.start(midi, Math.round((velocity / MAX_VELOCITY) * 127));
  } catch (e) {
    // Audio is an enhancement.
  }
}

function sampleNoteOff(midi) {
  if (!sample.ready || !sample.instrument) return;
  try {
    sample.instrument.stop(midi);
  } catch (e) {
    // Audio is an enhancement.
  }
}

function releaseSamples() {
  if (!sample.ready || !sample.instrument) return;
  try {
    sample.instrument.stop();
  } catch (e) {
    // Audio is an enhancement.
  }
}

function playNote(midi, velocity) {
  if (!soundOn) return;
  if (source === "samples" && sample.ready) sampleNoteOn(midi, velocity);
  else synthNoteOn(midi, velocity);
}

function stopNote(midi) {
  if (source === "samples" && sample.ready) sampleNoteOff(midi);
  else synthNoteOff(midi);
}

function releaseAll() {
  releaseSynth();
  releaseSamples();
}

function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  if (sample.instrument) {
    try {
      const sampleCtx = sample.instrument._getContext();
      if (sampleCtx.state === "suspended") sampleCtx.resume().catch(() => {});
    } catch (e) {
      // Audio is an enhancement.
    }
  }
}

// --- keyboard --------------------------------------------------------------

const container = document.getElementById("cover-keys");
const tiltInput = document.getElementById("tilt");
const tiltValue = document.getElementById("tilt-value");
const sourceInput = document.getElementById("source");
const soundInput = document.getElementById("sound");
const hoverInput = document.getElementById("hover-sound");
const statusEl = document.getElementById("status");

if (container) start(container);

function start(root) {
  const keybed = document.createElement("div");
  keybed.className = "keybed";
  root.appendChild(keybed);

  const keysByName = new Map();
  const shadowsByName = new Map();

  let currentKeys = 0;
  let currentWidth = 0;
  let currentHover = null;
  let drag = null;
  let lastHover = -HOVER_GAP;
  let frame = 0;

  const held = new Set();

  function keyAtPoint(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    const key = el?.closest?.(".key");
    if (!key || !key.dataset.note) return null;
    return { el: key, name: key.dataset.note };
  }

  function velocityFor(clientY, keyEl) {
    const top = keyEl.querySelector(".key-top");
    const rect = top?.getBoundingClientRect?.();
    if (!rect || !rect.height) return (MIN_VELOCITY + MAX_VELOCITY) / 2;
    const depth = clamp((clientY - rect.top) / rect.height, 0, 1);
    return MIN_VELOCITY + depth * (MAX_VELOCITY - MIN_VELOCITY);
  }

  function visualPress(name) {
    if (held.has(name)) return false;
    held.add(name);
    keysByName.get(name)?.classList.add("is-pressed");
    shadowsByName.get(name)?.classList.add("is-pressed");
    return true;
  }

  function visualRelease(name) {
    if (!held.delete(name)) return;
    keysByName.get(name)?.classList.remove("is-pressed");
    shadowsByName.get(name)?.classList.remove("is-pressed");
  }

  function press(name, velocity) {
    if (visualPress(name)) playNote(midiOf(name), velocity);
  }

  function unpress(name) {
    visualRelease(name);
    stopNote(midiOf(name));
  }

  function setHover(name) {
    if (currentHover === name) return false;
    if (currentHover) keysByName.get(currentHover)?.classList.remove("is-hover");
    currentHover = name;
    if (name) keysByName.get(name)?.classList.add("is-hover");
    return true;
  }

  function resetInteraction() {
    for (const name of [...held]) {
      visualRelease(name);
      stopNote(midiOf(name));
    }
    held.clear();
    setHover(null);
    drag = null;
    detachWindow();
  }

  function detachWindow() {
    window.removeEventListener("pointermove", onWindowMove, true);
    window.removeEventListener("pointerup", onWindowUp, true);
    window.removeEventListener("pointercancel", onWindowCancel, true);
  }

  function makeKey(name, x, w, y, h, s, face, lift, black) {
    const el = document.createElement("div");
    el.className = `key ${black ? "is-black" : "is-white"}`;
    el.dataset.note = name;
    el.style.left = `${x * s}px`;
    el.style.top = `${y * s}px`;
    el.style.width = `${w * s}px`;
    el.style.height = `${h * s}px`;
    el.style.setProperty("--lift", `${black ? lift : 0}px`);
    el.style.setProperty("--face", `${black ? lift : face}px`);
    el.style.setProperty("--travel", black ? "-2.2deg" : "-2.6deg");

    const top = document.createElement("div");
    top.className = "key-top";
    top.style.backgroundSize = `${1040 * s}px auto`;
    top.style.backgroundPosition = `${-x * s}px ${-y * s}px`;
    if (black) {
      top.style.borderRadius = `${KEY_RADIUS * s}px`;
    } else {
      top.style.clipPath = `path("${whiteKeyLocalPath(name, s)}")`;
    }
    el.appendChild(top);

    const front = document.createElement("div");
    front.className = "key-front";
    el.appendChild(front);

    if (black) {
      const left = document.createElement("div");
      left.className = "key-side is-left";
      el.appendChild(left);
      const right = document.createElement("div");
      right.className = "key-side is-right";
      el.appendChild(right);
    }

    return el;
  }

  function build(keys) {
    const width = root.clientWidth;
    if (!width) return;

    const boundary = keyBoundary(keys);
    const s = width / boundary;
    const tilt = Number(tiltInput?.value || 38);
    const rad = (tilt * Math.PI) / 180;
    const depth = KEY_BOTTOM * s;
    const perspective = Math.max(700, width * 1.06);
    const projected =
      (depth * Math.cos(rad) * perspective) / (perspective + depth * Math.sin(rad));
    const face = Math.max(4, width * 0.012);
    const frontInset = face + Math.max(4, width * 0.012);
    const backBand = Math.max(6, width * 0.012);
    const height = backBand + projected + frontInset;

    root.style.setProperty("--keys-aspect", String(width / height));
    root.style.setProperty("--perspective", `${perspective}px`);
    keybed.style.setProperty("--keybed-h", `${depth}px`);
    keybed.style.setProperty("--front-inset", `${frontInset}px`);
    keybed.style.setProperty("--tilt", `${tilt}deg`);

    const lift = Math.max(4, width * 0.009);
    const visibleWhite = WHITE_KEYS.slice(0, keys);
    const visibleBlack = Object.keys(DRAWN_KEYS).filter(
      (name) => name.includes("b") && DRAWN_KEYS[name][0] < boundary
    );

    keysByName.clear();
    shadowsByName.clear();

    const bed = document.createElement("div");
    bed.className = "keybed-bed";

    const whites = [];
    const shadows = [];
    const blacks = [];

    for (const name of visibleWhite) {
      const [x, w] = DRAWN_KEYS[name];
      const el = makeKey(name, x, w, 0, KEY_BOTTOM, s, face, lift, false);
      whites.push(el);
      keysByName.set(name, el);
    }

    for (const name of visibleBlack) {
      const [x, w] = DRAWN_KEYS[name];
      const h = BLACK_KEY_BOTTOM - BLACK_KEY_TOP;
      const shadow = document.createElement("div");
      shadow.className = "key-shadow";
      shadow.style.left = `${x * s - 2}px`;
      shadow.style.top = `${BLACK_KEY_TOP * s - 2}px`;
      shadow.style.width = `${w * s + 4}px`;
      shadow.style.height = `${h * s + 4}px`;
      shadow.style.borderRadius = `${(KEY_RADIUS + 2) * s}px`;
      shadow.style.filter = `blur(${Math.max(1.5, 2.6 * s)}px)`;
      shadows.push(shadow);
      shadowsByName.set(name, shadow);
    }

    for (const name of visibleBlack) {
      const [x, w] = DRAWN_KEYS[name];
      const h = BLACK_KEY_BOTTOM - BLACK_KEY_TOP;
      const el = makeKey(name, x, w, BLACK_KEY_TOP, h, s, face, lift, true);
      blacks.push(el);
      keysByName.set(name, el);
    }

    resetInteraction();
    keybed.replaceChildren(bed, ...whites, ...shadows, ...blacks);
    root.classList.add("is-3d");
  }

  function layout(force) {
    const width = root.clientWidth;
    if (!width) return;
    const target = Math.max(MIN_KEYS, Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH)));
    const keys = CLEAN_KEYS.filter((k) => k <= target).pop() || CLEAN_KEYS[0];
    if (!force && keys === currentKeys && Math.abs(width - currentWidth) < 0.5) return;
    currentKeys = keys;
    currentWidth = width;
    build(keys);
  }

  function scheduleLayout(force) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => layout(force));
  }

  // --- pointer -------------------------------------------------------------

  function onWindowMove(event) {
    if (!drag || event.pointerId !== drag.id) return;

    if (!drag.armed) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) <= TOUCH_SLOP) return;
      drag.moved = true;
      if (drag.name) visualRelease(drag.name);
      drag.name = null;
      return;
    }

    const key = keyAtPoint(event.clientX, event.clientY);
    const name = key?.name || null;
    if (name === drag.name) return;

    if (drag.name) unpress(drag.name);
    drag.name = name;
    if (key) press(key.name, velocityFor(event.clientY, key.el));
  }

  function onWindowUp(event) {
    if (!drag || event.pointerId !== drag.id) return;

    const key = keyAtPoint(event.clientX, event.clientY);
    const releasedName = key?.name || null;
    const wasTouch = !drag.armed;
    const tap = wasTouch && !drag.moved && releasedName === drag.name;

    if (wasTouch) {
      if (drag.name) visualRelease(drag.name);
      if (tap && key) playNote(midiOf(key.name), velocityFor(event.clientY, key.el));
      setHover(null);
    } else {
      if (drag.name) unpress(drag.name);
      setHover(releasedName);
    }

    drag = null;
    detachWindow();
  }

  function onWindowCancel(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.name) {
      if (drag.armed) unpress(drag.name);
      else visualRelease(drag.name);
    }
    drag = null;
    detachWindow();
    setHover(null);
  }

  function onDown(event) {
    if (drag) return;
    const key = keyAtPoint(event.clientX, event.clientY);
    if (!key) return;

    drag = {
      id: event.pointerId,
      name: key.name,
      x: event.clientX,
      y: event.clientY,
      armed: event.pointerType !== "touch",
      moved: false
    };

    if (drag.armed) {
      setHover(key.name);
      press(key.name, velocityFor(event.clientY, key.el));
    } else {
      visualPress(key.name);
    }

    window.addEventListener("pointermove", onWindowMove, true);
    window.addEventListener("pointerup", onWindowUp, true);
    window.addEventListener("pointercancel", onWindowCancel, true);
  }

  function onMove(event) {
    if (drag) return;
    if (event.pointerType !== "mouse") return;

    const key = keyAtPoint(event.clientX, event.clientY);
    const changed = setHover(key?.name || null);
    if (!changed || !key || !hoverSound || !soundOn) return;

    const now = performance.now();
    if (now - lastHover < HOVER_GAP) return;
    lastHover = now;
    synthPluck(midiOf(key.name), HOVER_LEVEL);
  }

  function onLeave() {
    if (drag && drag.armed && drag.name) {
      unpress(drag.name);
      drag.name = null;
      return;
    }
    if (!drag) setHover(null);
  }

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);

  // --- controls ------------------------------------------------------------

  tiltInput?.addEventListener("input", () => {
    if (tiltValue) tiltValue.textContent = `${tiltInput.value}°`;
    scheduleLayout(true);
  });

  sourceInput?.addEventListener("change", () => {
    source = sourceInput.value;
    releaseAll();
  });

  soundInput?.addEventListener("change", () => {
    soundOn = soundInput.checked;
    if (!soundOn) releaseAll();
  });

  hoverInput?.addEventListener("change", () => {
    hoverSound = hoverInput.checked;
  });

  document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => scheduleLayout(false));
    observer.observe(root);
  } else {
    window.addEventListener("resize", () => scheduleLayout(false));
  }

  scheduleLayout(true);

  if (sourceInput) source = sourceInput.value;
  loadSamples(statusEl);
}

// --- grain ----------------------------------------------------------------

function makeNoise(size, alpha) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = alpha;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

document.documentElement.style.setProperty("--noise", `url(${makeNoise(140, 22)})`);
