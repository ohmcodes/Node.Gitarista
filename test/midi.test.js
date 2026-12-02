import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi, midiToLesson } from '../functions/midi.js';
import { parseListing } from '../scripts/harvest/adapters/mutopia.js';

// Build a tiny format-0 MIDI: 480 ppq, tempo 120, C major scale quarter notes.
function smf() {
  const ev = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20];
  for (const n of [60, 62, 64, 65, 67, 69, 71, 72]) ev.push(0x00, 0x90, n, 80, 0x83, 0x60, 0x80, n, 0); // dur 480 ticks (VLQ 83 60)
  ev.push(0x00, 0xff, 0x2f, 0x00);
  const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  const len = ev.length;
  return Uint8Array.from([...hdr, 0x4d, 0x54, 0x72, 0x6b, 0, 0, len >> 8, len & 255, ...ev]);
}

test('parseMidi + midiToLesson', () => {
  const p = parseMidi(smf());
  assert.equal(p.ppq, 480);
  const l = midiToLesson(p, { id: 'x', title: 'Scale', composer: 'T', genre: 'classical', license: 'CC0', source: 's' });
  assert.equal(l.bpm, 120); assert.equal(l.noteCount, 8); assert.equal(l.level, 'beginner');
  assert.equal(l.tracks[0].part, 'lead'); assert.equal(l.tracks[0].notes[1].t, 1); assert.equal(l.tracks[0].notes[0].midi, 60);
  assert.ok(l.tracks[0].notes.every((n) => Number.isInteger(n.s) && Number.isInteger(n.f)), 'positions assigned'); assert.equal(l.tuning, 'standard');
});

test('mutopia listing parser', () => {
  const html = `<table class="table-bordered result-table"><tr><td>Piece</td><td>by A. B (1800–1850)</td><td></td><td></td></tr><tr><td>for Guitar</td><td></td><td>Baroque</td><td></td></tr>
  <tr><td>x</td><td><a href="../legal.html#publicdomain">Public Domain</a></td><td><a href="piece-info.cgi?id=7">More</a></td><td>d</td></tr>
  <tr><td>Download: <a href="https://e/x.ly">.ly file</a></td><td><a href="https://e/x.mid">.mid file</a></td></tr></table>`;
  const [it] = parseListing(html);
  assert.equal(it.sourceId, '7'); assert.equal(it.meta.license, 'Public Domain'); assert.equal(it.meta.genre, 'baroque'); assert.equal(it.meta.composer, 'A. B');
});

import { encodeMidi, encodeWav } from '../public/js/audio/export.js';
test('encodeMidi round-trips through parseMidi', async () => {
  const proj = { bpm: 90, tracks: [{ notes: [{ t: 0, d: 1, midi: 60 }, { t: 2, d: 0.5, midi: 64 }] }, { notes: [{ t: 0, d: 4, midi: 40 }] }] };
  const p = parseMidi(new Uint8Array(await encodeMidi(proj).arrayBuffer()));
  assert.equal(p.tracks.length, 2); assert.equal(p.ppq, 480);
  assert.equal(Math.round(60000000 / p.tempos[0].uspq), 90);
  assert.deepEqual(p.tracks[0].notes.map((n) => [n.tick, n.dur, n.midi]), [[0, 480, 60], [960, 240, 64]]);
});
test('encodeWav header', async () => {
  const buf = { numberOfChannels: 1, length: 4, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, -0.5, 1]) };
  const b = new Uint8Array(await encodeWav(buf).arrayBuffer()); assert.equal(String.fromCharCode(...b.slice(0, 4)), 'RIFF'); assert.equal(b.length, 44 + 8);
});
