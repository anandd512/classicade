/**
 * Daily challenge: verified submissions and leaderboards.
 *
 *   POST /api/daily/start   {game}                         signed start token for today's puzzle
 *   POST /api/daily/submit  {game, day, token, state, time, hints, mistakes}
 *   GET  /api/daily/mine?since=YYYY-MM-DD                  my submitted dailies (streak sync)
 *   GET  /api/leaderboard?scope=today|all&game=<id>|all
 *
 * Fairness: the board is re-checked on the server, and a solve is *ranked* only if the
 * claimed time is no longer than the time the server saw pass since the start token was
 * issued (pauses only make the claimed time shorter). Hints add 30s each to the ranking time.
 *
 * Points: each day, the fastest ranked solver of a game scores 1000; everyone else scores
 * 1000 × fastest/yours. "Today" across games sums those. All-time tables add up each day's
 * points once that day is over (finalised lazily, at most once per day, at IST midnight).
 */
import express, { type Request, type Response } from 'express';
import { addDays, dateKey } from '../src/lib/daily';
import { isSolved, minInputs, plausibleTrace } from '../src/engine/validate';
import { wordCheck } from './words';
import { dailyEntry, isPlayable, PLAYABLE } from './bank';
import { signToken, verifyToken } from './auth/session';
import { noStore, rateLimit, sameOriginJson } from './http';
import type { Auth } from './auth';
import type { ResultDoc, StandingDoc, Store } from './store';
import { log } from './telemetry';

export const HINT_PENALTY_MS = 30_000;
const CLOCK_SLACK_MS = 5_000;
const MIN_SOLVE_MS = 3_000;
const LIMIT = 50;

export function starsFor(hints: number, mistakes: number) {
  if (hints === 0 && mistakes === 0) return 3;
  if (hints <= 1 && mistakes <= 2) return 2;
  return 1;
}

export function pointsFor(results: ResultDoc[]): Map<string, number> {
  const ranked = results.filter(r => r.ranked);
  const best = Math.min(...ranked.map(r => r.adjusted));
  return new Map(ranked.map(r => [r.userId, Math.round((1000 * best) / r.adjusted)]));
}

/** Accepts any finite, non-negative number up to `max` (browser timers are fractional ms). */
const nonNegInt = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null);

