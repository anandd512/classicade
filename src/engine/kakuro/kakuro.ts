/**
 * Kakuro: a crossword of sums. Every run of white cells adds up to its clue, using digits
 * 1-9 with no repeats inside a run.
 *
 * Grid: '#' block, '.' white. Clue sums are keyed by the block cell they sit in:
 * `across[b]` is the sum of the run to the right of b, `down[b]` of the run below b.
 */
import type { Rng } from '../rng';
import type { Grade, Hint, Level } from '../types';
import { digitsOf, popcount } from '../sudoku/sudoku';

export interface KakuroPuzzle { w: number; h: number; grid: string; across: Record<number, number>; down: Record<number, number>; solution: string }
export interface Run { id: number; cells: number[]; sum: number; dir: 'across' | 'down'; clue: number }

const ALL = 0x3fe;
const bit = (d: number) => 1 << d;

/** COMBOS[len][sum] = every set of `len` distinct digits 1-9 adding to `sum`, as bitmasks. */
export const COMBOS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
for (let m = 0; m < 512; m++) {
  const mask = m << 1;
  const ds = digitsOf(mask);
  COMBOS[ds.length][ds.reduce((a, b) => a + b, 0)].push(mask);
}

// ---------------------------------------------------------------- geometry
interface Geo { runs: Run[]; cellRuns: Map<number, [number, number]>; whites: number[] }
const geoCache = new Map<string, Geo>();

