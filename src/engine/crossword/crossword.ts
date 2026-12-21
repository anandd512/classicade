/**
 * Crossword: symmetric grids filled from a curated vocabulary, each answer clued from an
 * original clue database (easy and hard wordings).
 *
 * Grid: '#' block, '.' white. Solution letters in `solution` (same length, '#' for blocks).
 */
import { type Rng, shuffle } from '../rng';
import type { Grade, Hint, Level } from '../types';

export interface Slot { id: string; num: number; dir: 'across' | 'down'; cells: number[] }
export interface CrosswordPuzzle {
  w: number; h: number; grid: string; solution: string;
  /** Clue text per slot id ("1A", "3D"…). */
  clues: Record<string, string>;
  /** Themed puzzles: a title and the slots whose answers share it. */
  theme?: { name: string; slots: string[] };
}

/** Theme sets: every word here has original clues in data/clues. */
export const THEMES: Record<string, string[]> = {
  'On stage': 'aria tenor alto opera cello piano sonata encore stage scene carol trill croon tune note recital'.split(' '),
  'Down by the sea': 'reef tide coral tuna otter seal sail pier inlet strait ocean coast brine'.split(' '),
  'In the garden': 'rose iris lilac seed soil reed tree pine cedar acorn petal stem root peat nettle trellis'.split(' '),
  'Body of work': 'nose heel spine retina cornea torso heart iris nape sole lens'.split(' '),
  'In the kitchen': 'ladle rice oats salt toast taco cider puree salsa crepe eclair tureen meal deli roast yeast'.split(' '),
  'Animal kingdom': 'deer lion mare colt toad hare mole otter tiger snail heron eagle crane geese rooster terrier'.split(' '),
  'How do you feel?': 'glee rage elated serene irate tense eager leery testy scorn spite anger peace'.split(' '),
};

export const CROSSWORD_LEVELS: Record<Level, { size: number; blocks: [number, number]; maxRun: number; clue: 'easy' | 'hard' }> = {
  1: { size: 5, blocks: [0, 4], maxRun: 5, clue: 'easy' },
  2: { size: 7, blocks: [6, 12], maxRun: 7, clue: 'easy' },
  3: { size: 7, blocks: [6, 12], maxRun: 7, clue: 'hard' },
  4: { size: 11, blocks: [24, 34], maxRun: 7, clue: 'easy' },
  // 13×13: answers up to 6 letters keep it fillable from the 1,400-answer clue database.
  5: { size: 13, blocks: [44, 56], maxRun: 6, clue: 'hard' },
};

// ---------------------------------------------------------------- geometry
export function slotsOf(w: number, h: number, grid: string): Slot[] {
  const slots: Slot[] = [];
  let num = 0;
  const numAt = new Map<number, number>();
  for (let i = 0; i < w * h; i++) {
    if (grid[i] === '#') continue;
    const r = Math.floor(i / w), c = i % w;
    const startsA = (c === 0 || grid[i - 1] === '#') && c + 1 < w && grid[i + 1] !== '#';
    const startsD = (r === 0 || grid[i - w] === '#') && r + 1 < h && grid[i + w] !== '#';
    if (!startsA && !startsD) continue;
    num++;
    numAt.set(i, num);
    if (startsA) { const cells: number[] = []; for (let k = c; k < w && grid[r * w + k] !== '#'; k++) cells.push(r * w + k); slots.push({ id: `${num}A`, num, dir: 'across', cells }); }
    if (startsD) { const cells: number[] = []; for (let k = r; k < h && grid[k * w + c] !== '#'; k++) cells.push(k * w + c); slots.push({ id: `${num}D`, num, dir: 'down', cells }); }
  }
  return slots;
}

export function numbersOf(w: number, h: number, grid: string): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of slotsOf(w, h, grid)) out.set(s.cells[0], s.num);
  return out;
}

