// Isolated three.js prototype: the hand-drawn keyboard raster on real 3D key
// meshes, with a perspective camera, lights and shadow maps.
// Not part of the deployed site. See refs/piano3d/three.html.

import * as THREE from "../../vendor/three/three.module.min.js";

// --- geometry (measured from img/piano-keys.jpg) ---------------------------

const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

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
const MIN_KEYS = 7;
const MAX_KEYS = 16;
const CLEAN_KEYS = [7, 10, 14, 16];
const TARGET_KEY_WIDTH = 48;
const TOUCH_SLOP = 10;
const HOVER_GAP = 40;

const IMG_SCALE = 1600 / 1040;
const VB = 0.01; // world units per viewBox unit
const WHITE_THICKNESS = 0.12;
const BLACK_LIFT = 0.09;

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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function whiteKeyShape(name, s) {
  const [x, width] = DRAWN_KEYS[name];
  const x1 = x + width;
  const notchBottom = BLACK_KEY_BOTTOM * s;
  const r = KEY_RADIUS * s;
  const nx = (v) => (v - x) * s;
  const ny = (v) => v * s;

  const notches = BLACK_KEYS
    .filter((b) => b.x < x1 && b.x + b.width > x)
    .map((b) => ({ left: Math.max(b.x, x), right: Math.min(b.x + b.width, x1) }))
    .filter((n) => n.right > n.left);

  const shape = new THREE.Shape();
  shape.moveTo(0, ny(KEY_BOTTOM));
  const leftCovered = notches.length > 0 && notches[0].left === x;
  shape.lineTo(0, leftCovered ? notchBottom : 0);

  for (const n of notches) {
    const leftEdge = n.left === x;
    const rightEdge = n.right === x1;
    if (!leftEdge) {
      shape.lineTo(nx(n.left), 0);
      if (rightEdge) {
        shape.lineTo(nx(n.left), notchBottom - r);
        shape.quadraticCurveTo(nx(n.left), notchBottom, nx(n.left) + r, notchBottom);
        shape.lineTo(nx(x1), notchBottom);
        shape.lineTo(nx(x1), ny(KEY_BOTTOM));
        shape.closePath();
        return shape;
      }
      shape.lineTo(nx(n.left), notchBottom - r);
      shape.quadraticCurveTo(nx(n.left), notchBottom, nx(n.left) + r, notchBottom);
      shape.lineTo(nx(n.right) - r, notchBottom);
      shape.quadraticCurveTo(nx(n.right), notchBottom, nx(n.right), notchBottom - r);
      shape.lineTo(nx(n.right), 0);
    } else {
      if (rightEdge) {
        shape.lineTo(nx(x1), notchBottom);
        shape.lineTo(nx(x1), ny(KEY_BOTTOM));
        shape.closePath();
        return shape;
      }
      shape.lineTo(nx(n.right) - r, notchBottom);
      shape.quadraticCurveTo(nx(n.right), notchBottom, nx(n.right), notchBottom - r);
      shape.lineTo(nx(n.right), 0);
    }
  }

  shape.lineTo(nx(x1), 0);
  shape.lineTo(nx(x1), ny(KEY_BOTTOM));
  shape.closePath();
  return shape;
}

function roundedRectShape(w, h, r) {
  const shape = new THREE.Shape();
  shape.moveTo(r, 0);
  shape.lineTo(w - r, 0);
  shape.quadraticCurveTo(w, 0, w, r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(r, h);
  shape.quadraticCurveTo(0, h, 0, h - r);
  shape.lineTo(0, r);
  shape.quadraticCurveTo(0, 0, r, 0);
  shape.closePath();
  return shape;
}

// --- sound: synthesised ----------------------------------------------------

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
let source = "synth";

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

function synthVoice(ctx, midi, now, velocity) {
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

const synthVoices = new Map();

function synthNoteOn(midi, velocity) {
  const ctx = audioContext();
  if (!ctx) return;

  try {
    synthNoteOff(midi);
    while (synthVoices.size >= MAX_VOICES) synthNoteOff(synthVoices.keys().next().value);

    const now = ctx.currentTime;
    const held = synthVoice(ctx, midi, now, velocity);

    held.gain.gain.setValueAtTime(0.0001, now);
    held.gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, velocity), now + ATTACK);
    held.gain.gain.setTargetAtTime(0.0001, now + ATTACK, DECAY_TAU);

    synthVoices.set(midi, held);
  } catch (e) {
    // Audio is an enhancement.
  }
}

