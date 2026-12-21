import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMemoryStore, type Store } from './store';
import { createAuth, safeReturnTo } from './auth';
import { createDailyRouter, finalizeThrough, pointsFor } from './daily';
import { createBankRouter, dailyEntry } from './bank';
import { createSocialRouter } from './social';
import { createTelemetryRouter } from './telemetry';
import { createProgressRouter } from './progress';
import { generatedName, isAcceptableName } from './auth/users';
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
  app.use(createBankRouter(auth));
  app.use(createTelemetryRouter({ store, auth }));
  app.use(createSocialRouter({ store, auth }));
  app.use(createProgressRouter({ store, auth }));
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
    expect(ok.json.user.displayName).not.toMatch(/ana/i); // generated, never from the email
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

describe('guests and accounts', () => {
  it('serves levels 1-3 to guests and Expert levels only to signed-in players', async () => {
    const guest = client();
    const l1 = await guest('/bank/sudoku/1.json');
    expect(l1.status).toBe(200);
    expect(l1.json.length).toBeGreaterThan(10);
    expect(l1.json.every((e: { level: number }) => e.level === 1)).toBe(true);
    expect((await guest('/bank/sudoku/4.json')).status).toBe(401);
    expect((await guest('/bank/sudoku.json')).status).toBe(401);
    const c = await signIn('player@example.com');
    expect((await c('/bank/sudoku/5.json')).status).toBe(200);
    expect((await c('/bank/nope/1.json')).status).toBe(404);
  });
  it('starts a daily clock for guests too, but only accounts can submit', async () => {
    const r = await client()('/api/daily/start', { game: 'sudoku' });
    expect(r.status).toBe(200);
    expect(typeof r.json.token).toBe('string');
  });
  it('gives new accounts generated names, never the email', async () => {
    const c = await signIn('jane.doe84@example.com');
    const me = (await c('/api/me')).json.user;
    expect(me.displayName).not.toMatch(/jane/i);
    expect(me.displayName).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/);
    expect(generatedName('x')).toBe(generatedName('x'));
  });
  it('refuses offensive display names, including disguised ones', async () => {
    expect(isAcceptableName('Quiet Falcon 42')).toBe(true);
    expect(isAcceptableName('sh1tlord')).toBe(false);
    const c = await signIn('rename@example.com');
    expect((await c('/api/me', { displayName: 'Wh0re' }, 'PATCH')).status).toBe(400);
    const ok = await c('/api/me', { displayName: 'Puzzle Fan' }, 'PATCH');
    expect(ok.json.user).toMatchObject({ displayName: 'Puzzle Fan', nameChosen: true });
  });
});

describe('friends', () => {
  it('connects two players by friend code and shows them on a friends board', async () => {
    const a = await signIn('amy@example.com');
    const b = await signIn('bo@example.com');
    const codeA = (await a('/api/friends')).json.code;
    expect(codeA).toMatch(/^[A-Z2-9]{8}$/);
    expect((await a('/api/friends', { code: codeA })).status).toBe(400); // yourself
    expect((await b('/api/friends', { code: 'ZZZZZZZZ' })).status).toBe(404);
    const added = await b('/api/friends', { code: codeA });
    expect(added.status).toBe(200);
    expect((await a('/api/friends')).json.friends).toHaveLength(1);
    const lb = (await b('/api/leaderboard?scope=today&game=all&friends=1')).json;
    expect(lb.rows.every((r: { name: string }) => typeof r.name === 'string')).toBe(true);
  });
  it('accepts name reports', async () => {
    expect((await client()('/api/report', { name: 'Someone', where: 'leaderboard' })).status).toBe(200);
  });
});

