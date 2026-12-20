import { describe, it, expect } from 'vitest';
import { makeRng } from '../rng';
import { generateCrowns, countSolutions, crownsHint, crownsLogicSolve } from './crowns';

describe('crowns', () => {
  it('generates unique, logic-solvable puzzles at every level', () => {
    for (const level of [1, 2, 3, 4] as const) {
      const rng = makeRng('ct' + level);
      let r = null;
      for (let i = 0; i < 300 && !r; i++) r = generateCrowns(rng, level);
      expect(r).not.toBeNull();
      expect(countSolutions(r!.puzzle.n, r!.puzzle.regions).count).toBe(1);
      expect(crownsLogicSolve(r!.puzzle).solved).toBe(true);
    }
  });
  it('hints are always consistent with the solution', () => {
    const rng = makeRng('hint');
    let r = null;
    while (!r) r = generateCrowns(rng, 3);
    const { n, solution } = r.puzzle;
    const marks = new Array(n * n).fill(0);
    for (let k = 0; k < 200; k++) {
      if (solution.every((c, row) => marks[row * n + c] === 2)) break;
      const h = crownsHint(r.puzzle, marks);
      if (h.move.crown !== undefined) { expect(solution[Math.floor(h.move.crown / n)]).toBe(h.move.crown % n); marks[h.move.crown] = 2; }
      for (const x of h.move.cross) { expect(solution[Math.floor(x / n)]).not.toBe(x % n); marks[x] = 1; }
    }
    expect(solution.every((c, row) => marks[row * n + c] === 2)).toBe(true);
  });
});
