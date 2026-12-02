import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Guards against shipping a syntax error in browser code (no build step means nothing else would catch it).
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (['vendor', 'node_modules', 'soundfonts'].includes(e.name) ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));

test('every project .js file parses', () => {
  const files = ['public/js', 'routes', 'functions', 'libs', 'scripts'].flatMap((d) => walk(path.join(root, d))).concat(path.join(root, 'server.js'));
  assert.ok(files.length > 30);
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${path.relative(root, f)}\n${r.stderr}`);
  }
});
