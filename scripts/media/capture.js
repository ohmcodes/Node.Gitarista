// Screenshots + demo video of the real app, driven by Playwright (uses the installed Edge/Chrome; no browser download).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

export async function launch() {
  const base = { headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--ignore-certificate-errors'] };
  for (const opt of [{ channel: 'msedge' }, { channel: 'chrome' }, fs.existsSync(EDGE) ? { executablePath: EDGE } : null, {}]) {
    if (opt === null) continue;
    try { return await chromium.launch({ ...base, ...opt }); } catch { /* try the next browser */ }
  }
  throw new Error('No Chromium-based browser found (install Edge/Chrome or run: npx playwright-core install chromium)');
}

/** Pre-seed local settings so every shot looks the same (quiet, effects on). */
const seed = (theme, accent, extra = {}) => ({ gitarista: { prefs: { mode: theme, accent }, settings: { muteApp: true, hitFx: 'mix', bgStyle: 'aurora', mode: 'follow', parts: 'both', backingMode: 'off', labels: 'fret', speed: 1, volume: 0.8, ...extra }, progress: {}, ratings: {}, mine: {}, projects: {} } });

async function newPage(browser, base, { w = 1280, h = 800, theme = 'dark', accent = 'cyan', mobile = false, video = null, settings = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, ...(video ? { recordVideo: { dir: video, size: { width: w, height: h } } } : {}) });
  await ctx.addInitScript((s) => { try { localStorage.setItem('gitarista.v1', JSON.stringify(s.gitarista)); } catch { /* ignore */ } }, seed(theme, accent, settings));
  const page = await ctx.newPage(); page.on('pageerror', (e) => console.warn('  page error:', e.message));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  return { ctx, page };
}

// Draws a short riff in the TAB roll with real pointer events: click a lane (string) at a beat, drag to set the length, then type the fret digits.
// Geometry (see editor/roll.js): x = beat * ppb (64 at 100%), six lanes of equal height, string 1 on top.
const addNotes = (page) => page.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cv = document.querySelector('.rollmain'); const r = cv.getBoundingClientRect(); const k = cv.width / r.width; const ppb = 64, row = cv.height / 6;
  const ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + x / k, clientY: r.top + y / k, button: 0, bubbles: true, pointerId: 7 }));
  const key = (d) => window.dispatchEvent(new KeyboardEvent('keydown', { key: d, bubbles: true }));
  document.activeElement?.blur?.();
  const note = async (beat, s, fret, len) => {
    const x = beat * ppb + 3, y = (s - 1) * row + row / 2; ev('pointerdown', x, y); ev('pointermove', x + len * ppb - 4, y); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 }));
    for (const d of String(fret)) key(d); await sleep(20);
  };
  for (const [b, s, f, l] of [[0, 2, 1, 1], [1, 2, 3, 1], [2, 1, 0, 1], [3, 1, 3, 1], [4, 1, 0, 1], [5, 2, 3, 1], [6, 2, 1, 2], [8, 3, 2, 1], [9, 2, 1, 1], [10, 1, 0, 2]]) await note(b, s, f, l);
  document.querySelectorAll('.trk')[1].click(); await sleep(80);
  for (const [b, s, f, l] of [[0, 5, 3, 4], [4, 6, 3, 4], [8, 5, 0, 4]]) await note(b, s, f, l);
  await sleep(100);
});

