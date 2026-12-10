// Letras de las teclas: un canvas por (color, texto) pegado en la tapa.
//
// Los rótulos son fijos, así que la textura se cachea: el laboratorio reconstruye
// la geometría muchas veces y no debe re-renderizar 36 canvases cada vez.

import * as THREE from "../vendor/three/three.module.min.js";
import { TYPED_SEMITONE, TYPED_BASE } from "./config.js";
import { midiOf } from "./geometry.js";

// The comma is a second C3 in the layout; the map keeps the last code for a
// semitone, and Q comes after it, so the label shows Q.
const TYPED_BY_SEMITONE = new Map(TYPED_SEMITONE.map(([code, semitone]) => [semitone, code]));

const CODE_LABEL = {
  Comma: ",",
  BracketLeft: "[",
  Equal: "=",
  BracketRight: "]"
};

function codeLabel(code) {
  if (CODE_LABEL[code]) return CODE_LABEL[code];
  return code.startsWith("Key") ? code.slice(3) : code.slice(5);
}

// La letra que le toca a una tecla, o null si el layout no llega hasta ella.
export function letterText(name) {
  const code = TYPED_BY_SEMITONE.get(midiOf(name) - TYPED_BASE);
  return code ? codeLabel(code) : null;
}

export function createLabels({ renderer, config }) {
  const cache = new Map();

  function letterTexture(text, black) {
    const key = `${black ? "b" : "w"}:${text}`;
    const cached = cache.get(key);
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
    cache.set(key, texture);
    return texture;
  }

  // The key top is seen at P.elevation degrees, so a flat square would look
  // squashed. The plane is stretched along z by 1/sin(elevation) to compensate.
  function sizeLetter(mesh, black) {
    const P = config.P;
    const sin = Math.max(0.15, Math.sin((P.elevation * Math.PI) / 180));
    const maxDepth = black ? P.depth * P.blackDepth * 0.55 : P.depth * 0.32;
    mesh.scale.set(P.letterWidth, Math.min(P.letterWidth / sin, maxDepth), 1);
  }

  function sizeLetters(letterMeshes) {
    for (const letter of letterMeshes) sizeLetter(letter.mesh, letter.black);
  }

  function makeLetter(text, black, alpha) {
    const P = config.P;
    const material = new THREE.MeshBasicMaterial({
      map: letterTexture(text, black),
      transparent: true,
      opacity: alpha,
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
    mesh.visible = alpha > 0.01;
    sizeLetter(mesh, black);

    return { mesh, material, black };
  }

  return { letterTexture, sizeLetter, sizeLetters, makeLetter };
}
