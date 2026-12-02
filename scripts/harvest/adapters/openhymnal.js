// The Open Hymnal Project (https://openhymnal.org): freely distributable Christian hymns and Christmas/Easter carols.
// robots.txt only disallows old archive names; the current MIDI zip (~400 KB) and ABC source (~2 MB) are fetched once and cached,
// re-downloaded only when the server's Last-Modified changes. Each score states its status on a `C: copyright:` line in the ABC
// source - the soprano line becomes the lead part, the other voices the rhythm part (see midiToLesson), folded into guitar range.
// We import ONLY tunes whose line says "public domain" (the site's own criterion), never the "copyright"/license ones.
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { fileURLToPath } from 'node:url';
import { parseMidi, midiToLesson, hymnLevel } from '../../../public/js/shared/midi.js';

const BASE = 'https://openhymnal.org';
const UA = 'Gitarista-harvester/0.1 (+https://github.com/ohmcodes/Node.Gitarista)';
const FILES = { midi: 'OpenHymnal2026.11-midi.zip', abc: 'OpenHymnal2026.11.abc' };
const cacheDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data', 'cache', 'openhymnal');

const XMAS = /noel|nowell|bethlehem|manger|herald|angels|silent night|stille nacht|joy to the world|adeste|o come all ye|emmanuel|advent|wenceslas|midnight clear|holy night|gabriel|shepherd|first noel|deck the|magi|three kings|we three|carol|wassail|nativity|infant|christmas|mary|virgin|born|rose e'er|lo, how|good christian men|child|star|epiphany|joyous|candlemas|gloria in excelsis|ding dong|sussex|coventry|babe|manger/i;
const EASTER = /easter|risen|resurrection|alleluia|christ the lord is ris|lamb's high banquet|jesus christ is risen|christ is arisen|victory/i;

