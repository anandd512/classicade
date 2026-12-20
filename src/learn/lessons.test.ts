import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { allLessons } from '../lib/course';
import { framesFor, isCrownsLastCell, isSudokuSingle, splitPositions, type CrownsPos, type LessonData, type MinesPos, type SudokuPos } from './lessons';

const load = (g: string) => JSON.parse(readFileSync(`public/bank/lessons-${g}.json`, 'utf8')) as Record<string, LessonData>;

describe('practice lessons', () => {
  for (const game of ['sudoku', 'crowns', 'minesweeper'] as const) {
    const data = load(game);
    it(`${game}: every lesson has a demonstration, and drills when the technique isn't vanishingly rare`, () => {
      for (const l of allLessons(game)) {
        const { demos, drills } = splitPositions(data[l.technique]?.positions ?? []);
        expect(demos.length, l.technique).toBeGreaterThan(0);
        if (l.technique !== 'Hidden Quad') expect(drills.length, l.technique).toBeGreaterThanOrEqual(3);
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
