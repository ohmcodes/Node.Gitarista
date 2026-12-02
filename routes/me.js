import { Router } from 'express';
import crypto from 'node:crypto';
import { requireUser } from '../functions/auth.js';
import { getDb } from '../libs/db.js';
import { report, listReports, restore, removeSheet, isAdmin, isCommunityId } from '../functions/moderation.js';
import { rateLimit } from '../libs/rateLimit.js';

export const meRouter = Router();

// --- profile page data
meRouter.get('/me/profile', requireUser, (req, res) => {
  const db = getDb(), id = req.user.id;
  const challenge = db.prepare('SELECT COUNT(*) AS plays, COALESCE(SUM(score),0) AS total, COALESCE(MAX(stars),0) AS bestStars FROM scores WHERE user_id = ?').get(id);
  const practice = db.prepare('SELECT COUNT(*) AS sheets, COALESCE(SUM(plays),0) AS plays FROM progress WHERE user_id = ?').get(id);
  const recent = db.prepare('SELECT sheet_id AS sheetId, score, stars, created FROM scores WHERE user_id = ? ORDER BY created DESC LIMIT 10').all(id);
  const joined = db.prepare('SELECT created FROM users WHERE id = ?').get(id)?.created;
  res.json({ user: req.user, joined, challenge, practice, recent, admin: isAdmin(req.user) });
});
meRouter.put('/me/name', requireUser, rateLimit({ windowMs: 3600_000, max: 10 }), (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/[<>]/g, '').slice(0, 30); if (name.length < 2) return res.status(400).json({ error: 'Name must be 2-30 characters' });
  getDb().prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id); res.json({ ok: true, name });
});

// --- reports + admin
meRouter.post('/community/sheets/:id/report', requireUser, rateLimit({ windowMs: 3600_000, max: 20 }), (req, res) => {
  if (!isCommunityId(req.params.id)) return res.status(400).json({ error: 'Only community sheets can be reported' });
  const r = report(req.params.id, req.user.id, req.body?.reason); if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, hidden: r.hidden });
});
const admin = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ error: 'Admins only' }));
meRouter.get('/admin/reports', requireUser, admin, (_req, res) => res.json({ reports: listReports() }));
meRouter.post('/admin/restore/:id', requireUser, admin, (req, res) => res.json({ ok: restore(String(req.params.id)) }));
meRouter.delete('/admin/sheets/:id', requireUser, admin, (req, res) => res.json({ ok: removeSheet(String(req.params.id)) }));

// --- challenge run token: proves a run lasted about as long as the song (cheap anti-cheat; full input replay would be the next step)
const secret = process.env.SCORE_SECRET || crypto.randomBytes(32).toString('hex');
const sign = (s) => crypto.createHmac('sha256', secret).update(s).digest('base64url');
export const issueRunToken = (userId, sheetId) => { const b = `${userId}.${sheetId}.${Date.now()}`; return `${b}.${sign(b)}`; };
/** Milliseconds since the token was issued, or null when it is not valid for this user and sheet. */
export function checkRunToken(token, userId, sheetId) {
  const m = /^(\d+)\.(.+)\.(\d+)\.([\w-]+)$/.exec(String(token || '')); if (!m) return null;
  if (m[1] !== String(userId) || m[2] !== sheetId) return null;
  const a = Buffer.from(sign(`${m[1]}.${m[2]}.${m[3]}`)), c = Buffer.from(m[4]); if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
  return Date.now() - Number(m[3]);
}
meRouter.post('/scores/start', requireUser, (req, res) => res.json({ token: issueRunToken(req.user.id, String(req.body?.sheetId || '')) }));
