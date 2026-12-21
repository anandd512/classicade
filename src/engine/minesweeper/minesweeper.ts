/**
 * Minesweeper with guaranteed no-guess boards. Every board has a fixed safe start cell
 * (an opening), so daily and head-to-head players all face exactly the same board.
 */
import { type Rng, shuffle } from '../rng';
import type { Grade, Hint, Level } from '../types';

export interface MinesPuzzle { w: number; h: number; mines: number[]; start: number }

export const MINES_LEVELS: Record<Level, { w: number; h: number; m: number }> = {
  1: { w: 9, h: 9, m: 10 },
  2: { w: 12, h: 12, m: 22 },
  3: { w: 16, h: 16, m: 40 },
  4: { w: 30, h: 16, m: 99 },
  5: { w: 30, h: 20, m: 130 },
};

const nbCache = new Map<string, number[][]>();
export function neighborsOf(w: number, h: number): number[][] {
  const k = `${w}x${h}`;
  const hit = nbCache.get(k);
  if (hit) return hit;
  const out = Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = (i / w) | 0, o: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && xx < w && yy >= 0 && yy < h) o.push(yy * w + xx);
    }
    return o;
  });
  nbCache.set(k, out);
  return out;
}

/** -1 = mine, otherwise adjacent-mine count. */
export function computeNumbers(p: MinesPuzzle): Int8Array {
  const nb = neighborsOf(p.w, p.h);
  const nums = new Int8Array(p.w * p.h);
  for (const m of p.mines) nums[m] = -1;
  for (const m of p.mines) for (const j of nb[m]) if (nums[j] >= 0) nums[j]++;
  return nums;
}

const cellName = (w: number, i: number) => `R${((i / w) | 0) + 1}C${(i % w) + 1}`;

// ---------------------------------------------------------------- solver state
export interface MState { w: number; h: number; total: number; nums: Int8Array; open: Uint8Array; flag: Uint8Array }

export function floodReveal(s: { w: number; h: number; nums: Int8Array; open: Uint8Array; flag?: Uint8Array }, i: number): number[] {
  const nb = neighborsOf(s.w, s.h);
  const opened: number[] = [];
  const stack = [i];
  while (stack.length) {
    const c = stack.pop()!;
    if (s.open[c] || s.flag?.[c]) continue;
    s.open[c] = 1; opened.push(c);
    if (s.nums[c] === 0) for (const j of nb[c]) if (!s.open[j]) stack.push(j);
  }
  return opened;
}

export interface MStep { technique: string; safe: number[]; mines: number[]; focus: number[]; text: string }

function unknownNb(s: MState, nb: number[][], i: number) { return nb[i].filter(j => !s.open[j] && !s.flag[j]); }
function flagNb(s: MState, nb: number[][], i: number) { let k = 0; for (const j of nb[i]) if (s.flag[j]) k++; return k; }

function basic(s: MState): MStep | null {
  const nb = neighborsOf(s.w, s.h);
  for (let i = 0; i < s.nums.length; i++) {
    if (!s.open[i] || s.nums[i] <= 0) continue;
    const u = unknownNb(s, nb, i);
    if (!u.length) continue;
    const r = s.nums[i] - flagNb(s, nb, i);
    if (r === 0) return { technique: 'Satisfied Number', safe: u, mines: [], focus: [i], text: `The ${s.nums[i]} at ${cellName(s.w, i)} already touches all ${s.nums[i]} of its mines, so its other neighbours are safe.` };
    if (r === u.length) return { technique: 'Forced Mines', safe: [], mines: u, focus: [i], text: `The ${s.nums[i]} at ${cellName(s.w, i)} has exactly ${r} hidden neighbour${r > 1 ? 's' : ''} left for ${r} mine${r > 1 ? 's' : ''}, so ${r > 1 ? 'they are all mines' : 'it is a mine'}.` };
  }
  return null;
}

