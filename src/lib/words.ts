/** Word data for the word games, loaded once per visit (served compressed). */
let valid: Promise<Set<string>> | null = null;
let common: Promise<Record<string, string[]>> | null = null;
let openers: Promise<Record<string, string>> | null = null;

const get = <T,>(url: string, parse: (r: Response) => Promise<T>): Promise<T> => fetch(url).then(r => {
  if (!r.ok) throw new Error('Could not load the word list.');
  return parse(r);
});

export const loadValid = () => (valid ??= get('/words/valid.txt', r => r.text()).then(t => new Set(t.split('\n'))).catch(e => { valid = null; throw e; }));
export const loadCommon = () => (common ??= get<Record<string, string[]>>('/words/common.json', r => r.json()).catch(e => { common = null; throw e; }));
export const loadOpeners = () => (openers ??= get<Record<string, string>>('/words/openers.json', r => r.json()).catch(e => { openers = null; throw e; }));

/** Everything a word game needs before the first move. */
export async function loadWordKit() {
  const [validSet, commonByLen, openerByLen] = await Promise.all([loadValid(), loadCommon(), loadOpeners()]);
  return { valid: validSet, common: commonByLen, openers: openerByLen };
}
export type WordKit = Awaited<ReturnType<typeof loadWordKit>>;
