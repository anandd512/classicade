/**
 * Crowns — place one crown in every row, column and colour region; crowns never touch,
 * not even diagonally. (The classic 1-star "Star Battle" rule set.)
 */
import { type Rng, shuffle } from '../rng';
import type { Grade, Hint, Level } from '../types';

export interface CrownsPuzzle { n: number; regions: number[]; solution: number[] /* col per row */ }

export const encodeRegions = (r: number[]) => r.map(x => String.fromCharCode(97 + x)).join('');
export const decodeRegions = (s: string) => Array.from(s, ch => ch.charCodeAt(0) - 97);

// ---------------------------------------------------------------- geometry
interface Geo { n: number; units: number[][]; unitName: string[]; cellUnits: number[][]; neighbors: number[][]; zone: number[][] }

const geoCache = new Map<string, Geo>();
export function geometry(n: number, regions: number[]): Geo {
  const key = n + ':' + regions.join(',');
  const hit = geoCache.get(key);
  if (hit) return hit;
  const units: number[][] = [], unitName: string[] = [];
  for (let r = 0; r < n; r++) { units.push(Array.from({ length: n }, (_, i) => r * n + i)); unitName.push(`row ${r + 1}`); }
  for (let c = 0; c < n; c++) { units.push(Array.from({ length: n }, (_, i) => i * n + c)); unitName.push(`column ${c + 1}`); }
  for (let g = 0; g < n; g++) { units.push(regions.map((x, i) => (x === g ? i : -1)).filter(i => i >= 0)); unitName.push(`the ${COLOR_NAMES[g]} region`); }
  const cellUnits = Array.from({ length: n * n }, (_, i) => [(i / n) | 0, n + (i % n), 2 * n + regions[i]]);
  const neighbors = Array.from({ length: n * n }, (_, i) => {
    const r = (i / n) | 0, c = i % n, out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
    }
    return out;
  });
  // zone(c): every cell a crown on c rules out.
  const zone = Array.from({ length: n * n }, (_, i) => {
    const s = new Set<number>(neighbors[i]);
    for (const u of cellUnits[i]) for (const x of units[u]) s.add(x);
    s.delete(i);
    return [...s];
  });
  const geo = { n, units, unitName, cellUnits, neighbors, zone };
  if (geoCache.size > 64) geoCache.clear();
  geoCache.set(key, geo);
  return geo;
}

export const COLOR_NAMES = ['violet', 'orange', 'blue', 'green', 'grey', 'red', 'yellow', 'teal', 'pink', 'tan', 'lilac', 'mint'];
const cellName = (n: number, i: number) => `R${((i / n) | 0) + 1}C${(i % n) + 1}`;

// ---------------------------------------------------------------- brute force
export function countSolutions(n: number, regions: number[], limit = 2): { count: number; sols: number[][] } {
  const sols: number[][] = [];
  const cols = new Array(n).fill(-1);
  let usedC = 0, usedR = 0, count = 0;
  const rec = (r: number): boolean => {
    if (r === n) { count++; sols.push(cols.slice()); return count >= limit; }
    for (let c = 0; c < n; c++) {
      if (usedC & (1 << c)) continue;
      const g = regions[r * n + c];
      if (usedR & (1 << g)) continue;
      if (r > 0 && Math.abs(cols[r - 1] - c) <= 1) continue;
      cols[r] = c; usedC |= 1 << c; usedR |= 1 << g;
      const stop = rec(r + 1);
      usedC &= ~(1 << c); usedR &= ~(1 << g);
      if (stop) return true;
    }
    return false;
  };
  rec(0);
  return { count, sols };
}

// ---------------------------------------------------------------- logic solver
export interface CState { n: number; cand: Uint8Array; crown: Uint8Array }
export interface CStep {
  technique: string;
  place?: number;
  elims: number[];
  focus: number[];
  area: number[];
  text: string;
}

const clone = (s: CState): CState => ({ n: s.n, cand: s.cand.slice(), crown: s.crown.slice() });

function placeCrown(geo: Geo, s: CState, i: number) {
  s.crown[i] = 1; s.cand[i] = 0;
  for (const z of geo.zone[i]) s.cand[z] = 0;
}

