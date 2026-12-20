/**
 * Local-first persistence, scoped to the signed-in account.
 *   classicade.v1          device: settings (theme etc.)
 *   classicade.v1.u.<id>   one account's progress: solves, dailies, archive
 *   classicade.v1.u.<id>.saves  games in progress, written on every move so a reload
 *                          (or a phone killing the tab) never loses a position
 * Playing requires an account, so progress always belongs to someone. Progress made on this
 * device before accounts were required is handed to the first account that signs in here.
 * Daily solves are also recorded on the server, which is what leaderboards and cross-device
 * streaks use (see mergeServerDailies).
 */
import { useSyncExternalStore } from 'react';
import type { Level } from '../engine/types';
import type { GameId } from './registry';
import { addDays, dailyLevel, dateKey } from './daily';

/** archive = a past day's daily, replayed as practice: never ranked, never part of a streak. */
export type Mode = 'classic' | 'daily' | 'duel' | 'archive';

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
  archive: Record<string, Partial<Record<GameId, SolveRecord>>>;
  saves: Record<string, SaveSlot>;
  /** Practice progress, keyed "<game>:<technique>". */
  learn: Record<string, LessonProgress>;
}

export interface LessonProgress { watched: boolean; drills: Record<number, { ok: boolean; mistakes: number; shown: boolean }>; mastered: boolean; at: number }

const DEVICE_KEY = 'classicade.v1';
const userKey = (id: string) => `classicade.v1.u.${id}`;
const PROGRESS = ['solves', 'daily', 'archive', 'saves', 'learn'] as const;
const DEFAULTS: Data = {
  v: 1,
  settings: { theme: 'dark', showMistakes: true, highlightPeers: true, autoCross: true, sound: true },
  solves: {}, daily: {}, archive: {}, saves: {}, learn: {},
};

const read = (k: string): Record<string, any> | null => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };
const hasProgress = (d: Record<string, any> | null) => !!d && PROGRESS.some(p => d[p] && Object.keys(d[p]).length > 0);

let userId: string | null = null;

function loadFor(id: string | null): Data {
  const device = read(DEVICE_KEY) ?? {};
  const base: Data = { ...structuredClone(DEFAULTS), settings: { ...DEFAULTS.settings, ...device.settings } };
  if (!id) return base;
  let mine = read(userKey(id));
  if (!mine && hasProgress(device)) {
    // First account on this device inherits progress from before sign-in was required.
    mine = Object.fromEntries(PROGRESS.map(p => [p, device[p] ?? {}]));
    write(userKey(id), mine);
    write(DEVICE_KEY, { v: 1, settings: base.settings });
  }
  const saves = read(savesKey(id)) ?? mine?.saves ?? {};
  return { ...base, ...Object.fromEntries(PROGRESS.map(p => [p, mine?.[p] ?? {}])), saves } as Data;
}

const savesKey = (id: string) => `${userKey(id)}.saves`;
const writeSaves = () => { if (userId) write(savesKey(userId), data.saves); };

function persist() {
  write(DEVICE_KEY, { ...(read(DEVICE_KEY) ?? {}), v: 1, settings: data.settings });
  if (userId) write(userKey(userId), Object.fromEntries(PROGRESS.filter(p => p !== 'saves').map(p => [p, data[p]])));
  writeSaves();
}

let data = loadFor(null);
const subs = new Set<() => void>();
const notify = () => subs.forEach(s => s());

/** Switches progress to this account (null = signed out: settings only, nothing to play). */
export function setStoreUser(id: string | null) {
  if (id === userId) return;
  persist();
  userId = id;
  data = loadFor(id);
  notify();
}

export function update(fn: (d: Data) => void) {
  const next = structuredClone(data);
  fn(next);
  data = next;
  persist();
  notify();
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
  data.saves[k] = slot; // hot path: no re-render, but written to storage immediately
  writeSaves();
};
export const clearSave = (k: string) => update(d => { delete d.saves[k]; });

// ---------------------------------------------------------------- results
export interface SolveOutcome { isBest: boolean; prevBest?: number; streak: number; firstDailyToday: boolean }

export function recordSolve(game: GameId, puzzleId: string, rec: SolveRecord, dailyKey?: string): SolveOutcome {
  const prevBest = bestTime(game, rec.level);
  let firstDailyToday = false;
  update(d => {
    const k = `${game}:${puzzleId}`;
    const old = d.solves[k];
    if (!old || rec.time < old.time || rec.stars > old.stars) d.solves[k] = rec;
    if (dailyKey && rec.mode === 'archive') {
      d.archive[dailyKey] = d.archive[dailyKey] ?? {};
      const prev = d.archive[dailyKey]![game];
      if (!prev || rec.time < prev.time) d.archive[dailyKey]![game] = rec;
    } else if (dailyKey) {
      firstDailyToday = !d.daily[dailyKey] || !Object.keys(d.daily[dailyKey]!).length;
      d.daily[dailyKey] = d.daily[dailyKey] ?? {};
      if (!d.daily[dailyKey]![game]) d.daily[dailyKey]![game] = rec;
    }
    delete d.saves[`${game}:${rec.mode}:${rec.mode === 'archive' ? dailyKey : puzzleId}`];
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

/** Folds daily solves recorded on the server (e.g. from another device) into this device's
 * record, so streaks follow the account. Local entries win where both exist. */
export function mergeServerDailies(rows: { day: string; game: string; time: number; hints: number; mistakes: number; stars: number }[]) {
  const missing = rows.filter(r => !data.daily[r.day]?.[r.game as GameId]);
  if (!missing.length) return;
  update(d => {
    for (const r of missing) {
      const g = r.game as GameId;
      d.daily[r.day] = d.daily[r.day] ?? {};
      d.daily[r.day]![g] = { time: r.time, stars: r.stars, hints: r.hints, mistakes: r.mistakes, at: Date.now(), level: dailyLevel(g, r.day), mode: 'daily' };
    }
  });
}

// ---------------------------------------------------------------- practice
export const lessonKey = (game: string, technique: string) => `${game}:${technique}`;
const blankLesson = (): LessonProgress => ({ watched: false, drills: {}, mastered: false, at: 0 });

export function markWatched(game: string, technique: string, drillCount: number) {
  update(d => {
    const k = lessonKey(game, technique);
    const p = d.learn[k] ?? blankLesson();
    p.watched = true; p.at = Date.now();
    if (drillCount === 0) p.mastered = true; // nothing to drill: watching completes it
    d.learn[k] = p;
  });
}

/** A lesson is mastered once every drill has been solved without being shown the answer. */
export function recordDrill(game: string, technique: string, index: number, result: { ok: boolean; mistakes: number; shown: boolean }, drillCount: number) {
  update(d => {
    const k = lessonKey(game, technique);
    const p = d.learn[k] ?? blankLesson();
    const prev = p.drills[index];
    // Keep the best attempt.
    if (!prev || (result.ok && !result.shown && (!prev.ok || prev.shown || result.mistakes < prev.mistakes))) p.drills[index] = result;
    p.mastered = Array.from({ length: drillCount }, (_, i) => p.drills[i]).every(x => x && x.ok && !x.shown);
    p.at = Date.now();
    d.learn[k] = p;
  });
}