function synthNoteOff(midi, release = RELEASE) {
  const held = synthVoices.get(midi);
  if (!held || !audio) return;
  synthVoices.delete(midi);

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
  const ctx = audioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const held = synthVoice(ctx, midi, now, velocity);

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
  for (const midi of [...synthVoices.keys()]) synthNoteOff(midi);
}

// --- sound: sampled --------------------------------------------------------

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

// --- three.js scene --------------------------------------------------------

const container = document.getElementById("cover-keys");
const cameraInput = document.getElementById("camera");
const cameraValue = document.getElementById("camera-value");
const sourceInput = document.getElementById("source");
const soundInput = document.getElementById("sound");
const statusEl = document.getElementById("status");

if (container) start();

function start() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let sun = null;
  let keyGroup = null;
  let cameraTarget = new THREE.Vector3(0, 0, KEY_BOTTOM * VB * 0.5);

  const keyStates = new Map();
  const topMeshes = [];
  const textureCache = new Map();

  const held = new Set();
  let currentHover = null;
  let drag = null;
  let lastHover = -HOVER_GAP;
  let currentKeys = 0;
  let dirty = true;
  let lastFrame = performance.now();
  let frame = 0;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function keyTexture(image, name) {
    if (textureCache.has(name)) return textureCache.get(name);

    const black = name.includes("b");
    const [x, w] = DRAWN_KEYS[name];
    const y = black ? BLACK_KEY_TOP : 0;
    const h = black ? BLACK_KEY_BOTTOM - BLACK_KEY_TOP : KEY_BOTTOM;
    const sx = x * IMG_SCALE;
    const sy = y * IMG_SCALE;
    const sw = w * IMG_SCALE;
    const sh = h * IMG_SCALE;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    textureCache.set(name, texture);
    return texture;
  }

  function topMesh(shape, width, height, texture, topY, cast, name) {
    const geometry = new THREE.ShapeGeometry(shape, 12);
    const position = geometry.attributes.position;
    let uv = geometry.attributes.uv;
    if (!uv) {
      geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(position.count * 2), 2));
      uv = geometry.attributes.uv;
    }
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, position.getX(i) / width, 1 - position.getY(i) / height);
    }
    uv.needsUpdate = true;

    geometry.rotateX(-Math.PI / 2);
    geometry.translate(-width / 2, 0, 0);

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.95,
      metalness: 0
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = topY;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.userData.key = name;
    return mesh;
  }

  function buildKey(image, name, boundary) {
    const black = name.includes("b");
    const [x, w] = DRAWN_KEYS[name];
    const y = black ? BLACK_KEY_TOP : 0;
    const h = black ? BLACK_KEY_BOTTOM - BLACK_KEY_TOP : KEY_BOTTOM;

    const width = w * VB;
    const height = h * VB;
    const thickness = black ? BLACK_LIFT : WHITE_THICKNESS;
    const topY = black ? BLACK_LIFT + 0.002 : 0.002;
    const groupZ = black ? (KEY_BOTTOM - BLACK_KEY_TOP) * VB : KEY_BOTTOM * VB;
    const centerX = (x + w / 2 - boundary / 2) * VB;

    const group = new THREE.Group();
    group.position.set(centerX, 0, groupZ);

    const shape = black
      ? roundedRectShape(width, height, KEY_RADIUS * VB)
      : whiteKeyShape(name, VB);
    const top = topMesh(shape, width, height, keyTexture(image, name), topY, black, name);

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: black ? 0x1a1513 : 0xf8ead5,
      roughness: 1
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, height), bodyMaterial);
    body.position.set(0, black ? thickness / 2 : -thickness / 2, -height / 2);
    body.castShadow = true;
    body.receiveShadow = true;

    group.add(body, top);

    if (!black) {
      const inkMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1513, roughness: 1 });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.018, 0.018), inkMaterial);
      strip.position.set(0, -thickness + 0.009, -height - 0.009);
      strip.castShadow = false;
      strip.receiveShadow = false;
      group.add(strip);
    }

    const angle = black ? 0.0384 : 0.0454; // 2.2deg / 2.6deg
    keyStates.set(name, { group, top, p: 0, v: 0, target: 0, angle });
    topMeshes.push(top);
    return group;
  }

  function build(image, keys) {
    resetInteraction();

    const boundary = keyBoundary(keys);
    const depth = KEY_BOTTOM * VB;

    container.style.setProperty("--keys-aspect", String((5.2 * boundary) / 1040));

    const visibleWhite = WHITE_KEYS.slice(0, keys);
    const visibleBlack = Object.keys(DRAWN_KEYS).filter(
      (name) => name.includes("b") && DRAWN_KEYS[name][0] < boundary
    );

    if (keyGroup) {
      scene.remove(keyGroup);
      keyGroup.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) object.material.dispose();
      });
    }

    keyStates.clear();
    topMeshes.length = 0;

    keyGroup = new THREE.Group();

    const bedWidth = boundary * VB + 0.4;
    const bedDepth = depth + 0.4;
    const bedMaterial = new THREE.MeshStandardMaterial({ color: 0x1b0907, roughness: 1 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(bedWidth, 0.06, bedDepth), bedMaterial);
    bed.position.set(0, -WHITE_THICKNESS - 0.03, depth / 2);
    bed.receiveShadow = true;
    keyGroup.add(bed);

    for (const name of visibleWhite) keyGroup.add(buildKey(image, name, boundary));
    for (const name of visibleBlack) keyGroup.add(buildKey(image, name, boundary));

    scene.add(keyGroup);

    cameraTarget.set(0, 0, depth / 2);
    placeCamera(Number(cameraInput?.value || 42));
    resize();
    dirty = true;
  }

  function placeCamera(elevationDeg) {
    if (!camera) return;
    const distance = 4.15;
    const elevation = (elevationDeg * Math.PI) / 180;
    camera.position.set(
      0,
      Math.sin(elevation) * distance,
      cameraTarget.z - Math.cos(elevation) * distance
    );
    camera.lookAt(cameraTarget);
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  function layout(force) {
    const width = container.clientWidth;
    if (!width) return;
    const target = Math.max(MIN_KEYS, Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH)));
    const keys = CLEAN_KEYS.filter((k) => k <= target).pop() || CLEAN_KEYS[0];
    if (force || keys !== currentKeys) {
      currentKeys = keys;
      build(loadedImage, keys);
    } else {
      resize();
    }
  }

  function scheduleLayout(force) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => layout(force));
  }

  // --- pointer -------------------------------------------------------------

  function keyAtPoint(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(topMeshes, false);
    if (!hits.length) return null;

    const hit = hits[0];
    const depth = hit.uv ? clamp(1 - hit.uv.y, 0, 1) : 0.5;
    return {
      name: hit.object.userData.key,
      velocity: MIN_VELOCITY + depth * (MAX_VELOCITY - MIN_VELOCITY)
    };
  }

  function setTarget(name) {
    const state = keyStates.get(name);
    if (!state) return;
    state.target = held.has(name) ? 1 : currentHover === name ? 0.14 : 0;
  }

  function setHover(name) {
    if (currentHover === name) return false;
    const old = currentHover;
    currentHover = name;
    if (old) setTarget(old);
    if (name) setTarget(name);
    return true;
  }

  function press(name, velocity) {
    if (held.has(name)) return;
    held.add(name);
    setTarget(name);
    playNote(midiOf(name), velocity);
  }

  function unpress(name) {
    if (!held.delete(name)) return;
    setTarget(name);
    stopNote(midiOf(name));
  }

  function resetInteraction() {
    for (const name of [...held]) {
      unpress(name);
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

  function onWindowMove(event) {
    if (!drag || event.pointerId !== drag.id) return;

    if (!drag.armed) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) <= TOUCH_SLOP) return;
      drag.moved = true;
      if (drag.name) {
        held.delete(drag.name);
        setTarget(drag.name);
      }
      drag.name = null;
      return;
    }

    const key = keyAtPoint(event);
    const name = key?.name || null;
    if (name === drag.name) return;

    if (drag.name) unpress(drag.name);
    drag.name = name;
    if (key) press(key.name, key.velocity);
  }

  function onWindowUp(event) {
    if (!drag || event.pointerId !== drag.id) return;

    const key = keyAtPoint(event);
    const releasedName = key?.name || null;
    const wasTouch = !drag.armed;
    const tap = wasTouch && !drag.moved && releasedName === drag.name;

    if (wasTouch) {
      if (drag.name) {
        held.delete(drag.name);
        setTarget(drag.name);
      }
      if (tap && key) playNote(midiOf(key.name), key.velocity);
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
      else {
        held.delete(drag.name);
        setTarget(drag.name);
      }
    }
    drag = null;
    detachWindow();
    setHover(null);
  }

  function onDown(event) {
    if (drag) return;
    const key = keyAtPoint(event);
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
      press(key.name, key.velocity);
    } else {
      held.add(key.name);
      setTarget(key.name);
    }

    window.addEventListener("pointermove", onWindowMove, true);
    window.addEventListener("pointerup", onWindowUp, true);
    window.addEventListener("pointercancel", onWindowCancel, true);
  }

  function onMove(event) {
    if (drag) return;
    if (event.pointerType !== "mouse") return;

    const key = keyAtPoint(event);
    const changed = setHover(key?.name || null);
    if (!changed || !key || !soundOn) return;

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

  // --- frame loop ----------------------------------------------------------

  function animate(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    let active = false;
    for (const state of keyStates.values()) {
      const diff = state.target - state.p;
      if (Math.abs(diff) > 0.0005 || Math.abs(state.v) > 0.0005) {
        state.v += (diff * 240 - state.v * 24) * dt;
        state.p += state.v * dt;
        state.p = clamp(state.p, -0.08, 1.05);
        state.group.rotation.x = -state.p * state.angle;
        active = true;
      }
    }

    if (active || dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }

    requestAnimationFrame(animate);
  }

  // --- init ----------------------------------------------------------------

  let loadedImage = null;

  function init(image) {
    loadedImage = image;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      if (statusEl) statusEl.textContent = "WebGL no disponible";
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);
    container.classList.add("is-3d");

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 5.2, 0.1, 50);

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);

    sun = new THREE.DirectionalLight(0xfff2dd, 0.6);
    sun.position.set(-3.5, 7, -4.5);
    sun.target.position.set(0, 0, KEY_BOTTOM * VB * 0.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 0.1;
    sun.shadow.camera.far = 30;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);

    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerleave", onLeave);

    cameraInput?.addEventListener("input", () => {
      if (cameraValue) cameraValue.textContent = `${cameraInput.value}°`;
      placeCamera(Number(cameraInput.value));
      dirty = true;
    });

    sourceInput?.addEventListener("change", () => {
      source = sourceInput.value;
      releaseAll();
    });

    soundInput?.addEventListener("change", () => {
      soundOn = soundInput.checked;
      if (!soundOn) releaseAll();
    });

    document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => scheduleLayout(false));
      observer.observe(container);
    } else {
      window.addEventListener("resize", () => scheduleLayout(false));
    }

    scheduleLayout(true);
    requestAnimationFrame(animate);
  }

  const image = new Image();
  image.src = "../../img/piano-keys.jpg";
  const ready = image.decode
    ? image.decode()
    : new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
      });
  ready.then(() => init(image)).catch(() => {
    if (statusEl) statusEl.textContent = "No se pudo cargar la imagen";
  });

  loadSamples(statusEl);

  if (sourceInput) source = sourceInput.value;
}
