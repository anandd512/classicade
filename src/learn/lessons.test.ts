import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { allLessons } from '../lib/course';
import { framesFor, isCrownsLastCell, isKakuroPlacement, isSudokuSingle, kakuroValues, splitPositions, type CrownsPos, type KakuroPos, type LessonData, type MinesPos, type NonogramPos, type SudokuPos } from './lessons';

const load = (g: string) => JSON.parse(readFileSync(`public/bank/lessons-${g}.json`, 'utf8')) as Record<string, LessonData>;

describe('practice lessons', () => {
  /** Techniques too rare in real puzzles to harvest a full set of drills. */
  const RARE = new Set(['Hidden Quad']);
  for (const game of ['sudoku', 'crowns', 'minesweeper', 'kakuro', 'nonogram'] as const) {
    const data = load(game);
    it(`${game}: every lesson has a demonstration, and drills when the technique isn't vanishingly rare`, () => {
      for (const l of allLessons(game)) {
        const { demos, drills } = splitPositions(data[l.technique]?.positions ?? []);
        expect(demos.length, l.technique).toBeGreaterThan(0);
        if (!RARE.has(l.technique)) expect(drills.length, `${game} ${l.technique}`).toBeGreaterThanOrEqual(3);
      }
    });
    it(`${game}: every stored answer is accepted and sound`, () => {
      for (const l of allLessons(game)) {
        for (const pos of data[l.technique]?.positions ?? []) {
          expect(pos.step.technique).toBe(l.technique);
          const frames = framesFor(game, l, pos);
          expect(frames.at(-1)!.applied).toBe(true);
          if (game === 'sudoku') {
            const p = pos as SudokuPos;
            if (l.task === 'place') expect(isSudokuSingle(l.technique, p, p.step.place![0], p.step.place![1])).toBe(true);
            // never eliminate the true digit
            for (const [c, d] of p.step.elims ?? []) expect(+p.solution[c]).not.toBe(d);
          } else if (game === 'crowns') {
            const p = pos as CrownsPos;
            if (l.task === 'place') expect(isCrownsLastCell(p, p.step.place!)).toBe(true);
            else expect(p.step.elims!.length).toBeGreaterThan(0);
          } else if (game === 'kakuro') {
            const p = pos as KakuroPos;
            if (l.task === 'place') expect(isKakuroPlacement(p, p.step.place![0], p.step.place![1])).toBe(true);
            for (const [c, d] of p.step.elims ?? []) expect(+p.solution[c]).not.toBe(d);
            expect(kakuroValues(p).length).toBe(p.w * p.h);
          } else if (game === 'nonogram') {
            const p = pos as NonogramPos;
            for (const [c, v] of p.step.set) expect(v === 1).toBe(p.solution[c] === '1');
          } else {
            const p = pos as MinesPos;
            const mines = new Set(p.mines);
            for (const c of p.step.safe) expect(mines.has(c)).toBe(false);
            for (const c of p.step.mines) expect(mines.has(c)).toBe(true);
          }
        }
      }
    });
  }
});
