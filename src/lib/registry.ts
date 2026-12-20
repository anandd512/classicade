import type { Level } from '../engine/types';

export type GameId = 'sudoku' | 'kakuro' | 'nonogram' | 'crowns' | 'crossword' | 'minesweeper';

export interface GameMeta {
  id: GameId;
  name: string;
  tagline: string;
  color: string;
  available: boolean;
  phase?: string;
  rules: string[];
  /** What a player will meet at each level: written by the "puzzlemaster". */
  levels: Record<Level, string>;
  dailyMaxLevel?: Level;
}

export const GAMES: GameMeta[] = [
  {
    id: 'sudoku', name: 'Sudoku', color: 'var(--c-sudoku)', available: true,
    tagline: 'Nine digits, eighty-one cells, one elegant answer.',
    rules: ['Fill every row with 1–9.', 'Fill every column with 1–9.', 'Fill every 3×3 box with 1–9.'],
    levels: {
      1: 'Hidden singles. 36+ givens.',
      2: 'Naked singles, sparser grids.',
      3: 'Locked candidates, pairs and triples.',
      4: 'X-Wing, XY-Wing, Swordfish, colouring.',
      5: 'Forcing chains. Minimal clues.',
    },
  },
  {
    id: 'crowns', name: 'Crowns', color: 'var(--c-crowns)', available: true,
    tagline: 'One crown per row, column and colour. No two may touch.',
    rules: ['Exactly one crown in every row and every column.', 'Exactly one crown in every colour region.', 'Crowns never touch, not even diagonally.'],
    levels: {
      1: '5×5–6×6. Last-cell logic.',
      2: '7×7. Claims and overreach.',
      3: '8×8. Overreach everywhere.',
      4: '9×9. Pair and triple locks.',
      5: '10×10–11×11. Deep locks and what-ifs.',
    },
  },
  {
    id: 'minesweeper', name: 'Minesweeper', color: 'var(--c-minesweeper)', available: true, dailyMaxLevel: 4,
    tagline: 'Pure logic, zero guessing. Every board is provably fair.',
    rules: ['Numbers count the mines in the 8 surrounding cells.', 'Flag every mine, open every safe cell.', 'Every board is solvable without a single guess.'],
    levels: {
      1: '9×9, 10 mines. Count and clear.',
      2: '12×12, 22 mines. First patterns.',
      3: '16×16, 40 mines. 1-2 and 1-1 patterns.',
      4: '30×16, 99 mines. Patterns plus mine counting.',
      5: '30×20, 130 mines. Frontier logic, endgame counting.',
    },
  },
  {
    id: 'kakuro', name: 'Kakuro', color: 'var(--c-kakuro)', available: false, phase: 'Phase 2',
    tagline: 'A crossword made of sums. Arithmetic meets deduction.',
    rules: ['Each run adds up to its clue.', 'No digit repeats within a run.', 'Digits 1–9 only.'],
    levels: { 1: '', 2: '', 3: '', 4: '', 5: '' },
  },
  {
    id: 'nonogram', name: 'Nonogram', color: 'var(--c-nonogram)', available: false, phase: 'Phase 2',
    tagline: 'Paint by logic and reveal a hidden picture.',
    rules: ['Numbers give runs of filled cells.', 'Runs appear in order, separated by gaps.'],
    levels: { 1: '', 2: '', 3: '', 4: '', 5: '' },
  },
  {
    id: 'crossword', name: 'Crossword', color: 'var(--c-crossword)', available: false, phase: 'Phase 3',
    tagline: 'Hand-crafted minis and full-size grids with fair clues.',
    rules: ['Fill the grid from the clues.'],
    levels: { 1: '', 2: '', 3: '', 4: '', 5: '' },
  },
];

export const gameById = (id: string) => GAMES.find(g => g.id === id);
