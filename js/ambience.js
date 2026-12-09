/* =========================================================
   Cinema ambience — "good" distractions the viewer chooses.
     hum     : low air-conditioning / projector rumble (synthesised)
     crowd   : real recording, audio/crowd.mp3   (looped with crossfade)
     popcorn : real recording, audio/popcorn.mp3 (looped with crossfade)
     rumble(): a one-off low thump for the 4DX seats (synthesised)
   If a recording can't load, a synthesised version plays instead.
   ========================================================= */

const Ambience = (function () {
  let ctx = null;
  let master = null;
  const layers = {};       // name -> { gain, stop() }
  const buses = {};        // name -> GainNode: each sound's own volume slider
  const volumes = { hum: 0.6, crowd: 0.6, popcorn: 0.6 };
  let popcornTimer = null;

  const FILES = { crowd: 'audio/crowd.mp3', popcorn: 'audio/popcorn.mp3' };
  const LEVELS = { crowd: 0.8, popcorn: 0.9 };
  const CROSSFADE = 4;      // seconds the end of one loop overlaps the start of the next
  const bufferCache = {};   // url -> Promise<AudioBuffer>

  function ensureContext() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(ctx.destination);
      Object.keys(volumes).forEach((name) => {
        buses[name] = ctx.createGain();
        buses[name].gain.value = volumes[name];
        buses[name].connect(master);
      });
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // A few seconds of noise we can loop. "brown" is deeper, "pink" is softer than white.
  function noiseBuffer(type = 'white', seconds = 4) {
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.5;
      } else if (type === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
      } else {
        data[i] = w;
      }
    }
    return buf;
  }

  function loop(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  function fadeIn(gainNode, to, time = 1.5) {
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(to, ctx.currentTime + time);
  }


  /* ---------- Crossfade looping for the recordings ----------
     Instead of jumping from the last sample back to the first (which clicks),
     every pass of the file starts CROSSFADE seconds before the previous one
     ends: the old pass fades out while the new one fades in (equal-power curves,
     so the loudness stays even through the overlap). */
  function loadBuffer(url) {
    if (!bufferCache[url]) {
      bufferCache[url] = fetch(url)
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)));
      bufferCache[url].catch(() => { delete bufferCache[url]; });
    }
    return bufferCache[url];
  }

  const N = 256;
  const FADE_IN = new Float32Array(N);
  const FADE_OUT = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1);
    FADE_IN[i] = Math.sin(x * Math.PI / 2);
    FADE_OUT[i] = Math.cos(x * Math.PI / 2);
  }

  function crossfadeLoop(buffer, out) {
    const fade = Math.min(CROSSFADE, buffer.duration / 4);
    const passLength = buffer.duration;
    const sources = new Set();
    // start somewhere random in the file so it never sounds "restarted"
    let offset = Math.random() * (passLength - fade * 2);
    let next = ctx.currentTime + 0.05;
    let first = true;

    function schedulePass() {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      src.connect(g).connect(out);

      const len = passLength - offset;          // first pass may start mid-file
      const fadeOutAt = next + len - fade;
      if (first) {
        g.gain.setValueAtTime(1, next);         // the layer itself fades in
      } else {
        g.gain.setValueCurveAtTime(FADE_IN, next, fade);
      }
      g.gain.setValueCurveAtTime(FADE_OUT, fadeOutAt, fade);

      src.start(next, offset);
      src.stop(next + len + 0.05);
      sources.add(src);
      src.onended = () => sources.delete(src);

      next = fadeOutAt;   // the next pass begins exactly as this one starts fading
      offset = 0;
      first = false;
    }

    // keep a few seconds of passes queued ahead of the playhead
    function pump() {
      while (next < ctx.currentTime + fade + 3) schedulePass();
    }
    pump();
    const timer = setInterval(pump, 1000);

    return () => {
      clearInterval(timer);
      const t = ctx.currentTime + 2.4;
      sources.forEach((s) => { try { s.stop(t); } catch (e) {} });
    };
  }

  // A layer that plays a recording on a crossfaded loop,
  // falling back to the synthesised version if the file can't be loaded.
  function recordedLayer(name, synth) {
    const g = ctx.createGain();
    g.connect(buses[name]);
    fadeIn(g, LEVELS[name], 1.5);
    let stopped = false;
    let stopInner = null;

    loadBuffer(FILES[name])
      .then((buffer) => {
        if (!stopped) stopInner = crossfadeLoop(buffer, g);
      })
      .catch(() => {
        if (stopped) return;
        const fallback = synth();
        stopInner = fallback.stop;
      });

    return {
      gain: g,
      stop: () => {
        stopped = true;
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
        g.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.2);
        if (stopInner) stopInner();
      },
    };
  }

  /* ---------- the layers ---------- */
  const synths = {
    hum() {
      const src = loop(noiseBuffer('brown', 6));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const g = ctx.createGain();
      src.connect(lp).connect(g).connect(buses.hum);
      fadeIn(g, 0.55);
      src.start();
      return {
        gain: g,
        // fade out gently instead of cutting off
        stop: () => {
          const t = ctx.currentTime;
          g.gain.cancelScheduledValues(t);
          g.gain.setValueAtTime(g.gain.value, t);
          g.gain.linearRampToValueAtTime(0, t + 1.8);
          src.stop(t + 1.9);
        },
      };
    },

    crowd() {
      const src = loop(noiseBuffer('pink', 6));
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 0.9;
      const g = ctx.createGain();

      // slow wobble in volume so it sounds like voices, not a fan
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.35;
      lfoGain.gain.value = 0.08;
      lfo.connect(lfoGain).connect(g.gain);

      src.connect(bp).connect(g).connect(buses.crowd);
      fadeIn(g, 0.22);
      src.start();
      lfo.start();
      return {
        gain: g,
        stop: () => { src.stop(ctx.currentTime + 1.2); lfo.stop(ctx.currentTime + 1.2); },
      };
    },

    popcorn() {
      const g = ctx.createGain();
      g.gain.value = 0.9;
      g.connect(buses.popcorn);
      const crunchBuf = noiseBuffer('white', 0.2);

      function crunch(when) {
        const s = ctx.createBufferSource();
        s.buffer = crunchBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1800 + Math.random() * 2200;
        hp.Q.value = 1.4;
        const env = ctx.createGain();
        const dur = 0.03 + Math.random() * 0.06;
        env.gain.setValueAtTime(0, when);
        env.gain.linearRampToValueAtTime(0.5 + Math.random() * 0.4, when + 0.004);
        env.gain.exponentialRampToValueAtTime(0.001, when + dur);
        s.connect(hp).connect(env).connect(g);
        s.start(when, Math.random() * 0.1, dur + 0.02);
      }

      // someone grabs a handful: a cluster of crunches, then a pause
      function handful() {
        const t = ctx.currentTime + 0.05;
        const n = 2 + Math.floor(Math.random() * 5);
        let offset = 0;
        for (let i = 0; i < n; i++) {
          crunch(t + offset);
          offset += 0.08 + Math.random() * 0.22;
        }
        popcornTimer = setTimeout(handful, 1800 + Math.random() * 5200);
      }
      handful();

      return {
        gain: g,
        stop: () => {
          clearTimeout(popcornTimer);
          g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
          g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.8);
        },
      };
    },
  };

  const builders = {
    hum: synths.hum,
    crowd: () => recordedLayer('crowd', synths.crowd),
    popcorn: () => recordedLayer('popcorn', synths.popcorn),
  };

  return {
    // start loading the recordings early so they're ready by the time you sit down
    preload() {
      ensureContext();
      Object.values(FILES).forEach((url) => loadBuffer(url).catch(() => {}));
    },

    // start / stop one sound (both fade); safe to call twice
    start(name) {
      ensureContext();
      if (!layers[name]) layers[name] = builders[name]();
    },
    stop(name) {
      if (!layers[name]) return;
      layers[name].stop();
      delete layers[name];
    },
    isOn(name) { return !!layers[name]; },

    toggle(name) {
      if (layers[name]) { this.stop(name); return false; }
      this.start(name);
      return true;
    },

    // extra fader on top of the slider, used for the corridor walk (0–1)
    setLevel(name, v) {
      if (!ctx) return;
      const g = buses[name].gain;
      const target = volumes[name] * v;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(target, ctx.currentTime + 0.3);
    },

    // each sound has its own volume (0–1)
    setVolume(name, v) {
      volumes[name] = v;
      if (!ctx) return;
      const g = buses[name].gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.linearRampToValueAtTime(v, ctx.currentTime + 0.15);
    },

    // 4DX seat rumble — only audible if the audio context is already running.
    // attack: seconds to build up (0.05 = a sudden thump, 3 = a slow swell)
    rumble({ attack = 0.05, length = 1, strength = 0.9 } = {}) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(attack > 0.5 ? 38 : 55, t);
      o.frequency.exponentialRampToValueAtTime(28, t + length);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(strength, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + length + 0.05);
    },

    stopAll() {
      Object.keys(layers).forEach((k) => { layers[k].stop(); delete layers[k]; });
    },
  };
})();
