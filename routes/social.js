import { Router } from 'express';
import { getDb } from '../libs/db.js';
import { requireUser } from '../functions/auth.js';
import { rateLimit } from '../libs/rateLimit.js';

export const socialRouter = Router();
socialRouter.use(rateLimit({ max: 240 }));

const sheetId = (s) => (/^[\w.-]{1,80}$/.test(String(s)) ? String(s) : null);
const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

// ---- progress (merged with max(): offline play on several devices never loses a best score) ----
socialRouter.get('/progress', requireUser, (req, res) => {
  const rows = getDb().prepare('SELECT sheet_id, best, stars, acc, plays, last_at FROM progress WHERE user_id = ?').all(req.user.id);
  res.json({ progress: Object.fromEntries(rows.map((r) => [r.sheet_id, { best: r.best, stars: r.stars, acc: r.acc, plays: r.plays, lastAt: r.last_at }])) });
});

socialRouter.put('/progress', requireUser, (req, res) => {
  const items = Object.entries(req.body?.progress || {}).slice(0, 5000);
  const db = getDb();
  const st = db.prepare(`INSERT INTO progress(user_id, sheet_id, best, stars, acc, plays, last_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(user_id, sheet_id) DO UPDATE SET best = MAX(best, excluded.best), stars = MAX(stars, excluded.stars),
      acc = MAX(acc, excluded.acc), plays = MAX(plays, excluded.plays), last_at = MAX(last_at, excluded.last_at)`);
  db.exec('BEGIN');
  try {
    for (const [id, p] of items) if (sheetId(id)) st.run(req.user.id, id, int(p.best, 0, 1e9), int(p.stars, 0, 5), Math.min(1, Math.max(0, +p.acc || 0)), int(p.plays, 0, 1e6), int(p.lastAt, 0, 8.64e15));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ ok: true });
});

// ---- ratings ----
socialRouter.get('/ratings', (req, res) => {
  const rows = getDb().prepare('SELECT sheet_id, AVG(stars) AS avg, COUNT(*) AS n FROM ratings GROUP BY sheet_id').all();
  res.json({ ratings: Object.fromEntries(rows.map((r) => [r.sheet_id, { avg: Math.round(r.avg * 10) / 10, n: r.n }])) });
});

socialRouter.put('/ratings/:id', requireUser, (req, res) => {
  const id = sheetId(req.params.id); const stars = int(req.body?.stars, 1, 5);
  if (!id) return res.status(400).json({ error: 'Bad sheet id' });
  getDb().prepare('INSERT INTO ratings(user_id, sheet_id, stars) VALUES(?,?,?) ON CONFLICT(user_id, sheet_id) DO UPDATE SET stars = excluded.stars').run(req.user.id, id, stars);
  res.json({ ok: true });
});

// ---- comments ----
socialRouter.get('/comments/:id', (req, res) => {
  const id = sheetId(req.params.id); if (!id) return res.status(400).json({ error: 'Bad sheet id' });
  const rows = getDb().prepare('SELECT c.id, c.text, c.created, u.name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id WHERE c.sheet_id = ? ORDER BY c.created DESC LIMIT 100').all(id);
  res.json({ comments: rows });
});

socialRouter.post('/comments/:id', requireUser, (req, res) => {
  const id = sheetId(req.params.id); const text = String(req.body?.text || '').trim().slice(0, 500);
  if (!id || !text) return res.status(400).json({ error: 'Empty comment' });
  getDb().prepare('INSERT INTO comments(sheet_id, user_id, text, created) VALUES(?,?,?,?)').run(id, req.user.id, text, Date.now());
  res.json({ ok: true });
});

socialRouter.delete('/comments/:cid', requireUser, (req, res) => {
  getDb().prepare('DELETE FROM comments WHERE id = ? AND user_id = ?').run(int(req.params.cid, 0, 1e12), req.user.id);
  res.json({ ok: true });
});
