import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { answerPools, candidatesFor, hardModeProblem, hunchHint, scoreGuess, type Turn } from './hunch';

const read = (f: string) => readFileSync(`data/words/${f}`, 'utf8').split('\n').filter(Boolean);
const pools = answerPools(read('3esl.txt'), read('2of12.txt'));

describe('hunch', () => {
  it('scores repeated letters the standard way', () => {
    expect(scoreGuess('speed', 'abide').join('')).toBe('00101'); // first E present, second absent; D present
    expect(scoreGuess('geese', 'there').join('')).toBe('00202'); // only two Es in THERE, both matched in place
    expect(scoreGuess('allee', 'apple').join('')).toBe('21002'); // one L present, one absent
    expect(scoreGuess('crane', 'crane').join('')).toBe('22222');
  });
  it('enforces hard mode', () => {
    const turns: Turn[] = [{ guess: 'crane', marks: scoreGuess('crane', 'cloud') }];
    expect(hardModeProblem('slope', turns)).toMatch(/Letter 1 must be C/);
    expect(hardModeProblem('clump', turns)).toBeNull();
  });
  it('the coach always reaches the answer within six guesses', () => {
    const pool = pools[5];
    for (const answer of pool.slice(0, 400).filter((_, i) => i % 40 === 0)) {
      const turns: Turn[] = [];
      while (turns.length < 6 && turns[turns.length - 1]?.guess !== answer) {
        const h = hunchHint({ answer, length: 5, maxGuesses: 6, hard: false }, turns, pool, 'arise');
        turns.push({ guess: h.move.guess, marks: scoreGuess(h.move.guess, answer) });
        expect(candidatesFor(pool, turns)).toContain(answer);
      }
      expect(turns[turns.length - 1].guess).toBe(answer);
    }
  });
});
