// Starter sheets in compact notation. Compiled by scripts/build-sheets.js.
// Token: ITEM[+ITEM...]:BEATS   where ITEM is a pitch (C4, F#3, Bb2) OR an explicit position "s/f" = string/fret (6/0 = open low E, 1/3 = thin e string, 3rd fret).
//   Durations: 1  0.5  1.5  1/3 (fractions allowed). R:1 = rest. '|' is ignored (bar line).
// Pitches without a position are placed by assignPositions() (fretboard.js); explicit positions are kept as written (use them where the
// idiomatic fingering matters: open chords, box shapes, arpeggio studies). Pitches are the SOUNDING pitch (standard tuning, lowest note E2).
// `lead` = melody / solo line, `rhythm` = chords / bass / accompaniment.
// Only public-domain melodies or original exercises (CC0). Arrangements are simplified.
import { CHORD_SHAPES } from '../public/js/shared/fretboard.js';

const PD = 'Public Domain';
const ORIG = 'CC0';
const TRAD = 'Traditional (public domain); simplified arrangement by Gitarista';
const EXERCISE = 'Original exercise, Gitarista starter pack';

// --- chord helpers (open shapes from CHORD_SHAPES): strum(name) = every sounding string; bass(name) = lowest; top(name) = strings 3-1.
const pos = (name) => CHORD_SHAPES[name].map((f, i) => (f == null ? null : `${6 - i}/${f}`)).filter(Boolean);
const strum = (name) => pos(name).join('+');
const bass = (name) => pos(name)[0];
const top = (name) => CHORD_SHAPES[name].map((f, i) => (f == null || i < 3 ? null : `${6 - i}/${f}`)).filter(Boolean).join('+');
/** One bar of 3/4: bass note, then two strums of the top strings. */
const waltz = (name) => `${bass(name)}:1 ${top(name)}:1 ${top(name)}:1`;
/** One bar of 4/4: four strums. */
const strums = (name) => Array(4).fill(`${strum(name)}:1`).join(' ');
const join = (bars) => bars.join(' | ');
/** Pairs of 2-beat pieces -> 4-beat bars. */
const pairBars = (pieces) => join(pieces.reduce((acc, x, i) => { if (i % 2) acc[acc.length - 1] += ' ' + x; else acc.push(x); return acc; }, []));

// Boogie shuffle bar for the 12-bar blues: root power chord alternating with the added 6th. [rootString, rootFret]
const boogie = ([rs, rf]) => Array(4).fill(`${rs}/${rf}+${rs - 1}/${rf + 2}:0.5 ${rs}/${rf}+${rs - 1}/${rf + 4}:0.5`).join(' ');
const E = [6, 0], A = [5, 0], B = [5, 2];

// Arpeggio study bar: bass on beats 1 and 3 (rhythm), eighth-note arpeggio of three strings between them (lead).
const arp = (b1, b2, t) => ({ rhythm: `${b1}:2 ${b2}:2`, lead: `R:0.5 ${t[0]}:0.5 ${t[1]}:0.5 ${t[2]}:0.5 R:0.5 ${t[0]}:0.5 ${t[1]}:0.5 ${t[2]}:0.5` });
const AM = ['5/0', '4/2', ['3/2', '2/1', '1/0']], E7 = ['6/0', '4/0', ['3/1', '2/0', '1/0']], DM = ['4/0', '4/0', ['3/2', '2/3', '1/1']];
const study = [AM, E7, AM, E7, DM, AM, E7, AM].map((c) => arp(...c));

// Romance-style triplet arpeggios: one chord per bar, bass quarter notes (rhythm) under triplet eighths (lead).
const EM3 = ['3/0', '2/0', '1/0'], B73 = ['3/2', '2/0', '1/2'], AM3 = ['3/2', '2/1', '1/0'];
const romance = [['6/0', EM3], ['5/2', B73], ['6/0', EM3], ['5/2', B73], ['6/0', EM3], ['5/0', AM3], ['5/2', B73], ['6/0', EM3]];
const trip = (t) => Array(4).fill(`${t[0]}:1/3 ${t[1]}:1/3 ${t[2]}:1/3`).join(' ');

