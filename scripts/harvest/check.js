// Fails if the library has fewer than MIN_SHEETS (default 20: the starter pack plus harvested sheets) or any sheet lacks license/source.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'sheets', 'index.json');
const { items } = JSON.parse(fs.readFileSync(f, 'utf8'));
const bad = items.filter((s) => !s.license || !s.source);
console.log(`${items.length} sheets, ${bad.length} missing license/source`);
const min = Number(process.env.MIN_SHEETS) || 20;
if (items.length < min || bad.length) { console.error(`FAIL: need >=${min} licensed sheets`); process.exit(1); }
