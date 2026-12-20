import type { BankEntry, Level } from '../engine/types';
import { hashString } from '../engine/rng';
import { gameById, type GameId } from './registry';

/** Daily #1 = launch day. */
const EPOCH = Date.UTC(2026, 0, 1);

export function dateKey(d = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseKey(k: string) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(k: string, n: number) { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }
export function dayNumber(k: string) { const [y, m, d] = k.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000) + 1; }

/** Difficulty ramps across the week, the way newspaper puzzle editors schedule it. */
const WEEK_RAMP: Level[] = [5, 2, 2, 3, 3, 4, 4]; // Sun..Sat
export const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function dailyLevel(game: GameId, k: string): Level {
  const lvl = WEEK_RAMP[parseKey(k).getDay()];
  const max = gameById(game)?.dailyMaxLevel ?? 5;
  return Math.min(lvl, max) as Level;
}

export function pickDaily<P>(bank: BankEntry<P>[], game: GameId, k: string): BankEntry<P> {
  const level = dailyLevel(game, k);
  const pool = bank.filter(e => e.level === level);
  // A large prime stride walks the whole pool before repeating.
  const idx = (dayNumber(k) * 7919 + hashString(game)) % pool.length;
  return pool[idx];
}
