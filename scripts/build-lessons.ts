/**
 * Harvests Practice-mode positions from the graded banks: for every lesson technique, real
 * positions where that technique is the *simplest* next logical step (the solvers try
 * techniques in order of difficulty). The first two become the "Watch" demonstrations,
 * the rest are drills. Rare techniques missing from the bank are hunted in freshly
 * generated puzzles. Output: public/bank/lessons-<game>.json (served to signed-in players).
 *
 *   npm run lessons [-- sudoku|crowns|minesweeper]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { makeRng } from '../src/engine/rng';
import type { BankEntry, Level } from '../src/engine/types';
import { allLessons } from '../src/lib/course';
import { applyStep, generatePuzzle, initState, nextStep, parseGrid } from '../src/engine/sudoku/sudoku';
import { applyCStep, decodeRegions, generateCrowns, geometry, initCState, nextCStep, encodeRegions } from '../src/engine/crowns/crowns';
import { applyMStep, floodReveal, generateMines, neighborsOf, newMState, nextMStep, type MinesPuzzle } from '../src/engine/minesweeper/minesweeper';
import { applyKStep, generateKakuro, initKState, nextKStep, type KakuroPuzzle } from '../src/engine/kakuro/kakuro';
import { applyNStep, cluesOf, generateNonogram, lineCells, nextNStep, type NonogramPuzzle } from '../src/engine/nonogram/nonogram';

const WANT = 6;            // 2 demos + 4 drills
const HUNT_MS = 90_000;    // per game, for techniques the bank lacks
const only = process.argv.slice(2).filter(a => !a.startsWith('-'));

type Store = Map<string, { positions: unknown[]; puzzles: Set<string> }>;
const newStore = (game: string): Store => new Map(allLessons(game).map(l => [l.technique, { positions: [], puzzles: new Set<string>() }]));
const wants = (s: Store, t: string, id: string) => { const e = s.get(t); return !!e && e.positions.length < WANT && !e.puzzles.has(id); };
const add = (s: Store, t: string, id: string, pos: unknown) => { const e = s.get(t)!; e.positions.push(pos); e.puzzles.add(id); };
const missing = (s: Store) => [...s.entries()].filter(([, e]) => e.positions.length < WANT).map(([t]) => t);

function applyPuzzles(bank: BankEntry<unknown>[], technique: string) {
  return bank.filter(e => (e.grade.techniques[technique] ?? 0) > 0).sort((a, b) => a.level - b.level || a.grade.score - b.grade.score).slice(0, 3).map(e => e.id);
}

function write(game: string, store: Store, bank: BankEntry<unknown>[]) {
  const out: Record<string, { positions: unknown[]; apply: string[] }> = {};
  for (const [t, e] of store) out[t] = { positions: e.positions, apply: applyPuzzles(bank, t) };
  writeFileSync(`public/bank/lessons-${game}.json`, JSON.stringify(out));
  console.log(`${game}:`, Object.fromEntries([...store].map(([t, e]) => [t, e.positions.length])));
}

const load = <P>(game: string) => (JSON.parse(readFileSync(`public/bank/${game}.json`, 'utf8')) as BankEntry<P>[]).sort((a, b) => a.level - b.level);

// ---------------------------------------------------------------- sudoku
function sudoku() {
  const bank = load<{ givens: string; solution: string }>('sudoku');
  const store = newStore('sudoku');
  const scan = (id: string, givens: string, solution: string) => {
    const s = initState(parseGrid(givens));
    for (let i = 0; i < 400; i++) {
      const st = nextStep(s);
      if (!st) break;
      if (wants(store, st.technique, id)) {
        add(store, st.technique, id, {
          puzzleId: id, values: s.grid.join(''), cand: s.cand.slice(), solution,
          step: { technique: st.technique, text: st.text, area: st.area, focus: st.focus, evidence: st.evidence, place: st.place, elims: st.elims.length ? st.elims : undefined },
        });
      }
      applyStep(s, st);
    }
  };
  for (const e of bank) scan(e.id, e.puzzle.givens, e.puzzle.solution);
  const rng = makeRng('lesson-hunt-sudoku');
  const t0 = Date.now();
  for (let k = 0; missing(store).length && Date.now() - t0 < HUNT_MS; k++) {
    const r = generatePuzzle(rng, 5 as Level);
    if (r) scan(`gen-${k}`, r.puzzle, r.solution);
  }
  write('sudoku', store, bank);
}

// ---------------------------------------------------------------- crowns
function crowns() {
  const bank = load<{ n: number; regions: string; solution: number[] }>('crowns');
  const store = newStore('crowns');
  const scan = (id: string, n: number, regionsStr: string) => {
    const regions = decodeRegions(regionsStr);
    const geo = geometry(n, regions);
    const s = initCState(n);
    for (let i = 0; i < 500; i++) {
      const st = nextCStep(geo, s);
      if (!st) break;
      if (wants(store, st.technique, id)) {
        const marks = Array.from({ length: n * n }, (_, c) => (s.crown[c] ? 2 : s.cand[c] ? 0 : 1)).join('');
        add(store, st.technique, id, {
          puzzleId: id, n, regions: regionsStr, marks,
          step: { technique: st.technique, text: st.text, area: st.area, focus: st.focus, place: st.place, elims: st.elims.length ? st.elims : undefined },
        });
      }
      applyCStep(geo, s, st);
      if (s.crown.reduce((a, b) => a + b, 0) === n) break;
    }
  };
  for (const e of bank) scan(e.id, e.puzzle.n, e.puzzle.regions);
  const rng = makeRng('lesson-hunt-crowns');
  const t0 = Date.now();
  for (let k = 0; missing(store).length && Date.now() - t0 < HUNT_MS; k++) {
    const r = generateCrowns(rng, 5 as Level);
    if (r) scan(`gen-${k}`, r.puzzle.n, encodeRegions(r.puzzle.regions));
  }
  write('crowns', store, bank);
}

// ---------------------------------------------------------------- minesweeper
function minesweeper() {
  const bank = load<MinesPuzzle>('minesweeper');
  const store = newStore('minesweeper');
  const scan = (id: string, p: MinesPuzzle) => {
    const s = newMState(p);
    floodReveal(s, p.start);
    const nb = neighborsOf(p.w, p.h);
    for (let i = 0; i < 5000; i++) {
      const st = nextMStep(s);
      if (!st) break;
      // Lessons group 'Satisfied Number' and 'Forced Mines' by name; the rest map 1:1.
      if (wants(store, st.technique, id)) {
        add(store, st.technique, id, {
          puzzleId: id, w: p.w, h: p.h, mines: p.mines, open: Array.from(s.open).join(''), flags: Array.from(s.flag).join(''),
          step: { technique: st.technique, text: st.text, focus: st.focus, area: [...new Set(st.focus.flatMap(f => [f, ...nb[f]]))], safe: st.safe, mines: st.mines },
        });
      }
      applyMStep(s, st);
    }
  };
  for (const e of bank) scan(e.id, e.puzzle);
  const rng = makeRng('lesson-hunt-mines');
  const t0 = Date.now();
  for (let k = 0; missing(store).length && Date.now() - t0 < HUNT_MS; k++) {
    const r = generateMines(rng, 4 as Level);
    if (r) scan(`gen-${k}`, r.puzzle);
  }
  write('minesweeper', store, bank);
}

// ---------------------------------------------------------------- kakuro
function kakuro() {
  const bank = load<KakuroPuzzle>('kakuro');
  const store = newStore('kakuro');
  const scan = (id: string, p: KakuroPuzzle) => {
    const s = initKState(p);
    for (let i = 0; i < 2000; i++) {
      const st = nextKStep(p, s);
      if (!st) break;
      if (wants(store, st.technique, id)) {
        add(store, st.technique, id, {
          puzzleId: id, w: p.w, h: p.h, grid: p.grid, across: p.across, down: p.down, solution: p.solution,
          values: s.vals.join(','), cand: s.cand.slice(),
          step: { technique: st.technique, text: st.text, area: st.area, focus: st.focus, place: st.place, elims: st.elims.length ? st.elims : undefined },
        });
      }
      applyKStep(p, s, st);
    }
  };
  for (const e of bank) scan(e.id, e.puzzle);
  const rng = makeRng('lesson-hunt-kakuro');
  const t0 = Date.now();
  for (let k = 0; missing(store).length && Date.now() - t0 < HUNT_MS; k++) {
    const r = generateKakuro(rng, (4 + (k % 2)) as Level);
    if (r) scan(`gen-${k}`, r.puzzle);
  }
  write('kakuro', store, bank);
}

// ---------------------------------------------------------------- nonogram
function nonogram() {
  const bank = load<NonogramPuzzle>('nonogram');
  const store = newStore('nonogram');
  const scan = (id: string, p: NonogramPuzzle) => {
    const clues = cluesOf(p);
    const s = { cells: new Array(p.w * p.h).fill(0) };
    for (let i = 0; i < 4000; i++) {
      const st = nextNStep(p, s, clues);
      if (!st) break;
      if (wants(store, st.technique, id)) {
        add(store, st.technique, id, {
          puzzleId: id, w: p.w, h: p.h, solution: p.solution, cells: s.cells.join(''),
          step: { technique: st.technique, text: st.text, line: st.line, set: st.set, area: st.technique === 'What-If' ? [st.set[0][0]] : lineCells(p, st.line) },
        });
      }
      applyNStep(s, st);
    }
  };
  for (const e of bank) scan(e.id, e.puzzle);
  const rng = makeRng('lesson-hunt-nonogram');
  const t0 = Date.now();
  for (let k = 0; missing(store).length && Date.now() - t0 < HUNT_MS; k++) {
    const r = generateNonogram(rng, 5 as Level);
    if (r) scan(`gen-${k}`, r.puzzle);
  }
  write('nonogram', store, bank);
}

if (!only.length || only.includes('sudoku')) sudoku();
if (!only.length || only.includes('crowns')) crowns();
if (!only.length || only.includes('minesweeper')) minesweeper();
if (!only.length || only.includes('kakuro')) kakuro();
if (!only.length || only.includes('nonogram')) nonogram();