export function kakuroGeometry(p: Pick<KakuroPuzzle, 'w' | 'h' | 'grid' | 'across' | 'down'>): Geo {
  const key = `${p.w}:${p.grid}:${JSON.stringify(p.across)}:${JSON.stringify(p.down)}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const runs: Run[] = [];
  const cellRuns = new Map<number, [number, number]>();
  const whites: number[] = [];
  for (let i = 0; i < p.w * p.h; i++) if (p.grid[i] === '.') { whites.push(i); cellRuns.set(i, [-1, -1]); }
  for (let i = 0; i < p.w * p.h; i++) {
    if (p.grid[i] !== '#') continue;
    const r = Math.floor(i / p.w), c = i % p.w;
    if (c + 1 < p.w && p.grid[i + 1] === '.') {
      const cells: number[] = [];
      for (let k = c + 1; k < p.w && p.grid[r * p.w + k] === '.'; k++) cells.push(r * p.w + k);
      const id = runs.length;
      runs.push({ id, cells, sum: p.across[i] ?? 0, dir: 'across', clue: i });
      for (const x of cells) cellRuns.get(x)![0] = id;
    }
    if (r + 1 < p.h && p.grid[i + p.w] === '.') {
      const cells: number[] = [];
      for (let k = r + 1; k < p.h && p.grid[k * p.w + c] === '.'; k++) cells.push(k * p.w + c);
      const id = runs.length;
      runs.push({ id, cells, sum: p.down[i] ?? 0, dir: 'down', clue: i });
      for (const x of cells) cellRuns.get(x)![1] = id;
    }
  }
  const geo = { runs, cellRuns, whites };
  if (geoCache.size > 64) geoCache.clear();
  geoCache.set(key, geo);
  return geo;
}

export const cellName = (w: number, i: number) => `R${Math.floor(i / w) + 1}C${(i % w) + 1}`;
export const runName = (w: number, run: Run) => `the ${run.dir} run of ${run.sum} at ${cellName(w, run.cells[0])}`;

// ---------------------------------------------------------------- brute force
/** Counts solutions up to `limit` (exact run feasibility via the combination table).
 * `budget` caps the search: past it, `exhausted` is true and the count is unreliable. */
export function countKakuro(p: KakuroPuzzle, limit = 2, budget = 400_000): { count: number; solution: number[] | null; solutions: number[][]; exhausted: boolean; nodes: number } {
  const geo = kakuroGeometry(p);
  const vals = new Array(p.w * p.h).fill(0);
  const used = geo.runs.map(() => 0), left = geo.runs.map(r => r.cells.length), rem = geo.runs.map(r => r.sum);
  let count = 0, nodes = 0, exhausted = false;
  const solutions: number[][] = [];
  const fits = (run: number, d: number) => {
    const k = left[run] - 1, s = rem[run] - d;
    if (s < 0) return false;
    if (k === 0) return s === 0;
    if (s > 45) return false;
    const u = used[run] | bit(d);
    return COMBOS[k][s].some(m => !(m & u));
  };
  const candOf = (c: number) => {
    const [a, d] = geo.cellRuns.get(c)!;
    let m = ALL & ~used[a] & ~used[d];
    let out = 0;
    for (const x of digitsOf(m)) if (fits(a, x) && fits(d, x)) out |= bit(x);
    return out;
  };
  const rec = (): boolean => {
    if (++nodes > budget) { exhausted = true; return true; }
    let best = -1, bestMask = 0, bestN = 10;
    for (const c of geo.whites) {
      if (vals[c]) continue;
      const m = candOf(c);
      const n = popcount(m);
      if (!n) return false;
      if (n < bestN) { best = c; bestMask = m; bestN = n; if (n === 1) break; }
    }
    if (best < 0) { count++; solutions.push(vals.slice()); return count >= limit; }
    const [a, d] = geo.cellRuns.get(best)!;
    for (const x of digitsOf(bestMask)) {
      vals[best] = x; used[a] |= bit(x); used[d] |= bit(x); left[a]--; left[d]--; rem[a] -= x; rem[d] -= x;
      const stop = rec();
      vals[best] = 0; used[a] &= ~bit(x); used[d] &= ~bit(x); left[a]++; left[d]++; rem[a] += x; rem[d] += x;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return { count, solution: solutions[0] ?? null, solutions, exhausted, nodes };
}

// ---------------------------------------------------------------- logic solver
export interface KState { vals: number[]; cand: number[] }
export interface KStep { technique: string; place?: [number, number]; elims: [number, number][]; area: number[]; focus: number[]; text: string }

/**
 * Candidate state. By default (as a person starts) every empty cell may hold any digit its runs
 * haven't used yet; the solver then earns each restriction as a named step (Unique Sum,
 * Combination Check...). `narrowed` pre-applies every run's possible combinations instead:
 * that's what the in-game "Fill all candidates" button gives the player.
 */
export function initKState(p: KakuroPuzzle, values?: ArrayLike<number>, narrowed = false): KState {
  const geo = kakuroGeometry(p);
  const vals = values ? Array.from(values) : new Array(p.w * p.h).fill(0);
  const cand = new Array(p.w * p.h).fill(0);
  for (const c of geo.whites) {
    if (vals[c]) continue;
    let m = ALL;
    for (const r of geo.cellRuns.get(c)!) {
      const run = geo.runs[r];
      if (narrowed) {
        let any = 0;
        for (const combo of COMBOS[run.cells.length][run.sum] ?? []) any |= combo;
        m &= any;
      }
      for (const x of run.cells) if (vals[x]) m &= ~bit(vals[x]);
    }
    cand[c] = m;
  }
  return { vals, cand };
}

function place(geo: Geo, s: KState, c: number, d: number) {
  s.vals[c] = d; s.cand[c] = 0;
  for (const r of geo.cellRuns.get(c)!) for (const x of geo.runs[r].cells) s.cand[x] &= ~bit(d);
}
export function applyKStep(p: KakuroPuzzle, s: KState, st: KStep) {
  for (const [c, d] of st.elims) s.cand[c] &= ~bit(d);
  if (st.place) place(kakuroGeometry(p), s, st.place[0], st.place[1]);
}

/** Combinations of a run still possible given its placed digits and its cells' candidates. */
function validCombos(run: Run, s: KState): number[] {
  let placed = 0;
  const empties: number[] = [];
  for (const c of run.cells) { if (s.vals[c]) placed |= bit(s.vals[c]); else empties.push(c); }
  return (COMBOS[run.cells.length][run.sum] ?? []).filter(m => {
    if ((m & placed) !== placed) return false;
    const need = m & ~placed;
    let union = 0;
    for (const c of empties) { if (!(s.cand[c] & need)) return false; union |= s.cand[c] & need; }
    return (union & need) === need;
  });
}

type Tech = (p: KakuroPuzzle, geo: Geo, s: KState) => KStep | null;
const fmt = (m: number) => `{${digitsOf(m).join(',')}}`;

const lastCell: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    const empties = run.cells.filter(c => !s.vals[c]);
    if (empties.length !== 1) continue;
    const d = run.sum - run.cells.reduce((a, c) => a + s.vals[c], 0);
    if (d < 1 || d > 9 || !(s.cand[empties[0]] & bit(d))) continue;
    return { technique: 'Last Cell', place: [empties[0], d], elims: [], area: run.cells, focus: empties,
      text: `${cap(runName(p.w, run))} needs ${run.sum}. Its other cells already add up to ${run.sum - d}, so the last cell is ${d}.` };
  }
  return null;
};

const nakedSingle: Tech = (p, geo, s) => {
  for (const c of geo.whites) {
    if (s.vals[c] || popcount(s.cand[c]) !== 1) continue;
    const d = digitsOf(s.cand[c])[0];
    const [a, dn] = geo.cellRuns.get(c)!;
    return { technique: 'Crossing Runs', place: [c, d], elims: [], area: [...geo.runs[a].cells, ...geo.runs[dn].cells], focus: [c],
      text: `${cellName(p.w, c)} sits in two runs. Only ${d} works for both of them, so it must be ${d}.` };
  }
  return null;
};

const uniqueSum: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    const all = COMBOS[run.cells.length][run.sum] ?? [];
    if (all.length !== 1) continue;
    const combo = all[0];
    const elims: [number, number][] = [];
    for (const c of run.cells) if (!s.vals[c]) for (const d of digitsOf(s.cand[c] & ~combo)) elims.push([c, d]);
    if (elims.length) return { technique: 'Unique Sum', elims, area: run.cells, focus: [...new Set(elims.map(e => e[0]))],
      text: `${run.sum} in ${run.cells.length} cells can only be made one way: ${fmt(combo)}. Every other digit is out for ${runName(p.w, run)}.` };
  }
  return null;
};

const comboCheck: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    if (run.cells.every(c => s.vals[c])) continue;
    const combos = validCombos(run, s);
    let allowed = 0;
    for (const m of combos) allowed |= m;
    const elims: [number, number][] = [];
    for (const c of run.cells) if (!s.vals[c]) for (const d of digitsOf(s.cand[c] & ~allowed)) elims.push([c, d]);
    if (elims.length) {
      const list = combos.map(fmt).join(' or ');
      return { technique: 'Combination Check', elims, area: run.cells, focus: [...new Set(elims.map(e => e[0]))],
        text: `Given what fits its cells, ${runName(p.w, run)} can only be ${list}. Digits in none of those can go.` };
    }
  }
  return null;
};

const hiddenSingle: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    const combos = validCombos(run, s);
    if (!combos.length) continue;
    let required = ALL;
    for (const m of combos) required &= m;
    for (const c of run.cells) if (s.vals[c]) required &= ~bit(s.vals[c]);
    for (const d of digitsOf(required)) {
      const spots = run.cells.filter(c => !s.vals[c] && s.cand[c] & bit(d));
      if (spots.length === 1) return { technique: 'Required Digit', place: [spots[0], d], elims: [], area: run.cells, focus: spots,
        text: `Every way to make ${runName(p.w, run)} uses a ${d}, and only ${cellName(p.w, spots[0])} can take it.` };
    }
  }
  return null;
};

const nakedPair: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    const empties = run.cells.filter(c => !s.vals[c]);
    for (let i = 0; i < empties.length; i++) for (let j = i + 1; j < empties.length; j++) {
      const m = s.cand[empties[i]];
      if (popcount(m) !== 2 || s.cand[empties[j]] !== m) continue;
      const elims: [number, number][] = [];
      for (const c of empties) if (c !== empties[i] && c !== empties[j]) for (const d of digitsOf(s.cand[c] & m)) elims.push([c, d]);
      if (elims.length) return { technique: 'Run Pair', elims, area: run.cells, focus: [empties[i], empties[j]],
        text: `${cellName(p.w, empties[i])} and ${cellName(p.w, empties[j])} can only be ${fmt(m)}, so those two digits are taken in ${runName(p.w, run)}.` };
    }
  }
  return null;
};

/** Every arrangement of a run's empty cells that hits the sum: digits never used at a cell go. */
const permutation: Tech = (p, geo, s) => {
  for (const run of geo.runs) {
    const empties = run.cells.filter(c => !s.vals[c]);
    if (empties.length < 2) continue;
    let used = 0, sum = 0;
    for (const c of run.cells) if (s.vals[c]) { used |= bit(s.vals[c]); sum += s.vals[c]; }
    const seen = empties.map(() => 0);
    const pick: number[] = [];
    const rec = (k: number, u: number, left: number) => {
      if (k === empties.length) { if (left === 0) pick.forEach((d, i) => (seen[i] |= bit(d))); return; }
      for (const d of digitsOf(s.cand[empties[k]] & ~u)) if (d <= left) { pick[k] = d; rec(k + 1, u | bit(d), left - d); }
    };
    rec(0, used, run.sum - sum);
    const elims: [number, number][] = [];
    empties.forEach((c, i) => { for (const d of digitsOf(s.cand[c] & ~seen[i])) elims.push([c, d]); });
    // Checking every filling is easy by eye for 2-3 open cells, hard for longer runs.
    if (elims.length) return { technique: empties.length <= 3 ? 'Small Run Check' : 'Full Run Check', elims, area: run.cells, focus: [...new Set(elims.map(e => e[0]))],
      text: `Try every way to fill ${runName(p.w, run)} with its remaining candidates. ${elims.map(([c, d]) => `${d} never fits ${cellName(p.w, c)}`).slice(0, 3).join('; ')}${elims.length > 3 ? '; and more' : ''}.` };
  }
  return null;
};

function propagate(p: KakuroPuzzle, geo: Geo, s: KState): string | null {
  for (let guard = 0; guard < 400; guard++) {
    for (const c of geo.whites) if (!s.vals[c] && !s.cand[c]) return `${cellName(p.w, c)} is left with no digit`;
    for (const run of geo.runs) if (!validCombos(run, s).length) return `${runName(p.w, run)} can no longer add up`;
    const st = lastCell(p, geo, s) ?? nakedSingle(p, geo, s) ?? comboCheck(p, geo, s) ?? hiddenSingle(p, geo, s);
    if (!st) return null;
    applyKStep(p, s, st);
  }
  return null;
}

const whatIf: Tech = (p, geo, s) => {
  const cells = geo.whites.filter(c => !s.vals[c] && popcount(s.cand[c]) <= 3).sort((a, b) => popcount(s.cand[a]) - popcount(s.cand[b]));
  for (const c of cells) for (const d of digitsOf(s.cand[c])) {
    const t: KState = { vals: s.vals.slice(), cand: s.cand.slice() };
    place(geo, t, c, d);
    const why = propagate(p, geo, t);
    if (why) return { technique: 'What-If', elims: [[c, d]], area: [c], focus: [c],
      text: `Suppose ${cellName(p.w, c)} were ${d}. Following the forced moves, ${why}. So it can't be ${d}.` };
  }
  return null;
};