const unitCands = (geo: Geo, s: CState, u: number) => geo.units[u].filter(i => s.cand[i]);
const unitDone = (geo: Geo, s: CState, u: number) => geo.units[u].some(i => s.crown[i]);
const unitOrder = (n: number) => [...Array.from({ length: n }, (_, g) => 2 * n + g), ...Array.from({ length: 2 * n }, (_, u) => u)];

function lastCell(geo: Geo, s: CState): CStep | null {
  for (const u of unitOrder(geo.n)) {
    if (unitDone(geo, s, u)) continue;
    const cs = unitCands(geo, s, u);
    if (cs.length === 1) return {
      technique: 'Last Cell', place: cs[0], elims: [], focus: cs, area: geo.units[u],
      text: `${cap(geo.unitName[u])} has only one cell left that can hold a crown: ${cellName(geo.n, cs[0])}.`,
    };
  }
  return null;
}

function confinement(geo: Geo, s: CState): CStep | null {
  const n = geo.n;
  // A region squeezed into one line claims that line.
  for (let g = 0; g < n; g++) {
    const u = 2 * n + g;
    if (unitDone(geo, s, u)) continue;
    const cs = unitCands(geo, s, u);
    if (cs.length < 2) continue;
    for (const [lineOf, base, label] of [[(i: number) => (i / n) | 0, 0, 'row'], [(i: number) => i % n, n, 'column']] as const) {
      const lines = new Set(cs.map(lineOf));
      if (lines.size !== 1) continue;
      const line = base + [...lines][0];
      const elims = geo.units[line].filter(i => s.cand[i] && !cs.includes(i));
      if (elims.length) return {
        technique: 'Region Claims a Line', elims, focus: cs, area: geo.units[u],
        text: `Every possible cell of ${geo.unitName[u]} lies in ${geo.unitName[line]}. That ${label}'s crown must belong to this region, so the rest of ${geo.unitName[line]} is empty.`,
      };
    }
  }
  // A line squeezed into one region claims that region.
  for (let u = 0; u < 2 * n; u++) {
    if (unitDone(geo, s, u)) continue;
    const cs = unitCands(geo, s, u);
    if (cs.length < 2) continue;
    const regs = new Set(cs.map(i => geo.cellUnits[i][2]));
    if (regs.size !== 1) continue;
    const ru = [...regs][0];
    const elims = geo.units[ru].filter(i => s.cand[i] && !cs.includes(i));
    if (elims.length) return {
      technique: 'Line Claims a Region', elims, focus: cs, area: geo.units[u],
      text: `All the open cells of ${geo.unitName[u]} are inside ${geo.unitName[ru]}. That region's crown must sit in ${geo.unitName[u]}, so its other cells are empty.`,
    };
  }
  return null;
}

function overreach(geo: Geo, s: CState): CStep | null {
  for (let i = 0; i < s.cand.length; i++) {
    if (!s.cand[i]) continue;
    const zone = new Set(geo.zone[i]);
    for (let u = 0; u < geo.units.length; u++) {
      if (geo.cellUnits[i].includes(u) || unitDone(geo, s, u)) continue;
      const cs = unitCands(geo, s, u);
      if (cs.length && cs.every(x => zone.has(x))) return {
        technique: 'Overreach', elims: [i], focus: cs, area: [i, ...cs],
        text: `A crown on ${cellName(geo.n, i)} would rule out every remaining cell of ${geo.unitName[u]}, leaving it with no crown. So ${cellName(geo.n, i)} must be empty.`,
      };
    }
  }
  return null;
}

function* combos<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (k - acc.length); i++) { acc.push(arr[i]); yield* combos(arr, k, i + 1, acc); acc.pop(); }
}

