import express from 'express';
import compression from 'compression';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerRoutes } from '../routes/index.js';
import { rebuildIndex, liveIndex } from '../functions/notation.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Origins allowed to call the API cross-origin: itch.io iframes, Electron, Capacitor, dev.
const ALLOWED = [/\.itch\.zone$/, /\.itch\.io$/, /^https?:\/\/localhost(:\d+)?$/, /^capacitor:\/\/localhost$/, /^https?:\/\/localhost$/, /^app:\/\//, /^null$/];

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY); // behind Caddy/nginx
  app.use(compression());
  app.use(cors({ origin: (o, cb) => cb(null, !o || ALLOWED.some((r) => r.test(o)) || o === process.env.PUBLIC_URL) }));
  app.use(express.json({ limit: '2mb' }));
  rebuildIndex(path.join(root, 'public', 'sheets'));
  registerRoutes(app);
  const sheetsDir = path.join(root, 'public', 'sheets');
  app.get('/sheets/index.json', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.type('application/json').send(liveIndex(sheetsDir)); });
  app.use(express.static(path.join(root, 'public'), { extensions: ['html'] }));
  return app;
}
