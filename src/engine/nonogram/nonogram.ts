/**
 * Nonogram (paint by numbers). Each row and column clue lists its runs of filled cells, in
 * order, separated by at least one empty cell.
 *
 * Cell states while solving: 0 unknown, 1 filled, 2 empty. A puzzle stores its picture as
 * a string of '0'/'1'; clues are derived.
 */
import type { Rng } from '../rng';
import type { Grade, Hint, Level } from '../types';

export interface NonogramPuzzle { w: number; h: number; solution: string }

export function cluesOf(p: NonogramPuzzle) {
  const row = (r: number) => runsOf(Array.from({ length: p.w }, (_, c) => p.solution[r * p.w + c] === '1'));
  const col = (c: number) => runsOf(Array.from({ length: p.h }, (_, r) => p.solution[r * p.w + c] === '1'));
  return { rows: Array.from({ length: p.h }, (_, r) => row(r)), cols: Array.from({ length: p.w }, (_, c) => col(c)) };
}
export function runsOf(cells: boolean[]): number[] {
  const out: number[] = [];
  let n = 0;
  for (const f of cells) { if (f) n++; else if (n) { out.push(n); n = 0; } }
  if (n) out.push(n);
  return out;
}

/** Line i: rows are 0..h-1, columns h..h+w-1. */
export const lineCells = (p: { w: number; h: number }, i: number) =>
  i < p.h ? Array.from({ length: p.w }, (_, c) => i * p.w + c) : Array.from({ length: p.h }, (_, r) => r * p.w + (i - p.h));
export const lineName = (p: { h: number }, i: number) => (i < p.h ? `row ${i + 1}` : `column ${i - p.h + 1}`);
export const cellName = (w: number, i: number) => `R${Math.floor(i / w) + 1}C${(i % w) + 1}`;

// ---------------------------------------------------------------- line solvers
/** Exact line solving: every cell that is the same in all arrangements consistent with the
 * clue and the cells already known. Returns null on contradiction. */
export function solveLine(clue: number[], line: number[]): number[] | null {
  const n = line.length, k = clue.length;
  // fw[j][i]: first j runs fit in cells [0, i). bw[j][i]: runs j..k-1 fit in [i, n).
  const fw = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(false));
  const bw = Array.from({ length: k + 1 }, () => new Array(n + 2).fill(false));
  fw[0][0] = true;
  for (let i = 1; i <= n; i++) fw[0][i] = fw[0][i - 1] && line[i - 1] !== 1;
  const clear = (a: number, b: number) => { for (let x = a; x < b; x++) if (line[x] === 2) return false; return true; };
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    for (let i = 1; i <= n; i++) {
      let ok = fw[j][i - 1] && line[i - 1] !== 1;
      const s = i - len;
      if (!ok && s >= 0 && clear(s, i)) ok = j === 1 ? fw[0][s] : s >= 1 && line[s - 1] !== 1 && fw[j - 1][s - 1];
      fw[j][i] = ok;
    }
  }
  bw[k][n] = true;
  for (let i = n - 1; i >= 0; i--) bw[k][i] = bw[k][i + 1] && line[i] !== 1;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    for (let i = n - 1; i >= 0; i--) {
      let ok = line[i] !== 1 && bw[j][i + 1];
      const e = i + len;
      if (!ok && e <= n && clear(i, e)) ok = j === k - 1 ? bw[k][e] : e < n && line[e] !== 1 && bw[j + 1][e + 1];
      bw[j][i] = ok;
    }
  }
  if (!fw[k][n]) return null;
  const canFill = new Array(n).fill(false), canEmpty = new Array(n).fill(false);
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= n; s++) {
      if (!clear(s, s + len)) continue;
      const left = j === 0 ? fw[0][s] : s >= 1 && line[s - 1] !== 1 && fw[j][s - 1];
      const e = s + len;
      const right = j === k - 1 ? bw[k][e] : e < n && line[e] !== 1 && bw[j + 1][e + 1];
      if (left && right) for (let x = s; x < e; x++) canFill[x] = true;
    }
  }
  for (let c = 0; c < n; c++) {
    if (line[c] === 1) continue;
    for (let j = 0; j <= k && !canEmpty[c]; j++) if (fw[j][c] && bw[j][c + 1]) canEmpty[c] = true;
  }
  const out = line.slice();
  for (let c = 0; c < n; c++) {
    if (!canFill[c] && !canEmpty[c]) return null;
    if (canFill[c] && !canEmpty[c]) out[c] = 1;
    else if (canEmpty[c] && !canFill[c]) out[c] = 2;
  }
  return out;
}

