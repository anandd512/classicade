/**
 * Tiles: a score-attack word puzzle. Everyone gets the same seeded tile bag and a starter word
 * on an 11×11 board. Build words crossword-style from a rack of seven tiles and reach the target
 * score within the turn limit.
 *
 * Board, bonus layout, letter values and tile mix are Classicade's own. The Q tile is a QU tile:
 * one square that spells two letters, so a Q is always playable.
 */
import { type Rng, shuffle } from '../rng';
import type { Grade, Hint, Level } from '../types';

export const SIZE = 11;
export const RACK = 7;
/** The q tile spells QU. Board and rack hold single letters; words are spelled out with this. */
export const spell = (letters: string) => letters.replace(/q/g, 'qu');
/** A dictionary word as tiles: 'quiet' becomes 'qiet'; words with a Q not followed by U can't be played. */
export const toTiles = (word: string) => (/q(?!u)/.test(word) ? null : word.replace(/qu/g, 'q'));
export const FULL_RACK_BONUS = 40;

/** Letter values, scaled to how hard each letter is to use. */
export const VALUES: Record<string, number> = {
  a: 1, e: 1, i: 1, o: 1, n: 1, r: 1, s: 1, t: 1, l: 2, u: 2, d: 2, c: 3, g: 3, m: 3, p: 3,
  b: 4, h: 4, y: 4, f: 5, w: 5, k: 6, v: 6, x: 9, j: 10, q: 10, z: 12,
};
/** 100-tile mix. */
const MIX: Record<string, number> = {
  a: 8, e: 11, i: 8, o: 7, u: 3, b: 2, c: 3, d: 4, f: 2, g: 3, h: 3, j: 1, k: 1, l: 4, m: 3,
  n: 6, p: 2, q: 1, r: 7, s: 6, t: 7, v: 2, w: 2, x: 1, y: 2, z: 1,
};

/** Bonus squares: l = 2× letter, L = 3× letter, w = 2× word, W = 3× word. Eight-fold symmetric. */
export const BONUS: string = (() => {
  const q: Record<string, [number, number][]> = {
    W: [[0, 0]],
    w: [[0, 5], [1, 3], [4, 4]],
    L: [[1, 1], [2, 5], [3, 3]],
    l: [[0, 2], [2, 4], [4, 5]],
  };
  const b = Array.from({ length: SIZE * SIZE }, () => '.');
  const m = SIZE - 1;
  for (const [k, list] of Object.entries(q)) for (const [r, c] of list)
    for (const [a, d] of [[r, c], [c, r]]) for (const [x, y] of [[a, d], [m - a, d], [a, m - d], [m - a, m - d]]) b[x * SIZE + y] = k;
  return b.join('');
})();

export const TILES_LEVELS: Record<Level, { turns: number; factor: number }> = {
  1: { turns: 4, factor: 0.5 },
  2: { turns: 5, factor: 0.62 },
  3: { turns: 5, factor: 0.75 },
  4: { turns: 6, factor: 0.86 },
  5: { turns: 6, factor: 0.97 },
};

export interface TilesPuzzle { bag: string; start: { word: string; cell: number }; turns: number; target: number }
export type Placement = [cell: number, letter: string];
export type TilesMove = { p: Placement[] } | { swap: true };

// ---------------------------------------------------------------- state
export interface TilesState { board: string[]; rack: string[]; bagPos: number; total: number; turns: number; scores: number[] }

export function initialState(p: TilesPuzzle): TilesState {
  const board = Array.from({ length: SIZE * SIZE }, () => '');
  [...p.start.word].forEach((ch, i) => { board[p.start.cell + i] = ch; });
  return { board, rack: [...p.bag.slice(0, RACK)], bagPos: RACK, total: 0, turns: 0, scores: [] };
}

export interface Scored { ok: true; score: number; words: { word: string; cells: number[]; score: number }[]; bonus: boolean }
export interface Rejected { ok: false; error: string; bad?: string[] }

