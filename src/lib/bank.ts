import type { BankEntry, Level } from '../engine/types';
import type { GameId } from './registry';

const cache = new Map<string, Promise<BankEntry<any>[]>>();

/** Puzzle banks are served to signed-in players only; a failed load is never cached. */
export function loadBank<P = any>(game: GameId): Promise<BankEntry<P>[]> {
  if (!cache.has(game)) {
    const p = fetch(`/bank/${game}.json`, { credentials: 'same-origin' }).then(r => {
      if (r.status === 401) throw new Error('Sign in to play.');
      if (!r.ok) throw new Error(`Could not load ${game} puzzles`);
      return r.json();
    });
    p.catch(() => cache.delete(game));
    cache.set(game, p);
  }
  return cache.get(game)!;
}

export const clearBankCache = () => cache.clear();

export const byLevel = <P>(bank: BankEntry<P>[], level: Level) => bank.filter(e => e.level === level);
