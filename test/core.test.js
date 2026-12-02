import test from 'node:test';
import assert from 'node:assert/strict';
import { pitchToMidi, parseTrack, compileSheet } from '../scripts/build-sheets.js';
import { tuningMidi } from '../public/js/shared/fretboard.js';
import { detectNotes, midiToFreq } from '../public/js/mic/detect.js';
import src from '../scripts/sheets-src.js';

test('pitchToMidi', () => {
  assert.equal(pitchToMidi('E2'), 40); assert.equal(pitchToMidi('A4'), 69); assert.equal(pitchToMidi('F#3'), 54); assert.equal(pitchToMidi('Bb2'), 46);
});

test('parseTrack handles chords, rests, fractions and string/fret tokens', () => {
  const std = tuningMidi('standard');
  const n = parseTrack('C4:1 R:1 E4+G4:1/2', std);
  assert.deepEqual(n.map((x) => [x.t, x.midi]), [[0, 60], [2, 64], [2, 67]]);
  const tab = parseTrack('6/0:1 1/3+2/1:2', std);
  assert.deepEqual(tab.map((x) => [x.midi, x.s, x.f]), [[40, 6, 0], [67, 1, 3], [60, 2, 1]]);
  assert.throws(() => parseTrack('1/30:1', std));
});

test('all starter sheets compile with licenses', () => {
  for (const s of src) {
    const c = compileSheet(s);
    assert.ok(c.license && c.noteCount > 0, s.id);
    assert.ok(c.minMidi >= 40 && c.maxMidi <= 88, s.id);
    assert.ok(c.tracks.flatMap((t) => t.notes).every((n) => Number.isInteger(n.s) && Number.isInteger(n.f)), `${s.id} has positions`);
  }
});

// Build a fake FFT spectrum (dB) with peaks at the given notes.
function spectrum(midis, sr = 48000, fft = 16384, level = -40) {
  const db = new Float32Array(fft / 2).fill(-110); const hz = sr / fft;
  for (const m of midis) { const i = Math.round(midiToFreq(m) / hz); db[i] = level; db[i - 1] = level - 20; db[i + 1] = level - 20; }
  return db;
}
const range = Array.from({ length: 49 }, (_, i) => 40 + i); // guitar: E2..E6

test('detects a single note', () => {
  const a = detectNotes(spectrum([60]), 48000, 16384, range);
  assert.deepEqual([...a.keys()], [60]);
});
test('detects a chord', () => {
  const a = detectNotes(spectrum([60, 64, 67]), 48000, 16384, range);
  assert.deepEqual([...a.keys()].sort(), [60, 64, 67]);
});
test('silence detects nothing', () => {
  assert.equal(detectNotes(new Float32Array(8192).fill(-110), 48000, 16384, range).size, 0);
});

import { engrave, printHtml } from '../public/js/editor/engrave.js';
import { validateLesson, finalizeLesson, nearestValue } from '../public/js/shared/lesson.js';

test('lesson validation + finalize', () => {
  const l = { title: 'x', level: 'beginner', bpm: 100, license: 'CC0', tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60 }] }] };
  assert.equal(validateLesson(l), null);
  assert.ok(validateLesson({ ...l, bpm: 5 })); assert.ok(validateLesson({ ...l, tracks: [{ part: 'X', notes: [] }] }));
  const f = finalizeLesson(l); assert.deepEqual([f.minMidi, f.duration, f.noteCount], [60, 1, 1]);
  assert.equal(nearestValue(0.98), 1); assert.equal(nearestValue(1.47), 1.5);
});

