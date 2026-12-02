// Sheet-index builder (shared by scripts, server and harvester). Starter-sheet compilation lives in scripts/build-sheets.js.
import fs from 'node:fs';
import path from 'node:path';

let liveCache = { sig: '', body: '' };
/** Cheap change signature: every sheet folder's mtime + file count. */
export function sheetsSignature(sheetsDir) {
  const parts = [];
  for (const d of fs.existsSync(sheetsDir) ? fs.readdirSync(sheetsDir, { withFileTypes: true }) : []) {
    if (!d.isDirectory()) continue; const p = path.join(sheetsDir, d.name);
    parts.push(`${d.name}:${fs.statSync(p).mtimeMs}:${fs.readdirSync(p).length}`);
  }
  return parts.join('|');
}
/** index.json body, rebuilt only when a sheet folder changed (served by the web container even if another container wrote the files). */
export function liveIndex(sheetsDir) {
  const sig = sheetsSignature(sheetsDir);
  if (sig !== liveCache.sig || !liveCache.body) { rebuildIndex(sheetsDir); liveCache = { sig, body: fs.readFileSync(path.join(sheetsDir, 'index.json'), 'utf8') }; }
  return liveCache.body;
}

/** Walk sheetsDir/{starter,harvested,...}/*.json and write sheetsDir/index.json (metadata only). */
export function rebuildIndex(sheetsDir) {
  const items = [];
  for (const sub of fs.existsSync(sheetsDir) ? fs.readdirSync(sheetsDir, { withFileTypes: true }) : []) {
    if (!sub.isDirectory() || sub.name.startsWith('_')) continue; // _hidden = moderated sheets
    for (const f of fs.readdirSync(path.join(sheetsDir, sub.name))) {
      if (!f.endsWith('.json')) continue;
      try {
        const s = JSON.parse(fs.readFileSync(path.join(sheetsDir, sub.name, f), 'utf8'));
        if (!s.license || !s.tracks) continue; // license is mandatory
        const { tracks, ...meta } = s;
        items.push({ ...meta, path: `${sub.name}/${f}` });
      } catch { /* skip bad file */ }
    }
  }
  items.sort((a, b) => a.title.localeCompare(b.title));
  fs.writeFileSync(path.join(sheetsDir, 'index.json'), JSON.stringify({ updated: new Date().toISOString(), count: items.length, items }));
  return items.length;
}
