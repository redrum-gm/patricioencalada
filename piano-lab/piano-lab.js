// Isolated prototype: the hero keyboard as chunky ink-block keys.
// Procedural geometry instead of the raster: each white key is a cream block
// sitting on a black plate, so the plate's edge is the ink line between keys;
// the black keys are rounded blocks on top. Orthographic camera, flat colours
// (no lights), and the keybed is wider than the poster and drops below it.
// Isolated lab: see refs/piano3d/toon.html for the original prototype.
// Deployed as /piano-lab/; see specs/piano-3d.md.

import * as THREE from "../vendor/three/three.module.min.js";

// --- names ----------------------------------------------------------------

const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

const WHITE_KEYS = [
  "C2", "D2", "E2", "F2", "G2", "A2", "B2", "C3",
  "D3", "E3", "F3", "G3", "A3", "B3", "C4", "D4",
  "E4", "F4", "G4", "A4", "B4", "C5", "D5", "E5",
  "F5", "G5", "A5", "B5"
];

// Black key centre, in white-key units from the left edge of the octave.
const BLACK_CENTER = { C: 0.9, D: 2.05, F: 3.9, G: 4.95, A: 6.05 };
const BLACK_NAME = { C: "Db", D: "Eb", F: "Gb", G: "Ab", A: "Bb" };

// Virtual Piano MAX layout: whites on 1-0, Q-P, A-L, Z-M from C2 to C7 and
// Shift for the black above. This prototype starts at C2 like the site, so its
// first white key is "1" and the labels match the deployed keybed.
const TYPED_WHITE = [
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
const TYPED_BY_SEMITONE = new Map(TYPED_WHITE.map(([code, semitone]) => [semitone, code]));
const TYPED_BASE = 36; // C2, the semitone the table is relative to


// --- parameters (driven by the sliders) -----------------------------------

const P = {
  elevation: 28,
  fov: 34, // horizontal field of view; wide = fisheye fan
  bleed: 0, // keys cut at each side of the frame
  depth: 6,
  thickness: 0.7,
  blackHeight: 0.55,
  blackDepth: 0.58,
  blackWidth: 0.56,
  ink: 0.065,
  bevel: 0.022,
  radius: 0.05,
  pressAngle: 1.37,
  letterWidth: 0.42, // label width in white-key units; the slider drives it
  keys: 21,
  start: 0, // first visible white key, in whites from C2 (always a multiple of 7)
  caps: true, // ink caps at both ends of the keybed
  spillX: 116,
  spillY: 72,
  shadow: true
};

const MAX_WHITES = WHITE_KEYS.length; // C2-B5, the range the sampler covers

const HOVER = {
  whiteTop: 0xfff7e8,
  whiteSide: 0xeed9b6,
  blackTop: 0x584840,
  blackSide: 0x2e241f
};

const COLOR = {
  whiteTop: 0xf7ead3,
  whiteSide: 0xdcc49c,
  blackTop: 0x352b26,
  blackSide: 0x16100f,
  ink: 0x120d0c,
  shadow: 0xd2bd9b
};

const REDUCE_MOTION =
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;

// --- geometry -------------------------------------------------------------

function keyShape(width, depth, rFront, rBack) {
  const x0 = -width / 2;
  const x1 = width / 2;
  const y1 = depth;
  const s = new THREE.Shape();

  s.moveTo(x0, rFront);
  s.lineTo(x0, y1 - rBack);
  if (rBack) s.quadraticCurveTo(x0, y1, x0 + rBack, y1);
  s.lineTo(x1 - rBack, y1);
  if (rBack) s.quadraticCurveTo(x1, y1, x1, y1 - rBack);
  s.lineTo(x1, rFront);
  if (rFront) s.quadraticCurveTo(x1, 0, x1 - rFront, 0);
  s.lineTo(x0 + rFront, 0);
  if (rFront) s.quadraticCurveTo(x0, 0, x0, rFront);
  s.closePath();

  return s;
}

// Extruded block with the shape in plan view: the shape's y = 0 edge is the
// front of the key and y = depth is the hinge at the back, so the geometry ends
// up spanning z in [0, depth] with the group sitting on the back edge.
function blockGeometry({ width, depth, height, bevel, rFront, rBack }) {
  const shape = keyShape(width - 2 * bevel, depth - 2 * bevel, rFront, rBack);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, height - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5
  });

  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -(height / 2 - bevel), depth);
  return geometry;
}

