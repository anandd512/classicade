import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { isProduction, signingKey } from '../config';

export const SESSION_COOKIE = 'cc_session';
const OAUTH_COOKIE = 'cc_oauth';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_MAX_AGE_MS = 10 * 60 * 1000;

// SameSite=Lax: sent on the top-level redirect back from Microsoft, never on cross-site
// fetches, form posts or WebSocket handshakes from other origins.
function cookieOptions(maxAge: number | undefined, path = '/') {
  return { httpOnly: true, secure: isProduction, sameSite: 'lax' as const, maxAge, path };
}

export function readCookie(header: unknown, name: string): string | null {
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1 || part.slice(0, eq).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(eq + 1).trim()); } catch { return null; }
  }
  return null;
}

export function signToken(payload: object, purpose: string, ttlSeconds: number): string {
  return jwt.sign({ ...payload, purpose }, signingKey(), { expiresIn: ttlSeconds });
}

export function verifyToken<T = Record<string, unknown>>(token: unknown, purpose: string): T | null {
  if (typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, signingKey()) as Record<string, unknown>;
    return payload && payload.purpose === purpose ? (payload as T) : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string) {
  const token = signToken({ sub: userId }, 'session', Math.floor(SESSION_MAX_AGE_MS / 1000));
  res.cookie(SESSION_COOKIE, token, cookieOptions(SESSION_MAX_AGE_MS));
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(undefined));
}

/** The signed-in user's id from a raw Cookie header, or null. Used by HTTP routes and
 * by the Socket.IO handshake. */
export function userIdFromCookieHeader(header: unknown): string | null {
  const payload = verifyToken<{ sub?: unknown }>(readCookie(header, SESSION_COOKIE), 'session');
  return payload && typeof payload.sub === 'string' ? payload.sub : null;
}

// The OAuth `state` must match one stored in this browser's cookie, so a callback can't
// be replayed into someone else's browser (login CSRF). The PKCE verifier rides along.
export function setOAuthCookie(res: Response, flow: { provider: string; state: string; verifier: string; returnTo: string }) {
  res.cookie(OAUTH_COOKIE, signToken(flow, 'oauth', OAUTH_MAX_AGE_MS / 1000), cookieOptions(OAUTH_MAX_AGE_MS, '/api/auth/oauth'));
}

export function takeOAuthCookie(req: Request, res: Response) {
  res.clearCookie(OAUTH_COOKIE, cookieOptions(undefined, '/api/auth/oauth'));
  return verifyToken<{ provider: string; state: string; verifier: string; returnTo: string }>(readCookie(req.headers.cookie, OAUTH_COOKIE), 'oauth');
}
