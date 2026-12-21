import { describe, expect, it } from 'vitest';
import { addDays, dateKey } from './daily';
import { getData, perfectDays, streakInfo } from './store';
import { ratingFor, recommendedLevel } from './rating';
import { ACHIEVEMENTS, eventProgress, EVENTS } from './achievements';
import type { SolveRecord } from './store';

type Data = ReturnType<typeof getData>;
const rec = (over: Partial<SolveRecord> = {}): SolveRecord => ({ time: 120_000, stars: 3, hints: 0, mistakes: 0, at: Date.now(), level: 1, mode: 'daily', ...over });
const blank = (): Data => ({ ...structuredClone(getData()), solves: {}, daily: {}, archive: {}, saves: {}, learn: {}, ach: {} });
const today = dateKey();
const withDays = (offsets: number[]) => {
  const d = blank();
  for (const o of offsets) d.daily[addDays(today, -o)] = { sudoku: rec() };
  return d;
};

describe('streaks', () => {
  it('counts consecutive days, today included or not yet played', () => {
    expect(streakInfo(withDays([0, 1, 2])).current).toBe(3);
    expect(streakInfo(withDays([1, 2])).current).toBe(2); // today still open
    expect(streakInfo(withDays([2, 3])).current).toBe(0);
  });
  it('earns a freeze every 7 days and spends it on a missed day', () => {
    // 8 days ago .. 2 days ago played (7 days), yesterday missed, today played.
    const d = withDays([0, 2, 3, 4, 5, 6, 7, 8]);
    const s = streakInfo(d);
    expect(s.frozen).toEqual([addDays(today, -1)]);
    expect(s.current).toBe(8);
    expect(s.freezes).toBe(0);
  });
  it('ends the streak on a miss with no freeze banked', () => {
    expect(streakInfo(withDays([0, 2, 3])).current).toBe(1);
  });
  it('finds perfect days', () => {
    const d = blank();
    d.daily[today] = { sudoku: rec(), crowns: rec() };
    d.daily[addDays(today, -1)] = { sudoku: rec() };
    expect(perfectDays(d, ['sudoku', 'crowns'])).toEqual([today]);
  });
});

describe('skill', () => {
  it('rises with harder, faster solves and recommends a stretch', () => {
    const d = blank();
    for (let i = 0; i < 6; i++) d.solves[`sudoku:s1-${i}`] = rec({ level: 1, time: 90_000, at: i, mode: 'classic' });
    const low = ratingFor(d.solves, 'sudoku').rating;
    for (let i = 0; i < 6; i++) d.solves[`sudoku:s3-${i}`] = rec({ level: 3, time: 400_000, at: 10 + i, mode: 'classic' });
    const high = ratingFor(d.solves, 'sudoku').rating;
    expect(high).toBeGreaterThan(low);
    expect(recommendedLevel(d.solves, 'sudoku').level).toBeGreaterThanOrEqual(3);
    expect(recommendedLevel(blank().solves, 'sudoku')).toEqual({ level: 1, why: 'Start here' });
  });
});

describe('achievements and events', () => {
  it('unlocks from the record', () => {
    const d = blank();
    const first = ACHIEVEMENTS.find(a => a.id === 'first')!;
    expect(first.test(d)).toBe(false);
    d.solves['sudoku:s1-1'] = rec();
    expect(first.test(d)).toBe(true);
  });
  it('counts dailies inside an event window', () => {
    const e = EVENTS[0];
    const d = blank();
    d.daily[e.from] = { sudoku: rec(), crowns: rec() };
    d.daily[addDays(e.from, -1)] = { sudoku: rec() };
    expect(eventProgress(d, e).done).toBe(2);
  });
});
