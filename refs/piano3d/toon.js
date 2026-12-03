// Isolated prototype: the hero keyboard as chunky ink-block keys.
// Procedural geometry instead of the raster: each white key is a cream block
// sitting on a black plate, so the plate's edge is the ink line between keys;
// the black keys are rounded blocks on top. Orthographic camera, flat colours
// (no lights), and the keybed is wider than the poster and drops below it.
// Not part of the deployed site. See refs/piano3d/toon.html.

import * as THREE from "../../vendor/three/three.module.min.js";

// --- names ----------------------------------------------------------------

const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

const WHITE_KEYS = [
  "C3", "D3", "E3", "F3", "G3", "A3", "B3", "C4",
  "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5",
  "E5", "F5", "G5", "A5", "B5"
];

// Black key centre, in white-key units from the left edge of the octave.
const BLACK_CENTER = { C: 0.9, D: 2.05, F: 3.9, G: 4.95, A: 6.05 };
const BLACK_NAME = { C: "Db", D: "Eb", F: "Gb", G: "Ab", A: "Bb" };


// --- parameters (driven by the sliders) -----------------------------------

const P = {
  elevation: 28,
  fov: 19, // horizontal field of view; wide = fisheye fan
  bleed: 0.6, // keys cut at each side of the frame
  depth: 6,
  thickness: 0.7,
  blackHeight: 0.55,
  blackDepth: 0.58,
  blackWidth: 0.56,
  ink: 0.065,
  bevel: 0.022,
  keys: 21,
  spillX: 244,
  spillY: 72
};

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
  ink: 0x120d0c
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
  instrument.loadAudioFile("../../vendor/piano/piano.mp3", () => {
    fetch("../../vendor/piano/piano.json")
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
let dirty = true;

const keyStates = new Map();
const topMeshes = [];
const held = new Set();
let hover = null;
let currentKeys = 0;

function whiteLayout(count) {
  const layout = [];
  for (let i = 0; i < count; i++) {
    const name = WHITE_KEYS[i];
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

function build(count) {
  for (const name of [...held]) {
    held.delete(name);
    stopNote(name);
  }
  hover = null;
  keyStates.clear();
  topMeshes.length = 0;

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
    rFront: 0.05,
    rBack: 0.04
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
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0xd2bd9b });
  const shadowLayer = new THREE.Group();
  shadowLayer.position.y = P.thickness / 2 + 0.004;

  for (const key of whiteLayout(count)) {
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
      angle: key.black ? 0.02 : 0.024,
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

    keyStates.set(key.name, state);

    keybed.add(group);
  }

  keybed.add(shadowLayer);

  const capWidth = 0.18;
  const capHeight = P.thickness + 0.16;
  const capGeo = new THREE.BoxGeometry(capWidth, capHeight, P.depth + 0.02);
  for (const x of [capWidth / 2, count - capWidth / 2]) {
    const cap = new THREE.Mesh(capGeo, inkMaterial);
    cap.position.set(x, -0.05, -P.depth / 2 + 0.01);
    keybed.add(cap);
  }

  scene.add(keybed);
  currentKeys = count;

  sizeScene();
}

function tanExtents() {
  const half = P.thickness / 2;
  const box = new THREE.Box3(
    new THREE.Vector3(P.bleed, -half - 0.17, -P.depth - 0.02),
    new THREE.Vector3(currentKeys - P.bleed, half + P.blackHeight + 0.05, 0.02)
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

  window.__toon = { camera, P, keys: currentKeys, extents: { uMin, uMax, vMin, vMax } };
  dirty = true;
}

function layout(force) {
  const width = container.clientWidth;
  if (!width) return;
  const count = Math.min(P.keys, WHITE_KEYS.length);
  if (force || count !== keys) {
    keys = count;
    build(count);
  } else {
    sizeScene();
  }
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
}

// --- frame ----------------------------------------------------------------

let lastFrame = performance.now();

function animate(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  let moving = false;
  for (const state of keyStates.values()) {
    const hoverTarget = state.name === hover ? 1 : 0;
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

  if (moving || dirty) {
    renderer.render(scene, camera);
    dirty = false;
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
  };
  input.addEventListener("input", update);
  update();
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
    sizeScene();
  }, (v) => v.toFixed(2));

  const countSelect = document.getElementById("count");
  countSelect.addEventListener("change", () => {
    P.keys = Number(countSelect.value);
    layout(true);
  });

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

  bindSlider("ink", (v) => {
    P.ink = v;
    layout(true);
  }, (v) => v.toFixed(3));

  bindSlider("spill-x", (v) => {
    P.spillX = v;
    document.documentElement.style.setProperty("--spill-x", v + "px");
    sizeScene();
  }, (v) => v + " px");

  bindSlider("spill-y", (v) => {
    P.spillY = v;
    document.documentElement.style.setProperty("--spill-y", v + "px");
  }, (v) => v + " px");

  container.addEventListener("pointerdown", onDown);
  container.addEventListener("pointermove", onMove);
  container.addEventListener("pointerup", onUp);
  container.addEventListener("pointerleave", onLeave);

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
