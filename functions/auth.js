import crypto from 'node:crypto';
import { getDb } from '../libs/db.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function upsertUser(provider, providerId, name, avatar) {
  const db = getDb();
  db.prepare(`INSERT INTO users(provider, provider_id, name, avatar, created) VALUES(?,?,?,?,?)
    ON CONFLICT(provider, provider_id) DO UPDATE SET name = excluded.name, avatar = excluded.avatar`)
    .run(provider, String(providerId), name || 'Guitarist', avatar || '', Date.now());
  return db.prepare('SELECT id, provider, name, avatar FROM users WHERE provider = ? AND provider_id = ?').get(provider, String(providerId));
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  getDb().prepare('INSERT INTO sessions(token_hash, user_id, created) VALUES(?,?,?)').run(sha(token), userId, Date.now());
  return token;
}

export function userFromToken(token) {
  if (!token) return null;
  return getDb().prepare('SELECT u.id, u.provider, u.name, u.avatar FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha(token)) || null;
}

/** Bearer-token auth (works cross-origin for itch/Electron/APK, no cookies). */
export function requireUser(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const user = userFromToken(m?.[1]);
  if (!user) return res.status(401).json({ error: 'Sign in required' });
  req.user = user; next();
}

export function logout(token) { getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)); }

// ---- provider verification ----
export async function verifyGoogle(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('Google sign-in is not configured');
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!r.ok) throw new Error('Invalid Google token');
  const p = await r.json();
  if (p.aud !== clientId) throw new Error('Google token audience mismatch');
  return { id: p.sub, name: p.name || p.email?.split('@')[0], avatar: p.picture };
}

export async function verifyItch(accessToken) {
  const r = await fetch(`https://itch.io/api/1/${encodeURIComponent(accessToken)}/me`);
  if (!r.ok) throw new Error('Invalid itch.io token');
  const p = await r.json();
  if (!p.user) throw new Error('Invalid itch.io token');
  return { id: p.user.id, name: p.user.display_name || p.user.username, avatar: p.user.cover_url };
}
