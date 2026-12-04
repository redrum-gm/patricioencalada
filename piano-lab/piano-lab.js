// Isolated prototype: the hero keyboard as chunky ink-block keys.
// Procedural geometry instead of the raster: each white key is a cream block
// sitting on a black plate, so the plate's edge is the ink line between keys;
// the black keys are rounded blocks on top. Orthographic camera, flat colours
// (no lights), and the keybed is wider than the poster and drops below it.
// Isolated lab: see refs/piano3d/toon.html for the original prototype.
// Deployed as /piano-lab/; see specs/piano-3d.md.

import * as THREE from "../vendor/three/three.module.min.js";
import { TRACKS } from "../vendor/tracks.js";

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
  elevation: 58,
  fov: 28, // horizontal field of view; wide = fisheye fan
  bleed: 0, // keys cut at each side of the frame
  depth: 4.4,
  thickness: 0.96,
  blackHeight: 0.58,
  blackDepth: 0.62,
  blackWidth: 0.58,
  ink: 0.045,
  bevel: 0.05,
  radius: 0.085,
  pressAngle: 3,
  letterWidth: 0.44, // label width in white-key units; the slider drives it
  keys: 28,
  start: 0, // first visible white key, in whites from C2 (always a multiple of 7)
  caps: false, // ink caps at both ends of the keybed
  spillX: 84,
  spillY: 40,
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

// --- sound ---------------------------------------------------------------
// Three presets on the same keyboard: the sampled acoustic piano (a Yamaha
// CF-3, not a Steinway), a sampled Rhodes and a sampled Hammond, with the
// Web Audio synths as fallbacks while a sprite loads or if it fails. The
// background pieces are sequences played through a second sampler that shares
// the selected sound's decoded buffer, so stopping the music never cuts a live
// note.

const SOUNDS = {
  piano: {
    label: "Yamaha CF-3",
    audio: "../vendor/piano/piano.mp3",
    zones: "../vendor/piano/piano.json",
    extendTop: 96
  },
  rhodes: {
    label: "Rhodes",
    audio: "../vendor/samples/rhodes.mp3",
    zones: "../vendor/samples/rhodes.json"
  },
  hammond: {
    label: "Hammond",
    audio: "../vendor/samples/hammond.mp3",
    zones: "../vendor/samples/hammond.json"
  }
};

const audio = {
  ctx: null,
  master: null,
  sound: "piano",
  sounds: new Map(),
  voices: new Map()
};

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
  endIndex: 0,
  held: new Map()
};

const synth = { voices: new Map() };
const rhodes = { voices: new Map() };
const hammond = { voices: new Map() };

function midiFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

let noise = null;

function noiseBuffer() {
  if (noise) return noise;
  const ctx = audio.ctx;
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noise = buffer;
  return buffer;
}

function saturationCurve(amount) {
  const size = 1024;
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount);
  }
  return curve;
}

function initAudio() {
  if (audio.ctx) return audio.ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;

  const ctx = window.Piano ? new window.Piano.Instrument()._getContext() : new Ctor();
  const master = ctx.createGain();
  master.gain.value = 0.9;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 20;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  const musicGain = ctx.createGain();
  musicGain.gain.value = 0.0001;
  musicGain.connect(master);

  audio.ctx = ctx;
  audio.master = master;
  music.gain = musicGain;

  ensureSound("piano");
  updateSoundStatus();
  updateMusicUI();
  return ctx;
}

function ensureSound(name) {
  const definition = SOUNDS[name];
  if (!definition || !audio.ctx || !audio.master) return null;

  let entry = audio.sounds.get(name);
  if (entry) {
    if (entry.ready || entry.loading || entry.failed) return entry;
  } else {
    entry = {
      instrument: null,
      zonePreset: null,
      ready: false,
      failed: false,
      loading: false
    };
    audio.sounds.set(name, entry);
  }

  if (!window.Piano) {
    entry.failed = true;
    updateSoundStatus();
    updateMusicUI();
    return entry;
  }

  entry.loading = true;
  const instrument = new window.Piano.Instrument();
  instrument.destination = audio.master;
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

  updateSoundStatus();
  updateMusicUI();
  return entry;
}

