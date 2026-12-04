// Interactive piano layer over the hero keyboard.
// The keys are procedural ink-block geometry: every white key is a cream block
// sitting on a black plate (the plate's edge is the ink line between keys, its
// bottom the lip under the canto) and every black key is a rounded block on top
// with a contact shadow. A perspective camera with a hand-built asymmetric
// frustum gives the keystone (narrower at the back, wider at the front); the
// keybed is wider than the cover and drops below it, so the canto rests on the
// dark page background. Notes come from a sampled piano (vendor/piano, CC BY
// 4.0) with a Web Audio synth fallback and hover sound. The computer keyboard
// plays every key of the keybed with the Virtual Piano layout (whites on 1-0,
// Q-P, A-L, Z-M; Shift for the blacks), and each key carries a canvas decal
// with its letter. See specs/piano-3d.md.

import * as THREE from "./vendor/three/three.module.min.js";

// --- geometry -------------------------------------------------------------

const PITCH = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

const WHITE_KEYS = [
  "C2", "D2", "E2", "F2", "G2", "A2", "B2",
  "C3", "D3", "E3", "F3", "G3", "A3", "B3",
  "C4", "D4", "E4", "F4", "G4", "A4", "B4",
  "C5", "D5", "E5", "F5", "G5", "A5", "B5"
];

// Black key centre, in white-key units from the left edge of the octave.
const BLACK_CENTER = { C: 0.9, D: 2.05, F: 3.9, G: 4.95, A: 6.05 };
const BLACK_NAME = { C: "Db", D: "Eb", F: "Gb", G: "Ab", A: "Bb" };

const TARGET_KEY_WIDTH = 39;
const MAX_KEYS = 28;
const TOUCH_SLOP = 10;
const HOVER_GAP = 40;

// Everything is measured in white-key widths, so the keybed is `keys` units
// wide and the camera can frame it without knowing the pixel size.
const P = {
  elevation: 58, // degrees above the keybed
  fov: 28, // horizontal field of view: wider fans the keys out (fisheye)
  bleed: 0, // keys cut at each side of the frame
  depth: 4.4, // white key length
  thickness: 0.96, // white key body: the canto
  blackHeight: 0.58,
  blackDepth: 0.62, // fraction of the white key length
  blackWidth: 0.58,
  ink: 0.045, // black line between keys
  bevel: 0.05,
  radius: 0.085, // front rounding of the white key
  pressAngle: 3, // degrees the key dips when played
  letterWidth: 0.44 // label width in white-key units
};

const COLOR = {
  whiteTop: 0xf7ead3,
  whiteSide: 0xdcc49c,
  blackTop: 0x352b26,
  blackSide: 0x16100f,
  ink: 0x120d0c,
  shadow: 0xd2bd9b
};

const HOVER = {
  whiteTop: 0xfff7e8,
  whiteSide: 0xeed9b6,
  blackTop: 0x584840,
  blackSide: 0x2e241f
};

// Computer keyboard: the MAX layout of Virtual Piano / ScreenPiano (the one
// letter sheets are written for). White keys run 1-0, Q-P, A-L, Z-M from C2 to
// C7; Shift plays the black key above (E and B have no sharp). The keybed stops
// at B5, so only the first 28 whites are reachable. Physical `code`s are used so
// the letters stay put on a Latin American keyboard; the mapping avoids
// punctuation there (`;` is `ñ`).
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
const TYPED_WHITE_SEMITONE = new Map(TYPED_WHITE);
const TYPED_SHARP = new Set([0, 2, 5, 7, 9]);

const REDUCE_MOTION =
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function midiOf(name) {
  return (Number(name.slice(-1)) + 1) * 12 + PITCH[name.replace(/\d/g, "")];
}

const TYPED_BASE = midiOf(WHITE_KEYS[0]);

