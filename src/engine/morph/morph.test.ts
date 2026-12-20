import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { makeRng } from '../rng';
import { generateMorph, morphGraphs, morphHint, oneApart, shortestPath } from './morph';

const esl = readFileSync('data/words/3esl.txt', 'utf8').split('\n').filter(Boolean);
const valid = new Set(readFileSync('data/words/enable.txt', 'utf8').split('\n'));
const graphs = morphGraphs(esl);

describe('morph', () => {
  it('detects one-letter changes', () => {
    expect(oneApart('cold', 'cord')).toBe(true);
    expect(oneApart('cold', 'card')).toBe(false);
    expect(oneApart('cold', 'cold')).toBe(false);
  });
  it('finds shortest paths through real words', () => {
    const path = shortestPath('cold', 'warm', graphs[4])!;
    expect(path[0]).toBe('cold');
    expect(path[path.length - 1]).toBe('warm');
    for (let i = 1; i < path.length; i++) expect(oneApart(path[i - 1], path[i])).toBe(true);
  });
  it('generated ladders hit their par range and hints reach the end in par steps', () => {
    const rng = makeRng('morph-test');
    const ends = esl.filter(w => w.length === 4);
    let r = null;
    for (let i = 0; i < 50 && !r; i++) r = generateMorph(rng, 2, graphs[4], ends);
    const p = r!.puzzle;
    expect(p.par).toBeGreaterThanOrEqual(4);
    const steps: string[] = [];
    while (steps[steps.length - 1] !== p.end && steps.length < 20) {
      const h = morphHint(p, steps, graphs[4], valid);
      expect(oneApart(steps[steps.length - 1] ?? p.start, h.move.word)).toBe(true);
      steps.push(h.move.word);
    }
    expect(steps.length).toBe(p.par);
  });
});