function onSoundLoaded(name) {
  if (name !== audio.sound) return;
  updateSoundStatus();
  updateMusicUI();

  const entry = audio.sounds.get(name);
  const pending = music.pending;
  if (!entry?.ready || !pending) {
    music.pending = "";
    music.pendingOffset = 0;
    updateMusicUI();
    return;
  }

  const select = document.getElementById("music-track");
  if (!select || select.value !== pending || !sound.checked) {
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

function isSoundReady(name) {
  return Boolean(audio.sounds.get(name)?.ready);
}

function updateSoundStatus() {
  if (!status) return;
  const definition = SOUNDS[audio.sound];
  const label = definition ? definition.label : audio.sound;
  const entry = audio.sounds.get(audio.sound);
  if (!entry) status.textContent = `Cargando ${label}…`;
  else if (entry.ready) status.textContent = `${label} listo`;
  else if (entry.failed) status.textContent = `Sin samples de ${label}`;
  else status.textContent = `Cargando ${label}…`;
}

function updateMusicUI() {
  const select = document.getElementById("music-track");
  const button = document.getElementById("music-toggle");
  const hint = document.getElementById("music-status");
  if (!select || !button) return;

  const entry = audio.sounds.get(audio.sound);
  const ready = Boolean(entry?.ready);
  const failed = Boolean(entry?.failed);
  const label = SOUNDS[audio.sound]?.label || audio.sound;
  button.disabled = !select.value || !sound.checked || failed;
  button.setAttribute("aria-pressed", String(music.playing));
  const action = music.playing
    ? "Detener música"
    : !ready && select.value
      ? `Cargando ${label}…`
      : "Reproducir música";
  button.setAttribute("aria-label", action);
  button.setAttribute("title", action);

  if (hint) {
    if (failed) {
      hint.textContent = `Sin samples de ${label}; no hay música de fondo.`;
    } else if (music.pending) {
      hint.textContent = `Preparando ${TRACKS[music.pending]?.label || ""}…`;
    } else if (!ready) {
      hint.textContent = `Música no disponible mientras carga ${label}.`;
    } else if (music.playing) {
      hint.textContent = `Reproduciendo ${TRACKS[music.track]?.label || ""} con ${label}.`;
    } else if (select.value) {
      hint.textContent = `Listo para reproducir ${TRACKS[select.value]?.label || ""}.`;
    } else {
      hint.textContent = "Sin música de fondo.";
    }
  }
}

function setSoundPreset(name) {
  if (!SOUNDS[name]) return;

  // Changing the sampler keeps the music going: the piece picks up where it was
  // on the new instrument, or waits for it to load and then starts by itself.
  const track = music.pending || music.track || "";
  const offset = TRACKS[track] ? musicOffset(TRACKS[track]) : 0;
  const keepPlaying = (music.playing || Boolean(music.pending)) && Boolean(track) && sound.checked;

  music.pending = "";
  music.pendingOffset = 0;
  audio.sound = name;
  const soundSelect = document.getElementById("sound-select");
  if (soundSelect) soundSelect.value = name;
  if (audio.ctx) ensureSound(name);

  if (keepPlaying) {
    music.track = track;
    if (isSoundReady(name)) {
      playMusic(track, offset);
    } else if (!audio.sounds.get(name)?.failed) {
      stopMusic(false);
      music.pending = track;
      music.pendingOffset = offset;
    }
  }

  updateSoundStatus();
  updateMusicUI();
  refreshOutput();
}

function unlockAudio() {
  if (audio.ctx && audio.ctx.state === "suspended") {
    audio.ctx.resume().catch(() => {});
  }
}

function synthStart(midi) {
  const ctx = audio.ctx;
  if (!ctx) return null;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc.frequency.value = midiFrequency(midi);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  synth.voices.set(midi, { osc, gain });
  return { stop: () => synthStop(midi) };
}

function synthStop(midi) {
  const voice = synth.voices.get(midi);
  if (!voice || !audio.ctx) return;
  synth.voices.delete(midi);
  const now = audio.ctx.currentTime;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setTargetAtTime(0.0001, now, 0.08);
  voice.osc.stop(now + 0.4);
}

function rhodesStart(midi, velocity) {
  const ctx = audio.ctx;
  if (!ctx) return null;
  const t = ctx.currentTime;
  const f = midiFrequency(midi);
  const level = velocity / 127;

  const carrier = ctx.createOscillator();
  const modulator = ctx.createOscillator();
  const modGain = ctx.createGain();
  const tineCarrier = ctx.createOscillator();
  const tineMod = ctx.createOscillator();
  const tineModGain = ctx.createGain();
  const tineGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const body = ctx.createGain();
  const output = ctx.createGain();
  const tremolo = ctx.createOscillator();
  const tremoloGain = ctx.createGain();
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const panLfo = ctx.createOscillator();
  const panDepth = ctx.createGain();

  carrier.type = "sine";
  modulator.type = "sine";
  carrier.frequency.value = f;
  modulator.frequency.value = f;
  modGain.gain.setValueAtTime(f * (1.3 + level * 0.9), t);
  modGain.gain.exponentialRampToValueAtTime(f * 0.16, t + 0.9);
  modulator.connect(modGain);
  modGain.connect(carrier.frequency);

  tineCarrier.type = "sine";
  tineMod.type = "sine";
  tineCarrier.frequency.value = f;
  tineMod.frequency.value = f * 14;
  tineModGain.gain.setValueAtTime(f * (0.45 + level * 0.65), t);
  tineModGain.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.08);
  tineMod.connect(tineModGain);
  tineModGain.connect(tineCarrier.frequency);
  tineGain.gain.setValueAtTime(0.12 + level * 0.12, t);
  tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  tineCarrier.connect(tineGain);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(5200, t);
  filter.frequency.exponentialRampToValueAtTime(1400, t + 2.4);
  filter.Q.value = 0.6;

  body.gain.setValueAtTime(0.0001, t);
  body.gain.exponentialRampToValueAtTime(0.13 + level * 0.04, t + 0.006);
  body.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);

  tremolo.type = "sine";
  tremolo.frequency.value = 5.2;
  tremoloGain.gain.value = 0.008;
  tremolo.connect(tremoloGain);
  tremoloGain.connect(output.gain);

  carrier.connect(filter);
  filter.connect(body);
  tineGain.connect(body);
  body.connect(output);
  if (pan) {
    pan.pan.value = Math.max(-0.45, Math.min(0.45, (midi - 60) / 70));
    panLfo.type = "sine";
    panLfo.frequency.value = 5.2;
    panDepth.gain.value = 0.22;
    panLfo.connect(panDepth);
    panDepth.connect(pan.pan);
    panLfo.start(t);
    output.connect(pan);
    pan.connect(audio.master);
  } else {
    output.connect(audio.master);
  }

  const click = ctx.createBufferSource();
  click.buffer = noiseBuffer();
  const clickFilter = ctx.createBiquadFilter();
  clickFilter.type = "bandpass";
  clickFilter.frequency.value = 2800;
  clickFilter.Q.value = 1;
  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.03 + level * 0.04, t);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
  click.connect(clickFilter);
  clickFilter.connect(clickGain);
  clickGain.connect(output);
  click.start(t);
  click.stop(t + 0.05);

  for (const osc of [carrier, modulator, tineCarrier, tineMod, tremolo]) osc.start(t);

  rhodes.voices.set(midi, {
    carrier,
    modulator,
    tineCarrier,
    tineMod,
    tremolo,
    panLfo,
    body,
    tineGain,
    output,
    pan
  });
  return { stop: () => rhodesStop(midi) };
}

