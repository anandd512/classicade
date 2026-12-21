/**
 * Sudoku engine: fast brute-force solver (uniqueness), human-technique logic solver
 * (grading + hints), and a symmetric puzzle generator.
 *
 * Grid = number[81], 0 = empty. Candidates = bitmask with bits 1..9.
 */
import { type Rng, shuffle } from '../rng';
import type { Grade, Hint, Level } from '../types';

// ---------------------------------------------------------------- geometry
export const rowOf = (c: number) => (c / 9) | 0;
export const colOf = (c: number) => c % 9;
export const boxOf = (c: number) => ((rowOf(c) / 3) | 0) * 3 + ((colOf(c) / 3) | 0);

/** Units 0-8 rows, 9-17 columns, 18-26 boxes. */
export const UNITS: number[][] = [];
for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, i) => r * 9 + i));
for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, i) => i * 9 + c));
for (let b = 0; b < 9; b++) {
  const r0 = ((b / 3) | 0) * 3, c0 = (b % 3) * 3;
  UNITS.push(Array.from({ length: 9 }, (_, i) => (r0 + ((i / 3) | 0)) * 9 + c0 + (i % 3)));
}
export const CELL_UNITS: number[][] = Array.from({ length: 81 }, (_, c) => [rowOf(c), 9 + colOf(c), 18 + boxOf(c)]);
export const PEERS: number[][] = Array.from({ length: 81 }, (_, c) => {
  const s = new Set<number>();
  for (const u of CELL_UNITS[c]) for (const p of UNITS[u]) if (p !== c) s.add(p);
  return [...s];
});
const SEES = new Uint8Array(81 * 81);
for (let c = 0; c < 81; c++) for (const p of PEERS[c]) SEES[c * 81 + p] = 1;
export const sees = (a: number, b: number) => SEES[a * 81 + b] === 1;

