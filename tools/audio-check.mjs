#!/usr/bin/env node
// Arnés de audio del sampler: matemática pura sobre `vendor/piano/piano.json` y
// `vendor/tracks.js`, sin navegador y sin decodificar el mp3.
//
// Reproduce en JS lo que hace el sampler (`vendor/piano/piano.js`) nota por nota
// —playbackRate = f(midi)/f(zone.key), gain = zone.gain × velocity/127, decay
// exponencial desde loopStart + loopDuration/loopRate, release de `zone.release`
// y loop del buffer— y suma los envelopes simultáneos en pasos de 10 ms.
//
// Después aplica la cadena maestra de la Fase 1 (`piano/audio.js`): la música
// entra con ganancia 0.40, todo pasa por el bus seco (0.85), el limitador
// (threshold -3 dB, ratio 20:1, knee 0) y el soft-clip (lineal hasta 0.7,
// asíntota 1.0). Afirma que la salida final nunca pasa de 1.0 y avisa —sin
// fallar— de las notas que caen fuera de las zonas.
//
// Casos:
//   - teclado: acordes de 1 a 6 notas (C4 E4 G4 C5 E5 G5) a velocity 127 (punta
//     del puntero) y 102 (teclado de la computadora), sostenidos.
//   - música: cada pieza de `TRACKS`, dos iteraciones para incluir el borde del
//     loop, donde la iteración anterior se corta como `Performer.stop()`.
//
// Supuestos:
//   - `_masterOffset` = 0: sin decodificar el mp3 no se puede medir el retardo
//     del encoder, y solo desplaza el punto de loop dentro del buffer.
//   - solo se modela el camino seco: el envío de reverb (0.2, IR normalizada)
//     entra antes del limitador y no puede pasar el techo del soft-clip.
//   - limitador estático (curva umbral/ratio, sin ataque ni release): su
//     sobrepico de ataque es justo lo que aplana el soft-clip.
//   - el fade-in de la música (0.8 s desde 0.0001) se ignora: el peor caso es la
//     ganancia plena.
//   - las voces sintetizadas (fallback sin samples) quedan fuera: este arnés es
//     del sampler.
//
// Los números de la cadena se leen del código real (`piano/audio.js` y
// `piano/music.js`) y se comparan con las constantes de acá: si alguien cambia
// la mezcla, el arnés falla en vez de medir una cadena que ya no existe.
//
// Uso: npm run check:audio

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { MAX_VELOCITY, TYPED_VELOCITY } from "../piano/config.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STEP = 0.01; // 10 ms
const TOLERANCE = 1e-9;
const SILENCE = 0.000001; // sSilence del sampler
const LOWEST = 34; // primera tecla con zona
const HIGHEST = 96; // techo del teclado (SOUNDS.piano.extendTop)
const EXTEND_TOP = 96;
const MAX_RATE = 2; // el sampler no debe estirar más de una octava por zona

// --- cadena maestra (Fase 1) ----------------------------------------------
const MUSIC_GAIN = 0.4; // music.gain.gain en piano/music.js
const DRY_GAIN = 0.85; // bus.dry en piano/audio.js
const LIMITER = { thresholdDb: -3, ratio: 20, knee: 0 };
const CLIP = { knee: 0.7, ceiling: 1 };

// --- acordes del teclado ---------------------------------------------------
const CHORD = [60, 64, 67, 72, 76, 79]; // C4 E4 G4 C5 E5 G5
const NOTE_NAMES = { 60: "C4", 64: "E4", 67: "G4", 72: "C5", 76: "E5", 79: "G5" };

// --- aserciones y avisos ---------------------------------------------------
const problems = [];
const warnings = [];
let checks = 0;

function ok(condition, message) {
  checks++;
  if (!condition) problems.push(message);
}

function warn(message) {
  warnings.push(message);
}

