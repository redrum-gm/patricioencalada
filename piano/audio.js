// Audio del teclado: voz de piano sintetizada, sampler (piano, Rhodes,
// Hammond), motor de notas y música de fondo.
//
// Las voces de sintetizador se inyectan (`voices`): el sitio pasa solo la voz de
// piano, así que Rhodes y Hammond quedan en silencio hasta que carga su sample
// (es la política del sitio: "Only the piano has a synth fallback"). El
// laboratorio agrega sus propias voces desde `piano-lab/lab-voices.js`.
//
// La voz de piano es siempre la misma (`createPianoVoice`): el lab gana el
// fallback rico del sitio en vez de su triángulo simple.
//
// Nada de `window`/`document` a nivel de módulo: todo se toca dentro de las
// funciones, para que el módulo se pueda importar en Node.

import { HOVER_LEVEL, MAX_VELOCITY, TAP_MS } from "./config.js";
import { clamp } from "./geometry.js";

const HOVER_LENGTH = 0.55;
const ATTACK = 0.006;
const DECAY_TAU = 1.1;
const RELEASE = 0.35;
const MAX_VOICES = 10;
const REVERB_SECONDS = 1.2;
const REVERB_DECAY = 2.6;
const REVERB_MIX = 0.2;

const HARMONICS = [0, 1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.04, 0.025, 0.016];

// Three instruments on the same keyboard: the sampled Yamaha CF-3 (the hero's
// own sound), a sampled Rhodes and a sampled Hammond. Each one loads on first
// use. `audio`/`zones` son relativos al documento; `base` los prefija cuando el
// piano se sirve desde una subcarpeta (`/piano-lab/`).
export const SOUNDS = {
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

// --- contexto y mezcla (una sola por página) -------------------------------

let audio = null;
let bus = null;

export function audioContext() {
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

// El contexto ya creado, sin crearlo: los bucles de dibujo no deben arrancar
// audio por su cuenta.
export function currentTime() {
  return audio ? audio.currentTime : null;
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

// Nodo donde enchufar voces de fuera (el laboratorio): el bus seco del mixer.
export function voiceOutput() {
  const ctx = audioContext();
  return ctx ? mixer(ctx).dry : null;
}

export function frequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function disconnect(node) {
  try {
    node.disconnect();
  } catch (e) {
    // Nothing left to disconnect.
  }
}

// --- voz de piano (síntesis) ----------------------------------------------

const synthVoices = new Map();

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

// Hover: the same voice, short and quiet.
export function pluck(midi, velocity = HOVER_LEVEL) {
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

// La voz de piano que espera `createAudio({ voices })`.
export function createPianoVoice() {
  return {
    start(midi, velocity) {
      synthNoteOn(midi, velocity);
    },
    stop(midi) {
      synthNoteOff(midi);
    }
  };
}

// --- motor de notas + sampler ---------------------------------------------

export function createAudio({ voices = {}, base = "", enabled = () => true } = {}) {
  const sounds = new Map();
  const noteEngine = new Map();
  const tapTimers = new Map();
  const uiListeners = new Set();
  const loadedListeners = new Set();
  let currentSound = "piano";

  function notifyUI() {
    for (const listener of uiListeners) listener();
  }

  function notifyLoaded(name) {
    for (const listener of loadedListeners) listener(name);
  }

  function updateSoundStatus() {
    const el = document.getElementById("status");
    if (!el) return;
    const label = SOUNDS[currentSound]?.label || currentSound;
    const entry = sounds.get(currentSound);
    if (!entry) el.textContent = `Cargando ${label}…`;
    else if (entry.ready) el.textContent = `${label} listo`;
    else if (entry.failed) el.textContent = `Sin samples de ${label}`;
    else el.textContent = `Cargando ${label}…`;
  }

  function ensureSound(name = currentSound) {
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
      updateSoundStatus();
      notifyUI();
      return entry;
    }

    entry.loading = true;
    const instrument = new window.Piano.Instrument();
    entry.instrument = instrument;

    instrument.loadAudioFile(base + definition.audio, (error) => {
      if (error) {
        entry.failed = true;
        entry.loading = false;
        updateSoundStatus();
        notifyLoaded(name);
        return;
      }

      fetch(base + definition.zones)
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
          updateSoundStatus();
          notifyLoaded(name);
        })
        .catch(() => {
          entry.failed = true;
          entry.loading = false;
          updateSoundStatus();
          notifyLoaded(name);
        });
    });

    updateSoundStatus();
    notifyUI();
    return entry;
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

  function playNote(midi, velocity = MAX_VELOCITY) {
    // El laboratorio silencia el teclado con su checkbox; el sitio no tiene mute.
    if (!enabled()) return;
    stopNote(midi);
    if (sampleNoteOn(midi, velocity)) {
      noteEngine.set(midi, { kind: "samples" });
      return;
    }
    // Solo las voces inyectadas suenan como fallback: el sitio no pasa Rhodes
    // ni Hammond, así que esos quedan mudos hasta que carga su sprite.
    const voice = voices[currentSound];
    if (!voice) return;
    try {
      voice.start(midi, velocity);
      noteEngine.set(midi, { kind: "voice", voice });
    } catch (e) {
      // Audio is an enhancement.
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
    if (engine.kind === "samples") sampleNoteOff(midi);
    else {
      try {
        engine.voice.stop(midi);
      } catch (e) {
        // Audio is an enhancement.
      }
    }
  }

  // Toque sin release: suena y se apaga solo.
  function playTap(midi, velocity, delay = TAP_MS) {
    playNote(midi, velocity);
    tapTimers.set(
      midi,
      setTimeout(() => {
        tapTimers.delete(midi);
        stopNote(midi);
      }, delay)
    );
  }

  function silence() {
    for (const midi of [...noteEngine.keys()]) stopNote(midi);
    for (const midi of [...tapTimers.keys()]) stopNote(midi);
  }

  function unlock() {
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

  function setSound(name) {
    if (!SOUNDS[name]) return false;
    currentSound = name;
    ensureSound(name);
    return true;
  }

  function onUI(listener) {
    uiListeners.add(listener);
    return () => uiListeners.delete(listener);
  }

  function onLoaded(listener) {
    loadedListeners.add(listener);
    return () => loadedListeners.delete(listener);
  }

  return {
    context: audioContext,
    output: voiceOutput,
    currentTime,
    unlock,
    pluck,
    hasSound: (name) => Boolean(SOUNDS[name]),
    label: (name) => SOUNDS[name]?.label || name,
    state: (name) => sounds.get(name),
    current: () => currentSound,
    isReady: (name = currentSound) => Boolean(sounds.get(name)?.ready),
    ensureSound,
    setSound,
    playNote,
    playTap,
    stopNote,
    silence,
    updateSoundStatus,
    onUI,
    onLoaded
  };
}