export const unitName = (u: number) => (u < 9 ? `row ${u + 1}` : u < 18 ? `column ${u - 8}` : `box ${u - 17}`);
export const cellName = (c: number) => `R${rowOf(c) + 1}C${colOf(c) + 1}`;
const cellList = (cs: number[]) => cs.map(cellName).join(', ');
/** "rows 6 and 8", "columns 1, 4 and 7": readable names for a set of same-kind units. */
const unitsName = (us: number[]) => {
  const sorted = [...us].sort((a, b) => a - b);
  const kind = sorted[0] < 9 ? 'row' : sorted[0] < 18 ? 'column' : 'box';
  const nums = sorted.map(u => String((u % 9) + 1));
  const joined = nums.length === 1 ? nums[0] : `${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
  return `${kind}${nums.length > 1 ? 's' : ''} ${joined}`;
};

const ALL = 0x3fe;
const bit = (d: number) => 1 << d;
export const popcount = (m: number) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
export const digitsOf = (m: number) => { const o: number[] = []; for (let d = 1; d <= 9; d++) if (m & bit(d)) o.push(d); return o; };
const fmtDigits = (m: number) => `{${digitsOf(m).join(',')}}`;

function* combos<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* combos(arr, k, i + 1, acc);
    acc.pop();
  }
}

export const parseGrid = (s: string) => Array.from(s, ch => (ch >= '1' && ch <= '9' ? +ch : 0));
export const gridToString = (g: ArrayLike<number>) => Array.from(g, v => (v ? String(v) : '.')).join('');

// ---------------------------------------------------------------- brute force
/** Counts solutions up to `limit`; optionally returns the first solution and can randomise digit order. */
export function bruteSolve(grid: ArrayLike<number>, limit = 2, rng?: Rng): { count: number; solution: number[] | null } {
  const g = Array.from(grid);
  const rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
  for (let c = 0; c < 81; c++) {
    const d = g[c];
    if (!d) continue;
    const b = bit(d), r = rowOf(c), k = colOf(c), x = boxOf(c);
    if ((rows[r] | cols[k] | boxes[x]) & b) return { count: 0, solution: null };
    rows[r] |= b; cols[k] |= b; boxes[x] |= b;
  }
  let count = 0;
  let solution: number[] | null = null;
  const rec = (): boolean => {
    let best = -1, bestMask = 0, bestN = 10;
    for (let c = 0; c < 81; c++) {
      if (g[c]) continue;
      const m = ALL & ~(rows[rowOf(c)] | cols[colOf(c)] | boxes[boxOf(c)]);
      const n = popcount(m);
      if (n === 0) return false;
      if (n < bestN) { best = c; bestMask = m; bestN = n; if (n === 1) break; }
    }
    if (best < 0) {
      count++;
      if (!solution) solution = g.slice();
      return count >= limit;
    }
    const ds = digitsOf(bestMask);
    if (rng) shuffle(rng, ds);
    const r = rowOf(best), k = colOf(best), x = boxOf(best);
    for (const d of ds) {
      const b = bit(d);
      g[best] = d; rows[r] |= b; cols[k] |= b; boxes[x] |= b;
      const stop = rec();
      g[best] = 0; rows[r] &= ~b; cols[k] &= ~b; boxes[x] &= ~b;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return { count, solution };
}

export const solutionOf = (puzzle: ArrayLike<number>) => bruteSolve(puzzle, 1).solution;

// ---------------------------------------------------------------- logic solver
export interface LState { grid: number[]; cand: number[] }

export interface Step {
  technique: string;
  place?: [cell: number, digit: number];
  elims: [cell: number, digit: number][];
  focus: number[];      // pattern cells
  evidence: number[];   // supporting cells
  area: number[];       // where to look (hint rung 1)
  text: string;
}

export function initState(grid: ArrayLike<number>): LState {
  const g = Array.from(grid);
  const cand = new Array(81).fill(0);
  for (let c = 0; c < 81; c++) {
    if (g[c]) continue;
    let m = ALL;
    for (const p of PEERS[c]) if (g[p]) m &= ~bit(g[p]);
    cand[c] = m;
  }
  return { grid: g, cand };
}

const cloneState = (s: LState): LState => ({ grid: s.grid.slice(), cand: s.cand.slice() });

function place(s: LState, c: number, d: number) {
  s.grid[c] = d; s.cand[c] = 0;
  const b = ~bit(d);
  for (const p of PEERS[c]) s.cand[p] &= b;
}

export function applyStep(s: LState, st: Step) {
  for (const [c, d] of st.elims) s.cand[c] &= ~bit(d);
  if (st.place) place(s, st.place[0], st.place[1]);
}

const posOf = (s: LState, u: number, d: number) => UNITS[u].filter(c => s.cand[c] & bit(d));
const placedIn = (s: LState, u: number, d: number) => UNITS[u].some(c => s.grid[c] === d);
const filledPeersWith = (s: LState, cells: number[], d: number) => {
  const out = new Set<number>();
  for (const c of cells) for (const p of PEERS[c]) if (s.grid[p] === d) out.add(p);
  return [...out];
};

type Tech = (s: LState) => Step | null;

const fullHouse: Tech = s => {
  for (let u = 0; u < 27; u++) {
    const empties = UNITS[u].filter(c => !s.grid[c]);
    if (empties.length !== 1) continue;
    const c = empties[0];
    let m = ALL;
    for (const p of UNITS[u]) if (s.grid[p]) m &= ~bit(s.grid[p]);
    const d = digitsOf(m)[0];
    if (!d) continue;
    return {
      technique: 'Full House', place: [c, d], elims: [], focus: [c], evidence: UNITS[u], area: UNITS[u],
      text: `${unitName(u)} has only one empty cell, and the only digit it is missing is ${d}.`,
    };
  }
  return null;
};

const hiddenSingle: Tech = s => {
  const order = [18, 19, 20, 21, 22, 23, 24, 25, 26, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  for (const u of order) {
    for (let d = 1; d <= 9; d++) {
      if (placedIn(s, u, d)) continue;
      const pos = posOf(s, u, d);
      if (pos.length !== 1) continue;
      const others = UNITS[u].filter(c => !s.grid[c] && c !== pos[0]);
      return {
        technique: 'Hidden Single', place: [pos[0], d], elims: [], focus: [pos[0]],
        evidence: filledPeersWith(s, others, d), area: UNITS[u],
        text: `In ${unitName(u)}, every other empty cell is blocked for ${d}, so ${d} must go in ${cellName(pos[0])}.`,
      };
    }
  }
  return null;
};

const nakedSingle: Tech = s => {
  for (let c = 0; c < 81; c++) {
    if (s.grid[c] || popcount(s.cand[c]) !== 1) continue;
    const d = digitsOf(s.cand[c])[0];
    return {
      technique: 'Naked Single', place: [c, d], elims: [], focus: [c],
      evidence: PEERS[c].filter(p => s.grid[p]), area: [c, ...PEERS[c]],
      text: `${cellName(c)} sees every digit except ${d} in its row, column and box, so it must be ${d}.`,
    };
  }
  return null;
};

const lockedCandidates: Tech = s => {
  // Pointing: within a box, digit confined to one row/col.
  for (let b = 0; b < 9; b++) {
    const u = 18 + b;
    for (let d = 1; d <= 9; d++) {
      const pos = posOf(s, u, d);
      if (pos.length < 2) continue;
      for (const [lineOf, base] of [[rowOf, 0], [colOf, 9]] as const) {
        const lines = new Set(pos.map(lineOf));
        if (lines.size !== 1) continue;
        const line = base + [...lines][0];
        const elims = UNITS[line].filter(c => boxOf(c) !== b && s.cand[c] & bit(d)).map(c => [c, d] as [number, number]);
        if (elims.length) return {
          technique: 'Pointing Pair', elims, focus: pos, evidence: elims.map(e => e[0]), area: UNITS[u],
          text: `In ${unitName(u)}, ${d} can only sit in ${unitName(line)}. So ${d} can be removed from the rest of ${unitName(line)}: ${cellList(elims.map(e => e[0]))}.`,
        };
      }
    }
  }
  // Claiming / box-line reduction.
  for (let u = 0; u < 18; u++) {
    for (let d = 1; d <= 9; d++) {
      const pos = posOf(s, u, d);
      if (pos.length < 2) continue;
      const bs = new Set(pos.map(boxOf));
      if (bs.size !== 1) continue;
      const b = [...bs][0];
      const elims = UNITS[18 + b].filter(c => !UNITS[u].includes(c) && s.cand[c] & bit(d)).map(c => [c, d] as [number, number]);
      if (elims.length) return {
        technique: 'Box/Line Reduction', elims, focus: pos, evidence: elims.map(e => e[0]), area: UNITS[u],
        text: `In ${unitName(u)}, ${d} only appears inside ${unitName(18 + b)}. So ${d} must be in that strip, and can be removed from the rest of the box: ${cellList(elims.map(e => e[0]))}.`,
      };
    }
  }
  return null;
};

const SUBSET_NAMES = ['', '', 'Pair', 'Triple', 'Quad'];

const nakedSubset = (k: number): Tech => s => {
  for (let u = 0; u < 27; u++) {
    const empties = UNITS[u].filter(c => !s.grid[c]);
    if (empties.length <= k) continue;
    const pool = empties.filter(c => { const n = popcount(s.cand[c]); return n >= 2 && n <= k; });
    for (const set of combos(pool, k)) {
      let m = 0;
      for (const c of set) m |= s.cand[c];
      if (popcount(m) !== k) continue;
      const elims: [number, number][] = [];
      for (const c of empties) if (!set.includes(c)) for (const d of digitsOf(s.cand[c] & m)) elims.push([c, d]);
      if (elims.length) return {
        technique: `Naked ${SUBSET_NAMES[k]}`, elims, focus: set, evidence: [...new Set(elims.map(e => e[0]))], area: UNITS[u],
        text: `${cellList(set)} together can only hold ${fmtDigits(m)}. Those ${k} digits are locked into those ${k} cells, so remove them from the rest of ${unitName(u)}.`,
      };
    }
  }
  return null;
};

const hiddenSubset = (k: number): Tech => s => {
  for (let u = 0; u < 27; u++) {
    const ds: number[] = [];
    for (let d = 1; d <= 9; d++) if (!placedIn(s, u, d)) { const n = posOf(s, u, d).length; if (n >= 2 && n <= k) ds.push(d); }
    for (const set of combos(ds, k)) {
      const cells = new Set<number>();
      for (const d of set) for (const c of posOf(s, u, d)) cells.add(c);
      if (cells.size !== k) continue;
      let m = 0;
      for (const d of set) m |= bit(d);
      const elims: [number, number][] = [];
      for (const c of cells) for (const d of digitsOf(s.cand[c] & ~m)) elims.push([c, d]);
      if (elims.length) return {
        technique: `Hidden ${SUBSET_NAMES[k]}`, elims, focus: [...cells], evidence: [], area: UNITS[u],
        text: `In ${unitName(u)}, the digits ${fmtDigits(m)} can only go in ${cellList([...cells])}. Those cells are therefore reserved, so every other candidate in them can go.`,
      };
    }
  }
  return null;
};

const FISH_NAMES = ['', '', 'X-Wing', 'Swordfish', 'Jellyfish'];

const fish = (k: number): Tech => s => {
  for (let d = 1; d <= 9; d++) {
    for (const rowsBase of [true, false]) {
      const baseUnits: number[] = [];
      for (let i = 0; i < 9; i++) {
        const u = rowsBase ? i : 9 + i;
        if (placedIn(s, u, d)) continue;
        const n = posOf(s, u, d).length;
        if (n >= 2 && n <= k) baseUnits.push(u);
      }
      for (const set of combos(baseUnits, k)) {
        const cover = new Set<number>();
        const cells: number[] = [];
        for (const u of set) for (const c of posOf(s, u, d)) { cells.push(c); cover.add(rowsBase ? colOf(c) : rowOf(c)); }
        if (cover.size !== k) continue;
        const elims: [number, number][] = [];
        for (const x of cover) {
          const cu = rowsBase ? 9 + x : x;
          for (const c of UNITS[cu]) if (!cells.includes(c) && s.cand[c] & bit(d)) elims.push([c, d]);
        }
        if (elims.length) {
          const bn = unitsName(set);
          const cn = unitsName([...cover].map(x => (rowsBase ? 9 + x : x)));
          return {
            technique: FISH_NAMES[k], elims, focus: cells, evidence: elims.map(e => e[0]), area: cells,
            text: `In ${bn}, ${d} can only appear within ${cn}. Whichever cells it takes, ${d} fills each of those ${rowsBase ? 'columns' : 'rows'} exactly once from these ${k} lines, so it can be removed elsewhere in ${cn}.`,
          };
        }
      }
    }
  }
  return null;
};

const xyWing: Tech = s => {
  const bi = [];
  for (let c = 0; c < 81; c++) if (!s.grid[c] && popcount(s.cand[c]) === 2) bi.push(c);
  for (const pivot of bi) {
    const pm = s.cand[pivot];
    const wings = bi.filter(c => c !== pivot && sees(pivot, c) && popcount(s.cand[c] & pm) === 1);
    for (const a of wings) for (const b of wings) {
      if (a >= b) continue;
      const sa = s.cand[a] & pm, sb = s.cand[b] & pm;
      if (sa === sb) continue;
      const za = s.cand[a] & ~pm, zb = s.cand[b] & ~pm;
      if (za !== zb || popcount(za) !== 1) continue;
      const z = digitsOf(za)[0];
      const elims: [number, number][] = [];
      for (let c = 0; c < 81; c++) if (c !== pivot && c !== a && c !== b && s.cand[c] & za && sees(c, a) && sees(c, b)) elims.push([c, z]);
      if (elims.length) return {
        technique: 'XY-Wing', elims, focus: [pivot, a, b], evidence: elims.map(e => e[0]), area: [pivot, a, b],
        text: `Pivot ${cellName(pivot)} ${fmtDigits(pm)} sees wings ${cellName(a)} ${fmtDigits(s.cand[a])} and ${cellName(b)} ${fmtDigits(s.cand[b])}. Whatever the pivot is, one wing must be ${z}, so any cell seeing both wings cannot be ${z}.`,
      };
    }
  }
  return null;
};

const xyzWing: Tech = s => {
  for (let pivot = 0; pivot < 81; pivot++) {
    const pm = s.cand[pivot];
    if (s.grid[pivot] || popcount(pm) !== 3) continue;
    const wings = PEERS[pivot].filter(c => !s.grid[c] && popcount(s.cand[c]) === 2 && (s.cand[c] & ~pm) === 0);
    for (const a of wings) for (const b of wings) {
      if (a >= b || (s.cand[a] | s.cand[b]) !== pm) continue;
      const zm = s.cand[a] & s.cand[b];
      if (popcount(zm) !== 1) continue;
      const z = digitsOf(zm)[0];
      const elims: [number, number][] = [];
      for (let c = 0; c < 81; c++) if (c !== pivot && c !== a && c !== b && s.cand[c] & zm && sees(c, pivot) && sees(c, a) && sees(c, b)) elims.push([c, z]);
      if (elims.length) return {
        technique: 'XYZ-Wing', elims, focus: [pivot, a, b], evidence: elims.map(e => e[0]), area: [pivot, a, b],
        text: `${cellName(pivot)} ${fmtDigits(pm)} with wings ${cellName(a)} and ${cellName(b)}: one of the three must be ${z}, so a cell seeing all three cannot be ${z}.`,
      };
    }
  }
  return null;
};

const simpleColoring: Tech = s => {
  for (let d = 1; d <= 9; d++) {
    const adj = new Map<number, number[]>();
    for (let u = 0; u < 27; u++) {
      const pos = posOf(s, u, d);
      if (pos.length !== 2) continue;
      const [a, b] = pos;
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push(b); adj.get(b)!.push(a);
    }
    const color = new Map<number, number>();
    for (const start of adj.keys()) {
      if (color.has(start)) continue;
      const comp: number[] = [];
      color.set(start, 0);
      const q = [start];
      while (q.length) {
        const c = q.shift()!;
        comp.push(c);
        for (const n of adj.get(c)!) if (!color.has(n)) { color.set(n, 1 - color.get(c)!); q.push(n); }
      }
      if (comp.length < 4) continue;
      const groups = [comp.filter(c => color.get(c) === 0), comp.filter(c => color.get(c) === 1)];
      // Colour wrap: two same-coloured cells see each other -> that colour is false.
      for (const g of [0, 1]) {
        const grp = groups[g];
        if (grp.some(a => grp.some(b => a !== b && sees(a, b)))) {
          const elims = grp.map(c => [c, d] as [number, number]);
          return {
            technique: 'Simple Colouring', elims, focus: comp, evidence: grp, area: comp,
            text: `Follow the chain of strong links on ${d} and alternate two colours. Two cells of the same colour see each other, so that whole colour must be false: remove ${d} from ${cellList(grp)}.`,
          };
        }
      }
      // Colour trap: a cell seeing both colours.
      const elims: [number, number][] = [];
      for (let c = 0; c < 81; c++) {
        if (color.has(c) && comp.includes(c)) continue;
        if (!(s.cand[c] & bit(d))) continue;
        if (groups[0].some(a => sees(a, c)) && groups[1].some(b => sees(b, c))) elims.push([c, d]);
      }
      if (elims.length) return {
        technique: 'Simple Colouring', elims, focus: comp, evidence: elims.map(e => e[0]), area: comp,
        text: `The strong links on ${d} form a two-coloured chain: one colour is all true, the other all false. ${cellList(elims.map(e => e[0]))} sees both colours, so it cannot be ${d}.`,
      };
    }
  }
  return null;
};

/** Apply naked/hidden singles to a fixpoint; returns a contradiction description or null. */
function propagate(s: LState): string | null {
  for (let guard = 0; guard < 100; guard++) {
    let changed = false;
    for (let c = 0; c < 81; c++) {
      if (s.grid[c]) continue;
      if (!s.cand[c]) return `${cellName(c)} is left with no possible digit`;
      if (popcount(s.cand[c]) === 1) { place(s, c, digitsOf(s.cand[c])[0]); changed = true; }
    }
    for (let u = 0; u < 27; u++) for (let d = 1; d <= 9; d++) {
      if (placedIn(s, u, d)) continue;
      const pos = posOf(s, u, d);
      if (!pos.length) return `${unitName(u)} is left with nowhere to put ${d}`;
      if (pos.length === 1) { place(s, pos[0], d); changed = true; }
    }
    if (!changed) return null;
  }
  return null;
}

const forcingChain: Tech = s => {
  const cells: number[] = [];
  for (let c = 0; c < 81; c++) if (!s.grid[c] && popcount(s.cand[c]) <= 3) cells.push(c);
  cells.sort((a, b) => popcount(s.cand[a]) - popcount(s.cand[b]));
  for (const c of cells) for (const d of digitsOf(s.cand[c])) {
    const t = cloneState(s);
    place(t, c, d);
    const why = propagate(t);
    if (why) return {
      technique: 'Forcing Chain', elims: [[c, d]], focus: [c], evidence: [], area: [c],
      text: `Suppose ${cellName(c)} were ${d}. Following the singles that result, ${why}. That's a contradiction, so ${cellName(c)} cannot be ${d}.`,
    };
  }
  return null;
};