// --- matemática del sampler ------------------------------------------------
function frequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Limitador: curva estática umbral/ratio (knee 0 = sin rodilla).
function limiter(x) {
  const level = Math.abs(x);
  if (level === 0) return 0;
  const db = 20 * Math.log10(level);
  if (db <= LIMITER.thresholdDb) return x;
  const outDb = LIMITER.thresholdDb + (db - LIMITER.thresholdDb) / LIMITER.ratio;
  return Math.sign(x) * Math.pow(10, outDb / 20);
}

// Soft-clip: identidad hasta `knee` y tanh hasta la asíntota 1.0. Continua y con
// derivada continua en `knee`, y nunca amplifica (|y| <= |x|).
function softClip(x) {
  const level = Math.abs(x);
  const range = CLIP.ceiling - CLIP.knee;
  const y = level <= CLIP.knee ? level : CLIP.knee + range * Math.tanh((level - CLIP.knee) / range);
  return x < 0 ? -y : y;
}

// Entrada del limitador para una suma de envelopes: música con su ganancia, todo
// por el bus seco. La reverb queda fuera (ver supuestos).
function chainInput(envelopeSum, pathGain) {
  return envelopeSum * pathGain * DRY_GAIN;
}

function chain(envelopeSum, pathGain) {
  return softClip(limiter(chainInput(envelopeSum, pathGain)));
}

// --- zonas ----------------------------------------------------------------
function loadZones() {
  const file = path.join(ROOT, "vendor/piano/piano.json");
  const preset = JSON.parse(fs.readFileSync(file, "utf8"));
  const zones = (preset.zones || []).map((row) => {
    const [
      key,
      keyRangeStart,
      keyRangeEnd,
      pitched,
      offset,
      gain,
      decay,
      release,
      loops,
      loopStart,
      loopDuration,
      loopRate
    ] = row;
    return {
      key,
      start: keyRangeStart,
      end: keyRangeEnd,
      pitched: Boolean(pitched),
      offset,
      gain,
      decay,
      release,
      loops: Boolean(loops),
      loopStart,
      loopDuration,
      loopRate,
      // El sampler arranca el decay en `noteStart + loopStart + loopDuration/loopRate`
      // (vendor/piano/piano.js), sin `offset`: `loopStart` es relativo al offset
      // de la zona, no a la nota.
      decayAfterOn: loopStart + loopDuration / loopRate,
      loopSeconds: loopDuration / loopRate
    };
  });

  // `piano/audio.js` extiende la última zona al techo del teclado.
  const last = zones[zones.length - 1];
  last.end = Math.max(last.end, EXTEND_TOP);

  for (const zone of zones) {
    zone.loopBufferStart = zone.offset + zone.loopStart; // con _masterOffset = 0
    zone.loopBufferEnd = zone.loopBufferStart + zone.loopSeconds;
  }
  return zones;
}

function zonesFor(zones, midi) {
  return zones.filter((zone) => zone.pitched && midi >= zone.start && midi <= zone.end);
}

function zoneFor(zones, midi) {
  const matches = zonesFor(zones, midi);
  return matches.length ? matches[0] : null;
}

function playbackRate(zone, midi) {
  return frequency(midi) / frequency(zone.key);
}

