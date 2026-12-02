// Helpers every importer (MIDI, MusicXML, audio) uses to turn loose notes into guitar lesson tracks.
// Pure, no DOM / Node APIs. Steps: clamp to the guitar range by octave shifts -> map to lead / rhythm -> assign string + fret.
import { assignPositions, tuningMidi, DEFAULT_TUNING } from './fretboard.js';

export const GUITAR_LO = 40; // E2, open low E in standard tuning
export const GUITAR_HI = 88; // E6, 24th fret of the thinnest string

/** Octave-shift a pitch into the guitar range (40-88). */
export function clampMidi(m) {
  while (m < GUITAR_LO) m += 12;
  while (m > GUITAR_HI) m -= 12;
  return m;
}

/** One track holding several voices: the top note of every onset becomes the lead; the rest of a chord is rhythm. */
export function splitLeadRhythm(notes) {
  const byT = new Map();
  for (const n of notes) { const k = Math.round(n.t * 96); if (!byT.has(k)) byT.set(k, []); byT.get(k).push(n); }
  const lead = [], rhythm = [];
  for (const g of byT.values()) {
    g.sort((a, b) => b.midi - a.midi);
    lead.push(g[0]); rhythm.push(...g.slice(1));
  }
  return { lead, rhythm };
}

/** Several tracks (arrays of notes): the higher-sounding half is the lead, the lower half the rhythm. A single track is split per onset. */
export function groupTracks(arrays) {
  const live = arrays.filter((a) => a.length);
  if (!live.length) return { lead: [], rhythm: [] };
  if (live.length === 1) return splitLeadRhythm(live[0]);
  const ranked = live.map((a) => ({ a, mean: a.reduce((s, n) => s + n.midi, 0) / a.length })).sort((x, y) => y.mean - x.mean);
  const half = Math.ceil(ranked.length / 2);
  const lead = [], rhythm = [];
  ranked.forEach((x, i) => (i < half ? lead : rhythm).push(...x.a));
  return { lead, rhythm };
}

/**
 * {lead:[note], rhythm:[note]} -> lesson tracks. Notes need {t, d, midi}; optional {s, f} are kept when they still match the pitch.
 * Pitches are clamped to the guitar range, exact duplicates are dropped, and positions are assigned for the whole lesson at once.
 */
export function guitarTracks({ lead = [], rhythm = [] }, tuningId = DEFAULT_TUNING) {
  const tuning = tuningMidi(tuningId);
  const prep = (arr) => {
    const seen = new Set(); const out = [];
    for (const n of arr) {
      const midi = clampMidi(n.midi); const shifted = midi !== n.midi;
      const k = `${Math.round(n.t * 96)}|${midi}`; if (seen.has(k)) continue; seen.add(k);
      const o = { ...n, midi }; if (shifted) { delete o.s; delete o.f; } out.push(o);
    }
    return out.sort((a, b) => a.t - b.t || a.midi - b.midi);
  };
  const L = prep(lead), R = prep(rhythm);
  assignPositions([...L, ...R], tuning);
  for (const n of [...L, ...R]) delete n.finger; // fingering is derived at play time, not stored
  const tracks = [];
  if (L.length) tracks.push({ part: 'lead', role: 'melody', notes: L });
  if (R.length) tracks.push({ part: 'rhythm', role: 'chords', notes: R });
  return tracks;
}
