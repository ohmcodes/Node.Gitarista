import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { requireUser } from '../functions/auth.js';
import { rateLimit } from '../libs/rateLimit.js';
import { validateLesson, finalizeLesson } from '../public/js/shared/lesson.js';
import { TUNINGS, DEFAULT_TUNING } from '../public/js/shared/fretboard.js';
import { rebuildIndex } from '../functions/notation.js';

const sheetsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sheets');
const dir = path.join(sheetsDir, 'community');
export const communityRouter = Router();

// Publishing: signed-in users only, validated, owner-only updates. Files live in public/sheets/community/
// so the normal index rebuild picks them up (see functions/notation.js rebuildIndex).
communityRouter.post('/sheets', requireUser, rateLimit({ windowMs: 3600_000, max: 30 }), (req, res) => {
  const src = req.body?.lesson;
  const err = validateLesson(src, { share: true });
  if (err) return res.status(400).json({ error: err });
  fs.mkdirSync(dir, { recursive: true });
  let id = typeof src.communityId === 'string' && /^c-\d+-[a-f0-9]{8}$/.test(src.communityId) ? src.communityId : null;
  if (id) {
    const f = path.join(dir, `${id}.json`);
    try { if (JSON.parse(fs.readFileSync(f, 'utf8')).creatorId !== req.user.id) return res.status(403).json({ error: 'Not your sheet' }); } catch { id = null; }
  }
  id ||= `c-${req.user.id}-${crypto.randomBytes(4).toString('hex')}`;
  const clean = finalizeLesson({
    id, title: src.title.trim(), composer: String(src.composer || '').trim(), genre: String(src.genre || 'other').slice(0, 20), level: src.level,
    bpm: src.bpm, key: String(src.key || '').slice(0, 6), timeSig: Array.isArray(src.timeSig) ? src.timeSig.slice(0, 2).map(Number) : [4, 4],
    tuning: TUNINGS[src.tuning] ? src.tuning : DEFAULT_TUNING,
    tracks: src.tracks.map((t) => ({ part: t.part, role: t.part === 'lead' ? 'melody' : 'chords', notes: t.notes })),
    license: src.license, source: 'Gitarista community', creator: req.user.name, creatorId: req.user.id, addedAt: new Date().toISOString(),
  });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(clean));
  rebuildIndex(sheetsDir);
  res.json({ id });
});

communityRouter.delete('/sheets/:id', requireUser, (req, res) => {
  const id = String(req.params.id); if (!/^c-\d+-[a-f0-9]{8}$/.test(id)) return res.status(400).json({ error: 'Bad id' });
  const f = path.join(dir, `${id}.json`);
  try {
    if (JSON.parse(fs.readFileSync(f, 'utf8')).creatorId !== req.user.id) return res.status(403).json({ error: 'Not your sheet' });
    fs.unlinkSync(f); rebuildIndex(sheetsDir); res.json({ ok: true });
  } catch { res.status(404).json({ error: 'Not found' }); }
});
