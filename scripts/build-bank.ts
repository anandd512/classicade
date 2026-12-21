/**
 * Builds the curated puzzle banks in public/bank/. Every puzzle is:
 *  1. generated from a fixed seed (reproducible),
 *  2. proven unique,
 *  3. solved by a human-technique solver and graded on the techniques it needs,
 *  4. curated for variety: candidates are bucketed by their hardest technique and
 *     picked round-robin, so a level never becomes "the same trick fifty times".
 * Usage: npm run bank [-- sudoku|crowns|minesweeper] [--count N]
 */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { hashString, makeRng } from '../src/engine/rng';
import type { Grade, Level } from '../src/engine/types';
import { generatePuzzle } from '../src/engine/sudoku/sudoku';
import { generateCrowns, encodeRegions } from '../src/engine/crowns/crowns';
import { generateMines } from '../src/engine/minesweeper/minesweeper';
import { generateKakuro } from '../src/engine/kakuro/kakuro';
import { generateNonogram } from '../src/engine/nonogram/nonogram';
import { answerPools, generateHunch } from '../src/engine/hunch/hunch';
import { generateMorph, morphGraphs, MORPH_LEVELS } from '../src/engine/morph/morph';
import { isClean } from '../src/engine/words/blocklist';
import { generateCrossword, makeVocab, parseClues } from '../src/engine/crossword/crossword';
import { generateTiles } from '../src/engine/tiles/tiles';

const readWords = (f: string) => readFileSync(`data/words/${f}`, 'utf8').split('\n').map(w => w.trim()).filter(Boolean);
const ESL = readWords('3esl.txt'), TWO = readWords('2of12.txt');
const HUNCH_POOLS = answerPools(ESL, TWO);
const MORPH_GRAPHS = morphGraphs(ESL);
const CLUES = (() => {
  const { db, problems } = parseClues([3, 4, 5, 6, 7].map(n => readFileSync(`data/clues/${n}.txt`, 'utf8')).join('\n'));
  if (problems.length) throw new Error(`clue database problems:\n${problems.join('\n')}`);
  for (const w of Object.keys(db)) if (!isClean(w)) delete db[w];
  return db;
})();
const XW_VOCAB = makeVocab(Object.keys(CLUES));
// Tiles: the target comes from a greedy player using only everyday words; any ENABLE word is legal.
const VALID = new Set(readFileSync('public/words/valid.txt', 'utf8').split('\n'));
const TILES_COMMON = JSON.parse(readFileSync('public/words/common.json', 'utf8')) as Record<number, string[]>;
const TILES_STARTERS = [...TILES_COMMON[5], ...TILES_COMMON[6]].filter(isClean);
const MORPH_ENDS = (n: number) => ESL.filter(w => w.length === n && isClean(w));

const args = process.argv.slice(2);
const only = args.filter(a => !a.startsWith('--') && !/^\d+$/.test(a));
const countArg = args.indexOf('--count');
const PER_LEVEL = countArg >= 0 ? +args[countArg + 1] : 0;

type Gen = (seed: string, level: Level) => { puzzle: unknown; grade: Grade } | null;

type Cand = { seed: string; puzzle: unknown; grade: Grade };
/** Keeps the middle of a level's candidates by grade score, so puzzles within a level feel alike. */
const middle = (lo: number, hi: number) => (cands: Cand[]) => {
  const sorted = [...cands].sort((a, b) => a.grade.score - b.grade.score);
  return sorted.slice(Math.floor(sorted.length * lo), Math.ceil(sorted.length * hi));
};

