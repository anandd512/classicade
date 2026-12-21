/**
 * Progress that follows a player across devices: Classic solves, daily and archive records,
 * Practice lessons, achievements and games in progress. Shared by the browser and the server.
 *
 * Merging is conflict-free: it never loses a solve or a lesson, whichever device syncs first.
 *   solves, daily, archive  the better record wins (more stars, then the faster time)
 *   learn                   mastery and drill results only ever improve
 *   ach                     the earliest unlock time
 *   saves                   the most recently played position wins; a save is dropped once
 *                           its puzzle is solved anywhere; at most MAX_SAVES are kept
 */
import type { LessonProgress, SaveSlot, SolveRecord } from './store';

export interface ProgressData {
  solves: Record<string, SolveRecord>;
  daily: Record<string, Record<string, SolveRecord>>;
  archive: Record<string, Record<string, SolveRecord>>;
  learn: Record<string, LessonProgress>;
  ach: Record<string, number>;
  saves: Record<string, SaveSlot>;
}

export const MAX_SAVES = 30;
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

const isRecord = (r: unknown): r is SolveRecord => obj(r) && num(r.time) && num(r.stars) && num(r.hints) && num(r.mistakes) && num(r.level);
const better = (a: SolveRecord | undefined, b: SolveRecord | undefined) => {
  if (!a) return b; if (!b) return a;
  if (a.stars !== b.stars) return a.stars > b.stars ? a : b;
  return a.time <= b.time ? a : b;
};

function mergeLesson(a: LessonProgress | undefined, b: LessonProgress | undefined): LessonProgress | undefined {
  if (!a) return b; if (!b) return a;
  const drills: LessonProgress['drills'] = { ...a.drills };
  for (const [k, r] of Object.entries(b.drills ?? {})) {
    const o = drills[+k];
    const score = (x?: { ok: boolean; shown: boolean; mistakes: number }) => (!x ? -1 : x.ok && !x.shown ? 1000 - x.mistakes : x.ok ? 1 : 0);
    if (score(r) > score(o)) drills[+k] = r;
  }
  return { watched: a.watched || b.watched, mastered: a.mastered || b.mastered, drills, at: Math.max(a.at ?? 0, b.at ?? 0) };
}

/** True when a save's puzzle has been solved in `p` (so the save is stale everywhere). */
function saveIsDone(key: string, p: ProgressData) {
  const [game, mode, id] = key.split(':');
  if (mode === 'classic') return !!p.solves[`${game}:${id}`];
  if (mode === 'archive') return !!p.archive[id]?.[game];
  if (mode === 'daily') return !!p.solves[`${game}:${id}`];
  return false;
}

export function mergeProgress(a: Partial<ProgressData>, b: Partial<ProgressData>): ProgressData {
  const out: ProgressData = { solves: {}, daily: {}, archive: {}, learn: {}, ach: {}, saves: {} };
  for (const src of [a, b]) {
    for (const [k, r] of Object.entries(src.solves ?? {})) if (isRecord(r)) out.solves[k] = better(out.solves[k], r)!;
    for (const bucket of ['daily', 'archive'] as const) for (const [day, games] of Object.entries(src[bucket] ?? {})) {
      if (!obj(games)) continue;
      for (const [g, r] of Object.entries(games)) {
        if (!isRecord(r)) continue;
        out[bucket][day] = out[bucket][day] ?? {};
        out[bucket][day][g] = better(out[bucket][day][g], r)!;
      }
    }
    for (const [k, l] of Object.entries(src.learn ?? {})) if (obj(l)) out.learn[k] = mergeLesson(out.learn[k], l as LessonProgress)!;
    for (const [k, t] of Object.entries(src.ach ?? {})) if (num(t)) out.ach[k] = Math.min(out.ach[k] ?? Infinity, t as number);
    for (const [k, s] of Object.entries(src.saves ?? {})) {
      if (!obj(s) || !num(s.updated) || !num(s.elapsed)) continue;
      const o = out.saves[k];
      if (!o || (s.updated as number) > o.updated) out.saves[k] = s as unknown as SaveSlot;
    }
  }
  for (const k of Object.keys(out.saves)) if (saveIsDone(k, out)) delete out.saves[k];
  const keep = Object.entries(out.saves).sort((x, y) => y[1].updated - x[1].updated).slice(0, MAX_SAVES);
  out.saves = Object.fromEntries(keep);
  return out;
}

/** A cheap fingerprint, to skip syncing when nothing changed. */
export function fingerprint(p: Partial<ProgressData>): string {
  const s = JSON.stringify(p);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
}
