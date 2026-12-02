// Dependency-free MusicXML (.musicxml / .xml, uncompressed) -> lesson. Runs in browser and Node.
// Handles: pitch/alter/octave, durations via <divisions>, chords, rests, <backup>/<forward>, staves, parts, tempo, <transpose> (guitar written an octave up),
// and guitar <technical><string>/<fret> (kept as the note's position and used for its pitch when present).
// Not handled: compressed .mxl (zip), ties (tied notes stay separate), grace notes (skipped), repeats.
import { finalizeLesson } from './lesson.js';
import { tuningMidi } from './fretboard.js';
import { groupTracks, guitarTracks } from './guitarize.js';

/** Tiny XML tree parser: {tag, attrs, children[], text}. Good enough for well-formed MusicXML. */
export function parseXml(src) {
  src = src.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '');
  const root = { tag: '#root', attrs: {}, children: [], text: '' }; const stack = [root];
  const re = /<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { stack[stack.length - 1].text += m[5]; continue; }
    const [, close, tag, attrStr, self] = m;
    if (close) { stack.pop(); continue; }
    const attrs = {}; for (const a of attrStr.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = a[2];
    const node = { tag, attrs, children: [], text: '' }; stack[stack.length - 1].children.push(node);
    if (!self) stack.push(node);
  }
  return root;
}
const kids = (n, tag) => n.children.filter((c) => c.tag === tag);
const kid = (n, tag) => n.children.find((c) => c.tag === tag);
const txt = (n, tag) => kid(n, tag)?.text.trim();
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function musicXmlToLesson(xml, meta = {}) {
  const root = parseXml(xml); const score = kid(root, 'score-partwise');
  if (!score) throw new Error('Only score-partwise MusicXML is supported');
  const title = txt(kid(score, 'work') || { children: [] }, 'work-title') || txt(score, 'movement-title') || meta.title || 'Imported score';
  const composer = kids(kid(score, 'identification') || { children: [] }, 'creator').find((c) => c.attrs.type === 'composer')?.text.trim() || meta.composer || '';
  const parts = kids(score, 'part'); let bpm = 0; const raw = [];
  parts.forEach((part, pi) => {
    let divisions = 1, t = 0, shift = 0; // t in quarter-note beats; shift = semitones from <transpose>
    for (const measure of kids(part, 'measure')) {
      let measStart = t; let maxT = t;
      for (const el of measure.children) {
        if (el.tag === 'attributes') { const d = txt(el, 'divisions'); if (d) divisions = +d; const tr = kid(el, 'transpose'); if (tr) shift = (+txt(tr, 'chromatic') || 0) + 12 * (+txt(tr, 'octave-change') || 0); }
        else if (el.tag === 'direction') { const s = kid(el, 'sound'); if (s?.attrs.tempo && !bpm) bpm = Math.round(+s.attrs.tempo); }
        else if (el.tag === 'sound' && el.attrs.tempo && !bpm) bpm = Math.round(+el.attrs.tempo);
        else if (el.tag === 'backup') t -= +txt(el, 'duration') / divisions;
        else if (el.tag === 'forward') t += +txt(el, 'duration') / divisions;
        else if (el.tag === 'note') {
          const dur = (+txt(el, 'duration') || 0) / divisions; const chord = !!kid(el, 'chord');
          const start = chord ? raw.lastStart ?? t : t; const pitch = kid(el, 'pitch');
          if (pitch && !kid(el, 'grace')) {
            const tech = kid(kid(el, 'notations') || { children: [] }, 'technical');
            const str = +txt(tech || { children: [] }, 'string'), fret = txt(tech || { children: [] }, 'fret');
            const hasTab = Number.isInteger(str) && str >= 1 && str <= 6 && fret !== undefined && fret !== '' && Number.isInteger(+fret) && +fret >= 0;
            const midi = hasTab ? tuningMidi('standard')[6 - str] + +fret // tab is exact: string 1 = thinnest
              : 12 * (+txt(pitch, 'octave') + 1) + STEP[txt(pitch, 'step')] + (+txt(pitch, 'alter') || 0) + shift;
            raw.push({ t: start, d: dur, midi, part: pi, staff: +txt(el, 'staff') || 1, ...(hasTab ? { s: str, f: +fret } : {}), lyric: txt(kid(el, 'lyric') || { children: [] }, 'text') });
          }
          if (!chord) { raw.lastStart = t; t += dur; }
        }
        maxT = Math.max(maxT, t);
      }
      t = Math.max(maxT, t); void measStart;
    }
  });
  if (!raw.length) throw new Error('No notes found');
  // staves / parts -> lead (higher-sounding) and rhythm (lower); a single voice is split per onset. Then clamp to 40-88 and assign positions.
  const groups = new Map(); // key: part+staff -> notes
  for (const n of raw) { const k = `${n.part}.${n.staff}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ t: n.t, d: Math.max(0.05, n.d * 0.98), midi: n.midi, ...(n.s ? { s: n.s, f: n.f } : {}), ...(n.lyric ? { lyric: n.lyric } : {}) }); }
  // a notation staff + its TAB staff carry the same notes twice: keep one of each identical pair
  const sig = (a) => a.map((n) => `${Math.round(n.t * 96)}|${n.midi}`).sort().join(',');
  const seenSigs = new Set(); const uniq = [...groups.values()].filter((a) => { const k = sig(a); if (seenSigs.has(k)) return false; seenSigs.add(k); return true; });
  const g = groupTracks(uniq);
  const tracks = guitarTracks(g, 'standard');
  return finalizeLesson({
    id: '', title, composer, genre: 'other', level: 'intermediate', bpm: Math.min(240, Math.max(30, bpm || 100)), key: '', timeSig: [4, 4], tuning: 'standard',
    tracks, license: meta.license || 'See source', source: meta.source || 'Imported MusicXML', creator: meta.creator || '',
  });
}
