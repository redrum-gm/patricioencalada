// Música de fondo: piezas de dominio público (ver vendor/tracks.js) tocadas por
// un segundo sampler que comparte el buffer decodificado del sonido elegido, así
// que parar la música nunca corta una nota del teclado.
//
// Este módulo no importa la escena: las teclas que la música pisa se avisan por
// el objeto `keys` (`keys.held` + `keys.target`), que la escena completa.
//
// Nada de `window`/`document` a nivel de módulo.

export function buildSequence(track, offset = 0) {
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

export function createMusic({
  audio,
  keys,
  tracks = null,
  loadTracks = null,
  enabled = () => true
}) {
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
  // release it early.
  const held = new Map();
  if (!keys.held) keys.held = new Set();

  let TRACKS = tracks || null;
  let tracksPromise = null;

  function ensureTracks() {
    if (TRACKS) return Promise.resolve(TRACKS);
    if (!tracksPromise && loadTracks) {
      tracksPromise = loadTracks()
        .then((loaded) => {
          TRACKS = loaded;
          return TRACKS;
        })
        .catch(() => null);
    }
    return tracksPromise || Promise.resolve(null);
  }

  function pressVisual(name) {
    const count = held.get(name) || 0;
    held.set(name, count + 1);
    if (count === 0) {
      keys.held.add(name);
      keys.target(name);
    }
  }

  function releaseVisual(name) {
    const count = held.get(name) || 0;
    if (count <= 1) {
      held.delete(name);
      keys.held.delete(name);
      keys.target(name);
    } else {
      held.set(name, count - 1);
    }
  }

  function releaseAll() {
    for (const name of [...held.keys()]) {
      held.delete(name);
      keys.held.delete(name);
      keys.target(name);
    }
  }

  function musicOutput() {
    const ctx = audio.context();
    if (!ctx) return null;
    if (!music.gain) {
      music.gain = ctx.createGain();
      music.gain.gain.value = 0.0001;
      // `audio.output()` es la entrada del bus maestro (dry + reverb + limitador).
      music.gain.connect(audio.output());
    }
    return ctx;
  }

  function ensureMusicInstrument() {
    const entry = audio.state(audio.current());
    if (!entry?.ready || !window.Piano) return null;
    if (music.instrument && music.instrumentSound === audio.current()) return music.instrument;

    // Dropping the reference is the only way to lose a running Performer, and
    // its scheduled voices never cancel themselves: stop it before replacing it.
    if (music.instrument) {
      try {
        music.instrument.stop();
      } catch (e) {
        // Already released.
      }
    }

    // Reuse the selected sound's decoded buffer instead of decoding the MP3
    // twice: the background instrument needs its own Performer.
    const instrument = new window.Piano.Instrument();
    instrument._buffer = entry.instrument._buffer;
    instrument._masterOffset = entry.instrument._masterOffset;
    instrument.loadPreset(entry.zonePreset);
    instrument.destination = music.gain;
    music.instrument = instrument;
    music.instrumentSound = audio.current();
    return instrument;
  }

  // Where the piece is right now, so switching the sampler can pick it up there
  // instead of jumping back to the first bar.
  function offsetOf(track) {
    const now = audio.currentTime();
    if (!music.playing || now === null || !music.startTime || !track.duration) return 0;
    const elapsed = (now - music.startTime) % track.duration;
    return elapsed > track.duration - 2 ? 0 : Math.max(0, elapsed);
  }

  function prepareVisualEvents(track, offset = 0) {
    music.starts = [];
    music.ends = [];
    for (const [midi, , start, duration] of track.notes) {
      if (start < offset) continue;
      const name = keys.byMidi.get(midi);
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
  function updateVisuals() {
    const now = audio.currentTime();
    if (!music.playing || now === null) return;
    const elapsed = now - music.startTime;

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
    releaseAll();

    try {
      instrument.stop();
    } catch (e) {
      // Already released.
    }
    instrument.start(sequence);
    music.startTime = audio.currentTime();
    music.loopAt = offset ? track.duration - offset : track.duration;
    prepareVisualEvents(track, offset);
  }

  function play(id, offset = 0) {
    const track = TRACKS && TRACKS[id];
    if (!track || !enabled() || !audio.isReady()) return;
    const ctx = musicOutput();
    if (!ctx) return;
    if (ctx.state !== "running") ctx.resume?.().catch?.(() => {});

    music.pending = "";
    music.pendingOffset = 0;
    stop(false);
    music.track = id;
    music.playing = true;

    // A fresh start fades in from silence; swapping the sampler mid-piece keeps
    // the bus where it is, so the old voices release under the new ones.
    const t = ctx.currentTime;
    music.gain.gain.cancelScheduledValues(t);
    if (!offset) music.gain.gain.setValueAtTime(0.0001, t);
    // 0.40 sobre el bus maestro: el teclado entra al mismo bus a velocity plena,
    // así que 0.32 dejaba la música enterrada.
    music.gain.gain.exponentialRampToValueAtTime(0.4, t + (offset ? 0.35 : 0.8));

    startIteration(track, offset);
    updateUI();
  }

  function stop(update = true) {
    music.playing = false;
    music.pending = "";
    music.pendingOffset = 0;
    music.startTime = 0;
    music.loopAt = 0;
    music.starts = [];
    music.ends = [];
    music.startIndex = 0;
    music.endIndex = 0;

    releaseAll();

    if (music.instrument) {
      try {
        music.instrument.stop();
      } catch (e) {
        // Already released.
      }
    }
    const now = audio.currentTime();
    if (music.gain && now !== null) {
      music.gain.gain.cancelScheduledValues(now);
      music.gain.gain.setValueAtTime(Math.max(music.gain.gain.value || 0.0001, 0.0001), now);
      music.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    }

    if (update) updateUI();
  }

  function clearPending() {
    music.pending = "";
    music.pendingOffset = 0;
  }

  async function toggle() {
    const select = document.getElementById("music-track");
    if (!select) return;
    if (music.playing) {
      stop();
      return;
    }
    if (!select.value) return;

    const tracks = await ensureTracks();
    if (!tracks || !tracks[select.value]) return;
    if (audio.state(audio.current())?.failed) return;

    if (!audio.isReady()) {
      music.pending = music.pending === select.value ? "" : select.value;
      music.pendingOffset = 0;
      updateUI();
      return;
    }
    play(select.value);
  }

  // Elegir otra pieza: la que estaba sonando se cambia sin cortar el teclado.
  async function selectTrack(next) {
    const wasPlaying = music.playing;
    clearPending();
    if (!next) {
      if (wasPlaying) stop();
      else updateUI();
      return;
    }
    await ensureTracks();
    if (wasPlaying && audio.isReady()) {
      play(next);
    } else {
      if (wasPlaying) stop(false);
      music.track = next;
      updateUI();
    }
  }

  // Changing the sampler keeps the music going: the piece picks up where it was
  // on the new instrument, or waits for it to load and then starts by itself.
  function setInstrument(name) {
    if (!audio.hasSound(name)) return;

    const track = music.pending || music.track || "";
    const offset = track && TRACKS && TRACKS[track] ? offsetOf(TRACKS[track]) : 0;
    const keepPlaying = (music.playing || Boolean(music.pending)) && Boolean(track) && enabled();

    audio.silence();
    clearPending();
    audio.setSound(name);

    if (keepPlaying) {
      music.track = track;
      if (audio.isReady()) {
        play(track, offset);
      } else {
        // The sampler changed under a running piece: stop it either way, and
        // only leave a pending start when the new one can still load.
        stop(false);
        if (!audio.state(name)?.failed) {
          music.pending = track;
          music.pendingOffset = offset;
        }
      }
    }

    updateUI();
  }

  function updateUI() {
    const select = document.getElementById("music-track");
    const button = document.getElementById("music-toggle");
    if (!select || !button) return;

    const entry = audio.state(audio.current());
    const ready = Boolean(entry?.ready);
    const failed = Boolean(entry?.failed);
    const label = audio.label(audio.current());
    button.disabled = !select.value || !enabled() || failed;
    button.setAttribute("aria-pressed", String(music.playing));

    const hint = document.getElementById("music-status");
    if (!hint) return;

    const action = music.playing
      ? "Detener música"
      : !ready && select.value
        ? `Cargando ${label}…`
        : "Reproducir música";
    button.setAttribute("aria-label", action);
    button.setAttribute("title", action);

    if (failed) {
      hint.textContent = `Sin samples de ${label}; no hay música de fondo.`;
    } else if (music.pending) {
      hint.textContent = `Preparando ${TRACKS?.[music.pending]?.label || ""}…`;
    } else if (!ready) {
      hint.textContent = `Música no disponible mientras carga ${label}.`;
    } else if (music.playing) {
      hint.textContent = `Reproduciendo ${TRACKS?.[music.track]?.label || ""} con ${label}.`;
    } else if (select.value) {
      hint.textContent = `Listo para reproducir ${TRACKS?.[select.value]?.label || ""}.`;
    } else {
      hint.textContent = "Sin música de fondo.";
    }
  }

  // El sampler avisa cuando termina de cargar: si había una pieza esperando, arranca.
  function handleSoundLoaded(name) {
    updateUI();
    if (name !== audio.current()) return;

    const entry = audio.state(name);
    const pending = music.pending;
    if (!entry?.ready || !pending) {
      clearPending();
      updateUI();
      return;
    }

    const select = document.getElementById("music-track");
    if (!select || select.value !== pending || !enabled()) {
      clearPending();
      updateUI();
      return;
    }

    const offset = music.pendingOffset;
    clearPending();
    play(pending, offset);
  }

  audio.onUI(updateUI);
  audio.onLoaded(handleSoundLoaded);

  return {
    state: music,
    ensureTracks,
    play,
    stop,
    toggle,
    selectTrack,
    setInstrument,
    setTrack: (name) => {
      music.track = name;
    },
    clearPending,
    offsetOf,
    updateUI,
    updateVisuals,
    handleSoundLoaded,
    tracks: () => TRACKS
  };
}
