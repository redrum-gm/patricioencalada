#!/usr/bin/env node
// Comprobación de la música de fondo: un solo sampler a la vez.
//
// Corre `piano/audio.js` + `piano/music.js` en Node con un `window.Piano` falso
// (un `Instrument` de mentira que cuenta secuencias sonando: una secuencia cuenta
// desde `start()` hasta `stop()`) y un AudioContext falso, y recorre los caminos
// que pueden dejar un instrumento huérfano: cambio de sampler, cambio de pista,
// play/pausa rápido, cargas tardías y samplers que fallan.
//
// En cada paso afirma:
//   - nunca hay más de una secuencia sonando;
//   - el instrumento que se reemplaza se paró antes de soltarlo;
//   - cambiar de pista no corta una nota del teclado;
//   - al cambiar de sampler la pieza retoma donde iba.
//
// Uso: npm run check:music

import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// --- AudioContext falso ----------------------------------------------------
function param(value = 0) {
  const p = {
    value,
    setValueAtTime: (v) => ((p.value = v), p),
    exponentialRampToValueAtTime: (v) => ((p.value = v), p),
    linearRampToValueAtTime: (v) => ((p.value = v), p),
    setTargetAtTime: (v) => ((p.value = v), p),
    cancelScheduledValues: () => p,
    cancelAndHoldAtTime: () => p
  };
  return p;
}

const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });

const clock = { now: 0 };

const context = {
  get currentTime() {
    return clock.now;
  },
  sampleRate: 44100,
  state: "running",
  destination: node(),
  createGain: () => node({ gain: param(1) }),
  createDynamicsCompressor: () =>
    node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
  createConvolver: () => node({ buffer: null }),
  createPeriodicWave: () => ({}),
  createBuffer: (channels, length) => ({
    getChannelData: () => new Float32Array(Math.max(1, length || 1))
  }),
  createBiquadFilter: () => node({ frequency: param(), Q: param(), type: "", detune: param() }),
  createStereoPanner: () => node({ pan: param() }),
  createOscillator: () =>
    node({ frequency: param(), detune: param(), type: "sine", setPeriodicWave() {}, start() {}, stop() {} }),
  createBufferSource: () => node({ buffer: null, playbackRate: param(1), start() {}, stop() {} }),
  resume: () => Promise.resolve()
};

// --- window.Piano falso ----------------------------------------------------
// Una "secuencia sonando" = un `start()` sin `stop()` en el mismo performer.
const performers = [];

class FakePerformer {
  constructor(instrument) {
    this.instrument = instrument;
    this.sequences = 0;
  }
  start(isSequence) {
    if (!isSequence) return; // una nota del teclado no es una secuencia
    this.sequences++;
    if (!performers.includes(this)) performers.push(this);
  }
  stop() {
    this.sequences = 0;
    const index = performers.indexOf(this);
    if (index >= 0) performers.splice(index, 1);
  }
}

class FakeInstrument {
  constructor() {
    this._performer = new FakePerformer(this);
    this._buffer = { duration: 60 };
    this._masterOffset = 0;
    this.zones = [];
    this.destination = null;
    this.stops = [];
    this.sequencesStarted = 0;
  }
  _getContext() {
    return context;
  }
  _getDestinationNode() {
    return this.destination || context.destination;
  }
  loadPreset(preset) {
    this.zones = preset.zones || [];
  }
  loadAudioFile(file, callback) {
    if (failures.has(file)) callback(new Error(`${file}: 404`));
    else loaders.set(file, callback);
  }
  start(arg0) {
    const isSequence = typeof arg0 !== "number";
    if (!isSequence) this.stops.push({ midi: arg0, stopped: false });
    else this.sequencesStarted++;
    this._performer.start(isSequence);
  }
  stop(arg0) {
    if (arg0 === undefined) {
      this._performer.stop();
      return;
    }
    for (const note of this.stops) if (note.midi === arg0) note.stopped = true;
  }
}