function rhodesStop(midi) {
  const voice = rhodes.voices.get(midi);
  if (!voice) return;
  rhodes.voices.delete(midi);
  const t = audio.ctx.currentTime;
  const gain = voice.body.gain;
  try {
    gain.cancelAndHoldAtTime(t);
  } catch (e) {
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(Math.max(gain.value || 0.0001, 0.0001), t);
  }
  gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

  for (const osc of [
    voice.carrier,
    voice.modulator,
    voice.tineCarrier,
    voice.tineMod,
    voice.tremolo,
    voice.panLfo
  ]) {
    try {
      osc.stop(t + 0.3);
    } catch (e) {
      // Already stopped.
    }
  }
  voice.carrier.onended = () => {
    for (const node of [
      voice.carrier,
      voice.modulator,
      voice.tineCarrier,
      voice.tineMod,
      voice.tremolo,
      voice.panLfo,
      voice.body,
      voice.tineGain,
      voice.output,
      voice.pan
    ]) {
      try {
        node?.disconnect();
      } catch (e) {
        // Already disconnected.
      }
    }
  };
}

const DRAWBARS = [
  [0.5, 0.5],
  [1.4988, 0.15],
  [1, 1],
  [2, 0.55],
  [2.9976, 0.25],
  [4, 0.18],
  [5.0409, 0.12],
  [5.9953, 0.1],
  [8, 0.08]
];

