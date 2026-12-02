// Guitar fretboard model, shared by the browser (stage, editor, importers) and the server (validation). No DOM, no Node APIs.
// Conventions (used everywhere in the app):
//   * String numbers follow tab/guitar usage: string 1 = the thinnest (high e), string 6 = the thickest (low E).
//   * A tuning is an array of 6 MIDI numbers ordered low -> high, i.e. index 0 is string 6 and index 5 is string 1.
//   * Frets run 0 (open string) .. MAX_FRET. Fretting-hand fingers: 1 index, 2 middle, 3 ring, 4 pinky, 0 = open string.
//   * A note is {t, d, midi, s?, f?}: `midi` is the sounding pitch (the source of truth for the mic and the synth);
//     `s` + `f` are the chosen position. When they are missing, assignPositions() picks them.
export const MAX_FRET = 24;
export const STRINGS = 6;

export const TUNINGS = {
  standard: { name: 'Standard (E A D G B e)', midi: [40, 45, 50, 55, 59, 64] },
  dropD: { name: 'Drop D (D A D G B e)', midi: [38, 45, 50, 55, 59, 64] },
  halfDown: { name: 'Half step down (Eb Ab Db Gb Bb eb)', midi: [39, 44, 49, 54, 58, 63] },
  dadgad: { name: 'DADGAD', midi: [38, 45, 50, 55, 57, 62] },
  openG: { name: 'Open G (D G D G B D)', midi: [38, 43, 50, 55, 59, 62] },
  openD: { name: 'Open D (D A D F# A D)', midi: [38, 45, 50, 54, 57, 62] },
};
export const DEFAULT_TUNING = 'standard';
export const tuningMidi = (id) => (TUNINGS[id] || TUNINGS[DEFAULT_TUNING]).midi;

/** Lowest / highest pitch any supported tuning can sound (validation range). */
export const MIN_MIDI = 36; // C2 (drop-C territory)
export const MAX_MIDI = 92; // G#6: 24th fret of the thinnest string in the highest tuning

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (m) => NAMES[((m % 12) + 12) % 12];
export const noteNameOct = (m) => noteName(m) + (Math.floor(m / 12) - 1);
/** Open-string note names, thickest string first: ['E','A','D','G','B','E']. */
export const stringNames = (tuning) => tuning.map((m) => noteName(m));

/** MIDI note sounded by string s (1..6, 1 = thinnest) at fret f. */
export const midiAt = (s, f, tuning = TUNINGS.standard.midi) => tuning[STRINGS - s] + f;
/** String number (1..6) for a tuning array index (0 = lowest string = string 6). */
export const stringOfIndex = (i) => STRINGS - i;

/** All playable {s, f} positions for a pitch, fewest-fret first. */
export function positionsFor(midi, tuning = TUNINGS.standard.midi) {
  const out = [];
  for (let i = 0; i < STRINGS; i++) {
    const f = midi - tuning[i];
    if (f >= 0 && f <= MAX_FRET) out.push({ s: STRINGS - i, f });
  }
  return out.sort((a, b) => a.f - b.f || b.s - a.s);
}

/** Is the note's stored {s,f} a real position that sounds `midi` in this tuning? */
export const hasPosition = (n, tuning) => Number.isInteger(n.s) && Number.isInteger(n.f) && n.s >= 1 && n.s <= STRINGS && n.f >= 0 && n.f <= MAX_FRET && midiAt(n.s, n.f, tuning) === n.midi;

const posCost = (f) => f * 0.04; // prefer the low, open positions slightly

// Candidate ways to play one simultaneous group of notes (a chord or a single note): one position per note, distinct strings,
// fretted notes within a 4-fret hand span. Notes that already carry a valid {s,f} are fixed. Returns [{pos:[{s,f}], lo, hi, cost}].
function candidates(notes, tuning) {
  const opts = notes.map((n) => (hasPosition(n, tuning) ? [{ s: n.s, f: n.f }] : positionsFor(n.midi, tuning)));
  const out = []; const used = new Set(); const pick = [];
  const rec = (i) => {
    if (out.length > 400) return;
    if (i === notes.length) {
      const fretted = pick.filter((p) => p.f > 0).map((p) => p.f);
      const lo = fretted.length ? Math.min(...fretted) : 0, hi = fretted.length ? Math.max(...fretted) : 0;
      const span = hi - lo;
      if (span > 4 && !pick.some((p, k) => hasPosition(notes[k], tuning))) return; // unreachable stretch (unless the author fixed it)
      out.push({ pos: pick.map((p) => ({ ...p })), lo, hi, cost: span * 0.8 + pick.reduce((a, p) => a + posCost(p.f), 0) / pick.length });
      return;
    }
    for (const p of opts[i]) {
      if (used.has(p.s)) continue;
      used.add(p.s); pick.push(p); rec(i + 1); pick.pop(); used.delete(p.s);
    }
  };
  rec(0);
  if (!out.length) { // impossible chord (too wide / not enough strings): fall back to the best single position per note
    out.push({ pos: opts.map((o) => o[0] || { s: 1, f: 0 }), lo: 0, hi: 0, cost: 50 });
  }
  return out.sort((a, b) => a.cost - b.cost).slice(0, 14);
}

