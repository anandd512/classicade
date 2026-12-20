import { describe, it, expect } from 'vitest';
import { makeRng } from '../rng';
import { countKakuro, generateKakuro, kakuroGeometry, kakuroHint, kakuroLogicSolve } from './kakuro';

describe('kakuro', () => {
  const gen = (level: 1 | 2, seed: string) => {
    const rng = makeRng(seed);
    for (let i = 0; i < 400; i++) { const r = generateKakuro(rng, level); if (r) return r; }
    throw new Error('no puzzle');
  };
  it('generates unique, logic-solvable puzzles whose sums match the solution', () => {
    for (const level of [1, 2] as const) {
      const { puzzle } = gen(level, 'kt' + level);
      expect(countKakuro(puzzle, 2).count).toBe(1);
      expect(kakuroLogicSolve(puzzle).solved).toBe(true);
      for (const run of kakuroGeometry(puzzle).runs) {
        expect(run.cells.reduce((a, c) => a + +puzzle.solution[c], 0)).toBe(run.sum);
        expect(new Set(run.cells.map(c => puzzle.solution[c])).size).toBe(run.cells.length);
      }
    }
  });
  it('hints always agree with the solution and finish the puzzle', () => {
    const { puzzle } = gen(2, 'khint');
    const vals = new Array(puzzle.w * puzzle.h).fill(0);
    const whites = kakuroGeometry(puzzle).whites;
    for (let k = 0; k < 200 && whites.some(c => !vals[c]); k++) {
      const h = kakuroHint(puzzle, vals);
      expect(h.move.digit).toBe(+puzzle.solution[h.move.cell]);
      vals[h.move.cell] = h.move.digit;
    }
    expect(whites.every(c => vals[c] === +puzzle.solution[c])).toBe(true);
  });
  it('flags a wrong digit before anything else', () => {
    const { puzzle } = gen(1, 'kwrong');
    const vals = new Array(puzzle.w * puzzle.h).fill(0);
    const c = kakuroGeometry(puzzle).whites[0];
    vals[c] = (+puzzle.solution[c] % 9) + 1;
    expect(kakuroHint(puzzle, vals).technique).toBe('Check your work');
  });
});
