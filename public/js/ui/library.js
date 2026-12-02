import { store } from './store.js';
import { api } from '../api.js';
import { API_BASE } from '../config.js';
import { auth } from '../api.js';
import { TUNINGS } from '../shared/fretboard.js';

let community = {};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEVELS = ['beginner', 'intermediate', 'advanced', 'pro'];
const PAGE = 60;
let cache = null;

export async function loadIndex() {
  if (cache) return cache;
  const r = await fetch('sheets/index.json', { cache: 'no-cache' });
  cache = await r.json();
  return cache;
}

/** Index items = server/static index + this device's own sheets (flagged local). */
export async function allItems() {
  const idx = await loadIndex();
  const mine = Object.values(store.get().mine).map(({ tracks, ...m }) => ({ ...m, local: true, path: '' }));
  return [...mine, ...idx.items];
}

/** Fetch the full lesson for an index item (local sheets come from localStorage). */
export async function loadSheet(meta) {
  if (meta.local) return store.get().mine[meta.id];
  return (await fetch(`sheets/${meta.path}`)).json();
}

export const starsHtml = (n, cls = '') => [1, 2, 3, 4, 5].map((i) => `<span class="${i <= n ? 'on' : ''} ${cls}" data-s="${i}">★</span>`).join('');

export async function renderLibrary(view) {
  const idx = await loadIndex(); idx.all = await allItems();
  const genres = [...new Set(idx.all.map((s) => s.genre))].sort();
  view.innerHTML = `
    <div class="toolbar">
      <input id="q" placeholder="Search ${idx.count} sheets…">
      <select id="g"><option value="">All genres</option>${genres.map((g) => `<option>${esc(g)}</option>`).join('')}</select>
      <select id="l"><option value="">All levels</option>${LEVELS.map((l) => `<option>${l}</option>`).join('')}</select>
      <select id="h"><option value="">Any part</option><option value="lead">Lead (melody)</option><option value="rhythm">Rhythm (chords)</option></select>
      <select id="n"><option value="">Any date</option><option value="1">Added today</option><option value="7">Added this week</option></select>
    </div>
    <div class="chiprow" id="coll"></div>
    <div id="hv" class="muted" style="font-size:12px;margin-bottom:10px"></div>
    <div class="grid" id="grid"></div>
    <div style="text-align:center;margin:18px"><button id="more">Load more</button></div>`;
  const $ = (id) => view.querySelector('#' + id);
  let shown = PAGE, list = [];
  const draw = () => {
    const q = $('q').value.toLowerCase(), g = $('g').value, l = $('l').value, h = $('h').value, n = +$('n').value;
    const fresh = (s, days) => s.addedAt && Date.now() - Date.parse(s.addedAt) < days * 864e5;
    list = idx.all.filter((s) => (!g || s.genre === g) && (!l || s.level === l) && (!h || (s.parts || []).includes(h)) && (!n || fresh(s, n)) &&
      (!q || `${s.title} ${s.composer} ${s.genre} ${s.tuning || ''}`.toLowerCase().includes(q)));
    const st = store.get();
    $('grid').innerHTML = list.slice(0, shown).map((s) => {
      const p = st.progress[s.id]; const my = st.ratings[s.id] || 0;
      return `<div class="card" data-id="${esc(s.id)}">
        <h3>${esc(s.title)} ${fresh(s, 2) ? '<span class="chip lv">New</span>' : ''}</h3><small>${esc(s.composer)}${s.creator && !s.local && String(s.id).startsWith('c-') ? ' · by ' + esc(s.creator) : ''}</small>
        <div><span class="chip lv">${esc(s.level)}</span><span class="chip">${esc(s.genre)}</span><span class="chip">${(s.parts || []).join('+')}</span>${s.tuning && s.tuning !== 'standard' ? `<span class="chip">${esc(TUNINGS[s.tuning]?.name.split(' (')[0] || s.tuning)}</span>` : ''}${s.local ? '<span class="chip lv">My sheet</span>' : ''}${String(s.id).startsWith('c-') ? '<span class="chip lv">Community</span>' : ''}</div>
        <div class="stars" data-id="${esc(s.id)}" title="Your rating">${starsHtml(my)} ${community[s.id] ? `<small class="muted">${community[s.id].avg} (${community[s.id].n})</small>` : ''}</div>
        ${String(s.id).startsWith('c-') && auth.user ? (s.creatorId === auth.user.id ? `<small><a href="#" data-del="${esc(s.id)}">Delete my sheet</a></small>` : `<small><a href="#" data-rep="${esc(s.id)}">Report</a></small>`) : ''}
        <small>${p ? `Best ${p.best} · ${'★'.repeat(p.stars)} · ${p.plays}×` : 'Not played yet'} · ${esc(s.license)}</small></div>`;
    }).join('') || '<p class="muted">No sheets match.</p>';
    $('more').style.display = list.length > shown ? '' : 'none';
  };
  const COLL = [['All', ''], ['🎄 Christmas', 'holiday'], ['🙏 Worship hymns', 'worship'], ['✝ Easter', 'easter'], ['🎻 Classical', 'classical'], ['🌿 Folk', 'folk'], ['🧒 Kids songs', 'nursery'], ['🎸 Rock', 'rock'], ['💃 Flamenco', 'flamenco'], ['🎷 Jazz', 'jazz'], ['🎤 Blues', 'blues']];
  const collBox = $('coll'); const have = new Set(genres);
  collBox.innerHTML = COLL.filter(([, g]) => !g || have.has(g)).map(([label, g]) => `<button type="button" class="chipbtn" data-g="${g}">${label}</button>`).join('');
  const paintColl = () => collBox.querySelectorAll('.chipbtn').forEach((b) => b.classList.toggle('on', b.dataset.g === $('g').value));
  collBox.onclick = (e) => { const b = e.target.closest('.chipbtn'); if (!b) return; $('g').value = b.dataset.g; shown = PAGE; draw(); paintColl(); };
  $('g').addEventListener('change', paintColl); paintColl();
  ['q', 'g', 'l', 'h', 'n'].forEach((id) => { $(id).oninput = () => { shown = PAGE; draw(); }; });
  $('more').onclick = () => { shown += PAGE; draw(); };
  $('grid').onclick = (e) => {
    const act = e.target.closest('[data-del],[data-rep]');
    if (act) {
      e.preventDefault(); e.stopPropagation();
      if (act.dataset.del) { if (confirm('Delete this shared sheet for everyone? This cannot be undone.')) api(`/community/sheets/${encodeURIComponent(act.dataset.del)}`, { method: 'DELETE' }).then(() => { cache = null; renderLibrary(view); }).catch((er) => alert(er.message)); }
      else { const reason = prompt('Why are you reporting this sheet? (spam, copyright, offensive…)'); if (reason !== null) api(`/community/sheets/${encodeURIComponent(act.dataset.rep)}/report`, { method: 'POST', body: { reason } }).then((r) => { alert(r.hidden ? 'Thanks, the sheet was hidden pending review.' : 'Thanks, your report was sent.'); if (r.hidden) { cache = null; renderLibrary(view); } }).catch((er) => alert(er.message)); }
      return;
    }
    const star = e.target.closest('.stars span');
    if (star) { store.rate(star.parentElement.dataset.id, +star.dataset.s); draw(); e.stopPropagation(); return; }
    const card = e.target.closest('.card'); if (card) location.hash = `#/play/${encodeURIComponent(card.dataset.id)}`;
  };
  draw();
  api('/ratings').then((r) => { community = r.ratings; draw(); }).catch(() => {}); // community averages (needs server)
  fetch(API_BASE + '/api/harvest/status').then((r) => r.json()).then((s) => {
    $('hv').textContent = s.lastRun ? `Library auto-updates daily · last import ${new Date(s.lastRun).toLocaleString()} (+${s.added} new)` : 'Library auto-updates daily from free, licensed sources.';
  }).catch(() => {});
}
