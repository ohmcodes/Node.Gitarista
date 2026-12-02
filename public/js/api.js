import { API_BASE } from './config.js';

const KEY = 'gitarista.auth';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
let session = read(); // {token, user}
const listeners = new Set();

export const auth = {
  get user() { return session?.user || null; },
  get token() { return session?.token || null; },
  set(s) { session = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* ignore */ } listeners.forEach((f) => f(auth.user)); },
  onChange(f) { listeners.add(f); },
};

export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API_BASE + '/api' + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(auth.token ? { authorization: `Bearer ${auth.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && auth.token) auth.set(null); // expired session -> back to guest
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
