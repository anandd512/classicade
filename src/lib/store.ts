/**
 * Local-first persistence, scoped to the signed-in account.
 *   classicade.v1          device: settings (theme etc.)
 *   classicade.v1.u.<id>   one account's progress: solves, dailies, archive
 *   classicade.v1.u.<id>.saves  games in progress, written on every move so a reload
 *                          (or a phone killing the tab) never loses a position
 *   classicade.v1.u.guest  a signed-out player's progress; merged into the account they sign in to
 * Progress made on this device before accounts existed is handed to the first account here.
 * Daily solves are also recorded on the server, which is what leaderboards and cross-device
 * streaks use (see mergeServerDailies).
 */
import { useSyncExternalStore } from 'react';
import type { Level } from '../engine/types';
import type { GameId } from './registry';
import { addDays, dailyLevel, dateKey } from './daily';
import { fingerprint, mergeProgress, type ProgressData } from './progressMerge';

/** archive = a past day's daily, replayed as practice: never ranked, never part of a streak. */
export type Mode = 'classic' | 'daily' | 'duel' | 'archive';

export type BoardTheme = 'classic' | 'paper' | 'contrast' | 'winter';
export type Lang = 'en' | 'hi';
export interface Settings {
  theme: 'dark' | 'light';
  showMistakes: boolean;
  highlightPeers: boolean;
  autoCross: boolean;
  sound: boolean;
  haptics: boolean;
  /** Classic only: the clock still runs, it just isn't shown. */
  hideTimer: boolean;
  boardTheme: BoardTheme;
  /** Patterns as well as colours (Crowns regions, Hunch marks). */
  colorblind: boolean;
  /** UI language: English unless the player picks Hindi in settings. */
  lang: Lang;
  langChosen?: boolean;
  /** Crossword: mark wrong letters as you type (Classic only, counts as one hint). */
  autoCheck: boolean;
}

export interface SolveRecord { time: number; stars: number; hints: number; mistakes: number; at: number; level: Level; mode: Mode }

export interface SaveSlot { state: unknown; elapsed: number; hints: number; mistakes: number; updated: number; trace?: number[] }

interface Data {
  v: 1;
  settings: Settings;
  solves: Record<string, SolveRecord>;
  daily: Record<string, Partial<Record<GameId, SolveRecord>>>;
  archive: Record<string, Partial<Record<GameId, SolveRecord>>>;
  saves: Record<string, SaveSlot>;
  /** Practice progress, keyed "<game>:<technique>". */
  learn: Record<string, LessonProgress>;
  /** Achievements earned (id → when). */
  ach: Record<string, number>;
}

export interface LessonProgress { watched: boolean; drills: Record<number, { ok: boolean; mistakes: number; shown: boolean }>; mastered: boolean; at: number }

const DEVICE_KEY = 'classicade.v1';
const userKey = (id: string) => `classicade.v1.u.${id}`;
const PROGRESS = ['solves', 'daily', 'archive', 'saves', 'learn', 'ach'] as const;
const DEFAULTS: Data = {
  v: 1,
  settings: {
    theme: 'dark', showMistakes: true, highlightPeers: true, autoCross: true, sound: true, haptics: true, hideTimer: false,
    boardTheme: 'classic', colorblind: false, autoCheck: false, lang: 'en',
  },
  solves: {}, daily: {}, archive: {}, saves: {}, learn: {}, ach: {},
};

const read = (k: string): Record<string, any> | null => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };
const hasProgress = (d: Record<string, any> | null) => !!d && PROGRESS.some(p => d[p] && Object.keys(d[p]).length > 0);

export const GUEST = 'guest';
let userId: string = GUEST;

function loadFor(id: string): Data {
  const device = read(DEVICE_KEY) ?? {};
  const base: Data = { ...structuredClone(DEFAULTS), settings: { ...DEFAULTS.settings, ...device.settings } };
  // English by default; another language only once the player has picked it themselves.
  if (!base.settings.langChosen) base.settings.lang = 'en';
  let mine = read(userKey(id));
  if (!mine && id !== GUEST && hasProgress(device)) {
    // First account on this device inherits progress from before sign-in was required.
    mine = Object.fromEntries(PROGRESS.map(p => [p, device[p] ?? {}]));
    write(userKey(id), mine);
    write(DEVICE_KEY, { v: 1, settings: base.settings });
  }
  const saves = read(savesKey(id)) ?? mine?.saves ?? {};
  return { ...base, ...Object.fromEntries(PROGRESS.map(p => [p, mine?.[p] ?? {}])), saves } as Data;
}

const savesKey = (id: string) => `${userKey(id)}.saves`;
const writeSaves = () => { write(savesKey(userId), data.saves); };

function persist() {
  write(DEVICE_KEY, { ...(read(DEVICE_KEY) ?? {}), v: 1, settings: data.settings });
  write(userKey(userId), Object.fromEntries(PROGRESS.filter(p => p !== 'saves').map(p => [p, data[p]])));
  writeSaves();
}