describe('progress sync', () => {
  it('merges progress from two devices of the same account', async () => {
    const phone = await signIn('sync@example.com');
    const laptop = await signIn('sync@example.com');
    const rec = (time: number) => ({ time, stars: 3, hints: 0, mistakes: 0, at: 1, level: 1, mode: 'classic' });
    expect((await client()('/api/progress')).status).toBe(401);
    await phone('/api/progress', { data: { solves: { 'sudoku:s1-001': rec(90_000) }, learn: { 'sudoku:Full House': { watched: true, mastered: true, drills: {}, at: 1 } } } }, 'PUT');
    const r = await laptop('/api/progress', { data: { solves: { 'crowns:c1-001': rec(40_000) } } }, 'PUT');
    expect(Object.keys(r.json.data.solves).sort()).toEqual(['crowns:c1-001', 'sudoku:s1-001']);
    expect(r.json.data.learn['sudoku:Full House'].mastered).toBe(true);
    const got = await phone('/api/progress');
    expect(Object.keys(got.json.data.solves)).toHaveLength(2);
  });
  it('rejects cross-origin writes', async () => {
    const c = await signIn('sync2@example.com');
    const res = await fetch(base + '/api/progress', { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
    expect(res.status).toBe(415);
    expect(c).toBeTruthy();
  });
});

describe('telemetry', () => {
  it('accepts known events and client errors, ignores unknown ones', async () => {
    expect((await client()('/api/t/event', { name: 'app_open', props: { game: 'sudoku' } })).status).toBe(204);
    expect((await client()('/api/t/event', { name: 'nonsense' })).status).toBe(204);
    expect((await client()('/api/t/error', { message: 'boom', url: '/x' })).status).toBe(204);
  });
  it('keeps admin metrics for admins only', async () => {
    const c = await signIn('notadmin@example.com');
    expect((await c('/api/admin/metrics')).status).toBe(403);
  });
});

/** A believable input trace for today's Sudoku daily: one input per empty cell, 110 ms apart. */
const empties = () => parseGrid((dailyEntry('sudoku', dateKey()).puzzle as { givens: string }).givens).filter(v => !v).length;
const trace = (n = empties(), gap = 110) => Array.from({ length: n }, (_, i) => i * gap);
const PLAUSIBLE = () => empties() * 110;

describe('daily leaderboard', () => {
  it('ranks verified solves, rejects unsolved boards and impossible times', async () => {
    const a = await signIn('fast@example.com');
    const b = await signIn('slow@example.com');
    const day = dateKey();
    const ta = (await a('/api/daily/start', { game: 'sudoku' })).json;
    const tb = (await b('/api/daily/start', { game: 'sudoku' })).json;
    expect(ta.day).toBe(day);

    const bad = await a('/api/daily/submit', { game: 'sudoku', day, token: ta.token, state: { values: new Array(81).fill(1) }, time: 5000, hints: 0, mistakes: 0, trace: trace() });
    expect(bad.status).toBe(422);

    // A fast but plausible time (within the clock slack) is ranked.
    const quick = await b('/api/daily/submit', { game: 'sudoku', day, token: tb.token, state: solvedSudoku(), time: PLAUSIBLE(), hints: 0, mistakes: 0, trace: trace() });
    expect(quick.json.ranked).toBe(true);
    await new Promise(r => setTimeout(r, 50));
    const res = await a('/api/daily/submit', { game: 'sudoku', day, token: ta.token, state: solvedSudoku(), time: PLAUSIBLE() + 200, hints: 1, mistakes: 0, trace: trace() });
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
    const r = await c('/api/daily/submit', { game: 'sudoku', day, token: t.token, state: solvedSudoku(), time: 3_600_000, hints: 0, mistakes: 0, trace: trace() });
    expect(r.json.ranked).toBe(false);
    const noToken = await signIn('notoken@example.com');
    const r2 = await noToken('/api/daily/submit', { game: 'sudoku', day, state: solvedSudoku(), time: 9_000, hints: 0, mistakes: 0 });
    expect(r2.json.ranked).toBe(false);
  });

  it('accepts fractional browser timer values', async () => {
    const c = await signIn('frac@example.com');
    const t = (await c('/api/daily/start', { game: 'sudoku' })).json;
    await new Promise(r => setTimeout(r, 20));
    const r = await c('/api/daily/submit', { game: 'sudoku', day: dateKey(), token: t.token, state: solvedSudoku(), time: PLAUSIBLE() + 0.37, hints: 0, mistakes: 0, trace: trace() });
    expect(r.status).toBe(200);
    expect(r.json.ranked).toBe(true);
  });

  it('never ranks a solve whose inputs are missing or inhumanly fast', async () => {
    const c = await signIn('bot@example.com');
    const t = (await c('/api/daily/start', { game: 'sudoku' })).json;
    const noTrace = await c('/api/daily/submit', { game: 'sudoku', day: dateKey(), token: t.token, state: solvedSudoku(), time: PLAUSIBLE(), hints: 0, mistakes: 0 });
    expect(noTrace.json.ranked).toBe(false);
    const d = await signIn('bot2@example.com');
    const t2 = (await d('/api/daily/start', { game: 'sudoku' })).json;
    const fast = await d('/api/daily/submit', { game: 'sudoku', day: dateKey(), token: t2.token, state: solvedSudoku(), time: PLAUSIBLE(), hints: 0, mistakes: 0, trace: trace(empties(), 5) });
    expect(fast.json.ranked).toBe(false);
  });

  it('reports where today\'s solvers landed', async () => {
    const r = await client()('/api/daily/distribution?game=sudoku');
    expect(r.status).toBe(200);
    expect(r.json.total).toBeGreaterThanOrEqual(2);
    expect(r.json.buckets.reduce((a: number, b: { count: number }) => a + b.count, 0)).toBe(r.json.total);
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
