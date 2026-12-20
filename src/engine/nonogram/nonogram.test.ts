import { describe, it, expect } from 'vitest';
import { makeRng } from '../rng';
import { generateNonogram, nonogramHint, nonogramLogicSolve, overlapLine, solveLine } from './nonogram';

describe('nonogram', () => {
  it('line solver handles textbook cases', () => {
    expect(solveLine([3], [0, 0, 0, 0, 0])).toEqual([0, 0, 1, 0, 0]);
    expect(solveLine([5], [0, 0, 0, 0, 0])).toEqual([1, 1, 1, 1, 1]);
    expect(solveLine([1, 1], [1, 0, 0, 0])).toEqual([1, 2, 0, 0]);
    expect(solveLine([], [0, 0, 0])).toEqual([2, 2, 2]);
    expect(solveLine([2], [1, 2, 0])).toBeNull(); // contradiction
    expect(overlapLine([4, 1], [0, 0, 0, 0, 0, 0, 0])).toEqual([0, 1, 1, 1, 0, 0, 0]);
  });
  it('generated puzzles solve by logic to their picture', () => {
    for (const level of [1, 2] as const) {
      const rng = makeRng('nt' + level);
      let r = null;
      for (let i = 0; i < 300 && !r; i++) r = generateNonogram(rng, level);
      expect(r).not.toBeNull();
      expect(nonogramLogicSolve(r!.puzzle).solved).toBe(true);
    }
  });
  it('hints are sound and finish the picture', () => {
    const rng = makeRng('nhint');
    let r = null;
    while (!r) r = generateNonogram(rng, 2);
    const p = r.puzzle;
    const marks = new Array(p.w * p.h).fill(0);
    for (let k = 0; k < 400 && marks.some((m, i) => (m === 1) !== (p.solution[i] === '1')); k++) {
      const h = nonogramHint(p, marks);
      expect(h.technique).not.toBe('Check your work');
      for (const [c, v] of h.move.set) {
        expect(v === 1).toBe(p.solution[c] === '1');
        marks[c] = v;
      }
    }
    expect(marks.every((m, i) => (m === 1) === (p.solution[i] === '1'))).toBe(true);
  });
});
