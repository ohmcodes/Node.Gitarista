// Pure note detection on an FFT magnitude spectrum (dB). Shared by the mic and the tests.
// Design (see docs/GUIDELINES.md): we do not free-transcribe; we check each candidate MIDI note's
// fundamental against the local noise floor. Works for chords, no pitch-tracking state needed.
export const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);

function median(arr) {
  const a = Array.from(arr).sort((x, y) => x - y);
  return a[a.length >> 1];
}

/**
 * @param {Float32Array} db  frequency data in dB (AnalyserNode.getFloatFrequencyData)
 * @param {number} sampleRate
 * @param {number} fftSize
 * @param {number[]} midis candidate notes
 * @param {{minDb?:number, prominence?:number}} opt  sensitivity (lower minDb / prominence = more sensitive)
 * @returns {Map<number, number>} active midi -> peak dB
 */
export function detectNotes(db, sampleRate, fftSize, midis, opt = {}) {
  const minDb = opt.minDb ?? -80;
  const prom = opt.prominence ?? 14;
  // Notes the lesson is waiting for get a lower bar (we only have to confirm them, not discover them): in a real chord the
  // partials of the other strings, room reverb and a quiet string all push a genuine note below the free-detection threshold.
  const expected = opt.expected instanceof Set ? opt.expected : null;
  const binHz = sampleRate / fftSize;
  const cand = new Map();
  for (const m of midis) {
    const f = midiToFreq(m);
    const lo = Math.max(1, Math.floor((f * 2 ** (-0.45 / 12)) / binHz));
    const hi = Math.min(db.length - 2, Math.ceil((f * 2 ** (0.45 / 12)) / binHz));
    if (hi < lo) continue;
    let peak = -Infinity;
    for (let i = lo; i <= hi; i++) if (db[i] > peak) peak = db[i];
    const wlo = Math.max(1, Math.floor((f * 2 ** (-4 / 12)) / binHz));
    const whi = Math.min(db.length - 2, Math.ceil((f * 2 ** (4 / 12)) / binHz));
    const floor = median(db.subarray(wlo, whi + 1));
    const exp = expected?.has(m);
    if (peak > (exp ? minDb - 8 : minDb) && peak - floor > (exp ? prom * 0.6 : prom)) cand.set(m, peak);
  }
  // Suppress partial ghosts. A plucked guitar string has strong upper partials: the 2nd lands on the note one octave up,
  // the 3rd on an octave + fifth up, the 4th two octaves up. A candidate that sits that far above a clearly louder note is
  // explained away. An *expected* note (an octave or power-chord shape played on purpose) is only dropped when it is far
  // weaker than the note below (a true partial is typically 6-12 dB down; a genuinely played octave is within a few dB).
  const GHOSTS = [[12, 3, 9], [19, 7, 14], [24, 9, 16]]; // [semitones below, margin (dB) when free, margin when expected]
  const out = new Map();
  for (const [m, p] of cand) {
    let ghost = false;
    for (const [d, free, exp] of GHOSTS) {
      const below = cand.get(m - d);
      if (below !== undefined && p < below - (expected?.has(m) ? exp : free)) { ghost = true; break; }
    }
    if (!ghost) out.set(m, p);
  }
  return out;
}
