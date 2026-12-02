import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNINGS, tuningMidi, midiAt, positionsFor, assignPositions, hasPosition, noteName, noteNameOct, stringNames, chordMidis, MAX_FRET } from '../public/js/shared/fretboard.js';
import { validateLesson, blankLesson, finalizeLesson } from '../public/js/shared/lesson.js';
import { clampMidi, groupTracks, guitarTracks } from '../public/js/shared/guitarize.js';

const STD = tuningMidi('standard');
const ev = (t, midi, extra = {}) => ({ t, d: 1, midi, ...extra });

test('tunings and note names', () => {
  assert.deepEqual(STD, [40, 45, 50, 55, 59, 64]);
  assert.equal(midiAt(6, 0), 40); assert.equal(midiAt(1, 12), 76); assert.equal(midiAt(3, 2, tuningMidi('dropD')), 57);
  assert.equal(tuningMidi('nope'), STD, 'unknown id falls back to standard');
  assert.deepEqual(stringNames(STD), ['E', 'A', 'D', 'G', 'B', 'E']); assert.equal(noteName(61), 'C#'); assert.equal(noteNameOct(40), 'E2');
});

test('positionsFor lists every playable string/fret, fewest frets first', () => {
  const p = positionsFor(64);
  assert.deepEqual(p, [{ s: 1, f: 0 }, { s: 2, f: 5 }, { s: 3, f: 9 }, { s: 4, f: 14 }, { s: 5, f: 19 }, { s: 6, f: 24 }]);
  assert.deepEqual(positionsFor(40), [{ s: 6, f: 0 }], 'lowest note of standard tuning has one home');
  assert.deepEqual(positionsFor(88), [{ s: 1, f: MAX_FRET }]);
  assert.deepEqual(positionsFor(89), []); assert.deepEqual(positionsFor(39), []);
  for (const q of positionsFor(55)) assert.equal(midiAt(q.s, q.f), 55);
});

test('assignPositions: open strings stay open', () => {
  const evs = STD.map((m, i) => ev(i, m));
  assignPositions(evs);
  assert.deepEqual(evs.map((e) => [e.s, e.f, e.finger]), [[6, 0, 0], [5, 0, 0], [4, 0, 0], [3, 0, 0], [2, 0, 0], [1, 0, 0]]);
});

test('assignPositions: a chord gets distinct strings within a 4-fret span', () => {
  for (const chord of [[48, 52, 55, 60, 64], [40, 47, 52, 56, 59, 64], [43, 47, 50, 55, 59, 67]]) {
    const evs = chord.map((m) => ev(0, m)); assignPositions(evs);
    assert.equal(new Set(evs.map((e) => e.s)).size, chord.length, 'one note per string');
    for (const e of evs) assert.equal(midiAt(e.s, e.f), e.midi);
    const fretted = evs.filter((e) => e.f > 0).map((e) => e.f);
    assert.ok(Math.max(...fretted) - Math.min(...fretted) <= 4, `span of ${chord}`);
    for (const e of evs) assert.ok(e.finger >= 0 && e.finger <= 4);
  }
});

test('assignPositions: author-fixed string/fret is honoured, a wrong one is replaced', () => {
  const fixed = ev(0, 64, { s: 2, f: 5 }); assignPositions([fixed]);
  assert.deepEqual([fixed.s, fixed.f], [2, 5], 'open e was cheaper but the author chose 2nd string, 5th fret');
  const wrong = ev(0, 64, { s: 2, f: 7 }); assignPositions([wrong]);
  assert.ok(hasPosition(wrong, STD), 'fret 7 on the B string is not E4, so it is re-picked');
  assert.deepEqual([wrong.s, wrong.f], [1, 0]);
});

test('assignPositions: alternate tunings', () => {
  const dropD = tuningMidi('dropD'); const low = ev(0, 38); assignPositions([low], dropD);
  assert.deepEqual([low.s, low.f], [6, 0], 'D2 is the open low string in drop D');
  assert.deepEqual(positionsFor(38), [], 'and does not exist in standard tuning');
  const dadgad = tuningMidi('dadgad'); const n = ev(0, 62); assignPositions([n], dadgad);
  assert.deepEqual([n.s, n.f], [1, 0], 'open high D in DADGAD');
  assert.equal(Object.keys(TUNINGS).length, 6);
});

