/**
 * Accounts: passwordless email codes and Microsoft.
 *
 *   GET    /api/auth/config                    which sign-in methods are available
 *   POST   /api/auth/email/start   {email}     email a 6-digit code
 *   POST   /api/auth/email/verify  {email,code} sign in (creates the account on first use)
 *   GET    /api/auth/oauth/microsoft/start     redirect to Microsoft (?returnTo=/path)
 *   GET    /api/auth/oauth/microsoft/callback  Microsoft redirects back here
 *   POST   /api/auth/logout
 *   GET    /api/me                             the signed-in profile, or { user: null }
 *   PATCH  /api/me  {displayName}              rename
 *   DELETE /api/me                             delete the account and its leaderboard entries
 */
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { authConfig } from '../config';
import * as session from './session';
import * as otp from './otp';
import * as oauth from './oauth';
import * as users from './users';
import { sendSignInCode, showsCodeLocally } from './email';
import { noStore, rateLimit, sameOriginJson } from '../http';
import type { Store, UserDoc } from '../store';

const OAUTH_ERRORS = { cancelled: 'cancelled', expired: 'expired', conflict: 'conflict', failed: 'failed' };

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Only same-site relative paths may be used as a post-sign-in destination. */
export const safeReturnTo = (v: unknown) => (typeof v === 'string' && /^\/(?![/\\])[\w\-/.?=&%]*$/.test(v) ? v : '/');

export interface AuthDeps {
  store: Store;
  sendCode?: (email: string, code: string) => Promise<void>;
  exchangeCode?: typeof oauth.exchangeCode;
  config?: typeof authConfig;
  /** Per-IP request caps per 15 minutes (tests raise them). */
  limits?: { emailStart: number; emailVerify: number };
}