// Canon in D: chord tones as eighth-note arpeggios over the famous eight-chord bass.
const canonBass = ['D3', 'A2', 'B2', 'F#2', 'G2', 'D3', 'G2', 'A2'];
const canonArp = [['D4', 'F#4', 'A4', 'F#4'], ['C#4', 'E4', 'A4', 'E4'], ['B3', 'D4', 'F#4', 'D4'], ['C#4', 'F#4', 'A4', 'F#4'], ['B3', 'D4', 'G4', 'D4'], ['A3', 'D4', 'F#4', 'D4'], ['B3', 'D4', 'G4', 'B4'], ['C#4', 'E4', 'A4', 'E4']];

// Chromatic "spider": frets 1-2-3-4 on each string, thickest to thinnest and back.
const spiderUp = [], spiderDown = [];
for (let s = 6; s >= 1; s--) for (let f = 1; f <= 4; f++) spiderUp.push(`${s}/${f}:0.5`);
for (let s = 1; s <= 6; s++) for (let f = 4; f >= 1; f--) spiderDown.push(`${s}/${f}:0.5`);
const chunk = (arr, n) => join(Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n).join(' ')));

// A minor pentatonic, box 1 (5th fret), up and back.
const box = ['6/5', '6/8', '5/5', '5/7', '4/5', '4/7', '3/5', '3/7', '2/5', '2/8', '1/5', '1/8'];
const boxRun = [...box, ...box.slice().reverse().slice(1)].map((p) => `${p}:0.5`); // 23 eighths