// ---------------------------------------------------------------- templates
/** Random 180°-symmetric block pattern: every white run 3..maxRun, whites connected. */
export function makeTemplate(rng: Rng, size: number, [lo, hi]: [number, number], maxRun = size): string | null {
  const n = size * size;
  const target = lo + Math.floor(rng() * (hi - lo + 1));
  const block = new Array(n).fill(false);
  const runs = (i: number) => {
    const r = Math.floor(i / size), c = i % size;
    let a = 1; for (let k = c - 1; k >= 0 && !block[r * size + k]; k--) a++; for (let k = c + 1; k < size && !block[r * size + k]; k++) a++;
    let d = 1; for (let k = r - 1; k >= 0 && !block[k * size + c]; k--) d++; for (let k = r + 1; k < size && !block[k * size + c]; k++) d++;
    return [a, d];
  };
  const shortOk = () => block.every((b, i) => b || runs(i).every(x => x >= 3));
  const longest = () => Math.max(...block.map((b, i) => (b ? 0 : Math.max(...runs(i)))));
  const connected = () => {
    const whites = block.map((b, i) => (b ? -1 : i)).filter(i => i >= 0);
    const seen = new Set([whites[0]]);
    const q = [whites[0]];
    while (q.length) {
      const i = q.pop()!;
      const r = Math.floor(i / size), c = i % size;
      for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        const j = rr * size + cc;
        if (rr >= 0 && rr < size && cc >= 0 && cc < size && !block[j] && !seen.has(j)) { seen.add(j); q.push(j); }
      }
    }
    return seen.size === whites.length;
  };
  // Prefer cells that break the longest runs once the minimum is placed.
  const cells = shuffle(rng, Array.from({ length: n }, (_, i) => i));
  let count = 0;
  for (let pass = 0; pass < 3 && (count < target || longest() > maxRun); pass++) {
    const order = pass === 0 ? cells : [...cells].sort((x, y) => Math.max(...runs(y)) - Math.max(...runs(x)));
    for (const i of order) {
      if (count >= target && longest() <= maxRun) break;
      if (count >= hi + 2) break;
      const m = n - 1 - i;
      if (block[i]) continue;
      block[i] = true; block[m] = true;
      if (shortOk() && connected()) count += i === m ? 1 : 2; else { block[i] = false; block[m] = false; }
    }
  }
  if (count < lo || longest() > maxRun) return null;
  return block.map(b => (b ? '#' : '.')).join('');
}

// ---------------------------------------------------------------- filling
/** Words by length, plus per-(position, letter) bitsets for fast pattern matching. */
export interface Vocab { byLen: Map<number, string[]>; sets: Map<number, Set<string>>; bits: Map<number, Uint32Array[][]> }
export function makeVocab(words: string[]): Vocab {
  const byLen = new Map<number, string[]>();
  for (const w of new Set(words)) { if (!byLen.has(w.length)) byLen.set(w.length, []); byLen.get(w.length)!.push(w); }
  const sets = new Map<number, Set<string>>();
  const bits = new Map<number, Uint32Array[][]>();
  for (const [n, list] of byLen) {
    sets.set(n, new Set(list));
    const words32 = Math.ceil(list.length / 32);
    const perPos: Uint32Array[][] = [];
    for (let i = 0; i < n; i++) perPos.push(Array.from({ length: 26 }, () => new Uint32Array(words32)));
    list.forEach((w, k) => { for (let i = 0; i < n; i++) perPos[i][w.charCodeAt(i) - 97][k >> 5] |= 1 << (k & 31); });
    bits.set(n, perPos);
  }
  return { byLen, sets, bits };
}

function matches(v: Vocab, pat: string[]): number[] {
  const n = pat.length;
  const list = v.byLen.get(n);
  if (!list) return [];
  const perPos = v.bits.get(n)!;
  let acc: Uint32Array | null = null;
  for (let i = 0; i < n; i++) {
    if (!pat[i]) continue;
    const b = perPos[i][pat[i].charCodeAt(0) - 97];
    if (!acc) acc = b.slice(); else for (let k = 0; k < acc.length; k++) acc[k] &= b[k];
  }
  const out: number[] = [];
  if (!acc) { for (let k = 0; k < list.length; k++) out.push(k); return out; }
  for (let k = 0; k < acc.length; k++) { let x = acc[k]; while (x) { const t = x & -x; out.push((k << 5) + 31 - Math.clz32(t)); x ^= t; } }
  return out;
}

