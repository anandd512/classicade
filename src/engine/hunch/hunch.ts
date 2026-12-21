/**
 * Hunch: find the hidden word. After each guess every letter is marked
 *   2 = right letter, right place · 1 = in the word, elsewhere · 0 = not in the word (any more)
 * Repeated letters follow the standard two-pass rule.
 */
import type { Rng } from '../rng';
import type { Grade, Hint, Level } from '../types';
import { isClean } from '../words/blocklist';

export type Mark = 0 | 1 | 2;
export interface HunchPuzzle { answer: string; length: number; maxGuesses: number; hard: boolean }
export interface Turn { guess: string; marks: Mark[] }

/**
 * Every answer is a common word. Difficulty comes from structure, not obscurity: trap families
 * (many words one letter apart, like _IGHT), repeated letters and rare letters, plus length and
 * hard mode at the top.
 */
type Shape = { neighbours: number; repeats: number; rare: number };
export const HUNCH_LEVELS: Record<Level, { length: number; maxGuesses: number; hard: boolean; fits: (s: Shape) => boolean }> = {
  1: { length: 4, maxGuesses: 6, hard: false, fits: s => s.neighbours <= 4 && !s.repeats },
  2: { length: 5, maxGuesses: 6, hard: false, fits: s => s.neighbours <= 2 && !s.repeats && !s.rare },
  3: { length: 5, maxGuesses: 6, hard: false, fits: s => s.neighbours >= 3 || s.repeats > 0 || s.rare > 0 },
  4: { length: 6, maxGuesses: 6, hard: false, fits: s => s.neighbours <= 2 },
  5: { length: 6, maxGuesses: 6, hard: true, fits: s => s.neighbours >= 2 || s.repeats > 0 || s.rare > 0 },
};

export function scoreGuess(guess: string, answer: string): Mark[] {
  const n = answer.length;
  const marks: Mark[] = new Array(n).fill(0);
  const left: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    if (guess[i] === answer[i]) marks[i] = 2;
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < n; i++) {
    if (marks[i] === 2) continue;
    const ch = guess[i];
    if (left[ch]) { marks[i] = 1; left[ch]--; }
  }
  return marks;
}

const key = (m: Mark[]) => m.join('');
export const fitsAll = (word: string, turns: Turn[]) => turns.every(t => key(scoreGuess(t.guess, word)) === key(t.marks));
export const candidatesFor = (pool: string[], turns: Turn[]) => pool.filter(w => fitsAll(w, turns));

/** Hard mode: right letters stay in place, and every found letter is used again. */
export function hardModeProblem(guess: string, turns: Turn[]): string | null {
  for (const t of turns) {
    const need: Record<string, number> = {};
    for (let i = 0; i < t.guess.length; i++) {
      if (t.marks[i] === 2 && guess[i] !== t.guess[i]) return `Letter ${i + 1} must be ${t.guess[i].toUpperCase()}.`;
      if (t.marks[i] > 0) need[t.guess[i]] = (need[t.guess[i]] ?? 0) + 1;
    }
    for (const [ch, k] of Object.entries(need)) {
      if (guess.split('').filter(c => c === ch).length < k) return `Your guess must use ${ch.toUpperCase()}.`;
    }
  }
  return null;
}

/** The guess that leaves the smallest expected group of candidates (ties: prefer a possible answer). */
export function bestGuess(cands: string[], extra: string[] = []): { word: string; expected: number; worst: number } {
  if (cands.length <= 2) return { word: cands[0], expected: cands.length === 2 ? 0.5 : 0, worst: cands.length - 1 };
  const pool = [...cands.slice(0, 400), ...extra.slice(0, 200)];
  let best = { word: cands[0], expected: Infinity, worst: Infinity, inCands: true };
  const candSet = new Set(cands);
  for (const g of pool) {
    const groups = new Map<string, number>();
    for (const w of cands) { const k = key(scoreGuess(g, w)); groups.set(k, (groups.get(k) ?? 0) + 1); }
    let sumSq = 0, worst = 0;
    for (const v of groups.values()) { sumSq += v * v; worst = Math.max(worst, v); }
    const expected = sumSq / cands.length;
    const inCands = candSet.has(g);
    if (expected < best.expected - 1e-9 || (Math.abs(expected - best.expected) < 1e-9 && inCands && !best.inCands)) best = { word: g, expected, worst, inCands };
  }
  return { word: best.word, expected: best.expected, worst: best.worst };
}

// ---------------------------------------------------------------- pools & generation
/** Answer pools per length: clean, common, and not obviously inflected. */
/** Answer pools per length, from the common list only. `all` is used to spot inflections. */
/** Grammar words (THAN, UPON, WHOSE…) are valid guesses but make dull, unfair answers. */
export const FUNCTION_WORDS = new Set((
  'this that than then thus when what whom whose which where while with from into onto unto upon amid amidst also each such some none many much very only just even ever both else your yours ours they them their theirs there these those were been have does done shall would could should might must ' +
  'about above after again along among around before below beside besides between beyond during except inside outside since through toward towards under until unless within without whether either neither though although because ' +
  'itself myself herself himself yourself whoever whatever whilst hence whence wherein thereby hereby therein thereof whereby'
).split(' '));