// Rounded rectangle in plan view: y = 0 is the front of the key, y = depth the
// hinge at the back.
function keyShape(width, depth, rFront, rBack) {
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

// ExtrudeGeometry groups the caps apart from the walls, so two flat materials
// are enough for the two-tone look: the top face and everything else.
function topSideMaterials(top, side) {
  return [
    new THREE.MeshBasicMaterial({ color: top }),
    new THREE.MeshBasicMaterial({ color: side })
  ];
}

function whiteLayout(count) {
  const layout = [];
  for (let i = 0; i < count; i++) {
    const name = WHITE_KEYS[i];
    const letter = name.replace(/\d/g, "");
    layout.push({ name, x: i + 0.5 });

    const center = BLACK_CENTER[letter];
    if (center === undefined) continue;
    const x = Math.floor(i / 7) * 7 + center;
    if (x + P.blackWidth / 2 > count) continue;
    layout.push({ name: BLACK_NAME[letter] + name.slice(-1), black: true, x });
  }
  return layout;
}

// --- sound: synthesised ----------------------------------------------------

const HOVER_LEVEL = 0.06;
const HOVER_LENGTH = 0.55;
const MIN_VELOCITY = 0.07;
const MAX_VELOCITY = 0.26;
const TYPED_VELOCITY = MAX_VELOCITY * 0.8;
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

function audioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) {
    try {
      // The sampler keeps one shared context (vendor/piano/piano.js). Reuse it
      // so the synth bus and the sampled voices can connect to each other.
      audio = window.Piano ? new window.Piano.Instrument()._getContext() : new Ctor();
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

// --- sound: sampled --------------------------------------------------------
// Three instruments on the same keyboard: the sampled Yamaha CF-3 (the hero's
// own sound), a sampled Rhodes and a sampled Hammond. Each one loads on first
// use; the Web Audio synth is only a fallback for the piano while it loads.

const SOUNDS = {
  piano: {
    label: "Yamaha CF-3",
    audio: "vendor/piano/piano.mp3",
    zones: "vendor/piano/piano.json",
    extendTop: 96
  },
  rhodes: {
    label: "Rhodes",
    audio: "vendor/samples/rhodes.mp3",
    zones: "vendor/samples/rhodes.json"
  },
  hammond: {
    label: "Hammond",
    audio: "vendor/samples/hammond.mp3",
    zones: "vendor/samples/hammond.json"
  }
};

const sounds = new Map();
let currentSound = "piano";

function ensureSound(name) {
  const definition = SOUNDS[name];
  if (!definition) return null;

  let entry = sounds.get(name);
  if (entry) {
    if (entry.ready || entry.loading || entry.failed) return entry;
  } else {
    entry = { instrument: null, zonePreset: null, ready: false, failed: false, loading: false };
    sounds.set(name, entry);
  }

  if (!window.Piano) {
    entry.failed = true;
    updateMusicUI();
    return entry;
  }

  entry.loading = true;
  const instrument = new window.Piano.Instrument();
  entry.instrument = instrument;

  instrument.loadAudioFile(definition.audio, (error) => {
    if (error) {
      entry.failed = true;
      entry.loading = false;
      onSoundLoaded(name);
      return;
    }

    fetch(definition.zones)
      .then((res) => res.json())
      .then((preset) => {
        if (definition.extendTop) {
          const last = preset.zones[preset.zones.length - 1];
          last[2] = Math.max(last[2], definition.extendTop);
        }
        instrument.loadPreset(preset);
        entry.zonePreset = preset;
        entry.ready = true;
        entry.loading = false;
        onSoundLoaded(name);
      })
      .catch(() => {
        entry.failed = true;
        entry.loading = false;
        onSoundLoaded(name);
      });
  });

  updateMusicUI();
  return entry;
}

function isSoundReady(name) {
  return Boolean(sounds.get(name)?.ready);
}

function onSoundLoaded(name) {
  updateMusicUI();
  if (name !== currentSound) return;

  const entry = sounds.get(name);
  const pending = music.pending;
  if (!entry?.ready || !pending) {
    music.pending = "";
    music.pendingOffset = 0;
    updateMusicUI();
    return;
  }

  const select = document.getElementById("music-track");
  if (!select || select.value !== pending) {
    music.pending = "";
    music.pendingOffset = 0;
    updateMusicUI();
    return;
  }

  const offset = music.pendingOffset;
  music.pending = "";
  music.pendingOffset = 0;
  playMusic(pending, offset);
}

function sampleNoteOn(midi, velocity) {
  const entry = sounds.get(currentSound);
  if (!entry?.ready || !entry.instrument) return false;
  try {
    const ctx = entry.instrument._getContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    entry.instrument.start(midi, Math.round((velocity / MAX_VELOCITY) * 127));
    return true;
  } catch (e) {
    return false;
  }
}

function sampleNoteOff(midi) {
  const entry = sounds.get(currentSound);
  if (!entry?.ready || !entry.instrument) return;
  try {
    entry.instrument.stop(midi);
  } catch (e) {
    // Audio is an enhancement.
  }
}

const noteEngine = new Map();
const tapTimers = new Map();

function playNote(midi, velocity) {
  stopNote(midi);
  if (sampleNoteOn(midi, velocity)) {
    noteEngine.set(midi, "samples");
  } else if (currentSound === "piano") {
    // Only the piano has a synth fallback; Rhodes and Hammond stay silent
    // until their sprites load.
    synthNoteOn(midi, velocity);
    noteEngine.set(midi, "synth");
  }
}

function stopNote(midi) {
  const timer = tapTimers.get(midi);
  if (timer) {
    clearTimeout(timer);
    tapTimers.delete(midi);
  }
  const engine = noteEngine.get(midi);
  if (!engine) return;
  noteEngine.delete(midi);
  if (engine === "samples") sampleNoteOff(midi);
  else synthNoteOff(midi);
}

function silence() {
  for (const midi of [...noteEngine.keys()]) stopNote(midi);
  for (const midi of [...tapTimers.keys()]) stopNote(midi);
}

function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  for (const entry of sounds.values()) {
    if (!entry.instrument) continue;
    try {
      const soundCtx = entry.instrument._getContext();
      if (soundCtx.state === "suspended") soundCtx.resume().catch(() => {});
    } catch (e) {
      // Audio is an enhancement.
    }
  }
}

// --- background music ------------------------------------------------------
// Public-domain pieces (see vendor/tracks.js) played through the selected
// sampler on a second Performer, so stopping the music never cuts a note played
// on the keyboard. The sequences are lazy: 65 KB only load when the visitor
// picks a piece or presses play.

const music = {
  instrument: null,
  instrumentSound: "",
  gain: null,
  track: "",
  pending: "",
  pendingOffset: 0,
  playing: false,
  startTime: 0,
  loopAt: 0,
  starts: [],
  ends: [],
  startIndex: 0,
  endIndex: 0
};

// Keys held by the music, counted so overlapping notes on the same key don't
// release it early. setKeyTarget is wired to the scene's setTarget in start().
const musicHeld = new Map();
const keyByMidi = new Map();
let setKeyTarget = () => {};

let TRACKS = null;
let tracksPromise = null;

function ensureTracks() {
  if (TRACKS) return Promise.resolve(TRACKS);
  if (!tracksPromise) {
    tracksPromise = import("./vendor/tracks.js")
      .then((module) => {
        TRACKS = module.TRACKS;
        return TRACKS;
      })
      .catch(() => null);
  }
  return tracksPromise;
}

function pressVisual(name) {
  const count = musicHeld.get(name) || 0;
  musicHeld.set(name, count + 1);
  if (count === 0) setKeyTarget(name);
}

function releaseVisual(name) {
  const count = musicHeld.get(name) || 0;
  if (count <= 1) {
    musicHeld.delete(name);
    setKeyTarget(name);
  } else {
    musicHeld.set(name, count - 1);
  }
}

function musicOutput() {
  const ctx = audioContext();
  if (!ctx) return null;
  if (!music.gain) {
    music.gain = ctx.createGain();
    music.gain.gain.value = 0.0001;
    music.gain.connect(mixer(ctx).dry);
  }
  return ctx;
}

function ensureMusicInstrument() {
  const entry = sounds.get(currentSound);
  if (!entry?.ready || !window.Piano) return null;
  if (music.instrument && music.instrumentSound === currentSound) return music.instrument;

  // Reuse the selected sound's decoded buffer instead of decoding the MP3
  // twice: the background instrument needs its own Performer.
  const instrument = new window.Piano.Instrument();
  instrument._buffer = entry.instrument._buffer;
  instrument._masterOffset = entry.instrument._masterOffset;
  instrument.loadPreset(entry.zonePreset);
  instrument.destination = music.gain;
  music.instrument = instrument;
  music.instrumentSound = currentSound;
  return instrument;
}

function buildSequence(track, offset = 0) {
  if (!offset && track.sequence) return track.sequence;
  if (!window.Piano) return null;
  const sequence = new window.Piano.Sequence();
  for (const [midi, velocity, start, duration] of track.notes) {
    if (start < offset) continue;
    sequence.addNote(midi, velocity, start - offset, duration);
  }
  if (!offset) track.sequence = sequence;
  return sequence;
}

// Where the piece is right now, so switching the sampler can pick it up there
// instead of jumping back to the first bar.
function musicOffset(track) {
  if (!music.playing || !audio || !music.startTime || !track.duration) return 0;
  const elapsed = (audio.currentTime - music.startTime) % track.duration;
  return elapsed > track.duration - 2 ? 0 : Math.max(0, elapsed);
}

function prepareVisualEvents(track, offset = 0) {
  music.starts = [];
  music.ends = [];
  for (const [midi, , start, duration] of track.notes) {
    if (start < offset) continue;
    const name = keyByMidi.get(midi);
    if (!name) continue;
    music.starts.push({ time: start - offset, name });
    music.ends.push({ time: start - offset + duration, name });
  }
  music.starts.sort((a, b) => a.time - b.time);
  music.ends.sort((a, b) => a.time - b.time);
  music.startIndex = 0;
  music.endIndex = 0;
}

// Driven by the frame loop, so the key dips follow the AudioContext clock
// instead of drifting timers.
function updateMusicVisuals() {
  if (!music.playing || !audio) return;
  const elapsed = audio.currentTime - music.startTime;

  while (
    music.startIndex < music.starts.length &&
    music.starts[music.startIndex].time <= elapsed
  ) {
    pressVisual(music.starts[music.startIndex].name);
    music.startIndex++;
  }
  while (
    music.endIndex < music.ends.length &&
    music.ends[music.endIndex].time <= elapsed
  ) {
    releaseVisual(music.ends[music.endIndex].name);
    music.endIndex++;
  }

  if (elapsed >= music.loopAt) {
    const track = TRACKS && TRACKS[music.track];
    if (track) startIteration(track);
  }
}

function startIteration(track, offset = 0) {
  const instrument = ensureMusicInstrument();
  if (!instrument) return;
  const sequence = buildSequence(track, offset);
  if (!sequence) return;

  // Reset the previous iteration's visual state and voices; the loop boundary
  // is a natural place to release the last chord.
  for (const name of [...musicHeld.keys()]) {
    musicHeld.delete(name);
    setKeyTarget(name);
  }

  try {
    instrument.stop();
  } catch (e) {
    // Already released.
  }
  instrument.start(sequence);
  music.startTime = audio.currentTime;
  music.loopAt = offset ? track.duration - offset : track.duration;
  prepareVisualEvents(track, offset);
}

function playMusic(id, offset = 0) {
  const track = TRACKS && TRACKS[id];
  if (!track || !isSoundReady(currentSound)) return;
  const ctx = musicOutput();
  if (!ctx) return;
  if (ctx.state !== "running") ctx.resume?.().catch?.(() => {});

  music.pending = "";
  music.pendingOffset = 0;
  stopMusic(false);
  music.track = id;
  music.playing = true;

  // A fresh start fades in from silence; swapping the sampler mid-piece keeps
  // the bus where it is, so the old voices release under the new ones.
  const t = ctx.currentTime;
  music.gain.gain.cancelScheduledValues(t);
  if (!offset) music.gain.gain.setValueAtTime(0.0001, t);
  music.gain.gain.exponentialRampToValueAtTime(0.32, t + (offset ? 0.35 : 0.8));

  startIteration(track, offset);
  updateMusicUI();
}

function stopMusic(update = true) {
  music.playing = false;
  music.pending = "";
  music.pendingOffset = 0;
  music.startTime = 0;
  music.loopAt = 0;
  music.starts = [];
  music.ends = [];
  music.startIndex = 0;
  music.endIndex = 0;

  for (const name of [...musicHeld.keys()]) {
    musicHeld.delete(name);
    setKeyTarget(name);
  }

  if (music.instrument) {
    try {
      music.instrument.stop();
    } catch (e) {
      // Already released.
    }
  }
  if (music.gain && audio) {
    const t = audio.currentTime;
    music.gain.gain.cancelScheduledValues(t);
    music.gain.gain.setValueAtTime(Math.max(music.gain.gain.value || 0.0001, 0.0001), t);
    music.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  }

  if (update) updateMusicUI();
}

async function toggleMusic() {
  const select = document.getElementById("music-track");
  if (!select || !select.value) return;
  if (music.playing) {
    stopMusic();
    return;
  }

  const tracks = await ensureTracks();
  if (!tracks || !tracks[select.value]) return;
  if (sounds.get(currentSound)?.failed) return;

  if (!isSoundReady(currentSound)) {
    music.pending = music.pending === select.value ? "" : select.value;
    music.pendingOffset = 0;
    updateMusicUI();
    return;
  }
  playMusic(select.value);
}

// Changing the sampler keeps the music going: the piece picks up where it was
// on the new instrument, or waits for it to load and then starts by itself.
function setInstrument(name) {
  if (!SOUNDS[name]) return;

  const track = music.pending || music.track || "";
  const offset = track && TRACKS && TRACKS[track] ? musicOffset(TRACKS[track]) : 0;
  const keepPlaying = (music.playing || Boolean(music.pending)) && Boolean(track);

  silence();
  music.pending = "";
  music.pendingOffset = 0;
  currentSound = name;
  ensureSound(name);

  if (keepPlaying) {
    music.track = track;
    if (isSoundReady(name)) {
      playMusic(track, offset);
    } else if (!sounds.get(name)?.failed) {
      stopMusic(false);
      music.pending = track;
      music.pendingOffset = offset;
    }
  }

  updateMusicUI();
}

function updateMusicUI() {
  const select = document.getElementById("music-track");
  const button = document.getElementById("music-toggle");
  if (!select || !button) return;
  button.disabled = !select.value || Boolean(sounds.get(currentSound)?.failed);
  button.setAttribute("aria-pressed", String(music.playing));
}

// --- three.js scene --------------------------------------------------------

const container = document.getElementById("cover-keys");

if (container) start();

function start() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let keybed = null;

  const keyStates = new Map();
  const topMeshes = [];

  const typed = new Map();
  const byMidi = new Map();
  const letterMeshes = [];
  const letterCache = new Map();
  const coverTools = document.getElementById("cover-tools");
  const soundPicker = document.getElementById("sound-picker");
  const musicPicker = document.getElementById("music-picker");
  const soundSelect = document.getElementById("sound-select");
  const musicSelect = document.getElementById("music-track");
  const musicToggle = document.getElementById("music-toggle");
  const lettersToggle = document.getElementById("letters-toggle");
  let lettersOn = false;
  let lettersAlpha = 0;
  let keyboardLive = true;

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

  function build(count) {
    resetInteraction();

    if (keybed) {
      scene.remove(keybed);
      keybed.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          for (const material of [].concat(object.material)) material.dispose();
        }
      });
    }

    keyStates.clear();
    topMeshes.length = 0;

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

    for (const key of whiteLayout(count)) {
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
        hoverTop: new THREE.Color(key.black ? HOVER.blackTop : HOVER.whiteTop),
        hoverSide: new THREE.Color(key.black ? HOVER.blackSide : HOVER.whiteSide),
        h: 0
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

      keyStates.set(key.name, state);
      keybed.add(group);
    }

    keybed.add(shadowLayer);

    byMidi.clear();
    keyByMidi.clear();
    for (const name of keyStates.keys()) {
      byMidi.set(midiOf(name), name);
      keyByMidi.set(midiOf(name), name);
    }
    buildLetters();

    scene.add(keybed);
    currentKeys = count;
    sizeScene();
  }

  // --- labels (canvas decals on the key tops) ------------------------------

  // Labels are fixed, so one texture per (colour, text) survives the rebuilds.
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
    const sin = Math.max(0.15, Math.sin((P.elevation * Math.PI) / 180));
    const maxDepth = black ? P.depth * P.blackDepth * 0.55 : P.depth * 0.32;
    mesh.scale.set(P.letterWidth, Math.min(P.letterWidth / sin, maxDepth), 1);
  }

  function sizeLetters() {
    for (const letter of letterMeshes) sizeLetter(letter.mesh, letter.black);
  }

  function addLetter(name, text, black) {
    const state = keyStates.get(name);
    if (!state) return;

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

    state.group.add(mesh);
    letterMeshes.push({ mesh, material, black });
  }

  // One decal per mapped key that is actually on screen.
  function buildLetters() {
    letterMeshes.length = 0;

    for (const [code, semitone] of TYPED_WHITE) {
      const base = code.startsWith("Key") ? code.slice(3) : code.slice(5);
      const white = byMidi.get(TYPED_BASE + semitone);
      if (white) addLetter(white, base, false);

      // Black key: the same physical key with Shift, like the reference chart.
      if (!TYPED_SHARP.has(semitone % 12)) continue;
      const black = byMidi.get(TYPED_BASE + semitone + 1);
      if (black) addLetter(black, `⇧${base}`, true);
    }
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

    if (musicSelect) music.track = musicSelect.value;
    soundSelect?.addEventListener("change", () => setInstrument(soundSelect.value));

    musicSelect?.addEventListener("change", async () => {
      const next = musicSelect.value;
      const wasPlaying = music.playing;
      music.pending = "";
      music.pendingOffset = 0;
      if (!next) {
        if (wasPlaying) stopMusic();
        else updateMusicUI();
        return;
      }
      await ensureTracks();
      if (wasPlaying && isSoundReady(currentSound)) {
        playMusic(next);
      } else {
        if (wasPlaying) stopMusic(false);
        music.track = next;
        updateMusicUI();
      }
    });

    musicToggle?.addEventListener("click", toggleMusic);

    lettersToggle?.addEventListener("click", () => {
      lettersOn = !lettersOn;
      updateTools();
    });

    updateTools();
    updateMusicUI();
  }

  // Projected extents in "tangent" space: u = x / -z, v = y / -z. Fitting the
  // frustum here keeps the keystone exact at any size.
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

  // Camera distance that yields the requested horizontal field of view across
  // the visible keybed (the frame is cropped by P.bleed on each side).
  function distanceFor(fov) {
    const visible = Math.max(1, currentKeys - 2 * P.bleed);
    return Math.max(5, visible / 2 / Math.tan((fov * Math.PI) / 360));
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
    container.style.setProperty("--keys-aspect", String((uMax - uMin) / (vMax - vMin)));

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

    sizeLetters();
    dirty = true;
  }

  function layout(force) {
    const width = container.clientWidth;
    if (!width) return;
    // The keybed is as wide as the viewport and both ends are cut by P.bleed,
    // so the count only has to keep the keys near TARGET_KEY_WIDTH.
    const count = Math.max(
      7,
      Math.min(MAX_KEYS, Math.round(width / TARGET_KEY_WIDTH))
    );
    if (force || count !== currentKeys) {
      build(count);
    } else {
      sizeScene();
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
    const fromFront = hit.uv ? clamp(hit.uv.y / hit.object.userData.depth, 0, 1) : 0.5;
    return {
      name: hit.object.userData.key,
      velocity: MAX_VELOCITY - fromFront * (MAX_VELOCITY - MIN_VELOCITY)
    };
  }

  function setTarget(name) {
    const state = keyStates.get(name);
    if (!state) return;
    state.target = held.has(name) || musicHeld.has(name) ? 1 : currentHover === name ? 0.3 : 0;
  }

  setKeyTarget = setTarget;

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
    typed.clear();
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
      if (tap && key) {
        const midi = midiOf(key.name);
        playNote(midi, key.velocity);
        // A tap has no release gesture: let the sample ring, then damp it.
        tapTimers.set(
          midi,
          setTimeout(() => {
            tapTimers.delete(midi);
            stopNote(midi);
          }, 700)
        );
      }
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
    if (!changed || !key) return;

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

  // --- computer keyboard ---------------------------------------------------

  function typingTarget() {
    const el = document.activeElement;
    return Boolean(
      el && el.closest && el.closest("input, textarea, select, [contenteditable]")
    );
  }

  function releaseTyped() {
    for (const name of typed.values()) unpress(name);
    typed.clear();
  }

  function onKeyDown(event) {
    if (event.repeat || event.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!keyboardLive) return;

    const white = TYPED_WHITE_SEMITONE.get(event.code);
    if (white === undefined) return;
    if (document.querySelector("dialog[open]")) return;
    if (typingTarget()) return;

    // Swallow the mapped keys even when the note is not rendered (a narrow
    // keybed), so Firefox never opens quick-find on a letter.
    event.preventDefault();

    const semitone =
      event.shiftKey && TYPED_SHARP.has(white % 12) ? white + 1 : white;
    const name = byMidi.get(TYPED_BASE + semitone);
    if (!name || typed.has(event.code)) return;

    typed.set(event.code, name);
    unlockAudio();
    press(name, TYPED_VELOCITY);
  }

  function onKeyUp(event) {
    const name = typed.get(event.code);
    if (!name) return;
    typed.delete(event.code);
    unpress(name);
  }

  function watchKeyboard() {
    // Capture phase: preventDefault() must land before Firefox decides to open
    // its quick-find bar on a bare letter.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", releaseTyped);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) releaseTyped();
    });

    // The letters only listen while the keybed is on screen, plus half a
    // viewport below it: on a short window the keys load just under the fold,
    // and scrolling past them (Contents, the form) turns the mapping off.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        ([entry]) => {
          keyboardLive = entry.isIntersecting;
        },
        { rootMargin: "0px 0px 50% 0px" }
      ).observe(container);
    }
  }

  // --- frame loop ----------------------------------------------------------

  function animate(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    updateMusicVisuals();

    let active = false;
    for (const state of keyStates.values()) {
      // Held keys keep the hover colour too: the press dip alone is not enough
      // feedback for a note played from the computer keyboard.
      const hoverTarget = state.name === currentHover || held.has(state.name) ? 1 : 0;
      const hoverDiff = hoverTarget - state.h;
      if (Math.abs(hoverDiff) > 0.002) {
        state.h = REDUCE_MOTION
          ? hoverTarget
          : state.h + hoverDiff * Math.min(1, dt * 18);
        state.top.color.copy(state.baseTop).lerp(state.hoverTop, state.h);
        state.side.color.copy(state.baseSide).lerp(state.hoverSide, state.h);
        active = true;
      }

      if (REDUCE_MOTION) {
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
        state.v += (diff * 240 - state.v * 24) * dt;
        state.p += state.v * dt;
        state.p = clamp(state.p, -0.08, 1.05);
        state.group.rotation.x = state.p * state.angle;
        active = true;
      }
    }

    const lettersTarget = lettersOn ? 1 : 0;
    if (Math.abs(lettersAlpha - lettersTarget) > 0.002) {
      lettersAlpha = REDUCE_MOTION
        ? lettersTarget
        : lettersAlpha + (lettersTarget - lettersAlpha) * Math.min(1, dt * 14);
      for (const letter of letterMeshes) {
        letter.material.opacity = lettersAlpha;
        letter.mesh.visible = lettersAlpha > 0.01;
      }
      active = true;
    }

    if (active || dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }

    requestAnimationFrame(animate);
  }

  // --- init ----------------------------------------------------------------

  function init() {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);
    container.classList.add("is-3d");

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);

    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerleave", onLeave);

    document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
    watchKeyboard();
    bindTools();

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => scheduleLayout(false));
      observer.observe(container);
    } else {
      window.addEventListener("resize", () => scheduleLayout(false));
    }

    scheduleLayout(true);
    requestAnimationFrame(animate);
  }

  init();
  ensureSound(currentSound);
}

// Warm the music sequences when the page is idle: the visitor can press play
// without waiting for the 65 KB of note data.
if ("requestIdleCallback" in window) {
  requestIdleCallback(() => ensureTracks(), { timeout: 4000 });
} else {
  setTimeout(() => ensureTracks(), 2000);
}