function checkZones(zones) {
  ok(zones.length > 0, "vendor/piano/piano.json no trae zonas");

  let expected = LOWEST;
  for (const zone of zones) {
    const label = `zona ${zone.key} (${zone.start}-${zone.end})`;
    ok(zone.pitched, `${label}: no está marcada como pitched`);
    ok(
      zone.start <= zone.key && zone.key <= zone.end,
      `${label}: la nota fuente cae fuera de su rango`
    );
    ok(zone.gain > 0, `${label}: gain ${zone.gain} <= 0`);
    ok(zone.decay >= 0, `${label}: decay ${zone.decay} negativo`);
    ok(zone.release >= 0, `${label}: release ${zone.release} negativo`);
    ok(zone.loops, `${label}: no hace loop`);
    ok(zone.loopRate > 0, `${label}: loopRate ${zone.loopRate} <= 0`);
    ok(zone.loopDuration > 0, `${label}: loopDuration ${zone.loopDuration} <= 0`);
    ok(zone.loopBufferEnd > zone.loopBufferStart, `${label}: el loop del buffer está vacío`);
    ok(
      zone.start === expected,
      `${label}: el rango empieza en ${zone.start} y la zona anterior dejaba ${expected - 1}`
    );
    expected = zone.end + 1;
  }
  ok(
    expected - 1 === HIGHEST,
    `las zonas llegan a MIDI ${expected - 1} y el teclado llega a ${HIGHEST}`
  );

  // Cobertura tecla por tecla: exactamente una zona por nota, y un playbackRate
  // razonable (la zona más aguda se estira una octava con `extendTop`).
  for (let midi = LOWEST; midi <= HIGHEST; midi++) {
    const matches = zonesFor(zones, midi);
    ok(matches.length === 1, `MIDI ${midi}: ${matches.length} zonas (debería ser exactamente 1)`);
    if (!matches.length) continue;
    const rate = playbackRate(matches[0], midi);
    ok(
      rate >= 1 / MAX_RATE - TOLERANCE && rate <= MAX_RATE + TOLERANCE,
      `MIDI ${midi}: playbackRate ${rate.toFixed(3)} fuera de 1/${MAX_RATE}..${MAX_RATE}`
    );
  }
}

// --- análisis de una rejilla de 10 ms -------------------------------------
// `voices`: [{ zone, velocity, on, off }] con `off` en segundos (Infinity = sostenida).
function analyse(voices, window, pathGain) {
  const count = Math.ceil(window / STEP) + 1;
  const sum = new Float64Array(count);
  const active = new Uint16Array(count);

  for (const voice of voices) {
    const { zone, velocity, on, off } = voice;
    const startGain = zone.gain * (velocity / 127);
    const decayStart = on + zone.decayAfterOn;
    const decayEnd = zone.decay ? decayStart + zone.decay : Infinity;
    const release = zone.release;
    const releaseEnd = release > 0 ? off + release : off;
    const end = Math.min(decayEnd, releaseEnd);
    const first = Math.max(0, Math.floor(on / STEP));
    const last = Math.min(count - 1, Math.ceil(end / STEP));

    for (let i = first; i <= last; i++) {
      const t = i * STEP;

      // finalNode: startGain hasta el release, y rampa exponencial a sSilence.
      let level = startGain;
      if (t > off) {
        level =
          release > 0 && t < releaseEnd
            ? startGain * Math.pow(SILENCE / startGain, (t - off) / release)
            : 0;
      }

      // decayNode: 1 hasta decayStart, exponencial a sSilence en decayEnd.
      if (zone.decay && t > decayStart) {
        level *= t >= decayEnd ? SILENCE : Math.pow(SILENCE, (t - decayStart) / zone.decay);
      }

      sum[i] += level;
      if (t >= on && t < end) active[i]++;
    }
  }

  let peak = 0;
  let peakIndex = 0;
  for (let i = 0; i < count; i++) {
    if (sum[i] > peak) {
      peak = sum[i];
      peakIndex = i;
    }
  }

  // Muestras de la rejilla que recortarían (> 1.0) sin limitador ni soft-clip.
  const clipAt = 1 / (pathGain * DRY_GAIN);
  let clipped = 0;
  for (let i = 0; i < count; i++) if (sum[i] > clipAt) clipped++;

  const input = chainInput(peak, pathGain);
  const limited = limiter(input);
  const final = softClip(limited);

  ok(
    final <= CLIP.ceiling + TOLERANCE,
    `salida ${final} > ${CLIP.ceiling} (pico ${input} antes del limitador)`
  );

  return {
    peakEnvelope: peak,
    peakTime: peakIndex * STEP,
    peakVoices: active[peakIndex],
    limiterIn: input,
    limiterOut: limited,
    final,
    clipped,
    samples: count,
    window: (count - 1) * STEP
  };
}