const TECHS: { tech: Tech; tier: number; weight: number }[] = [
  { tech: lastCell, tier: 1, weight: 1 },
  { tech: nakedSingle, tier: 1, weight: 2 },
  { tech: uniqueSum, tier: 1, weight: 3 },
  { tech: comboCheck, tier: 2, weight: 8 },
  { tech: hiddenSingle, tier: 2, weight: 8 },
  { tech: nakedPair, tier: 3, weight: 18 },
  { tech: permutation, tier: 4, weight: 30 },
  { tech: whatIf, tier: 5, weight: 70 },
];
const TIER: Record<string, number> = { 'Last Cell': 1, 'Crossing Runs': 1, 'Unique Sum': 1, 'Combination Check': 2, 'Required Digit': 2, 'Run Pair': 3, 'Small Run Check': 3, 'Full Run Check': 4, 'What-If': 5 };
const WEIGHT: Record<string, number> = { 'Last Cell': 1, 'Crossing Runs': 2, 'Unique Sum': 3, 'Combination Check': 6, 'Required Digit': 8, 'Run Pair': 18, 'Small Run Check': 16, 'Full Run Check': 30, 'What-If': 70 };

export function nextKStep(p: KakuroPuzzle, s: KState): KStep | null {
  const geo = kakuroGeometry(p);
  for (const t of TECHS) { const st = t.tech(p, geo, s); if (st) return st; }
  return null;
}

