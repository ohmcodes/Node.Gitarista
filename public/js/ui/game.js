import { api, auth } from '../api.js';
import { store } from './store.js';
import { allItems, esc } from './library.js';

// Deterministic "daily challenge": same sheet for everyone on a given UTC day.
const dayIndex = () => Math.floor(Date.now() / 864e5);
const pick = (items, salt = 0) => items.length ? items[(dayIndex() * 7919 + salt * 104729) % items.length] : null;

export async function renderGame(view) {
  const items = (await allItems()).filter((s) => !s.local);
  const playable = items.filter((s) => s.noteCount >= 30 && s.noteCount <= 400 && ['beginner', 'intermediate'].includes(s.level));
  const daily = pick(playable.length ? playable : items);
  const quick = ['beginner', 'intermediate', 'advanced', 'pro'].map((l, i) => pick(items.filter((s) => s.level === l && s.noteCount <= 800), i + 1)).filter(Boolean);
  const best = store.get().progress;

  view.innerHTML = `<div class="help" style="max-width:900px">
    <h1>Game</h1>
    <p class="muted">Challenge mode plays along in real time: hit notes on the beat for <b style="color:#22d3ee">Perfect</b>, <b style="color:#4ade80">Good</b>, <b style="color:#fbbf24">Bad</b> — or <b style="color:#f87171">Miss</b> them. Combos boost your score; faster speed multiplies it. Sign in to join the leaderboards.</p>
    <div class="grid" style="margin:16px 0">
      ${daily ? card(daily, '★ Daily challenge', best) : ''}${quick.map((s) => card(s, `Quick pick · ${s.level}`, best)).join('')}
    </div>
    <div class="row" style="align-items:flex-start;gap:24px">
      <div style="flex:1;min-width:260px"><h2>Daily challenge board</h2><div id="lbd" class="muted">Loading…</div></div>
      <div style="flex:1;min-width:260px"><h2>Global leaderboard</h2><div id="lbg" class="muted">Loading…</div><small class="muted">Sum of each player's best score per sheet.</small></div>
    </div>
    <p class="muted">${auth.user ? `Signed in as ${esc(auth.user.name)}.` : 'Playing as guest: scores stay on this device.'} Any sheet can be played as a challenge from its page.</p></div>`;
  view.querySelectorAll('.card').forEach((c) => { c.onclick = () => { location.hash = `#/game/${encodeURIComponent(c.dataset.id)}`; }; });

  const table = (rows) => rows.length ? `<table style="width:100%;border-collapse:collapse">${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td style="text-align:right"><b>${r.score}</b></td></tr>`).join('')}</table>` : 'No scores yet — be the first!';
  if (daily) api(`/leaderboard/sheet/${encodeURIComponent(daily.id)}`).then((r) => { view.querySelector('#lbd').innerHTML = table(r.rows); }).catch(() => { view.querySelector('#lbd').textContent = 'Leaderboard needs the server.'; });
  api('/leaderboard/global').then((r) => { view.querySelector('#lbg').innerHTML = table(r.rows); }).catch(() => { view.querySelector('#lbg').textContent = 'Leaderboard needs the server.'; });
  return null;
}

function card(s, tag, best) {
  const p = best[s.id];
  return `<div class="card" data-id="${esc(s.id)}"><span class="chip lv">${esc(tag)}</span><h3>${esc(s.title)}</h3><small>${esc(s.composer)} · ${s.noteCount} notes</small>
    <small>${p ? `Your best ${p.best} · ${'★'.repeat(p.stars)}` : 'Not played yet'}</small></div>`;
}