const GAMES: Record<string, { gen: Gen; perLevel: number; oversample: number; levelCounts?: Partial<Record<Level, number>>; filter?: (c: Cand[]) => Cand[] }> = {
  sudoku: {
    perLevel: 150, oversample: 2,
    gen: (seed, level) => {
      const r = generatePuzzle(makeRng(seed), level);
      return r && { puzzle: { givens: r.puzzle, solution: r.solution }, grade: r.grade };
    },
  },
  crowns: {
    perLevel: 150, oversample: 2,
    gen: (seed, level) => {
      const r = generateCrowns(makeRng(seed), level);
      return r && { puzzle: { n: r.puzzle.n, regions: encodeRegions(r.puzzle.regions), solution: r.puzzle.solution }, grade: r.grade };
    },
  },
  kakuro: {
    // Dailies use levels 1-3, so those get the deepest pools.
    perLevel: 150, oversample: 1.5, levelCounts: { 4: 80, 5: 80 },
    gen: (seed, level) => {
      const r = generateKakuro(makeRng(seed), level);
      return r && { puzzle: r.puzzle, grade: r.grade };
    },
  },
  hunch: {
    perLevel: 200, oversample: 1, levelCounts: { 4: 150, 5: 150 },
    gen: (seed, level) => generateHunch(makeRng(seed), level, HUNCH_POOLS),
  },
  morph: {
    perLevel: 200, oversample: 1, levelCounts: { 4: 150, 5: 150 },
    gen: (seed, level) => generateMorph(makeRng(seed), level, MORPH_GRAPHS[MORPH_LEVELS[level].length], MORPH_ENDS(MORPH_LEVELS[level].length)),
  },
  crossword: {
    perLevel: 150, oversample: 1.5, levelCounts: { 4: 100, 5: 100 },
    // About a third of Expert and World-Class puzzles are themed (smaller grids are too tight to fill around theme answers).
    gen: (seed, level) => {
      if (level < 4 || hashString(seed) % 3 !== 0) return generateCrossword(makeRng(seed), level, XW_VOCAB, CLUES);
      // Pre-placed theme answers make a grid harder to fill: give themed seeds more templates.
      for (let k = 0; k < (level === 5 ? 12 : 40); k++) { const r = generateCrossword(makeRng(`${seed}:${k}`), level, XW_VOCAB, CLUES, true); if (r) return r; }
      return null;
    },
  },
  tiles: {
    // Targets follow the benchmark score, which swings with the tiles dealt: keep the middle 60%.
    perLevel: 150, oversample: 1.7, levelCounts: { 4: 100, 5: 100 }, filter: middle(0.2, 0.8),
    gen: (seed, level) => generateTiles(makeRng(seed), level, TILES_COMMON, w => VALID.has(w), TILES_STARTERS),
  },
  nonogram: {
    perLevel: 150, oversample: 2, levelCounts: { 4: 100, 5: 100 },
    gen: (seed, level) => {
      const r = generateNonogram(makeRng(seed), level);
      return r && { puzzle: r.puzzle, grade: r.grade };
    },
  },
  minesweeper: {
    perLevel: 100, oversample: 2,
    gen: (seed, level) => {
      const r = generateMines(makeRng(seed), level);
      return r && { puzzle: r.puzzle, grade: r.grade };
    },
  },
};

/** Bank id prefixes; most games use their first letter. */
const PREFIX: Record<string, string> = { crossword: 'x', tiles: 't' };

function curate<T extends { grade: Grade }>(cands: T[], want: number): T[] {
  const buckets = new Map<string, T[]>();
  for (const c of cands) { const k = c.grade.hardest; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k)!.push(c); }
  for (const b of buckets.values()) b.sort((a, b) => b.grade.score - a.grade.score);
  const out: T[] = [];
  while (out.length < want && [...buckets.values()].some(b => b.length)) for (const b of buckets.values()) if (b.length && out.length < want) out.push(b.shift()!);
  return out;
}

mkdirSync('public/bank', { recursive: true });
for (const [game, cfg] of Object.entries(GAMES)) {
  if (only.length && !only.includes(game)) continue;
  const bank: unknown[] = [];
  for (const level of [1, 2, 3, 4, 5] as Level[]) {
    const perLevel = PER_LEVEL || cfg.levelCounts?.[level] || cfg.perLevel;
    const t = Date.now();
    const cands: { seed: string; puzzle: unknown; grade: Grade }[] = [];
    const seen = new Set<string>();
    let tries = 0;
    while (cands.length < Math.ceil(perLevel * cfg.oversample) && tries < perLevel * 4000) {
      const seed = `${game}-${level}-${tries++}`;
      const r = cfg.gen(seed, level);
      if (!r) continue;
      const sig = JSON.stringify(r.puzzle);
      if (seen.has(sig)) continue;
      seen.add(sig);
      cands.push({ seed, ...r });
    }
    const picked = curate(cfg.filter ? cfg.filter(cands) : cands, perLevel);
    picked.forEach((c, i) => bank.push({ id: `${PREFIX[game] ?? game[0]}${level}-${String(i + 1).padStart(3, '0')}`, level, grade: c.grade, puzzle: c.puzzle }));
    const mix: Record<string, number> = {};
    for (const p of picked) mix[p.grade.hardest] = (mix[p.grade.hardest] ?? 0) + 1;
    console.log(`${game} L${level}: ${picked.length} curated from ${cands.length} (${tries} tries, ${((Date.now() - t) / 1000).toFixed(1)}s)`, mix);
  }
  writeFileSync(`public/bank/${game}.json`, JSON.stringify(bank));
}
