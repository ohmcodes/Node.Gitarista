import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from '../libs/db.js';
import { requireUser } from '../functions/auth.js';
import { rateLimit } from '../libs/rateLimit.js';
import { checkRunToken } from './me.js';

export const scoresRouter = Router();
const idxFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sheets', 'index.json');
const sheetInfo = (id) => { try { return JSON.parse(fs.readFileSync(idxFile, 'utf8')).items.find((s) => s.id === id) || null; } catch { return null; } };
const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

// Plausibility cap: per note 100 points x combo bonus (max +10% per 10 combo) x speed (<=1.5). Not tamper-proof (client-side game),
// but blocks absurd values. For real anti-cheat we would replay inputs server-side.
const maxScore = (notes) => { let s = 0; for (let i = 0; i < notes; i++) s += 100 * (1 + Math.floor(i / 10) * 0.1); return Math.ceil(s * 1.5); };

scoresRouter.post('/scores', requireUser, rateLimit({ windowMs: 3600_000, max: 120 }), (req, res) => {
  const b = req.body || {}; const id = String(b.sheetId || '');
  const sheet = sheetInfo(id); if (!sheet) return res.status(400).json({ error: 'Unknown sheet' });
  const speed = Math.min(1.5, Math.max(0.4, Number(b.speed) || 1));
  const elapsed = checkRunToken(b.runToken, req.user.id, id); // ms since the run started, measured by the server
  if (elapsed === null) return res.status(400).json({ error: 'Run not verified. Reload the app and play again.' });
  const minMs = ((sheet.duration || 0) * 60 / (sheet.bpm || 100) / speed) * 1000 * Number(process.env.SCORE_MIN_RATIO ?? 0.6);
  if (elapsed < minMs) return res.status(400).json({ error: 'Score not plausible (finished too fast)' });
  const score = int(b.score, 0, 1e9);
  if (score > maxScore(sheet.noteCount)) return res.status(400).json({ error: 'Score not plausible' });
  const n = ['perfect', 'good', 'bad', 'missed'].map((k) => int(b[k], 0, 1e5));
  if (n.reduce((a, c) => a + c, 0) > sheet.noteCount) return res.status(400).json({ error: 'Too many judged notes' });
  getDb().prepare('INSERT INTO scores(user_id, sheet_id, score, acc, stars, combo, speed, perfect, good, bad, missed, created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(req.user.id, id, score, Math.min(1, Math.max(0, +b.acc || 0)), int(b.stars, 0, 5), int(b.combo, 0, 1e5), speed, ...n, Date.now());
  const mine = getDb().prepare('SELECT MAX(score) AS s FROM scores WHERE sheet_id = ? AND user_id = ?').get(id, req.user.id).s; // rank = position of your best
  const rank = getDb().prepare('SELECT COUNT(*) + 1 AS r FROM (SELECT MAX(score) AS s FROM scores WHERE sheet_id = ? GROUP BY user_id) WHERE s > ?').get(id, mine).r;
  res.json({ ok: true, rank });
});

// Best score per player for a sheet.
scoresRouter.get('/leaderboard/sheet/:id', (req, res) => {
  const rows = getDb().prepare(`SELECT u.name, u.avatar, MAX(s.score) AS score, MAX(s.stars) AS stars, MAX(s.combo) AS combo, MAX(s.created) AS at
    FROM scores s JOIN users u ON u.id = s.user_id WHERE s.sheet_id = ? GROUP BY s.user_id ORDER BY score DESC LIMIT 20`).all(String(req.params.id));
  res.json({ rows });
});

// Global: sum of each player's best score per sheet.
scoresRouter.get('/leaderboard/global', (_req, res) => {
  const rows = getDb().prepare(`SELECT u.name, u.avatar, SUM(b.best) AS score, COUNT(*) AS sheets FROM
    (SELECT user_id, sheet_id, MAX(score) AS best FROM scores GROUP BY user_id, sheet_id) b JOIN users u ON u.id = b.user_id
    GROUP BY b.user_id ORDER BY score DESC LIMIT 20`).all();
  res.json({ rows });
});
