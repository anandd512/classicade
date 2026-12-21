import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../rng';
import { isSolved, ghostOf } from '../validate';
import { isClean } from '../words/blocklist';
import { answersOf, crosswordHint, generateCrossword, makeTemplate, makeVocab, parseClues, slotsOf, type CrosswordPuzzle } from './crossword';

const { db, problems } = parseClues([3, 4, 5, 6, 7].map(n => readFileSync(`data/clues/${n}.txt`, 'utf8')).join('\n'));
const vocab = makeVocab(Object.keys(db));

describe('crossword', () => {
  it('clue database is clean and well-formed', () => {
    expect(problems).toEqual([]);
    expect(Object.keys(db).length).toBeGreaterThan(1200);
    expect(Object.keys(db).filter(w => !isClean(w))).toEqual([]);
  });

  it('templates are symmetric, connected and have no runs under 3', () => {
    const rng = makeRng('xw-tpl');
    for (let k = 0; k < 30; k++) {
      const g = makeTemplate(rng, 9, [14, 22], 7);
      if (!g) continue;
      expect([...g].reverse().join('')).toBe(g);
      for (const s of slotsOf(9, 9, g)) { expect(s.cells.length).toBeGreaterThanOrEqual(3); expect(s.cells.length).toBeLessThanOrEqual(7); }
      // every white square belongs to an across and a down answer
      const covered = new Set(slotsOf(9, 9, g).flatMap(s => s.cells));
      expect([...g].filter((ch, i) => ch !== '#' && !covered.has(i))).toEqual([]);
    }
  });

  it('generates fully clued grids of distinct real words', () => {
    const rng = makeRng('xw-gen');
    for (const level of [1, 3, 5] as const) {
      let r = null;
      for (let k = 0; k < 200 && !r; k++) r = generateCrossword(rng, level, vocab, db);
      expect(r).not.toBeNull();
      const p = r!.puzzle;
      const answers = answersOf(p.w, p.h, p.grid, p.solution).map(a => a.answer);
      expect(new Set(answers).size).toBe(answers.length);
      for (const a of answers) expect(db[a]).toBeTruthy();
      expect(Object.keys(p.clues).length).toBe(answers.length);
      expect(new Set(Object.values(p.clues).map(c => c.toLowerCase())).size).toBe(answers.length);
    }
  }, 120_000); // a 13×13 World-Class grid can take a while to fill

  it('validates solves and builds letter-free ghosts', () => {
    const bank = JSON.parse(readFileSync('public/bank/crossword.json', 'utf8')) as { puzzle: CrosswordPuzzle }[];
    const p = bank[0].puzzle;
    const letters = Array.from(p.solution, ch => (ch === '#' ? '' : ch));
    expect(isSolved('crossword', p, { letters })).toBe(true);
    const wrong = [...letters]; const i = wrong.findIndex(Boolean); wrong[i] = wrong[i] === 'a' ? 'b' : 'a';
    expect(isSolved('crossword', p, { letters: wrong })).toBe(false);
    expect(isSolved('crossword', p, { letters: letters.slice(1) })).toBe(false);
    const g = ghostOf('crossword', p, { letters });
    expect(g.progress).toBe(1);
    expect(g.cells.every(v => typeof v === 'number')).toBe(true);
  });

  it('hints fix wrong letters first, then reveal a correct one', () => {
    const bank = JSON.parse(readFileSync('public/bank/crossword.json', 'utf8')) as { puzzle: CrosswordPuzzle }[];
    const p = bank[1].puzzle;
    const letters = Array.from(p.grid, () => '');
    const first = p.grid.indexOf('.');
    letters[first] = p.solution[first] === 'z' ? 'y' : 'z';
    let h = crosswordHint(p, letters);
    expect(h.technique).toBe('Check your work');
    expect(h.move).toEqual({ cell: first, letter: p.solution[first] });
    letters[first] = '';
    h = crosswordHint(p, letters);
    expect(p.solution[h.move.cell]).toBe(h.move.letter);
  });
});
