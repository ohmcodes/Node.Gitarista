// Tiny in-memory fixed-window limiter (per IP). Fine for one process; swap for Redis if we scale out.
export function rateLimit({ windowMs = 60_000, max = 120 } = {}) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const k = req.ip; const n = (hits.get(k) || 0) + 1; hits.set(k, n);
    if (n > max) return res.status(429).json({ error: 'Too many requests' });
    next();
  };
}
