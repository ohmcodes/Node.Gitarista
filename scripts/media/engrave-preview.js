// Renders engraved systems of one or more sheets to PNG for eyeballing the engraver: node scripts/media/engrave-preview.js <sheet.json> [out.png] [firstSystems=2]
import fs from 'node:fs';
import { launch } from './capture.js';
import { engrave } from '../../public/js/editor/engrave.js';

const [file, out = 'engrave-preview.png', n = '2'] = process.argv.slice(2);
const sheet = JSON.parse(fs.readFileSync(file, 'utf8'));
const html = `<body style="margin:0;background:#fff">${engrave(sheet).slice(0, +n).join('')}</body>`;
const browser = await launch();
try { const p = await browser.newPage({ viewport: { width: 780, height: 300 * +n } }); await p.setContent(html); await p.screenshot({ path: out, fullPage: true }); console.log('wrote', out); } finally { await browser.close(); }