interface TechDef { name: string; fn: Tech; tier: number; weight: number }
const TECHS: TechDef[] = [
  { name: 'Full House', fn: fullHouse, tier: 1, weight: 1 },
  { name: 'Hidden Single', fn: hiddenSingle, tier: 1, weight: 2 },
  { name: 'Naked Single', fn: nakedSingle, tier: 2, weight: 4 },
  { name: 'Locked Candidates', fn: lockedCandidates, tier: 3, weight: 12 },
  { name: 'Naked Pair', fn: nakedSubset(2), tier: 3, weight: 15 },
  { name: 'Hidden Pair', fn: hiddenSubset(2), tier: 3, weight: 20 },
  { name: 'Naked Triple', fn: nakedSubset(3), tier: 3, weight: 25 },
  { name: 'Hidden Triple', fn: hiddenSubset(3), tier: 4, weight: 35 },
  { name: 'X-Wing', fn: fish(2), tier: 4, weight: 40 },
  { name: 'XY-Wing', fn: xyWing, tier: 4, weight: 45 },
  { name: 'XYZ-Wing', fn: xyzWing, tier: 4, weight: 55 },
  { name: 'Simple Colouring', fn: simpleColoring, tier: 4, weight: 55 },
  { name: 'Swordfish', fn: fish(3), tier: 4, weight: 60 },
  { name: 'Naked Quad', fn: nakedSubset(4), tier: 4, weight: 55 },
  { name: 'Hidden Quad', fn: hiddenSubset(4), tier: 5, weight: 70 },
  { name: 'Jellyfish', fn: fish(4), tier: 5, weight: 80 },
  { name: 'Forcing Chain', fn: forcingChain, tier: 5, weight: 120 },
];

