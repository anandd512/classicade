import type { SVGProps } from 'react';
import type { GameId } from '../lib/registry';

type P = SVGProps<SVGSVGElement>;
const S = (props: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props} />
);

export const Icon = {
  Flame: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M12 2c1 3.5-1.5 5-1.5 7.5 0 1.4 1 2.5 2.3 2.5 1.6 0 2.4-1.4 2-3.4C17.4 10.4 19 13 19 15.5 19 19.6 15.9 22 12 22s-7-2.4-7-6.3C5 10 11 7.5 12 2Z" /></svg>,
  Star: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8L12 2.8Z" /></svg>,
  Clock: (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></S>,
  Bulb: (p: P) => <S {...p}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" /></S>,
  Undo: (p: P) => <S {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></S>,
  Redo: (p: P) => <S {...p}><path d="m15 14 5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></S>,
  Pencil: (p: P) => <S {...p}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></S>,
  Eraser: (p: P) => <S {...p}><path d="m7 21-4-4 11-11 7 7-7 7" /><path d="M7 21h13" /></S>,
  Pause: (p: P) => <S {...p}><path d="M9 5v14M15 5v14" /></S>,
  Play: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M7 4.5v15l13-7.5-13-7.5Z" /></svg>,
  Back: (p: P) => <S {...p}><path d="M15 18 9 12l6-6" /></S>,
  Next: (p: P) => <S {...p}><path d="m9 18 6-6-6-6" /></S>,
  Check: (p: P) => <S {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></S>,
  X: (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>,
  Flag: (p: P) => <svg viewBox="0 0 24 24" aria-hidden {...p}><path d="M6 21V3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M7 4h11l-3 4 3 4H7V4Z" fill="#ff5d73" /></svg>,
  Mine: (p: P) => <svg viewBox="0 0 24 24" aria-hidden {...p}><g stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></g><circle cx="12" cy="12" r="6" fill="currentColor" /><circle cx="10" cy="10" r="1.6" fill="#fff" opacity=".7" /></svg>,
  Crown: (p: P) => <svg viewBox="0 0 24 24" aria-hidden {...p}><path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5L3 8.5Z" fill="currentColor" /><rect x="5" y="19" width="14" height="2.2" rx="1.1" fill="currentColor" /></svg>,
  Gear: (p: P) => <S {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></S>,
  Sun: (p: P) => <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>,
  Moon: (p: P) => <S {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></S>,
  Calendar: (p: P) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></S>,
  Trophy: (p: P) => <S {...p}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></S>,
  Swords: (p: P) => <S {...p}><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" /><path d="M9.5 6.5 14 2h3v3l-4.5 4.5M5 14l-2 2 2 2 2-2" /></S>,
  Book: (p: P) => <S {...p}><path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h14" /></S>,
  Grid: (p: P) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></S>,
  Home: (p: P) => <S {...p}><path d="M3 11 12 3l9 8M5 9.5V21h14V9.5" /></S>,
  Share: (p: P) => <S {...p}><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14" /></S>,
  Lock: (p: P) => <S {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></S>,
  User: (p: P) => <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></S>,
  Shovel: (p: P) => <S {...p}><path d="M14 4l6 6M17 7l-7.5 7.5M5 15l4 4-2.5 2.5a2.8 2.8 0 0 1-4-4L5 15Z" /></S>,
  Bolt: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6L13.5 2Z" /></svg>,
  Sparkles: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M10 2.5 11.8 8l5.7 1.8-5.7 1.9L10 17.5 8.2 11.7 2.5 9.8 8.2 8 10 2.5Z" /><path d="M18.5 13.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6Z" /></svg>,
  Heart: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.6 5c2.2 0 3.6 1.2 5.4 3.2C13.8 6.2 15.2 5 17.4 5 21 5 23.1 8.6 21.6 11.9 19.5 16.4 12 21 12 21Z" /></svg>,
  Smile: (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" /><path d="M9 9.5h.01M15 9.5h.01" strokeWidth={3} /></S>,
  ThumbsUp: (p: P) => <S {...p}><path d="M7 11v9H4v-9h3ZM7 11l4-7c1.5 0 2.5 1 2.5 2.5V9h5a2 2 0 0 1 2 2.3l-1.2 6.5A2.5 2.5 0 0 1 16.8 20H7" /></S>,
  Cross: (p: P) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>,
  More: (p: P) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>,
  Sound: (p: P) => <S {...p}><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4v-5Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></S>,
  Snow: (p: P) => <S {...p}><path d="M12 2v20M4.2 6.5l15.6 11M19.8 6.5l-15.6 11" /><path d="m9.5 4 2.5 2 2.5-2M9.5 20l2.5-2 2.5 2" /></S>,
  Users: (p: P) => <S {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6" /></S>,
  Flag2: (p: P) => <S {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></S>,
  Globe: (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></S>,
  Download: (p: P) => <S {...p}><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></S>,
  Link: (p: P) => <S {...p}><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></S>,
  Refresh: (p: P) => <S {...p}><path d="M20 11A8 8 0 0 0 6 6.3L4 8M4 3v5h5M4 13a8 8 0 0 0 14 4.7l2-1.7M20 21v-5h-5" /></S>,
};

/** Original illustrations for each game: simple, geometric, recognisable. */
export function GameGlyph({ id, className }: { id: GameId; className?: string }) {
  const c = `var(--c-${id})`;
  const tile = (x: number, y: number, s: number, fill: string, r = 3, o = 1) => <rect key={`${x}-${y}`} x={x} y={y} width={s} height={s} rx={r} fill={fill} opacity={o} />;
  switch (id) {
    case 'sudoku':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          <rect x="12" y="12" width="40" height="40" rx="6" fill="none" stroke={c} strokeWidth="2.5" />
          <path d="M25.3 12v40M38.6 12v40M12 25.3h40M12 38.6h40" stroke={c} strokeWidth="1.5" opacity=".6" />
          <text x="18.6" y="23.4" fontSize="10" fontWeight="800" fill={c} textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">5</text>
          <text x="32" y="36.7" fontSize="10" fontWeight="800" fill={c} textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">9</text>
          <text x="45.3" y="50" fontSize="10" fontWeight="800" fill={c} textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">3</text>
        </svg>
      );
    case 'crowns': {
      const cols = ['#b197fc', '#ffa94d', '#74c0fc', '#69db7c'];
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(k => tile(12 + k * 10.5, 12 + r * 10.5, 9.5, cols[(r < 2 ? 0 : 2) + (k < 2 ? 0 : 1) - (r === 1 && k === 2 ? 1 : 0)], 2.5)))}
          <path d="M15 17.5l2 1.6 2-3 2 3 2-1.6-.9 4.4h-6.2Z" fill="#1a1d2e" transform="translate(10.5 21)" />
          <path d="M15 17.5l2 1.6 2-3 2 3 2-1.6-.9 4.4h-6.2Z" fill="#1a1d2e" transform="translate(31.5 0)" />
        </svg>
      );
    }
    case 'minesweeper':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {[0, 1, 2].flatMap(r => [0, 1, 2].map(k => tile(12 + k * 14, 12 + r * 14, 12, c, 3, (r + k) % 2 ? 0.35 : 0.6)))}
          <text x="18" y="35.5" fontSize="10" fontWeight="800" fill="#0c0f1e" textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">1</text>
          <text x="32" y="35.5" fontSize="10" fontWeight="800" fill="#0c0f1e" textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">2</text>
          <path d="M43 15.5v9" stroke="#0c0f1e" strokeWidth="1.8" strokeLinecap="round" /><path d="M43.8 15.5h5.5l-1.6 2.2 1.6 2.2h-5.5Z" fill="#ff5d73" />
          <circle cx="46" cy="46" r="3.6" fill="#0c0f1e" />
        </svg>
      );
    case 'kakuro':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {tile(12, 12, 19, c, 3, 0.8)}<path d="M12 12l19 19" stroke="#0c0f1e" strokeWidth="1.5" />
          <text x="26" y="21" fontSize="7" fontWeight="800" fill="#0c0f1e" textAnchor="middle">17</text>
          <text x="18" y="29" fontSize="7" fontWeight="800" fill="#0c0f1e" textAnchor="middle">9</text>
          {tile(33, 12, 19, c, 3, 0.3)}{tile(12, 33, 19, c, 3, 0.3)}{tile(33, 33, 19, c, 3, 0.3)}
          <text x="42.5" y="47" fontSize="11" fontWeight="800" fill={c} textAnchor="middle">8</text>
        </svg>
      );
    case 'nonogram': {
      const heart = ['01010', '11111', '11111', '01110', '00100'];
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {heart.flatMap((row, r) => Array.from(row).map((v, k) => tile(17 + k * 7.5, 17 + r * 7.5, 6.5, c, 1.5, v === '1' ? 0.95 : 0.2)))}
          <path d="M10 18v32M18 10h36" stroke={c} strokeWidth="3" strokeLinecap="round" opacity=".5" />
        </svg>
      );
    }
    case 'hunch': {
      // two guess rows: solid = right place, ring = elsewhere, faded = absent
      const row = (y: number, st: number[]) => st.map((s, i) => s === 2
        ? <rect key={`${y}-${i}`} x={10 + i * 9.4} y={y} width="8" height="8" rx="2" fill={c} />
        : s === 1 ? <rect key={`${y}-${i}`} x={10.75 + i * 9.4} y={y + 0.75} width="6.5" height="6.5" rx="1.6" fill="none" stroke={c} strokeWidth="1.5" />
        : <rect key={`${y}-${i}`} x={10 + i * 9.4} y={y} width="8" height="8" rx="2" fill={c} opacity=".22" />);
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {row(18, [0, 1, 0, 2, 0])}{row(28, [2, 0, 1, 2, 0])}{row(38, [2, 2, 2, 2, 2])}
        </svg>
      );
    }
    case 'morph':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {[0, 1, 2].map(r => [0, 1, 2, 3].map(k => <rect key={`${r}-${k}`} x={13 + k * 10} y={15 + r * 12.5} width="8.5" height="8.5" rx="2" fill={c} opacity={k === r + 1 ? 1 : 0.35} />))}
          <path d="M51 20v26m0 0-3.5-3.5M51 46l3.5-3.5" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'tiles':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {['W', 'O', 'R', 'D'].map((ch, i) => (
            <g key={ch} transform={`translate(${11 + i * 11} ${i % 2 ? 26 : 22})`}>
              <rect width="10" height="12" rx="2" fill={c} />
              <text x="5" y="8.6" fontSize="7" fontWeight="800" fill="#1a1d2e" textAnchor="middle" fontFamily="Geist, system-ui, sans-serif">{ch}</text>
            </g>
          ))}
        </svg>
      );
    case 'crossword': {
      const pat = ['0001', '0100', '0010', '1000'];
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden>
          <rect x="4" y="4" width="56" height="56" rx="14" fill={c} opacity=".16" />
          {pat.flatMap((row, r) => Array.from(row).map((v, k) => tile(12 + k * 10.2, 12 + r * 10.2, 9.4, v === '1' ? '#0c0f1e' : c, 1.5, v === '1' ? 0.85 : 0.75)))}
          <text x="15" y="18.5" fontSize="5" fontWeight="800" fill="#0c0f1e">1</text>
        </svg>
      );
    }
  }
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#1c2240" />
      <rect x="12" y="12" width="18" height="18" rx="5" fill="#ffb547" />
      <rect x="34" y="12" width="18" height="18" rx="5" fill="#a78bfa" />
      <rect x="12" y="34" width="18" height="18" rx="5" fill="#3ddc97" />
      <rect x="34" y="34" width="18" height="18" rx="5" fill="#ff6b8b" />
    </svg>
  );
}

/** Duel reactions: ids travel over the wire; the art is drawn here. */
export const REACTIONS = [
  { id: 'fire', label: 'On fire', Icon: Icon.Flame, color: '#ff8a3d' },
  { id: 'bolt', label: 'Fast', Icon: Icon.Bolt, color: '#ffc94a' },
  { id: 'wow', label: 'Wow', Icon: Icon.Sparkles, color: '#a78bfa' },
  { id: 'heart', label: 'Nice', Icon: Icon.Heart, color: '#ff6b8b' },
  { id: 'smile', label: 'Good game', Icon: Icon.Smile, color: '#5ab0ff' },
  { id: 'thumb', label: 'Well played', Icon: Icon.ThumbsUp, color: '#3ddc97' },
] as const;
export type ReactionId = typeof REACTIONS[number]['id'];

/** n of 3 stars, drawn (never typed). */
export function Stars({ n, size = 13 }: { n: number; size?: number }) {
  return (
    <span className="stars-inline" aria-label={`${n} of 3 stars`}>
      {[1, 2, 3].map(i => <Icon.Star key={i} width={size} height={size} className={i <= n ? 'on' : ''} />)}
    </span>
  );
}