export function kakuroLogicSolve(p: KakuroPuzzle) {
  const geo = kakuroGeometry(p);
  const s = initKState(p);
  const counts: Record<string, number> = {};
  let hardestTier = 0, hardest = 'Last Cell', score = 0;
  for (let i = 0; i < 2000; i++) {
    if (geo.whites.every(c => s.vals[c])) return { solved: true, counts, hardestTier, hardest, score };
    const st = nextKStep(p, s);
    if (!st) break;
    counts[st.technique] = (counts[st.technique] ?? 0) + 1;
    if (TIER[st.technique] > hardestTier) { hardestTier = TIER[st.technique]; hardest = st.technique; }
    score += WEIGHT[st.technique];
    applyKStep(p, s, st);
  }
  return { solved: false, counts, hardestTier, hardest, score };
}

// ---------------------------------------------------------------- generation
export const KAKURO_SIZES: Record<Level, [number, number]> = { 1: [5, 5], 2: [7, 7], 3: [8, 8], 4: [9, 9], 5: [10, 10] };
const BLOCK_P: Record<Level, number> = { 1: 0.15, 2: 0.2, 3: 0.24, 4: 0.24, 5: 0.24 };
/** Levels are set by technique; grid size (KAKURO_SIZES) adds the search load. */
const ACCEPT: Record<Level, (t: number, c: Record<string, number>) => boolean> = {
  1: t => t <= 2,
  2: t => t <= 2,
  3: t => t === 3,
  4: t => t === 4,
  5: (t, c) => t === 5 || (t === 4 && (c['Full Run Check'] ?? 0) >= 4),
};