function topSideMaterials(top, side) {
  return [
    new THREE.MeshBasicMaterial({ color: top }),
    new THREE.MeshBasicMaterial({ color: side })
  ];
}

// --- sound (sampled, tiny synth fallback) ---------------------------------

const audio = { instrument: null, ready: false };

function loadSamples() {
  if (!window.Piano) return;
  const instrument = new window.Piano.Instrument();
  instrument.loadAudioFile("../vendor/piano/piano.mp3", () => {
    fetch("../vendor/piano/piano.json")
      .then((res) => res.json())
      .then((preset) => {
        instrument.loadPreset(preset);
        audio.instrument = instrument;
        audio.ready = true;
        status.textContent = "Samples listos";
      })
      .catch(() => {
        status.textContent = "Sin samples";
      });
  });
}

const synth = { ctx: null, voices: new Map() };

function synthStart(midi) {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  if (!synth.ctx) synth.ctx = new Ctor();
  const ctx = synth.ctx;
  if (ctx.state !== "running") ctx.resume?.().catch?.(() => {});

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.01);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  synth.voices.set(midi, { osc, gain });
}

function synthStop(midi) {
  const voice = synth.voices.get(midi);
  if (!voice || !synth.ctx) return;
  synth.voices.delete(midi);
  const now = synth.ctx.currentTime;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setTargetAtTime(0.0001, now, 0.08);
  voice.osc.stop(now + 0.4);
}

function midiOf(name) {
  return (Number(name.slice(-1)) + 1) * 12 + PITCH[name.replace(/\d/g, "")];
}

function codeLabel(code) {
  return code.startsWith("Key") ? code.slice(3) : code.slice(5);
}

function labelOf(name, black) {
  const semitone = midiOf(name) - TYPED_BASE;
  const code = TYPED_BY_SEMITONE.get(black ? semitone - 1 : semitone);
  if (!code) return null;
  const base = codeLabel(code);
  return black ? `⇧${base}` : base;
}

function startNote(name) {
  if (!sound.checked) return;
  const midi = midiOf(name);
  if (audio.ready) {
    try {
      audio.instrument.start(midi, 100);
      return;
    } catch (e) {
      // Fall through to the synth.
    }
  }
  synthStart(midi);
}

function stopNote(name) {
  const midi = midiOf(name);
  if (audio.ready) {
    try {
      audio.instrument.stop(midi);
      return;
    } catch (e) {
      // Fall through to the synth.
    }
  }
  synthStop(midi);
}

// --- scene ----------------------------------------------------------------

const container = document.getElementById("keys");
const status = document.getElementById("status");
const sound = document.getElementById("sound");

let renderer = null;
let scene = null;
let camera = null;
let keybed = null;
let keys = 0;
let builtStart = -1;
let dirty = true;

const keyStates = new Map();
const topMeshes = [];
const letterMeshes = [];
const held = new Set();
let hover = null;
let currentKeys = 0;
let lettersOn = false;
let lettersAlways = false;
let lettersAlpha = 0;

function whiteLayout(count, start = 0) {
  const layout = [];
  for (let i = 0; i < count; i++) {
    const name = WHITE_KEYS[start + i];
    if (!name) break;
    const letter = name.replace(/\d/g, "");
    layout.push({ name, letter, x: i + 0.5, octave: Number(name.slice(-1)) });

    const center = BLACK_CENTER[letter];
    if (center === undefined) continue;
    const x = Math.floor(i / 7) * 7 + center;
    if (x + P.blackWidth / 2 > count) continue;
    layout.push({
      name: BLACK_NAME[letter] + name.slice(-1),
      black: true,
      x
    });
  }
  return layout;
}

// The keybed has to end on a whole octave above its first white key, so the
// window can only start on a C and cannot run past B5.
function maxStart(count) {
  return Math.max(0, Math.floor((MAX_WHITES - count) / 7) * 7);
}

// --- labels (canvas decals on the key tops) -------------------------------

