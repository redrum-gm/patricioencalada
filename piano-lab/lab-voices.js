// Voces de sintetizador del laboratorio: Rhodes y Hammond.
//
// Solo las usa `piano-lab/`: el sitio deja esos dos instrumentos en silencio
// hasta que carga su sample (su única voz de fallback es el piano). Viven acá
// para que el motor de audio (`piano/audio.js`) siga sin saber de instrumentos
// concretos: recibe un mapa `{ piano, rhodes, hammond }` de `{ start, stop }`.
//
// Nada de `window`/`document` a nivel de módulo.

import { clamp } from "../piano/geometry.js";
import { MAX_VELOCITY } from "../piano/config.js";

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

const rhodes = { voices: new Map() };
const hammond = { voices: new Map() };

// El laboratorio enchufa acá su contexto y su nodo de salida; así las voces no
// dependen del módulo de audio para conseguir la mezcla.
let context = () => null;
let destination = () => null;

export function createLabVoices({ context: getContext, destination: getDestination }) {
  context = getContext;
  destination = getDestination;
  return {
    rhodes: { start: rhodesStart, stop: rhodesStop },
    hammond: { start: hammondStart, stop: hammondStop }
  };
}

let noise = null;

function noiseBuffer(ctx) {
  if (noise) return noise;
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

function midiFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// La velocity del motor viene en la escala del sitio (0..MAX_VELOCITY).
function levelOf(velocity) {
  return clamp(velocity / MAX_VELOCITY, 0, 1);
}

function rhodesStart(midi, velocity) {
  const ctx = context();
  if (!ctx) return;
  const t = ctx.currentTime;
  const f = midiFrequency(midi);
  const level = levelOf(velocity);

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
    pan.connect(destination());
  } else {
    output.connect(destination());
  }

  const click = ctx.createBufferSource();
  click.buffer = noiseBuffer(ctx);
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
}

function rhodesStop(midi) {
  const voice = rhodes.voices.get(midi);
  if (!voice) return;
  rhodes.voices.delete(midi);
  const ctx = context();
  if (!ctx) return;
  const t = ctx.currentTime;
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

function hammondStart(midi) {
  const ctx = context();
  if (!ctx) return;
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
  click.buffer = noiseBuffer(ctx);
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
    pan.connect(destination());
  } else {
    output.connect(destination());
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
}

function hammondStop(midi) {
  const voice = hammond.voices.get(midi);
  if (!voice) return;
  hammond.voices.delete(midi);
  const ctx = context();
  if (!ctx) return;
  const t = ctx.currentTime;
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

export { DRAWBARS, rhodesStart, rhodesStop, hammondStart, hammondStop };
