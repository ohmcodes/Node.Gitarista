// Mutopia Project (https://www.mutopiaproject.org), instrument category "Guitar" (~385 pieces, listed 10 per page).
// robots.txt: "Allow crawling of all content" (checked). We rate-limit (0.4s between listing pages, 1.2s per MIDI download), send an identifying
// User-Agent, and the harvester skips pieces it already has, so a daily run only downloads what is new.
// Licenses: Mutopia pieces are Public Domain or Creative Commons. We import ONLY Public Domain, CC0 and CC-BY (attribution is stored);
// ShareAlike / NonCommercial pieces are skipped to keep the library's licensing simple.
import { parseMidi, midiToLesson } from '../../../functions/midi.js';

const BASE = 'https://www.mutopiaproject.org';
const UA = 'Node.Gitarista-harvester/0.1 (+https://github.com/ohmcodes/Node.Gitarista)';
const get = async (url, bin) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return bin ? new Uint8Array(await r.arrayBuffer()) : r.text();
};
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** Mutopia license text -> our license string, or null when we must not import it (ShareAlike, NonCommercial, unknown). */
export function normalizeLicense(text) {
  const t = String(text || '').trim();
  if (/^public domain$/i.test(t)) return 'Public Domain';
  if (/zero|cc0/i.test(t)) return 'CC0';
  const m = /^Creative Commons Attribution (\d\.\d)$/i.exec(t); // plain CC-BY only
  return m ? `CC-BY ${m[1]}` : null;
}
/** Solo guitar only (no ensemble parts, no second guitar). */
export const isSoloGuitar = (instrument) => /^for (classical )?guitar$/i.test(String(instrument).trim());

export function parseListing(html) {
  const out = [];
  for (const tbl of html.split('<table class="table-bordered result-table">').slice(1)) {
    const tds = [...tbl.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    const mid = /href="([^"]+\.mid)"/.exec(tbl)?.[1];
    const id = /piece-info\.cgi\?id=(\d+)/.exec(tbl)?.[1];
    if (!mid || !id) continue;
    const instrument = text(tds[4] || '');
    const license = text(tds[9] || '') || 'See source';
    out.push({
      sourceId: id, url: mid, instrument,
      meta: {
        title: text(tds[0]), composer: text(tds[1]).replace(/^by\s+/i, '').replace(/\s*\(.*?\)\s*$/, ''),
        genre: (text(tds[6]) || 'classical').toLowerCase(), license,
        source: `${BASE}/cgibin/piece-info.cgi?id=${id}`,
      },
    });
  }
  return out;
}

export default {
  id: 'mutopia',
  delayMs: 1200,
  async list() {
    const items = []; const seen = new Set();
    for (let start = 0; start < 5000; start += 10) {
      const html = await get(`${BASE}/cgibin/make-table.cgi?Instrument=Guitar&startat=${start}&searchingfor=&Composer=&Style=&timelimit=1`);
      const page = parseListing(html);
      if (!page.length) break;
      for (const it of page) if (!seen.has(it.sourceId)) { seen.add(it.sourceId); items.push(it); }
      await new Promise((r) => setTimeout(r, 400));
    }
    // solo guitar with an importable license, then round-robin by style so the first N imported are varied
    const solo = items.filter((i) => isSoloGuitar(i.instrument) && normalizeLicense(i.meta.license));
    for (const it of solo) it.meta.license = normalizeLicense(it.meta.license);
    const byStyle = new Map();
    for (const it of solo) (byStyle.get(it.meta.genre) || byStyle.set(it.meta.genre, []).get(it.meta.genre)).push(it);
    const ordered = []; const lists = [...byStyle.values()];
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) ordered.push(l[i]);
    return ordered;
  },
  async fetch(item) {
    const bytes = await get(item.url, true);
    const meta = {
      id: `mutopia-${item.sourceId}`, title: item.meta.title, composer: item.meta.composer || 'Unknown',
      genre: item.meta.genre, license: item.meta.license, source: item.meta.source,
      attribution: `Mutopia Project (${item.meta.source})`, creator: 'Mutopia Project',
    };
    return midiToLesson(parseMidi(bytes), meta);
  },
};
