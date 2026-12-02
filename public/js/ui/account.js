import { api, auth } from '../api.js';
import { API_BASE } from '../config.js';
import { store } from './store.js';
import { esc } from './library.js';

let cfg = {};

/** Merge server + local progress (max of each field) and push the union back. Best-effort. */
export async function syncNow() {
  if (!auth.token) return;
  try {
    const { progress: remote } = await api('/progress');
    const local = store.get().progress;
    for (const [id, r] of Object.entries(remote)) {
      const l = local[id] || {};
      local[id] = { best: Math.max(l.best || 0, r.best), stars: Math.max(l.stars || 0, r.stars), acc: Math.max(l.acc || 0, r.acc), plays: Math.max(l.plays || 0, r.plays), lastAt: Math.max(l.lastAt || 0, r.lastAt) };
    }
    store.save();
    await api('/progress', { method: 'PUT', body: { progress: local } });
    for (const [id, n] of Object.entries(store.get().ratings)) api(`/ratings/${encodeURIComponent(id)}`, { method: 'PUT', body: { stars: n } }).catch(() => {});
  } catch { /* offline: local data stays the source of truth */ }
}

export function initAccount(btn) {
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:16px;padding:22px;min-width:280px';
  document.body.append(dlg);
  const paint = () => { btn.textContent = auth.user ? `👤 ${auth.user.name}` : 'Sign in'; };
  auth.onChange(paint); paint();
  store.onChange = () => syncNow();

  const finish = async (res) => { auth.set(res); dlg.close(); await syncNow(); location.reload(); };

  btn.onclick = async () => {
    cfg = await fetch(API_BASE + '/api/config').then((r) => r.json()).catch(() => ({}));
    if (auth.user) {
      dlg.innerHTML = `<h3>${esc(auth.user.name)}</h3><p class="muted">Signed in with ${esc(auth.user.provider)}. Progress syncs to your account.</p>
        <div class="row"><button id="prof">Profile</button><button id="out">Sign out</button><button id="x">Close</button></div>`;
      dlg.querySelector('#prof').onclick = () => { dlg.close(); location.hash = '#/profile'; };
      dlg.querySelector('#out').onclick = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); auth.set(null); dlg.close(); location.reload(); };
    } else {
      dlg.innerHTML = `<h3>Sign in</h3><p class="muted">Guest mode saves progress on this device only.</p>
        <div class="row" style="flex-direction:column">
          <div id="g"></div>
          <button id="itch" ${cfg.itchClientId ? '' : 'disabled title="itch.io login not configured"'}>Sign in with itch.io</button>
          <button id="guest">Continue as guest</button></div><div id="err" class="muted"></div>`;
      dlg.querySelector('#guest').onclick = () => dlg.close();
      dlg.querySelector('#itch').onclick = () => {
        const redirect = encodeURIComponent(location.origin + '/auth-itch.html');
        const w = open(`https://itch.io/user/oauth?client_id=${cfg.itchClientId}&scope=profile%3Ame&response_type=token&redirect_uri=${redirect}`, 'itchlogin', 'width=520,height=640');
        addEventListener('message', async function h(e) {
          if (e.origin !== location.origin || !e.data?.itchToken) return;
          removeEventListener('message', h); w?.close();
          try { finish(await api('/auth/itch', { method: 'POST', body: { accessToken: e.data.itchToken } })); } catch (er) { dlg.querySelector('#err').textContent = er.message; }
        });
      };
      if (cfg.googleClientId) {
        const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
        s.onload = () => {
          google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: async (r) => { try { finish(await api('/auth/google', { method: 'POST', body: { credential: r.credential } })); } catch (er) { dlg.querySelector('#err').textContent = er.message; } } });
          google.accounts.id.renderButton(dlg.querySelector('#g'), { theme: 'outline', size: 'large' });
        };
        document.head.append(s);
      } else dlg.querySelector('#g').innerHTML = '<button disabled title="Google login not configured">Sign in with Google</button>';
    }
    dlg.querySelector('#x')?.addEventListener('click', () => dlg.close());
    dlg.showModal();
  };
}
