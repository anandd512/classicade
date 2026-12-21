import fs from 'node:fs';
import path from 'node:path';
import type { WordCheck } from '../src/engine/validate';
import { isProduction } from './config';

let valid: Set<string> | null = null;

/** The ENABLE dictionary, served to clients as /words/valid.txt and used here to check solves. */
export function wordCheck(): WordCheck {
  if (!valid) {
    const files = [path.resolve('dist/words/valid.txt'), path.resolve('public/words/valid.txt')];
    const file = (isProduction ? files : files.reverse()).find(f => fs.existsSync(f));
    valid = new Set(file ? fs.readFileSync(file, 'utf8').split('\n') : []);
  }
  const set = valid;
  return { isWord: w => set.has(w) };
}
