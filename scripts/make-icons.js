// Render the app icon (public/favicon.svg: a guitar pick over six strings) to PNGs for PWA / Electron / Android / itch. Run: npm run icons
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'public', 'favicon.svg'));
const out = path.join(root, 'public', 'icons'); fs.mkdirSync(out, { recursive: true });
for (const s of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) await sharp(svg, { density: 384 }).resize(s, s).png().toFile(path.join(out, `icon-${s}.png`));
import pngToIco from 'png-to-ico';
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), await pngToIco([16, 32, 48, 64, 128, 256].map((s) => path.join(out, `icon-${s}.png`))));
console.log('icons written to public/icons and build/icon.ico');
