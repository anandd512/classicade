/**
 * Share cards: a spoiler-free PNG (1200×630, the link-preview shape) drawn on a canvas, shared
 * through the system share sheet where files are supported, with the text as a fallback.
 */
import { fmtTime } from './format';

const COLORS: Record<string, string> = {
  sudoku: '#ffb547', crowns: '#a78bfa', minesweeper: '#3ddc97', kakuro: '#ff7a59', nonogram: '#2ec4b6',
  crossword: '#5ab0ff', hunch: '#f472b6', morph: '#a3e635', tiles: '#f4d35e',
};

export interface ResultCard { kind: 'result'; game: string; gameName: string; heading: string; time: number; stars: number; hints: number; streak?: number; rank?: string }
export interface SetCard { kind: 'set'; heading: string; games: { id: string; name: string; time?: number; stars?: number }[]; streak: number; points?: number }

async function fonts() {
  try { await Promise.all([document.fonts.load('64px "Instrument Serif"'), document.fonts.load('600 28px Geist'), document.fonts.load('700 28px "Geist Mono"')]); } catch { /* fall back to system fonts */ }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = fill; g.fill();
}

function brand(g: CanvasRenderingContext2D) {
  const c = ['#ffb547', '#a78bfa', '#3ddc97', '#ff6b8b'];
  c.forEach((col, i) => { g.fillStyle = col; roundRect(g, 64 + (i % 2) * 26, 56 + Math.floor(i / 2) * 26, 22, 22, 6); g.fill(); });
  g.fillStyle = '#eef0fb'; g.font = '44px "Instrument Serif", Georgia, serif'; g.fillText('Classicade', 128, 96);
}

export async function drawCard(card: ResultCard | SetCard): Promise<Blob | null> {
  await fonts();
  const cv = document.createElement('canvas');
  cv.width = 1200; cv.height = 630;
  const g = cv.getContext('2d');
  if (!g) return null;
  const accent = card.kind === 'result' ? COLORS[card.game] ?? '#ffb547' : '#ffb547';
  g.fillStyle = '#0b0d17'; g.fillRect(0, 0, 1200, 630);
  const glow = g.createRadialGradient(1040, 80, 20, 1040, 80, 620);
  glow.addColorStop(0, accent + '40'); glow.addColorStop(1, 'transparent');
  g.fillStyle = glow; g.fillRect(0, 0, 1200, 630);
  brand(g);
  g.fillStyle = '#a9afcb'; g.font = '600 26px Geist, system-ui, sans-serif';
  g.fillText(card.heading.toUpperCase(), 64, 176);

  if (card.kind === 'result') {
    g.fillStyle = '#eef0fb'; g.font = '120px "Instrument Serif", Georgia, serif';
    g.fillText(card.gameName, 60, 300);
    g.fillStyle = accent; g.font = '700 96px "Geist Mono", ui-monospace, monospace';
    g.fillText(fmtTime(card.time), 64, 430);
    for (let i = 0; i < 3; i++) star(g, 92 + i * 64, 500, 26, i < card.stars ? '#ffc94a' : '#2a3058');
    g.fillStyle = '#a9afcb'; g.font = '600 28px Geist, system-ui, sans-serif';
    const bits = [card.hints ? `${card.hints} hint${card.hints > 1 ? 's' : ''}` : 'No hints', card.streak && card.streak > 1 ? `${card.streak}-day streak` : '', card.rank ?? ''].filter(Boolean);
    g.fillText(bits.join('  ·  '), 280, 510);
  } else {
    g.fillStyle = '#eef0fb'; g.font = '96px "Instrument Serif", Georgia, serif';
    const solved = card.games.filter(x => x.time !== undefined).length;
    g.fillText(solved === card.games.length ? 'Set complete.' : `${solved} of ${card.games.length} solved`, 60, 280);
    card.games.forEach((x, i) => {
      const col = i % 5, row = Math.floor(i / 5), X = 64 + col * 214, Y = 330 + row * 120;
      const c = COLORS[x.id] ?? '#888';
      g.fillStyle = x.time !== undefined ? c + '33' : '#151a31'; roundRect(g, X, Y, 196, 100, 18); g.fill();
      g.strokeStyle = x.time !== undefined ? c : '#2a3058'; g.lineWidth = 2; g.stroke();
      g.fillStyle = x.time !== undefined ? '#eef0fb' : '#6f7698'; g.font = '600 24px Geist, system-ui, sans-serif'; g.fillText(x.name, X + 18, Y + 40);
      g.fillStyle = x.time !== undefined ? c : '#6f7698'; g.font = '700 26px "Geist Mono", ui-monospace, monospace';
      g.fillText(x.time !== undefined ? fmtTime(x.time) : '—', X + 18, Y + 78);
    });
    g.fillStyle = '#a9afcb'; g.font = '600 26px Geist, system-ui, sans-serif';
    g.fillText([card.streak > 1 ? `${card.streak}-day streak` : '', card.points ? `${card.points.toLocaleString()} points today` : ''].filter(Boolean).join('  ·  '), 64, 600);
  }
  g.fillStyle = '#6f7698'; g.font = '600 24px Geist, system-ui, sans-serif'; g.textAlign = 'right';
  g.fillText(location.host, 1136, 96);
  return new Promise(res => cv.toBlob(b => res(b), 'image/png'));
}

/** Shares the card (or falls back to text, then the clipboard). Returns a toast message, if any. */
export async function shareCard(card: ResultCard | SetCard, text: string): Promise<string> {
  try {
    const blob = await drawCard(card);
    const file = blob ? new File([blob], 'classicade.png', { type: 'image/png' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return ''; }
    if (navigator.share) { await navigator.share({ text }); return ''; }
    await navigator.clipboard.writeText(text);
    if (blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'classicade.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return 'Result copied, and the image saved. Paste or attach it anywhere.';
    }
    return 'Result copied. Paste it anywhere.';
  } catch { return ''; /* cancelled */ }
}
