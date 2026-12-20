import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMemoryStore, type Store } from './store';
import { createAuth, safeReturnTo } from './auth';
import { createDailyRouter, finalizeThrough, pointsFor } from './daily';
import { dailyEntry } from './bank';
import { addDays, dateKey } from '../src/lib/daily';
import { parseGrid } from '../src/engine/sudoku/sudoku';
import { identityFromClaims } from './auth/oauth';

let server: http.Server, base = '', store: Store;
const codes = new Map<string, string>();

beforeAll(async () => {
  store = createMemoryStore();
  const auth = createAuth({ store, sendCode: async (email, code) => { codes.set(email, code); }, config: () => ({ enabled: true, email: true, microsoft: false }), limits: { emailStart: 100, emailVerify: 100 } });
  const app = express();
  app.use(auth.router);
  app.use('/bank', auth.requireSignedIn, (_req, res) => { res.json([]); });
  app.use(createDailyRouter({ store, auth }));
  server = http.createServer(app).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

/** A tiny cookie-carrying client. */
function client() {
  let cookie = '';
  return async (path: string, body?: unknown, method?: string) => {
    const res = await fetch(base + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined, redirect: 'manual',
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => ({})) as any };
  };
}

async function signIn(email: string) {
  const c = client();
  expect((await c('/api/auth/email/start', { email })).status).toBe(200);
  const r = await c('/api/auth/email/verify', { email, code: codes.get(email) });
  expect(r.status).toBe(200);
  return c;
}

const solvedSudoku = () => ({ values: parseGrid((dailyEntry('sudoku', dateKey()).puzzle as { solution: string }).solution) });

describe('accounts', () => {
  it('signs in by email code and refuses a wrong code', async () => {
    const c = client();
    await c('/api/auth/email/start', { email: 'Ana@Example.com' });
    expect((await c('/api/auth/email/verify', { email: 'ana@example.com', code: '000000' === codes.get('ana@example.com') ? '111111' : '000000' })).status).toBe(401);
    const ok = await c('/api/auth/email/verify', { email: 'ana@example.com', code: codes.get('ana@example.com') });
    expect(ok.json.user.displayName).toBe('Ana');
    expect((await c('/api/me')).json.user.email).toBe('ana@example.com');
  });
  it('never puts the code in the response when a real sender is in use', async () => {
    const r = await client()('/api/auth/email/start', { email: 'nocode@example.com' });
    expect(r.json.devCode).toBeUndefined();
  });

  it('caps sign-in code requests per IP', async () => {
    const strict = createAuth({ store: createMemoryStore(), sendCode: async () => {}, config: () => ({ enabled: true, email: true, microsoft: false }), limits: { emailStart: 2, emailVerify: 2 } });
    const app = express().use(strict.router);
    const srv = http.createServer(app).listen(0);
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/auth/email/start`;
    const hit = (i: number) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `r${i}@example.com` }) });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await hit(i)).status);
    srv.close();
    expect(statuses).toEqual([200, 200, 429]);
  });

  it('rejects cross-origin and non-JSON writes', async () => {
    const res = await fetch(base + '/api/auth/email/start', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' });
    expect(res.status).toBe(415);
    const res2 = await fetch(base + '/api/auth/email/start', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://evil.example' }, body: '{}' });
    expect(res2.status).toBe(403);
  });
  it('only allows same-site return paths after Microsoft sign-in', () => {
    expect(safeReturnTo('/daily')).toBe('/daily');
    expect(safeReturnTo('//evil.example')).toBe('/');
    expect(safeReturnTo('https://evil.example')).toBe('/');
    expect(safeReturnTo('/\\evil.example')).toBe('/');
  });
  it('validates Microsoft ID token claims', () => {
    const tid = '9188040d-6c67-4c5b-b112-36a304b66dad';
    const good = { aud: 'app', exp: 2e9, sub: 's1', tid, iss: `https://login.microsoftonline.com/${tid}/v2.0`, email: 'A@outlook.com', name: 'Ana Lee' };
    expect(identityFromClaims(good, 'app', 1e9)).toMatchObject({ email: 'a@outlook.com', emailVerified: true });
    expect(() => identityFromClaims({ ...good, aud: 'other' }, 'app', 1e9)).toThrow();
    // Work tenant without verified-domain claim: email not trusted for linking.
    const work = { ...good, tid: 'contoso', iss: 'https://login.microsoftonline.com/contoso/v2.0' };
    expect(identityFromClaims(work, 'app', 1e9).emailVerified).toBe(false);
  });
});

describe('playing requires an account', () => {
  it('serves puzzle banks only to signed-in players', async () => {
    expect((await client()('/bank/sudoku.json')).status).toBe(401);
    const c = await signIn('player@example.com');
    expect((await c('/bank/sudoku.json')).status).toBe(200);
  });
  it('will not start a daily clock for a guest', async () => {
    expect((await client()('/api/daily/start', { game: 'sudoku' })).status).toBe(401);
  });
});

describe('daily leaderboard', () => {
  it('ranks verified solves, rejects unsolved boards and impossible times', async () => {
    const a = await signIn('fast@example.com');
    const b = await signIn('slow@example.com');
    const day = dateKey();
    const ta = (await a('/api/daily/start', { game: 'sudoku' })).json;
    const tb = (await b('/api/daily/start', { game: 'sudoku' })).json;
    expect(ta.day).toBe(day);

    const bad = await a('/api/daily/submit', { game: 'sudoku', day, token: ta.token, state: { values: new Array(81).fill(1) }, time: 5000, hints: 0, mistakes: 0 });
    expect(bad.status).toBe(422);

    // A fast but plausible time (within the clock slack) is ranked.
    const quick = await b('/api/daily/submit', { game: 'sudoku', day, token: tb.token, state: solvedSudoku(), time: 3_000, hints: 0, mistakes: 0 });
    expect(quick.json.ranked).toBe(true);
    await new Promise(r => setTimeout(r, 50));
    const res = await a('/api/daily/submit', { game: 'sudoku', day, token: ta.token, state: solvedSudoku(), time: 4_000, hints: 1, mistakes: 0 });
    expect(res.json).toMatchObject({ ranked: true, rank: 2, of: 2 });

    const again = await a('/api/daily/submit', { game: 'sudoku', day, token: ta.token, state: solvedSudoku(), time: 3_500, hints: 0, mistakes: 0 });
    expect(again.json.first).toBe(false); // first submission stands

    const lb = (await a('/api/leaderboard?scope=today&game=sudoku')).json;
    expect(lb.rows.map((r: { rank: number }) => r.rank)).toEqual([1, 2]);
    expect(lb.me).toMatchObject({ isMe: true, rank: 2 });
    expect(lb.rows[0].points).toBe(1000);
  });

  it('does not rank a time longer than the server observed', async () => {
    const c = await signIn('liar@example.com');
    const day = dateKey();
    const t = (await c('/api/daily/start', { game: 'sudoku' })).json;
    const r = await c('/api/daily/submit', { game: 'sudoku', day, token: t.token, state: solvedSudoku(), time: 3_600_000, hints: 0, mistakes: 0 });
    expect(r.json.ranked).toBe(false);
    const noToken = await signIn('notoken@example.com');
    const r2 = await noToken('/api/daily/submit', { game: 'sudoku', day, state: solvedSudoku(), time: 9_000, hints: 0, mistakes: 0 });
    expect(r2.json.ranked).toBe(false);
  });

  it('accepts fractional browser timer values', async () => {
    const c = await signIn('frac@example.com');
    const t = (await c('/api/daily/start', { game: 'sudoku' })).json;
    await new Promise(r => setTimeout(r, 20));
    const r = await c('/api/daily/submit', { game: 'sudoku', day: dateKey(), token: t.token, state: solvedSudoku(), time: 3004.37, hints: 0, mistakes: 0 });
    expect(r.status).toBe(200);
  });

  it('requires sign-in to submit', async () => {
    const r = await client()('/api/daily/submit', { game: 'sudoku', day: dateKey(), state: solvedSudoku(), time: 9000, hints: 0, mistakes: 0 });
    expect(r.status).toBe(401);
  });

  it('folds finished days into all-time standings exactly once', async () => {
    const day = addDays(dateKey(), -1);
    for (const [uid, t] of [['u1', 60_000], ['u2', 120_000]] as const) {
      await store.createResult({ id: `${day}:crowns:${uid}`, day, game: 'crowns', userId: uid, name: uid, time: t, hints: 0, mistakes: 0, adjusted: t, ranked: true, at: 0 });
    }
    await finalizeThrough(store, day);
    await finalizeThrough(store, day);
    const s1 = await store.getStanding('u1'), s2 = await store.getStanding('u2');
    expect(s1).toMatchObject({ total: 1000, wins: { crowns: 1 } });
    expect(s2?.total).toBe(500);
  });

  it('scores 1000 × fastest / yours', () => {
    const r = (userId: string, adjusted: number, ranked = true) => ({ id: userId, day: 'd', game: 'g', userId, name: userId, time: adjusted, hints: 0, mistakes: 0, adjusted, ranked, at: 0 });
    const pts = pointsFor([r('a', 100), r('b', 200), r('c', 50, false)]);
    expect(pts.get('a')).toBe(1000);
    expect(pts.get('b')).toBe(500);
    expect(pts.has('c')).toBe(false);
  });

  it('deleting an account removes it from the boards', async () => {
    const c = await signIn('gone@example.com');
    const day = dateKey();
    const t = (await c('/api/daily/start', { game: 'sudoku' })).json;
    await c('/api/daily/submit', { game: 'sudoku', day, token: t.token, state: solvedSudoku(), time: 3_000, hints: 0, mistakes: 0 });
    expect((await c('/api/me', {}, 'DELETE')).status).toBe(200);
    const names = (await client()('/api/leaderboard?scope=today&game=sudoku')).json.rows.map((r: { name: string }) => r.name);
    expect(names).not.toContain('Gone');
  });
});