const TIER_OF = new Map<string, number>();
const WEIGHT_OF = new Map<string, number>();
for (const t of TECHS) { TIER_OF.set(t.name, t.tier); WEIGHT_OF.set(t.name, t.weight); }
// Step technique names that differ from the def name
const alias = (n: string) => (n === 'Pointing Pair' || n === 'Box/Line Reduction' ? 'Locked Candidates' : n);
export const tierOf = (technique: string) => TIER_OF.get(alias(technique)) ?? 5;

export function nextStep(s: LState, maxTier = 5): Step | null {
  for (const t of TECHS) {
    if (t.tier > maxTier) break;
    const st = t.fn(s);
    if (st) return st;
  }
  return null;
}

export interface LogicResult { solved: boolean; counts: Record<string, number>; hardestTier: number; hardest: string; score: number }

export function logicSolve(grid: ArrayLike<number>, maxTier = 5): LogicResult {
  const s = initState(grid);
  const counts: Record<string, number> = {};
  let hardestTier = 0, hardest = 'Full House', score = 0;
  for (let i = 0; i < 400; i++) {
    if (s.grid.every(v => v)) return { solved: true, counts, hardestTier, hardest, score };
    const st = nextStep(s, maxTier);
    if (!st) break;
    const name = st.technique;
    counts[name] = (counts[name] ?? 0) + 1;
    const tier = tierOf(name);
    if (tier > hardestTier || (tier === hardestTier && (WEIGHT_OF.get(alias(name)) ?? 0) > (WEIGHT_OF.get(alias(hardest)) ?? 0))) { hardestTier = tier; hardest = name; }
    score += WEIGHT_OF.get(alias(name)) ?? 50;
    applyStep(s, st);
  }
  return { solved: s.grid.every(v => v), counts, hardestTier, hardest, score };
}

