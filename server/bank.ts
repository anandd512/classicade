import fs from 'node:fs';
import express from 'express';
import { isProduction } from './config';
import type { Auth } from './auth';
import path from 'node:path';
import type { BankEntry, Level } from '../src/engine/types';
import type { PlayableGame } from '../src/engine/validate';
import { pickDaily } from '../src/lib/daily';

export const PLAYABLE: PlayableGame[] = ['sudoku', 'crowns', 'minesweeper', 'kakuro', 'nonogram', 'hunch', 'morph', 'crossword', 'tiles'];
/** Levels anyone may load without an account: enough for every Daily and the first Classic levels. */
export const GUEST_MAX_LEVEL = 3;
export const isPlayable = (g: unknown): g is PlayableGame => typeof g === 'string' && (PLAYABLE as string[]).includes(g);

const cache = new Map<string, BankEntry<unknown>[]>();

/** Banks ship inside the built client (dist/bank); in development they're read from public/bank. */
export function bank(game: PlayableGame): BankEntry<unknown>[] {
  let b = cache.get(game);
  if (!b) {
    // Production serves the built copy; development reads the source so a rebuilt bank shows up.
    const built = path.resolve('dist/bank', `${game}.json`), source = path.resolve('public/bank', `${game}.json`);
    const candidates = isProduction ? [built, source] : [source, built];
    const file = candidates.find(f => fs.existsSync(f));
    if (!file) throw new Error(`No puzzle bank for ${game}`);
    b = JSON.parse(fs.readFileSync(file, 'utf8')) as BankEntry<unknown>[];
    cache.set(game, b);
  }
  return b;
}

/** One level of a bank, as served to clients. */
export const bankLevel = (game: PlayableGame, level: Level) => bank(game).filter(e => e.level === level);
export const entryById = (game: PlayableGame, id: string) => bank(game).find(e => e.id === id) ?? null;
export const dailyEntry = (game: PlayableGame, day: string) => pickDaily(bank(game), game, day);
export const randomEntry = (game: PlayableGame, level: Level, avoid: Set<string> = new Set()) => {
  const pool = bank(game).filter(e => e.level === level && !avoid.has(e.id));
  const all = pool.length ? pool : bank(game).filter(e => e.level === level);
  return all[Math.floor(Math.random() * all.length)];
};

/**
 * Puzzle banks, one level at a time. Levels 1-3 (every Daily, and the first Classic levels) are
 * open to guests so anyone can try a puzzle; Expert and World-Class need an account. Whole-bank
 * files stay available to signed-in players (practice drills span levels).
 */
export function createBankRouter(auth: Auth) {
  const router = express.Router();
  router.get('/bank/:game/:file', (req, res) => {
    const level = Number(String(req.params.file).replace(/\.json$/, ''));
    if (!isPlayable(req.params.game) || ![1, 2, 3, 4, 5].includes(level)) return res.status(404).json({ error: 'Not found.' });
    const open = level <= GUEST_MAX_LEVEL;
    if (!open && !auth.userIdFromCookie(req.headers.cookie)) return res.status(401).set('Cache-Control', 'no-store').json({ error: 'Sign in to play this level.' });
    res.set('Cache-Control', open ? 'public, max-age=3600' : 'private, max-age=3600');
    res.json(bankLevel(req.params.game, level as Level));
  });
  router.use('/bank', auth.requireSignedIn, (_req, res, next) => { res.set('Cache-Control', 'private, max-age=3600'); next(); });
  return router;
}
