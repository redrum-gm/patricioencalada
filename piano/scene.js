// La escena: keybed, cámara, letras, puntero y bucle de dibujo.
//
// El entry decide el layout (cuántas teclas y desde dónde); la escena solo sabe
// construir lo que le piden y encuadrarlo. `createScene` devuelve el mando que
// los entries usan (`build`, `sizeScene`, `setLetters`, `start`, …) y los objetos
// vivos que el arnés de paridad lee (`keyStates`, `keybed`, `camera`).
//
// Nada de `window`/`document` a nivel de módulo: el renderer y el contenedor
// llegan como argumentos.

import * as THREE from "../vendor/three/three.module.min.js";
import { MIN_VELOCITY, MAX_VELOCITY } from "./config.js";
import { clamp, midiOf, keyShape, blockGeometry, topSideMaterials, whiteLayout } from "./geometry.js";
import { createLabels, letterText } from "./labels.js";
import { createPointer, createKeyboard } from "./input.js";

// Reposo y muelle de la tecla. El sitio y el laboratorio usan valores distintos.
export const DEFAULT_MOTION = {
  hover: 0.3,
  spring: 240,
  damping: 24,
  min: -0.08,
  max: 1.05
};

const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
let reduceMotion = null;

function prefersReducedMotion() {
  if (reduceMotion === null) {
    reduceMotion = Boolean(window.matchMedia?.(REDUCE_MOTION_QUERY)?.matches);
  }
  return reduceMotion;
}

