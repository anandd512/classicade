import type { NextFunction, Request, Response } from 'express';

/** Fixed-window, per-IP rate limiter (in memory: App Service runs a single instance). */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => { const now = Date.now(); for (const [k, e] of hits) if (e.resetAt <= now) hits.delete(k); }, windowMs).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    let e = hits.get(key);
    if (!e || e.resetAt <= now) { e = { count: 0, resetAt: now + windowMs }; hits.set(key, e); }
    if (++e.count > max) {
      res.set('Retry-After', String(Math.ceil((e.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    next();
  };
}

/** State-changing requests must be JSON from this same origin. With SameSite=Lax cookies that
 * rules out CSRF: a foreign page can't send application/json without a CORS preflight. */
export function sameOriginJson(req: Request, res: Response, next: NextFunction) {
  const origin = req.get('origin');
  if (origin) {
    let host: string | null = null;
    try { host = new URL(origin).host; } catch { /* refused below */ }
    if (host !== req.get('host')) return res.status(403).json({ error: 'Cross-origin request refused.' });
  }
  if (!(req.get('content-type') || '').toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'Expected application/json.' });
  }
  next();
}

export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'no-store');
  next();
}
