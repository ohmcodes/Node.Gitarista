import { TUNINGS, MIN_MIDI, MAX_MIDI, MAX_FRET } from './fretboard.js';
// Pure lesson helpers shared by the browser (editor, importers) and the server (validation). No DOM, no Node APIs.
export const GENRES = ['classical', 'baroque', 'romantic', 'folk', 'nursery', 'pop', 'rock', 'jazz', 'blues', 'flamenco', 'holiday', 'worship', 'easter', 'technique', 'modern', 'other'];
export const LEVELS = ['beginner', 'intermediate', 'advanced', 'pro'];
export const SHARE_LICENSES = ['CC0', 'CC-BY 4.0', 'CC-BY-SA 4.0', 'Public Domain'];

export function blankLesson() {
  return {
    id: '', title: 'Untitled', composer: '', genre: 'other', level: 'beginner', bpm: 100, key: 'C', timeSig: [4, 4],
    tuning: 'standard', parts: ['lead', 'rhythm'], tracks: [{ part: 'lead', role: 'melody', notes: [] }, { part: 'rhythm', role: 'chords', notes: [] }],
    license: 'CC0', source: 'Created in Gitarista', creator: '',
  };
}

const r3 = (x) => Math.round(x * 1000) / 1000;

/** Recompute derived metadata (range, duration, hands) and normalize notes. Returns a new object. */
export function finalizeLesson(s) {
  const tracks = s.tracks.map((t) => ({
    ...t,
    notes: t.notes.map((n) => ({ t: r3(n.t), d: r3(n.d), midi: n.midi, ...(Number.isInteger(n.s) && Number.isInteger(n.f) ? { s: n.s, f: n.f } : {}), ...(n.lyric ? { lyric: String(n.lyric).slice(0, 24) } : {}) }))
      .sort((a, b) => a.t - b.t || a.midi - b.midi),
  }));
  const all = tracks.flatMap((t) => t.notes);
  return {
    ...s, tracks, parts: tracks.filter((t) => t.notes.length).map((t) => t.part),
    minMidi: all.length ? Math.min(...all.map((n) => n.midi)) : 52,
    maxMidi: all.length ? Math.max(...all.map((n) => n.midi)) : 64,
    duration: all.length ? r3(Math.max(...all.map((n) => n.t + n.d))) : 0,
    noteCount: all.length,
  };
}

/** Returns an error string, or null if the lesson is safe to store/share. */
export function validateLesson(s, { share = false } = {}) {
  if (!s || typeof s !== 'object') return 'Not a lesson';
  const str = (v, max) => typeof v === 'string' && v.length <= max;
  if (!str(s.title, 80) || !s.title.trim()) return 'Title is required (max 80 chars)';
  if (!str(s.composer || '', 80)) return 'Composer too long';
  if (!LEVELS.includes(s.level)) return 'Bad level';
  if (s.tuning != null && !TUNINGS[s.tuning]) return 'Unknown tuning';
  if (!(s.bpm >= 30 && s.bpm <= 240)) return 'BPM must be 30-240';
  if (!Array.isArray(s.tracks) || s.tracks.length < 1 || s.tracks.length > 2) return 'Need 1-2 tracks (lead / rhythm)';
  let count = 0;
  for (const t of s.tracks) {
    if (t.part !== 'lead' && t.part !== 'rhythm') return 'Bad part';
    if (!Array.isArray(t.notes)) return 'Bad notes';
    for (const n of t.notes) {
      count++;
      if (!Number.isInteger(n.midi) || n.midi < MIN_MIDI || n.midi > MAX_MIDI) return 'Note out of guitar range';
      if ((n.s != null || n.f != null) && !(Number.isInteger(n.s) && n.s >= 1 && n.s <= 6 && Number.isInteger(n.f) && n.f >= 0 && n.f <= MAX_FRET)) return 'Bad string/fret';
      if (!(n.t >= 0 && n.t <= 4000) || !(n.d >= 0.03 && n.d <= 64)) return 'Bad note timing';
      if (n.lyric != null && !str(n.lyric, 24)) return 'Lyric too long';
    }
  }
  if (count < 1) return 'Add at least one note';
  if (count > 8000) return 'Too many notes (max 8000)';
  if (share && !SHARE_LICENSES.includes(s.license)) return 'Pick a sharing license';
  return null;
}

/** Duration in beats -> nearest printable value [beats, dots]. */
export const NOTE_VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25];
export function nearestValue(d) {
  let best = NOTE_VALUES[0]; let diff = 1e9;
  for (const v of NOTE_VALUES) { const e = Math.abs(v - d / 0.98); if (e < diff) { diff = e; best = v; } }
  return best;
}