// Labels are fixed, so one texture per (colour, text) is enough: the sliders
// rebuild geometry many times and must not re-render 36 canvases each time.
const letterCache = new Map();

function letterTexture(text, black) {
  const key = `${black ? "b" : "w"}:${text}`;
  const cached = letterCache.get(key);
  if (cached) return cached;

  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.font = "700 44px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = black ? "#f7ead3" : "rgba(18, 13, 12, 0.62)";
  ctx.shadowColor = black ? "rgba(0, 0, 0, 0.85)" : "rgba(255, 250, 240, 0.9)";
  ctx.shadowOffsetX = black ? 3 : -3;
  ctx.shadowOffsetY = black ? 3 : -3;
  ctx.fillText(text, size / 2, size / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy?.() || 4;
  letterCache.set(key, texture);
  return texture;
}

// The key top is seen at P.elevation degrees, so a flat square would look
// squashed. The plane is stretched along z by 1/sin(elevation) to compensate.
function sizeLetter(mesh, black) {
  const width = P.letterWidth;
  const sin = Math.max(0.15, Math.sin((P.elevation * Math.PI) / 180));
  const maxDepth = black ? P.depth * P.blackDepth * 0.55 : P.depth * 0.32;
  mesh.scale.set(width, Math.min(width / sin, maxDepth), 1);
}

function sizeLetters() {
  for (const letter of letterMeshes) sizeLetter(letter.mesh, letter.black);
}

function makeLetter(name, black) {
  const text = labelOf(name, black);
  if (!text) return null;

  const material = new THREE.MeshBasicMaterial({
    map: letterTexture(text, black),
    transparent: true,
    opacity: lettersAlpha,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(
    0,
    black ? P.blackHeight / 2 + 0.002 : P.thickness / 2 + 0.002,
    black ? P.depth * P.blackDepth * 0.7 : P.depth * 0.8
  );
  mesh.visible = lettersAlpha > 0.01;
  sizeLetter(mesh, black);

  return { mesh, material, black };
}

function build(count) {
  for (const name of [...held]) {
    held.delete(name);
    stopNote(name);
  }
  hover = null;
  keyStates.clear();
  topMeshes.length = 0;
  letterMeshes.length = 0;

  if (keybed) {
    scene.remove(keybed);
    keybed.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        for (const material of [].concat(object.material)) material.dispose();
      }
    });
  }

  keybed = new THREE.Group();

  const whiteWidth = 1 - P.ink;
  const inkMaterial = new THREE.MeshBasicMaterial({ color: COLOR.ink });

  const whiteGeo = blockGeometry({
    width: whiteWidth,
    depth: P.depth,
    height: P.thickness,
    bevel: P.bevel,
    rFront: P.radius,
    rBack: P.radius * 0.8
  });
  const blackGeo = blockGeometry({
    width: P.blackWidth,
    depth: P.depth * P.blackDepth,
    height: P.blackHeight,
    bevel: P.bevel,
    rFront: P.blackWidth * 0.3,
    rBack: 0.03
  });

  const lip = 0.09;
  const plateHeight = P.thickness + lip - 0.01;
  const plateGeo = new THREE.BoxGeometry(1.002, plateHeight, P.depth - 0.01);
  const plateY = -(0.01 + lip) / 2;

  const shadowGeo = new THREE.ShapeGeometry(
    keyShape(P.blackWidth, 0.14, P.blackWidth * 0.3 + P.bevel, 0),
    8
  );
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.translate(0, 0, 0.14);
  const shadowMat = new THREE.MeshBasicMaterial({ color: COLOR.shadow });
  const shadowLayer = new THREE.Group();
  shadowLayer.position.y = P.thickness / 2 + 0.004;
  shadowLayer.visible = P.shadow;

  for (const key of whiteLayout(count, P.start)) {
    const group = new THREE.Group();
    group.position.set(key.x, 0, -P.depth);

    const mats = topSideMaterials(
      key.black ? COLOR.blackTop : COLOR.whiteTop,
      key.black ? COLOR.blackSide : COLOR.whiteSide
    );
    const state = {
      name: key.name,
      group,
      target: 0,
      p: 0,
      v: 0,
      angle: (key.black ? P.pressAngle * 0.84 : P.pressAngle) * Math.PI / 180,
      top: mats[0],
      side: mats[1],
      baseTop: new THREE.Color(key.black ? COLOR.blackTop : COLOR.whiteTop),
      baseSide: new THREE.Color(key.black ? COLOR.blackSide : COLOR.whiteSide),
      hoverTop: new THREE.Color(key.black ? HOVER.blackTop : HOVER.whiteTop),
      hoverSide: new THREE.Color(key.black ? HOVER.blackSide : HOVER.whiteSide),
      h: 0
    };

    if (key.black) {
      group.position.y = P.thickness / 2 + P.blackHeight / 2 + 0.015;
      const top = new THREE.Mesh(blackGeo, mats);
      top.userData.key = key.name;
      group.add(top);
      topMeshes.push(top);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(key.x, 0, -P.depth + P.depth * P.blackDepth - 0.01);
      shadowLayer.add(shadow);
    } else {
      const plate = new THREE.Mesh(plateGeo, inkMaterial);
      plate.position.set(0, plateY, (P.depth - 0.01) / 2);
      const top = new THREE.Mesh(whiteGeo, mats);
      top.userData.key = key.name;
      group.add(plate, top);
      topMeshes.push(top);
    }

    const letter = makeLetter(key.name, Boolean(key.black));
    if (letter) {
      group.add(letter.mesh);
      letterMeshes.push(letter);
    }

    keyStates.set(key.name, state);

    keybed.add(group);
  }

  keybed.add(shadowLayer);

  // Caps close the keybed like a box, outside it (never over the first key).
  // Without them the outer keys end flush with the frame, so the crop reads as
  // a detail of a longer keyboard.
  if (P.caps) {
    const capWidth = 0.45;
    const capTop = P.thickness / 2 + 0.02;
    const capBottom = -P.thickness / 2 - 0.28;
    const capGeo = new THREE.BoxGeometry(
      capWidth,
      capTop - capBottom,
      P.depth + 0.02
    );
    for (const x of [-capWidth / 2, count + capWidth / 2]) {
      const cap = new THREE.Mesh(capGeo, inkMaterial);
      cap.position.set(x, (capTop + capBottom) / 2, -P.depth / 2 + 0.01);
      keybed.add(cap);
    }
  }

  scene.add(keybed);
  currentKeys = count;

  sizeScene();
}