// --- casos ----------------------------------------------------------------
function keyboardVelocity(level) {
  // `sampleNoteOn` manda `Math.round((velocity / MAX_VELOCITY) * 127)`.
  return Math.round((level / MAX_VELOCITY) * 127);
}

function keyboardCases(zones) {
  const levels = [keyboardVelocity(MAX_VELOCITY), keyboardVelocity(TYPED_VELOCITY)];
  ok(levels[0] === 127, `la velocity máxima del sitio da ${levels[0]}, no 127`);
  ok(levels[1] === 102, `el teclado de la computadora da ${levels[1]}, no 102`);

  const cases = [];
  for (const velocity of levels) {
    for (let size = 1; size <= CHORD.length; size++) {
      const notes = CHORD.slice(0, size);
      const voices = [];
      let window = 0;
      for (const midi of notes) {
        const zone = zoneFor(zones, midi);
        ok(Boolean(zone), `C4..G5: MIDI ${midi} no tiene zona`);
        if (!zone) continue;
        // Sostenida: el peor caso del teclado es la tecla pisada sin release.
        voices.push({ zone, velocity, on: 0, off: Infinity });
        window = Math.max(window, zone.decayAfterOn + zone.decay);
      }
      const result = analyse(voices, window + 0.5, 1);
      cases.push({
        label: `${size} ${size === 1 ? "nota" : "notas"}`,
        notes,
        velocity,
        ...result
      });
    }
  }
  return cases;
}

// Notas mal formadas o que se salen del loop: estructura rompe el arnés, datos
// raros solo avisan.
function checkTrack(id, track) {
  const broken = [];
  for (const row of track.notes) {
    const values = Array.isArray(row) ? row : [];
    if (values.length !== 4 || !values.every((value) => Number.isFinite(value))) {
      broken.push(`fila inválida ${JSON.stringify(row)}`);
      continue;
    }
    const [, velocity, start, duration] = values;
    if (velocity < 1 || velocity > 127) broken.push(`velocity ${velocity} fuera de 1..127`);
    if (duration <= 0) broken.push(`duración ${duration} <= 0`);
    if (start < 0) broken.push(`inicio ${start} < 0`);
  }
  ok(
    broken.length === 0,
    `${id}: ${broken.length} notas inválidas (${broken.slice(0, 3).join("; ")})`
  );

  // La duración viene redondeada a dos decimales: se toleran 50 ms de cola.
  const past = track.notes.filter(
    ([, , start, duration]) => start + duration > track.duration + 0.05
  );
  if (past.length) {
    warn(
      `${id} ("${track.label}") tiene ${past.length} nota(s) que terminan después del loop ` +
        `(${track.duration} s): suenan cortadas`
    );
  }
}

function musicCases(zones, tracks) {
  const maxRelease = Math.max(...zones.map((zone) => zone.release));
  const cases = [];

  for (const [id, track] of Object.entries(tracks)) {
    checkTrack(id, track);

    const outside = new Map();
    for (const [midi] of track.notes) {
      if (!zoneFor(zones, midi)) outside.set(midi, (outside.get(midi) || 0) + 1);
    }
    const voices = [];

    // Dos iteraciones: el borde del loop corta la anterior con `Performer.stop()`
    // (release desde la ganancia plena) mientras ya suena la siguiente.
    for (let iteration = 0; iteration < 2; iteration++) {
      const base = iteration * track.duration;
      const limit = base + track.duration;
      for (const [midi, velocity, start, duration] of track.notes) {
        const zone = zoneFor(zones, midi);
        if (!zone) continue;
        const on = base + start;
        voices.push({ zone, velocity, on, off: Math.min(on + duration, limit) });
      }
    }

    for (const [midi, times] of outside) {
      warn(
        `${id} ("${track.label}") toca MIDI ${midi} ${times}×, fuera de las zonas ` +
          `${LOWEST}..${HIGHEST}: esas notas no suenan (el sampler no encuentra zona)`
      );
    }

    const window = 2 * track.duration + maxRelease + 1;
    const result = analyse(voices, window, MUSIC_GAIN);
    cases.push({
      id,
      label: track.label,
      duration: track.duration,
      notes: track.notes.length,
      outside,
      ...result
    });
  }
  return cases;
}

