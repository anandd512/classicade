/**
 * Morph: turn one word into another, changing one letter at a time. Every step must be a real
 * word. Puzzles are built on common words, so a familiar path always exists; players may use
 * any valid dictionary word along the way.
 */
import type { Rng } from '../rng';
import type { Grade, Hint, Level } from '../types';
import { isClean } from '../words/blocklist';

export interface MorphPuzzle { start: string; end: string; par: number; path: string[] }

export const MORPH_LEVELS: Record<Level, { length: number; par: [number, number] }> = {
  1: { length: 3, par: [3, 4] },
  2: { length: 4, par: [4, 5] },
  3: { length: 4, par: [6, 8] },
  4: { length: 5, par: [5, 7] },
  5: { length: 5, par: [8, 12] },
};

const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

export function oneApart(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
  return d === 1;
}

export function neighbours(word: string, dict: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) for (const ch of ALPHA) {
    if (ch === word[i]) continue;
    const w = word.slice(0, i) + ch + word.slice(i + 1);
    if (dict.has(w)) out.push(w);
  }
  return out;
}

/** Shortest path from a to b through words in `dict` (inclusive), or null. */
export function shortestPath(a: string, b: string, dict: ReadonlySet<string>): string[] | null {
  if (a === b) return [a];
  const prev = new Map<string, string>([[a, '']]);
  let frontier = [a];
  while (frontier.length) {
    const next: string[] = [];
    for (const w of frontier) for (const n of neighbours(w, dict)) {
      if (prev.has(n)) continue;
      prev.set(n, w);
      if (n === b) {
        const path = [b];
        for (let x = w; x; x = prev.get(x)!) path.push(x);
        return path.reverse();
      }
      next.push(n);
    }
    frontier = next;
  }
  return null;
}

/** Every word reachable from `start` with its distance (BFS layers). */
function distancesFrom(start: string, dict: ReadonlySet<string>): Map<string, number> {
  const dist = new Map([[start, 0]]);
  let frontier = [start];
  for (let d = 1; frontier.length; d++) {
    const next: string[] = [];
    for (const w of frontier) for (const n of neighbours(w, dict)) if (!dist.has(n)) { dist.set(n, d); next.push(n); }
    frontier = next;
  }
  return dist;
}

/** Common, clean words of each length: the graph puzzles are built on and hints walk. */
export function morphGraphs(common: string[]) {
  const out: Record<string, Set<string>> = {};
  for (const n of [3, 4, 5]) out[n] = new Set(common.filter(w => w.length === n && isClean(w)));
  return out;
}

export function generateMorph(rng: Rng, level: Level, graph: ReadonlySet<string>, endpoints: string[]): { puzzle: MorphPuzzle; grade: Grade } | null {
  const { par: [lo, hi] } = MORPH_LEVELS[level];
  const start = endpoints[Math.floor(rng() * endpoints.length)];
  if (!start || !graph.has(start)) return null;
  const dist = distancesFrom(start, graph);
  const ends = endpoints.filter(w => { const d = dist.get(w); return d !== undefined && d >= lo && d <= hi; });
  if (!ends.length) return null;
  const end = ends[Math.floor(rng() * ends.length)];
  const path = shortestPath(start, end, graph)!;
  const par = path.length - 1;
  // Branching: how many ways on at each step. Fewer = narrower, trickier ladders.
  const branching = path.slice(0, -1).reduce((a, w) => a + neighbours(w, graph).length, 0) / par;
  const hardest = par >= 8 ? 'Long Ladder' : branching < 4 ? 'Narrow Path' : par >= 5 ? 'Planning Ahead' : 'One Letter at a Time';
  return { puzzle: { start, end, par, path }, grade: { level, score: par * 10 + Math.round(20 / Math.max(1, branching)), techniques: { [hardest]: 1 }, hardest } };
}

// ---------------------------------------------------------------- coaching
export interface MorphMove { word: string }

/** Next step on a shortest path from the current word, preferring common words. */
export function morphHint(p: MorphPuzzle, steps: string[], common: ReadonlySet<string>, valid: ReadonlySet<string>): Hint<MorphMove> {
  const cur = steps.length ? steps[steps.length - 1] : p.start;
  const graph = new Set([...common, cur, p.end]);
  const path = shortestPath(cur, p.end, graph) ?? shortestPath(cur, p.end, new Set([...valid, cur, p.end]));
  if (!path || path.length < 2) {
    return { technique: 'Step Back', nudge: 'This word is a dead end.', explain: `There's no way from ${cur.toUpperCase()} to ${p.end.toUpperCase()}. Undo a step or two.`, area: [], focus: [], evidence: [], move: { word: '' } };
  }
  const next = path[1];
  const pos = [...next].findIndex((c, i) => c !== cur[i]);
  const remaining = path.length - 1;
  const targetLetters = [...p.end].filter((c, i) => cur[i] === c).length;
  return {
    technique: next[pos] === p.end[pos] ? 'Lock a Letter' : 'Detour',
    nudge: `Change letter ${pos + 1} of ${cur.toUpperCase()}.`,
    explain: next[pos] === p.end[pos]
      ? `${next.toUpperCase()} puts the ${next[pos].toUpperCase()} of ${p.end.toUpperCase()} in place for good. From there, ${remaining - 1} more step${remaining - 1 === 1 ? '' : 's'} finish it.`
      : `Going straight for ${p.end.toUpperCase()} doesn't work yet (${targetLetters} of ${p.end.length} letters already match). ${next.toUpperCase()} is a detour that opens the way: ${remaining - 1} more step${remaining - 1 === 1 ? '' : 's'} after it.`,
    area: [], focus: [pos], evidence: [], move: { word: next },
  };
}
