import { describe, it, expect } from 'vitest';
import { makeRng } from '../rng';
import { generateMines, minesLogicSolve, newMState, floodReveal, nextMStep, applyMStep } from './minesweeper';

describe('minesweeper', () => {
  it('generated boards are solvable without guessing', () => {
    for (const level of [1, 2, 3] as const) {
      const rng = makeRng('mt' + level);
      let r = null;
      for (let i = 0; i < 200 && !r; i++) r = generateMines(rng, level);
      expect(r).not.toBeNull();
      expect(minesLogicSolve(r!.puzzle).solved).toBe(true);
      expect(r!.puzzle.mines).not.toContain(r!.puzzle.start);
    }
  });
  it('every deduction is sound', () => {
    const rng = makeRng('sound');
    let r = null;
    while (!r) r = generateMines(rng, 3);
    const mines = new Set(r.puzzle.mines);
    const s = newMState(r.puzzle);
    floodReveal(s, r.puzzle.start);
    for (let st = nextMStep(s); st; st = nextMStep(s)) {
      for (const c of st.safe) expect(mines.has(c)).toBe(false);
      for (const c of st.mines) expect(mines.has(c)).toBe(true);
      applyMStep(s, st);
    }
  });
});