/** Max run length per level: shorter runs make fairer, more human-sized clues. */
const MAX_RUN: Record<Level, number> = { 1: 4, 2: 5, 3: 5, 4: 6, 5: 6 };

/**
 * Builds a symmetric block layout constructively: start open, split runs that are too long,
 * then add mirrored block pairs one at a time, keeping a pair only if the layout stays valid
 * (no 1-cell runs, no run over the cap, all white cells connected).
 */
function makePattern(rng: Rng, w: number, h: number, density: number, maxRun = 9): boolean[] | null {
  const block = new Array(w * h).fill(false);
  for (let c = 0; c < w; c++) block[c] = true;
  for (let r = 0; r < h; r++) block[r * w] = true;
  const mirror = (i: number) => (h - Math.floor(i / w)) * w + (w - (i % w));
  const interior: number[] = [];
  for (let r = 1; r < h; r++) for (let c = 1; c < w; c++) interior.push(r * w + c);

  const runLens = () => {
    const across = new Array(w * h).fill(0), down = new Array(w * h).fill(0);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; ) {
      if (block[r * w + c]) { c++; continue; }
      let e = c; while (e < w && !block[r * w + e]) e++;
      for (let k = c; k < e; k++) across[r * w + k] = e - c;
      c = e;
    }
    for (let c = 0; c < w; c++) for (let r = 0; r < h; ) {
      if (block[r * w + c]) { r++; continue; }
      let e = r; while (e < h && !block[e * w + c]) e++;
      for (let k = r; k < e; k++) down[k * w + c] = e - r;
      r = e;
    }
    return { across, down };
  };
  const connected = () => {
    const whites = interior.filter(i => !block[i]);
    if (!whites.length) return false;
    const seen = new Set([whites[0]]);
    const q = [whites[0]];
    while (q.length) {
      const i = q.pop()!;
      const r = Math.floor(i / w), c = i % w;
      for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        const j = rr * w + cc;
        if (rr >= 1 && rr < h && cc >= 1 && cc < w && !block[j] && !seen.has(j)) { seen.add(j); q.push(j); }
      }
    }
    return seen.size === whites.length;
  };
  /** No 1-cell runs anywhere; optionally also no over-long runs. */
  const valid = (capRuns: boolean) => {
    const { across, down } = runLens();
    for (const i of interior) {
      if (block[i]) continue;
      if (across[i] < 2 || down[i] < 2) return false;
      if (capRuns && (across[i] > maxRun || down[i] > maxRun)) return false;
    }
    return connected();
  };
  const tryBlock = (i: number, capRuns: boolean) => {
    const m = mirror(i);
    if (block[i]) return false;
    block[i] = true; const hadM = block[m]; block[m] = true;
    if (valid(capRuns)) return true;
    block[i] = false; block[m] = hadM;
    return false;
  };

  // Phase 1: break up runs longer than the cap.
  for (let guard = 0; guard < 200; guard++) {
    const { across, down } = runLens();
    const long = interior.filter(i => !block[i] && (across[i] > maxRun || down[i] > maxRun));
    if (!long.length) break;
    const order = long.sort(() => rng() - 0.5);
    if (!order.some(i => tryBlock(i, false))) return null;
  }
  if (!valid(true)) return null;
  // Phase 2: sprinkle symmetric blocks up to the target density.
  const target = Math.round(interior.length * density);
  const candidates = interior.slice().sort(() => rng() - 0.5);
  for (const i of candidates) {
    if (interior.filter(x => block[x]).length >= target) break;
    tryBlock(i, true);
  }
  return block;
}