/** Backtracking fill: most-constrained slot first, forward-checks every crossing slot, no repeated words. */
export function fillGrid(rng: Rng, w: number, h: number, grid: string, vocab: Vocab, budget = 20000, pre?: Map<number, string>): string | null {
  const slots = slotsOf(w, h, grid);
  const letters: string[] = Array.from(grid, (ch, i) => (ch === '#' ? '#' : pre?.get(i) ?? ''));
  const byCell = new Map<number, Slot[]>();
  for (const s of slots) for (const c of s.cells) { if (!byCell.has(c)) byCell.set(c, []); byCell.get(c)!.push(s); }
  const used = new Set<string>();
  let nodes = 0;
  const pattern = (s: Slot) => s.cells.map(c => letters[c]);
  // Pre-placed (theme) answers count as used, and must already be words.
  for (const s of slots) {
    const pat = pattern(s);
    if (pat.every(Boolean)) { const w0 = pat.join(''); if (used.has(w0) || !vocab.sets.get(w0.length)?.has(w0)) return null; used.add(w0); }
  }
  const rec = (): boolean => {
    if (++nodes > budget) return false;
    let best: Slot | null = null, bestOpts: number[] = [];
    for (const s of slots) {
      const pat = pattern(s);
      if (pat.every(Boolean)) continue;
      const o = matches(vocab, pat);
      if (!o.length) return false;
      if (!best || o.length < bestOpts.length) { best = s; bestOpts = o; if (o.length === 1) break; }
    }
    if (!best) return true;
    const list = vocab.byLen.get(best.cells.length)!;
    const choices = shuffle(rng, bestOpts).slice(0, 12);
    for (const k of choices) {
      const wd = list[k];
      if (used.has(wd)) continue;
      const prev = best.cells.map(c => letters[c]);
      best.cells.forEach((c, i) => { letters[c] = wd[i]; });
      // crossings: completed words must be distinct and new; open ones must still have options
      const newly: string[] = [];
      let ok = true;
      const seen = new Set<Slot>();
      best.cells.forEach((c, i) => { if (!prev[i]) for (const x of byCell.get(c)!) seen.add(x); });
      seen.delete(best);
      for (const x of seen) {
        const pat = pattern(x);
        if (pat.every(Boolean)) {
          const word = pat.join('');
          if (used.has(word) || word === wd || newly.includes(word) || !vocab.sets.get(word.length)?.has(word)) { ok = false; break; }
          newly.push(word);
        } else if (!matches(vocab, pat).length) { ok = false; break; }
      }
      if (ok) {
        used.add(wd); newly.forEach(x => used.add(x));
        if (rec()) return true;
        used.delete(wd); newly.forEach(x => used.delete(x));
      }
      best.cells.forEach((c, i) => { letters[c] = prev[i]; });
      if (nodes > budget) return false;
    }
    return false;
  };
  return rec() ? letters.map(ch => ch || '#').join('') : null;
}

export function answersOf(w: number, h: number, grid: string, solution: string) {
  return slotsOf(w, h, grid).map(s => ({ slot: s, answer: s.cells.map(c => solution[c]).join('') }));
}

/** Clue database: word -> { easy, hard }. */
export type ClueDB = Record<string, { e: string; h: string }>;

export function generateCrossword(rng: Rng, level: Level, vocab: Vocab, clues: ClueDB, themed = false): { puzzle: CrosswordPuzzle; grade: Grade } | null {
  const cfg = CROSSWORD_LEVELS[level];
  const grid = makeTemplate(rng, cfg.size, cfg.blocks, cfg.maxRun);
  if (!grid) return null;
  // Themed puzzles seed two or three across answers from one theme, then fill around them.
  let theme: CrosswordPuzzle['theme'];
  const pre = new Map<number, string>();
  if (themed) {
    const names = Object.keys(THEMES);
    const name = names[Math.floor(rng() * names.length)];
    const pool = shuffle(rng, THEMES[name].filter(w => clues[w]));
    const across = shuffle(rng, slotsOf(cfg.size, cfg.size, grid).filter(s => s.dir === 'across' && s.cells.length >= 4));
    const chosen: string[] = [];
    const takenRows = new Set<number>();
    for (const s of across) {
      if (chosen.length >= (cfg.size <= 7 ? 2 : 3)) break;
      const row = Math.floor(s.cells[0] / cfg.size);
      if ([row - 1, row, row + 1].some(r => takenRows.has(r))) continue;
      const word = pool.find(w => w.length === s.cells.length && !chosen.includes(w));
      if (!word) continue;
      s.cells.forEach((c, i) => pre.set(c, word[i]));
      chosen.push(word);
      takenRows.add(row);
    }
    if (chosen.length < 2) return null;
    theme = { name, slots: [] };
  }
  const solution = fillGrid(rng, cfg.size, cfg.size, grid, vocab, cfg.size >= 11 ? 30000 : 20000, pre.size ? pre : undefined);
  if (!solution) return null;
  const answers = answersOf(cfg.size, cfg.size, grid, solution);
  const out: Record<string, string> = {};
  for (const { slot, answer } of answers) {
    const c = clues[answer];
    if (!c) return null;
    out[slot.id] = cfg.clue === 'easy' ? c.e : c.h;
  }
  // Two answers sharing the same clue text in one grid reads like a mistake: try another fill.
  const texts = Object.values(out).map(c => c.toLowerCase());
  if (new Set(texts).size !== texts.length) return null;
  const lens = answers.map(a => a.answer.length);
  const hardest = theme ? 'Themed Puzzle' : cfg.clue === 'hard' ? 'Tricky Clues' : 'Straight Clues';
  if (theme) theme.slots = answers.filter(a => a.slot.dir === 'across' && a.slot.cells.every(c => pre.has(c))).map(a => a.slot.id);
  return {
    puzzle: { w: cfg.size, h: cfg.size, grid, solution, clues: out, ...(theme ? { theme } : {}) },
    grade: { level, score: answers.length * (cfg.clue === 'hard' ? 3 : 2) + Math.max(...lens), techniques: { [hardest]: answers.length }, hardest },
  };
}

