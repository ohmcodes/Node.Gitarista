/** Built-in instruments (WebAudio, no samples). SoundFont engines plug in via setEngine(). Works on a live or Offline context. */
export const INSTRUMENTS = { guitar: 'Nylon guitar', steel: 'Steel guitar', clean: 'Clean electric', overdrive: 'Overdrive electric', bass: 'Acoustic bass', lead: 'Synth lead', pluck: 'Pluck / harp' };
export const DEFAULT_INSTRUMENT = 'guitar';

// Karplus-Strong plucked strings: a noise burst circulates in a delay line with a low-pass in the loop (the string losing its highs),
// tuned with a first-order all-pass for the fractional part of the delay. Rendered once per (instrument, pitch, sample rate) and cached.
// profile: t60 = seconds to fade 60 dB at 220 Hz (shorter for higher notes), tone = loop brightness 0.5..1, excite = excitation brightness 0..1.
const PLUCKS = {
  guitar: { t60: 2.6, tone: 0.5, excite: 0.35, len: 2.8, lp: 3800 },
  steel: { t60: 3.2, tone: 0.62, excite: 0.8, len: 3.2, lp: 7000 },
  clean: { t60: 3.6, tone: 0.55, excite: 0.5, len: 3.4, lp: 4800 },
  overdrive: { t60: 4.4, tone: 0.6, excite: 0.7, len: 3.4, lp: 5200, drive: 7 },
  bass: { t60: 3, tone: 0.42, excite: 0.2, len: 2.8, lp: 1400 },
};
const pluckCache = new Map(), bufCache = new WeakMap();
export function pluckSamples(kind, midi, sr) {
  const key = `${kind}|${midi}|${sr}`; let out = pluckCache.get(key); if (out) return out;
  const p = PLUCKS[kind], f = 440 * 2 ** ((midi - 69) / 12);
  const x = sr / f - 0.5; let N = Math.floor(x), d = x - N; if (d < 0.1) { N -= 1; d += 1; }
  const C = (1 - d) / (1 + d), ring = new Float32Array(N);
  let seed = (midi * 2654435761 + 12345) >>> 0; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let prevN = 0; for (let i = 0; i < N; i++) { const n = rnd(); prevN = prevN + (n - prevN) * (0.15 + 0.85 * p.excite); ring[i] = prevN * (1.4 - 0.5 * p.excite); } // softer pick = smoother burst
  const t60 = p.t60 * Math.min(1.4, Math.max(0.6, (220 / f) ** 0.45)); const loop = 0.001 ** (1 / (t60 * f)); // loop gain for -60 dB after t60
  const n = Math.floor(p.len * sr); out = new Float32Array(n);
  let pos = 0, prev = 0, apx = 0, apy = 0;
  for (let i = 0; i < n; i++) {
    const cur = ring[pos]; out[i] = cur;
    const fl = (cur * p.tone + prev * (1 - p.tone)) * loop; // two-point average, tilted by `tone`
    const ap = C * fl + apx - C * apy; apx = fl; apy = ap; ring[pos] = ap; prev = cur;
    if (++pos >= N) pos = 0;
  }
  pluckCache.set(key, out); return out;
}
function driveCurve(k) { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const v = (i / 511.5) - 1; c[i] = Math.tanh(v * k) / Math.tanh(k); } return c; }

export class Synth {
  /** @param ctx optional existing context (OfflineAudioContext for exporting) */
  constructor(ctx = null) { this.ctx = ctx; this.offline = !!ctx; this.engine = null; this.volume = 0.8; this.out = null; if (ctx) this.init(); }

  init() {
    if (this.master) return;
    this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
  }

  async resume() { this.init(); if (!this.offline && this.ctx.state !== 'running') await this.ctx.resume(); }
  setVolume(v) { this.volume = v; this.applyGain(); }
  /** Hard mute for 'hear only my own playing': silences every sound the app makes. */
  setMuted(m) { this.muted = !!m; this.applyGain(); }
  applyGain() { if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; }
  setEngine(engine) { this.engine = engine; } // engine: {noteOn(midi, vel, dur, when, instrument)}

  /** Play one note. when = seconds from now (or from 0 on an offline context). */
  noteOn(midi, vel = 0.8, dur = 1.2, when = 0, instrument = DEFAULT_INSTRUMENT) {
    this.init();
    if (!this.offline && this.ctx.state !== 'running') this.ctx.resume();
    if (this.engine) return this.engine.noteOn(midi, vel, dur, when, instrument);
    const ctx = this.ctx; const t0 = (this.offline ? 0 : ctx.currentTime) + when;
    const f = 440 * 2 ** ((midi - 69) / 12);
    const dest = this.out || this.master;
    const env = ctx.createGain(); env.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    env.connect(lp).connect(dest);
    const osc = (type, freq, gain, stopAt, detune = 0) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = gain; o.connect(g).connect(env); o.start(t0); o.stop(stopAt); return g;
    };
    const rel = Math.max(dur, 0.08);

