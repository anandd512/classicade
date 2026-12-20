import { describe, it, expect } from 'vitest';
import { bruteSolve, parseGrid, logicSolve, gradePuzzle, generatePuzzle, sudokuHint } from './sudoku';
import { makeRng } from '../rng';

const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
// A known X-Wing/hard-ish puzzle and a famous extreme puzzle
const HARD = '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..';

describe('sudoku', () => {
  it('solves uniquely', () => {
    const r = bruteSolve(parseGrid(EASY));
    expect(r.count).toBe(1);
  });
  it('grades an easy puzzle low', () => {
    const g = gradePuzzle(parseGrid(EASY))!;
    expect(g.level).toBeLessThanOrEqual(2);
  });
  it('logic solver handles or rejects extreme puzzles without crashing', () => {
    const r = logicSolve(parseGrid(HARD));
    expect(typeof r.solved).toBe('boolean');
  });
  it('hint gives a correct move', () => {
    const p = parseGrid(EASY);
    const sol = bruteSolve(p).solution!;
    const h = sudokuHint(p, sol);
    expect(sol[h.move.cell]).toBe(h.move.digit);
  });
  it('flags mistakes first', () => {
    const p = parseGrid(EASY);
    const sol = bruteSolve(p).solution!;
    const idx = p.findIndex(v => !v);
    p[idx] = (sol[idx] % 9) + 1;
    expect(sudokuHint(p, sol).technique).toBe('Check your work');
  });
  it('generates each level', () => {
    for (const level of [1, 2, 3] as const) {
      const rng = makeRng('t' + level);
      let got = null;
      for (let i = 0; i < 60 && !got; i++) got = generatePuzzle(rng, level);
      expect(got?.grade.level).toBe(level);
    }
  }, 60000);
});