class FakeSequence {
  constructor() {
    this._notes = [];
  }
  addNote(key, velocity, offset, duration) {
    this._notes.push({ key, velocity, offset, duration });
  }
}

const loaders = new Map();
const failures = new Set();
const pendingFetch = new Map();

globalThis.window = {
  matchMedia: () => ({ matches: false }),
  AudioContext: function () {
    return context;
  },
  Piano: { Instrument: FakeInstrument, Sequence: FakeSequence }
};
globalThis.fetch = (url) =>
  new Promise((resolve, reject) => {
    pendingFetch.set(url, { resolve, reject });
  });

// --- DOM mínimo -----------------------------------------------------------
const elements = new Map();
function el(id, value = "") {
  if (!elements.has(id)) {
    elements.set(id, {
      id,
      value,
      disabled: false,
      textContent: "",
      attrs: {},
      setAttribute(name, value2) {
        this.attrs[name] = value2;
      }
    });
  }
  return elements.get(id);
}
globalThis.document = {
  getElementById: (id) =>
    ["music-track", "music-toggle", "music-status", "status"].includes(id) ? el(id) : null
};

const settle = () => new Promise((resolve) => setImmediate(resolve));
const flush = async () => {
  for (let i = 0; i < 8; i++) await settle();
};

// --- código bajo prueba ---------------------------------------------------
const audio = await import(pathToFileURL(path.join(ROOT, "piano/audio.js")).href);
const { createMusic } = await import(pathToFileURL(path.join(ROOT, "piano/music.js")).href);
const { TRACKS } = await import(pathToFileURL(path.join(ROOT, "vendor/tracks.js")).href);

// --- aserciones -----------------------------------------------------------
const problems = [];
let checks = 0;

function ok(condition, message) {
  checks++;
  if (!condition) problems.push(message);
}

function sounding() {
  let total = 0;
  for (const performer of performers) total += performer.sequences;
  return total;
}

// --- mundo ----------------------------------------------------------------
async function world() {
  clock.now = 0;
  performers.length = 0;
  loaders.clear();
  failures.clear();
  pendingFetch.clear();
  el("music-track").value = "gymnopedie";

  const keys = { byMidi: new Map(), target: () => {}, held: new Set() };
  const audioApi = audio.createAudio({ voices: { piano: audio.createPianoVoice() } });
  const music = createMusic({ audio: audioApi, keys, tracks: TRACKS });

  async function load(name, { fail = false, late = false } = {}) {
    const file = name === "piano" ? "vendor/piano/piano.mp3" : `vendor/samples/${name}.mp3`;
    if (fail) failures.add(file);
    audioApi.ensureSound(name);
    await flush();
    if (fail) return;
    const loader = loaders.get(file);
    if (loader) {
      loaders.delete(file);
      loader();
    }
    await flush();
    if (late) return; // el fetch de las zonas queda pendiente
    for (const [url, pending] of pendingFetch) {
      if (url.includes(name)) {
        pending.resolve({
          json: () =>
            Promise.resolve({ zones: [[60, 0, 127, true, 0, 1, 0, 0.25, false, 0, 0, 0]] })
        });
        pendingFetch.delete(url);
      }
    }
    await flush();
  }

  return { audioApi, music, keys, load };
}

