/** Typical solve times in seconds, by game and level (Beginner..World-Class). Used for skill
 * ratings, speed achievements and pacing the duel ghost. Tuned from real daily solves. */
export const PAR_SECONDS: Record<string, [number, number, number, number, number]> = {
  sudoku: [240, 420, 720, 1200, 1800],
  crowns: [90, 150, 240, 420, 600],
  minesweeper: [60, 150, 240, 420, 600],
  kakuro: [180, 360, 600, 900, 1500],
  nonogram: [60, 240, 480, 720, 1200],
  hunch: [70, 100, 130, 160, 200],
  morph: [45, 70, 110, 140, 200],
  crossword: [90, 240, 360, 540, 780],
  tiles: [150, 200, 240, 300, 360],
};
export const parMs = (game: string, level: number) => (PAR_SECONDS[game] ?? PAR_SECONDS.sudoku)[Math.max(0, Math.min(4, level - 1))] * 1000;
