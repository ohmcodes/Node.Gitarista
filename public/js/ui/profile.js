import { api, auth } from '../api.js';
import { esc, loadIndex } from './library.js';

/** #/profile: stats, rename, my published sheets (delete) and, for admins, the moderation queue. */
export async function renderProfile(view) {
  if (!auth.user) { view.innerHTML = '<div class="help"><h1>Profile</h1><p>Sign in (top right) to see your profile, challenge stats and published sheets.</p></div>'; return null; }
  view.innerHTML = '<div class="help" style="max-width:820px"><h1>Profile</h1><p class="muted">Loading…</p></div>';
  let p; try { p = await api('/me/profile'); } catch (e) { view.querySelector('p').textContent = e.message; return null; }
  const idx = await loadIndex(); const mine = idx.items.filter((s) => String(s.id).startsWith('c-') && s.creatorId === p.user.id);
  const title = (id) => esc(idx.items.find((s) => s.id === id)?.title || id);
  view.innerHTML = `<div class="help" style="max-width:820px"><h1>👤 ${esc(p.user.name)}</h1>
    <p class="muted">Signed in with ${esc(p.user.provider)} · member since ${p.joined ? new Date(p.joined).toLocaleDateString() : '—'}</p>
    <div class="panel"><b>Display name</b><div class="row"><input id="nm" maxlength="30" value="${esc(p.user.name)}"><button id="sv">Save</button><span id="nmsg" class="muted"></span></div></div>
    <div class="panel" style="margin-top:12px"><b>Stats</b>
      <div>Sheets practiced: <b>${p.practice.sheets}</b> · practice plays: <b>${p.practice.plays}</b></div>
      <div>Challenge runs: <b>${p.challenge.plays}</b> · total score: <b>${p.challenge.total}</b> · best stars: <b>${'★'.repeat(p.challenge.bestStars) || '—'}</b></div></div>
    <div class="panel" style="margin-top:12px"><b>Recent challenges</b>${p.recent.length ? p.recent.map((r) => `<div><a href="#/game/${encodeURIComponent(r.sheetId)}">${title(r.sheetId)}</a> — ${r.score} ${'★'.repeat(r.stars)} <small class="muted">${new Date(r.created).toLocaleDateString()}</small></div>`).join('') : '<small class="muted">None yet.</small>'}</div>
    <div class="panel" style="margin-top:12px"><b>My shared sheets</b>${mine.length ? mine.map((s) => `<div class="row" style="align-items:center"><a href="#/play/${encodeURIComponent(s.id)}" style="flex:1">${esc(s.title)}</a><button data-del="${esc(s.id)}">Delete</button></div>`).join('') : '<small class="muted">You have not shared any sheet. Open a sheet in the editor and choose Share.</small>'}</div>
    ${p.admin ? '<div class="panel" style="margin-top:12px" id="mod"><b>Moderation (admin)</b><div id="modl" class="muted">Loading…</div></div>' : ''}</div>`;
  const $ = (q) => view.querySelector(q);
  $('#sv').onclick = async () => { try { const r = await api('/me/name', { method: 'PUT', body: { name: $('#nm').value } }); auth.set({ token: auth.token, user: { ...auth.user, name: r.name } }); $('#nmsg').textContent = 'Saved'; } catch (e) { $('#nmsg').textContent = e.message; } };
  view.onclick = async (e) => {
    const d = e.target.closest('[data-del]'); if (d && confirm('Delete this shared sheet for everyone? This cannot be undone.')) { try { await api(`/community/sheets/${encodeURIComponent(d.dataset.del)}`, { method: 'DELETE' }); location.reload(); } catch (er) { alert(er.message); } }
    const a = e.target.closest('[data-adm]'); if (a) { const [act, id] = a.dataset.adm.split(':'); if (act === 'rm' && !confirm('Delete this sheet permanently?')) return; await api(act === 'rm' ? `/admin/sheets/${id}` : `/admin/restore/${id}`, { method: act === 'rm' ? 'DELETE' : 'POST' }).catch((er) => alert(er.message)); renderProfile(view); }
  };
  if (p.admin) {
    const { reports } = await api('/admin/reports');
    $('#modl').innerHTML = reports.length ? reports.map((r) => `<div class="row" style="align-items:center"><span style="flex:1">${title(r.sheet_id)} <small class="muted">${r.n} report(s)${r.hidden ? ' · hidden' : ''} ${esc(r.reasons.join('; '))}</small></span>${r.hidden ? `<button data-adm="restore:${esc(r.sheet_id)}">Restore</button>` : ''}<button data-adm="rm:${esc(r.sheet_id)}">Delete</button></div>`).join('') : 'No reports.';
  }
  return () => { view.onclick = null; };
}