/** Checks a placement against the board and dictionary, and scores it. */
export function scorePlacement(board: string[], placed: Placement[], isWord: (w: string) => boolean): Scored | Rejected {
  if (!placed.length) return { ok: false, error: 'Place some tiles first' };
  const cells = placed.map(([c]) => c);
  if (new Set(cells).size !== cells.length || cells.some(c => c < 0 || c >= SIZE * SIZE || board[c])) return { ok: false, error: 'Tiles must go on empty squares' };
  if (placed.some(([, l]) => !/^[a-z]$/.test(l))) return { ok: false, error: 'Bad tile' };
  const rows = new Set(cells.map(c => Math.floor(c / SIZE))), cols = new Set(cells.map(c => c % SIZE));
  if (rows.size > 1 && cols.size > 1) return { ok: false, error: 'Keep tiles in one row or column' };
  const b = [...board];
  for (const [c, l] of placed) b[c] = l;
  const fresh = new Set(cells);
  const across = rows.size === 1 && (cols.size > 1 || hasNeighbour(b, cells[0], 1));
  const step = across ? 1 : SIZE;
  // Contiguous, including existing tiles in between.
  const sorted = [...cells].sort((x, y) => x - y);
  for (let c = sorted[0]; c <= sorted[sorted.length - 1]; c += step) if (!b[c]) return { ok: false, error: 'Leave no gaps between tiles' };
  const words: Scored['words'] = [];
  const main = wordAt(b, sorted[0], step);
  main.word = spell(main.word);
  if (main.cells.length >= 2) words.push({ word: main.word, cells: main.cells, score: 0 });
  for (const c of cells) {
    const cross = wordAt(b, c, step === 1 ? SIZE : 1);
    if (cross.cells.length >= 2) words.push({ word: spell(cross.word), cells: cross.cells, score: 0 });
  }
  if (!words.length) return { ok: false, error: 'Make a word of two or more letters' };
  if (words.every(w => w.cells.every(c => fresh.has(c)))) return { ok: false, error: 'Connect to the tiles on the board' };
  const bad = words.filter(w => !isWord(w.word)).map(w => w.word);
  if (bad.length) return { ok: false, error: `${bad.map(w => w.toUpperCase()).join(', ')} ${bad.length > 1 ? 'aren’t words' : 'isn’t a word'}`, bad };
  let score = 0;
  for (const w of words) {
    let sum = 0, mult = 1;
    for (const c of w.cells) {
      const v = VALUES[b[c]];
      const k = fresh.has(c) ? BONUS[c] : '.';
      sum += v * (k === 'l' ? 2 : k === 'L' ? 3 : 1);
      if (k === 'w') mult *= 2;
      if (k === 'W') mult *= 3;
    }
    w.score = sum * mult;
    score += w.score;
  }
  const bonus = cells.length === RACK;
  if (bonus) score += FULL_RACK_BONUS;
  return { ok: true, score, words, bonus };
}

function hasNeighbour(b: string[], c: number, step: number) {
  const prev = step === 1 ? (c % SIZE ? c - 1 : -1) : c - SIZE;
  const next = step === 1 ? (c % SIZE < SIZE - 1 ? c + 1 : -1) : c + SIZE;
  return (prev >= 0 && !!b[prev]) || (next >= 0 && next < b.length && !!b[next]);
}
function wordAt(b: string[], c: number, step: number) {
  const inLine = (x: number, y: number) => step === SIZE || Math.floor(x / SIZE) === Math.floor(y / SIZE);
  let s = c;
  while (s - step >= 0 && inLine(s - step, c) && b[s - step]) s -= step;
  const cells: number[] = [];
  for (let k = s; k < b.length && inLine(k, c) && b[k]; k += step) cells.push(k);
  return { word: cells.map(k => b[k]).join(''), cells };
}

const takeFromRack = (rack: string[], letters: string[]) => {
  const r = [...rack];
  for (const l of letters) { const i = r.indexOf(l); if (i < 0) return null; r.splice(i, 1); }
  return r;
};