/** Leftmost legal placement of every run (start index per run), honouring known cells. */
function leftmost(clue: number[], line: number[]): number[] | null {
  const n = line.length, k = clue.length;
  // suffix feasibility, as in solveLine
  const bw = Array.from({ length: k + 1 }, () => new Array(n + 2).fill(false));
  const clear = (a: number, b: number) => { for (let x = a; x < b; x++) if (line[x] === 2) return false; return true; };
  bw[k][n] = true;
  for (let i = n - 1; i >= 0; i--) bw[k][i] = bw[k][i + 1] && line[i] !== 1;
  for (let j = k - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    let ok = line[i] !== 1 && bw[j][i + 1];
    const e = i + clue[j];
    if (!ok && e <= n && clear(i, e)) ok = j === k - 1 ? bw[k][e] : e < n && line[e] !== 1 && bw[j + 1][e + 1];
    bw[j][i] = ok;
  }
  const starts: number[] = [];
  let pos = 0;
  for (let j = 0; j < k; j++) {
    let placed = false;
    for (let s = pos; s + clue[j] <= n; s++) {
      if (s > pos && line[s - 1] === 1) break; // can't skip past a filled cell
      const e = s + clue[j];
      if (!clear(s, e) || (e < n && line[e] === 1)) continue;
      if (j === k - 1 ? bw[k][e] : e < n && bw[j + 1][e + 1]) { starts.push(s); pos = e + 1; placed = true; break; }
    }
    if (!placed) return null;
  }
  return starts;
}

/** The overlap ("simple boxes and spaces") method a person uses on paper. */
export function overlapLine(clue: number[], line: number[]): number[] | null {
  const n = line.length;
  if (!clue.length) return line.map(v => (v === 0 ? 2 : v));
  const L = leftmost(clue, line);
  const Rrev = leftmost(clue.slice().reverse(), line.slice().reverse());
  if (!L || !Rrev) return null;
  const R = Rrev.map((s, j) => n - s - clue[clue.length - 1 - j]).reverse();
  const out = line.slice();
  const covered = new Array(n).fill(false);
  clue.forEach((len, j) => {
    for (let x = R[j]; x < L[j] + len; x++) if (out[x] === 0) out[x] = 1;
    for (let x = L[j]; x < R[j] + len; x++) covered[x] = true;
  });
  for (let x = 0; x < n; x++) if (!covered[x] && out[x] === 0) out[x] = 2;
  return out;
}

// ---------------------------------------------------------------- logic solver
export interface NState { cells: number[] }
export interface NStep { technique: string; line: number; set: [number, number][]; text: string }

const lineOf = (p: NonogramPuzzle, s: NState, i: number) => lineCells(p, i).map(c => s.cells[c]);
const changes = (p: NonogramPuzzle, i: number, before: number[], after: number[]): [number, number][] => {
  const cs = lineCells(p, i);
  return after.flatMap((v, x) => (v !== before[x] ? [[cs[x], v] as [number, number]] : []));
};
const fmtClue = (c: number[]) => (c.length ? c.join(' ') : '0');
const fmtCells = (w: number, set: [number, number][], v: number) => {
  const cs = set.filter(([, x]) => x === v).map(([c]) => cellName(w, c));
  return cs.length > 4 ? `${cs.slice(0, 3).join(', ')} and ${cs.length - 3} more` : cs.join(', ');
};
const describe = (p: NonogramPuzzle, set: [number, number][]) => {
  const f = set.filter(x => x[1] === 1).length, e = set.filter(x => x[1] === 2).length;
  return [f ? `fill ${fmtCells(p.w, set, 1)}` : '', e ? `cross out ${fmtCells(p.w, set, 2)}` : ''].filter(Boolean).join(' and ');
};