const DIGIT_BIAS = [1, 9, 2, 8, 3, 7, 4, 6, 5];

function fillDigits(rng: Rng, w: number, h: number, block: boolean[]): number[] | null {
  const vals = new Array(w * h).fill(0);
  const whites = block.map((b, i) => (b ? -1 : i)).filter(i => i >= 0);
  const runOf = (i: number, dir: 'a' | 'd') => {
    const out: number[] = [];
    if (dir === 'a') { let c = i % w; const r = Math.floor(i / w); while (c > 0 && !block[r * w + c - 1]) c--; for (; c < w && !block[r * w + c]; c++) out.push(r * w + c); }
    else { let r = Math.floor(i / w); const c = i % w; while (r > 0 && !block[(r - 1) * w + c]) r--; for (; r < h && !block[r * w + c]; r++) out.push(r * w + c); }
    return out;
  };
  const runs = new Map(whites.map(i => [i, [runOf(i, 'a'), runOf(i, 'd')]]));
  let nodes = 0;
  const rec = (k: number): boolean => {
    if (++nodes > 20000) return false;
    if (k === whites.length) return true;
    const i = whites[k];
    let used = 0;
    for (const run of runs.get(i)!) for (const x of run) if (vals[x]) used |= bit(vals[x]);
    // Bias toward extreme digits: they make sums with few combinations, i.e. fair, solvable clues.
    const order = DIGIT_BIAS.map((d, k) => ({ d, key: k + rng() * 5 })).sort((a, b) => a.key - b.key).map(x => x.d);
    for (const d of order) {
      if (used & bit(d)) continue;
      vals[i] = d;
      if (rec(k + 1)) return true;
      vals[i] = 0;
    }
    return false;
  };
  return rec(0) ? vals : null;
}

