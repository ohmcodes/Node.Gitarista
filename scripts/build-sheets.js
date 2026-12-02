// Compile scripts/sheets-src.js -> public/sheets/starter/*.json and rebuild index.json
// Tokens are parsed here (pitch names or explicit string/fret positions, see the header of sheets-src.js), then every track is run
// through assignPositions() so each note ships with an {s, f} position.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import src from './sheets-src.js';
import { rebuildIndex } from '../functions/notation.js';
import { assignPositions, positionsFor, midiAt, tuningMidi, MAX_FRET } from '../public/js/shared/fretboard.js';
import { finalizeLesson, validateLesson } from '../public/js/shared/lesson.js';

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const round = (x) => Math.round(x * 1000) / 1000;

export function pitchToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note "${name}"`);
  return 12 * (parseInt(m[3], 10) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** "C4:1 3/2+2/3:0.5 R:1/3 | ..." -> [{t, d, midi, s?, f?}] (beats). */
export function parseTrack(text, tuning) {
  const notes = []; let t = 0;
  for (const tok of text.replace(/\|/g, ' ').trim().split(/\s+/)) {
    if (!tok) continue;
    const [what, durStr] = tok.split(':');
    const d = durStr.includes('/') ? durStr.split('/').map(Number).reduce((a, b) => a / b) : parseFloat(durStr);
    if (!(d > 0)) throw new Error(`Bad duration in "${tok}"`);
    if (what !== 'R') {
      for (const item of what.split('+')) {
        const p = /^([1-6])\/(\d{1,2})$/.exec(item);
        if (p) {
          const s = +p[1], f = +p[2]; if (f > MAX_FRET) throw new Error(`Fret out of range in "${tok}"`);
          notes.push({ t: round(t), d: round(d * 0.98), midi: midiAt(s, f, tuning), s, f });
        } else notes.push({ t: round(t), d: round(d * 0.98), midi: pitchToMidi(item) });
      }
    }
    t += d;
  }
  return notes;
}

/** Beginner-friendly default: a lone note with no explicit position takes its lowest-fret spot (first position, open strings first);
 *  assignPositions() then only has to place the chords and keep everything else. */
function lowPositions(notes, tuning) {
  for (const n of notes) {
    if (n.s != null || notes.some((m) => m !== n && Math.abs(m.t - n.t) < 0.02)) continue;
    const p = positionsFor(n.midi, tuning)[0]; if (p) { n.s = p.s; n.f = p.f; }
  }
  return notes;
}

export function compileSheet(s) {
  const tuning = tuningMidi(s.tuning || 'standard');
  const tracks = [];
  if (s.lead) tracks.push({ part: 'lead', role: 'melody', notes: assignPositions(lowPositions(parseTrack(s.lead, tuning), tuning), tuning) });
  if (s.rhythm) tracks.push({ part: 'rhythm', role: 'chords', notes: assignPositions(lowPositions(parseTrack(s.rhythm, tuning), tuning), tuning) });
  const lesson = finalizeLesson({
    id: s.id, title: s.title, composer: s.composer, genre: s.genre, level: s.level, bpm: s.bpm, key: s.key, timeSig: s.timeSig || [4, 4],
    tuning: s.tuning || 'standard', parts: [], tracks,
    license: s.license, source: s.source || 'Gitarista starter pack', creator: s.creator || 'Gitarista',
  });
  const err = validateLesson(lesson);
  if (err) throw new Error(`${s.id}: ${err}`);
  return lesson;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.join(root, 'public', 'sheets');
  const out = path.join(dir, 'starter');
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (f.endsWith('.json') && !src.some((s) => `${s.id}.json` === f)) fs.rmSync(path.join(out, f)); // drop sheets no longer in the source
  for (const s of src) fs.writeFileSync(path.join(out, `${s.id}.json`), JSON.stringify(compileSheet(s)));
  console.log(`compiled ${src.length} starter sheets; index has ${rebuildIndex(dir)} total`);
}