export function answerPools(common: string[], broad: string[]) {
  const all = new Set([...common, ...broad]);
  // Inflected only if the base word exists too: "bonus" and "focus" stay, "boats" goes.
  const inflected = (w: string) =>
    (w.endsWith('s') && !w.endsWith('ss') && all.has(w.slice(0, -1))) ||
    (w.endsWith('es') && all.has(w.slice(0, -2))) ||
    (w.endsWith('ed') && (all.has(w.slice(0, -2)) || all.has(w.slice(0, -1)))) ||
    (w.endsWith('ing') && (all.has(w.slice(0, -3)) || all.has(w.slice(0, -3) + 'e')));
  const ok = (w: string) => isClean(w) && !inflected(w) && !FUNCTION_WORDS.has(w);
  const by = (list: string[], n: number) => [...new Set(list.filter(w => w.length === n && ok(w)))].sort();
  const out: Record<string, string[]> = {};
  for (const n of [4, 5, 6]) out[n] = by(common, n);
  return out;
}

function shapeOf(answer: string, pool: string[]): Shape {
  let neighbours = 0;
  for (const w of pool) {
    if (w === answer) continue;
    let d = 0;
    for (let i = 0; i < w.length && d < 2; i++) if (w[i] !== answer[i]) d++;
    if (d === 1) neighbours++;
  }
  return { neighbours, repeats: answer.length - new Set(answer).size, rare: [...answer].filter(c => RARE.has(c)).length };
}

const RARE = new Set('jqxzvk');
export function gradeAnswer(answer: string, pool: string[], level: Level): Grade {
  // Trap families (_IGHT, _ATCH...) are the real difficulty: many words differ by one letter.
  const { neighbours, rare, repeats } = shapeOf(answer, pool);
  const hardest = neighbours >= 5 ? 'Trap Family' : repeats ? 'Repeated Letter' : rare ? 'Rare Letters' : 'Letter Logic';
  return { level, score: neighbours * 4 + rare * 6 + repeats * 5 + answer.length, techniques: { [hardest]: 1 }, hardest };
}

export function generateHunch(rng: Rng, level: Level, pools: ReturnType<typeof answerPools>): { puzzle: HunchPuzzle; grade: Grade } | null {
  const cfg = HUNCH_LEVELS[level];
  const pool = pools[cfg.length];
  const answer = pool[Math.floor(rng() * pool.length)];
  if (!answer || !cfg.fits(shapeOf(answer, pool))) return null;
  return { puzzle: { answer, length: cfg.length, maxGuesses: cfg.maxGuesses, hard: cfg.hard }, grade: gradeAnswer(answer, pool, level) };
}

// ---------------------------------------------------------------- coaching
export interface HunchMove { guess: string }

export function hunchHint(p: HunchPuzzle, turns: Turn[], pool: string[], opener?: string): Hint<HunchMove> {
  const cands = candidatesFor(pool.includes(p.answer) ? pool : [...pool, p.answer], turns);
  const known = (() => {
    const fixed: string[] = new Array(p.length).fill('_');
    const present = new Set<string>();
    for (const t of turns) t.marks.forEach((m, i) => { if (m === 2) fixed[i] = t.guess[i].toUpperCase(); if (m === 1) present.add(t.guess[i].toUpperCase()); });
    return { pattern: fixed.join(' '), present: [...present].filter(c => !fixed.includes(c)) };
  })();
  if (!turns.length) {
    const word = opener ?? bestGuess(pool.slice(0, 600)).word;
    return {
      technique: 'Strong Opener', nudge: 'Open with a word full of common, different letters.',
      explain: `${word.toUpperCase()} tests the most useful letters first, splitting the ${pool.length} possible words into the smallest groups.`,
      area: [], focus: [], evidence: [], move: { guess: word },
    };
  }
  if (cands.length === 1) {
    return {
      technique: 'Only One Left', nudge: 'Only one word fits everything you know.',
      explain: `Every clue so far points to ${cands[0].toUpperCase()}.`, area: [], focus: [], evidence: [], move: { guess: cands[0] },
    };
  }
  const g = bestGuess(cands, p.hard ? [] : pool);
  const fits = cands.includes(g.word);
  return {
    technique: fits ? 'Best Candidate' : 'Split the Field',
    nudge: `${cands.length} words still fit: ${known.pattern}${known.present.length ? `, also using ${known.present.join(', ')}` : ''}.`,
    explain: fits
      ? `${g.word.toUpperCase()} could be the answer, and if it isn't, at most ${g.worst} word${g.worst === 1 ? '' : 's'} will be left.`
      : `${g.word.toUpperCase()} can't be the answer, but it tests the letters that separate the ${cands.length} candidates: at most ${g.worst} will be left.`,
    area: [], focus: [], evidence: [], move: { guess: g.word },
  };
}