type Clues = ReturnType<typeof cluesOf>;
const clueFor = (p: NonogramPuzzle, cl: Clues, i: number) => (i < p.h ? cl.rows[i] : cl.cols[i - p.h]);

function finishedLine(p: NonogramPuzzle, cl: Clues, s: NState): NStep | null {
  for (let i = 0; i < p.h + p.w; i++) {
    const clue = clueFor(p, cl, i), line = lineOf(p, s, i);
    if (!line.includes(0)) continue;
    const filled = line.filter(v => v === 1).length, total = clue.reduce((a, b) => a + b, 0);
    if (filled === total && runsOf(line.map(v => v === 1)).join() === clue.join()) {
      const set = changes(p, i, line, line.map(v => (v === 0 ? 2 : v)));
      return { technique: 'Finished Line', line: i, set, text: `${cap(lineName(p, i))} (clue ${fmtClue(clue)}) already has all its filled cells, so the rest are empty: ${describe(p, set)}.` };
    }
  }
  return null;
}

function bigOverlap(p: NonogramPuzzle, cl: Clues, s: NState): NStep | null {
  for (let i = 0; i < p.h + p.w; i++) {
    const clue = clueFor(p, cl, i), line = lineOf(p, s, i);
    if (line.some(v => v !== 0)) continue; // clue alone, on an untouched line
    const out = overlapLine(clue, line);
    if (!out) continue;
    const set = changes(p, i, line, out);
    if (set.length) return { technique: 'Big Overlap', line: i, set,
      text: `Slide the runs of ${lineName(p, i)} (clue ${fmtClue(clue)}) as far left as they go, then as far right. Cells covered by the same run both times must be filled: ${describe(p, set)}.` };
  }
  return null;
}

function edgeReach(p: NonogramPuzzle, cl: Clues, s: NState): NStep | null {
  for (let i = 0; i < p.h + p.w; i++) {
    const clue = clueFor(p, cl, i), line = lineOf(p, s, i);
    if (!line.includes(0)) continue;
    const out = overlapLine(clue, line);
    if (!out) continue;
    const set = changes(p, i, line, out);
    if (set.length) return { technique: 'Edge Reach', line: i, set,
      text: `Using the cells already marked in ${lineName(p, i)} (clue ${fmtClue(clue)}), find how far left and right each run can reach. That pins down: ${describe(p, set)}.` };
  }
  return null;
}

function lineLogic(p: NonogramPuzzle, cl: Clues, s: NState): NStep | null {
  for (let i = 0; i < p.h + p.w; i++) {
    const clue = clueFor(p, cl, i), line = lineOf(p, s, i);
    if (!line.includes(0)) continue;
    const out = solveLine(clue, line);
    if (!out) continue;
    const set = changes(p, i, line, out);
    if (set.length) return { technique: 'Line Logic', line: i, set,
      text: `Consider every way the runs ${fmtClue(clue)} can fit ${lineName(p, i)} around the cells already known. In all of them you must ${describe(p, set)}.` };
  }
  return null;
}

