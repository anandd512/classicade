export type Level = 1 | 2 | 3 | 4 | 5;

export const LEVELS: { id: Level; name: string; blurb: string }[] = [
  { id: 1, name: 'Beginner', blurb: 'Learn the rules. Every step is a gentle one.' },
  { id: 2, name: 'Casual', blurb: 'Comfortable logic with a little more searching.' },
  { id: 3, name: 'Skilled', blurb: 'Intermediate techniques become necessary.' },
  { id: 4, name: 'Expert', blurb: 'Advanced patterns. Patience pays.' },
  { id: 5, name: 'World-Class', blurb: 'The hardest logic-only puzzles we publish.' },
];

/**
 * A hint is delivered as a ladder: each rung reveals more.
 * 1. nudge  – where to look (highlighted cells, no answer)
 * 2. technique – the name of the technique and why it applies
 * 3. action – the exact move, which the player can apply in one tap
 */
export interface Hint<Move = unknown> {
  technique: string;
  /** Short reason, written like a coach would say it. */
  nudge: string;
  explain: string;
  area: number[];        // where to look (rung 1) – never reveals the answer
  focus: number[];       // target cell(s) (rung 2+)
  evidence: number[];    // supporting cells shown on rung 2
  move: Move;            // the move applied on rung 3
}

/** Difficulty assessment produced by an expert technique solver. */
export interface Grade {
  level: Level;
  score: number;                         // continuous difficulty score for curation/sorting
  techniques: Record<string, number>;    // technique -> times used in the logical solve
  hardest: string;
}

export interface BankEntry<P> {
  id: string;
  level: Level;
  grade: Grade;
  puzzle: P;
}