/** Plays a move on a state. Returns the new state, or an error. */
export function applyMove(p: TilesPuzzle, s: TilesState, m: TilesMove, isWord: (w: string) => boolean): { state: TilesState; result: Scored | null } | { error: string; bad?: string[] } {
  if (s.turns >= p.turns) return { error: 'No turns left' };
  if ('swap' in m) {
    const pos = s.bagPos;
    const rack = [...p.bag.slice(pos, pos + RACK)];
    if (rack.length < RACK) return { error: 'The bag is empty' };
    return { state: { ...s, rack, bagPos: pos + RACK, turns: s.turns + 1, scores: [...s.scores, 0] }, result: null };
  }
  const rest = takeFromRack(s.rack, m.p.map(([, l]) => l));
  if (!rest) return { error: 'Use tiles from your rack' };
  const r = scorePlacement(s.board, m.p, isWord);
  if (!r.ok) return { error: r.error, bad: r.bad };
  const board = [...s.board];
  for (const [c, l] of m.p) board[c] = l;
  const need = RACK - rest.length;
  const rack = [...rest, ...p.bag.slice(s.bagPos, s.bagPos + need)];
  return { state: { board, rack, bagPos: s.bagPos + need, total: s.total + r.score, turns: s.turns + 1, scores: [...s.scores, r.score] }, result: r };
}

/** Replays a move list (untrusted input). */
export function replay(p: TilesPuzzle, moves: unknown, isWord: (w: string) => boolean): TilesState | null {
  if (!Array.isArray(moves) || moves.length > p.turns) return null;
  let s = initialState(p);
  for (const m of moves) {
    if (!m || typeof m !== 'object') return null;
    const mv = m as Record<string, unknown>;
    let move: TilesMove;
    if (mv.swap === true) move = { swap: true };
    else if (Array.isArray(mv.p) && mv.p.length <= RACK && mv.p.every(x => Array.isArray(x) && x.length === 2 && Number.isInteger(x[0]) && typeof x[1] === 'string')) move = { p: mv.p as Placement[] };
    else return null;
    const r = applyMove(p, s, move, isWord);
    if ('error' in r) return null;
    s = r.state;
  }
  return s;
}

// ---------------------------------------------------------------- move generation
export interface Candidate { placed: Placement[]; score: number; words: string[]; bonusSquares: number; crosses: number }

/**
 * Every legal play whose main word comes from `main` (by length) and whose cross words are in
 * `valid`. Sorted best first.
 */
const tileLists = new WeakMap<object, Map<number, string[]>>();
/** Dictionary words regrouped by how many tiles they take (QU counts as one). */
function byTiles(main: Record<number, string[]> | Map<number, string[]>) {
  let m = tileLists.get(main);
  if (!m) {
    m = new Map();
    const lists = main instanceof Map ? [...main.values()] : Object.values(main);
    for (const list of lists) for (const w of list) { const t = toTiles(w); if (!t) continue; if (!m.has(t.length)) m.set(t.length, []); m.get(t.length)!.push(t); }
    tileLists.set(main, m);
  }
  return m;
}

