/**
 * Builds public/words/defs.json: one short definition per word that can appear as an answer
 * (Hunch answers, Morph ladders, Crossword and Tiles vocabulary), from Princeton WordNet 3.0.
 * WordNet's license requires its notice to travel with the data: public/words/WORDNET-LICENSE.txt.
 *
 * Usage: npx tsx scripts/build-defs.ts <path-to-WordNet-3.0/dict>
 */
import { readFileSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import path from 'node:path';
import { parseClues } from '../src/engine/crossword/crossword';

const dict = process.argv[2];
if (!dict) throw new Error('Pass the WordNet dict directory');

const POS = [['noun', 'n'], ['verb', 'v'], ['adj', 'adj'], ['adv', 'adv']] as const;
type Sense = { pos: string; offset: number; tagged: number };
const index = new Map<string, Sense[]>();
for (const [file, label] of POS) {
  for (const line of readFileSync(path.join(dict, `index.${file}`), 'utf8').split('\n')) {
    if (!line || line.startsWith(' ')) continue;
    const f = line.trim().split(' ');
    const lemma = f[0];
    if (!/^[a-z]+$/.test(lemma)) continue;
    const ptrCount = +f[3];
    const tagged = +f[5 + ptrCount];
    const firstOffset = +f[6 + ptrCount];
    if (!index.has(lemma)) index.set(lemma, []);
    index.get(lemma)!.push({ pos: label, offset: firstOffset, tagged });
  }
}
const fds = Object.fromEntries(POS.map(([file, label]) => [label, openSync(path.join(dict, `data.${file}`), 'r')]));
function gloss(s: Sense): string {
  const buf = Buffer.alloc(4096);
  const n = readSync(fds[s.pos], buf, 0, 4096, s.offset);
  const line = buf.subarray(0, n).toString('utf8').split('\n')[0];
  const g = line.split(' | ')[1] ?? '';
  return g.split(/;\s*"/)[0].replace(/\s+/g, ' ').trim();
}
const exceptions = new Map<string, string>();
for (const [file] of POS) for (const line of readFileSync(path.join(dict, `${file}.exc`), 'utf8').split('\n')) {
  const [inflected, base] = line.trim().split(' ');
  if (inflected && base) exceptions.set(inflected, base);
}
/** Base form for simple inflections WordNet doesn't index (cats, tried, baking…). */
function lemmaOf(w: string): { base: string; note: string } | null {
  if (index.has(w)) return { base: w, note: '' };
  if (exceptions.has(w) && index.has(exceptions.get(w)!)) return { base: exceptions.get(w)!, note: exceptions.get(w)! };
  const rules: [RegExp, string][] = [[/ies$/, 'y'], [/es$/, ''], [/s$/, ''], [/ied$/, 'y'], [/ed$/, 'e'], [/ed$/, ''], [/ing$/, 'e'], [/ing$/, ''], [/er$/, ''], [/est$/, '']];
  for (const [re, rep] of rules) { const b = w.replace(re, rep); if (b !== w && b.length >= 2 && index.has(b)) return { base: b, note: b }; }
  return null;
}

const words = new Set<string>();
const bank = (g: string) => JSON.parse(readFileSync(`public/bank/${g}.json`, 'utf8')) as { puzzle: any }[];
for (const e of bank('hunch')) words.add(e.puzzle.answer);
for (const e of bank('morph')) for (const w of [e.puzzle.start, e.puzzle.end, ...(e.puzzle.path ?? [])]) words.add(w);
const { db } = parseClues([3, 4, 5, 6, 7].map(n => readFileSync(`data/clues/${n}.txt`, 'utf8')).join('\n'));
for (const w of Object.keys(db)) words.add(w);
const common = JSON.parse(readFileSync('public/words/common.json', 'utf8')) as Record<string, string[]>;
for (const n of ['2', '3', '4', '5', '6', '7']) for (const w of common[n] ?? []) words.add(w);
for (const e of bank('crossword')) { const p = e.puzzle as { solution: string }; for (const w of p.solution.split(/[#]+/)) if (w.length >= 3) words.add(w); }

const out: Record<string, string> = {};
for (const w of [...words].sort()) {
  const l = lemmaOf(w);
  if (!l) continue;
  const senses = [...index.get(l.base)!].sort((a, b) => b.tagged - a.tagged);
  const g = gloss(senses[0]);
  if (!g) continue;
  const short = g.length > 140 ? g.slice(0, 137).replace(/\s+\S*$/, '') + '…' : g;
  out[w] = `${senses[0].pos} · ${l.note ? `(form of ${l.note}) ` : ''}${short}`;
}
// Words that WordNet lacks but that can appear as answers: short definitions written for Classicade.
const EXTRA: Record<string, string> = {
  ouch: 'interj · said when something hurts',
  shrub: 'n · a woody plant smaller than a tree, usually with several stems',
  artsy: 'adj · showily or self-consciously artistic',
  hyper: 'adj · overexcited and unable to keep still',
  circa: 'prep · about; used before dates and numbers',
  promo: 'n · a short advertisement or promotional item',
  kiddie: 'n · a young child, informally',
  amoral: 'adj · without any sense of right and wrong',
};
for (const [w, d] of Object.entries(EXTRA)) if (!out[w]) out[w] = d;
for (const fd of Object.values(fds)) closeSync(fd);
writeFileSync('public/words/defs.json', JSON.stringify(out));
console.log(`${Object.keys(out).length} of ${words.size} words defined`);
