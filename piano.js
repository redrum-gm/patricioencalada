// Interactive piano layer over the hero keyboard.
// The keys are procedural ink-block geometry: every white key is a cream block
// sitting on a black plate (the plate's edge is the ink line between keys, its
// bottom the lip under the canto) and every black key is a rounded block on top
// with a contact shadow. A perspective camera with a hand-built asymmetric
// frustum gives the keystone (narrower at the back, wider at the front); the
// keybed is wider than the cover and drops below it, so the canto rests on the
// dark page background. Notes come from a sampled piano (vendor/piano, CC BY
// 4.0) with a Web Audio synth fallback and hover sound. The computer keyboard
// uses the three-row piano layout of the 3D Piano Player (blacks on the row
// above their whites, no Shift) from C2 to G4; each key carries a canvas decal
// with its key. See specs/piano-3d.md.
//
// This file is the site's entry point: it picks the layout (key count from the
// width), binds the cover's tool row, mounts the fullscreen stage (stage.js)
// and boots the scene. Everything else lives in piano/ and is shared with
// piano-lab/.

import * as THREE from "./vendor/three/three.module.min.js";
import { createConfig, MAX_KEYS, TARGET_KEY_WIDTH, TYPED_VELOCITY } from "./piano/config.js";
import { createAudio, createPianoVoice } from "./piano/audio.js";
import { createMusic } from "./piano/music.js";
import { createScene } from "./piano/scene.js";
import { createStage } from "./stage.js";

const container = document.getElementById("cover-keys");

if (container) start();

function start() {
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    return;
  }

  const config = createConfig();
  const keys = { byMidi: new Map(), target: () => {}, held: new Set() };
  // Only the piano has a synth fallback; Rhodes and Hammond stay silent until
  // their sprites load.
  const audio = createAudio({ voices: { piano: createPianoVoice() } });
  const music = createMusic({
    audio,
    keys,
    loadTracks: () => import("./vendor/tracks.js").then((module) => module.TRACKS)
  });
  const coverTools = document.getElementById("cover-tools");
  const soundPicker = document.getElementById("sound-picker");
  const musicPicker = document.getElementById("music-picker");
  const soundSelect = document.getElementById("sound-select");
  const musicSelect = document.getElementById("music-track");
  const musicToggle = document.getElementById("music-toggle");
  const lettersToggle = document.getElementById("letters-toggle");
  const fullscreenToggle = document.getElementById("fullscreen-toggle");
  let lettersOn = false;
  let frame = 0;

  const stage = createStage({
    stage: document.getElementById("piano-stage"),
    keys: container,
    tools: coverTools,
    toggle: fullscreenToggle,
    onChange: () => scheduleLayout(true)
  });

  const scene = createScene({
    container,
    renderer,
    config,
    audio,
    music,
    keys,
    hooks: { onResize: () => scheduleLayout(false) },
    pointer: { map: stage?.mapPointer },
    keyboard: { observe: container, unlock: audio.unlock, velocity: TYPED_VELOCITY }
  });
  if (!scene) return;
  keys.target = scene.setTarget;

  // The keybed is as wide as the viewport and both ends are cut by P.bleed, so
  // the count only has to keep the keys near TARGET_KEY_WIDTH.
  function layout(force) {
    const width = container.clientWidth;
    if (!width) return;
    const count = Math.max(
      7,
      Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH))
    );
    if (force || count !== scene.count) {
      scene.build(count);
    } else {
      scene.sizeScene();
    }
  }

  function scheduleLayout(force) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => layout(force));
  }

  function updateTools() {
    if (lettersToggle) lettersToggle.setAttribute("aria-pressed", String(lettersOn));
  }

  function bindTools() {
    if (!coverTools) return;
    if (soundPicker) soundPicker.hidden = false;
    if (musicPicker) musicPicker.hidden = false;
    if (musicToggle) musicToggle.hidden = false;
    if (lettersToggle) lettersToggle.hidden = false;
    // Fullscreen is for phones and tablets: a desktop window already has room
    // for the keybed, so the icon stays hidden on a fine pointer.
    if (fullscreenToggle && stage && window.matchMedia("(pointer: coarse)").matches) {
      fullscreenToggle.hidden = false;
    }

    if (musicSelect) music.setTrack(musicSelect.value);
    soundSelect?.addEventListener("change", () => music.setInstrument(soundSelect.value));
    musicSelect?.addEventListener("change", () => music.selectTrack(musicSelect.value));
    musicToggle?.addEventListener("click", () => music.toggle());

    lettersToggle?.addEventListener("click", () => {
      lettersOn = !lettersOn;
      updateTools();
      scene.setLetters(lettersOn);
    });

    updateTools();
    music.updateUI();
  }

  document.addEventListener("pointerdown", audio.unlock, { once: true, capture: true });
  // script.js announces a video in the media viewer; the piece would play over it.
  document.addEventListener("piano:music-pause", () => music.stop());
  bindTools();
  layout(true);
  scene.start();
  audio.ensureSound();

  // Warm the music sequences when the page is idle: the visitor can press play
  // without waiting for the 65 KB of note data.
  if ("requestIdleCallback" in window) {
    requestIdleCallback(() => music.ensureTracks(), { timeout: 4000 });
  } else {
    setTimeout(() => music.ensureTracks(), 2000);
  }
}
