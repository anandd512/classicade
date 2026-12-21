import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { strongestPlayed, type TilesMove, type TilesPuzzle } from '../engine/tiles/tiles';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { BankEntry, Hint } from '../engine/types';
import { LEVELS } from '../engine/types';
import { Icon } from './icons';
import { fmtTime, readable } from '../lib/format';
import { GAMES, gameById, type GameId } from '../lib/registry';
import { clearSave, getSave, recordSolve, saveKey, starsFor, writeSave, type Mode, type SaveSlot, type SolveOutcome } from '../lib/store';
import { techniqueBlurb } from '../lib/techniques';
import { dateKey, dayNumber } from '../lib/daily';
import { loadLevel } from '../lib/bank';
import { getData, setSetting, streakInfo, useSettings, useStore } from '../lib/store';
import { dailyDistribution, ensureDailyToken, submitDaily, useAuth, type Distribution, type SubmitResult } from '../lib/api';
import { useT } from '../lib/i18n';
import { shareCard } from '../lib/share';
import { loadDefs, wordsOf } from '../lib/defs';
import { openSignIn } from './SignIn';
import { sfx } from '../lib/sfx';
import { track } from '../lib/telemetry';
import { addPending, isGuest } from '../lib/store';

// ============================================================ duel bridge
/** Provided by the duel page: a game in duel mode reports moves and its finish here. */
export interface DuelBridge {
  onProgress: (state: unknown) => void;
  onSolved: (state: unknown, penalties: number) => void;
  /** Opponent panel shown in the side column, and a slim version above the board on phones. */
  panel: ReactNode;
  compact: ReactNode;
  finished: boolean;
  /** Where this round's board is kept, so a reload mid-race resumes the same position. */
  saveKey: string;
  /** When the race started, on this device's clock. */
  startAtLocal: number;
}
const readDuelSave = (k: string) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null') as SaveSlot & { penalties?: number } | null; } catch { return null; } };
export const DuelContext = createContext<DuelBridge | null>(null);

// ============================================================ session
export interface SessionResult { time: number; stars: number; hints: number; mistakes: number; outcome: SolveOutcome; finalState?: unknown; trace: number[] }