async function cached(name) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const file = path.join(cacheDir, name), meta = file + '.json'; let lm = null;
  const head = await fetch(`${BASE}/${name}`, { method: 'HEAD', headers: { 'User-Agent': UA } });
  if (!head.ok) throw new Error(`${head.status} ${name}`);
  const remote = head.headers.get('last-modified') || head.headers.get('content-length');
  try { lm = JSON.parse(fs.readFileSync(meta, 'utf8')).lm; } catch { /* no cache yet */ }
  if (!fs.existsSync(file) || lm !== remote) {
    const r = await fetch(`${BASE}/${name}`, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status} ${name}`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); fs.writeFileSync(meta, JSON.stringify({ lm: remote }));
  }
  return fs.readFileSync(file);
}

/** ABC text -> [{x, title, composer, license, tune}] (exported for tests). */
export function parseAbc(text) {
  const out = [];
  for (const b of text.split(/\n(?=X: *\d+\s*\n)/).slice(1)) {
    const x = +/^X: *(\d+)/.exec(b)[1]; const title = (/^T: *(.*)/m.exec(b)?.[1] || '').trim();
    const cl = [...b.matchAll(/^C: *(.*)$/gm)].map((m) => m[1].trim());
    const lic = cl.find((l) => /^copyright:/i.test(l)) || '';
    const music = cl.find((l) => /^Music:/i.test(l)) || '';
    const tune = /Music:\s*['"]([^'"]+)['"]/i.exec(music)?.[1] || '';
    let composer = (/Music:\s*(?:['"][^'"]*['"]\s*)?(.+?),\s*(?:c\.\s*|ca\.\s*)?\d{3,4}/.exec(music)?.[1] || '').replace(/^.*["”]\s*/, '').replace(/\s+/g, ' ').trim();
    if (!/^[A-Z]/.test(composer) || composer.length > 70) composer = 'Traditional';
    // the MIDI plays every stanza: the longest run of consecutive "w:" lyric lines in a group = number of verses
    let verses = 1, run = 0; for (const line of b.split('\n')) { if (/^w:/.test(line)) { run++; verses = Math.max(verses, run); } else run = 0; }
    out.push({ x, title, composer, tune, verses, publicDomain: /public domain/i.test(lic) && !/not\s+public|copyright\s+\d{4}/i.test(lic), licenseLine: lic });
  }
  return out;
}

/** The hymnal MIDI plays one stanza after another. Find where the upper voices start repeating and keep only the first stanza. */
export function firstStanza(lesson) {
  // soprano line: the highest note at each quarter-beat onset bucket (robust against humanized voice timing)
  const buckets = new Map();
  for (const tr of lesson.tracks) for (const n of tr.notes) { const k = Math.round(n.t * 4); if (n.midi > (buckets.get(k)?.midi ?? -1)) buckets.set(k, { t: n.t, midi: n.midi }); }
  const line = [...buckets.entries()].sort((x, y) => x[0] - y[0]).map(([, v]) => v); const seq = line.map((v) => v.midi);
  // stanza period = the smallest shift k after which the WHOLE rest of the line repeats the opening (an internal phrase
  // repeat inside one stanza does not match over the full overlap, so it is ignored)
  let bestK = 0, best = 0;
  for (let k = 10; k <= seq.length - 10; k++) {
    const span = seq.length - k; let same = 0; for (let i = 0; i < span; i++) if (seq[k + i] === seq[i]) same++;
    if (same / span >= 0.86) { bestK = k; best = same / span; break; }
  }
  if (!bestK) return 1;
  // snap to the real stanza start: nearby index whose next three pitches equal the tune's opening
  let j = bestK; for (let d = 0; d <= 5; d++) for (const c of [bestK - d, bestK + d]) if (c > 5 && seq[c] === seq[0] && seq[c + 1] === seq[1] && seq[c + 2] === seq[2]) { j = c; d = 99; break; }
  const cut = line[j].t - 0.05;
  for (const tr of lesson.tracks) tr.notes = tr.notes.filter((x) => x.t < cut);
  const all = lesson.tracks.flatMap((tr) => tr.notes);
  lesson.duration = Math.round(Math.max(...all.map((x) => x.t + x.d)) * 1000) / 1000; lesson.noteCount = all.length;
  return Math.round(seq.length / j);
}

/** Fallback when the stanzas differ musically: cut at the rest/pause nearest to duration / (number of lyric stanzas). */
export function cutAtVerseGap(lesson, verses) {
  if (verses < 2) return false;
  const all = lesson.tracks.flatMap((tr) => tr.notes).sort((a, b) => a.t - b.t); const target = lesson.duration / verses; let best = null;
  let end = 0;
  for (const n of all) { const gap = n.t - end; if (gap >= 0.9 && n.t > target * 0.6 && n.t < target * 1.4 && (!best || Math.abs(n.t - target) < Math.abs(best - target))) best = n.t; end = Math.max(end, n.t + n.d); }
  if (best == null) return false;
  for (const tr of lesson.tracks) tr.notes = tr.notes.filter((x) => x.t < best - 0.01);
  const rest = lesson.tracks.flatMap((tr) => tr.notes); lesson.duration = Math.round(Math.max(...rest.map((x) => x.t + x.d)) * 1000) / 1000; lesson.noteCount = rest.length; return true;
}

export default {
  id: 'openhymnal',
  delayMs: 0, // everything comes from two cached archives; no per-item requests
  async list() {
    const abc = parseAbc((await cached(FILES.abc)).toString('latin1'));
    const zip = new AdmZip(await cached(FILES.midi)); const byNum = new Map();
    for (const e of zip.getEntries()) { const m = /^(\d+)\./.exec(e.entryName); if (m) byNum.set(+m[1], e); }
    return abc.filter((h) => h.publicDomain && byNum.has(h.x)).map((h) => ({ sourceId: String(h.x), h, entry: byNum.get(h.x) }));
  },
  async fetch({ h, entry }) {
    const name = `${h.title} ${h.tune}`;
    const genre = EASTER.test(name) && !XMAS.test(h.title) ? 'easter' : XMAS.test(name) || (h.x >= 36 && h.x <= 90) ? 'holiday' : 'worship';
    const meta = {
      id: `openhymnal-${h.x}`, title: h.title.replace(/\s+/g, ' '), composer: h.composer, genre, license: 'Public Domain',
      source: `${BASE}/`, attribution: `The Open Hymnal Project (openhymnal.org)${h.tune ? ` · tune "${h.tune}"` : ''} · public domain`, creator: 'Open Hymnal Project',
    };
    const lesson = midiToLesson(parseMidi(new Uint8Array(entry.getData())), meta);
    if (!lesson) return null;
    let stanzas = firstStanza(lesson);
    if (stanzas === 1 && lesson.noteCount > 600 && cutAtVerseGap(lesson, h.verses)) stanzas = h.verses;
    lesson.key = ''; lesson.stanzasInSource = stanzas;
    lesson.bpm = 88; // hymn tempo (the MIDI carries no tempo)
    lesson.level = hymnLevel(lesson); // see hymnLevel in shared/midi.js (play the Lead part to practise the melody)
    return lesson.noteCount >= 8 && lesson.noteCount <= 1200 ? lesson : null; // skip very long processionals
  },
};