function pattern(s: MState): MStep | null {
  const nb = neighborsOf(s.w, s.h);
  for (let a = 0; a < s.nums.length; a++) {
    if (!s.open[a] || s.nums[a] <= 0) continue;
    const ua = unknownNb(s, nb, a);
    if (!ua.length) continue;
    const ra = s.nums[a] - flagNb(s, nb, a);
    const ax = a % s.w, ay = (a / s.w) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (!dx && !dy) continue;
      const bx = ax + dx, by = ay + dy;
      if (bx < 0 || by < 0 || bx >= s.w || by >= s.h) continue;
      const b = by * s.w + bx;
      if (!s.open[b] || s.nums[b] <= 0) continue;
      const ub = unknownNb(s, nb, b);
      if (!ub.length) continue;
      const rb = s.nums[b] - flagNb(s, nb, b);
      const setA = new Set(ua);
      const shared = ub.filter(x => setA.has(x));
      if (!shared.length) continue;
      const onlyA = ua.length - shared.length;
      const onlyB = ub.filter(x => !setA.has(x));
      if (!onlyB.length) continue;
      const minShared = Math.max(0, ra - onlyA);
      const maxShared = Math.min(ra, shared.length, rb);
      const minOnlyB = rb - maxShared, maxOnlyB = rb - minShared;
      const pat = `${s.nums[a]}-${s.nums[b]}`;
      if (maxOnlyB === 0) return { technique: 'Pattern', safe: onlyB, mines: [], focus: [a, b], text: `Compare ${cellName(s.w, a)} and ${cellName(s.w, b)} (a ${pat} pattern). The mines ${cellName(s.w, b)} still needs must come from the cells it shares with ${cellName(s.w, a)}, so its other hidden neighbours are safe.` };
      if (minOnlyB === onlyB.length) return { technique: 'Pattern', safe: [], mines: onlyB, focus: [a, b], text: `Compare ${cellName(s.w, a)} and ${cellName(s.w, b)} (a ${pat} pattern). The shared cells can hold at most ${maxShared} mine${maxShared === 1 ? '' : 's'}, so ${cellName(s.w, b)}'s remaining neighbours must all be mines.` };
    }
  }
  return null;
}

interface Comp { cells: number[]; cons: { cell: number; vars: number[]; need: number }[] }

function frontier(s: MState): Comp[] {
  const nb = neighborsOf(s.w, s.h);
  const cons: { cell: number; vars: number[]; need: number }[] = [];
  for (let i = 0; i < s.nums.length; i++) {
    if (!s.open[i] || s.nums[i] <= 0) continue;
    const u = unknownNb(s, nb, i);
    if (u.length) cons.push({ cell: i, vars: u, need: s.nums[i] - flagNb(s, nb, i) });
  }
  // union-find over cells via constraints
  const parent = new Map<number, number>();
  const find = (x: number): number => { let p = parent.get(x)!; while (p !== parent.get(p)) p = parent.get(p)!; parent.set(x, p); return p; };
  for (const c of cons) for (const v of c.vars) if (!parent.has(v)) parent.set(v, v);
  for (const c of cons) for (let k = 1; k < c.vars.length; k++) { const a = find(c.vars[0]), b = find(c.vars[k]); if (a !== b) parent.set(a, b); }
  const groups = new Map<number, Comp>();
  for (const v of parent.keys()) { const r = find(v); if (!groups.has(r)) groups.set(r, { cells: [], cons: [] }); groups.get(r)!.cells.push(v); }
  for (const c of cons) groups.get(find(c.vars[0]))!.cons.push(c);
  return [...groups.values()];
}

/** Enumerate a component's consistent mine assignments. Returns per-count tallies. */
function enumerate(comp: Comp, budget = 200000): { byCount: Map<number, { n: number; mineHits: number[] }> } | null {
  const idx = new Map(comp.cells.map((c, k) => [c, k]));
  // order cells to keep constraints tight: BFS order via constraints
  const cellCons: number[][] = comp.cells.map(() => []);
  comp.cons.forEach((c, ci) => c.vars.forEach(v => cellCons[idx.get(v)!].push(ci)));
  const assign = new Int8Array(comp.cells.length).fill(-1);
  const placed = comp.cons.map(() => 0), left = comp.cons.map(c => c.vars.length);
  const byCount = new Map<number, { n: number; mineHits: number[] }>();
  let nodes = 0, mines = 0;
  const ok = (ci: number) => placed[ci] <= comp.cons[ci].need && placed[ci] + left[ci] >= comp.cons[ci].need;
  const rec = (k: number): boolean => {
    if (++nodes > budget) return false;
    if (k === comp.cells.length) {
      let e = byCount.get(mines);
      if (!e) { e = { n: 0, mineHits: new Array(comp.cells.length).fill(0) }; byCount.set(mines, e); }
      e.n++;
      for (let j = 0; j < assign.length; j++) if (assign[j]) e.mineHits[j]++;
      return true;
    }
    for (const v of [0, 1]) {
      assign[k] = v;
      let good = true;
      for (const ci of cellCons[k]) { left[ci]--; placed[ci] += v; }
      for (const ci of cellCons[k]) if (!ok(ci)) { good = false; break; }
      mines += v;
      const cont = good ? rec(k + 1) : true;
      mines -= v;
      for (const ci of cellCons[k]) { left[ci]++; placed[ci] -= v; }
      assign[k] = -1;
      if (!cont) return false;
    }
    return true;
  };
  return rec(0) ? { byCount } : null;
}

