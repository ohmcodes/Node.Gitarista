import { Router, raw } from 'express';
import { recognize, omrAvailable, MAX_BYTES } from '../functions/omr.js';
import { rateLimit } from '../libs/rateLimit.js';

export const omrRouter = Router();
omrRouter.get('/omr/status', (_req, res) => res.json({ available: omrAvailable(), maxMB: MAX_BYTES >> 20, types: ['pdf', 'png', 'jpg', 'tiff'] }));
// Body = the raw file bytes. Type is sniffed from magic bytes, so the content-type header is ignored.
omrRouter.post('/omr', rateLimit({ windowMs: 3600_000, max: 20 }), raw({ type: () => true, limit: MAX_BYTES }), async (req, res) => {
  try { res.json({ musicxml: await recognize(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)) }); }
  catch (e) { res.status(e.status || 500).json({ error: e.status ? e.message : 'Recognition failed' }); }
});
