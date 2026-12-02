import { Router } from 'express';
import { upsertUser, createSession, requireUser, logout, verifyGoogle, verifyItch } from '../functions/auth.js';
import { rateLimit } from '../libs/rateLimit.js';

export const authRouter = Router();
authRouter.use(rateLimit({ max: 30 }));

const login = (res, p, provider) => {
  const user = upsertUser(provider, p.id, p.name, p.avatar);
  res.json({ token: createSession(user.id), user });
};
const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { res.status(400).json({ error: String(e.message || e) }); } };

authRouter.post('/google', wrap(async (req, res) => login(res, await verifyGoogle(String(req.body.credential || '')), 'google')));
authRouter.post('/itch', wrap(async (req, res) => login(res, await verifyItch(String(req.body.accessToken || '')), 'itch')));
// Dev/test only: never enabled in production unless explicitly set.
authRouter.post('/dev', wrap(async (req, res) => {
  if (process.env.ALLOW_DEV_LOGIN !== '1') throw new Error('Disabled');
  login(res, { id: String(req.body.name || 'dev').slice(0, 40), name: String(req.body.name || 'Dev').slice(0, 40) }, 'dev');
}));
authRouter.get('/me', requireUser, (req, res) => res.json({ user: req.user }));
authRouter.post('/logout', requireUser, (req, res) => { logout(req.headers.authorization.slice(7)); res.json({ ok: true }); });
