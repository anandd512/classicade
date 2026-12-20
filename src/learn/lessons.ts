/**
 * Practice positions (harvested by scripts/build-lessons.ts), the scripted frames that make
 * up each "video" demonstration, and drill answer checking.
 */
import { CELL_UNITS, UNITS, popcount } from '../engine/sudoku/sudoku';
import { computeNumbers, type MinesPuzzle } from '../engine/minesweeper/minesweeper';
import { decodeRegions, geometry } from '../engine/crowns/crowns';
import type { CourseGame, Lesson } from '../lib/course';

export interface Highlights { area?: number[]; evidence?: number[]; focus?: number[] }

export interface SudokuPos {
  puzzleId: string; values: string; cand: number[]; solution: string;
  step: { technique: string; text: string; area: number[]; focus: number[]; evidence: number[]; place?: [number, number]; elims?: [number, number][] };
}
export interface CrownsPos {
  puzzleId: string; n: number; regions: string; marks: string;
  step: { technique: string; text: string; area: number[]; focus: number[]; place?: number; elims?: number[] };
}
export interface MinesPos {
  puzzleId: string; w: number; h: number; mines: number[]; open: string; flags: string;
  step: { technique: string; text: string; focus: number[]; area: number[]; safe: number[]; mines: number[] };
}
export interface KakuroPos {
  puzzleId: string; w: number; h: number; grid: string; across: Record<number, number>; down: Record<number, number>;
  solution: string; values: string; cand: number[];
  step: { technique: string; text: string; area: number[]; focus: number[]; place?: [number, number]; elims?: [number, number][] };
}
export interface NonogramPos {
  puzzleId: string; w: number; h: number; solution: string; cells: string;
  step: { technique: string; text: string; line: number; set: [number, number][]; area: number[] };
}
export type Position = SudokuPos | CrownsPos | MinesPos | KakuroPos | NonogramPos;
export const kakuroValues = (p: KakuroPos) => p.values.split(',').map(Number);
export interface LessonData { positions: Position[]; apply: string[] }

const cache = new Map<string, Promise<Record<string, LessonData>>>();
/** Lesson positions are puzzles too, so like the banks they're served to signed-in players only. */
export function loadLessons(game: CourseGame): Promise<Record<string, LessonData>> {
  if (!cache.has(game)) {
    const p = fetch(`/bank/lessons-${game}.json`, { credentials: 'same-origin' }).then(r => {
      if (!r.ok) throw new Error(r.status === 401 ? 'Sign in to practise.' : 'Could not load the lesson.');
      return r.json();
    });
    p.catch(() => cache.delete(game));
    cache.set(game, p);
  }
  return cache.get(game)!;
}

/** First one or two positions are demonstrations, the rest are drills. */
export function splitPositions(ps: Position[]) {
  const demos = ps.length >= 4 ? 2 : Math.min(1, ps.length);
  return { demos: ps.slice(0, demos), drills: ps.slice(demos) };
}

export const rc = (w: number, i: number) => `R${Math.floor(i / w) + 1}C${(i % w) + 1}`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// ---------------------------------------------------------------- demonstration frames
export interface Frame {
  caption: string;
  hl: Highlights;
  /** Mark the move's targets (candidates/cells about to change) before applying it. */
  targets: boolean;
  /** Show the board after the move. */
  applied: boolean;
}

