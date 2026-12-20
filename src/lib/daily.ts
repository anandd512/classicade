import type { BankEntry, Level } from '../engine/types';
import { hashString } from '../engine/rng';
import { gameById, type GameId } from './registry';

/** Daily #1 = launch day. Every day since can be replayed from the archive. */
export const DAILY_EPOCH_KEY = '2026-01-01';
const EPOCH = Date.UTC(2026, 0, 1);

/**
 * The daily puzzle day is global: it rolls over at midnight India Standard Time
 * (UTC+5:30) for every player, wherever they are. Calendar keys are YYYY-MM-DD.
 */
const IST_OFFSET_MS = 5.5 * 3600 * 1000;

/** The IST calendar date (YYYY-MM-DD) at instant `now`. */
export function dateKey(now: number | Date = Date.now()): string {
  const t = new Date((typeof now === 'number' ? now : now.getTime()) + IST_OFFSET_MS);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Milliseconds until the next daily set unlocks (next IST midnight). */
export function msUntilNextDaily(now = Date.now()): number {
  const day = 86400000;
  return day - ((now + IST_OFFSET_MS) % day);
}
export function parseKey(k: string) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(k: string, n: number) {
  const [y, m, d] = k.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}
export function dayNumber(k: string) { const [y, m, d] = k.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000) + 1; }

/**
 * Daily puzzles stay approachable for everyone: Beginner to Skilled only (levels 1-3).
 * Difficulty still ramps through the week, newspaper-style, peaking at the weekend when
 * people have more time. Expert and World-Class live in Classic mode.
 */
export const DAILY_MAX_LEVEL: Level = 3;
const WEEK_RAMP: Level[] = [3, 1, 1, 2, 2, 2, 3]; // Sun..Sat
export const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function dailyLevel(game: GameId, k: string): Level {
  const lvl = WEEK_RAMP[parseKey(k).getDay()];
  const max = Math.min(gameById(game)?.dailyMaxLevel ?? DAILY_MAX_LEVEL, DAILY_MAX_LEVEL);
  return Math.min(lvl, max) as Level;
}

export function pickDaily<P>(bank: BankEntry<P>[], game: GameId, k: string): BankEntry<P> {
  const level = dailyLevel(game, k);
  const pool = bank.filter(e => e.level === level);
  // A large prime stride walks the whole pool before repeating.
  const idx = (dayNumber(k) * 7919 + hashString(game)) % pool.length;
  return pool[idx];
}