function hammondStart(midi) {
  const ctx = audio.ctx;
  if (!ctx) return null;
  const t = ctx.currentTime;
  const f = midiFrequency(midi);
  const mix = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const shaper = ctx.createWaveShaper();
  const output = ctx.createGain();
  const vibrato = ctx.createOscillator();
  const vibratoGain = ctx.createGain();
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const panLfo = ctx.createOscillator();
  const panGain = ctx.createGain();

  mix.gain.value = 0.12;
  filter.type = "lowpass";
  filter.frequency.value = 7500;
  shaper.curve = saturationCurve(1.8);
  shaper.oversample = "2x";
  output.gain.setValueAtTime(0.0001, t);
  output.gain.exponentialRampToValueAtTime(0.9, t + 0.005);

  vibrato.type = "sine";
  vibrato.frequency.value = 6.9;
  vibratoGain.gain.value = 4;
  vibrato.connect(vibratoGain);

  const oscillators = [];
  for (const [ratio, level] of DRAWBARS) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = f * ratio;
    gain.gain.value = level;
    vibratoGain.connect(osc.detune);
    osc.connect(gain);
    gain.connect(mix);
    osc.start(t);
    oscillators.push(osc);
  }

  const click = ctx.createBufferSource();
  click.buffer = noiseBuffer();
  const clickFilter = ctx.createBiquadFilter();
  clickFilter.type = "bandpass";
  clickFilter.frequency.value = 3000;
  clickFilter.Q.value = 0.9;
  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.05, t);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
  click.connect(clickFilter);
  clickFilter.connect(clickGain);
  clickGain.connect(mix);
  click.start(t);
  click.stop(t + 0.03);

  // Real B3 percussion only fires when no other key is held.
  if (hammond.voices.size === 0) {
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = "sine";
    ping.frequency.value = f * 3;
    pingGain.gain.setValueAtTime(0.09, t);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    ping.connect(pingGain);
    pingGain.connect(mix);
    ping.start(t);
    ping.stop(t + 0.35);
  }

  if (pan) {
    panLfo.type = "sine";
    panLfo.frequency.value = 0.8;
    panGain.gain.value = 0.3;
    panLfo.connect(panGain);
    panGain.connect(pan.pan);
    panLfo.start(t);
    output.connect(pan);
    pan.connect(audio.master);
  } else {
    output.connect(audio.master);
  }

  mix.connect(filter);
  filter.connect(shaper);
  shaper.connect(output);
  vibrato.start(t);

  hammond.voices.set(midi, {
    oscillators,
    mix,
    filter,
    shaper,
    output,
    vibrato,
    panLfo,
    pan
  });
  return { stop: () => hammondStop(midi) };
}