test('assignPositions never makes the fretting hand leap for a scale', () => {
  const scale = [64, 65, 67, 69, 71, 72, 74, 76].map((m, i) => ev(i, m)); assignPositions(scale);
  for (const e of scale) assert.ok(hasPosition(e, STD));
  for (let i = 1; i < scale.length; i++) assert.ok(Math.abs(scale[i].f - scale[i - 1].f) <= 4, JSON.stringify(scale.map((e) => [e.s, e.f])));
});

test('chordMidis follows the tuning', () => {
  assert.deepEqual(chordMidis('E'), [40, 47, 52, 56, 59, 64]);
  assert.deepEqual(chordMidis('Am'), [45, 52, 57, 60, 64]); assert.deepEqual(chordMidis('Nope'), []);
});

const lesson = (over = {}) => ({ title: 'x', level: 'beginner', bpm: 100, license: 'CC0', tuning: 'standard', tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60 }] }], ...over });

test('validateLesson', () => {
  assert.equal(validateLesson(lesson()), null);
  assert.equal(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 64, s: 1, f: 0 }] }, { part: 'rhythm', notes: [{ t: 0, d: 1, midi: 40 }] }] })), null);
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'X', notes: [] }] })), 'bad part');
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 30 }] }] })), 'below guitar range');
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 93 }] }] })), 'above guitar range');
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60, s: 7, f: 0 }] }] })), 'string 7');
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60, s: 3, f: 25 }] }] })), 'fret 25');
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60, s: 3 }] }] })), 'string without fret');
  assert.ok(validateLesson(lesson({ tuning: 'ukulele' })), 'unknown tuning');
  assert.ok(validateLesson(lesson({ bpm: 5 }))); assert.ok(validateLesson(lesson({ tracks: [] })));
  assert.ok(validateLesson(lesson({ tracks: [{ part: 'lead', notes: [] }] })), 'needs a note');
  assert.ok(validateLesson(lesson({ license: 'All rights reserved' }), { share: true }));
  assert.equal(validateLesson(lesson(), { share: true }), null);
});

test('finalizeLesson keeps positions and derives parts / range', () => {
  const l = finalizeLesson({ ...blankLesson(), tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 64, s: 1, f: 0 }] }, { part: 'rhythm', notes: [{ t: 1, d: 2, midi: 40 }] }, ] });
  assert.deepEqual(l.parts, ['lead', 'rhythm']); assert.deepEqual([l.minMidi, l.maxMidi, l.duration, l.noteCount], [40, 64, 3, 2]);
  assert.deepEqual([l.tracks[0].notes[0].s, l.tracks[0].notes[0].f], [1, 0]); assert.equal(l.tracks[1].notes[0].s, undefined);
});

test('importers: clamp to 40-88 and map tracks to lead / rhythm with positions', () => {
  assert.deepEqual([30, 39, 40, 88, 89, 100].map(clampMidi), [42, 51, 40, 88, 77, 88]);
  const g = groupTracks([[ev(0, 72), ev(1, 74)], [ev(0, 48)]]); assert.equal(g.lead[0].midi, 72); assert.equal(g.rhythm[0].midi, 48);
  const tr = guitarTracks({ lead: [ev(0, 100), ev(1, 64, { s: 2, f: 5 })], rhythm: [ev(0, 30)] });
  assert.deepEqual(tr.map((t) => t.part), ['lead', 'rhythm']);
  assert.equal(tr[0].notes[0].midi, 88); assert.equal(tr[1].notes[0].midi, 42);
  for (const n of tr.flatMap((t) => t.notes)) assert.ok(hasPosition(n, STD));
  assert.deepEqual([tr[0].notes[1].s, tr[0].notes[1].f], [2, 5], 'fixed position kept when the pitch did not move');
});