export function usePlaySession<S>(opts: { game: GameId; mode: Mode; entry: BankEntry<unknown>; dailyKey?: string }) {
  const { game, mode, entry, dailyKey } = opts;
  const duel = useContext(DuelContext);
  const isDuel = mode === 'duel';
  // Archive saves are per date (two dates can share a puzzle); everything else per puzzle.
  const key = saveKey(game, mode, mode === 'archive' && dailyKey ? dailyKey : entry.id);
  const saved = useMemo(() => (isDuel ? (duel ? readDuelSave(duel.saveKey) : null) ?? undefined : getSave(key)), [key, isDuel]); // eslint-disable-line react-hooks/exhaustive-deps
  const penalties = useRef((saved as { penalties?: number } | undefined)?.penalties ?? 0);
  useEffect(() => { if (mode === 'daily' && dailyKey) ensureDailyToken(game, dailyKey); }, [mode, dailyKey, game]);
  // A race clock is the server's: after a reload it picks up from the shared start time.
  const [elapsed, setElapsed] = useState(() => (isDuel && duel ? Math.max(0, Date.now() - duel.startAtLocal) + penalties.current * 30000 : saved?.elapsed ?? 0));
  const [paused, setPaused] = useState(false);
  const [hints, setHints] = useState(saved?.hints ?? 0);
  const [mistakes, setMistakes] = useState(saved?.mistakes ?? 0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const stateRef = useRef<S | undefined>(saved?.state as S | undefined);
  // When each input happened (ms of play time): the server uses it to tell people from bots.
  const trace = useRef<number[]>(Array.isArray((saved as SaveSlot | undefined)?.trace) ? [...(saved as SaveSlot).trace!] : []);
  const primed = useRef(false);
  useEffect(() => { if (!saved) track('puzzle_start', { game, level: entry.level, mode }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useRef({ elapsed, hints, mistakes, done: false });
  live.current = { elapsed, hints, mistakes, done: !!result };

  const stopped = !!result || (isDuel && !!duel?.finished);
  useEffect(() => {
    if (paused || stopped) return;
    let last = performance.now();
    // Take the delta now: React may run the updater later, after `last` has moved on.
    const id = setInterval(() => { const now = performance.now(); const dt = now - last; last = now; setElapsed(e => e + dt); }, 200);
    return () => clearInterval(id);
  }, [paused, stopped]);

  useEffect(() => {
    if (isDuel) return; // a race has no pause button
    const onHide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [isDuel]);

  const flush = useCallback(() => {
    if (live.current.done || stateRef.current === undefined) return;
    const slot = { state: stateRef.current, elapsed: live.current.elapsed, hints: live.current.hints, mistakes: live.current.mistakes, updated: Date.now(), trace: trace.current };
    if (isDuel) { if (duel) try { sessionStorage.setItem(duel.saveKey, JSON.stringify({ ...slot, penalties: penalties.current })); } catch { /* quota */ } }
    else writeSave(key, slot);
  }, [key, isDuel, duel]);

  // Saved on every move (track), every few seconds (for the clock), and whenever the page is
  // hidden or torn down. Mobile browsers often skip beforeunload, so pagehide and
  // visibilitychange carry the weight there.
  useEffect(() => {
    const id = setInterval(flush, 3000);
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [flush]);

  const trackState = useCallback((s: S) => {
    stateRef.current = s;
    // The first call just registers the starting position; every later one is an input.
    if (primed.current) {
      if (trace.current.length < 5000) trace.current.push(Math.round(live.current.elapsed));
      sfx.tick();
    }
    primed.current = true;
    flush();
    if (isDuel) duel?.onProgress(s);
  }, [flush, isDuel, duel]);

  const complete = useCallback(() => {
    if (live.current.done) return;
    live.current.done = true;
    if (isDuel) { duel?.onSolved(stateRef.current, penalties.current); return; }
    const { elapsed: time, hints: h, mistakes: m } = live.current;
    const stars = starsFor(h, m);
    const outcome = recordSolve(game, entry.id, { time, stars, hints: h, mistakes: m, at: Date.now(), level: entry.level, mode }, dailyKey);
    sfx.solve();
    track('puzzle_solve', { game, level: entry.level, mode, stars, guest: isGuest() });
    if (mode === 'daily' && dailyKey && isGuest()) addPending({ game, day: dailyKey, state: stateRef.current, time, hints: h, mistakes: m, trace: trace.current });
    setResult({ time, stars, hints: h, mistakes: m, outcome, finalState: stateRef.current, trace: trace.current });
  }, [game, entry, mode, dailyKey, isDuel, duel]);

  const restart = useCallback(() => {
    clearSave(key);
    stateRef.current = undefined;
    trace.current = []; primed.current = false;
    setElapsed(0); setHints(0); setMistakes(0); setResult(null); setPaused(false);
  }, [key]);

  return {
    saved: saved?.state as S | undefined, elapsed, paused, setPaused, hints, mistakes, result,
    addHint: () => { sfx.hint(); track('hint', { game, level: entry.level }); setHints(h => h + 1); },
    addMistake: () => { sfx.error(); setMistakes(m => m + 1); },
    penalize: (ms: number) => { penalties.current++; setElapsed(e => e + ms); },
    hintsAllowed: !isDuel, canPause: !isDuel, mode, dailyKey,
    track: trackState, complete, restart,
  };
}
export type Session = ReturnType<typeof usePlaySession<any>>;

// ============================================================ hint ladder
export function useHintLadder<M>(compute: () => Hint<M>, apply: (m: M) => void, onOpen: () => void, enabled = true) {
  const [hint, setHint] = useState<Hint<M> | null>(null);
  const [rung, setRung] = useState(0);
  const open = () => {
    if (!enabled) return;
    if (hint) { setRung(r => Math.min(3, r + 1)); return; }
    setHint(compute()); setRung(1); onOpen();
  };
  const close = useCallback(() => { setHint(null); setRung(0); }, []);
  const doApply = () => { if (hint) { const m = hint.move; close(); apply(m); } };
  return { hint, rung, open, more: () => setRung(r => Math.min(3, r + 1)), close, apply: doApply };
}
export type Ladder = ReturnType<typeof useHintLadder<any>>;

/** Classes a board uses to paint the active hint. */
export function hintClasses(l: Ladder) {
  const area = new Set(l.rung >= 1 && l.hint ? l.hint.area : []);
  const ev = new Set(l.rung >= 2 && l.hint ? l.hint.evidence : []);
  const focus = new Set(l.rung >= 3 && l.hint ? l.hint.focus : []);
  return (i: number) => (focus.has(i) ? ' h-focus' : ev.has(i) ? ' h-ev' : area.has(i) ? ' h-area' : '');
}

// Word games type on an on-screen keyboard under the board: there the coach sits in the page between
// board and keyboard (the board shrinks to make room) instead of rising over the keys as a sheet.
export const INLINE_COACH: ReadonlySet<GameId> = new Set<GameId>(['hunch', 'morph', 'crossword']);

export function HintCoach({ ladder, game, mobile }: { ladder: Ladder; game: GameId; mobile?: boolean }) {
  const { hint, rung } = ladder;
  const ref = useRef<HTMLDivElement>(null);
  const inline = !!mobile && INLINE_COACH.has(game);
  // Phones: the coach is a bottom sheet. Make room for it, and bring what it points at into the
  // visible area above it, so a hint never talks about cells hidden under the sheet.
  useEffect(() => {
    const el = ref.current;
    if (!hint || !el || !el.offsetParent || window.innerWidth > 960) return;
    const root = document.documentElement;
    const sheet = el.getBoundingClientRect().height;
    if (inline) {
      root.style.setProperty('--coach-room', `${Math.round(sheet + 10)}px`);
      root.classList.add('coach-inline');
      // Scroll the keyboard into view, but never so far that the highlighted cell (or the coach itself)
      // slides under the sticky top bar.
      const t = window.setTimeout(() => {
        const kb = document.querySelector('.kb') ?? el;
        const anchor = document.querySelector('.h-focus') ?? document.querySelector('.h-ev') ?? document.querySelector('.h-area') ?? el;
        const barBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
        const over = kb.getBoundingClientRect().bottom - (window.innerHeight - 8);
        const room = anchor.getBoundingClientRect().top - (barBottom + 8);
        const by = Math.min(over, room);
        if (Math.abs(by) > 2 && (over > 0 || room < 0)) window.scrollBy({ top: by, behavior: 'smooth' });
      }, 80);
      return () => { window.clearTimeout(t); };
    }
    root.style.setProperty('--coach-h', `${Math.round(sheet)}px`);
    root.classList.add('coach-open');
    const t = window.setTimeout(() => {
      const target = document.querySelector('.h-focus') ?? document.querySelector('.h-ev') ?? document.querySelector('.h-area');
      if (!target) return;
      // Boards that pan sideways (zoomed Minesweeper, Nonogram): centre the target horizontally first.
      for (let c = target.parentElement; c; c = c.parentElement) {
        if (c.scrollWidth > c.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(c).overflowX)) {
          const tr = target.getBoundingClientRect(), cr = c.getBoundingClientRect();
          c.scrollLeft += tr.left + tr.width / 2 - (cr.left + cr.width / 2);
          break;
        }
      }
      const r = target.getBoundingClientRect();
      const top = 70, bottom = window.innerHeight - sheet - 16;
      if (r.top < top || r.bottom > bottom) window.scrollBy({ top: r.top + r.height / 2 - (top + (bottom - top) / 2), behavior: 'smooth' });
    }, 60);
    return () => { window.clearTimeout(t); };
  }, [hint, rung]);
  useEffect(() => {
    const clear = () => { document.documentElement.classList.remove('coach-open', 'coach-inline'); document.documentElement.style.removeProperty('--coach-room'); };
    if (!hint) clear();
    return hint ? undefined : clear;
  }, [hint]);
  useEffect(() => () => { document.documentElement.classList.remove('coach-open', 'coach-inline'); document.documentElement.style.removeProperty('--coach-room'); }, []);
  if (!hint) return null;
  const titles = ['', 'Where to look', 'The technique', 'The move'];
  const isCheck = hint.technique.startsWith('Check') || hint.technique === 'Reveal' || hint.technique === 'Start';
  const action = rung < 3
    ? <button className="btn sm coach-next" onClick={ladder.more}>{rung === 1 ? 'Which technique?' : 'Show me'}</button>
    : <button className="btn sm primary coach-next" onClick={ladder.apply}><Icon.Check /> Apply</button>;
  // The compact in-page coach puts this in its header row, to stay short.
  return (
    <div ref={ref} className={'card coach' + (inline ? ' inline' : '')} role="dialog" aria-label="Hint">
      <div className="coach-steps">{[1, 2, 3].map(i => <i key={i} className={rung >= i ? 'on' : ''} />)}</div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="eyebrow">{titles[rung]}</span>
        {inline && <span className="spacer" />}
        {inline && action}
        <button className="btn ghost sm icon" onClick={ladder.close} aria-label="Close hint"><Icon.X /></button>
      </div>
      {rung === 1 && <p style={{ marginTop: 6, color: 'var(--text)' }}>{readable(hint.nudge)}</p>}
      {rung >= 2 && <div className="tech">{hint.technique}</div>}
      {rung === 2 && <p>{readable(isCheck ? hint.explain : techniqueBlurb(game, hint.technique) || hint.nudge)}</p>}
      {rung === 3 && <p>{readable(hint.explain)}</p>}
      {!inline && <div className="row">{action}</div>}
    </div>
  );
}

// ============================================================ shell
export interface MenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean }

function OverflowMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="btn icon" aria-haspopup="menu" aria-expanded={open} aria-label="More options" onClick={() => setOpen(o => !o)}><Icon.More /></button>
      {open && (
        <div className="menu card" role="menu">
          {items.map(it => (
            <button key={it.label} role="menuitem" className={'menu-item' + (it.danger ? ' danger' : '')} onClick={() => { setOpen(false); it.onClick(); }}>
              {it.icon}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Beat Asha's 3:12": a challenge link's target, shown above the board. */
function useChallenge() {
  const [params] = useSearchParams();
  const vs = Number(params.get('vs'));
  const by = (params.get('by') || 'A friend').slice(0, 20);
  return Number.isFinite(vs) && vs > 0 ? { vs, by } : null;
}

export function PlayShell(props: {
  game: GameId; entry: BankEntry<unknown>; mode: Mode; session: Session; ladder: Ladder;
  board: ReactNode; controls?: ReactNode; side?: ReactNode; onRestart: () => void;
  /** Extra actions for the ⋯ menu (e.g. Sudoku's "Fill all candidates"). */
  menu?: MenuItem[];
}) {
  const { game, entry, mode, session, ladder } = props;
  const duel = useContext(DuelContext);
  const meta = gameById(game)!;
  const lvl = LEVELS[entry.level - 1];
  const settings = useSettings();
  const T = useT();
  const auth = useAuth();
  const challenge = useChallenge();
  const [rules, setRules] = useState(false);
  const hideClock = settings.hideTimer && mode === 'classic' && !challenge;
  const guest = auth.ready && !auth.me && auth.config.enabled;
  const menu: MenuItem[] = [
    ...(props.menu ?? []),
    { label: 'How to play', icon: <Icon.Book />, onClick: () => setRules(true) },
    ...(mode === 'classic' ? [{ label: settings.hideTimer ? 'Show the timer' : 'Hide the timer', icon: <Icon.Clock />, onClick: () => setSetting('hideTimer', !settings.hideTimer) }] : []),
    { label: settings.sound ? 'Sound off' : 'Sound on', icon: <Icon.Sound />, onClick: () => setSetting('sound', !settings.sound) },
    ...(mode !== 'duel' ? [{ label: T('play.restart'), icon: <Icon.Refresh />, onClick: props.onRestart, danger: true }] : []),
  ];
  return (
    <div className="container" style={{ ['--game' as any]: meta.color }}>
      <div className="play">
        <div>
          <div className="play-bar">
            <Link to={mode === 'duel' ? '/duel' : `/g/${game}`} className="btn ghost icon" aria-label="Back"><Icon.Back /></Link>
            <div style={{ minWidth: 0 }}>
              <h1>{meta.name}</h1>
              <div className="row" style={{ gap: 6, marginTop: 2 }}>
                <span className="chip game">{lvl.name}</span>
                {mode === 'daily' && <span className="chip"><Icon.Calendar /> Daily #{dayNumber(session.dailyKey ?? dateKey())}</span>}
                {mode === 'archive' && session.dailyKey && <span className="chip"><Icon.Calendar /> #{dayNumber(session.dailyKey)} · archive</span>}
                {mode === 'duel' && <span className="chip"><Icon.Swords /> Duel</span>}
              </div>
            </div>
            <div className="spacer" />
            {!hideClock && <span className="timer" aria-label="Elapsed time" role="timer"><Icon.Clock />{fmtTime(session.elapsed)}</span>}
            {session.canPause && (
              <button className="btn icon" onClick={() => session.setPaused(!session.paused)} aria-label={session.paused ? T('play.resume') : 'Pause'}>
                {session.paused ? <Icon.Play /> : <Icon.Pause />}
              </button>
            )}
            <OverflowMenu items={menu} />
          </div>
          <div className="play-meta mobile-only" aria-live="polite">
            <span>#{entry.id}</span>
            {session.hintsAllowed && <span><Icon.Bulb /> {session.hints}</span>}
            <span><Icon.X /> {session.mistakes}</span>
            {guest && mode !== 'duel' && <button className="link" onClick={() => { track('signin_open', { from: 'play_meta' }); openSignIn(); }}>Guest · save progress</button>}
          </div>
          {challenge && mode === 'classic' && (
            <div className={'challenge-bar' + (session.elapsed > challenge.vs ? ' behind' : '')}>
              <Icon.Swords /> Beat {challenge.by}'s <b className="mono">{fmtTime(challenge.vs)}</b>
              <span className="spacer" />
              <span className="mono">{session.elapsed <= challenge.vs ? `${fmtTime(challenge.vs - session.elapsed)} left` : `+${fmtTime(session.elapsed - challenge.vs)}`}</span>
            </div>
          )}
          {duel && <div className="mobile-only">{duel.compact}</div>}
          <div className="board-wrap" role="region" aria-label={`${meta.name} board`}>
            {props.board}
            {session.paused && !session.result && (
              <div className="pause-veil">
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ marginBottom: 12 }}>{T('play.paused')}</h2>
                  <button className="btn primary" onClick={() => session.setPaused(false)}><Icon.Play /> {T('play.resume')}</button>
                </div>
              </div>
            )}
          </div>
          {/* Word games: the coach goes between the board (with Crossword's clue bar) and the keyboard. */}
          {INLINE_COACH.has(game) && <div className="mobile-coach"><HintCoach ladder={ladder} game={game} mobile /></div>}
          {props.controls}
          {!INLINE_COACH.has(game) && <div className="mobile-coach"><HintCoach ladder={ladder} game={game} mobile /></div>}
          {duel && <div className="mobile-coach">{duel.panel}</div>}
        </div>
        <aside className="side">
          {duel && <div className="desktop-coach">{duel.panel}</div>}
          <div className="desktop-coach"><HintCoach ladder={ladder} game={game} /></div>
          <div className="card panel desktop-only">
            <h4>This puzzle</h4>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="chip">#{entry.id}</span>
              {session.hintsAllowed && <span className="chip"><Icon.Bulb /> {session.hints} {T(session.hints === 1 ? 'play.hint1' : 'play.hints')}</span>}
              <span className="chip"><Icon.X /> {session.mistakes} {T(session.mistakes === 1 ? 'play.mistake1' : 'play.mistakes')}</span>
            </div>
            <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>{lvl.blurb}</p>
          </div>
          {guest && mode !== 'duel' && (
            <div className="card panel desktop-only">
              <h4>Playing as a guest</h4>
              <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>Your progress is saved on this device. Sign in to keep it everywhere and join the leaderboards.</p>
              <button className="btn sm primary" onClick={() => { track('signin_open', { from: 'play_side' }); openSignIn(); }}>{T('signin')}</button>
            </div>
          )}
          {props.side}
        </aside>
      </div>
      {rules && (
        <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) setRules(false); }}>
          <div className="card modal" role="dialog" aria-label={`How to play ${meta.name}`}>
            <div className="row" style={{ justifyContent: 'space-between' }}><span className="eyebrow">How to play</span><button className="btn ghost sm icon" onClick={() => setRules(false)} aria-label="Close"><Icon.X /></button></div>
            <h2 style={{ margin: '6px 0 12px' }}>{meta.name}</h2>
            <ol className="rules-list">{meta.rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
            <p className="muted" style={{ fontSize: 13.5 }}>{lvl.name}: {meta.levels[entry.level]}</p>
          </div>
        </div>
      )}
      {session.result && <ResultModal game={game} entry={entry} mode={mode} result={session.result} day={session.dailyKey} challenge={challenge} />}
    </div>
  );
}

// ============================================================ results
function Confetti() {
  const bits = useMemo(() => Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100, d: 2.2 + Math.random() * 2.2, x: (Math.random() - 0.5) * 300, r: Math.random() * 900,
    c: ['#ffb547', '#a78bfa', '#3ddc97', '#ff6b8b', '#5ab0ff', '#f4d35e'][i % 6], delay: Math.random() * 0.6,
  })), []);
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => <i key={i} style={{ left: `${b.left}%`, background: b.c, animationDelay: `${b.delay}s`, ['--d' as any]: `${b.d}s`, ['--x' as any]: `${b.x}px`, ['--r' as any]: `${b.r}deg` }} />)}
    </div>
  );
}

/** Where today's solvers landed, and where you are among them. */
function Histogram({ game, refreshKey }: { game: GameId; refreshKey: unknown }) {
  const [d, setD] = useState<Distribution | null>(null);
  useEffect(() => { dailyDistribution(game).then(setD).catch(() => undefined); }, [game, refreshKey]);
  if (!d || d.total < 3) return null;
  const max = Math.max(...d.buckets.map(b => b.count));
  const mine = d.you;
  return (
    <div className="histo" aria-label="How today's solvers did">
      <div className="histo-bars">
        {d.buckets.map((b, i) => {
          const me = mine !== null && mine >= b.from && (mine < b.to || i === d.buckets.length - 1);
          return <i key={i} className={me ? 'me' : ''} style={{ height: `${Math.max(6, (b.count / max) * 100)}%` }} title={`${fmtTime(b.from)}–${fmtTime(b.to)}: ${b.count}`} />;
        })}
      </div>
      <div className="row faint" style={{ justifyContent: 'space-between', fontSize: 11.5 }}>
        <span>{fmtTime(d.buckets[0].from)}</span>
        {d.fasterThan !== null && <span>Faster than {Math.round((d.fasterThan / Math.max(1, d.total - 1)) * 100)}% of {d.total} solvers</span>}
        <span>{fmtTime(d.buckets[d.buckets.length - 1].to)}+</span>
      </div>
    </div>
  );
}

/** Submits a daily solve once the player is signed in (also right after signing in here). */
function DailyRank({ game, day, result }: { game: GameId; day: string; result: SessionResult }) {
  const auth = useAuth();
  const [r, setR] = useState<SubmitResult | null>(null);
  const [err, setErr] = useState('');
  const sent = useRef(false);
  useEffect(() => {
    if (!auth.me || sent.current) return;
    sent.current = true;
    submitDaily(game, day, { state: result.finalState, time: result.time, hints: result.hints, mistakes: result.mistakes, trace: result.trace })
      .then(setR).catch((e: Error) => setErr(e.message));
  }, [auth.me, game, day, result]);
  if (!auth.online || !auth.config.enabled) return <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>Come back tomorrow to keep it alive.</div>;
  // Guests already see the "Save this solve" card above; this just says what signing in adds.
  if (!auth.me) return <div className="faint" style={{ fontSize: 12.5, marginTop: 6 }}>Sign in and this solve joins today's leaderboard, even now that you've finished.</div>;
  if (err) return <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>{err}</div>;
  if (!r) return <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>Ranking…</div>;
  return (
    <>
      {!r.ranked
        ? <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>Saved to your account. This solve isn't ranked because its timing couldn't be verified.</div>
        : (
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <span><b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>#{r.rank}</b> <span className="muted" style={{ fontSize: 13 }}>of {r.of} today · {r.points} pts</span></span>
            <Link className="btn sm" to={`/leaderboard?game=${game}`}><Icon.Trophy /> Leaderboard</Link>
          </div>
        )}
      <Histogram game={game} refreshKey={r} />
    </>
  );
}

function Definitions({ words }: { words: string[] }) {
  const [defs, setDefs] = useState<Record<string, string> | null>(null);
  useEffect(() => { if (words.length) loadDefs().then(setDefs); }, [words.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const known = words.filter(w => defs?.[w]);
  if (!known.length) return null;
  return (
    <div className="card panel defs" style={{ background: 'var(--surface-2)', boxShadow: 'none', marginTop: 12 }}>
      <div className="eyebrow">{known.length === 1 ? 'The word' : 'Words in this puzzle'}</div>
      <dl>{known.map(w => <div key={w}><dt>{w}</dt><dd>{defs![w]}</dd></div>)}</dl>
    </div>
  );
}

/** Today's set at a glance once a daily is done: progress, the perfect-day moment, a set share card. */
function SetProgress({ day }: { day: string }) {
  const d = useStore(s => s);
  const live = GAMES.filter(g => g.available);
  const done = d.daily[day] ?? {};
  const n = live.filter(g => done[g.id]).length;
  const [toast, setToast] = useState('');
  const complete = n === live.length;
  useEffect(() => { if (complete) track('set_complete', { day }); }, [complete, day]);
  const shareSet = async () => {
    const streak = streakInfo(d).current;
    const msg = await shareCard({ kind: 'set', heading: `Classicade Daily #${dayNumber(day)}`, streak, games: live.map(g => ({ id: g.id, name: g.name, time: done[g.id]?.time, stars: done[g.id]?.stars })) },
      `Classicade Daily #${dayNumber(day)}: ${n}/${live.length} solved${streak > 1 ? ` · ${streak}-day streak` : ''}\n${location.origin}/daily`);
    if (msg) { setToast(msg); setTimeout(() => setToast(''), 2600); }
  };
  return (
    <div className={'set-progress' + (complete ? ' complete' : '')}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="eyebrow">{complete ? 'Perfect day' : "Today's set"}</span>
        <span className="faint" style={{ fontSize: 12.5 }}>{n} of {live.length}</span>
      </div>
      <div className="set-dots">{live.map(g => <i key={g.id} style={{ ['--c' as any]: g.color }} className={done[g.id] ? 'on' : ''} title={g.name} />)}</div>
      {complete
        ? <button className="btn sm" onClick={shareSet}><Icon.Share /> Share your set</button>
        : <Link className="faint" style={{ fontSize: 12.5 }} to="/daily">{live.length - n} more to a perfect day →</Link>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function ResultModal({ game, entry, mode, result, day, challenge }: { game: GameId; entry: BankEntry<unknown>; mode: Mode; result: SessionResult; day?: string; challenge: { vs: number; by: string } | null }) {
  const nav = useNavigate();
  const meta = gameById(game)!;
  const auth = useAuth();
  const T = useT();
  const d = useStore(s => s);
  const [toast, setToast] = useState('');
  const lvl = LEVELS[entry.level - 1];
  // Tiles is graded by the computer's best line; the result card describes the player's own play instead.
  const tilesMoves = (result.finalState as { moves?: TilesMove[] } | undefined)?.moves;
  const key = game === 'tiles' ? (tilesMoves ? strongestPlayed(entry.puzzle as TilesPuzzle, tilesMoves) : null) : entry.grade.hardest;
  const title = result.stars === 3 ? T('result.flawless') : result.stars === 2 ? T('result.well') : T('result.solved');
  const guest = auth.ready && auth.config.enabled && !auth.me;
  const streak = streakInfo(d);
  const words = wordsOf(game, entry as BankEntry<any>, result.finalState);
  const say = (m: string) => { if (!m) return; setToast(m); setTimeout(() => setToast(''), 2600); };

  const share = async () => {
    track('share', { game, mode });
    const daily = mode === 'daily' || mode === 'archive';
    const heading = daily ? `Daily #${dayNumber(day ?? dateKey())} · ${lvl.name}` : `${lvl.name} · puzzle ${entry.id}`;
    const parts = [`${result.stars}/3 stars`, fmtTime(result.time), result.hints ? `${result.hints} hint${result.hints > 1 ? 's' : ''}` : 'no hints'];
    if (result.outcome.streak > 1) parts.push(`${result.outcome.streak}-day streak`);
    const text = `Classicade ${meta.name} · ${heading}\n${parts.join(' · ')}\n${location.origin}${daily ? '/daily' : `/g/${game}`}`;
    say(await shareCard({ kind: 'result', game, gameName: meta.name, heading, time: result.time, stars: result.stars, hints: result.hints, streak: result.outcome.streak }, text));
  };

  const challengeLink = async () => {
    const name = auth.me?.displayName ?? 'A friend';
    const url = `${location.origin}/play/${game}/classic/${entry.id}?vs=${Math.round(result.time)}&by=${encodeURIComponent(name)}`;
    const text = `Can you beat my ${fmtTime(result.time)} on this ${meta.name} puzzle?`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); say('Challenge link copied.'); }
    } catch { /* cancelled */ }
  };

  const next = async () => {
    const pool = await loadLevel(game, entry.level);
    const solved = getData().solves;
    const nxt = pool.find(e => !solved[`${game}:${e.id}`] && e.id !== entry.id) ?? pool[(pool.indexOf(pool.find(e => e.id === entry.id)!) + 1) % pool.length];
    nav(`/play/${game}/classic/${nxt.id}`);
  };

  return (
    <>
      {result.stars >= 2 && <Confetti />}
      <div className="modal-back">
        <div className="card modal" style={{ ['--game' as any]: meta.color }} role="dialog" aria-label="Puzzle solved">
          <div className="eyebrow">{mode === 'daily' || mode === 'archive' ? `Daily #${dayNumber(day ?? dateKey())}${mode === 'archive' ? ' (archive)' : ''} · ${meta.name}` : `${meta.name} · ${lvl.name}`}</div>
          <h2 style={{ marginTop: 6 }}>{title}</h2>
          <div className="stars" aria-label={`${result.stars} of 3 stars`}>{[1, 2, 3].map(i => <Icon.Star key={i} className={i <= result.stars ? 'on' : ''} />)}</div>
          {result.stars < 3 && <p className="star-why">{result.stars === 2 ? 'One star off for' : 'Two stars off for'} {[result.hints ? `${result.hints} hint${result.hints > 1 ? 's' : ''}` : '', result.mistakes ? `${result.mistakes} mistake${result.mistakes > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')}. Three stars: no hints, no mistakes. Two: at most 1 hint and 2 mistakes.</p>}
          {result.outcome.isBest && result.hints === 0 && <div style={{ textAlign: 'center' }}><span className="badge-pb"><Icon.Trophy width={16} /> New personal best for {lvl.name}</span></div>}
          <div className="result-stats">
            <div><div className="v">{fmtTime(result.time)}</div><div className="k">{T('result.time')}</div></div>
            <div><div className="v">{result.hints}</div><div className="k">Hints</div></div>
            <div><div className="v">{result.mistakes}</div><div className="k">Mistakes</div></div>
          </div>
          {challenge && mode === 'classic' && (
            <div className={'challenge-result ' + (result.time <= challenge.vs ? 'won' : 'lost')}>
              {result.time <= challenge.vs
                ? <><Icon.Trophy width={18} /> You beat {challenge.by} by <b className="mono">{fmtTime(challenge.vs - result.time)}</b></>
                : <><Icon.Clock width={18} /> {challenge.by} was faster by <b className="mono">{fmtTime(result.time - challenge.vs)}</b></>}
            </div>
          )}
          {guest && (
            <div className="card panel save-cta">
              <div><b>{T('result.saveTitle')}</b><div className="muted" style={{ fontSize: 13 }}>{T('result.saveBody')}</div></div>
              <button className="btn sm primary" onClick={() => { track('signin_open', { from: 'result' }); openSignIn(); }}>{T('signin')}</button>
            </div>
          )}
          {mode === 'archive' && (
            <div className="card panel" style={{ background: 'var(--surface-2)', boxShadow: 'none', marginBottom: 14 }}>
              <div className="muted" style={{ fontSize: 13 }}>Archive solves are practice: they don't count toward leaderboards or your streak.</div>
            </div>
          )}
          {mode === 'daily' && (
            <div className="card panel" style={{ background: 'var(--surface-2)', boxShadow: 'none', marginBottom: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="streak"><Icon.Flame /> {result.outcome.streak}-day streak</span>
                <span className="faint" style={{ fontSize: 12 }} title="Every 7 days in a row earns a freeze that covers one missed day">
                  <Icon.Snow width={13} style={{ verticalAlign: -2 }} /> {streak.freezes} freeze{streak.freezes === 1 ? '' : 's'}
                </span>
              </div>
              {day && <DailyRank game={game} day={day} result={result} />}
              {day && <SetProgress day={day} />}
            </div>
          )}
          {key && <div className="card panel" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
            <div className="eyebrow">{game === 'tiles' ? 'Your strongest play' : 'Key technique'}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 400, margin: '4px 0' }}>{key}</div>
            <div className="muted" style={{ fontSize: 13 }}>{techniqueBlurb(game, key)}</div>
          </div>}
          <Definitions words={words} />
          <div className="result-actions">
            <button className="btn" onClick={share}><Icon.Share /> {T('result.share')}</button>
            <button className="btn" onClick={challengeLink}><Icon.Swords /> {T('result.challenge')}</button>
            {mode === 'daily' || mode === 'archive'
              ? <Link className="btn primary" to="/daily">{mode === 'daily' ? T('result.nextDaily') : 'Back to calendar'} <Icon.Next /></Link>
              : <button className="btn primary" onClick={next}>{T('result.next')} <Icon.Next /></button>}
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