function tanExtents() {
  const half = P.thickness / 2;
  // The caps only frame the keybed when there is no crop: with a crop the frame
  // sits inside the first and last key, so the caps fall out of view anyway.
  const cap = P.caps && P.bleed === 0 ? 0.45 : 0;
  const box = new THREE.Box3(
    new THREE.Vector3(P.bleed - cap, -half - 0.17, -P.depth - 0.02),
    new THREE.Vector3(currentKeys - P.bleed + cap, half + P.blackHeight + 0.05, 0.02)
  );

  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;

  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const point = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        const u = point.x / -point.z;
        const v = point.y / -point.z;
        uMin = Math.min(uMin, u);
        uMax = Math.max(uMax, u);
        vMin = Math.min(vMin, v);
        vMax = Math.max(vMax, v);
      }
    }
  }

  return { uMin, uMax, vMin, vMax };
}

function viewDepthOf() {
  const elevation = (P.elevation * Math.PI) / 180;
  return (P.thickness + 0.2) * Math.sin(elevation) + P.depth * Math.cos(elevation);
}

// Camera distance that yields the requested horizontal field of view across the
// visible keybed (the frame is cropped by P.bleed on each side).
function distanceFor(fov) {
  const visible = Math.max(1, currentKeys - 2 * P.bleed);
  return Math.max(5, visible / 2 / Math.tan((fov * Math.PI) / 360));
}

function keystoneOf(fov) {
  const distance = distanceFor(fov);
  const viewDepth = viewDepthOf();
  return viewDepth / (distance + viewDepth / 2);
}

function aimCamera() {
  const elevation = (P.elevation * Math.PI) / 180;
  const distance = distanceFor(P.fov);

  const centerX = currentKeys / 2;
  camera.position.set(
    centerX,
    Math.sin(elevation) * distance,
    -P.depth / 2 + Math.cos(elevation) * distance
  );
  camera.lookAt(centerX, 0, -P.depth / 2);
  camera.updateMatrixWorld(true);
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.near = Math.max(0.5, distance * 0.2);
  camera.far = distance + 60;
}