export function createScene({
  container,
  renderer,
  config,
  audio,
  music,
  keys,
  motion = {},
  hooks = {},
  pointer: pointerOptions = {},
  keyboard: keyboardOptions = {}
}) {
  if (!renderer) return null;

  const M = { ...DEFAULT_MOTION, ...motion };
  if (!keys.held) keys.held = new Set();

  let root = null;
  let camera = null;
  let keybed = null;
  let labels = null;
  let currentKeys = 0;
  let dirty = true;
  let lastFrame = performance.now();

  const keyStates = new Map();
  const topMeshes = [];
  const letterMeshes = [];
  const held = new Set();
  const resetters = new Set();
  let hover = null;
  let lettersOn = false;
  let lettersAlpha = 0;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  // --- construcción --------------------------------------------------------

  function resetInteraction() {
    for (const name of [...held]) unpress(name);
    held.clear();
    setHover(null);
    for (const reset of resetters) reset();
  }

  function disposeTree(group) {
    group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        for (const material of [].concat(object.material)) material.dispose();
      }
    });
  }

  function build(count, start = 0) {
    const P = config.P;
    const COLOR = config.COLOR;
    const PRESS = config.PRESS;

    resetInteraction();

    if (keybed) {
      root.remove(keybed);
      disposeTree(keybed);
    }

    keyStates.clear();
    topMeshes.length = 0;
    letterMeshes.length = 0;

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
    const plateGeo = new THREE.BoxGeometry(1.002, P.thickness + lip - 0.01, P.depth - 0.01);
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
    // `P.shadow` solo lo toca el laboratorio: el sitio no lo define y lo quiere.
    shadowLayer.visible = P.shadow !== false;

    for (const key of whiteLayout(count, start, P.blackWidth)) {
      const group = new THREE.Group();
      group.position.set(key.x, 0, -P.depth);

      const mats = topSideMaterials(
        key.black ? COLOR.blackTop : COLOR.whiteTop,
        key.black ? COLOR.blackSide : COLOR.whiteSide
      );
      const state = {
        name: key.name,
        black: Boolean(key.black),
        group,
        target: 0,
        p: 0,
        v: 0,
        angle: (key.black ? P.pressAngle * 0.84 : P.pressAngle) * Math.PI / 180,
        top: mats[0],
        side: mats[1],
        baseTop: new THREE.Color(key.black ? COLOR.blackTop : COLOR.whiteTop),
        baseSide: new THREE.Color(key.black ? COLOR.blackSide : COLOR.whiteSide),
        hoverTop: new THREE.Color(key.black ? config.HOVER.blackTop : config.HOVER.whiteTop),
        hoverSide: new THREE.Color(key.black ? config.HOVER.blackSide : config.HOVER.whiteSide),
        pressTop: new THREE.Color(key.black ? PRESS.blackTop : PRESS.whiteTop),
        pressSide: new THREE.Color(key.black ? PRESS.blackSide : PRESS.whiteSide),
        h: 0,
        press: 0
      };

      if (key.black) {
        group.position.y = P.thickness / 2 + P.blackHeight / 2 + 0.015;
        const top = new THREE.Mesh(blackGeo, mats);
        top.userData.key = key.name;
        top.userData.depth = P.depth * P.blackDepth;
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
        top.userData.depth = P.depth;
        group.add(plate, top);
        topMeshes.push(top);
      }

      // Every key carries a letter plane, even a blank one when the computer
      // layout does not reach that note: the keybed graph stays the same.
      const text = letterText(key.name) || "";
      const letter = labels.makeLetter(text, Boolean(key.black), lettersAlpha);
      state.group.add(letter.mesh);
      letterMeshes.push(letter);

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

    root.add(keybed);

    keys.byMidi.clear();
    for (const name of keyStates.keys()) keys.byMidi.set(midiOf(name), name);
    for (const name of keys.held) setTarget(name);

    currentKeys = count;
    sizeScene();
  }

  // --- cámara --------------------------------------------------------------

  // Projected extents in "tangent" space: u = x / -z, v = y / -z. Fitting the
  // frustum here keeps the keystone exact at any size.
  function tanExtents() {
    const P = config.P;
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

  // Camera distance that yields the requested horizontal field of view across
  // the visible keybed (the frame is cropped by P.bleed on each side).
  function distanceFor(fov) {
    const P = config.P;
    const visible = Math.max(1, currentKeys - 2 * P.bleed);
    return Math.max(5, visible / 2 / Math.tan((fov * Math.PI) / 360));
  }

  function aimCamera() {
    const P = config.P;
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
    const P = config.P;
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

    labels.sizeLetters(letterMeshes);
    dirty = true;

    if (hooks.onMetrics) {
      hooks.onMetrics({
        camera,
        extents: { uMin, uMax, vMin, vMax },
        aspect,
        span,
        whitePx,
        count: currentKeys,
        width,
        height
      });
    }
  }

  // --- estado de las teclas ------------------------------------------------

  function keyAtPoint(event) {
    // The entry may map the event to canvas-local coordinates: the fullscreen
    // stage rotates its canvas, so getBoundingClientRect() would return the
    // axis-aligned box of the rotated element. Without a map (cover, lab) the
    // rect path is unchanged.
    const mapped = pointerOptions.map ? pointerOptions.map(event) : null;
    const rect = mapped || renderer.domElement.getBoundingClientRect();
    const x = mapped ? mapped.x : event.clientX - rect.left;
    const y = mapped ? mapped.y : event.clientY - rect.top;
    pointer.x = (x / rect.width) * 2 - 1;
    pointer.y = -(y / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(topMeshes, false);
    if (!hits.length) return null;

    const hit = hits[0];
    const fromFront = hit.uv ? clamp(hit.uv.y / hit.object.userData.depth, 0, 1) : 0.5;
    return {
      name: hit.object.userData.key,
      velocity: MAX_VELOCITY - fromFront * (MAX_VELOCITY - MIN_VELOCITY)
    };
  }

  function setTarget(name) {
    const state = keyStates.get(name);
    if (!state) return;
    state.target = held.has(name) || keys.held.has(name) ? 1 : hover === name ? M.hover : 0;
  }

  function setHover(name) {
    if (hover === name) return false;
    const old = hover;
    hover = name;
    if (old) setTarget(old);
    if (name) setTarget(name);
    return true;
  }

  function press(name, velocity) {
    if (held.has(name)) return;
    held.add(name);
    setTarget(name);
    audio.playNote(midiOf(name), velocity);
  }

  // `ring` deja la nota sonando después de levantar la tecla: es la cola del tap
  // en touch. Sin `ring` corta con el release real.
  function unpress(name, options) {
    if (!held.delete(name)) return;
    setTarget(name);
    const midi = midiOf(name);
    const ring = options?.ring || 0;
    if (ring > 0) audio.releaseLater(midi, ring);
    else audio.stopNote(midi);
  }

  function setLetters(on) {
    lettersOn = Boolean(on);
    dirty = true;
  }

  function invalidate() {
    dirty = true;
  }

  function onReset(reset) {
    resetters.add(reset);
    return () => resetters.delete(reset);
  }

  // Base -> hover -> pisada. Encadenado a propósito: con `press` en 1 la tecla
  // queda en el tono pisado aunque el puntero siga encima, y al soltarla vuelve
  // al hover o al reposo según dónde esté el mouse.
  function paint(state) {
    state.top.color
      .copy(state.baseTop)
      .lerp(state.hoverTop, state.h)
      .lerp(state.pressTop, state.press);
    state.side.color
      .copy(state.baseSide)
      .lerp(state.hoverSide, state.h)
      .lerp(state.pressSide, state.press);
  }

  // --- bucle ---------------------------------------------------------------

  function animate(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const reduce = prefersReducedMotion();

    music.updateVisuals();

    let active = false;
    for (const state of keyStates.values()) {
      // Dos factores independientes: `h` es el puntero encima y `press` la nota
      // pisada. Una nota sostenida —click, teclado de la computadora o la música,
      // que solo escribe en `keys.held`— se pinta con la paleta pisada, que es la
      // que se lee de un vistazo; el hover queda para el mouse que pasa por arriba.
      const hoverTarget = state.name === hover ? 1 : 0;
      const pressTarget = held.has(state.name) || keys.held.has(state.name) ? 1 : 0;
      const hoverDiff = hoverTarget - state.h;
      const pressDiff = pressTarget - state.press;
      const moving = hoverDiff !== 0 || pressDiff !== 0;
      if (moving && (reduce || Math.abs(hoverDiff) > 0.002 || Math.abs(pressDiff) > 0.002)) {
        if (reduce) {
          state.h = hoverTarget;
          state.press = pressTarget;
        } else {
          const rate = Math.min(1, dt * 18);
          state.h += hoverDiff * rate;
          state.press += pressDiff * rate;
        }
        paint(state);
        active = true;
      }

      if (reduce) {
        if (state.p !== state.target || state.v) {
          state.p = state.target;
          state.v = 0;
          state.group.rotation.x = state.p * state.angle;
          active = true;
        }
        continue;
      }
      const diff = state.target - state.p;
      if (Math.abs(diff) > 0.0005 || Math.abs(state.v) > 0.0005) {
        state.v += (diff * M.spring - state.v * M.damping) * dt;
        state.p += state.v * dt;
        state.p = clamp(state.p, M.min, M.max);
        state.group.rotation.x = state.p * state.angle;
        active = true;
      }
    }

    const lettersTarget = lettersOn ? 1 : 0;
    if (Math.abs(lettersAlpha - lettersTarget) > 0.002) {
      lettersAlpha = reduce
        ? lettersTarget
        : lettersAlpha + (lettersTarget - lettersAlpha) * Math.min(1, dt * 14);
      for (const letter of letterMeshes) {
        letter.material.opacity = lettersAlpha;
        letter.mesh.visible = lettersAlpha > 0.01;
      }
      active = true;
    }

    if (active || dirty) {
      renderer.render(root, camera);
      dirty = false;
    }

    if (hooks.onFrame) hooks.onFrame({ dt, now, moving: active });

    requestAnimationFrame(animate);
  }

  // --- arranque ------------------------------------------------------------

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  container.appendChild(renderer.domElement);
  container.classList.add("is-3d");

  root = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  labels = createLabels({ renderer, config });

  const pointerInput = createPointer({
    scene: {
      keyAtPoint,
      setHover,
      press,
      unpress,
      get held() {
        return held;
      },
      onReset
    },
    onHover: pointerOptions.hoverPluck === false ? null : audio.pluck,
    glide: pointerOptions.glide !== false,
    velocity: pointerOptions.velocity === undefined ? null : pointerOptions.velocity,
    capture: Boolean(pointerOptions.capture),
    releaseAll: Boolean(pointerOptions.releaseAll),
    preventDefault: Boolean(pointerOptions.preventDefault),
    onEnter: pointerOptions.onEnter || null,
    onLeave: pointerOptions.onLeave || null
  });
  pointerInput.attach(container);

  const keyboardInput = createKeyboard({
    scene: { press, unpress, onReset },
    keys,
    velocity: keyboardOptions.velocity,
    unlock: keyboardOptions.unlock || null,
    observe: keyboardOptions.observe || null
  });
  keyboardInput.watch();

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      if (hooks.onResize) hooks.onResize();
    });
    observer.observe(container);
  } else {
    window.addEventListener("resize", () => {
      if (hooks.onResize) hooks.onResize();
    });
  }

  return {
    build,
    sizeScene,
    aimCamera,
    tanExtents,
    distanceFor,
    keyAtPoint,
    setTarget,
    setHover,
    press,
    unpress,
    setLetters,
    invalidate,
    onReset,
    start: () => {
      lastFrame = performance.now();
      requestAnimationFrame(animate);
    },
    keyboard: keyboardInput,
    pointer: pointerInput,
    get camera() {
      return camera;
    },
    get root() {
      return root;
    },
    get keybed() {
      return keybed;
    },
    get count() {
      return currentKeys;
    },
    get held() {
      return held;
    },
    keyStates,
    topMeshes,
    letterMeshes
  };
}