export function generateMoves(board: string[], rack: string[], main: Record<number, string[]> | Map<number, string[]>, valid: (w: string) => boolean): Candidate[] {
  const tiles = byTiles(main);
  const get = (n: number) => tiles.get(n) ?? [];
  const rackCount = new Array(26).fill(0);
  for (const l of rack) rackCount[l.charCodeAt(0) - 97]++;
  const crossMemo = new Map<string, Set<string> | null>();
  // Letters allowed at an empty cell given the perpendicular word it would join (null = any).
  const allowed = (c: number, step: number): Set<string> | null => {
    const key = `${c}:${step}`;
    if (crossMemo.has(key)) return crossMemo.get(key)!;
    const perp = step === 1 ? SIZE : 1;
    const b = board;
    const before: string[] = [], after: string[] = [];
    const same = (x: number) => perp === SIZE || Math.floor(x / SIZE) === Math.floor(c / SIZE);
    for (let k = c - perp; k >= 0 && same(k) && b[k]; k -= perp) before.unshift(b[k]);
    for (let k = c + perp; k < b.length && same(k) && b[k]; k += perp) after.push(b[k]);
    let out: Set<string> | null = null;
    if (before.length || after.length) {
      out = new Set();
      for (let i = 0; i < 26; i++) { const ch = String.fromCharCode(97 + i); if (valid(spell(before.join('') + ch + after.join('')))) out.add(ch); }
    }
    crossMemo.set(key, out);
    return out;
  };
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const step of [1, SIZE]) {
    for (let line = 0; line < SIZE; line++) {
      const cellAt = (i: number) => (step === 1 ? line * SIZE + i : i * SIZE + line);
      for (let s = 0; s < SIZE; s++) {
        if (s > 0 && board[cellAt(s - 1)]) continue;
        for (let e = s + 1; e < SIZE; e++) {
          if (e < SIZE - 1 && board[cellAt(e + 1)]) continue;
          const cells = Array.from({ length: e - s + 1 }, (_, k) => cellAt(s + k));
          const empties = cells.filter(c => !board[c]);
          if (!empties.length || empties.length > rack.length) continue;
          const touches = empties.length < cells.length || empties.some(c => allowed(c, step) !== null);
          if (!touches) continue;
          const allow = cells.map(c => (board[c] ? null : allowed(c, step)));
          for (const w of get(cells.length)) {
            const cnt = [...rackCount];
            let ok = true;
            for (let k = 0; k < cells.length && ok; k++) {
              const ch = w[k], fixed = board[cells[k]];
              if (fixed) { if (fixed !== ch) ok = false; continue; }
              const a = allow[k];
              if (a && !a.has(ch)) { ok = false; continue; }
              if (--cnt[ch.charCodeAt(0) - 97] < 0) ok = false;
            }
            if (!ok) continue;
            const placed: Placement[] = empties.map(c => [c, w[cells.indexOf(c)]]);
            const key = placed.map(x => x.join('')).join(',');
            if (seen.has(key)) continue;
            seen.add(key);
            const r = scorePlacement(board, placed, valid);
            if (!r.ok) continue;
            out.push({ placed, score: r.score, words: r.words.map(x => x.word), bonusSquares: placed.filter(([c]) => BONUS[c] !== '.').length, crosses: r.words.length - 1 });
          }
        }
      }
    }
  }
  return out.sort((a, b) => b.score - a.score || b.placed.length - a.placed.length);
}

/** What kind of play a candidate is, for the coach and for grading. */
export function playKind(c: Candidate): string {
  if (c.placed.length === RACK) return 'Full Rack';
  if (c.crosses >= 2) return 'Parallel Play';
  if (c.placed.some(([cell]) => BONUS[cell] === 'W' || BONUS[cell] === 'w')) return 'Word Bonus';
  if (c.placed.some(([cell]) => BONUS[cell] === 'L' || BONUS[cell] === 'l')) return 'Letter Bonus';
  if (c.crosses === 1) return 'Hook';
  return 'Simple Play';
}

/** Kinds of play, weakest to strongest. */
export const KIND_ORDER = ['Simple Play', 'Hook', 'Letter Bonus', 'Word Bonus', 'Parallel Play', 'Full Rack'];

/** The strongest kind of play among a player's own moves (null if they never placed a word). */
export function strongestPlayed(p: TilesPuzzle, moves: TilesMove[]): string | null {
  let s = initialState(p), best = -1;
  const any = () => true; // the moves were checked against the dictionary when they were played
  for (const m of moves) {
    if ('p' in m) {
      const r = scorePlacement(s.board, m.p, any);
      if (r.ok) best = Math.max(best, KIND_ORDER.indexOf(playKind({ placed: m.p, score: r.score, words: r.words.map(x => x.word), bonusSquares: 0, crosses: r.words.length - 1 })));
    }
    const n = applyMove(p, s, m, any);
    if ('error' in n) break;
    s = n.state;
  }
  return best >= 0 ? KIND_ORDER[best] : null;
}