/** k regions confined to k lines (or k lines confined to k regions). */
function pigeonhole(geo: Geo, s: CState, k: number): CStep | null {
  const n = geo.n;
  const open = (lo: number, hi: number) => { const o: number[] = []; for (let u = lo; u < hi; u++) if (!unitDone(geo, s, u)) o.push(u); return o; };
  const regionsOpen = open(2 * n, 3 * n), rowsOpen = open(0, n), colsOpen = open(n, 2 * n);
  const tries: [number[], (i: number) => number, string][] = [
    [regionsOpen, i => (i / n) | 0, 'rows'],
    [regionsOpen, i => n + (i % n), 'columns'],
    [rowsOpen, i => geo.cellUnits[i][2], 'regions'],
    [colsOpen, i => geo.cellUnits[i][2], 'regions'],
  ];
  for (const [pool, coverOf, label] of tries) {
    if (pool.length <= k) continue;
    for (const set of combos(pool, k)) {
      const cells = set.flatMap(u => unitCands(geo, s, u));
      const cover = new Set(cells.map(coverOf));
      if (cover.size !== k) continue;
      const inSet = new Set(cells);
      const elims: number[] = [];
      for (const cu of cover) for (const i of geo.units[cu]) if (s.cand[i] && !inSet.has(i)) elims.push(i);
      if (elims.length) {
        const names = set.map(u => geo.unitName[u]).join(', ');
        const coverNames = [...cover].sort((a, b) => a - b).map(u => geo.unitName[u]).join(', ');
        return {
          technique: k === 2 ? 'Pair Lock' : k === 3 ? 'Triple Lock' : `${k}-Lock`, elims: [...new Set(elims)], focus: cells, area: cells,
          text: `${cap(names)} can only place their crowns inside ${coverNames}. ${k} crowns need ${k} ${label}, so those ${label} are fully used up and every other cell in them is empty.`,
        };
      }
    }
  }
  return null;
}

/** Contradiction found with basic propagation. */
function propagate(geo: Geo, s: CState): string | null {
  for (let guard = 0; guard < 200; guard++) {
    for (let u = 0; u < geo.units.length; u++) if (!unitDone(geo, s, u) && !unitCands(geo, s, u).length) return `${geo.unitName[u]} would be left with nowhere for its crown`;
    const st = lastCell(geo, s) ?? confinement(geo, s);
    if (!st) return null;
    applyCStep(geo, s, st);
  }
  return null;
}

function contradiction(geo: Geo, s: CState): CStep | null {
  for (let i = 0; i < s.cand.length; i++) {
    if (!s.cand[i]) continue;
    const t = clone(s);
    placeCrown(geo, t, i);
    const why = propagate(geo, t);
    if (why) return {
      technique: 'What-If', elims: [i], focus: [i], area: [i],
      text: `Imagine a crown on ${cellName(geo.n, i)}. Following the forced moves, ${why}. So ${cellName(geo.n, i)} must be empty.`,
    };
  }
  return null;
}

export function applyCStep(geo: Geo, s: CState, st: CStep) {
  for (const e of st.elims) s.cand[e] = 0;
  if (st.place !== undefined) placeCrown(geo, s, st.place);
}

interface TechDef { name: string; tier: number; weight: number; fn: (g: Geo, s: CState) => CStep | null }
const TECHS: TechDef[] = [
  { name: 'Last Cell', tier: 1, weight: 1, fn: lastCell },
  { name: 'Claim', tier: 2, weight: 4, fn: confinement },
  { name: 'Overreach', tier: 3, weight: 8, fn: overreach },
  { name: 'Pair Lock', tier: 3, weight: 12, fn: (g, s) => pigeonhole(g, s, 2) },
  { name: 'Triple Lock', tier: 4, weight: 22, fn: (g, s) => pigeonhole(g, s, 3) },
  { name: 'Big Lock', tier: 4, weight: 30, fn: (g, s) => pigeonhole(g, s, 4) },
  { name: 'What-If', tier: 5, weight: 45, fn: contradiction },
];
const TIER: Record<string, number> = {
  'Last Cell': 1, 'Region Claims a Line': 2, 'Line Claims a Region': 2, Overreach: 3, 'Pair Lock': 3,
  'Triple Lock': 4, '4-Lock': 4, 'What-If': 5,
};
const WEIGHT: Record<string, number> = {
  'Last Cell': 1, 'Region Claims a Line': 4, 'Line Claims a Region': 4, Overreach: 8, 'Pair Lock': 12,
  'Triple Lock': 22, '4-Lock': 30, 'What-If': 45,
};

export function nextCStep(geo: Geo, s: CState): CStep | null {
  for (const t of TECHS) { const st = t.fn(geo, s); if (st) return st; }
  return null;
}

