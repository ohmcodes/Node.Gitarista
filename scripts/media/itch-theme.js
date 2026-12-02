// itch.io page theme assets: horizontal banner, page background, embed background, animated cover GIF, screenshot GIF.
// Sizes (itch limits: 3 MB per image; banner displays up to ~960 px wide; cover 630x500 recommended, min 315x250):
//   banner 1920x480 (4:1, shows at 960x240) · background 1920x1080 · embed background 1920x1080 · cover gif 630x500 · screenshot gif 640x360
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';

export const THEME = { bg: '#070b16', bg2: '#0f172a', text: '#e5ecf8', link: '#22d3ee', button: '#22d3ee', buttonText: '#06101c', border: '#334155', accent2: '#a78bfa' };
const b64 = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const glows = `radial-gradient(900px 500px at 85% -10%,#22d3ee33,transparent),radial-gradient(700px 500px at -10% 110%,#a78bfa33,transparent),${THEME.bg}`;
const fretboard = (w, h) => { // faint fretboard (six strings + fret wires) along the bottom of the background images
  const bh = h * 0.12; let s = '';
  for (let i = 0; i < 6; i++) s += `<i class="st" style="top:${(i + 0.5) * (bh / 6)}px;height:${1 + (5 - i) * 0.4}px"></i>`;
  for (let x = 0; x < w; x += 120) s += `<i class="fr" style="left:${x}px"></i>`;
  return `<div style="position:absolute;left:0;bottom:0;width:${w}px;height:${bh}px;opacity:.09">${s}</div><style>div i{position:absolute;background:#e5ecf8}div i.st{left:0;width:100%}div i.fr{top:0;width:3px;height:100%}</style>`;
};

const bannerHtml = (icon, shot) => `<!doctype html><meta charset=utf-8><style>*{margin:0;box-sizing:border-box}body{width:1920px;height:480px;overflow:hidden;position:relative;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:${THEME.text};background:${glows}}
.logo{position:absolute;left:110px;top:90px;display:flex;gap:28px;align-items:center}.logo img{width:130px;height:130px;border-radius:22%}
.logo b{font-size:120px;letter-spacing:2px;background:linear-gradient(90deg,#22d3ee,#a78bfa);-webkit-background-clip:text;color:transparent}
.tag{position:absolute;left:116px;top:280px;font-size:44px;color:#cbd5e1}.chips{position:absolute;left:116px;top:366px;display:flex;gap:14px}.chips span{border:1px solid ${THEME.border};border-radius:99px;padding:8px 22px;font-size:26px;color:#94a3b8;background:#070b16cc}
.s{position:absolute;right:90px;top:50px;width:560px;border-radius:14px;border:1px solid ${THEME.border};box-shadow:0 20px 60px #000a;transform:rotate(2deg)}</style>
<div class=logo><img src="${icon}"><b>Gitarista</b></div><div class=tag>Learn guitar with falling tab notes</div><div class=chips><span>mic listening</span><span>free sheets</span><span>composer</span><span>game</span></div><img class=s src="${shot}">`;

const bgHtml = (w, h, extra = '') => `<!doctype html><meta charset=utf-8><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${glows}">${extra}${fretboard(w, h)}</body>`;

export async function itchTheme(browser, shotsDir, vidDir, outDir, icon256, coverCard) {
  fs.mkdirSync(outDir, { recursive: true });
  const shot = (n) => b64(path.join(shotsDir, n + '.png')), icon = b64(icon256);
  const render = async (name, w, h, html) => { const p = await browser.newPage({ viewport: { width: w, height: h } }); await p.setContent(html); await p.waitForTimeout(250); await p.screenshot({ path: path.join(outDir, name) }); await p.close(); console.log('  ', name); };
  await render('banner-1920x480.png', 1920, 480, bannerHtml(icon, shot('02-player')));
  await render('background-1920x1080.png', 1920, 1080, bgHtml(1920, 1080));
  const stars = Array.from({ length: 70 }, (_, i) => `<b style="position:absolute;left:${(i * 977) % 1920}px;top:${(i * 463) % 900}px;width:3px;height:3px;border-radius:9px;background:#a78bfa;opacity:${0.2 + (i % 5) / 10}"></b>`).join('');
  await render('embed-background-1920x1080.png', 1920, 1080, bgHtml(1920, 1080, stars));

  const run = (args) => { const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }); if (r.status !== 0) throw new Error('ffmpeg failed'); };
  // animated cover: the card with rotating screenshot pairs (<= 3 MB)
  const fr = path.join(outDir, '.frames'); fs.rmSync(fr, { recursive: true, force: true }); fs.mkdirSync(fr);
  const pairs = [['02-player', '06-compose'], ['03-player-synthwave', '01-library'], ['04-editor', '07-game'], ['10-player-light', '05-print-sheet']].filter((p) => p.every((n) => fs.existsSync(path.join(shotsDir, n + '.png'))));
  const page = await browser.newPage({ viewport: { width: 630, height: 500 } });
  for (let i = 0; i < pairs.length; i++) { await page.setContent(coverCard(630, 500, 'Learn guitar with falling tab notes. Play your real guitar and the app listens.', shot(pairs[i][0]), shot(pairs[i][1]), icon)); await page.waitForTimeout(200); await page.screenshot({ path: path.join(fr, `c${i}.png`) }); }
  await page.close();
  const lst = pairs.map((_, i) => `file 'c${i}.png'\nduration 1.4`).join('\n') + `\nfile 'c${pairs.length - 1}.png'`; fs.writeFileSync(path.join(fr, 'list.txt'), lst);
  run(['-f', 'concat', '-safe', '0', '-i', path.join(fr, 'list.txt'), '-vf', 'fps=10,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse', '-loop', '0', path.join(outDir, 'cover-630x500.gif')]);
  fs.rmSync(fr, { recursive: true, force: true });
  // screenshot gif from the demo video: 640x360, 12 s, shrink until under 3 MB
  const mp4 = path.join(vidDir, 'gitarista-demo.mp4');
  if (fs.existsSync(mp4)) {
    const out = path.join(outDir, 'screenshot-demo-640x360.gif');
    for (const [fps, colors] of [[12, 128], [10, 96], [8, 64]]) {
      run(['-ss', '2', '-t', '12', '-i', mp4, '-vf', `fps=${fps},scale=640:360:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}[p];[b][p]paletteuse=dither=bayer`, '-loop', '0', out]);
      if (fs.statSync(out).size < 2.9e6) break;
    }
  }
  for (const f of fs.readdirSync(outDir)) if (/\.(gif|png)$/.test(f) && f !== 'icon-512.png') console.log(`   ${f} ${(fs.statSync(path.join(outDir, f)).size / 1e6).toFixed(2)} MB`);
}
