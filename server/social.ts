/**
 * Friends and reports.
 *
 *   GET    /api/friends              my friend code and the people I follow
 *   POST   /api/friends {code}       follow someone by their code (both see each other)
 *   DELETE /api/friends/:code        unfollow
 *   POST   /api/report {name, where} flag a display name for review
 */
import crypto from 'node:crypto';
import express from 'express';
import { noStore, rateLimit, sameOriginJson } from './http';
import type { Auth } from './auth';
import type { Store, UserDoc } from './store';
import { log } from './telemetry';

const MAX_FRIENDS = 200;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const isCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Z2-9]{8}$/.test(v);

/** The player's friend code, created on first use. */
export async function ensureFriendCode(store: Store, user: UserDoc): Promise<string> {
  if (user.friendCode) return user.friendCode;
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = '';
    for (let i = 0; i < 8; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
    if (await store.findUserByFriendCode(code)) continue;
    const u = await store.updateUser(user.id, x => ({ ...x, friendCode: x.friendCode ?? code }));
    return u?.friendCode ?? code;
  }
  throw new Error('Could not allocate a friend code');
}

export function createSocialRouter({ store, auth }: { store: Store; auth: Auth }) {
  const router = express.Router();
  const json = express.json({ limit: '4kb' });
  const limit = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
  router.use(['/api/friends', '/api/report'], noStore);

  const list = async (user: UserDoc) => {
    const people = await Promise.all((user.friends ?? []).map(id => store.getUser(id).catch(() => null)));
    return people.filter((u): u is UserDoc => !!u).map(u => ({ name: u.displayName, code: u.friendCode ?? null }));
  };

  router.get('/api/friends', async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    res.json({ code: await ensureFriendCode(store, user), friends: await list((await store.getUser(user.id)) ?? user) });
  });

  router.post('/api/friends', limit, sameOriginJson, json, async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const code = String(req.body?.code ?? '').toUpperCase();
    if (!isCode(code)) return res.status(400).json({ error: 'That friend link looks wrong.' });
    const other = await store.findUserByFriendCode(code);
    if (!other) return res.status(404).json({ error: 'No player has that friend code.' });
    if (other.id === user.id) return res.status(400).json({ error: "That's your own link. Send it to a friend!" });
    if ((user.friends ?? []).length >= MAX_FRIENDS) return res.status(400).json({ error: 'Your friends list is full.' });
    await store.updateUser(user.id, u => ({ ...u, friends: [...new Set([...(u.friends ?? []), other.id])] }));
    await store.updateUser(other.id, u => ({ ...u, friends: [...new Set([...(u.friends ?? []), user.id])].slice(0, MAX_FRIENDS) }));
    res.json({ ok: true, name: other.displayName });
  });

  router.delete('/api/friends/:code', sameOriginJson, async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const other = isCode(req.params.code) ? await store.findUserByFriendCode(req.params.code) : null;
    if (other) await store.updateUser(user.id, u => ({ ...u, friends: (u.friends ?? []).filter(id => id !== other.id) }));
    res.json({ ok: true });
  });

  router.post('/api/report', limit, sameOriginJson, json, async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.slice(0, 40) : '';
    const where = typeof req.body?.where === 'string' ? req.body.where.slice(0, 40) : '';
    if (!name) return res.status(400).json({ error: 'Nothing to report.' });
    const reporter = await auth.currentUser(req);
    const id = `report:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`;
    await store.putMeta({ id, value: JSON.stringify({ name, where, by: reporter?.id ?? null }), at: Date.now() });
    log('report', { name, where });
    res.json({ ok: true });
  });

  return router;
}