export function initCState(n: number): CState {
  return { n, cand: new Uint8Array(n * n).fill(1), crown: new Uint8Array(n * n) };
}

export function crownsLogicSolve(p: { n: number; regions: number[] }) {
  const geo = geometry(p.n, p.regions);
  const s = initCState(p.n);
  const counts: Record<string, number> = {};
  let hardestTier = 0, hardest = 'Last Cell', score = 0;
  for (let i = 0; i < 500; i++) {
    if (s.crown.reduce((a, b) => a + b, 0) === p.n) return { solved: true, counts, hardestTier, hardest, score };
    const st = nextCStep(geo, s);
    if (!st) break;
    counts[st.technique] = (counts[st.technique] ?? 0) + 1;
    const t = TIER[st.technique] ?? 4;
    if (t > hardestTier) { hardestTier = t; hardest = st.technique; }
    score += WEIGHT[st.technique] ?? 30;
    applyCStep(geo, s, st);
  }
  return { solved: false, counts, hardestTier, hardest, score };
}

// ---------------------------------------------------------------- generation
export const SIZE_FOR_LEVEL: Record<Level, number[]> = { 1: [5, 6], 2: [7], 3: [8], 4: [9], 5: [10, 11] };
/** Puzzlemaster acceptance rules: size sets the search load, the technique profile sets the depth. */
const ACCEPT: Record<Level, (t: number, c: Record<string, number>) => boolean> = {
  1: t => t <= 2,
  2: t => t >= 2 && t <= 3,
  3: (t, c) => t === 3 && !c['Pair Lock'],
  4: (t, c) => t >= 3 && t <= 4 && !!(c['Pair Lock'] || c['Triple Lock']),
  5: t => t >= 4,
};

function randomPlacement(rng: Rng, n: number): number[] | null {
  const cols: number[] = [];
  const used = new Set<number>();
  const rec = (r: number): boolean => {
    if (r === n) return true;
    const opts = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    for (const c of opts) {
      if (used.has(c) || (r && Math.abs(cols[r - 1] - c) <= 1)) continue;
      cols[r] = c; used.add(c);
      if (rec(r + 1)) return true;
      used.delete(c);
    }
    return false;
  };
  return rec(0) ? cols : null;
}

const orth = (n: number, i: number) => {
  const r = (i / n) | 0, c = i % n, o: number[] = [];
  if (r > 0) o.push(i - n); if (r < n - 1) o.push(i + n); if (c > 0) o.push(i - 1); if (c < n - 1) o.push(i + 1);
  return o;
};

function growRegions(rng: Rng, n: number, sol: number[]): number[] {
  const reg = new Array(n * n).fill(-1);
  const weight = Array.from({ length: n }, () => 0.25 + rng() * rng() * 3);
  for (let r = 0; r < n; r++) reg[r * n + sol[r]] = r;
  let left = n * n - n;
  while (left > 0) {
    // weighted pick of a region, then a random frontier cell of it
    const total = weight.reduce((a, b) => a + b, 0);
    let x = rng() * total, g = 0;
    while (x > weight[g]) { x -= weight[g]; g++; }
    g = Math.min(g, n - 1);
    const frontier: number[] = [];
    for (let i = 0; i < n * n; i++) if (reg[i] === g) for (const nb of orth(n, i)) if (reg[nb] < 0) frontier.push(nb);
    if (!frontier.length) { weight[g] = 0.0001; if (weight.every(w => w < 0.001)) break; continue; }
    reg[frontier[Math.floor(rng() * frontier.length)]] = g;
    left--;
  }
  return reg;
}

function connectedWithout(n: number, reg: number[], g: number, removed: number): boolean {
  const cells = reg.map((x, i) => (x === g && i !== removed ? i : -1)).filter(i => i >= 0);
  if (!cells.length) return false;
  const seen = new Set([cells[0]]);
  const q = [cells[0]];
  while (q.length) { const i = q.pop()!; for (const nb of orth(n, i)) if (nb !== removed && reg[nb] === g && !seen.has(nb)) { seen.add(nb); q.push(nb); } }
  return seen.size === cells.length;
}

