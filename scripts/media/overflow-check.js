// Reports routes whose page is wider than the viewport (horizontal scroll) at phone/tablet widths. Run: node scripts/media/overflow-check.js
process.env.DB_FILE = ':memory:';
import { createApp } from '../../libs/app.js';
import { launch } from './capture.js';

const server = createApp().listen(0); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const routes = ['#/', '#/play/ode-to-joy', '#/edit', '#/compose', '#/import', '#/game', '#/help'];
let bad = 0;
try {
  for (const w of [320, 375, 600, 768]) {
    const page = await browser.newPage({ viewport: { width: w, height: 800 } });
    for (const r of routes) {
      await page.goto(`${base}/${r}`); await page.waitForTimeout(700);
      const info = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth; const wide = [];
        for (const el of document.querySelectorAll('body *')) { const b = el.getBoundingClientRect(); if (b.width && b.right > vw + 1 && !el.closest('canvas,.rollscroll,.dd-menu,[hidden]')) wide.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`); }
        return { vw, sw: document.documentElement.scrollWidth, wide: [...new Set(wide)].slice(0, 6) };
      });
      if (info.sw > info.vw + 1) { bad++; console.log(`${w}px ${r}: scrollWidth ${info.sw} > ${info.vw}  ${info.wide.join(' ')}`); }
    }
    await page.close();
  }
  console.log(bad ? `${bad} overflowing page(s)` : 'no horizontal overflow');
} finally { await browser.close(); server.close(); }