    switch (instrument) {
      case 'lead': {
        lp.frequency.value = 3200; const end = t0 + rel + 0.15;
        env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(0.2 * vel, t0 + 0.02); env.gain.setValueAtTime(0.2 * vel, t0 + rel); env.gain.linearRampToValueAtTime(0, end);
        osc('square', f, 0.35, end + 0.05, -6); osc('sawtooth', f, 0.35, end + 0.05, 6); return;
      }
      case 'pluck': {
        lp.frequency.value = 5000; const dec = 1.4;
        env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(0.4 * vel, t0 + 0.003); env.gain.exponentialRampToValueAtTime(0.0008, t0 + dec);
        osc('triangle', f, 1, t0 + dec + 0.1); osc('sine', f * 2, 0.4, t0 + dec + 0.1); return;
      }
      default: { // plucked strings (guitar, steel, clean, overdrive, bass)
        const kind = PLUCKS[instrument] ? instrument : 'guitar', p = PLUCKS[kind];
        let map = bufCache.get(ctx); if (!map) bufCache.set(ctx, (map = new Map()));
        const k = `${kind}|${midi}`; let buf = map.get(k);
        if (!buf) { const d = pluckSamples(kind, midi, ctx.sampleRate); buf = ctx.createBuffer(1, d.length, ctx.sampleRate); buf.copyToChannel(d, 0); map.set(k, buf); }
        const src = ctx.createBufferSource(); src.buffer = buf;
        const peak = (kind === 'overdrive' ? 0.3 : 0.55) * vel, held = Math.max(dur, 0.12);
        lp.frequency.value = Math.min(p.lp + vel * 2500, 12000);
        env.gain.setValueAtTime(peak, t0); env.gain.setValueAtTime(peak, t0 + held); env.gain.setTargetAtTime(0, t0 + held, kind === 'bass' ? 0.2 : 0.12); // the string rings while held, then the fretting hand mutes it
        if (p.drive) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(p.drive); ws.oversample = '2x'; src.connect(ws).connect(env); } else src.connect(env);
        src.start(t0); src.stop(t0 + Math.min(buf.duration, held + 1.5));
      }
    }
  }
}

/** Sustained note for touch/MIDI input: sounds until release() (plucked strings still decay naturally). */
Synth.prototype.hold = function hold(midi, vel = 0.85, instrument = DEFAULT_INSTRUMENT) {
  this.init(); if (!this.offline && this.ctx.state !== 'running') this.ctx.resume();
  if (this.engine?.hold) return this.engine.hold(midi, vel, instrument);
  const g = this.ctx.createGain(); g.connect(this.out || this.master);
  const prev = this.out; this.out = g; this.noteOn(midi, vel, 20, 0, instrument); this.out = prev;
  return { release: () => { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, instrument === 'lead' ? 0.08 : 0.15); setTimeout(() => g.disconnect(), 2500); } };
};

const trackInstrument = (t) => t.instrument || DEFAULT_INSTRUMENT;

/** Scheduled playback of a lesson/project (preview). Honors per-track instrument/volume/mute/solo. */
export function playLesson(synth, lesson, fromBeat = 0) {
  synth.init(); synth.resume();
  const ctx = synth.ctx; const bus = ctx.createGain(); bus.connect(synth.master);
  const bps = lesson.bpm / 60; const t0 = ctx.currentTime + 0.1;
  const prev = synth.out; synth.out = bus;
  scheduleTracks(synth, lesson, fromBeat, 0.1);
  synth.out = prev;
  return { ctx, t0, fromBeat, bps, stop() { bus.gain.cancelScheduledValues(0); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => bus.disconnect(), 300); }, beat() { return fromBeat + (ctx.currentTime - t0) * bps; } };
}

export function scheduleTracks(synth, lesson, fromBeat = 0, lead = 0) {
  const bps = lesson.bpm / 60; const solo = lesson.tracks.some((t) => t.solo);
  for (const tr of lesson.tracks) {
    if (tr.mute || (solo && !tr.solo)) continue;
    const vol = tr.vol ?? 0.8;
    for (const n of tr.notes) {
      if (n.t + n.d <= fromBeat) continue;
      synth.noteOn(n.midi, 0.75 * vol, n.d / bps, Math.max(0, (n.t - fromBeat) / bps) + lead, trackInstrument(tr));
    }
  }
}
