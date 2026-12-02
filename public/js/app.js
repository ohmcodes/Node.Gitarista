import { API_BASE, SITE } from './config.js';
import { store } from './ui/store.js';
import { renderLibrary } from './ui/library.js';
import { renderPlayer } from './ui/playerView.js';
import { renderHelp } from './ui/help.js';
import { initAccount, syncNow } from './ui/account.js';
import { renderEditor } from './ui/editor.js';
import { renderCompose } from './ui/compose.js';
import { renderGame } from './ui/game.js';
import { renderImport } from './ui/import.js';
import { renderProfile } from './ui/profile.js';
import { initWakeLock } from './ui/wake.js';
initWakeLock();

const root = document.documentElement;
const view = document.getElementById('view');

// theme
const prefs = store.get().prefs;
root.dataset.theme = prefs.mode; root.dataset.accent = prefs.accent;
// theme: one icon button (sun in dark mode = "go light", moon in light mode = "go dark")
const ICONS = {
  sun: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
};
const modeEl = document.getElementById('themeBtn');
const paintMode = () => { modeEl.innerHTML = root.dataset.theme === 'dark' ? ICONS.sun : ICONS.moon; };
modeEl.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; store.setPref('mode', root.dataset.theme); paintMode(); };
paintMode();

// accent: dropdown whose button and options are colored circles
const accBtn = document.getElementById('accentBtn'), accMenu = document.getElementById('accentMenu');
const ACCENTS = { cyan: '#22d3ee', violet: '#a78bfa', emerald: '#34d399', amber: '#fbbf24', rose: '#fb7185', blue: '#60a5fa' };
accMenu.innerHTML = Object.entries(ACCENTS).map(([k, c]) => `<li role="option" data-accent="${k}" tabindex="0" title="${k[0].toUpperCase() + k.slice(1)}"><i class="dot" style="--c:${c}"></i><span>${k[0].toUpperCase() + k.slice(1)}</span></li>`).join('');
const paintAccent = () => {
  accBtn.querySelector('.dot').style.setProperty('--c', ACCENTS[root.dataset.accent]);
  accMenu.querySelectorAll('li').forEach((li) => li.setAttribute('aria-selected', li.dataset.accent === root.dataset.accent));
};
const closeAcc = () => { accMenu.hidden = true; accBtn.setAttribute('aria-expanded', 'false'); };
accBtn.onclick = (e) => { e.stopPropagation(); accMenu.hidden = !accMenu.hidden; accBtn.setAttribute('aria-expanded', String(!accMenu.hidden)); };
const pickAcc = (li) => { if (!li) return; root.dataset.accent = li.dataset.accent; store.setPref('accent', li.dataset.accent); paintAccent(); closeAcc(); accBtn.focus(); };
accMenu.onclick = (e) => pickAcc(e.target.closest('li'));
accMenu.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickAcc(e.target.closest('li')); } };
document.addEventListener('click', closeAcc);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAcc(); });
paintAccent();

// footer
document.getElementById('footer').innerHTML =
  `<div>${Object.entries(SITE.donate).map(([k, u]) => `<a href="${u}" target="_blank" rel="noopener">♥ ${k}</a>`).join('')}</div>` +
  `<div style="margin-top:8px">© ${new Date().getFullYear()} ${SITE.name} · <a href="${SITE.github}" target="_blank" rel="noopener">Source on GitHub</a> · MIT License</div>`;

// installable + offline: network-first service worker (never serves stale code while online)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
initAccount(document.getElementById('acct'));
syncNow();
let cleanup = null;
async function route() {
  cleanup?.(); cleanup = null;
  const [, r, arg] = location.hash.split('/');
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === (r || '')));
  if (r === 'play') cleanup = await renderPlayer(view, decodeURIComponent(arg || ''));
  else if (r === 'edit') cleanup = await renderEditor(view, decodeURIComponent(arg || ''));
  else if (r === 'game') cleanup = arg ? await renderPlayer(view, decodeURIComponent(arg), { game: true }) : await renderGame(view);
  else if (r === 'import') cleanup = await renderImport(view);
  else if (r === 'compose') cleanup = await renderCompose(view, decodeURIComponent(arg || ''));
  else if (r === 'profile') cleanup = await renderProfile(view);
  else if (r === 'help') renderHelp(view);
  else await renderLibrary(view);
}
addEventListener('hashchange', route);
route();
export { API_BASE };
