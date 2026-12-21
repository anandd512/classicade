/**
 * Skill: a per-game rating built from the player's own solves, and the level it suggests next.
 * Each solve has a "performance": the level's base, nudged by speed against par, flawlessness
 * and hints. The rating follows performances with a moving average, so it rises with practice
 * and recovers quickly from a bad day.
 */
import type { Level } from '../engine/types';
import type { GameId } from './registry';
import { parMs } from './par';
import type { SolveRecord } from './store';

export const LEVEL_BASE = [800, 1100, 1400, 1700, 2000];

export function performance(game: string, r: SolveRecord): number {
  const speed = Math.max(-1, Math.min(1, Math.log2(parMs(game, r.level) / Math.max(1000, r.time))));
  return LEVEL_BASE[r.level - 1] + speed * 150 + (r.stars === 3 ? 60 : 0) - r.hints * 60 - Math.min(5, r.mistakes) * 15;
}

export function solvesOf(solves: Record<string, SolveRecord>, game: GameId) {
  return Object.entries(solves).filter(([k]) => k.startsWith(game + ':')).map(([, r]) => r).sort((a, b) => a.at - b.at);
}

export function ratingFor(solves: Record<string, SolveRecord>, game: GameId): { rating: number; games: number; trend: number[] } {
  const list = solvesOf(solves, game);
  let r = 900;
  const trend: number[] = [];
  for (const s of list) { r += 0.3 * (performance(game, s) - r); trend.push(Math.round(r)); }
  return { rating: Math.round(r), games: list.length, trend: trend.slice(-20) };
}

/** The level to play next: stretch slightly above the current rating, never skip ahead blind. */
export function recommendedLevel(solves: Record<string, SolveRecord>, game: GameId): { level: Level; why: string } {
  const { rating, games } = ratingFor(solves, game);
  if (!games) return { level: 1, why: 'Start here' };
  const maxSolved = Math.max(...solvesOf(solves, game).map(s => s.level));
  let level = 1;
  for (let l = 1; l <= 5; l++) if (LEVEL_BASE[l - 1] <= rating + 150) level = l;
  level = Math.min(level, maxSolved + 1, 5);
  const why = level > maxSolved ? 'Ready for a step up' : 'Right at your level';
  return { level: level as Level, why };
}

export function ratingLabel(rating: number) {
  return rating >= 2000 ? 'World-class' : rating >= 1700 ? 'Expert' : rating >= 1400 ? 'Skilled' : rating >= 1100 ? 'Casual' : 'Beginner';
}