function enumerationStep(s: MState, useCount: boolean): MStep | null {
  const comps = frontier(s);
  const remaining = s.total - s.flag.reduce((a, b) => a + b, 0);
  const frontierCells = new Set(comps.flatMap(c => c.cells));
  let interior = 0;
  for (let i = 0; i < s.nums.length; i++) if (!s.open[i] && !s.flag[i] && !frontierCells.has(i)) interior++;
  const results = comps.map(c => (c.cells.length <= 60 ? enumerate(c) : null));
  for (let k = 0; k < comps.length; k++) {
    const r = results[k];
    if (!r) continue;
    const comp = comps[k];
    let entries = [...r.byCount.entries()];
    if (useCount) {
      // Endgame mine counting: only when the whole board's unknowns are this single component.
      if (comps.length !== 1 || interior !== 0) continue;
      entries = entries.filter(([m]) => m === remaining);
      if (!entries.length) continue;
    }
    const total = entries.reduce((a, [, e]) => a + e.n, 0);
    const hits = comp.cells.map((_, j) => entries.reduce((a, [, e]) => a + e.mineHits[j], 0));
    const safe = comp.cells.filter((_, j) => hits[j] === 0);
    const mines = comp.cells.filter((_, j) => hits[j] === total);
    if (safe.length || mines.length) {
      const focus = comp.cons.map(c => c.cell);
      return useCount
        ? { technique: 'Mine Count', safe, mines, focus, text: `Only ${remaining} mine${remaining === 1 ? '' : 's'} remain. Of every way to fit them around these numbers, ${safe.length ? `${cellList(s.w, safe)} ${safe.length > 1 ? 'are' : 'is'} never a mine` : `${cellList(s.w, mines)} ${mines.length > 1 ? 'are' : 'is'} always a mine`}.` }
        : { technique: 'Frontier Logic', safe, mines, focus, text: `Try every arrangement of mines that satisfies the numbers along this edge. In all of them, ${safe.length ? `${cellList(s.w, safe)} ${safe.length > 1 ? 'stay' : 'stays'} safe` : `${cellList(s.w, mines)} ${mines.length > 1 ? 'are mines' : 'is a mine'}`}.` };
    }
  }
  // Global count: all frontier minimums exhaust the remaining mines => interior is safe.
  if (useCount && interior > 0 && results.every(Boolean)) {
    const minF = results.reduce((a, r) => a + Math.min(...r!.byCount.keys()), 0);
    const maxF = results.reduce((a, r) => a + Math.max(...r!.byCount.keys()), 0);
    const inner: number[] = [];
    for (let i = 0; i < s.nums.length; i++) if (!s.open[i] && !s.flag[i] && !frontierCells.has(i)) inner.push(i);
    if (minF === remaining) return { technique: 'Mine Count', safe: inner, mines: [], focus: [], text: `The numbers along the edge already need all ${remaining} remaining mines, so every cell away from the edge is safe.` };
    if (maxF + interior === remaining) return { technique: 'Mine Count', safe: [], mines: inner, focus: [], text: `Even at most, the edge can hold only ${maxF} mines, so the ${interior} hidden interior cells must all be mines.` };
  }
  return null;
}

const cellList = (w: number, cs: number[]) => (cs.length > 4 ? `${cs.slice(0, 3).map(c => cellName(w, c)).join(', ')} and ${cs.length - 3} more` : cs.map(c => cellName(w, c)).join(', '));

const TECHS: { name: string; tier: number; weight: number; fn: (s: MState) => MStep | null }[] = [
  { name: 'Basic', tier: 1, weight: 1, fn: basic },
  { name: 'Pattern', tier: 2, weight: 6, fn: pattern },
  { name: 'Frontier Logic', tier: 3, weight: 18, fn: s => enumerationStep(s, false) },
  { name: 'Mine Count', tier: 4, weight: 25, fn: s => enumerationStep(s, true) },
];
const TIER: Record<string, number> = { 'Satisfied Number': 1, 'Forced Mines': 1, Pattern: 2, 'Frontier Logic': 3, 'Mine Count': 4 };
const WEIGHT: Record<string, number> = { 'Satisfied Number': 1, 'Forced Mines': 1, Pattern: 6, 'Frontier Logic': 18, 'Mine Count': 25 };

export function nextMStep(s: MState, maxTier = 4): MStep | null {
  for (const t of TECHS) { if (t.tier > maxTier) break; const st = t.fn(s); if (st) return st; }
  return null;
}

export function applyMStep(s: MState, st: MStep) {
  for (const m of st.mines) s.flag[m] = 1;
  for (const c of st.safe) floodReveal(s, c);
}

export function newMState(p: MinesPuzzle): MState {
  return { w: p.w, h: p.h, total: p.mines.length, nums: computeNumbers(p), open: new Uint8Array(p.w * p.h), flag: new Uint8Array(p.w * p.h) };
}