// ---------------------------------------------------------------- generation
export function makeBag(rng: Rng): string {
  const all = Object.entries(MIX).flatMap(([l, n]) => Array.from({ length: n }, () => l));
  for (let k = 0; k < 50; k++) {
    const bag = shuffle(rng, [...all]);
    // A fair opening rack: 2 to 4 vowels.
    const v = bag.slice(0, RACK).filter(l => 'aeiou'.includes(l)).length;
    if (v >= 2 && v <= 4) return bag.join('');
  }
  return shuffle(rng, all).join('');
}

/**
 * Builds a puzzle: a bag, a starter word through the centre, and a target set from what a greedy
 * player using only everyday words scores.
 */
export function generateTiles(rng: Rng, level: Level, common: Record<number, string[]>, valid: (w: string) => boolean, starters: string[]): { puzzle: TilesPuzzle; grade: Grade } | null {
  const { turns, factor } = TILES_LEVELS[level];
  const bag = makeBag(rng);
  const usable = starters.filter(w => !w.includes('q'));
  const word = usable[Math.floor(rng() * usable.length)];
  const mid = Math.floor(SIZE / 2);
  const offset = Math.floor(rng() * word.length);
  const startCol = Math.min(SIZE - word.length, Math.max(0, mid - offset));
  const p: TilesPuzzle = { bag, start: { word, cell: mid * SIZE + startCol }, turns, target: 0 };
  let s = initialState(p);
  const kinds: Record<string, number> = {};
  for (let t = 0; t < turns; t++) {
    const moves = generateMoves(s.board, s.rack, common, valid);
    if (!moves.length) return null;
    const best = moves[0];
    kinds[playKind(best)] = (kinds[playKind(best)] ?? 0) + 1;
    const r = applyMove(p, s, { p: best.placed }, valid);
    if ('error' in r) return null;
    s = r.state;
  }
  const target = Math.max(20, Math.round((s.total * factor) / 5) * 5);
  const hardest = KIND_ORDER.filter(k => kinds[k]).pop() ?? 'Simple Play';
  return { puzzle: { ...p, target }, grade: { level, score: s.total, techniques: kinds, hardest } };
}

// ---------------------------------------------------------------- hints
export interface TilesMoveHint { placed: Placement[] }

export function tilesHint(p: TilesPuzzle, s: TilesState, common: Record<number, string[]>, valid: (w: string) => boolean): Hint<TilesMoveHint> {
  const moves = generateMoves(s.board, s.rack, common, valid);
  if (!moves.length) {
    return { technique: 'Swap', nudge: 'Nothing fits with this rack.', explain: 'Swap your tiles for a fresh rack. It uses a turn.', area: [], focus: [], evidence: [], move: { placed: [] } };
  }
  const left = p.turns - s.turns, need = p.target - s.total;
  // Prefer a move that wins now; otherwise the best scorer.
  const best = moves.find(m => m.score >= need) ?? moves[0];
  const kind = playKind(best);
  const cells = best.placed.map(([c]) => c);
  const rows = new Set(cells.map(c => Math.floor(c / SIZE)));
  const where = rows.size === 1 && cells.length > 1 ? `row ${Math.floor(cells[0] / SIZE) + 1}` : cells.length > 1 ? `column ${(cells[0] % SIZE) + 1}` : 'one square';
  const main = best.words[0].toUpperCase();
  const extra = best.words.length > 1 ? `, also making ${best.words.slice(1).map(w => w.toUpperCase()).join(', ')}` : '';
  return {
    technique: kind,
    nudge: `There's a ${best.score}-point play in ${where}.` + (left > 1 && best.score < need ? ` You need ${need} more over ${left} turns.` : ''),
    explain: `Play ${main}${extra} for ${best.score} points.`,
    area: cells, focus: cells, evidence: [], move: { placed: best.placed },
  };
}
