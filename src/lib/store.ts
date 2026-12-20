/**
 * Local-first persistence. Everything a player does is saved on-device immediately;
 * the Phase 2 sync service will mirror this shape to the cloud for accounts and leaderboards.
 */
import { useSyncExternalStore } from 'react';
import type { Level } from '../engine/types';
import type { GameId } from './registry';
import { addDays, dateKey } from './daily';

export type Mode = 'classic' | 'daily';

export interface Settings {
  theme: 'dark' | 'light';
  showMistakes: boolean;
  highlightPeers: boolean;
  autoCross: boolean;
  sound: boolean;
}

export interface SolveRecord { time: number; stars: number; hints: number; mistakes: number; at: number; level: Level; mode: Mode }

export interface SaveSlot { state: unknown; elapsed: number; hints: number; mistakes: number; updated: number }

interface Data {
  v: 1;
  settings: Settings;
  solves: Record<string, SolveRecord>;
  daily: Record<string, Partial<Record<GameId, SolveRecord>>>;
  saves: Record<string, SaveSlot>;
}

const KEY = 'classicade.v1';
const DEFAULTS: Data = {
  v: 1,
  settings: { theme: 'dark', showMistakes: true, highlightPeers: true, autoCross: true, sound: true },
  solves: {}, daily: {}, saves: {},
};

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const d = JSON.parse(raw);
    return { ...structuredClone(DEFAULTS), ...d, settings: { ...DEFAULTS.settings, ...d.settings } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

let data = load();
const subs = new Set<() => void>();

export function update(fn: (d: Data) => void) {
  const next = structuredClone(data);
  fn(next);
  data = next;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* quota */ }
  subs.forEach(s => s());
}

export const getData = () => data;
const subscribe = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };
export function useStore<T>(sel: (d: Data) => T): T {
  return useSyncExternalStore(subscribe, () => sel(data));
}

// ---------------------------------------------------------------- settings
export const useSettings = () => useStore(d => d.settings);
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => update(d => { d.settings[k] = v; });

// ---------------------------------------------------------------- saves
export const saveKey = (game: GameId, mode: Mode, id: string) => `${game}:${mode}:${id}`;
export const getSave = (k: string) => data.saves[k];
export const writeSave = (k: string, slot: SaveSlot) => {
  data.saves[k] = slot; // hot path: mutate without notifying, persist lazily
  persistSoon();
};
export const clearSave = (k: string) => update(d => { delete d.saves[k]; });
let persistTimer: ReturnType<typeof setTimeout> | undefined;
function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* quota */ } }, 400);
}

// ---------------------------------------------------------------- results
export interface SolveOutcome { isBest: boolean; prevBest?: number; streak: number; firstDailyToday: boolean }

export function recordSolve(game: GameId, puzzleId: string, rec: SolveRecord, dailyKey?: string): SolveOutcome {
  const prevBest = bestTime(game, rec.level);
  let firstDailyToday = false;
  update(d => {
    const k = `${game}:${puzzleId}`;
    const old = d.solves[k];
    if (!old || rec.time < old.time || rec.stars > old.stars) d.solves[k] = rec;
    if (dailyKey) {
      firstDailyToday = !d.daily[dailyKey] || !Object.keys(d.daily[dailyKey]!).length;
      d.daily[dailyKey] = d.daily[dailyKey] ?? {};
      if (!d.daily[dailyKey]![game]) d.daily[dailyKey]![game] = rec;
    }
    delete d.saves[`${game}:${rec.mode}:${puzzleId}`];
  });
  return { isBest: prevBest === undefined || rec.time < prevBest, prevBest, streak: streakInfo().current, firstDailyToday };
}

export function bestTime(game: GameId, level: Level): number | undefined {
  let best: number | undefined;
  for (const [k, r] of Object.entries(data.solves)) {
    if (!k.startsWith(game + ':') || r.level !== level || r.hints > 0) continue;
    if (best === undefined || r.time < best) best = r.time;
  }
  return best;
}

export function levelProgress(d: Data, game: GameId, level: Level) {
  let solved = 0, three = 0;
  for (const [k, r] of Object.entries(d.solves)) if (k.startsWith(game + ':') && r.level === level) { solved++; if (r.stars === 3) three++; }
  return { solved, three };
}

/** A day counts toward the streak when at least one daily puzzle is solved. */
export function streakInfo(d: Data = data) {
  const played = (k: string) => !!d.daily[k] && Object.keys(d.daily[k]!).length > 0;
  const today = dateKey();
  let cur = 0;
  let k = played(today) ? today : addDays(today, -1);
  while (played(k)) { cur++; k = addDays(k, -1); }
  const keys = Object.keys(d.daily).filter(played).sort();
  let best = 0, run = 0, prev = '';
  for (const key of keys) { run = prev && addDays(prev, 1) === key ? run + 1 : 1; best = Math.max(best, run); prev = key; }
  return { current: cur, best, playedToday: played(today) };
}

export function gameStreak(d: Data, game: GameId) {
  let cur = 0;
  let k = d.daily[dateKey()]?.[game] ? dateKey() : addDays(dateKey(), -1);
  while (d.daily[k]?.[game]) { cur++; k = addDays(k, -1); }
  return cur;
}

export function totals(d: Data) {
  const all = Object.values(d.solves);
  return { solved: all.length, threeStar: all.filter(r => r.stars === 3).length, time: all.reduce((a, r) => a + r.time, 0) };
}

export function starsFor(hints: number, mistakes: number): number {
  if (hints === 0 && mistakes === 0) return 3;
  if (hints <= 1 && mistakes <= 2) return 2;
  return 1;
}