// ---------------------------------------------------------------- hints
export interface CrosswordMove { cell: number; letter: string }

/** Nudge to the most-crossed unsolved answer, then reveal its first wrong or empty letter. */
export function crosswordHint(p: CrosswordPuzzle, letters: string[], focusSlot?: string): Hint<CrosswordMove> {
  const slots = slotsOf(p.w, p.h, p.grid);
  const wrong = letters.findIndex((ch, i) => ch && p.solution[i] !== '#' && ch !== p.solution[i]);
  if (wrong >= 0) {
    const s = slots.find(x => x.cells.includes(wrong))!;
    return {
      technique: 'Check your work', nudge: `Something in ${s.num} ${s.dir} isn't right.`,
      explain: `The letter in ${s.num} ${s.dir} at position ${s.cells.indexOf(wrong) + 1} doesn't fit. Fix it before going on.`,
      area: s.cells, focus: [wrong], evidence: [], move: { cell: wrong, letter: p.solution[wrong] },
    };
  }
  const open = slots.filter(s => s.cells.some(c => !letters[c]));
  if (!open.length) return { technique: 'Done', nudge: 'Every square is filled.', explain: '', area: [], focus: [], evidence: [], move: { cell: 0, letter: p.solution[0] } };
  // Prefer the focused clue; otherwise the answer with the most letters already in place.
  const known = (s: Slot) => s.cells.filter(c => letters[c]).length / s.cells.length;
  const target = open.find(s => s.id === focusSlot) ?? open.sort((a, b) => known(b) - known(a))[0];
  const cell = target.cells.find(c => !letters[c])!;
  const pattern = target.cells.map(c => letters[c] || '_').join(' ');
  const have = target.cells.filter(c => letters[c]).length;
  return {
    technique: have ? 'Crossing Letters' : 'Fresh Start',
    nudge: have ? `${target.num} ${target.dir} already has ${have} of ${target.cells.length} letters.` : `Try ${target.num} ${target.dir}.`,
    explain: have
      ? `${target.num} ${target.dir}: "${p.clues[target.id]}". You have ${pattern.toUpperCase()}. The crossing answers have done half the work.`
      : `${target.num} ${target.dir}: "${p.clues[target.id]}". Here's its first letter to get you going.`,
    area: target.cells, focus: [cell], evidence: [], move: { cell, letter: p.solution[cell] },
  };
}

// ---------------------------------------------------------------- clue database
/** Parse `answer|easy|hard` lines; returns the DB plus any problems found. */
export function parseClues(text: string): { db: ClueDB; problems: string[] } {
  const db: ClueDB = {};
  const problems: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [a, e, h, ...rest] = line.split('|').map(s => s.trim());
    if (!a || !e || !h || rest.length) { problems.push(`malformed: ${line}`); continue; }
    if (!/^[a-z]{3,9}$/.test(a)) { problems.push(`bad answer: ${a}`); continue; }
    if (db[a]) problems.push(`duplicate: ${a}`);
    for (const c of [e, h]) if (c.toLowerCase().includes(a)) problems.push(`clue contains answer: ${a} / ${c}`);
    db[a] = { e, h };
  }
  return { db, problems };
}