test('engraver produces svg systems with notes and escapes text', () => {
  const l = { title: '<b>', composer: 'c', bpm: 90, level: 'beginner', license: 'CC0', timeSig: [4, 4],
    tracks: [{ part: 'lead', notes: Array.from({ length: 10 }, (_, i) => ({ t: i, d: 1, midi: 60 + (i % 5), lyric: i === 0 ? 'a<' : undefined })) }, { part: 'rhythm', notes: [{ t: 0, d: 4, midi: 48 }] }] };
  const sys = engrave(l); assert.equal(sys.length, 1);
  assert.ok(sys[0].startsWith('<svg') && (sys[0].match(/<ellipse/g) || []).length === 11);
  assert.ok(sys[0].includes('>TAB<') || (sys[0].match(/>[TAB]</g) || []).length === 3, 'TAB staff label'); assert.ok(/font-weight="bold" text-anchor="middle">\d+<\/text>/.test(sys[0]), 'fret numbers on the TAB staff');
  const html = printHtml(l); assert.ok(!html.includes('<b>') && html.includes('&lt;b&gt;') && html.includes('a&lt;'));
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { liveIndex } from '../functions/notation.js';

test('liveIndex notices sheets another container adds to a shared volume', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitarista-idx-'));
  const sheet = (id) => JSON.stringify({ id, title: id, license: 'CC0', parts: ['lead'], tracks: [{ part: 'lead', notes: [] }] });
  fs.mkdirSync(path.join(dir, 'starter')); fs.writeFileSync(path.join(dir, 'starter', 'a.json'), sheet('a'));
  assert.equal(JSON.parse(liveIndex(dir)).count, 1);
  fs.mkdirSync(path.join(dir, 'live')); fs.writeFileSync(path.join(dir, 'live', 'b.json'), sheet('b'));   // appears like a harvester-written file
  assert.equal(JSON.parse(liveIndex(dir)).count, 2);
  fs.writeFileSync(path.join(dir, 'live', 'c.json'), sheet('c'));
  assert.equal(JSON.parse(liveIndex(dir)).count, 3);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('expected octave in a chord is kept, a lone octave ghost is not', () => {
  const db = spectrum([48, 60]); const i60 = Math.round(midiToFreq(60) / (48000 / 16384)); db[i60] = -47; // C4 is 7 dB under C3 (guitar margins: ghost if >3 dB down free, >9 dB down when expected)
  assert.ok(!detectNotes(db, 48000, 16384, range).has(60), 'free detection treats it as a harmonic ghost');
  assert.ok(detectNotes(db, 48000, 16384, range, { expected: new Set([48, 60]) }).has(60), 'expected octave is accepted');
});
test('a weak expected note is confirmed with a lower bar', () => {
  const db = spectrum([60, 64, 67], 48000, 16384, -62); // quiet chord
  const free = detectNotes(db, 48000, 16384, range, { minDb: -60, prominence: 22 });
  const hint = detectNotes(db, 48000, 16384, range, { minDb: -60, prominence: 22, expected: new Set([60, 64, 67]) });
  assert.ok(free.size < 3 && hint.size === 3, `free ${free.size}, hinted ${hint.size}`);
});

import { keySignature } from '../public/js/editor/engrave.js';
test('engrave: key signature, rests, beams, ties', () => {
  const R = (t, d, midi) => ({ t, d, midi });
  const sheet = { title: 't', bpm: 100, timeSig: [4, 4], tracks: [
    { part: 'lead', notes: [R(0, 0.5, 67), R(0.5, 0.5, 69), R(1, 0.5, 71), R(1.5, 0.5, 66), R(2, 6, 74)] }, // F# => G major; last note crosses two barlines
    { part: 'rhythm', notes: [R(0, 1, 43)] }] };
  assert.equal(keySignature(sheet), 1); assert.equal(keySignature({ ...sheet, key: 'F' }), -1);
  const svg = engrave(sheet)[0];
  assert.ok(svg.includes('♯'), 'key signature sharp'); assert.ok(svg.includes('stroke-width="3.6"'), 'beam');
  assert.ok(/Q[\d. ]+ [\d.]+ [\d. -]+/.test(svg), 'tie arc'); assert.ok(svg.includes('(') && /\(\d+\)/.test(svg), 'tied-in fret is bracketed on the TAB');
  assert.ok(engrave({ ...sheet, tracks: [{ part: 'lead', notes: [R(0, 1, 64), R(2, 1, 67)] }] })[0].includes('l6 8.1'), 'quarter rest fills the gap');
  assert.ok(!/♯<\/text><text[^>]*>[^<]*<\/text>.*?F#/.test(svg));
  const flat = engrave({ ...sheet, tracks: [{ part: 'lead', notes: [R(0, 1, 70), R(1, 1, 65), R(2, 1, 69), R(3, 1, 72)] }] })[0]; assert.ok(flat.includes('♭'));
  assert.deepEqual(engrave({ ...sheet, tracks: [] }), []);
});

import { hymnLevel, levelOf } from '../public/js/shared/midi.js';
test('hymn levels: sparse melody is beginner, dense 4-part is not', () => {
  const mk = (id, perOnset, step) => { const notes = (m) => Array.from({ length: 16 }, (_, i) => Array.from({ length: perOnset }, (_, k) => ({ t: i * step, d: step, midi: m + k * 4 }))).flat(); return { id, bpm: 88, duration: 16 * step, minMidi: 48, maxMidi: 72, tracks: [{ part: 'lead', notes: notes(64) }, { part: 'rhythm', notes: notes(48) }] }; };
  assert.equal(hymnLevel(mk('openhymnal-1', 1, 2)), 'beginner');
  assert.notEqual(hymnLevel(mk('openhymnal-2', 2, 0.5)), 'beginner');
  assert.equal(levelOf(mk('openhymnal-1', 1, 2)), 'beginner'); // levelOf routes hymns through hymnLevel
});
