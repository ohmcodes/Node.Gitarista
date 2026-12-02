import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAbc, firstStanza } from '../scripts/harvest/adapters/openhymnal.js';

test('parseAbc keeps only public-domain scores and reads composer / verses', () => {
  const abc = `% preamble (the real file starts with comments before the first tune)\nX: 1\nT: Silent Night\nC: Music: 'Stille Nacht' Franz Xaver Gruber, 1818.  Setting: X, 1908.\nC: copyright: public domain.  This score is a part of the Open Hymnal Project\nM: 3/4\nK: C\nw: a b\nw: c d\nw: e f\n\nX: 2\nT: Modern Song\nC: Music: Someone, 2009.\nC: copyright: Copyright 2009, Someone.  Licensed for worship use.\nK: C\n`;
  const [a, b] = parseAbc(abc);
  assert.equal(a.x, 1); assert.equal(a.publicDomain, true); assert.equal(a.composer, 'Franz Xaver Gruber'); assert.equal(a.tune, 'Stille Nacht'); assert.equal(a.verses, 3);
  assert.equal(b.publicDomain, false);
});

test('firstStanza keeps one stanza of a repeated tune but not an internal phrase repeat', () => {
  const tune = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72, 71, 69, 67, 65, 64, 62, 60, 60]; // 20 notes
  const mk = (stanzas) => { const notes = []; for (let s = 0; s < stanzas; s++) tune.forEach((m, i) => notes.push({ t: s * 21 + i, d: 0.9, midi: m })); return { duration: stanzas * 21, noteCount: notes.length, tracks: [{ part: 'lead', notes }, { part: 'rhythm', notes: notes.map((n) => ({ ...n, midi: n.midi - 24 })) }] }; };
  const three = mk(3); const n = firstStanza(three);
  assert.equal(n, 3); assert.equal(three.tracks[0].notes.length, 20); assert.equal(three.tracks[1].notes.length, 20);
  const one = mk(1); assert.equal(firstStanza(one), 1); assert.equal(one.tracks[0].notes.length, 20);
});
