// Build the client bundle used by itch.io, Electron and Android: a copy of /public pointed at the Gitarista server.
//   node scripts/build-all.js            -> dist/app + dist/itch/gitarista-itch.zip
//   node scripts/build-all.js --api https://gitarista.ohmcodes.com
// The website itself (gitarista.ohmcodes.com) is just `npm start` / Docker serving /public unchanged (API_BASE = '').
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { fileURLToPath } from 'node:url';
import { rebuildIndex } from '../functions/notation.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const API = arg('--api', process.env.PUBLIC_URL || 'https://gitarista.ohmcodes.com').replace(/\/$/, '');
const dist = path.join(root, 'dist'), app = path.join(dist, 'app');

rebuildIndex(path.join(root, 'public', 'sheets')); // index.json is generated, not committed
fs.rmSync(app, { recursive: true, force: true }); fs.mkdirSync(app, { recursive: true });
// big SoundFonts are fetched from the server on demand (API_BASE), community sheets come from the server index at runtime
fs.cpSync(path.join(root, 'public'), app, { recursive: true, filter: (src) => !/[\\/]soundfonts([\\/]|$)/.test(src) && !/[\\/]sheets[\\/]community([\\/]|$)/.test(src) });

const cfgFile = path.join(app, 'js', 'config.js');
let cfg = fs.readFileSync(cfgFile, 'utf8').replace(/export const API_BASE = '[^']*';/, `export const API_BASE = '${API}';`);
fs.writeFileSync(cfgFile, cfg);
fs.writeFileSync(path.join(app, 'BUILD.json'), JSON.stringify({ api: API, built: new Date().toISOString() }));

const files = (function count(d) { return fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0); })(app);
const itch = path.join(dist, 'itch'); fs.mkdirSync(itch, { recursive: true });
const zip = new AdmZip(); zip.addLocalFolder(app); const zipFile = path.join(itch, 'gitarista-itch.zip'); zip.writeZip(zipFile);
console.log(`client bundle -> dist/app (${files} files, API ${API})\nitch.io zip   -> ${path.relative(root, zipFile)} (${(fs.statSync(zipFile).size / 1e6).toFixed(1)} MB; itch limit: 1000 files / 500 MB)`);
