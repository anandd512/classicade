/** Game boards, loaded on demand so the first page load only carries the shell. */
import { lazy, type ComponentType } from 'react';
// Board styles load with the shell: they're small, and some boards share rules (Kakuro and
// Crowns reuse Sudoku's cell and tool styles), so splitting them would break a board.
import './sudoku/sudoku.css';
import './crowns/crowns.css';
import './minesweeper/mines.css';
import './kakuro/kakuro.css';
import './nonogram/nonogram.css';
import './hunch/hunch.css';
import './morph/morph.css';
import './crossword/crossword.css';
import './tiles/tiles.css';

const LOADERS = {
  sudoku: () => import('./sudoku/SudokuGame'),
  crowns: () => import('./crowns/CrownsGame'),
  minesweeper: () => import('./minesweeper/MinesGame'),
  kakuro: () => import('./kakuro/KakuroGame'),
  nonogram: () => import('./nonogram/NonogramGame'),
  hunch: () => import('./hunch/HunchGame'),
  morph: () => import('./morph/MorphGame'),
  crossword: () => import('./crossword/CrosswordGame'),
  tiles: () => import('./tiles/TilesGame'),
} as const;
type BoardGame = keyof typeof LOADERS;

export const BOARDS = Object.fromEntries(Object.entries(LOADERS).map(([k, load]) => [k, lazy(load as () => Promise<{ default: ComponentType<any> }>)])) as unknown as Record<BoardGame, ComponentType<any>>;

/** Starts downloading a board early (e.g. during a duel countdown). */
export const preloadBoard = (game: string) => { if (game in LOADERS) LOADERS[game as BoardGame]().catch(() => undefined); };
