import type { BankEntry, Level } from '../engine/types';
import type { GameId } from './registry';

const cache = new Map<string, Promise<BankEntry<any>[]>>();

export function loadBank<P = any>(game: GameId): Promise<BankEntry<P>[]> {
  if (!cache.has(game)) {
    cache.set(game, fetch(`/bank/${game}.json`).then(r => {
      if (!r.ok) throw new Error(`Could not load ${game} puzzles`);
      return r.json();
    }));
  }
  return cache.get(game)!;
}

export const byLevel = <P>(bank: BankEntry<P>[], level: Level) => bank.filter(e => e.level === level);
