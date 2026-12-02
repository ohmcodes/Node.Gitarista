// Re-apply difficulty thresholds to already harvested sheets (no network). Only rewrites files whose level changed and keeps their formatting.
//   node scripts/harvest/reclassify.js [--only hymns|mutopia]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelOf } from '../../public/js/shared/midi.js';
import { rebuildIndex } from '../../functions/notation.js';

const sheets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'sheets');
const dir = path.join(sheets, 'harvested');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const counts = {}; let changed = 0;
for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
  if (only === 'hymns' && !f.startsWith('openhymnal-')) continue; if (only === 'mutopia' && !f.startsWith('mutopia-')) continue;
  const p = path.join(dir, f); const text = fs.readFileSync(p, 'utf8'); const s = JSON.parse(text);
  const level = levelOf(s); counts[level] = (counts[level] || 0) + 1;
  if (level !== s.level) { s.level = level; fs.writeFileSync(p, JSON.stringify(s, null, /^\{\r?\n/.test(text) ? 2 : 0)); changed++; }
}
console.log(counts, `changed ${changed}`, 'index:', rebuildIndex(sheets));
