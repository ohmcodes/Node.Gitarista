// Sanity check for deploys: are the SoundFonts real files (not Git LFS pointer stubs) and do they match the recorded SHA-256?
//   node scripts/check-assets.js         exits 1 only with --strict
// A Docker image built from a checkout WITHOUT "git lfs pull" contains ~130-byte pointer files; a fresh persistent volume would be
// seeded with those. This script tells you before you rely on them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public', 'soundfonts');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'soundfonts.config.json'), 'utf8'));
const strict = process.argv.includes('--strict'); let bad = 0;
for (const b of cfg.banks) {
  const f = path.join(dir, `${b.id}.sf2`);
  if (!fs.existsSync(f)) { console.log(`missing   ${b.id}${b.big ? ' (optional, big)' : '  -> run: node scripts/fetch-soundfonts.js'}`); if (!b.big) bad++; continue; }
  const size = fs.statSync(f).size;
  if (size < 100000) { console.log(`POINTER   ${b.id} is ${size} bytes: a Git LFS stub, not the bank  -> run: git lfs pull   (or node scripts/fetch-soundfonts.js after deleting it)`); bad++; continue; }
  if (b.sha256) {
    const sum = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    if (sum === b.sha256) console.log(`ok        ${b.id} (${(size / 1e6).toFixed(1)} MB, checksum matches)`);
    else { console.log(`CHANGED   ${b.id}: checksum differs from the recorded one (upstream changed or file damaged)`); bad++; }
  } else console.log(`ok        ${b.id} (${(size / 1e6).toFixed(1)} MB, no checksum recorded)`);
}
console.log(bad ? `${bad} problem(s)` : 'SoundFonts OK');
if (strict && bad) process.exit(1);
