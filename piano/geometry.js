// Geometría del teclado: nombres, formas y el reparto de blancas y negras.
//
// Todo es procedimental y se mide en anchos de tecla blanca, así que estas
// funciones no necesitan DOM ni renderer y se pueden probar en Node.

import * as THREE from "../vendor/three/three.module.min.js";
import { PITCH, WHITE_KEYS, BLACK_CENTER, BLACK_NAME } from "./config.js";

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function midiOf(name) {
  return (Number(name.slice(-1)) + 1) * 12 + PITCH[name.replace(/\d/g, "")];
}

// Rounded rectangle in plan view: y = 0 is the front of the key, y = depth the
// hinge at the back.
export function keyShape(width, depth, rFront, rBack) {
  const x0 = -width / 2;
  const x1 = width / 2;
  const shape = new THREE.Shape();

  shape.moveTo(x0, rFront);
  shape.lineTo(x0, depth - rBack);
  if (rBack) shape.quadraticCurveTo(x0, depth, x0 + rBack, depth);
  shape.lineTo(x1 - rBack, depth);
  if (rBack) shape.quadraticCurveTo(x1, depth, x1, depth - rBack);
  shape.lineTo(x1, rFront);
  if (rFront) shape.quadraticCurveTo(x1, 0, x1 - rFront, 0);
  shape.lineTo(x0 + rFront, 0);
  if (rFront) shape.quadraticCurveTo(x0, 0, x0, rFront);
  shape.closePath();

  return shape;
}

// Extruded block with the shape in plan view. The geometry ends up spanning
// z in [0, depth] with the key's group sitting on the hinge at the back.
export function blockGeometry({ width, depth, height, bevel, rFront, rBack }) {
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

// ExtrudeGeometry groups the caps apart from the walls, so two flat materials
// are enough for the two-tone look: the top face and everything else.
export function topSideMaterials(top, side) {
  return [
    new THREE.MeshBasicMaterial({ color: top }),
    new THREE.MeshBasicMaterial({ color: side })
  ];
}

// Reparto del keybed: `count` blancas desde `start` (en blancas desde C2) y las
// negras que caben enteras. `letter` y `octave` son comodidades para la UI.
export function whiteLayout(count, start = 0, blackWidth = 0.58) {
  const layout = [];
  for (let i = 0; i < count; i++) {
    const name = WHITE_KEYS[start + i];
    if (!name) break;
    const letter = name.replace(/\d/g, "");
    layout.push({ name, letter, x: i + 0.5, octave: Number(name.slice(-1)) });

    const center = BLACK_CENTER[letter];
    if (center === undefined) continue;
    const x = Math.floor(i / 7) * 7 + center;
    if (x + blackWidth / 2 > count) continue;
    layout.push({ name: BLACK_NAME[letter] + name.slice(-1), black: true, x });
  }
  return layout;
}