export function minesLogicSolve(p: MinesPuzzle, maxTier = 4) {
  const s = newMState(p);
  floodReveal(s, p.start);
  const counts: Record<string, number> = {};
  let hardestTier = 1, hardest = 'Satisfied Number', score = 0;
  const safeTotal = p.w * p.h - p.mines.length;
  for (let it = 0; it < 5000; it++) {
    if (s.open.reduce((a, b) => a + b, 0) === safeTotal) return { solved: true, counts, hardestTier, hardest, score };
    const st = nextMStep(s, maxTier);
    if (!st) break;
    counts[st.technique] = (counts[st.technique] ?? 0) + 1;
    const t = TIER[st.technique];
    if (t > hardestTier) { hardestTier = t; hardest = st.technique; }
    score += WEIGHT[st.technique];
    applyMStep(s, st);
  }
  return { solved: false, counts, hardestTier, hardest, score };
}

// ---------------------------------------------------------------- generation
const ACCEPT: Record<Level, (t: number, c: Record<string, number>) => boolean> = {
  1: t => t === 1,
  2: t => t <= 2,
  3: (t, c) => t <= 3 && (c.Pattern ?? 0) >= 2,
  // The big boards must be hard because of the reasoning they need, not just their size:
  // Expert sits in the top quarter for patterns, World-Class adds several frontier deductions.
  4: (t, c) => t <= 4 && (c.Pattern ?? 0) >= 13,
  5: (t, c) => t >= 3 && (c.Pattern ?? 0) >= 18 && (c['Frontier Logic'] ?? 0) + (c['Mine Count'] ?? 0) >= 3,
};

export function generateMines(rng: Rng, level: Level): { puzzle: MinesPuzzle; grade: Grade } | null {
  const { w, h, m } = MINES_LEVELS[level];
  // Start near (not on) the centre so the opening feels natural.
  const sx = Math.floor(w * (0.3 + rng() * 0.4)), sy = Math.floor(h * (0.3 + rng() * 0.4));
  const start = sy * w + sx;
  const nb = neighborsOf(w, h);
  const banned = new Set([start, ...nb[start]]);
  const pool = shuffle(rng, Array.from({ length: w * h }, (_, i) => i).filter(i => !banned.has(i)));
  const mines = pool.slice(0, m).sort((a, b) => a - b);
  const puzzle = { w, h, mines, start };
  const r = minesLogicSolve(puzzle);
  if (!r.solved || !ACCEPT[level](r.hardestTier, r.counts)) return null;
  return { puzzle, grade: { level, score: r.score, techniques: r.counts, hardest: r.hardest } };
}

// ---------------------------------------------------------------- hints
export interface MinesMove { reveal: number[]; flag: number[]; unflag: number[] }

export function minesHint(p: MinesPuzzle, open: ArrayLike<number>, flags: ArrayLike<number>): Hint<MinesMove> {
  const mineSet = new Set(p.mines);
  const badFlag = Array.from(flags).findIndex((f, i) => f && !mineSet.has(i));
  if (badFlag >= 0) {
    return {
      technique: 'Check your flags', nudge: 'One of your flags is suspicious.',
      explain: `The flag on ${cellName(p.w, badFlag)} is not on a mine. Remove it, because a wrong flag poisons every count around it.`,
      area: [badFlag, ...neighborsOf(p.w, p.h)[badFlag]], focus: [badFlag], evidence: [], move: { reveal: [], flag: [], unflag: [badFlag] },
    };
  }
  const s = newMState(p);
  for (let i = 0; i < open.length; i++) if (open[i]) s.open[i] = 1;
  for (let i = 0; i < flags.length; i++) if (flags[i]) s.flag[i] = 1;
  if (!s.open.some(Boolean)) {
    return { technique: 'Start', nudge: 'Begin on the marked start cell.', explain: 'Every board has a guaranteed safe opening, marked with a ring.', area: [p.start], focus: [p.start], evidence: [], move: { reveal: [p.start], flag: [], unflag: [] } };
  }
  // Prefer the simplest deduction that opens a safe cell.
  const st = nextMStep(s);
  if (!st) {
    const safe = Array.from({ length: p.w * p.h }, (_, i) => i).find(i => !s.open[i] && !mineSet.has(i))!;
    return { technique: 'Reveal', nudge: 'Here is a free safe cell.', explain: `${cellName(p.w, safe)} is safe.`, area: [safe], focus: [safe], evidence: [], move: { reveal: [safe], flag: [], unflag: [] } };
  }
  const nb = neighborsOf(p.w, p.h);
  const area = [...new Set(st.focus.flatMap(f => [f, ...nb[f]]))];
  return {
    technique: st.technique,
    nudge: st.safe.length ? 'There is a provably safe cell near the highlighted numbers.' : 'The highlighted numbers pin down a mine.',
    explain: st.text, area, focus: st.safe.length ? st.safe : st.mines, evidence: st.focus,
    move: { reveal: st.safe, flag: st.mines, unflag: [] },
  };
}