export async function screenshots(browser, base, out) {
  fs.mkdirSync(out, { recursive: true }); const shot = async (page, name) => { await sleep(350); await page.screenshot({ path: path.join(out, name + '.png') }); console.log('  ', name); };
  // ---- desktop dark / cyan
  let { ctx, page } = await newPage(browser, base);
  await page.waitForSelector('.card'); await shot(page, '01-library');
  await page.goto(base + '/#/play/ode-to-joy'); await page.waitForSelector('#cv'); await page.click('#listen'); await sleep(3200);
  await page.evaluate(() => { const { stage } = window.__gitarista; [3, 4, 5, 6].forEach((str, i) => { stage.opts.hitFx = ['ripples', 'fireworks', 'beam', 'stars'][i]; stage.burst(str, '#22d3ee', 'perfect'); }); stage.milestone(20); });
  await shot(page, '02-player');
  await page.selectOption('.panel #bgStyle', 'synthwave'); await page.evaluate(() => { document.querySelector('#accentBtn').click(); document.querySelector('#accentMenu li[data-accent="violet"]').click(); }); await sleep(900); await shot(page, '03-player-synthwave');
  await page.goto(base + '/#/edit/ode-to-joy'); await page.waitForSelector('.rollmain'); await shot(page, '04-editor');
  await page.goto(base + '/#/edit/ode-to-joy'); await page.waitForSelector('.rollmain');
  await page.evaluate(async () => { const { printHtml } = await import('/js/editor/engrave.js'); const s = await (await fetch('/sheets/starter/ode-to-joy.json')).json(); s.timeSig = [4, 4]; s.tracks[0].notes.slice(0, 4).forEach((n, i) => { n.lyric = ['Joy', 'ful', 'joy', 'ful'][i]; }); const d = document.createElement('div'); d.id = 'shotOverlay'; d.style.cssText = 'position:fixed;inset:0;background:#fff;color:#000;z-index:99;padding:30px 120px;overflow:hidden'; d.innerHTML = printHtml(s, { letters: true }); document.body.append(d); });
  await shot(page, '05-print-sheet'); await page.evaluate(() => document.getElementById('shotOverlay')?.remove());
  await page.goto(base + '/#/compose'); await page.waitForSelector('.rollmain'); await addNotes(page); await shot(page, '06-compose');
  await page.goto(base + '/#/game'); await page.waitForSelector('.card'); await shot(page, '07-game');
  await page.goto(base + '/#/import'); await sleep(500); await shot(page, '08-import');
  await ctx.close();
  // ---- light / emerald
  ({ ctx, page } = await newPage(browser, base, { theme: 'light', accent: 'emerald' }));
  await page.waitForSelector('.card'); await shot(page, '09-library-light');
  await page.goto(base + '/#/play/twinkle-twinkle'); await page.waitForSelector('#cv'); await page.click('#listen'); await sleep(3000); await shot(page, '10-player-light');
  await ctx.close();
  // ---- phone
  ({ ctx, page } = await newPage(browser, base, { w: 390, h: 844, mobile: true }));
  await page.waitForSelector('.card'); await shot(page, '11-mobile-library');
  await page.goto(base + '/#/play/ode-to-joy'); await page.waitForSelector('#cv'); await page.click('#listen'); await sleep(3000); await shot(page, '12-mobile-player');
  await ctx.close();
}

/** ~40 s walkthrough captured as timed frames. Returns the path of an ffmpeg concat list. */
export async function video(browser, base, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const { ctx, page } = await newPage(browser, base, { w: 1280, h: 720 });
  const frames = []; let running = true; let i = 0;
  const loop = (async () => { while (running) { const t0 = Date.now(); const f = path.join(outDir, `f${String(i++).padStart(5, '0')}.jpg`); try { await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); frames.push({ f, t: t0 }); } catch { /* page navigating */ } } })();
  await page.waitForSelector('.card'); await sleep(1800);
  await page.fill('.toolbar input', 'ode'); await sleep(1200); await page.fill('.toolbar input', ''); await sleep(500);
  await page.goto(base + '/#/play/ode-to-joy'); await page.waitForSelector('#cv'); await sleep(1000);
  await page.click('#listen');
  for (const [style, accent] of [['aurora', 'cyan'], ['synthwave', 'violet'], ['fireflies', 'rose'], ['warp', 'amber']]) {
    await page.selectOption('.panel #bgStyle', style); await page.evaluate((a) => { document.querySelector('#accentBtn').click(); document.querySelector(`#accentMenu li[data-accent="${a}"]`).click(); }, accent);
    await page.evaluate(() => { const { stage } = window.__gitarista; for (const fx of ['sparks', 'ripples', 'fireworks', 'beam', 'confetti']) { stage.opts.hitFx = fx; stage.burst(1 + Math.floor(Math.random() * 6), '#22d3ee', 'perfect'); } });
    await sleep(3000);
  }
  await page.goto(base + '/#/compose'); await page.waitForSelector('.rollmain'); await sleep(700); await addNotes(page); await sleep(800); await page.click('#play'); await sleep(5000); await page.click('#play');
  await page.goto(base + '/#/edit/ode-to-joy'); await page.waitForSelector('.rollmain'); await sleep(2500);
  running = false; await loop; await ctx.close();
  const list = path.join(outDir, 'frames.txt');
  fs.writeFileSync(list, frames.map((x, k) => `file '${x.f.replace(/\\/g, '/')}'\nduration ${(((frames[k + 1]?.t ?? x.t + 120) - x.t) / 1000).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1).f.replace(/\\/g, '/')}'\n`);
  console.log(`   ${frames.length} frames (~${(frames.length / ((frames.at(-1).t - frames[0].t) / 1000)).toFixed(1)} fps)`);
  return list;
}
