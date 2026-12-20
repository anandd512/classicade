/**
 * Shared by browser and server: is a submitted board a correct solve, and how far along
 * is a board in progress (for the duel opponent's "ghost").
 *
 * Ghosts are deliberately lossy. They show *how much* a player has done and roughly
 * *where*, never information that would help the opponent solve their own board.
 */
import { parseGrid } from './sudoku/sudoku';
import { computeNumbers } from './minesweeper/minesweeper';
import type { MinesPuzzle } from './minesweeper/minesweeper';
import type { KakuroPuzzle } from './kakuro/kakuro';
import type { NonogramPuzzle } from './nonogram/nonogram';

export type PlayableGame = 'sudoku' | 'crowns' | 'minesweeper' | 'kakuro' | 'nonogram';

export interface SudokuBank { givens: string; solution: string }
export interface CrownsBank { n: number; regions: string; solution: number[] }

const isIntArray = (v: unknown, len: number): v is number[] =>
  Array.isArray(v) && v.length === len && v.every(x => Number.isInteger(x));

/** True only for a fully, correctly solved board. Defensive: `state` is untrusted input. */
export function isSolved(game: PlayableGame, puzzle: unknown, state: unknown): boolean {
  const s = state as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return false;
  if (game === 'sudoku') {
    const p = puzzle as SudokuBank;
    const sol = parseGrid(p.solution);
    return isIntArray(s.values, 81) && s.values.every((v, i) => v === sol[i]);
  }
  if (game === 'crowns') {
    const p = puzzle as CrownsBank;
    if (!isIntArray(s.marks, p.n * p.n)) return false;
    const crowns = s.marks.flatMap((m, i) => (m === 2 ? [i] : []));
    return crowns.length === p.n && p.solution.every((c, r) => s.marks && (s.marks as number[])[r * p.n + c] === 2);
  }
  if (game === 'kakuro') {
    const p = puzzle as KakuroPuzzle;
    if (!isIntArray(s.values, p.w * p.h)) return false;
    return Array.from(p.grid).every((ch, i) => ch !== '.' || (s.values as number[])[i] === +p.solution[i]);
  }
  if (game === 'nonogram') {
    const p = puzzle as NonogramPuzzle;
    if (!isIntArray(s.marks, p.w * p.h)) return false;
    return Array.from(p.solution).every((ch, i) => ((s.marks as number[])[i] === 1) === (ch === '1'));
  }
  if (game === 'minesweeper') {
    const p = puzzle as MinesPuzzle;
    const total = p.w * p.h;
    if (!isIntArray(s.open, total)) return false;
    const nums = computeNumbers(p);
    for (let i = 0; i < total; i++) {
      const open = (s.open as number[])[i] === 1;
      if (nums[i] < 0 ? open : !open) return false;
    }
    return true;
  }
  return false;
}

export interface Ghost { progress: number; cols: number; rows: number; cells: number[] }

/** How far along a board is, plus a coarse picture of where the work has been done. */
export function ghostOf(game: PlayableGame, puzzle: unknown, state: unknown): Ghost {
  const s = (state ?? {}) as Record<string, number[]>;
  if (game === 'sudoku') {
    const g = parseGrid((puzzle as SudokuBank).givens);
    const vals = s.values ?? g;
    const empties = g.filter(v => !v).length || 1;
    const cells = g.map((v, i) => (v ? 0.25 : vals[i] ? 1 : 0));
    const filled = g.reduce((a, v, i) => a + (!v && vals[i] ? 1 : 0), 0);
    return { progress: filled / empties, cols: 9, rows: 9, cells };
  }
  if (game === 'crowns') {
    const { n } = puzzle as CrownsBank;
    const marks = s.marks ?? [];
    // One strip per row: lit once that row holds a crown. Positions are never shared.
    const cells: number[] = Array.from({ length: n }, (_, r) => (marks.slice(r * n, r * n + n).includes(2) ? 1 : 0));
    return { progress: cells.reduce((a, b) => a + b, 0) / n, cols: 1, rows: n, cells };
  }
  if (game === 'kakuro') {
    const p = puzzle as KakuroPuzzle;
    const vals = s.values ?? [];
    // Which white cells hold a digit (never which digit); blocks show faintly for shape.
    const cells = Array.from(p.grid, (ch, i) => (ch !== '.' ? 0.15 : vals[i] ? 1 : 0));
    const whites = Array.from(p.grid).filter(ch => ch === '.').length || 1;
    return { progress: Array.from(p.grid).filter((ch, i) => ch === '.' && vals[i]).length / whites, cols: p.w, rows: p.h, cells };
  }
  if (game === 'nonogram') {
    const p = puzzle as NonogramPuzzle;
    const marks = s.marks ?? [];
    // Per-row share of that row's filled cells: the row totals are public (the clues), positions are not.
    const cells: number[] = [];
    let done = 0, total = 0;
    for (let r = 0; r < p.h; r++) {
      const target = p.solution.slice(r * p.w, r * p.w + p.w).split('').filter(ch => ch === '1').length;
      const filled = marks.slice(r * p.w, r * p.w + p.w).filter(m => m === 1).length;
      cells.push(target ? Math.min(1, filled / target) : 1);
      done += Math.min(filled, target); total += target;
    }
    return { progress: total ? done / total : 0, cols: 1, rows: p.h, cells };
  }
  const p = puzzle as MinesPuzzle;
  const open = s.open ?? [];
  const safe = p.w * p.h - p.mines.length;
  const B = 3; // 3×3 blocks, so exact safe cells never leak to the opponent
  const cols = Math.ceil(p.w / B), rows = Math.ceil(p.h / B);
  const cells = new Array(cols * rows).fill(0);
  const sizes = new Array(cols * rows).fill(0);
  for (let i = 0; i < p.w * p.h; i++) {
    const b = Math.floor(Math.floor(i / p.w) / B) * cols + Math.floor((i % p.w) / B);
    sizes[b]++;
    if (open[i]) cells[b]++;
  }
  const opened = open.reduce((a: number, b: number) => a + (b ? 1 : 0), 0);
  return { progress: opened / safe, cols, rows, cells: cells.map((c, b) => Math.round((c / sizes[b]) * 4) / 4) };
}