/** Nudge region borders until the puzzle has exactly one solution. */
function makeUnique(rng: Rng, n: number, reg: number[], sol: number[]): boolean {
  const queens = new Set(sol.map((c, r) => r * n + c));
  for (let it = 0; it < 120; it++) {
    const { count, sols } = countSolutions(n, reg, 2);
    if (count === 1) return true;
    if (count === 0) return false;
    const alt = sols.find(s => s.some((c, r) => c !== sol[r]))!;
    const rows = shuffle(rng, alt.map((_, r) => r).filter(r => alt[r] !== sol[r]));
    let moved = false;
    for (const r of rows) {
      const i = r * n + alt[r];
      if (queens.has(i)) continue;
      const targets = shuffle(rng, orth(n, i).map(nb => reg[nb]).filter(g => g !== reg[i]));
      for (const g of targets) {
        if (!connectedWithout(n, reg, reg[i], i)) break;
        reg[i] = g; moved = true; break;
      }
      if (moved) break;
    }
    if (!moved) return false;
  }
  return false;
}

export function generateCrowns(rng: Rng, level: Level): { puzzle: CrownsPuzzle; grade: Grade } | null {
  const sizes = SIZE_FOR_LEVEL[level];
  const n = sizes[Math.floor(rng() * sizes.length)];
  const sol = randomPlacement(rng, n);
  if (!sol) return null;
  const reg = growRegions(rng, n, sol);
  if (reg.some(x => x < 0)) return null;
  if (!makeUnique(rng, n, reg, sol)) return null;
  const r = crownsLogicSolve({ n, regions: reg });
  if (!r.solved) return null;
  if (!ACCEPT[level](r.hardestTier, r.counts)) return null;
  return {
    puzzle: { n, regions: reg, solution: sol },
    grade: { level, score: r.score + n * n, techniques: r.counts, hardest: r.hardest },
  };
}

// ---------------------------------------------------------------- hints
/** Player marks: 0 empty, 1 cross (X), 2 crown. */
export interface CrownsMove { crown?: number; cross: number[]; clear?: number[] }

export function crownsHint(p: CrownsPuzzle, marks: ArrayLike<number>): Hint<CrownsMove> {
  const { n } = p;
  const geo = geometry(n, p.regions);
  const isSol = (i: number) => p.solution[(i / n) | 0] === i % n;
  const wrongCrown = Array.from(marks).findIndex((m, i) => m === 2 && !isSol(i));
  const wrongCross = Array.from(marks).findIndex((m, i) => m === 1 && isSol(i));
  const wrong = wrongCrown >= 0 ? wrongCrown : wrongCross;
  if (wrong >= 0) {
    const area = geo.units[geo.cellUnits[wrong][2]];
    return {
      technique: 'Check your work', nudge: `Something in ${geo.unitName[geo.cellUnits[wrong][2]]} isn't right.`,
      explain: wrongCrown >= 0
        ? `The crown on ${cellName(n, wrong)} can't be part of the solution. Remove it and look again.`
        : `${cellName(n, wrong)} is marked empty, but it actually needs a crown.`,
      area, focus: [wrong], evidence: [], move: { cross: [], clear: [wrong] },
    };
  }
  const s = initCState(n);
  for (let i = 0; i < n * n; i++) if (marks[i] === 2) placeCrown(geo, s, i);
  for (let i = 0; i < n * n; i++) if (marks[i] === 1) s.cand[i] = 0;
  const st = nextCStep(geo, s);
  if (!st) {
    const r = Array.from({ length: n }, (_, r) => r).find(r => marks[r * n + p.solution[r]] !== 2) ?? 0;
    const i = r * n + p.solution[r];
    return { technique: 'Reveal', nudge: 'Here is a free crown.', explain: `${cellName(n, i)} holds a crown.`, area: [i], focus: [i], evidence: [], move: { crown: i, cross: [] } };
  }
  return {
    technique: st.technique,
    nudge: st.place !== undefined ? `Look at the highlighted area. A crown is forced here.` : `Look at the highlighted area. Some cells can be ruled out.`,
    explain: st.text,
    area: st.area, focus: st.place !== undefined ? [st.place] : st.elims, evidence: st.focus,
    move: { crown: st.place, cross: st.place !== undefined ? [] : st.elims },
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