export function createDailyRouter({ store, auth }: { store: Store; auth: Auth }) {
  const router = express.Router();
  const json = express.json({ limit: '64kb' });
  const submitLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
  router.use(['/api/daily', '/api/leaderboard'], noStore);

  // Guests may start the clock too: if they sign in at the end, the solve can still be ranked.
  router.post('/api/daily/start', sameOriginJson, json, async (req, res) => {
    const game = req.body?.game;
    if (!isPlayable(game)) return res.status(400).json({ error: 'Unknown game.' });
    const day = dateKey();
    res.json({ day, puzzleId: dailyEntry(game, day).id, token: signToken({ game, day, startedAt: Date.now() }, 'daily', 36 * 3600) });
  });

  router.post('/api/daily/submit', submitLimit, sameOriginJson, json, async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const { game, day, token, state } = req.body ?? {};
    const time = nonNegInt(req.body?.time, 24 * 3600 * 1000);
    const hints = nonNegInt(req.body?.hints, 1000);
    const mistakes = nonNegInt(req.body?.mistakes, 100000);
    if (!isPlayable(game) || time === null || hints === null || mistakes === null) return res.status(400).json({ error: 'Invalid submission.' });
    if (day !== dateKey()) return res.status(409).json({ error: "That daily has ended. Today's set is waiting." });
    const entry = dailyEntry(game, day);
    if (!isSolved(game, entry.puzzle, state, wordCheck())) return res.status(422).json({ error: "That board isn't solved." });

    const t = verifyToken<{ game: string; day: string; startedAt: number }>(token, 'daily');
    const serverElapsed = t && t.game === game && t.day === day ? Date.now() - t.startedAt : -1;
    // Move trace: offsets (ms) of the player's inputs. Solves with too few inputs, or inputs
    // faster than a person can make them, are kept but never ranked.
    const trace = Array.isArray(req.body?.trace) ? (req.body.trace as unknown[]).slice(0, 5000) : null;
    const plausible = plausibleTrace(game, entry.puzzle, state, trace, time);
    const ranked = plausible && serverElapsed >= 0 && time >= Math.max(MIN_SOLVE_MS, minInputs(game, entry.puzzle, state) * 100) && time <= serverElapsed + CLOCK_SLACK_MS;
    if (!plausible) log('daily_flagged', { game, day, user: user.id, time, inputs: trace?.length ?? 0 });

    const doc: ResultDoc = {
      id: `${day}:${game}:${user.id}`, day, game, userId: user.id, name: user.displayName,
      time, hints, mistakes, adjusted: time + hints * HINT_PENALTY_MS, ranked, at: Date.now(),
      ...(plausible ? {} : { flagged: true }),
    };
    const created = await store.createResult(doc);
    const mine = created ? doc : (await store.getResult(day, doc.id))!;
    const all = await store.listResults(day, game);
    const rankedAll = all.filter(r => r.ranked).sort((a, b) => a.adjusted - b.adjusted);
    const rank = mine.ranked ? rankedAll.findIndex(r => r.userId === user.id) + 1 : null;
    res.json({ first: created, ranked: mine.ranked, rank, of: rankedAll.length, points: pointsFor(all).get(user.id) ?? 0 });
  });

  /** How today's ranked solvers of a game spread out, for the result screen's histogram. */
  router.get('/api/daily/distribution', async (req, res) => {
    const game = req.query.game;
    if (!isPlayable(game)) return res.status(400).json({ error: 'Unknown game.' });
    const me = await auth.currentUser(req);
    const results = (await store.listResults(dateKey(), game)).filter(r => r.ranked);
    const times = results.map(r => r.adjusted).sort((a, b) => a - b);
    if (!times.length) return res.json({ total: 0, buckets: [], you: null });
    const lo = times[0], hi = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
    const n = 12, width = Math.max(1000, Math.ceil((hi - lo + 1) / n));
    const buckets = Array.from({ length: n }, (_, i) => ({ from: lo + i * width, to: lo + (i + 1) * width, count: 0 }));
    for (const t of times) buckets[Math.min(n - 1, Math.floor((t - lo) / width))].count++;
    const mine = me ? results.find(r => r.userId === me.id) : null;
    const median = times[Math.floor(times.length / 2)];
    res.json({ total: times.length, buckets, median, you: mine ? mine.adjusted : null, fasterThan: mine ? times.filter(t => t > mine.adjusted).length : null });
  });

  router.get('/api/daily/mine', async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const since = typeof req.query.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.since) ? req.query.since : addDays(dateKey(), -60);
    const rows = await store.listUserResults(user.id, since);
    res.json({ results: rows.map(r => ({ day: r.day, game: r.game, time: r.time, hints: r.hints, mistakes: r.mistakes, stars: starsFor(r.hints, r.mistakes) })) });
  });

  router.get('/api/leaderboard', async (req: Request, res: Response) => {
    const scope = req.query.scope === 'all' ? 'all' : 'today';
    const game = req.query.game === 'all' || isPlayable(req.query.game) ? String(req.query.game) : 'all';
    const me = await auth.currentUser(req);
    const friendsOnly = req.query.friends === '1' && !!me;
    const circle = new Set([...(me?.friends ?? []), ...(me ? [me.id] : [])]);
    const keep = (userId: string) => !friendsOnly || circle.has(userId);

    if (scope === 'today') {
      const day = dateKey();
      const results = (await store.listResults(day)).filter(r => keep(r.userId));
      type Row = { userId: string; name: string; points: number; time?: number; hints?: number; games?: number };
      let rows: Row[];
      if (game !== 'all') {
        const forGame = results.filter(r => r.game === game);
        const pts = pointsFor(forGame);
        rows = forGame.filter(r => r.ranked).sort((a, b) => a.adjusted - b.adjusted)
          .map(r => ({ userId: r.userId, name: r.name, points: pts.get(r.userId) ?? 0, time: r.time, hints: r.hints }));
      } else {
        const totals = new Map<string, Row>();
        for (const g of PLAYABLE) {
          const forGame = results.filter(r => r.game === g);
          for (const [uid, p] of pointsFor(forGame)) {
            const name = forGame.find(r => r.userId === uid)!.name;
            const row = totals.get(uid) ?? { userId: uid, name, points: 0, games: 0 };
            row.points += p; row.games! += 1;
            totals.set(uid, row);
          }
        }
        rows = [...totals.values()].sort((a, b) => b.points - a.points);
      }
      return res.json(shape(rows, me?.id, { day }));
    }

    await finalizeThrough(store, addDays(dateKey(), -1));
    const field = game === 'all' ? 'total' : `points.${game}`;
    const val0 = (s: StandingDoc) => (game === 'all' ? s.total : s.points[game] ?? 0);
    const top = friendsOnly
      ? (await Promise.all([...circle].map(id => store.getStanding(id)))).filter((s): s is StandingDoc => !!s && val0(s) > 0).sort((a, b) => val0(b) - val0(a))
      : await store.topStandings(field, LIMIT);
    const val = (s: StandingDoc) => (game === 'all' ? s.total : s.points[game] ?? 0);
    const rows = top.map(s => ({ userId: s.id, name: s.name, points: val(s), wins: game === 'all' ? sum(s.wins) : s.wins[game] ?? 0, solves: game === 'all' ? sum(s.solves) : s.solves[game] ?? 0 }));
    let meRow: typeof rows[number] | null = null;
    if (me && !rows.some(r => r.userId === me.id)) {
      const s = await store.getStanding(me.id);
      if (s && val(s) > 0) meRow = { userId: s.id, name: s.name, points: val(s), wins: game === 'all' ? sum(s.wins) : s.wins[game] ?? 0, solves: game === 'all' ? sum(s.solves) : s.solves[game] ?? 0 };
    }
    res.json({ ...shape(rows, me?.id, { through: addDays(dateKey(), -1) }), ...(meRow ? { me: { ...meRow, rank: null, isMe: true } } : {}) });
  });

  return router;
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** Top rows plus the caller's own row (even when outside the top), with competition ranking. */
function shape<T extends { userId: string; points: number }>(rows: T[], meId: string | undefined, extra: object) {
  let rank = 0, prev: number | null = null;
  const ranked = rows.map((r, i) => {
    const key = (r as { time?: number }).time !== undefined ? null : r.points;
    if (key === null || key !== prev) rank = i + 1;
    prev = key;
    return { ...r, rank, isMe: r.userId === meId };
  });
  const me = ranked.find(r => r.isMe) ?? null;
  return { ...extra, total: rows.length, rows: ranked.slice(0, LIMIT).map(({ userId: _u, ...r }) => r), me: me ? (({ userId: _u, ...r }) => r)(me) : null };
}