function hammondStop(midi) {
  const voice = hammond.voices.get(midi);
  if (!voice) return;
  hammond.voices.delete(midi);
  const t = audio.ctx.currentTime;
  const gain = voice.output.gain;
  try {
    gain.cancelAndHoldAtTime(t);
  } catch (e) {
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(Math.max(gain.value || 0.0001, 0.0001), t);
  }
  gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

  for (const osc of [...voice.oscillators, voice.vibrato, voice.panLfo].filter(Boolean)) {
    try {
      osc.stop(t + 0.16);
    } catch (e) {
      // Already stopped.
    }
  }
  voice.oscillators[0].onended = () => {
    for (const node of [voice.mix, voice.filter, voice.shaper, voice.output, voice.pan]) {
      try {
        node?.disconnect();
      } catch (e) {
        // Already disconnected.
      }
    }
    for (const osc of voice.oscillators) {
      try {
        osc.disconnect();
      } catch (e) {
        // Already disconnected.
      }
    }
  };
}

function stopAllVoices() {
  for (const voice of audio.voices.values()) {
    try {
      voice.stop();
    } catch (e) {
      // Audio is an enhancement.
    }
  }
  audio.voices.clear();
}

// --- background music -----------------------------------------------------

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
  if (!music.playing || !audio.ctx || !music.startTime || !track.duration) return 0;
  const elapsed = (audio.ctx.currentTime - music.startTime) % track.duration;
  return elapsed > track.duration - 2 ? 0 : Math.max(0, elapsed);
}

function ensureMusicInstrument() {
  const entry = audio.sounds.get(audio.sound);
  if (!entry?.ready || !window.Piano) return null;
  if (music.instrument && music.instrumentSound === audio.sound) {
    return music.instrument;
  }

  // Reuse the selected sound's decoded buffer instead of decoding the MP3
  // twice: the background instrument needs its own Performer so stopping it
  // never cuts a note played on the keyboard.
  const instrument = new window.Piano.Instrument();
  instrument._buffer = entry.instrument._buffer;
  instrument._masterOffset = entry.instrument._masterOffset;
  instrument.loadPreset(entry.zonePreset);
  instrument.destination = music.gain;
  music.instrument = instrument;
  music.instrumentSound = audio.sound;
  return instrument;
}

function pressVisual(name) {
  const count = music.held.get(name) || 0;
  music.held.set(name, count + 1);
  if (count === 0) setTarget(name);
}