/** Folds a guest's progress into an account: best solves win, nothing already there is lost. */
function mergeGuestInto(target: Data, guest: Data) {
  for (const [k, r] of Object.entries(guest.solves)) { const o = target.solves[k]; if (!o || r.time < o.time || r.stars > o.stars) target.solves[k] = r; }
  for (const bucket of ['daily', 'archive'] as const) for (const [day, games] of Object.entries(guest[bucket])) {
    target[bucket][day] = target[bucket][day] ?? {};
    for (const [g, r] of Object.entries(games ?? {})) if (!target[bucket][day]![g as GameId]) target[bucket][day]![g as GameId] = r;
  }
  for (const [k, s] of Object.entries(guest.saves)) if (!target.saves[k]) target.saves[k] = s;
  for (const [k, l] of Object.entries(guest.learn)) { const o = target.learn[k]; if (!o || (l.mastered && !o.mastered)) target.learn[k] = l; }
}

let data = loadFor(GUEST);
const subs = new Set<() => void>();
const notify = () => subs.forEach(s => s());

/** Switches progress to this account (null = signed out: the guest's own progress). */
export function setStoreUser(id: string | null) {
  const next = id ?? GUEST;
  if (next === userId) return;
  persist();
  const from = userId;
  const guest = from === GUEST ? data : null;
  userId = next;
  data = loadFor(next);
  if (guest && next !== GUEST && hasProgress(guest as unknown as Record<string, any>)) {
    mergeGuestInto(data, guest);
    persist();
    try { localStorage.removeItem(userKey(GUEST)); localStorage.removeItem(savesKey(GUEST)); } catch { /* ignore */ }
  }
  notify();
}
export const isGuest = () => userId === GUEST;

export function update(fn: (d: Data) => void) {
  const next = structuredClone(data);
  fn(next);
  data = next;
  persist();
  notify();
}

export const getData = () => data;
const subscribe = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };
export const subscribeStore = subscribe;

// ---------------------------------------------------------------- cross-device sync
/** The part of the record that syncs to the account (settings stay per device). */
export const progressPayload = (): ProgressData => ({
  solves: data.solves, daily: data.daily as ProgressData['daily'], archive: data.archive as ProgressData['archive'],
  learn: data.learn, ach: data.ach ?? {}, saves: data.saves,
});
/** Folds the account's synced progress into this device. Never loses local progress. */
export function applyProgress(remote: Partial<ProgressData>) {
  if (isGuest()) return;
  const local = progressPayload();
  const merged = mergeProgress(local, remote);
  if (fingerprint(merged) === fingerprint(mergeProgress(local, {}))) return;
  update(d => {
    d.solves = merged.solves; d.daily = merged.daily as Data['daily']; d.archive = merged.archive as Data['archive'];
    d.learn = merged.learn; d.ach = merged.ach; d.saves = merged.saves;
  });
}
export function useStore<T>(sel: (d: Data) => T): T {
  return useSyncExternalStore(subscribe, () => sel(data));
}

// ---------------------------------------------------------------- settings
export const useSettings = () => useStore(d => d.settings);
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) => update(d => { d.settings[k] = v; if (k === 'lang') d.settings.langChosen = true; });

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

export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

/**
 * A day counts toward the streak when at least one daily puzzle is solved. Every 7 days in a
 * row earns a streak freeze (up to 2 banked); a missed day spends one instead of ending the run.
 * Derived entirely from the record, so it's the same on every device.
 */
export function streakInfo(d: Data = data) {
  const played = (k: string) => !!d.daily[k] && Object.keys(d.daily[k]!).length > 0;
  const today = dateKey();
  const keys = Object.keys(d.daily).filter(played).sort();
  let run = 0, best = 0, freezes = 0, sinceEarn = 0;
  const frozen: string[] = [];
  if (keys.length) {
    for (let k = keys[0]; k <= today; k = addDays(k, 1)) {
      if (played(k)) {
        run++; sinceEarn++;
        if (sinceEarn >= FREEZE_EVERY) { sinceEarn = 0; if (freezes < MAX_FREEZES) freezes++; }
      } else if (k === today) {
        // Today isn't over yet.
      } else if (run > 0 && freezes > 0) {
        freezes--; frozen.push(k);
      } else { run = 0; sinceEarn = 0; }
      best = Math.max(best, run);
    }
  }
  return { current: run, best, playedToday: played(today), freezes, frozen, nextFreezeIn: FREEZE_EVERY - sinceEarn };
}

/** Days on which every live game's daily was solved. */
export function perfectDays(d: Data, liveGames: string[]) {
  return Object.entries(d.daily).filter(([, g]) => liveGames.every(id => g?.[id as GameId])).map(([k]) => k).sort();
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

// ---------------------------------------------------------------- guest daily claims
/** A guest's daily solve, kept until they sign in so it can still be submitted (and ranked). */
export interface PendingDaily { game: GameId; day: string; state: unknown; time: number; hints: number; mistakes: number; trace: number[] }
const PENDING_KEY = 'classicade.pendingDaily';
export const readPending = (): PendingDaily[] => (read(PENDING_KEY) as PendingDaily[] | null) ?? [];
export const addPending = (p: PendingDaily) => write(PENDING_KEY, [...readPending().filter(x => !(x.game === p.game && x.day === p.day)), p].slice(-12));
export const clearPending = () => { try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };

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