/**
 * Chooses {s, f} for every event (keeps valid ones the author set) and a fretting-hand `finger` (0 open, 1-4).
 * A small dynamic program over simultaneous groups minimises how far the fretting hand has to travel.
 * Events need {t, midi}; they are modified in place and returned.
 */
export function assignPositions(events, tuning = TUNINGS.standard.midi) {
  const sorted = events.slice().sort((a, b) => a.t - b.t || a.midi - b.midi);
  const groups = [];
  for (const e of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g.t - e.t) < 0.02) g.evs.push(e); else groups.push({ t: e.t, evs: [e] });
  }
  if (!groups.length) return events;
  const C = groups.map((g) => candidates(g.evs, tuning));
  const centre = (c) => (c.lo + c.hi) / 2;
  const best = C.map((cs) => cs.map(() => ({ cost: 0, from: -1 })));
  for (let i = 0; i < C.length; i++) {
    C[i].forEach((c, j) => {
      if (i === 0) { best[i][j] = { cost: c.cost, from: -1 }; return; }
      let bc = Infinity, bf = 0;
      C[i - 1].forEach((q, k) => {
        const open = c.hi === 0 || q.hi === 0; // open strings need no hand movement
        const move = open ? 0 : Math.abs(centre(c) - centre(q));
        const cost = best[i - 1][k].cost + (move > 4 ? 2 + move * 0.9 : move * 0.6);
        if (cost < bc) { bc = cost; bf = k; }
      });
      best[i][j] = { cost: bc + c.cost, from: bf };
    });
  }
  let j = 0; const last = best[C.length - 1]; last.forEach((b, k) => { if (b.cost < last[j].cost) j = k; });
  const chosen = new Array(C.length);
  for (let i = C.length - 1; i >= 0; i--) { chosen[i] = C[i][j]; j = best[i][j].from; }
  let handPos = 1; // fret under the index finger
  groups.forEach((g, i) => {
    const c = chosen[i];
    g.evs.forEach((e, k) => { e.s = c.pos[k].s; e.f = c.pos[k].f; });
    const fretted = c.pos.filter((p) => p.f > 0);
    if (fretted.length) { // keep the hand where it is while the notes stay within reach, otherwise re-anchor on the lowest fret
      const lo = c.lo, hi = c.hi;
      if (!(lo >= handPos && hi <= handPos + 3)) handPos = lo;
    }
    g.evs.forEach((e) => { e.finger = e.f === 0 ? 0 : Math.max(1, Math.min(4, e.f - handPos + 1)); });
  });
  return events;
}

/** Shapes of the common open chords for the chord helper: name -> frets per string, thickest first (null = muted). */
export const CHORD_SHAPES = {
  C: [null, 3, 2, 0, 1, 0], D: [null, null, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], G: [3, 2, 0, 0, 0, 3], A: [null, 0, 2, 2, 2, 0],
  Am: [null, 0, 2, 2, 1, 0], Dm: [null, null, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1], B7: [null, 2, 1, 2, 0, 2],
  G7: [3, 2, 0, 0, 0, 1], C7: [null, 3, 2, 3, 1, 0], D7: [null, null, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], A7: [null, 0, 2, 0, 2, 0],
};
/** Chord name -> array of MIDI notes in the given tuning (muted strings skipped). */
export function chordMidis(name, tuning = TUNINGS.standard.midi) {
  const shape = CHORD_SHAPES[name]; if (!shape) return [];
  return shape.map((f, i) => (f == null ? null : tuning[i] + f)).filter((m) => m != null);
}
