import fs from 'node:fs';
import path from 'node:path';
import type { BankEntry, Level } from '../src/engine/types';
import type { PlayableGame } from '../src/engine/validate';
import { pickDaily } from '../src/lib/daily';

export const PLAYABLE: PlayableGame[] = ['sudoku', 'crowns', 'minesweeper', 'kakuro', 'nonogram', 'hunch', 'morph', 'crossword'];
export const isPlayable = (g: unknown): g is PlayableGame => typeof g === 'string' && (PLAYABLE as string[]).includes(g);

const cache = new Map<string, BankEntry<unknown>[]>();

/** Banks ship inside the built client (dist/bank); in development they're read from public/bank. */
export function bank(game: PlayableGame): BankEntry<unknown>[] {
  let b = cache.get(game);
  if (!b) {
    const candidates = [path.resolve('dist/bank', `${game}.json`), path.resolve('public/bank', `${game}.json`)];
    const file = candidates.find(f => fs.existsSync(f));
    if (!file) throw new Error(`No puzzle bank for ${game}`);
    b = JSON.parse(fs.readFileSync(file, 'utf8')) as BankEntry<unknown>[];
    cache.set(game, b);
  }
  return b;
}

export const entryById = (game: PlayableGame, id: string) => bank(game).find(e => e.id === id) ?? null;
export const dailyEntry = (game: PlayableGame, day: string) => pickDaily(bank(game), game, day);
export const randomEntry = (game: PlayableGame, level: Level, avoid: Set<string> = new Set()) => {
  const pool = bank(game).filter(e => e.level === level && !avoid.has(e.id));
  const all = pool.length ? pool : bank(game).filter(e => e.level === level);
  return all[Math.floor(Math.random() * all.length)];
};