function sizeScene() {
  if (!renderer || !camera || !currentKeys) return;

  aimCamera();
  const { uMin, uMax, vMin, vMax } = tanExtents();
  const aspect = (uMax - uMin) / (vMax - vMin);
  container.style.setProperty("--keys-aspect", String(aspect));

  const width = container.clientWidth;
  const height = container.clientHeight;
  if (!width || !height) return;

  renderer.setSize(width, height, false);

  // The frame spans the caps too, so the white-key width is measured against
  // that whole span, not just the keybed.
  const caps = P.caps && P.bleed === 0 ? 0.9 : 0;
  const span = currentKeys + caps - 2 * P.bleed;
  const whitePx = width / Math.max(1, span);
  const metrics = document.getElementById("metrics");
  if (metrics) {
    metrics.textContent =
      `${whitePx.toFixed(1)} px/blanca · ${Math.round(whitePx * currentKeys)} px keybed · ` +
      `aspecto ${aspect.toFixed(2)} · ${currentKeys} blancas`;
  }

  const target = width / height;
  let tanX = (uMax - uMin) / 2;
  let tanY = (vMax - vMin) / 2;
  if (tanX / tanY > target) tanY = tanX / target;
  else tanX = tanY * target;

  const uCenter = (uMin + uMax) / 2;
  const vCenter = (vMin + vMax) / 2;
  const { near, far } = camera;

  camera.projectionMatrix.makePerspective(
    (uCenter - tanX) * near,
    (uCenter + tanX) * near,
    (vCenter + tanY) * near,
    (vCenter - tanY) * near,
    near,
    far
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  sizeLetters();
  window.__toon = { camera, P, keys: currentKeys, extents: { uMin, uMax, vMin, vMax } };
  dirty = true;
}

function layout(force) {
  const width = container.clientWidth;
  if (!width) return;
  P.start = Math.min(P.start, maxStart(P.keys));
  const count = Math.min(P.keys, MAX_WHITES - P.start);
  if (force || count !== keys || builtStart !== P.start) {
    keys = count;
    builtStart = P.start;
    build(count);
  } else {
    sizeScene();
  }
  updateRange();
}

// --- range ----------------------------------------------------------------

function rangeText() {
  const first = WHITE_KEYS[P.start] || WHITE_KEYS[0];
  const last = WHITE_KEYS[Math.min(P.start + keys - 1, MAX_WHITES - 1)] || first;
  return `${first} – ${last} · ${keys} teclas`;
}

function updateRange() {
  const out = document.getElementById("range-value");
  if (out) out.textContent = rangeText();

  const limit = maxStart(keys || P.keys);
  const down = document.getElementById("oct-down");
  const up = document.getElementById("oct-up");
  if (down) down.disabled = P.start <= 0;
  if (up) up.disabled = P.start >= limit;

  for (const chip of document.querySelectorAll("[data-octaves]")) {
    const whites = Number(chip.dataset.octaves) * 7;
    chip.classList.toggle("is-active", whites === keys);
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

// --- pointer --------------------------------------------------------------

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function keyAtPoint(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(topMeshes, false);
  return hits.length ? hits[0].object.userData.key : null;
}

function setTarget(name) {
  const state = keyStates.get(name);
  if (!state) return;
  state.target = held.has(name) ? 1 : hover === name ? 0.12 : 0;
}

function setHover(name) {
  if (hover === name) return;
  const old = hover;
  hover = name;
  if (old) setTarget(old);
  if (name) setTarget(name);
}

function press(name) {
  if (held.has(name)) return;
  held.add(name);
  setTarget(name);
  startNote(name);
}

function unpress(name) {
  if (!held.delete(name)) return;
  setTarget(name);
  stopNote(name);
}

function onDown(event) {
  const name = keyAtPoint(event);
  if (!name) return;
  event.preventDefault();
  press(name);
  setHover(name);
  event.target.setPointerCapture?.(event.pointerId);
}

function onMove(event) {
  if (event.pointerType !== "mouse") return;
  const name = keyAtPoint(event);
  setHover(name);
}

function onUp(event) {
  const name = keyAtPoint(event);
  for (const key of [...held]) {
    if (key !== name) unpress(key);
  }
  if (name) unpress(name);
}

function onLeave() {
  for (const key of [...held]) unpress(key);
  setHover(null);
  lettersOn = false;
}

// --- computer keyboard ----------------------------------------------------

// Same MAX layout as the site: whites on 1-0, Q-P, A-L, Z-M from C2, Shift for
// the black above (E and B have no sharp). Codes are physical positions, so the
// mapping survives a Latin American layout.
const SEMITONE_BY_CODE = new Map(TYPED_WHITE.map(([code, semitone]) => [code, semitone]));
const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NOTE_NAMES = Array.from(
  { length: 61 },
  (_, i) => NAMES[i % 12] + (2 + Math.floor(i / 12))
);
const SHARPABLE = new Set([0, 2, 5, 7, 9]);

const typed = new Map();

function typingTarget() {
  const el = document.activeElement;
  if (!el || !el.closest) return false;
  if (el.isContentEditable) return true;
  const field = el.closest("textarea, select, input");
  if (!field) return false;
  // The panel is all sliders and swatches: those never take letters, so the
  // keyboard keeps playing after you drag a control.
  if (field.tagName !== "INPUT") return true;
  return !["range", "checkbox", "color", "radio", "button", "submit"].includes(field.type);
}

function releaseTyped() {
  for (const name of typed.values()) unpress(name);
  typed.clear();
}

function onKeyDown(event) {
  if (event.repeat || event.isComposing) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (typingTarget()) return;

  const white = SEMITONE_BY_CODE.get(event.code);
  if (white === undefined) return;
  // Capture phase: preventDefault() must land before Firefox opens quick-find.
  event.preventDefault();

  const semitone = event.shiftKey && SHARPABLE.has(white % 12) ? white + 1 : white;
  const name = NOTE_NAMES[semitone];
  if (!name || !keyStates.has(name) || typed.has(event.code)) return;

  typed.set(event.code, name);
  press(name);
}

function onKeyUp(event) {
  const name = typed.get(event.code);
  if (!name) return;
  typed.delete(event.code);
  unpress(name);
}

function watchKeyboard() {
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", releaseTyped);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseTyped();
  });
}

// --- frame ----------------------------------------------------------------

let lastFrame = performance.now();
let frameAvg = 0;
let lastMove = 0;
let fpsSince = performance.now();

function animate(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  let moving = false;
  for (const state of keyStates.values()) {
    // Held keys keep the hover colour too: a 1.37° dip is not enough feedback
    // for a note played from the computer keyboard.
    const hoverTarget = state.name === hover || held.has(state.name) ? 1 : 0;
    const hoverDiff = hoverTarget - state.h;
    if (Math.abs(hoverDiff) > 0.002) {
      state.h = REDUCE_MOTION
        ? hoverTarget
        : state.h + hoverDiff * Math.min(1, dt * 18);
      state.top.color.copy(state.baseTop).lerp(state.hoverTop, state.h);
      state.side.color.copy(state.baseSide).lerp(state.hoverSide, state.h);
      moving = true;
    }

    if (REDUCE_MOTION) {
      if (state.p !== state.target) {
        state.p = state.target;
        state.group.rotation.x = state.p * state.angle;
        moving = true;
      }
      continue;
    }
    const diff = state.target - state.p;
    if (Math.abs(diff) > 0.0005 || Math.abs(state.v) > 0.0005) {
      state.v += (diff * 260 - state.v * 26) * dt;
      state.p = Math.min(1.1, Math.max(-0.06, state.p + state.v * dt));
      state.group.rotation.x = state.p * state.angle;
      moving = true;
    }
  }

  const lettersTarget = lettersOn || lettersAlways ? 1 : 0;
  if (Math.abs(lettersAlpha - lettersTarget) > 0.002) {
    lettersAlpha = REDUCE_MOTION
      ? lettersTarget
      : lettersAlpha + (lettersTarget - lettersAlpha) * Math.min(1, dt * 14);
    for (const letter of letterMeshes) {
      letter.material.opacity = lettersAlpha;
      letter.mesh.visible = lettersAlpha > 0.01;
    }
    moving = true;
  }

  if (moving || dirty) {
    renderer.render(scene, camera);
    dirty = false;
  }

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

  requestAnimationFrame(animate);
}

// --- controls -------------------------------------------------------------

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

const DEFAULTS = {
  elevation: 28,
  fov: 34,
  bleed: 0,
  count: 21,
  depth: 6,
  thickness: 0.7,
  "black-height": 0.55,
  "black-width": 0.56,
  "black-depth": 0.58,
  ink: 0.065,
  bevel: 0.022,
  radius: 0.05,
  press: 1.37,
  letter: 0.42,
  "spill-x": 116,
  "spill-y": 72,
  "color-white-top": "#f7ead3",
  "color-white-side": "#dcc49c",
  "color-black-top": "#352b26",
  "color-black-side": "#16100f",
  "color-ink": "#120d0c",
  "color-shadow": "#d2bd9b",
  shadow: true,
  caps: true,
  letters: false,
  sound: true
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
  comic: {
    bevel: 0.05,
    radius: 0.09,
    ink: 0.08,
    thickness: 0.8,
    "black-width": 0.58,
    press: 1.6
  },
  poster: {
    elevation: 30,
    bleed: 0.35,
    caps: false,
    depth: 6.5,
    thickness: 0.85,
    bevel: 0.03,
    radius: 0.07
  },
  bloque: {
    bevel: 0.008,
    radius: 0.02,
    ink: 0.05,
    thickness: 0.9
  },
  finas: {
    depth: 4.5,
    thickness: 0.6,
    "black-depth": 0.62,
    "black-width": 0.54
  }
};

const SAVED_KEY = "piano-lab:presets";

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
  const values = PRESETS[name] || loadSaved()[name];
  if (!values) return;
  applyInputs(values);
  markPreset(name);
  setCopyStatus(`Preset “${name}” aplicado.`);
}

