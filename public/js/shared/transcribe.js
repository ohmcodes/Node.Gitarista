// Audio -> notes: a dependency-free, offline "beta" transcriber for clean solo guitar recordings (single notes work best, chords are heuristic).
// Method: windowed FFT per frame -> the same expected-note spectrum check used by the live mic (detectNotes) ->
// per-note on/off tracking with re-strike detection. Polyphonic but heuristic; noisy or dense mixes need cleanup in the editor.
import { detectNotes } from '../mic/detect.js';
import { finalizeLesson } from './lesson.js';
import { levelOf } from './midi.js';
import { splitLeadRhythm, guitarTracks, GUITAR_LO, GUITAR_HI } from './guitarize.js';

/** In-place radix-2 FFT. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Mono samples (Float32Array) -> [{t,d,midi}] in seconds. Async + yields so the UI stays alive. */
export async function transcribe(x, sr, o = {}) {
  const N = o.fft || 8192, hop = o.hop || 512, lo = o.lo ?? GUITAR_LO, hi = o.hi ?? GUITAR_HI, rel = o.rel ?? 38, prom = o.prom ?? 14;
  const midis = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), db = new Float32Array(N / 2);
  const frames = Math.max(0, Math.floor((x.length - N) / hop) + 1);
  const spectrum = (f) => {
    const off = f * hop; for (let i = 0; i < N; i++) { re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im); let peak = -200;
    for (let k = 0; k < N / 2; k++) { const v = 20 * Math.log10(Math.hypot(re[k], im[k]) / (N / 4) + 1e-9); db[k] = v; if (v > peak) peak = v; }
    return peak;
  };
  // pass 1: loudest frame (sampled) sets the absolute threshold
  let loud = -200; for (let f = 0; f < frames; f += 6) loud = Math.max(loud, spectrum(f));
  const minDb = Math.max(loud - rel, -90);
  const open = new Map(); const notes = []; const lastPeak = new Map();
  // A note is first detected once ~25% of the window contains it, so it started ~0.7 windows after the frame start;
  // it stops being detected when ~25% remains, i.e. it ended ~0.3 windows after that frame's start.
  const tStart = (f) => (f === 0 ? 0 : (f * hop + 0.7 * N) / sr), tEnd = (f) => (f * hop + 0.3 * N) / sr;
  const close = (m, f) => { const s = open.get(m); open.delete(m); const d = s ? tEnd(f) - tStart(s.f) : 0; if (s && f - s.f >= (o.minFrames ?? 3) && d >= (o.minDur ?? 0.08)) notes.push({ t: tStart(s.f), d, midi: m }); };
  for (let f = 0; f < frames; f++) {
    spectrum(f);
    const act = detectNotes(db, sr, N, midis, { minDb, prominence: prom });
    // spectral-leakage gate: real notes are within ~24 dB of the frame's strongest note; sidelobes are far weaker
    let top = -200; for (const p of act.values()) if (p > top) top = p;
    for (const [m, p] of act) if (p < top - (o.frameRel ?? 24)) act.delete(m);
    for (const [m, p] of act) {
      const prev = lastPeak.get(m);
      if (open.has(m) && prev !== undefined && p - prev >= (o.restrike ?? 8)) { close(m, f); open.set(m, { f }); } // re-struck string
      else if (!open.has(m)) open.set(m, { f });
      lastPeak.set(m, p); open.get(m).miss = 0;
    }
    for (const m of [...open.keys()]) if (!act.has(m)) { const s = open.get(m); s.miss = (s.miss || 0) + 1; if (s.miss >= (o.gap ?? 3)) { close(m, f - s.miss + 1); lastPeak.delete(m); } }
    if (f % 150 === 0) { o.onProgress?.(f / frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  for (const m of [...open.keys()]) close(m, frames);
  o.onProgress?.(1);
  return notes.sort((a, b) => a.t - b.t || a.midi - b.midi);
}

/** Guess a tempo by how well onsets align to an eighth-note grid (50-160 BPM). */
export function guessBpm(notes) {
  if (notes.length < 4) return 100;
  let best = 100, bs = -1;
  for (let bpm = 50; bpm <= 160; bpm++) {
    let s = 0; for (const n of notes) s += Math.cos(4 * Math.PI * ((n.t * bpm) / 60));
    s /= notes.length; s *= 1 - Math.abs(bpm - 100) / 400; // mild preference for common tempos
    if (s > bs) { bs = s; best = bpm; }
  }
  return best;
}

/** Seconds-based notes -> lesson (quantized to 1/8 beat). */
export function notesToLesson(notes, bpm, meta = {}) {
  const q = (b) => Math.round(b * 8) / 8; const all = [];
  for (const n of notes) all.push({ t: q((n.t * bpm) / 60), d: Math.max(0.125, q((n.d * bpm) / 60)) * 0.98, midi: n.midi });
  const tracks = guitarTracks(splitLeadRhythm(all), 'standard'); // top note of each onset = lead, the rest = rhythm; clamped + fretted
  const l = finalizeLesson({ id: '', title: meta.title || 'Transcribed recording', composer: meta.composer || '', genre: 'other', level: 'intermediate', bpm, key: '', timeSig: [4, 4], tuning: 'standard', tracks, license: meta.license || 'Personal use', source: meta.source || 'Transcribed from audio', creator: meta.creator || '' });
  l.level = l.noteCount ? levelOf(l) : 'beginner';
  return l;
}

/** Stereo -> mono. center cancel (L-R) suppresses centered vocals (and any centered guitar!), so it is optional. */
export function toMono(buffer, centerCancel = false) {
  const L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L; const out = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) out[i] = centerCancel && R !== L ? (L[i] - R[i]) * 0.5 : (L[i] + R[i]) * 0.5;
  return out;
}
