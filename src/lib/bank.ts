import type { BankEntry, Level } from '../engine/types';
import type { GameId } from './registry';

/** Levels anyone can load; Expert and World-Class need an account (the server enforces it). */
export const GUEST_MAX_LEVEL: Level = 3;
/** Classic levels a guest may start (the Daily can use any level up to GUEST_MAX_LEVEL). */
export const GUEST_CLASSIC_MAX: Level = 2;

const cache = new Map<string, Promise<BankEntry<any>[]>>();

/** One level of a game's puzzles. A failed load is never cached. */
export function loadLevel<P = any>(game: GameId, level: Level): Promise<BankEntry<P>[]> {
  const key = `${game}/${level}`;
  if (!cache.has(key)) {
    const p = fetch(`/bank/${game}/${level}.json`, { credentials: 'same-origin' }).then(r => {
      if (r.status === 401) throw new Error('Sign in to play this level.');
      if (!r.ok) throw new Error(`Could not load ${game} puzzles`);
      return r.json();
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key)!;
}

/** Every level this player may load (all five when signed in). */
export async function loadBank<P = any>(game: GameId, signedIn = true): Promise<BankEntry<P>[]> {
  const levels = ([1, 2, 3, 4, 5] as Level[]).filter(l => signedIn || l <= GUEST_MAX_LEVEL);
  return (await Promise.all(levels.map(l => loadLevel<P>(game, l)))).flat();
}

/** Bank ids start with the game's letter and the level: "s3-010" is a level 3 puzzle. */
export const levelOfId = (id: string): Level | null => {
  const m = /^[a-z](\d)-/.exec(id);
  return m && +m[1] >= 1 && +m[1] <= 5 ? (+m[1] as Level) : null;
};

export const clearBankCache = () => { for (const k of [...cache.keys()]) if (+k.split('/')[1] > GUEST_MAX_LEVEL) cache.delete(k); };

export const byLevel = <P>(bank: BankEntry<P>[], level: Level) => bank.filter(e => e.level === level);