let finalizing: Promise<void> | null = null;

/** Folds every finished day's points into the all-time standings, once per day. */
export function finalizeThrough(store: Store, lastDay: string): Promise<void> {
  if (!finalizing) {
    finalizing = (async () => {
      const cursor = await store.getMeta('finalized-through');
      let day = cursor?.value ? addDays(cursor.value, 1) : addDays(lastDay, -6);
      for (let guard = 0; day <= lastDay && guard < 120; guard++, day = addDays(day, 1)) {
        if (await store.claimMeta(`final:${day}`)) {
          const results = await store.listResults(day);
          for (const g of PLAYABLE) {
            const forGame = results.filter(r => r.game === g);
            const pts = pointsFor(forGame);
            const winner = [...pts.entries()].find(([, p]) => p === 1000)?.[0];
            for (const r of forGame) {
              const p = pts.get(r.userId) ?? 0;
              await store.updateStanding(r.userId, s => {
                const cur: StandingDoc = s ?? { id: r.userId, name: r.name, points: {}, wins: {}, solves: {}, total: 0 };
                cur.name = r.name;
                cur.points[g] = (cur.points[g] ?? 0) + p;
                cur.solves[g] = (cur.solves[g] ?? 0) + 1;
                if (r.userId === winner) cur.wins[g] = (cur.wins[g] ?? 0) + 1;
                cur.total = sum(cur.points);
                return cur;
              });
            }
          }
        }
        await store.putMeta({ id: 'finalized-through', value: day, at: Date.now() });
      }
    })().finally(() => { finalizing = null; });
  }
  return finalizing;
}
