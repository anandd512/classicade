import type { GameId } from './registry';

/** Plain-language technique glossary. Shown on hint rung 2, on results, and used by Practice. */
export const TECHNIQUES: Partial<Record<GameId, Record<string, string>>> = {
  sudoku: {
    'Full House': 'A row, column or box with a single empty cell: write in the one missing digit.',
    'Hidden Single': 'Pick a digit and a box (or line). If only one cell there can still take it, it goes there, even if that cell has other candidates.',
    'Naked Single': 'Look at one cell. If its row, column and box together already contain eight different digits, the ninth is the answer.',
    'Pointing Pair': 'Inside a box, a digit\'s candidates all lie on one row or column. That line\'s copy of the digit must be in this box, so remove it from the rest of the line.',
    'Box/Line Reduction': 'In a row or column, a digit only appears inside one box. The box\'s copy must be on that line, so remove it from the box\'s other cells.',
    'Naked Pair': 'Two cells in a unit share the same two candidates. Those digits are spoken for, so remove them from every other cell in the unit.',
    'Naked Triple': 'Three cells in a unit hold only three digits between them. Lock those digits in and clear them from the rest of the unit.',
    'Naked Quad': 'Four cells in a unit hold only four digits between them. Those digits are claimed.',
    'Hidden Pair': 'Two digits in a unit can only go in the same two cells. Those cells belong to them, so wipe every other candidate from those cells.',
    'Hidden Triple': 'Three digits confined to three cells in a unit. Those cells may hold nothing else.',
    'Hidden Quad': 'Four digits confined to four cells of a unit. Clear all other candidates from those cells.',
    'X-Wing': 'A digit appears exactly twice in each of two rows, in the same two columns. It must take one corner per row, so it can be removed from the rest of those columns.',
    'Swordfish': 'The three-line X-Wing: a digit confined to three columns across three rows. Remove it from the rest of those columns.',
    'Jellyfish': 'The four-line fish. A rare beast at world-class level.',
    'XY-Wing': 'A pivot cell {x,y} sees two wings {x,z} and {y,z}. Either way, one wing is z, so any cell seeing both wings cannot be z.',
    'XYZ-Wing': 'Like an XY-Wing, but the pivot also holds z. Only cells seeing all three can lose z.',
    'Simple Colouring': 'Chain the cells where a digit is the only option in a unit and alternate two colours. One colour is true. Use contradictions or cells that see both colours.',
    'Forcing Chain': 'Assume a candidate and follow the forced consequences. If they collide, the assumption was wrong.',
    'Check your work': 'A wrong digit hides every true deduction downstream. Fix it first.',
  },
  crowns: {
    'Last Cell': 'A row, column or region has a single cell left that can hold its crown. Place it.',
    'Region Claims a Line': 'If a colour region fits entirely inside one row (or column), that line\'s crown is the region\'s, so the rest of the line is empty.',
    'Line Claims a Region': 'If a row\'s open cells all sit inside one region, that region\'s crown is on this row, so the region\'s other cells are empty.',
    Overreach: 'If a crown on a cell would rule out every remaining cell of some row, column or region, that cell can\'t hold a crown.',
    'Pair Lock': 'Two regions squeezed into the same two rows (or columns) use up both rows\' crowns. Every other cell in those rows is empty.',
    'Triple Lock': 'Three regions confined to three lines claim all three of them. The same pigeonhole logic, bigger.',
    '4-Lock': 'Four regions confined to four lines. World-class pigeonholing.',
    'What-If': 'Imagine a crown on a cell and follow the forced moves. If something runs out of room, that cell is empty.',
    'Check your work': 'A wrong crown or mark misleads every later deduction.',
  },
  crossword: {
    'Crossing Letters': 'Answers share their squares. The letters you already have from crossing words narrow down what fits.',
    'Fresh Start': 'When an answer has no letters yet, start with the clue you are surest of, then work its crossings.',
    'Check your work': 'One wrong letter spoils two answers at once. Fix it before going on.',
  },
  minesweeper: {
    'Satisfied Number': 'A number that already touches its count of flags: every other neighbour is safe. Click it to chord-open them.',
    'Forced Mines': 'A number with exactly as many hidden neighbours as mines still needed: they are all mines.',
    Pattern: 'Compare two nearby numbers. Their shared cells limit where mines can go. This gives the classic 1-1 and 1-2 patterns.',
    'Frontier Logic': 'Consider every arrangement of mines along an edge that fits all the numbers. Any cell that is the same in all of them is solved.',
    'Mine Count': 'Endgame accounting: use the total mines remaining to rule arrangements in or out.',
    'Check your flags': 'A wrong flag breaks every count around it.',
    Start: 'Every board begins with a guaranteed opening.',
  },
};

export const techniqueBlurb = (game: GameId, t: string) => TECHNIQUES[game]?.[t] ?? '';