// ---------------------------------------------------------------- grading
export function classify(hardestTier: number, givens: number): Level {
  if (hardestTier <= 1 && givens >= 34) return 1;
  if (hardestTier <= 2) return 2;
  if (hardestTier === 3) return 3;
  if (hardestTier === 4) return 4;
  return 5;
}

export function gradePuzzle(puzzle: ArrayLike<number>): Grade | null {
  const r = logicSolve(puzzle);
  if (!r.solved) return null;
  const givens = Array.from(puzzle).filter(v => v).length;
  return { level: classify(r.hardestTier, givens), score: r.score + (81 - givens), techniques: r.counts, hardest: r.hardest };
}

// ---------------------------------------------------------------- generation
export function generateSolution(rng: Rng): number[] {
  return bruteSolve(new Array(81).fill(0), 1, rng).solution!;
}

const TARGETS: Record<Level, { minGivens: number; maxTier: number }> = {
  1: { minGivens: 36, maxTier: 1 },
  2: { minGivens: 27, maxTier: 2 },
  3: { minGivens: 22, maxTier: 3 },
  4: { minGivens: 20, maxTier: 4 },
  5: { minGivens: 17, maxTier: 5 },
};

/** Digs a puzzle with 180° rotational symmetry. Returns null if the attempt didn't hit the target level. */
export function generatePuzzle(rng: Rng, level: Level): { puzzle: string; solution: string; grade: Grade } | null {
  const solution = generateSolution(rng);
  const g = solution.slice();
  const { maxTier } = TARGETS[level];
  const minGivens = TARGETS[level].minGivens + (level === 1 ? Math.floor(rng() * 4) : 0);
  const pairs: number[] = [];
  for (let c = 0; c <= 40; c++) pairs.push(c);
  shuffle(rng, pairs);
  let givens = 81;
  for (const c of pairs) {
    const m = 80 - c;
    const removed = c === m ? 1 : 2;
    if (givens - removed < minGivens) continue;
    const a = g[c], b = g[m];
    g[c] = 0; g[m] = 0;
    let ok = bruteSolve(g, 2).count === 1;
    // For levels 1-4, keep the puzzle within reach of the target tier while digging.
    if (ok && level < 5) ok = logicSolve(g, maxTier).solved;
    if (ok) givens -= removed; else { g[c] = a; g[m] = b; }
  }
  const grade = gradePuzzle(g);
  if (!grade || grade.level !== level) return null;
  return { puzzle: gridToString(g), solution: gridToString(solution), grade };
}

