import { config } from '../functions/config.js';
import { harvestStatus } from '../functions/harvestStatus.js';
import { authRouter } from './auth.js';
import { socialRouter } from './social.js';
import { communityRouter } from './community.js';
import { scoresRouter } from './scores.js';
import { omrRouter } from './omr.js';
import { meRouter } from './me.js';

export function registerRoutes(app) {
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/config', (_req, res) => res.json(config()));
  app.get('/api/harvest/status', (_req, res) => res.json(harvestStatus()));
  app.use('/api/auth', authRouter);
  app.use('/api/community', communityRouter);
  app.use('/api', omrRouter);
  app.use('/api', meRouter);
  app.use('/api', scoresRouter);
  app.use('/api', socialRouter);
}
