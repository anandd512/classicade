import { describe, expect, it } from 'vitest';
import { MAX_SAVES, mergeProgress } from './progressMerge';

const rec = (time: number, stars = 3) => ({ time, stars, hints: 0, mistakes: 0, at: 1, level: 1 as const, mode: 'classic' as const });
const save = (updated: number) => ({ state: {}, elapsed: 1000, hints: 0, mistakes: 0, updated });

describe('progress merge', () => {
  it('keeps the better solve from either device, in either order', () => {
    const a = { solves: { 'sudoku:s1-001': rec(90_000, 2), 'sudoku:s1-002': rec(50_000) } };
    const b = { solves: { 'sudoku:s1-001': rec(120_000, 3), 'crowns:c1-001': rec(30_000) } };
    const ab = mergeProgress(a, b), ba = mergeProgress(b, a);
    expect(ab).toEqual(ba);
    expect(ab.solves['sudoku:s1-001'].stars).toBe(3);
    expect(Object.keys(ab.solves)).toHaveLength(3);
  });
  it('only ever improves lessons and keeps the first unlock time', () => {
    const a = { learn: { 'sudoku:X-Wing': { watched: true, mastered: false, drills: { 0: { ok: true, mistakes: 1, shown: false } }, at: 5 } }, ach: { first: 10 } };
    const b = { learn: { 'sudoku:X-Wing': { watched: false, mastered: true, drills: { 1: { ok: true, mistakes: 0, shown: false } }, at: 9 } }, ach: { first: 4 } };
    const m = mergeProgress(a, b);
    expect(m.learn['sudoku:X-Wing']).toMatchObject({ watched: true, mastered: true, at: 9 });
    expect(Object.keys(m.learn['sudoku:X-Wing'].drills)).toEqual(['0', '1']);
    expect(m.ach.first).toBe(4);
  });
  it('keeps the latest save, drops saves for solved puzzles, and caps how many are kept', () => {
    const a = { saves: { 'sudoku:classic:s1-003': save(5), 'kakuro:classic:k1-001': save(1) } };
    const b = { saves: { 'sudoku:classic:s1-003': save(9) }, solves: { 'kakuro:k1-001': rec(60_000) } };
    const m = mergeProgress(a, b);
    expect(m.saves['sudoku:classic:s1-003'].updated).toBe(9);
    expect(m.saves['kakuro:classic:k1-001']).toBeUndefined();
    const many = { saves: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`sudoku:classic:s1-${i}`, save(i)])) };
    expect(Object.keys(mergeProgress(many, {}).saves)).toHaveLength(MAX_SAVES);
  });
  it('ignores malformed input', () => {
    const m = mergeProgress({}, { solves: { x: { time: 'no' } as never }, ach: { y: 'bad' as never } });
    expect(m.solves).toEqual({});
    expect(m.ach).toEqual({});
  });
});