export default [
  {
    id: 'ex-open-strings', title: 'Open Strings Warm-up', composer: 'Exercise', genre: 'technique', level: 'beginner',
    bpm: 70, key: 'E', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: '6/0:1 5/0:1 4/0:1 3/0:1 | 2/0:1 1/0:1 2/0:1 3/0:1 | 4/0:1 5/0:1 6/0:2 | 6/0:0.5 5/0:0.5 4/0:0.5 3/0:0.5 2/0:0.5 1/0:0.5 2/0:0.5 3/0:0.5 | 4/0:0.5 5/0:0.5 6/0:3',
  },
  {
    id: 'ex-chromatic-1234', title: 'Chromatic 1-2-3-4 Exercise', composer: 'Exercise', genre: 'technique', level: 'beginner',
    bpm: 80, key: 'C', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: `${chunk(spiderUp, 8)} | ${chunk(spiderDown, 8)} | 6/1:4`,
  },
  {
    id: 'ex-a-minor-pentatonic', title: 'A Minor Pentatonic (box 1)', composer: 'Exercise', genre: 'rock', level: 'beginner',
    bpm: 90, key: 'Am', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: `${chunk(boxRun, 8)} | 6/5:4`,
    rhythm: `${join(Array(6).fill(`${bass('Am')}:2 ${top('Am')}:2`))} | ${bass('Am')}:4`,
  },
  {
    id: 'ex-blues-12-bar-e', title: '12-Bar Blues in E', composer: 'Exercise', genre: 'blues', level: 'intermediate',
    bpm: 100, key: 'E', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: join(Array(6).fill('4/2:0.5 3/0:0.5 3/2:0.5 3/3:0.5 3/4:1 3/2:1 | 3/0:1 4/2:1 4/0:2')),
    rhythm: join([E, E, E, E, A, A, E, E, B, A, E, B].map(boogie)),
  },
  {
    id: 'ex-chords-g-c-d-em', title: 'Chord Progression G-C-D-Em', composer: 'Exercise', genre: 'pop', level: 'beginner',
    bpm: 90, key: 'G', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: join(['G', 'C', 'D', 'Em', 'G', 'C', 'D', 'G'].map((n) => `${bass(n)}:2 ${bass(n)}:2`)),
    rhythm: join(['G', 'C', 'D', 'Em', 'G', 'C', 'D', 'G'].map(strums)),
  },
  {
    id: 'greensleeves', title: 'Greensleeves', composer: 'Traditional (16th century)', genre: 'folk', level: 'intermediate',
    bpm: 96, key: 'Em', timeSig: [3, 4], license: PD, source: TRAD,
    lead: 'E4:1 | G4:2 A4:1 | B4:1.5 C5:0.5 B4:1 | A4:2 F#4:1 | D4:1.5 E4:0.5 F#4:1 | G4:2 E4:1 | E4:1.5 D#4:0.5 E4:1 | F#4:2 D#4:1 | B3:3 | E4:1 | G4:2 A4:1 | B4:1.5 C5:0.5 B4:1 | A4:2 F#4:1 | D4:1.5 E4:0.5 F#4:1 | G4:1 F#4:1 E4:1 | D#4:1.5 C#4:0.5 D#4:1 | E4:3',
    rhythm: `R:1 | ${join(['Em', 'Em', 'D', 'D', 'G', 'Em', 'B7', 'Em'].map(waltz))} | R:1 | ${join(['Em', 'Em', 'D', 'D', 'Em', 'B7'].map(waltz))} | ${strum('Em')}:3`,
  },
  {
    id: 'house-of-the-rising-sun', title: 'House of the Rising Sun', composer: 'Traditional', genre: 'folk', level: 'intermediate',
    bpm: 100, key: 'Am', timeSig: [6, 8], license: PD, source: TRAD,
    lead: 'A3:1 C4:0.5 D4:0.5 F4:1 | E4:1.5 C4:1.5 | D4:1.5 F4:1.5 | F4:3 | E4:1 E4:0.5 E4:0.5 C4:1 | E4:1.5 D4:1.5 | D4:1 C4:0.5 D4:0.5 E4:1 | C4:3 | A3:1 C4:0.5 D4:0.5 F4:1 | E4:1.5 C4:1.5 | D4:1.5 F4:1.5 | F4:3 | E4:1 E4:0.5 E4:0.5 C4:1 | E4:1.5 D4:1.5 | C4:1 D4:0.5 E4:0.5 D4:1 | A3:3',
    rhythm: join([
      ['5/0', '3/2', '2/1', '1/0'], ['5/3', '3/0', '2/1', '1/0'], ['4/0', '3/2', '2/3', '1/2'], ['4/3', '3/2', '2/1', '1/1'],
      ['5/0', '3/2', '2/1', '1/0'], ['5/3', '3/0', '2/1', '1/0'], ['6/0', '4/2', '3/1', '2/0'], ['6/0', '4/2', '3/1', '2/0'],
      ['5/0', '3/2', '2/1', '1/0'], ['5/3', '3/0', '2/1', '1/0'], ['4/0', '3/2', '2/3', '1/2'], ['4/3', '3/2', '2/1', '1/1'],
      ['5/0', '3/2', '2/1', '1/0'], ['5/3', '3/0', '2/1', '1/0'], ['5/0', '3/2', '2/1', '1/0'], ['6/0', '4/2', '3/1', '2/0']]
      .map(([b, x, y, z]) => `${b}:0.5 ${x}:0.5 ${y}:0.5 ${z}:0.5 ${y}:0.5 ${x}:0.5`)),
  },
  {
    id: 'scarborough-fair', title: 'Scarborough Fair', composer: 'Traditional (English)', genre: 'folk', level: 'intermediate',
    bpm: 84, key: 'Em', timeSig: [3, 4], license: PD, source: TRAD,
    lead: 'E4:1 | B4:2 B4:1 | F#4:1.5 G4:0.5 F#4:1 | E4:3 | B4:1 B4:1 C#5:1 | D5:2 C#5:1 | B4:2 A4:1 | G4:3 | A4:1 A4:1 G4:1 | B4:2 A4:1 | G4:1.5 F#4:0.5 E4:1 | E4:3',
    rhythm: `R:1 | ${join(['Em', 'Em', 'Em', 'Em', 'D', 'Em', 'Em', 'G', 'D', 'Em'].map(waltz))} | ${strum('Em')}:3`,
  },
  {
    id: 'amazing-grace', title: 'Amazing Grace', composer: 'Traditional (J. Newton text, early American melody)', genre: 'worship', level: 'beginner',
    bpm: 84, key: 'G', timeSig: [3, 4], license: PD, source: TRAD,
    lead: 'D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:2 E4:1 | D4:2 D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | D5:3 | D5:1 | B4:2 D5:0.5 B4:0.5 | D5:2 B4:1 | G4:2 E4:1 | D4:2 D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:3',
    rhythm: `R:1 | ${join(['G', 'G', 'C', 'G', 'G', 'G', 'D', 'G'].map(waltz))} | R:1 | ${join(['G', 'G', 'C', 'G', 'G', 'D'].map(waltz))} | ${strum('G')}:3`,
  },
  {
    id: 'ode-to-joy', title: 'Ode to Joy', composer: 'L. v. Beethoven', genre: 'classical', level: 'beginner',
    bpm: 100, key: 'C', timeSig: [4, 4], license: PD, source: 'Public domain melody (Symphony No. 9, 1824); simplified arrangement by Gitarista',
    lead: 'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | E4:1.5 D4:0.5 D4:2 | E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | D4:1.5 C4:0.5 C4:2',
    rhythm: 'C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+C3:4',
  },
  {
    id: 'canon-in-d', title: 'Canon in D (bass line and arpeggios)', composer: 'J. Pachelbel', genre: 'baroque', level: 'intermediate',
    bpm: 72, key: 'D', timeSig: [4, 4], license: PD, source: 'Public domain (c. 1680); simplified arrangement by Gitarista',
    lead: pairBars(canonArp.map((a) => a.map((n) => `${n}:0.5`).join(' '))),
    rhythm: pairBars(canonBass.map((n) => `${n}:2`)),
  },
  {
    id: 'ex-arpeggio-study-am', title: 'Arpeggio Study in A minor', composer: 'Exercise (in the style of 19th-century guitar studies)', genre: 'classical', level: 'intermediate',
    bpm: 76, key: 'Am', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: join(study.map((a) => a.lead)), rhythm: join(study.map((a) => a.rhythm)),
  },
  {
    id: 'ex-romance-arpeggios', title: 'Triplet Arpeggios in E minor', composer: 'Exercise (in the style of Spanish romance pieces)', genre: 'flamenco', level: 'intermediate',
    bpm: 80, key: 'Em', timeSig: [4, 4], license: ORIG, source: EXERCISE,
    lead: join(romance.map(([, t]) => trip(t))),
    rhythm: join(romance.map(([b]) => Array(4).fill(`${b}:1`).join(' '))),
  },
  {
    id: 'jingle-bells', title: 'Jingle Bells (chorus)', composer: 'J. Pierpont', genre: 'holiday', level: 'beginner',
    bpm: 120, key: 'C', timeSig: [4, 4], license: PD, source: 'Public domain (1857); simplified arrangement by Gitarista',
    lead: 'E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:0.5 | E4:4 | F4:1 F4:1 F4:1.5 F4:0.5 | F4:1 E4:1 E4:1 E4:0.5 E4:0.5 | E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2',
    rhythm: 'C3+E3:4 | C3+E3:4 | C3+E3:4 | C3+E3:4 | F3+A3:4 | C3+E3:4 | G2+B2:2 C3+E3:2 | G2+B2:4',
  },
  {
    id: 'happy-birthday', title: 'Happy Birthday to You', composer: 'M. & P. Hill', genre: 'folk', level: 'beginner',
    bpm: 100, key: 'G', timeSig: [3, 4], license: PD, source: 'Public domain (19th-century tune); simplified arrangement by Gitarista',
    lead: 'D4:0.75 D4:0.25 E4:1 D4:1 G4:1 | F#4:2 R:1 | D4:0.75 D4:0.25 E4:1 D4:1 A4:1 | G4:2 R:1 | D4:0.75 D4:0.25 D5:1 B4:1 G4:1 | F#4:1 E4:1 R:1 | C5:0.75 C5:0.25 B4:1 G4:1 A4:1 | G4:2 R:1',
    rhythm: join(['G', 'D', 'D', 'G', 'G', 'D', 'C', 'G'].map(waltz)),
  },
  {
    id: 'twinkle-twinkle', title: 'Twinkle, Twinkle, Little Star', composer: 'Traditional', genre: 'nursery', level: 'beginner',
    bpm: 100, key: 'C', timeSig: [4, 4], license: PD, source: TRAD,
    lead: 'C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2 | G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 | G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 | C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2',
    rhythm: 'C3+E3+G3:4 | F3+A3+C4:2 C3+E3+G3:2 | F3+A3+C4:2 C3+E3+G3:2 | G2+B2+D3:2 C3+E3+G3:2 | C3+E3+G3:2 G2+B2+D3:2 | C3+E3+G3:2 G2+B2+D3:2 | C3+E3+G3:2 G2+B2+D3:2 | C3+E3+G3:2 G2+B2+D3:2 | C3+E3+G3:4 | F3+A3+C4:2 C3+E3+G3:2 | F3+A3+C4:2 C3+E3+G3:2 | G2+B2+D3:2 C3+E3+G3:2',
  },
];