function releaseVisual(name) {
  const count = music.held.get(name) || 0;
  if (count <= 1) {
    music.held.delete(name);
    setTarget(name);
  } else {
    music.held.set(name, count - 1);
  }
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

// Driven by the animate loop, so the key dips follow the AudioContext clock
// instead of drifting timers.
function updateMusicVisuals() {
  const elapsed = audio.ctx.currentTime - music.startTime;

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

  if (music.playing && elapsed >= music.loopAt) {
    const track = TRACKS[music.track];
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
  for (const name of [...music.held.keys()]) {
    music.held.delete(name);
    setTarget(name);
  }

  try {
    instrument.stop();
  } catch (e) {
    // Already released.
  }
  instrument.start(sequence);
  music.startTime = audio.ctx.currentTime;
  music.loopAt = offset ? track.duration - offset : track.duration;
  prepareVisualEvents(track, offset);
}

function playMusic(id, offset = 0) {
  const track = TRACKS[id];
  if (!track || !sound.checked || !isSoundReady(audio.sound)) return;
  const ctx = initAudio();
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

  for (const name of [...music.held.keys()]) {
    music.held.delete(name);
    setTarget(name);
  }

  if (music.instrument) {
    try {
      music.instrument.stop();
    } catch (e) {
      // Already released.
    }
  }
  if (music.gain && audio.ctx) {
    const t = audio.ctx.currentTime;
    music.gain.gain.cancelScheduledValues(t);
    music.gain.gain.setValueAtTime(Math.max(music.gain.gain.value || 0.0001, 0.0001), t);
    music.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  }

  if (update) updateMusicUI();
}

function toggleMusic() {
  const select = document.getElementById("music-track");
  if (!select) return;
  if (music.playing) {
    stopMusic();
    return;
  }
  if (!select.value) return;

  const entry = audio.sounds.get(audio.sound);
  if (entry?.failed) return;
  if (!isSoundReady(audio.sound)) {
    music.pending = music.pending === select.value ? "" : select.value;
    music.pendingOffset = 0;
    updateMusicUI();
    return;
  }
  playMusic(select.value);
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
  const ctx = initAudio();
  if (!ctx) return;
  if (ctx.state !== "running") ctx.resume?.().catch?.(() => {});

  const midi = midiOf(name);
  const entry = ensureSound(audio.sound);
  let voice = null;

  if (entry?.ready) {
    try {
      entry.instrument.start(midi, 100);
      voice = { stop: () => entry.instrument.stop(midi) };
    } catch (e) {
      voice = null;
    }
  }

  if (!voice) {
    if (audio.sound === "piano") voice = synthStart(midi);
    else if (audio.sound === "rhodes") voice = rhodesStart(midi, 100);
    else if (audio.sound === "hammond") voice = hammondStart(midi);
  }

  if (voice) audio.voices.set(midi, voice);
}

function stopNote(name) {
  const midi = midiOf(name);
  const voice = audio.voices.get(midi);
  if (!voice) return;
  audio.voices.delete(midi);
  try {
    voice.stop();
  } catch (e) {
    // Audio is an enhancement.
  }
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
const keyByMidi = new Map();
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
  keyByMidi.clear();
  for (const name of keyStates.keys()) keyByMidi.set(midiOf(name), name);
  for (const name of music.held.keys()) setTarget(name);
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
  state.target = held.has(name) || music.held.has(name) ? 1 : hover === name ? 0.12 : 0;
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

  if (music.playing) updateMusicVisuals();

  let moving = false;
  for (const state of keyStates.values()) {
    // Held keys keep the hover colour too: the press dip alone is not enough
    // feedback for a note played from the computer keyboard.
    const hoverTarget =
      state.name === hover || held.has(state.name) || music.held.has(state.name) ? 1 : 0;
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
  elevation: 58,
  fov: 28,
  bleed: 0,
  count: 28,
  depth: 4.4,
  thickness: 0.96,
  "black-height": 0.58,
  "black-width": 0.58,
  "black-depth": 0.62,
  ink: 0.045,
  bevel: 0.05,
  radius: 0.085,
  press: 3,
  letter: 0.44,
  "spill-x": 84,
  "spill-y": 40,
  "color-white-top": "#f7ead3",
  "color-white-side": "#dcc49c",
  "color-black-top": "#352b26",
  "color-black-side": "#16100f",
  "color-ink": "#120d0c",
  "color-shadow": "#d2bd9b",
  shadow: true,
  caps: false,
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

// Full input states that live in the lab, not in localStorage: they show up
// first among the saved presets and cannot be deleted. "Comic Piano" is Pato's
// config (the one the site now uses), so a local preset with the same name is
// renamed to "-1", "-2"… by normalizeSaved().
const PINNED_PRESETS = {
  "Comic Piano": {
    start: 0,
    elevation: 58,
    fov: 28,
    bleed: 0,
    count: 28,
    depth: 4.4,
    thickness: 0.96,
    "black-height": 0.58,
    "black-width": 0.58,
    "black-depth": 0.62,
    ink: 0.045,
    bevel: 0.05,
    radius: 0.085,
    press: 3,
    letter: 0.44,
    "spill-x": 84,
    "spill-y": 40,
    "color-white-top": "#f7ead3",
    "color-white-side": "#dcc49c",
    "color-black-top": "#352b26",
    "color-black-side": "#16100f",
    "color-ink": "#120d0c",
    "color-shadow": "#d2bd9b",
    shadow: true,
    caps: false,
    letters: false,
    sound: true
  }
};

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

// The pinned names are canonical, so a local preset that already uses one is
// moved to the next free "-N" and the rename is persisted once.
function normalizeSaved() {
  const saved = loadSaved();
  const taken = new Set([...Object.keys(PINNED_PRESETS), ...Object.keys(saved)]);
  let changed = false;
  const next = {};

  for (const [name, values] of Object.entries(saved)) {
    if (!PINNED_PRESETS[name]) {
      next[name] = values;
      continue;
    }

    let i = 1;
    while (taken.has(`${name}-${i}`)) i++;
    const renamed = `${name}-${i}`;
    taken.add(renamed);
    next[renamed] = values;
    changed = true;
  }

  if (changed) storeSaved(next);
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
  const values = PRESETS[name] || PINNED_PRESETS[name] || loadSaved()[name];
  if (!values) return;
  applyInputs(values);
  markPreset(name);
  setCopyStatus(`Preset “${name}” aplicado.`);
}

function renderSaved() {
  const host = document.getElementById("saved-presets");
  if (!host) return;
  host.textContent = "";

  for (const name of Object.keys(PINNED_PRESETS)) {
    const wrap = document.createElement("span");
    wrap.className = "chip chip--saved chip--pinned";
    wrap.title = "Preset fijo del laboratorio";

    const label = document.createElement("button");
    label.type = "button";
    label.className = "chip-label";
    label.dataset.preset = name;
    label.textContent = name;
    label.addEventListener("click", () => applyPreset(name));

    wrap.append(label);
    host.append(wrap);
  }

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
  let name = (input ? input.value : "").trim();
  if (!name) {
    setCopyStatus("Pon un nombre al preset antes de guardar.");
    return;
  }
  if (name === "sitio" || PRESETS[name]) {
    setCopyStatus("Ese nombre ya lo usa un preset fijo.");
    return;
  }

  const saved = loadSaved();
  if (PINNED_PRESETS[name]) {
    let i = 1;
    while (PINNED_PRESETS[`${name}-${i}`] || saved[`${name}-${i}`]) i++;
    name = `${name}-${i}`;
  }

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
    instrument: audio.sound,
    music: music.track || "none",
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
  setSoundPreset("piano");
  stopMusic();
  const trackSelect = document.getElementById("music-track");
  if (trackSelect) trackSelect.value = "";
  music.track = "";
  updateMusicUI();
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

  const lettersButton = document.getElementById("letters-toggle");

  function updateToolButtons() {
    if (lettersButton) lettersButton.setAttribute("aria-pressed", String(lettersToggle.checked));
  }

  lettersButton?.addEventListener("click", () => {
    lettersToggle.checked = !lettersToggle.checked;
    lettersToggle.dispatchEvent(new Event("change", { bubbles: true }));
  });
  updateToolButtons();

  lettersToggle.addEventListener("change", () => {
    lettersAlways = lettersToggle.checked;
    dirty = true;
    updateToolButtons();
    refreshOutput();
  });

  const shadowToggle = document.getElementById("shadow");
  P.shadow = shadowToggle.checked;
  shadowToggle.addEventListener("change", () => {
    P.shadow = shadowToggle.checked;
    layout(true);
    refreshOutput();
  });

  sound.addEventListener("change", () => {
    if (!sound.checked) {
      music.pending = "";
      music.pendingOffset = 0;
      stopAllVoices();
      stopMusic();
    }
    updateToolButtons();
    updateMusicUI();
    refreshOutput();
  });

  const soundSelect = document.getElementById("sound-select");
  if (soundSelect) {
    soundSelect.addEventListener("change", () => setSoundPreset(soundSelect.value));
  }
  setSoundPreset(audio.sound);

  const musicTrack = document.getElementById("music-track");
  if (musicTrack) {
    music.track = musicTrack.value;
    musicTrack.addEventListener("change", () => {
      const next = musicTrack.value;
      music.pending = "";
      music.pendingOffset = 0;
      if (music.playing && next && isSoundReady(audio.sound)) {
        playMusic(next);
      } else {
        if (music.playing) stopMusic(false);
        music.track = next;
        updateMusicUI();
      }
      refreshOutput();
    });
  }
  document.getElementById("music-toggle")?.addEventListener("click", toggleMusic);
  updateMusicUI();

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

  normalizeSaved();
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
  document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
  window.addEventListener("keydown", unlockAudio, { once: true, capture: true });

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => layout(false));
    observer.observe(container);
  } else {
    window.addEventListener("resize", () => layout(false));
  }

  layout(true);
  lastFrame = performance.now();
  requestAnimationFrame(animate);
  initAudio();
}

start();
