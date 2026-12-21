export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? `${h}:` : '') + `${mm}:${String(sec).padStart(2, '0')}`;
}
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** "R2C3" (solver shorthand) → "row 2, column 3", for anything a player reads. */
export const readable = (text: string) => text.replace(/\bR(\d+)C(\d+)\b/g, 'row $1, column $2');