export function createAuth({ store, sendCode = sendSignInCode, exchangeCode = oauth.exchangeCode, config = authConfig, limits = { emailStart: 10, emailVerify: 30 } }: AuthDeps) {
  const router = express.Router();
  const json = express.json({ limit: '4kb' });
  const emailStartLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: limits.emailStart });
  const emailVerifyLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: limits.emailVerify });

  router.use(['/api/auth', '/api/me'], noStore);

  async function currentUser(req: Request): Promise<UserDoc | null> {
    if (!config().enabled) return null;
    const id = session.userIdFromCookieHeader(req.headers.cookie);
    return id ? store.getUser(id) : null;
  }
  async function requireUser(req: Request, res: Response) {
    const user = await currentUser(req);
    if (!user) res.status(401).json({ error: 'Sign in first.' });
    return user;
  }
  const baseUrl = (req: Request) => (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
  const callbackUrl = (req: Request) => `${baseUrl(req)}/api/auth/oauth/microsoft/callback`;

  router.get('/api/auth/config', (_req, res) => {
    const c = config();
    res.json({ enabled: c.enabled, email: c.email, microsoft: c.microsoft });
  });

  router.get('/api/me', async (req, res) => {
    let user = await currentUser(req);
    if (user && users.legacyEmailName(user)) user = (await store.updateUser(user.id, u => ({ ...u, displayName: users.generatedName(u.id) }))) ?? user;
    if (!user && session.readCookie(req.headers.cookie, session.SESSION_COOKIE)) session.clearSessionCookie(res);
    res.json({ user: users.publicProfile(user) });
  });

  router.patch('/api/me', sameOriginJson, json, async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const name = users.cleanDisplayName(req.body?.displayName);
    if (!name) return res.status(400).json({ error: 'Enter a name.' });
    if (!users.isAcceptableName(name)) return res.status(400).json({ error: 'Please choose a different name.' });
    const updated = await store.updateUser(user.id, u => ({ ...u, displayName: name, nameChosen: true }));
    res.json({ user: users.publicProfile(updated) });
  });

  router.delete('/api/me', sameOriginJson, async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    await store.deleteUserResults(user.id);
    await store.deleteStanding(user.id);
    await store.deleteProgress(user.id);
    await store.deleteUser(user.id);
    session.clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.post('/api/auth/logout', sameOriginJson, (_req, res) => {
    session.clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Same response whether or not the address has an account, so this can't reveal who plays.
  router.post('/api/auth/email/start', (_req, res, next) => (config().email ? next() : res.status(404).json({ error: 'Email sign-in is not available.' })),
    emailStartLimit, sameOriginJson, json, async (req, res) => {
      const email = users.normalizeEmail(req.body?.email);
      if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
      const code = await otp.issueCode(store, email);
      try {
        await sendCode(email, code);
      } catch (err) {
        console.error('[auth] could not send sign-in email:', (err as Error).message);
        return res.status(502).json({ error: "We couldn't send the email just now. Try again in a few minutes, or use Microsoft." });
      }
      // Local development only: there is no email service, so hand the code to the screen.
      res.json(showsCodeLocally() && sendCode === sendSignInCode ? { ok: true, devCode: code } : { ok: true });
    });

  router.post('/api/auth/email/verify', (_req, res, next) => (config().email ? next() : res.status(404).json({ error: 'Email sign-in is not available.' })),
    emailVerifyLimit, sameOriginJson, json, async (req, res) => {
      const email = users.normalizeEmail(req.body?.email);
      if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
      if (!(await otp.consumeCode(store, email, req.body?.code))) return res.status(401).json({ error: 'That code is incorrect or has expired.' });
      const user = await users.findOrCreateUser(store, { provider: 'email', subject: email, email, emailVerified: true, name: null });
      session.setSessionCookie(res, user.id);
      res.json({ user: users.publicProfile(user) });
    });

  router.get('/api/auth/oauth/:provider/start', (req, res) => {
    if (!oauth.isOAuthProvider(req.params.provider) || !config().microsoft) return res.status(404).send('This sign-in method is not available.');
    const { verifier, challenge, state } = oauth.newFlowSecrets();
    session.setOAuthCookie(res, { provider: 'microsoft', state, verifier, returnTo: safeReturnTo(req.query.returnTo) });
    res.redirect(oauth.authorizeUrl({ callbackUrl: callbackUrl(req), state, challenge }));
  });

  router.get('/api/auth/oauth/:provider/callback', async (req, res) => {
    if (!oauth.isOAuthProvider(req.params.provider) || !config().microsoft) return res.status(404).send('This sign-in method is not available.');
    const flow = session.takeOAuthCookie(req, res);
    const back = flow?.returnTo ?? '/';
    const fail = (code: string) => res.redirect(`${back}${back.includes('?') ? '&' : '?'}auth_error=${code}`);
    const { code, state, error } = req.query;
    if (error) return fail(error === 'access_denied' ? OAUTH_ERRORS.cancelled : OAUTH_ERRORS.failed);
    if (!flow || typeof state !== 'string' || !safeEqual(state, flow.state)) return fail(OAUTH_ERRORS.expired);
    if (typeof code !== 'string' || !code) return fail(OAUTH_ERRORS.failed);
    let user: UserDoc;
    try {
      const identity = await exchangeCode({ code, callbackUrl: callbackUrl(req), verifier: flow.verifier });
      user = await users.findOrCreateUser(store, identity);
    } catch (err) {
      if (err instanceof users.AccountConflictError) return fail(OAUTH_ERRORS.conflict);
      if (!(err instanceof oauth.OAuthError)) console.error('[auth] microsoft sign-in failed:', err);
      return fail(OAUTH_ERRORS.failed);
    }
    session.setSessionCookie(res, user.id);
    res.redirect(back);
  });

  // Express 5 forwards rejected promises from async handlers here.
  router.use(['/api/auth', '/api/me'], (err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: express.NextFunction) => {
    if (err instanceof otp.OtpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
    console.error('[auth] request failed:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  /** The account behind a raw Cookie header (HTTP request or Socket.IO handshake). */
  const userIdFromCookie = (cookieHeader: unknown) => (config().enabled ? session.userIdFromCookieHeader(cookieHeader) : null);

  /** Playing requires an account: puzzle files are only served to signed-in players. */
  const requireSignedIn = (req: Request, res: Response, next: express.NextFunction) => {
    if (userIdFromCookie(req.headers.cookie)) return next();
    res.set('Cache-Control', 'no-store');
    res.status(401).json({ error: 'Sign in to play.' });
  };

  return { router, currentUser, requireUser, userIdFromCookie, requireSignedIn };
}
export type Auth = ReturnType<typeof createAuth>;