function sumsFor(w: number, h: number, block: boolean[], vals: number[]) {
  const across: Record<number, number> = {}, down: Record<number, number> = {};
  for (let i = 0; i < w * h; i++) {
    if (!block[i]) continue;
    const r = Math.floor(i / w), c = i % w;
    if (c + 1 < w && !block[i + 1]) { let s = 0; for (let k = c + 1; k < w && !block[r * w + k]; k++) s += vals[r * w + k]; across[i] = s; }
    if (r + 1 < h && !block[i + w]) { let s = 0; for (let k = r + 1; k < h && !block[k * w + c]; k++) s += vals[k * w + c]; down[i] = s; }
  }
  return { across, down };
}

export type KakuroAttempt = { puzzle: KakuroPuzzle; grade: Grade } | { fail: string };

/** One generation attempt; failures say why (used to tune the generator). */
export function attemptKakuro(rng: Rng, level: Level, size = KAKURO_SIZES[level]): KakuroAttempt {
  const [w, h] = size;
  const block = makePattern(rng, w, h, BLOCK_P[level], MAX_RUN[level]);
  if (!block) return { fail: 'pattern' };
  const vals = fillDigits(rng, w, h, block);
  if (!vals) return { fail: 'fill' };
  const grid = block.map(b => (b ? '#' : '.')).join('');
  const tabu: number[] = [];
  // Work cap per attempt, counted in search nodes (not time) so banks stay reproducible.
  let work = 0;
  const WORK_CAP = 1_500_000;
  for (let it = 0; it < 200; it++) {
    const { across, down } = sumsFor(w, h, block, vals);
    const p: KakuroPuzzle = { w, h, grid, across, down, solution: vals.map(v => (v ? String(v) : '0')).join('') };
    const { count, solutions, exhausted, nodes } = countKakuro(p, 2, Math.min(400_000, WORK_CAP - work));
    work += nodes;
    if (exhausted) return { fail: 'search-budget' };
    if (count === 1) {
      const r = kakuroLogicSolve(p);
      if (!r.solved) return { fail: 'not-logical' };
      if (!ACCEPT[level](r.hardestTier, r.counts)) return { fail: `tier${r.hardestTier}` };
      return { puzzle: p, grade: { level, score: r.score + w * h, techniques: r.counts, hardest: r.hardest } };
    }
    const alt = solutions.find(sol => sol.some((v, i) => v !== vals[i]));
    if (count === 0 || !alt) return { fail: 'zero' };
    // Repair: among cells where the alternative solution differs, make the digit change that
    // leaves the two affected sums most telling (fewest ways to make them). Ambiguity lives
    // in sums with many combinations, so this pushes steadily toward a single solution.
    const geo = kakuroGeometry({ w, h, grid, across, down });
    const diffs = vals.map((v, i) => (v && v !== alt[i] ? i : -1)).filter(i => i >= 0);
    const moves: { i: number; d: number; score: number }[] = [];
    for (const i of diffs) {
      if (tabu.includes(i)) continue;
      const [ra, rd] = geo.cellRuns.get(i)!.map(r => geo.runs[r]);
      let used = 0;
      for (const run of [ra, rd]) for (const x of run.cells) if (x !== i) used |= bit(vals[x]);
      for (let d = 1; d <= 9; d++) {
        if (d === vals[i] || used & bit(d)) continue;
        const delta = d - vals[i];
        moves.push({ i, d, score: COMBOS[ra.cells.length][ra.sum + delta].length + COMBOS[rd.cells.length][rd.sum + delta].length });
      }
    }
    if (!moves.length) { tabu.length = 0; continue; }
    // Weighted pick among the most telling moves; tabu stops the search flipping a cell back.
    moves.sort((a, b) => a.score - b.score);
    const top = moves.slice(0, 4);
    const weights = top.map(m => 1 / (1 + m.score));
    let x = rng() * weights.reduce((a, b) => a + b, 0), k = 0;
    while (x > weights[k] && k < top.length - 1) { x -= weights[k]; k++; }
    vals[top[k].i] = top[k].d;
    tabu.push(top[k].i);
    if (tabu.length > 4) tabu.shift();
  }
  return { fail: 'no-converge' };
}