function renderSaved() {
  const host = document.getElementById("saved-presets");
  if (!host) return;
  host.textContent = "";

  for (const name of Object.keys(loadSaved())) {
    const wrap = document.createElement("span");
    wrap.className = "chip chip--saved";

    const label = document.createElement("button");
    label.type = "button";
    label.className = "chip-label";
    label.dataset.preset = name;
    label.textContent = name;
    label.addEventListener("click", () => applyPreset(name));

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

    wrap.append(label, remove);
    host.append(wrap);
  }

  host.hidden = host.children.length === 0;
}

function savePreset() {
  const input = document.getElementById("preset-name");
  const name = (input ? input.value : "").trim();
  if (!name) {
    setCopyStatus("Pon un nombre al preset antes de guardar.");
    return;
  }
  if (name === "sitio" || PRESETS[name]) {
    setCopyStatus("Ese nombre ya lo usa un preset fijo.");
    return;
  }

  const saved = loadSaved();
  saved[name] = inputValues();
  storeSaved(saved);
  if (input) input.value = "";
  renderSaved();
  markPreset(name);
  setCopyStatus(`Preset “${name}” guardado.`);
}

function hexColor(value) {
  return "#" + value.toString(16).padStart(6, "0");
}

function settingsObject() {
  return {
    elevation: P.elevation,
    fov: P.fov,
    bleed: P.bleed,
    keys: P.keys,
    start: WHITE_KEYS[P.start] || "C2",
    caps: P.caps,
    depth: P.depth,
    thickness: P.thickness,
    blackHeight: P.blackHeight,
    blackWidth: P.blackWidth,
    blackDepth: P.blackDepth,
    ink: P.ink,
    bevel: P.bevel,
    radius: P.radius,
    pressAngle: P.pressAngle,
    letterWidth: P.letterWidth,
    spillX: P.spillX,
    spillY: P.spillY,
    shadow: P.shadow,
    letters: lettersAlways,
    sound: sound.checked,
    colors: {
      whiteTop: hexColor(COLOR.whiteTop),
      whiteSide: hexColor(COLOR.whiteSide),
      blackTop: hexColor(COLOR.blackTop),
      blackSide: hexColor(COLOR.blackSide),
      ink: hexColor(COLOR.ink),
      shadow: hexColor(COLOR.shadow)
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
  if (pre) {
    pre.hidden = false;
    pre.textContent = text;
  }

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
  refreshOutput();
  markPreset("sitio");
  setCopyStatus("Valores del sitio restablecidos.");
}

function start() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);
  container.classList.add("is-3d");

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);

  bindSlider("elevation", (v) => {
    P.elevation = v;
    sizeScene();
  }, (v) => v + "°");

  bindSlider("fov", (v) => {
    P.fov = v;
    sizeScene();
  }, (v) => `${v}° · ${Math.round(keystoneOf(v) * 100)}%`);

  bindSlider("bleed", (v) => {
    P.bleed = v;
    updateCaps();
    sizeScene();
  }, (v) => v.toFixed(2));

  bindSlider("count", (v) => {
    P.keys = v;
    P.start = Math.min(P.start, maxStart(v));
    layout(true);
  }, (v) => v + " teclas");

  bindSlider("depth", (v) => {
    P.depth = v;
    layout(true);
  }, (v) => v.toFixed(1));

  bindSlider("thickness", (v) => {
    P.thickness = v;
    layout(true);
  }, (v) => v.toFixed(2));

  bindSlider("black-height", (v) => {
    P.blackHeight = v;
    layout(true);
  }, (v) => v.toFixed(2));

  bindSlider("black-width", (v) => {
    P.blackWidth = v;
    layout(true);
  }, (v) => v.toFixed(2));

  bindSlider("black-depth", (v) => {
    P.blackDepth = v;
    layout(true);
  }, (v) => v.toFixed(2));

  bindSlider("ink", (v) => {
    P.ink = v;
    layout(true);
  }, (v) => v.toFixed(3));

  bindSlider("bevel", (v) => {
    P.bevel = v;
    layout(true);
  }, (v) => v.toFixed(3));

  bindSlider("radius", (v) => {
    P.radius = v;
    layout(true);
  }, (v) => v.toFixed(3));

  bindSlider("press", (v) => {
    P.pressAngle = v;
    layout(true);
  }, (v) => v.toFixed(2) + "°");

  bindSlider("letter", (v) => {
    P.letterWidth = v;
    sizeLetters();
  }, (v) => v.toFixed(2));

  bindSlider("spill-x", (v) => {
    P.spillX = v;
    document.documentElement.style.setProperty("--spill-x", v + "px");
    sizeScene();
  }, (v) => v + " px");

  bindSlider("spill-y", (v) => {
    P.spillY = v;
    document.documentElement.style.setProperty("--spill-y", v + "px");
  }, (v) => v + " px");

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
  lettersToggle.addEventListener("change", () => {
    lettersAlways = lettersToggle.checked;
    dirty = true;
    refreshOutput();
  });

  const shadowToggle = document.getElementById("shadow");
  P.shadow = shadowToggle.checked;
  shadowToggle.addEventListener("change", () => {
    P.shadow = shadowToggle.checked;
    layout(true);
    refreshOutput();
  });

  sound.addEventListener("change", refreshOutput);

  const capsToggle = document.getElementById("caps");
  if (capsToggle) {
    P.caps = capsToggle.checked;
    capsToggle.addEventListener("change", () => {
      P.caps = capsToggle.checked;
      layout(true);
      refreshOutput();
    });
  }

  const octDown = document.getElementById("oct-down");
  const octUp = document.getElementById("oct-up");
  if (octDown) octDown.addEventListener("click", () => shiftRange(-1));
  if (octUp) octUp.addEventListener("click", () => shiftRange(1));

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

  renderSaved();
  markPreset("sitio");
  watchKeyboard();

  document.getElementById("reset").addEventListener("click", resetSettings);
  document.getElementById("copy").addEventListener("click", copySettings);

  container.addEventListener("pointerdown", onDown);
  container.addEventListener("pointermove", onMove);
  container.addEventListener("pointerup", onUp);
  container.addEventListener("pointerleave", onLeave);
  container.addEventListener("pointerenter", () => {
    lettersOn = true;
  });

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => layout(false));
    observer.observe(container);
  } else {
    window.addEventListener("resize", () => layout(false));
  }

  layout(true);
  lastFrame = performance.now();
  requestAnimationFrame(animate);
  loadSamples();
}

start();
