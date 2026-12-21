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
import { hardModeProblem, scoreGuess, type HunchPuzzle } from './hunch/hunch';
import { oneApart, type MorphPuzzle } from './morph/morph';
import type { CrosswordPuzzle } from './crossword/crossword';
import { replay as replayTiles, type TilesPuzzle } from './tiles/tiles';

/** Word games check typed words against the dictionary when one is available (the server). */
export interface WordCheck { isWord: (w: string) => boolean }

export type PlayableGame = 'sudoku' | 'crowns' | 'minesweeper' | 'kakuro' | 'nonogram' | 'hunch' | 'morph' | 'crossword' | 'tiles';

export interface SudokuBank { givens: string; solution: string }
export interface CrownsBank { n: number; regions: string; solution: number[] }

const isIntArray = (v: unknown, len: number): v is number[] =>
  Array.isArray(v) && v.length === len && v.every(x => Number.isInteger(x));

/** True only for a fully, correctly solved board. Defensive: `state` is untrusted input. */
export function isSolved(game: PlayableGame, puzzle: unknown, state: unknown, words?: WordCheck): boolean {
  const s = state as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return false;
  const strings = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every(x => typeof x === 'string' && /^[a-z]{2,15}$/.test(x));
  if (game === 'hunch') {
    const p = puzzle as HunchPuzzle;
    if (!strings(s.guesses, p.maxGuesses) || !s.guesses.length) return false;
    const gs = s.guesses as string[];
    if (gs[gs.length - 1] !== p.answer || gs.some(g => g.length !== p.length || (words && g !== p.answer && !words.isWord(g)))) return false;
    if (p.hard) for (let k = 1; k < gs.length; k++) {
      const turns = gs.slice(0, k).map(g => ({ guess: g, marks: scoreGuess(g, p.answer) }));
      if (hardModeProblem(gs[k], turns)) return false;
    }
    return true;
  }
  if (game === 'morph') {
    const p = puzzle as MorphPuzzle;
    if (!strings(s.steps, 60) || !s.steps.length) return false;
    let prev = p.start;
    for (const w of s.steps as string[]) {
      if (!oneApart(prev, w) || (words && w !== p.end && !words.isWord(w))) return false;
      prev = w;
    }
    return prev === p.end;
  }
  if (game === 'tiles') {
    // Every move is replayed: tiles must come from the rack the bag dealt, and every word must be real.
    const p = puzzle as TilesPuzzle;
    const st = replayTiles(p, s.moves, w => (words ? words.isWord(w) : true));
    return !!st && st.total >= p.target;
  }
  if (game === 'crossword') {
    const p = puzzle as CrosswordPuzzle;
    const L = s.letters;
    if (!Array.isArray(L) || L.length !== p.w * p.h) return false;
    return Array.from(p.solution).every((ch, i) => ch === '#' || L[i] === ch);
  }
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
  if (game === 'hunch') {
    const p = puzzle as HunchPuzzle;
    const gs = ((state ?? {}) as { guesses?: string[] }).guesses ?? [];
    // The colour pattern of each guess, never the letters.
    const cells: number[] = [];
    for (let r = 0; r < p.maxGuesses; r++) {
      const g = gs[r];
      const marks = g ? scoreGuess(g, p.answer) : null;
      for (let i = 0; i < p.length; i++) cells.push(!marks ? 0 : marks[i] === 2 ? 1 : marks[i] === 1 ? 0.5 : 0.12);
    }
    const best = gs.reduce((a, g) => Math.max(a, scoreGuess(g, p.answer).filter(m => m === 2).length), 0);
    return { progress: best / p.length, cols: p.length, rows: p.maxGuesses, cells };
  }
  if (game === 'morph') {
    const p = puzzle as MorphPuzzle;
    const steps = ((state ?? {}) as { steps?: string[] }).steps ?? [];
    const cur = steps.length ? steps[steps.length - 1] : p.start;
    const match = [...cur].filter((c, i) => c === p.end[i]).length;
    const rows = Math.max(p.par, steps.length);
    const cells: number[] = [];
    for (let r = 0; r < rows; r++) for (let i = 0; i < p.end.length; i++) cells.push(steps[r] ? (steps[r][i] === p.end[i] ? 1 : 0.3) : 0);
    return { progress: cur === p.end ? 1 : Math.min(0.95, match / p.end.length), cols: p.end.length, rows, cells };
  }
  if (game === 'tiles') {
    // Score per turn against the pace the target needs; never the board or the rack.
    const p = puzzle as TilesPuzzle;
    const st = replayTiles(p, ((state ?? {}) as { moves?: unknown }).moves ?? [], () => true);
    const pace = p.target / p.turns;
    const cells = Array.from({ length: p.turns }, (_, i) => (st && i < st.scores.length ? Math.max(0.15, Math.min(1, st.scores[i] / pace)) : 0));
    return { progress: st ? Math.min(1, st.total / p.target) : 0, cols: p.turns, rows: 1, cells };
  }
  if (game === 'crossword') {
    const p = puzzle as CrosswordPuzzle;
    const L = ((state ?? {}) as { letters?: string[] }).letters ?? [];
    // Which squares hold a letter (never which letter); blocks show faintly for shape.
    const cells = Array.from(p.grid, (ch, i) => (ch === '#' ? 0.15 : L[i] ? 1 : 0));
    const whites = Array.from(p.grid).filter(ch => ch !== '#').length || 1;
    return { progress: Array.from(p.grid).filter((ch, i) => ch !== '#' && L[i]).length / whites, cols: p.w, rows: p.h, cells };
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

// ---------------------------------------------------------------- fair play
/**
 * The fewest inputs a person needs to reach this solved state (deliberately lenient: hints,
 * drags and cascades all count as inputs on the client).
 */
export function minInputs(game: PlayableGame, puzzle: unknown, state: unknown): number {
  const s = (state ?? {}) as Record<string, unknown>;
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  switch (game) {
    case 'sudoku': return parseGrid((puzzle as SudokuBank).givens).filter(v => !v).length;
    case 'crowns': return (puzzle as CrownsBank).n;
    case 'kakuro': return Array.from((puzzle as KakuroPuzzle).grid).filter(ch => ch === '.').length;
    case 'nonogram': return Math.ceil(Array.from((puzzle as NonogramPuzzle).solution).filter(ch => ch === '1').length / 10);
    case 'hunch': return len(s.guesses);
    case 'morph': return len(s.steps);
    case 'tiles': return len(s.moves);
    case 'crossword': return Math.ceil(Array.from((puzzle as CrosswordPuzzle).grid).filter(ch => ch !== '#').length * 0.6);
    default: return 1;
  }
}

/** Games where a player types one input at a time (drags and cascades excluded). */
const STEPPED: PlayableGame[] = ['sudoku', 'kakuro', 'crossword', 'hunch', 'morph'];

/** Does a client's move trace (ms offsets of each input) look like a person playing? */
export function plausibleTrace(game: PlayableGame, puzzle: unknown, state: unknown, trace: unknown[] | null, time: number): boolean {
  if (!trace) return false;
  if (!trace.every(t => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= time + 5000)) return false;
  const ts = trace as number[];
  for (let i = 1; i < ts.length; i++) if (ts[i] < ts[i - 1]) return false;
  if (ts.length < minInputs(game, puzzle, state)) return false;
  if (STEPPED.includes(game) && ts.length > 10) {
    const gaps = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b);
    if (gaps[Math.floor(gaps.length / 2)] < 50) return false; // sustained 20+ inputs a second
  }
  return true;
}
