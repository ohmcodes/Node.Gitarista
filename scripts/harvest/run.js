// Incremental harvester skeleton. Adapters (scripts/harvest/adapters/*.js) are added one at a time,
// each only after its license/ToS is verified. An adapter exports:
//   { id, license, async list(state) -> [{sourceId, url, meta}], async fetch(item) -> lessonJSON|null }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rebuildIndex } from '../../functions/notation.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataDir = path.join(root, 'data');
const sheetsDir = path.join(root, 'public', 'sheets');
const committedDir = path.join(sheetsDir, 'harvested'); // shipped in the image / git
// New sheets go to HARVEST_OUT (in Docker: a persistent volume such as /app/public/sheets/live); the index scans every folder.
const outDir = process.env.HARVEST_OUT ? path.resolve(process.env.HARVEST_OUT) : committedDir;
const have = (name) => fs.existsSync(path.join(outDir, name)) || fs.existsSync(path.join(committedDir, name));
const adaptersDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'adapters');

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };

export async function runHarvest() {
  const statePath = path.join(dataDir, 'harvest-state.json');
  const logPath = path.join(dataDir, 'harvest-log.json');
  const state = readJson(statePath, { seen: {} });
  const log = { lastRun: new Date().toISOString(), running: true, added: 0, updated: 0, skipped: 0, failed: 0, sources: {} };
  writeJson(logPath, log);
  fs.mkdirSync(outDir, { recursive: true });

  const files = fs.existsSync(adaptersDir) ? fs.readdirSync(adaptersDir).filter((f) => f.endsWith('.js')) : [];
  for (const f of files) {
    const adapter = (await import(pathToFileURL(path.join(adaptersDir, f)).href)).default;
    const s = (log.sources[adapter.id] = { added: 0, skipped: 0, failed: 0 });
    const maxPerRun = Number(process.env.HARVEST_MAX_PER_RUN) || 400; // resumable: the next run continues
    try {
      for (const item of await adapter.list(state)) {
        const key = `${adapter.id}:${item.sourceId}`;
        // dedupe by file existence, not only by state: a persistent state/volume from an older deploy cannot cause a re-download
        if (state.seen[key] || have(`${adapter.id}-${item.sourceId}.json`)) { s.skipped++; log.skipped++; continue; }
        if (s.added >= maxPerRun) break;
        try {
          const lesson = await adapter.fetch(item);
          // unusable files (too short/long) are remembered as rejected so we do not refetch them daily
          if (!lesson || !lesson.license) { state.seen[key] = -1; s.failed++; log.failed++; continue; }
          writeJson(path.join(outDir, `${adapter.id}-${item.sourceId}.json`), lesson);
          state.seen[key] = Date.now(); s.added++; log.added++;
          if (s.added % 10 === 0) { writeJson(statePath, state); writeJson(logPath, log); rebuildIndex(sheetsDir); }
        } catch (e) { s.failed++; log.failed++; s.lastError = String(e.message || e); }
        await new Promise((r) => setTimeout(r, adapter.delayMs ?? 1000)); // polite rate limit
      }
    } catch (e) { s.error = String(e.message || e); }
    writeJson(statePath, state);
  }
  rebuildIndex(sheetsDir);
  log.running = false;
  log.note = files.length ? undefined : 'No adapters enabled yet.';
  writeJson(logPath, log);
  return log;
}

if (process.argv[1] && process.argv[1].endsWith('run.js')) runHarvest().then((l) => console.log(l));