export function framesFor(game: CourseGame, lesson: Lesson, pos: Position): Frame[] {
  const st = pos.step;
  // Nonogram steps carry the cells they set rather than a separate focus list.
  const area = st.area, focus = 'focus' in st ? st.focus : st.set.map(x => x[0]);
  const evidence = 'evidence' in st ? st.evidence : [];
  let conclusion: string;
  let targetCaption: string | null = null;
  if (game === 'kakuro') {
    const s = st as KakuroPos['step'];
    const w = (pos as KakuroPos).w;
    if (s.place) conclusion = `So ${rc(w, s.place[0])} is ${s.place[1]}.`;
    else {
      const elims = s.elims ?? [];
      targetCaption = `That rules out ${elims.length} candidate${elims.length === 1 ? '' : 's'}, marked in red.`;
      conclusion = `Remove them: ${list(elims.slice(0, 6).map(([c, d]) => `${d} from ${rc(w, c)}`))}${elims.length > 6 ? ` and ${elims.length - 6} more` : ''}.`;
    }
  } else if (game === 'nonogram') {
    const s = st as NonogramPos['step'];
    const fills = s.set.filter(x => x[1] === 1).length, crosses = s.set.filter(x => x[1] === 2).length;
    targetCaption = [fills ? `${fills} cell${fills === 1 ? '' : 's'} to fill (green)` : '', crosses ? `${crosses} to cross out (red)` : ''].filter(Boolean).join(', ') + '.';
    conclusion = fills && crosses ? 'Fill the green cells and cross out the red ones.' : fills ? 'Fill them.' : 'Cross them out.';
  } else if (game === 'sudoku') {
    const s = st as SudokuPos['step'];
    if (s.place) conclusion = `So ${rc(9, s.place[0])} is ${s.place[1]}.`;
    else {
      const elims = s.elims ?? [];
      targetCaption = `That rules out ${elims.length} candidate${elims.length === 1 ? '' : 's'}, marked in red.`;
      conclusion = `Remove them: ${list(elims.map(([c, d]) => `${d} from ${rc(9, c)}`))}.`;
    }
  } else if (game === 'crowns') {
    const s = st as CrownsPos['step'];
    const n = (pos as CrownsPos).n;
    if (s.place !== undefined) conclusion = `A crown goes on ${rc(n, s.place)}.`;
    else {
      const e = s.elims ?? [];
      targetCaption = `${e.length} cell${e.length === 1 ? '' : 's'} can't hold a crown.`;
      conclusion = `Mark ${e.length === 1 ? 'it' : 'them'} empty: ${list(e.map(i => rc(n, i)))}.`;
    }
  } else {
    const s = st as MinesPos['step'];
    const w = (pos as MinesPos).w;
    const parts: string[] = [];
    if (s.safe.length) parts.push(`open ${list(s.safe.slice(0, 6).map(i => rc(w, i)))}${s.safe.length > 6 ? ` and ${s.safe.length - 6} more` : ''}`);
    if (s.mines.length) parts.push(`flag ${list(s.mines.slice(0, 6).map(i => rc(w, i)))}${s.mines.length > 6 ? ` and ${s.mines.length - 6} more` : ''}`);
    targetCaption = s.safe.length && s.mines.length ? 'Safe cells in green, mines in red.' : s.safe.length ? 'These cells are safe.' : 'These cells are mines.';
    conclusion = `So: ${parts.join(', then ')}.`;
  }
  const frames: Frame[] = [
    { caption: `${lesson.title}. ${lesson.summary}`, hl: {}, targets: false, applied: false },
    { caption: 'Look at the highlighted area.', hl: { area }, targets: false, applied: false },
    { caption: st.text, hl: { area, evidence, focus }, targets: false, applied: false },
  ];
  if (targetCaption) frames.push({ caption: targetCaption, hl: { area, evidence, focus }, targets: true, applied: false });
  frames.push({ caption: conclusion, hl: { focus }, targets: false, applied: true });
  frames.push({ caption: `${lesson.why}`, hl: {}, targets: false, applied: true });
  return frames;
}

export const frameDuration = (f: Frame) => Math.min(9000, Math.max(2600, 1200 + f.caption.length * 42));

// ---------------------------------------------------------------- drill checks
/** Sudoku: is placing d at c a valid instance of a single-type technique in this position? */
export function isSudokuSingle(technique: string, pos: SudokuPos, c: number, d: number): boolean {
  const values = Array.from(pos.values, Number);
  if (values[c] || +pos.solution[c] !== d) return false;
  if (technique === 'Naked Single') return popcount(pos.cand[c]) === 1;
  if (technique === 'Full House') return CELL_UNITS[c].some(u => UNITS[u].filter(x => !values[x]).length === 1);
  if (technique === 'Hidden Single') {
    return CELL_UNITS[c].some(u => !UNITS[u].some(x => values[x] === d) && UNITS[u].filter(x => pos.cand[x] & (1 << d)).length === 1);
  }
  return false;
}

/** Crowns: is a crown on c a "last cell" in some row, column or region of this position? */
export function isCrownsLastCell(pos: CrownsPos, c: number): boolean {
  const geo = geometry(pos.n, decodeRegions(pos.regions));
  const marks = Array.from(pos.marks, Number);
  if (marks[c] !== 0) return false;
  return geo.cellUnits[c].some(u => !geo.units[u].some(x => marks[x] === 2) && geo.units[u].filter(x => marks[x] === 0).length === 1);
}

export const minesNumbers = (pos: MinesPos) => computeNumbers({ w: pos.w, h: pos.h, mines: pos.mines, start: 0 } as MinesPuzzle);

/** Kakuro: is placing d at c a valid instance of this placement technique here? */
export function isKakuroPlacement(pos: KakuroPos, c: number, d: number): boolean {
  const vals = kakuroValues(pos);
  if (pos.grid[c] !== '.' || vals[c] || +pos.solution[c] !== d) return false;
  if (pos.step.place && pos.step.place[0] === c && pos.step.place[1] === d) return true;
  if (!pos.step.area.includes(c)) return false;
  // Another cell the same idea settles: a single remaining candidate, or the last gap in a highlighted run.
  if (pos.step.technique === 'Crossing Runs') return pos.cand[c] === 1 << d;
  if (pos.step.technique === 'Last Cell') return pos.step.area.filter(x => pos.grid[x] === '.' && !vals[x]).length === 1;
  return false;
}