function propagate(p: NonogramPuzzle, cl: Clues, s: NState): string | null {
  for (let guard = 0; guard < 500; guard++) {
    let changed = false;
    for (let i = 0; i < p.h + p.w; i++) {
      const line = lineOf(p, s, i);
      if (!line.includes(0)) {
        if (runsOf(line.map(v => v === 1)).join() !== clueFor(p, cl, i).join()) return `${lineName(p, i)} no longer matches its clue`;
        continue;
      }
      const out = solveLine(clueFor(p, cl, i), line);
      if (!out) return `${lineName(p, i)} can no longer fit its clue`;
      const set = changes(p, i, line, out);
      for (const [c, v] of set) { s.cells[c] = v; changed = true; }
    }
    if (!changed) return null;
  }
  return null;
}

function whatIf(p: NonogramPuzzle, cl: Clues, s: NState): NStep | null {
  for (let c = 0; c < s.cells.length; c++) {
    if (s.cells[c] !== 0) continue;
    for (const v of [1, 2]) {
      const t: NState = { cells: s.cells.slice() };
      t.cells[c] = v;
      const why = propagate(p, cl, t);
      if (why) {
        const other = v === 1 ? 2 : 1;
        return { technique: 'What-If', line: Math.floor(c / p.w), set: [[c, other]],
          text: `Suppose ${cellName(p.w, c)} were ${v === 1 ? 'filled' : 'empty'}. Following the forced lines, ${why}. So it must be ${other === 1 ? 'filled' : 'empty'}.` };
      }
    }
  }
  return null;
}

const TECHS = [finishedLine, bigOverlap, edgeReach, lineLogic, whatIf];
const TIER: Record<string, number> = { 'Finished Line': 1, 'Big Overlap': 1, 'Edge Reach': 2, 'Line Logic': 3, 'What-If': 5 };
const WEIGHT: Record<string, number> = { 'Finished Line': 1, 'Big Overlap': 2, 'Edge Reach': 4, 'Line Logic': 12, 'What-If': 60 };

export function nextNStep(p: NonogramPuzzle, s: NState, clues = cluesOf(p)): NStep | null {
  for (const t of TECHS) { const st = t(p, clues, s); if (st) return st; }
  return null;
}
export const applyNStep = (s: NState, st: NStep) => { for (const [c, v] of st.set) s.cells[c] = v; };

export function nonogramLogicSolve(p: NonogramPuzzle) {
  const clues = cluesOf(p);
  const s: NState = { cells: new Array(p.w * p.h).fill(0) };
  const counts: Record<string, number> = {};
  let hardestTier = 0, hardest = 'Big Overlap', score = 0;
  for (let it = 0; it < 4000; it++) {
    if (!s.cells.includes(0)) {
      const ok = s.cells.every((v, i) => (v === 1) === (p.solution[i] === '1'));
      return { solved: ok, counts, hardestTier, hardest, score };
    }
    const st = nextNStep(p, s, clues);
    if (!st) break;
    counts[st.technique] = (counts[st.technique] ?? 0) + 1;
    if (TIER[st.technique] > hardestTier) { hardestTier = TIER[st.technique]; hardest = st.technique; }
    score += WEIGHT[st.technique];
    applyNStep(s, st);
  }
  return { solved: false, counts, hardestTier, hardest, score };
}

// ---------------------------------------------------------------- generation
export const NONOGRAM_SIZES: Record<Level, [number, number][]> = { 1: [[5, 5], [8, 8]], 2: [[10, 10]], 3: [[15, 15]], 4: [[15, 15]], 5: [[20, 20]] };
/** Smoothing passes: more smoothing = bigger shapes = easier. */
const SMOOTH: Record<Level, number[]> = { 1: [2, 3], 2: [2, 3], 3: [1, 2], 4: [0, 1], 5: [0, 1] };
const ACCEPT: Record<Level, (t: number, c: Record<string, number>) => boolean> = {
  1: t => t <= 2,
  2: t => t <= 2,
  3: (t, c) => t <= 3 && (c['Line Logic'] ?? 0) <= 3,
  4: (t, c) => t === 3 && (c['Line Logic'] ?? 0) >= 2,
  5: (t, c) => t === 5 || (t === 3 && (c['Line Logic'] ?? 0) >= 12),
};

