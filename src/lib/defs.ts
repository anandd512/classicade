/** Short definitions for the words in a solved word puzzle (WordNet; see data/words/CREDITS.md). */
import type { BankEntry } from '../engine/types';

let defs: Promise<Record<string, string>> | null = null;
export const loadDefs = () => (defs ??= fetch('/words/defs.json').then(r => (r.ok ? r.json() : {})).catch(() => { defs = null; return {}; }));

/** The words worth defining after a solve, most interesting first. */
export function wordsOf(game: string, entry: BankEntry<any>, finalState: unknown): string[] {
  const p = entry.puzzle, s = (finalState ?? {}) as Record<string, any>;
  if (game === 'hunch') return [p.answer];
  if (game === 'morph') return [...new Set([p.start, ...(s.steps ?? []), p.end])] as string[];
  if (game === 'crossword') {
    const out: string[] = [];
    const { w, grid, solution } = p as { w: number; grid: string; solution: string };
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] === '#' || (i % w && grid[i - 1] !== '#')) continue;
      let k = i, word = '';
      while (k < grid.length && grid[k] !== '#' && (k === i || k % w)) word += solution[k++];
      if (word.length >= 3) out.push(word);
    }
    return out.sort((a, b) => b.length - a.length).slice(0, 8);
  }
  if (game === 'tiles') return [...new Set(((s.words ?? []) as string[]).filter(Boolean))].slice(0, 8);
  return [];
}