// --- escenarios -----------------------------------------------------------
async function main() {
  // A) El recorrido del reporte: play → sampler → pista → play/pausa → carga tardía.
  {
    const w = await world();
    await w.load("piano");
    await w.load("rhodes");
    w.music.setTrack("gymnopedie");

    await w.music.toggle();
    await flush();
    ok(sounding() === 1, `play: debería sonar 1 secuencia, suenan ${sounding()}`);

    w.music.setInstrument("rhodes");
    await flush();
    ok(sounding() === 1, `cambio de sampler: suenan ${sounding()}`);

    await w.music.selectTrack("traumerei");
    await flush();
    ok(sounding() === 1, `cambio de pista: suenan ${sounding()}`);

    await w.music.toggle();
    await flush();
    ok(sounding() === 0, `pausa: suenan ${sounding()}`);

    await w.music.toggle();
    await flush();
    ok(sounding() === 1, `play otra vez: suenan ${sounding()}`);
    await w.music.toggle();
    await flush();
  }

  // B) Carga tardía: la pieza espera al sampler y arranca una sola vez.
  {
    const w = await world();
    await w.load("piano");
    await w.load("rhodes", { late: true });
    el("music-track").value = "gymnopedie";
    w.music.setTrack("gymnopedie");
    w.music.setInstrument("rhodes");
    await flush();
    await w.music.toggle();
    await flush();
    ok(sounding() === 0, `con el sampler cargando no debería sonar nada (${sounding()})`);

    // ahora termina la carga
    for (const [url, pending] of pendingFetch) {
      if (url.includes("rhodes")) {
        pending.resolve({
          json: () =>
            Promise.resolve({ zones: [[60, 0, 127, true, 0, 1, 0, 0.25, false, 0, 0, 0]] })
        });
        pendingFetch.delete(url);
      }
    }
    await flush();
    await flush();
    ok(sounding() === 1, `tras la carga tardía debería sonar 1 (${sounding()})`);
    w.music.stop();
    ok(sounding() === 0, `stop: suenan ${sounding()}`);
  }

  // C) Un sampler que falla no puede dejar la pieza vieja sonando sin dueño.
  {
    const w = await world();
    await w.load("piano");
    await w.load("rhodes", { fail: true });
    el("music-track").value = "gymnopedie";
    w.music.setTrack("gymnopedie");

    await w.music.toggle();
    await flush();
    ok(sounding() === 1, `play: suenan ${sounding()}`);

    const pianoInstrument = w.music.state.instrument;
    w.music.setInstrument("rhodes");
    await flush();

    ok(
      w.music.state.playing === false,
      "al elegir un sampler que falló, la música debería quedar parada"
    );
    ok(sounding() === 0, `sampler que falla: queda sonando ${sounding()} secuencia(s)`);
    ok(
      pianoInstrument && pianoInstrument._performer.sequences === 0,
      "el instrumento viejo debería haberse parado antes de soltarlo"
    );
  }

  // D) Cambiar de pista no corta una nota del teclado.
  {
    const w = await world();
    await w.load("piano");
    el("music-track").value = "gymnopedie";
    w.music.setTrack("gymnopedie");
    await w.music.toggle();
    await flush();

    const entry = w.audioApi.state("piano");
    w.audioApi.playNote(60, 0.2);
    const note = entry.instrument.stops.find((item) => item.midi === 60 && !item.stopped);
    ok(Boolean(note), "la nota del teclado debería estar sonando");

    await w.music.selectTrack("clairdelune");
    await flush();
    ok(note && note.stopped === false, "cambiar de pista no debe cortar la nota del teclado");
    ok(sounding() === 1, `cambiar de pista: suenan ${sounding()}`);
    w.music.stop();
  }

  // E) Cambiar de sampler a mitad de pieza retoma donde iba.
  {
    const w = await world();
    await w.load("piano");
    await w.load("rhodes");
    el("music-track").value = "gymnopedie";
    w.music.setTrack("gymnopedie");
    clock.now = 12; // el contexto ya corría
    await w.music.toggle();
    await flush();
    clock.now = 12 + 20;
    w.music.updateVisuals();

    w.music.setInstrument("rhodes");
    await flush();
    ok(sounding() === 1, `cambio de sampler a mitad: suenan ${sounding()}`);
    const loopAt = w.music.state.loopAt;
    const expected = TRACKS.gymnopedie.duration - 20;
    ok(
      Math.abs(loopAt - expected) < 0.001,
      `debería retomar en el mismo compás (loopAt ${loopAt} vs ${expected})`
    );
    w.music.stop();
  }
}

await main();

if (problems.length) {
  console.error(`piano-music-check: ${problems.length} problemas en ${checks} comprobaciones`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`piano-music-check: ${checks} comprobaciones OK`);
