import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

export function harvestStatus() {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, 'harvest-log.json'), 'utf8'));
  } catch {
    return { lastRun: null, running: false, added: 0, updated: 0, skipped: 0, failed: 0, note: 'Harvester has not run yet.' };
  }
}
