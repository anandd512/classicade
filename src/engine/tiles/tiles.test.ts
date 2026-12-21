import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../rng';
import { isSolved, ghostOf } from '../validate';
import { spell, toTiles, applyMove, BONUS, generateMoves, generateTiles, initialState, replay, scorePlacement, SIZE, strongestPlayed, playKind, KIND_ORDER, tilesHint, VALUES, type TilesMove, type TilesPuzzle } from './tiles';

const valid = new Set(readFileSync('public/words/valid.txt', 'utf8').split('\n'));
const isWord = (w: string) => valid.has(w);
const common = JSON.parse(readFileSync('public/words/common.json', 'utf8')) as Record<number, string[]>;
const starters = [...common[5], ...common[6]];
const words = { isWord };

function puzzle(level: 1 | 3 | 5 = 1, seed = 'tiles-test') {
  for (let k = 0; k < 20; k++) { const r = generateTiles(makeRng(`${seed}-${k}`), level, common, isWord, starters); if (r) return r; }
  throw new Error('no puzzle');
}

describe('tiles', () => {
  it('names the strongest kind of play the player made, not the computer', () => {
    const { puzzle: p } = puzzle(3);
    let s = initialState(p);
    const moves: TilesMove[] = [];
    const kinds: string[] = [];
    for (let t = 0; t < 2; t++) {
      // Play the weakest legal move each turn.
      const cands = generateMoves(s.board, s.rack, common, isWord);
      const pick = cands[cands.length - 1];
      kinds.push(playKind(pick));
      moves.push({ p: pick.placed });
      const r = applyMove(p, s, { p: pick.placed }, isWord);
      if ('error' in r) throw new Error(r.error);
      s = r.state;
    }
    const strongest = KIND_ORDER[Math.max(...kinds.map(k => KIND_ORDER.indexOf(k)))];
    expect(strongestPlayed(p, moves)).toBe(strongest);
    expect(strongestPlayed(p, [{ swap: true }])).toBeNull();
  });

  it('has an eight-fold symmetric bonus layout with a plain centre', () => {
    const at = (r: number, c: number) => BONUS[r * SIZE + c];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
      expect(at(r, c)).toBe(at(c, r));
      expect(at(r, c)).toBe(at(SIZE - 1 - r, c));
    }
    expect(at(5, 5)).toBe('.');
  });

  it('enforces placement rules and scores words with bonuses', () => {
    const { puzzle: p } = puzzle();
    const s = initialState(p);
    const start = p.start.cell;
    // Not connected to anything.
    expect(scorePlacement(s.board, [[0, 'a'], [1, 't']], isWord)).toMatchObject({ ok: false });
    // A gap.
    expect(scorePlacement(s.board, [[start - 2 * SIZE, 'a'], [start, 'b']], isWord)).toMatchObject({ ok: false });
    // A real move from the generator always scores, and its words are real.
    const best = generateMoves(s.board, s.rack, common, isWord)[0];
    const r = scorePlacement(s.board, best.placed, isWord);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.score).toBe(best.score);
      for (const w of r.words) expect(valid.has(w.word)).toBe(true);
      const plain = r.words.reduce((a, w) => a + [...w.word].reduce((x, ch) => x + VALUES[ch], 0), 0);
      expect(r.score).toBeGreaterThanOrEqual(plain);
    }
  });

  it('replays legal games and rejects tiles that were never on the rack', () => {
    const { puzzle: p } = puzzle();
    let s = initialState(p);
    const moves: TilesMove[] = [];
    for (let t = 0; t < p.turns; t++) {
      const m = generateMoves(s.board, s.rack, common, isWord)[0];
      const r = applyMove(p, s, { p: m.placed }, isWord);
      if ('error' in r) throw new Error(r.error);
      s = r.state; moves.push({ p: m.placed });
    }
    const again = replay(p, moves, isWord)!;
    expect(again.total).toBe(s.total);
    expect(s.total).toBeGreaterThanOrEqual(p.target);
    expect(isSolved('tiles', p, { moves }, words)).toBe(true);
    // Tamper: swap a placed letter for one the rack never had.
    const bad = structuredClone(moves) as { p: [number, string][] }[];
    bad[0].p[0][1] = bad[0].p[0][1] === 'z' ? 'q' : 'z';
    expect(isSolved('tiles', p, { moves: bad }, words)).toBe(false);
    expect(isSolved('tiles', p, { moves: moves.slice(0, 1) }, words)).toBe(p.target <= replay(p, moves.slice(0, 1), isWord)!.total);
    const g = ghostOf('tiles', p, { moves });
    expect(g.cols).toBe(p.turns);
    expect(g.progress).toBe(1);
  });

  it('sets harder targets at higher levels', () => {
    const easy = puzzle(1, 'lvl').puzzle as TilesPuzzle;
    const hard = puzzle(5, 'lvl').puzzle as TilesPuzzle;
    expect(hard.turns).toBeGreaterThan(easy.turns);
    expect(hard.target / hard.turns).toBeGreaterThan(easy.target / easy.turns * 1.2);
  });

  it('coaches a legal move', () => {
    const { puzzle: p } = puzzle(3, 'coach');
    const s = initialState(p);
    const h = tilesHint(p, s, common, isWord);
    expect(h.move.placed.length).toBeGreaterThan(0);
    expect(scorePlacement(s.board, h.move.placed, isWord).ok).toBe(true);
  });

  it('plays the Q tile as QU', () => {
    expect(spell('qiet')).toBe('quiet');
    expect(toTiles('quiet')).toBe('qiet');
    expect(toTiles('qat')).toBeNull();
    const board = Array.from({ length: SIZE * SIZE }, () => '');
    const c = 60; board[c] = 'e';
    const r = scorePlacement(board, [[c - 2 * SIZE, 'q'], [c - SIZE, 'i'], [c + SIZE, 't']], isWord);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.words[0].word).toBe('quiet');
  });
});