// --- la cadena es la del código ------------------------------------------
function sourceNumber(file, pattern, what) {
  const source = fs.readFileSync(path.join(ROOT, file), "utf8");
  const match = source.match(pattern);
  ok(Boolean(match), `${file}: no se encontró ${what} (¿cambió la mezcla?)`);
  return match ? Number(match[1]) : NaN;
}

function checkChainSource() {
  const dry = sourceNumber("piano/audio.js", /dry\.gain\.value\s*=\s*(-?[\d.]+)/, "dry.gain.value");
  ok(dry === DRY_GAIN, `piano/audio.js: dry ${dry} y el arnés asume ${DRY_GAIN}`);

  const threshold = sourceNumber(
    "piano/audio.js",
    /master\.threshold\.value\s*=\s*(-?[\d.]+)/,
    "master.threshold.value"
  );
  ok(
    threshold === LIMITER.thresholdDb,
    `piano/audio.js: threshold ${threshold} dB y el arnés asume ${LIMITER.thresholdDb}`
  );

  const ratio = sourceNumber(
    "piano/audio.js",
    /master\.ratio\.value\s*=\s*(-?[\d.]+)/,
    "master.ratio.value"
  );
  ok(ratio === LIMITER.ratio, `piano/audio.js: ratio ${ratio} y el arnés asume ${LIMITER.ratio}`);

  const knee = sourceNumber(
    "piano/audio.js",
    /master\.knee\.value\s*=\s*(-?[\d.]+)/,
    "master.knee.value"
  );
  ok(knee === LIMITER.knee, `piano/audio.js: knee ${knee} y el arnés asume ${LIMITER.knee}`);

  const clipKnee = sourceNumber(
    "piano/audio.js",
    /function softClipCurve\([^)]*?knee\s*=\s*([\d.]+)/,
    "la rodilla del soft-clip"
  );
  ok(
    clipKnee === CLIP.knee,
    `piano/audio.js: soft-clip hasta ${clipKnee} y el arnés asume ${CLIP.knee}`
  );

  const source = fs.readFileSync(path.join(ROOT, "piano/music.js"), "utf8");
  const ramps = [
    ...source.matchAll(/music\.gain\.gain\.exponentialRampToValueAtTime\(\s*([\d.]+)/g)
  ].map((match) => Number(match[1]));
  ok(ramps.length > 0, "piano/music.js: no se encontró la rampa de music.gain");
  const musicGain = ramps.length ? Math.max(...ramps) : NaN;
  ok(
    musicGain === MUSIC_GAIN,
    `piano/music.js: música a ${musicGain} y el arnés asume ${MUSIC_GAIN}`
  );
}

// La cadena no puede pasar de 1.0 ni amplificar, para cualquier entrada.
function checkChainBounds() {
  const inputs = [];
  for (let i = 1; i <= 2000; i++) inputs.push(i * 0.01); // 0.01 .. 20
  inputs.push(1e3, 1e6, 1e12);

  let previous = -Infinity;
  for (const input of inputs) {
    const out = chain(input, 1);
    ok(Math.abs(out) <= CLIP.ceiling + TOLERANCE, `cadena(${input}) = ${out} pasa el techo`);
    ok(Math.abs(out) <= input + TOLERANCE, `cadena(${input}) = ${out} amplifica`);
    ok(out >= previous - TOLERANCE, `la cadena no es monótona en ${input}`);
    previous = out;
  }
  ok(softClip(-3) === -softClip(3), "el soft-clip no es simétrico");
}

// --- salida ---------------------------------------------------------------
function pad(text, width, align = "right") {
  const value = String(text);
  return align === "right" ? value.padStart(width) : value.padEnd(width);
}

function fixed(value, digits = 4) {
  return value.toFixed(digits);
}

function db(value) {
  return value > 0 ? `${(20 * Math.log10(value)).toFixed(2)} dBFS` : "-inf";
}

function clipCell(result) {
  const seconds = result.clipped * STEP;
  const percent = (100 * result.clipped) / result.samples;
  return `${fixed(seconds, 2)} s (${fixed(percent, 1)} %)`;
}

function printZones(zones) {
  console.log(
    `Zonas de vendor/piano/piano.json (${zones.length}), última extendida a MIDI ${EXTEND_TOP}`
  );
  console.log(
    `  ${pad("key", 4)} ${pad("rango", 7, "left")} ${pad("playbackRate", 12)} ` +
      `${pad("decay desde", 12)} ${pad("decay", 7)} ${pad("release", 8)} ` +
      `${pad("loop en buffer", 16)}`
  );
  for (const zone of zones) {
    const low = fixed(playbackRate(zone, zone.start), 3);
    const high = fixed(playbackRate(zone, zone.end), 3);
    const rate = `${low}–${high}`;
    const loop = `${fixed(zone.loopBufferStart, 2)}–${fixed(zone.loopBufferEnd, 2)} s`;
    console.log(
      `  ${pad(zone.key, 4)} ${pad(`${zone.start}–${zone.end}`, 7, "left")} ${pad(rate, 12)} ` +
        `${pad(`${fixed(zone.decayAfterOn, 2)} s`, 12)} ${pad(fixed(zone.decay, 2), 7)} ` +
        `${pad(fixed(zone.release, 2), 8)} ${pad(loop, 16)}`
    );
  }
  console.log();
}

function printKeyboard(cases) {
  console.log(`Teclado — acordes sostenidos, paso ${STEP * 1000} ms`);
  console.log(
    `  ${pad("caso", 7, "left")} ${pad("notas", 18, "left")} ${pad("vel", 4)} ${pad("voces", 6)} ` +
      `${pad("env pico", 9)} ${pad("lim in", 9)} ${pad("lim out", 9)} ${pad("final", 9)}  ` +
      `${pad("clip sin limitador", 18, "left")}`
  );
  for (const item of cases) {
    const notes = item.notes.map((midi) => NOTE_NAMES[midi]).join(" ");
    console.log(
      `  ${pad(item.label, 7, "left")} ${pad(notes, 18, "left")} ${pad(item.velocity, 4)} ` +
        `${pad(item.peakVoices, 6)} ${pad(fixed(item.peakEnvelope), 9)} ` +
        `${pad(fixed(item.limiterIn), 9)} ${pad(fixed(item.limiterOut), 9)} ` +
        `${pad(fixed(item.final), 9)}  ${pad(clipCell(item), 18, "left")}`
    );
  }
  console.log();
}

function printMusic(cases) {
  console.log(`Música — paso ${STEP * 1000} ms, dos iteraciones (borde del loop incluido)`);
  console.log(
    `  ${pad("pieza", 24, "left")} ${pad("voces", 6)} ${pad("env pico", 9)} ` +
      `${pad("lim in", 9)} ${pad("lim out", 9)} ${pad("final", 9)}  ` +
      `${pad("clip sin limitador", 18, "left")} ${pad("peor t", 9)}`
  );
  for (const item of cases) {
    const at = `${fixed(item.peakTime % item.duration, 2)} s`;
    console.log(
      `  ${pad(item.label, 24, "left")} ${pad(item.peakVoices, 6)} ` +
        `${pad(fixed(item.peakEnvelope), 9)} ${pad(fixed(item.limiterIn), 9)} ` +
        `${pad(fixed(item.limiterOut), 9)} ${pad(fixed(item.final), 9)}  ` +
        `${pad(clipCell(item), 18, "left")} ${pad(at, 9)}`
    );
  }
  console.log();
}

function printSummary(keyboard, music) {
  const loudestKey = keyboard.reduce((best, item) =>
    item.limiterIn > best.limiterIn ? item : best
  );
  const worstTrack = music.reduce((best, item) => (item.limiterIn > best.limiterIn ? item : best));
  const maxFinal = Math.max(...keyboard.map((i) => i.final), ...music.map((i) => i.final));
  const maxEnvelope = Math.max(
    ...keyboard.map((i) => i.peakEnvelope),
    ...music.map((i) => i.peakEnvelope)
  );

  console.log("Resumen");
  console.log(
    `  teclado: el peor caso es ${loudestKey.label} (${loudestKey.notes
      .map((midi) => NOTE_NAMES[midi])
      .join(" ")}) a velocity ${loudestKey.velocity}: ` +
      `env ${fixed(loudestKey.peakEnvelope)} → lim in ${fixed(loudestKey.limiterIn)} ` +
      `(${db(loudestKey.limiterIn)}) → final ${fixed(loudestKey.final)}`
  );
  console.log(
    `  música:  el peor track es "${worstTrack.label}": env ${fixed(worstTrack.peakEnvelope)} → ` +
      `lim in ${fixed(worstTrack.limiterIn)} (${db(worstTrack.limiterIn)}) a los ` +
      `${fixed(worstTrack.peakTime % worstTrack.duration, 2)} s con ` +
      `${worstTrack.peakVoices} voces → final ${fixed(worstTrack.final)}`
  );
  console.log(
    `  sin limitador recortarían ${worstTrack.clipped} de ${worstTrack.samples} muestras ` +
      `(${fixed((100 * worstTrack.clipped) / worstTrack.samples, 1)} %) en "${worstTrack.label}"`
  );
  console.log(
    `  pico máximo de la suma de envelopes: ${fixed(maxEnvelope)} (${db(maxEnvelope)}); ` +
      `salida final máxima: ${fixed(maxFinal)} ≤ ${CLIP.ceiling}`
  );

  const gymnopedie = music.find((item) => item.id === "gymnopedie");
  if (gymnopedie) {
    const outside = [...gymnopedie.outside.keys()].sort((a, b) => a - b);
    console.log(
      `  Gymnopédie: notas fuera de rango ${outside.length ? outside.join(", ") : "ninguna"}` +
        (outside.includes(33) ? " (la 33 es la más grave del teclado: queda muda)" : "")
    );
  }
  console.log();
}

// --- main -----------------------------------------------------------------
async function main() {
  checkChainSource();
  checkChainBounds();

  const zones = loadZones();
  checkZones(zones);
  printZones(zones);

  const { TRACKS } = await import(pathToFileURL(path.join(ROOT, "vendor/tracks.js")).href);
  ok(Boolean(TRACKS) && Object.keys(TRACKS).length > 0, "vendor/tracks.js no exporta TRACKS");

  const keyboard = keyboardCases(zones);
  const music = musicCases(zones, TRACKS);

  printKeyboard(keyboard);
  printMusic(music);
  printSummary(keyboard, music);

  console.log("Supuestos");
  console.log("  - _masterOffset = 0: solo desplaza el punto de loop dentro del buffer del mp3.");
  console.log(
    "  - camino seco (dry 0.85); la reverb (0.2) entra antes del limitador y no pasa el techo."
  );
  console.log("  - limitador estático: el sobrepico de su ataque lo aplana el soft-clip.");
  console.log("  - teclado sostenido sin release y fade-in de la música ignorado: peor caso.");
  console.log(
    "  - el teclado muestreado y la música comparten la cadena maestra de piano/audio.js."
  );
  console.log();

  for (const warning of warnings) console.log(`aviso: ${warning}`);
  if (warnings.length) console.log();

  if (problems.length) {
    console.error(`audio-check: ${problems.length} problemas en ${checks} comprobaciones`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(`audio-check: ${checks} comprobaciones OK, ${warnings.length} aviso(s)`);
}

await main();