/** Organic, often mirror-symmetric pictures: smoothed noise reads like creatures and masks. */
function makeImage(rng: Rng, w: number, h: number, smooth: number): boolean[] {
  const sym = rng() < 0.65;
  const density = 0.48 + rng() * 0.14;
  let g = Array.from({ length: w * h }, () => rng() < density);
  if (sym) for (let r = 0; r < h; r++) for (let c = 0; c < w / 2; c++) g[r * w + (w - 1 - c)] = g[r * w + c];
  for (let pass = 0; pass < smooth; pass++) {
    const next = g.slice();
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      let n = 0, t = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= h || cc < 0 || cc >= w) continue;
        t++; if (g[rr * w + cc]) n++;
      }
      next[r * w + c] = n * 2 > t || (n * 2 === t && g[r * w + c]);
    }
    g = next;
  }
  return g;
}

export function generateNonogram(rng: Rng, level: Level): { puzzle: NonogramPuzzle; grade: Grade } | null {
  const sizes = NONOGRAM_SIZES[level];
  const [w, h] = sizes[Math.floor(rng() * sizes.length)];
  const smooths = SMOOTH[level];
  const img = makeImage(rng, w, h, smooths[Math.floor(rng() * smooths.length)]);
  const fill = img.filter(Boolean).length / img.length;
  if (fill < 0.3 || fill > 0.72) return null;
  // No fully empty lines: they make dull clues ("0").
  for (let r = 0; r < h; r++) if (!img.slice(r * w, r * w + w).some(Boolean)) return null;
  for (let c = 0; c < w; c++) if (!Array.from({ length: h }, (_, r) => img[r * w + c]).some(Boolean)) return null;
  const puzzle: NonogramPuzzle = { w, h, solution: img.map(b => (b ? '1' : '0')).join('') };
  const r = nonogramLogicSolve(puzzle);
  if (!r.solved || !ACCEPT[level](r.hardestTier, r.counts)) return null;
  return { puzzle, grade: { level, score: r.score + w * h, techniques: r.counts, hardest: r.hardest } };
}

// ---------------------------------------------------------------- hints
export interface NonogramMove { set: [number, number][] } // [cell, 1 fill | 2 cross | 0 clear]

/** marks: 0 unknown, 1 filled, 2 crossed. */
export function nonogramHint(p: NonogramPuzzle, marks: ArrayLike<number>): Hint<NonogramMove> {
  const wrongFill = Array.from(marks).findIndex((m, i) => m === 1 && p.solution[i] !== '1');
  const wrongCross = Array.from(marks).findIndex((m, i) => m === 2 && p.solution[i] === '1');
  const wrong = wrongFill >= 0 ? wrongFill : wrongCross;
  if (wrong >= 0) {
    const row = Math.floor(wrong / p.w);
    return { technique: 'Check your work', nudge: `Something in ${lineName(p, row)} isn't right.`,
      explain: wrongFill >= 0 ? `${cellName(p.w, wrong)} shouldn't be filled.` : `${cellName(p.w, wrong)} is crossed out, but it's part of the picture.`,
      area: lineCells(p, row), focus: [wrong], evidence: [], move: { set: [[wrong, 0]] } };
  }
  const s: NState = { cells: Array.from(marks) };
  const st = nextNStep(p, s);
  if (!st) {
    const i = Array.from(marks).findIndex((m, k) => m === 0 && p.solution[k] === '1');
    return { technique: 'Reveal', nudge: 'Here is a free cell.', explain: `${cellName(p.w, i)} is filled.`, area: [i], focus: [i], evidence: [], move: { set: [[i, 1]] } };
  }
  return {
    technique: st.technique,
    nudge: `Look at ${lineName(p, st.line)}.`,
    explain: st.text, area: st.technique === 'What-If' ? [st.set[0][0]] : lineCells(p, st.line), focus: st.set.map(x => x[0]), evidence: [],
    move: { set: st.set },
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