export function generateKakuro(rng: Rng, level: Level): { puzzle: KakuroPuzzle; grade: Grade } | null {
  const r = attemptKakuro(rng, level);
  return 'fail' in r ? null : r;
}

// ---------------------------------------------------------------- hints
export interface KakuroMove { cell: number; digit: number }

export function kakuroHint(p: KakuroPuzzle, values: ArrayLike<number>): Hint<KakuroMove> {
  const geo = kakuroGeometry(p);
  const wrong = geo.whites.find(c => values[c] && values[c] !== +p.solution[c]);
  if (wrong !== undefined) {
    const [a] = geo.cellRuns.get(wrong)!;
    return { technique: 'Check your work', nudge: `Something in ${runName(p.w, geo.runs[a])} doesn't add up.`,
      explain: `${cellName(p.w, wrong)} should not be ${values[wrong]}. Clear it before going on.`, area: geo.runs[a].cells, focus: [wrong], evidence: [], move: { cell: wrong, digit: 0 } };
  }
  const s = initKState(p, values);
  const chain: KStep[] = [];
  for (let i = 0; i < 80; i++) {
    const st = nextKStep(p, s);
    if (!st) break;
    if (st.place) {
      const key = chain.length ? chain.reduce((a, b) => (TIER[b.technique] > TIER[a.technique] ? b : a)) : st;
      return {
        technique: key.technique,
        nudge: chain.length ? `Try a ${key.technique} in the highlighted run. It unlocks the next digit.` : `Look at the highlighted run.`,
        explain: relevantExplain(chain, st),
        area: key.area, focus: [st.place[0]], evidence: [...new Set(chain.flatMap(x => x.focus))],
        move: { cell: st.place[0], digit: st.place[1] },
      };
    }
    chain.push(st);
    applyKStep(p, s, st);
  }
  const empty = geo.whites.find(c => !values[c])!;
  return { technique: 'Reveal', nudge: 'Here is a free digit.', explain: `${cellName(p.w, empty)} is ${p.solution[empty]}.`, area: [empty], focus: [empty], evidence: [], move: { cell: empty, digit: +p.solution[empty] } };
}

/**
 * Explains only the deductions that feed this placement (walking back from it),
 * instead of every step taken on the board since the start. At most the last two are spelled out.
 */
function relevantExplain(chain: KStep[], st: KStep): string {
  const rel = new Set<number>([...st.area, ...(st.place ? [st.place[0]] : [])]);
  const kept: KStep[] = [];
  for (let k = chain.length - 1; k >= 0; k--) {
    const x = chain[k];
    if (x.focus.some(c => rel.has(c))) { kept.unshift(x); for (const c of x.area) rel.add(c); }
  }
  const shown = kept.slice(-2);
  const skipped = kept.length - shown.length;
  return [skipped ? `First, ${skipped} more run${skipped > 1 ? 's narrow' : ' narrows'} down the same way.` : '', ...shown.map(x => x.text), st.text].filter(Boolean).join(' ');
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