// ---------------------------------------------------------------- hints
export interface SudokuMove { cell: number; digit: number } // digit 0 = erase

/** Coach-quality hint for the player's current grid. */
/**
 * Explains only the eliminations that feed this placement (walking back from it), spelling out
 * at most the last two, instead of every deduction made on the board since the start.
 */
function relevantExplain(chain: Step[], st: Step): string {
  const rel = new Set<number>([...st.area, ...st.focus, ...st.evidence, ...(st.place ? [st.place[0]] : [])]);
  const kept: Step[] = [];
  for (let k = chain.length - 1; k >= 0; k--) {
    const x = chain[k];
    if (x.elims.some(([c]) => rel.has(c))) { kept.unshift(x); for (const c of x.focus) rel.add(c); }
  }
  const shown = kept.slice(-2);
  const skipped = kept.length - shown.length;
  return [skipped ? `First, ${skipped} other deduction${skipped > 1 ? 's clear' : ' clears'} candidates the same way.` : '', ...shown.map(x => x.text), st.text].filter(Boolean).join(' ');
}

export function sudokuHint(current: ArrayLike<number>, solution: ArrayLike<number>): Hint<SudokuMove> {
  const cur = Array.from(current);
  const wrong = cur.findIndex((v, c) => v && v !== solution[c]);
  if (wrong >= 0) {
    const u = CELL_UNITS[wrong][2];
    return {
      technique: 'Check your work', nudge: `Something in ${unitName(u)} doesn't add up.`,
      explain: `${cellName(wrong)} should not be ${cur[wrong]}. One wrong digit quietly breaks every deduction after it, so clear it before going on.`,
      area: UNITS[u], focus: [wrong], evidence: [], move: { cell: wrong, digit: 0 },
    };
  }
  const s = initState(cur);
  const chain: Step[] = [];
  for (let i = 0; i < 60; i++) {
    const st = nextStep(s);
    if (!st) break;
    if (st.place) {
      const [c, d] = st.place;
      const key = chain.length ? chain.reduce((a, b) => (tierOf(b.technique) > tierOf(a.technique) ? b : a)) : st;
      const explain = relevantExplain(chain, st);
      return {
        technique: key.technique,
        nudge: chain.length
          ? `Try a ${key.technique} in the highlighted area. It unlocks the next digit.`
          : `There's a ${st.technique.toLowerCase()} in the highlighted area.`,
        explain,
        area: key.area, focus: [c], evidence: [...new Set([...chain.flatMap(x => x.focus), ...st.evidence])],
        move: { cell: c, digit: d },
      };
    }
    chain.push(st);
    applyStep(s, st);
  }
  const empty = cur.findIndex(v => !v);
  return {
    technique: 'Reveal', nudge: 'This position is beyond our hint engine. Here is a free cell.',
    explain: `${cellName(empty)} is ${solution[empty]}.`, area: [empty], focus: [empty], evidence: [],
    move: { cell: empty, digit: solution[empty] },
  };
}
