/**
 * Word data for the word games, from the public-domain lists in data/words (see CREDITS.md):
 *   public/words/valid.txt    ENABLE: what counts as a real word when you type it
 *   public/words/common.json  common, clean words by length: answers, ladder rungs, hint pools
 *   public/words/openers.json the strongest first guess for each Hunch word length
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { answerPools, bestGuess } from '../src/engine/hunch/hunch';
import { isClean } from '../src/engine/words/blocklist';

const read = (f: string) => readFileSync(`data/words/${f}`, 'utf8').split('\n').map(w => w.trim()).filter(Boolean);
const enable = read('enable.txt'), esl = read('3esl.txt'), two = read('2of12.txt');
mkdirSync('public/words', { recursive: true });
writeFileSync('public/words/valid.txt', enable.join('\n'));
const common: Record<string, string[]> = {};
for (let n = 2; n <= 8; n++) common[n] = [...new Set(esl.filter(w => w.length === n && isClean(w)))].sort();
writeFileSync('public/words/common.json', JSON.stringify(common));
const pools = answerPools(esl, two);
const openers: Record<string, string> = {};
for (const n of [4, 5, 6]) openers[n] = bestGuess(pools[n]).word;
writeFileSync('public/words/openers.json', JSON.stringify(openers));
console.log('valid', enable.length, '| common', Object.fromEntries(Object.entries(common).map(([k, v]) => [k, v.length])), '| openers', openers);
