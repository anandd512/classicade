import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { BankEntry, Hint } from '../engine/types';
import { LEVELS } from '../engine/types';
import { Icon } from './icons';
import { fmtTime } from '../lib/format';
import { gameById, type GameId } from '../lib/registry';
import { clearSave, getSave, recordSolve, saveKey, starsFor, writeSave, type Mode, type SolveOutcome } from '../lib/store';
import { techniqueBlurb } from '../lib/techniques';
import { dateKey, dayNumber } from '../lib/daily';
import { loadBank } from '../lib/bank';
import { getData } from '../lib/store';

// ============================================================ session
export interface SessionResult { time: number; stars: number; hints: number; mistakes: number; outcome: SolveOutcome }

export function usePlaySession<S>(opts: { game: GameId; mode: Mode; entry: BankEntry<unknown>; dailyKey?: string }) {
  const { game, mode, entry, dailyKey } = opts;
  const key = saveKey(game, mode, entry.id);
  const saved = useMemo(() => getSave(key), [key]);
  const [elapsed, setElapsed] = useState(saved?.elapsed ?? 0);
  const [paused, setPaused] = useState(false);
  const [hints, setHints] = useState(saved?.hints ?? 0);
  const [mistakes, setMistakes] = useState(saved?.mistakes ?? 0);
  const [result, setResult] = useState<SessionResult | null>(null);
  const stateRef = useRef<S | undefined>(saved?.state as S | undefined);
  const live = useRef({ elapsed, hints, mistakes, done: false });
  live.current = { elapsed, hints, mistakes, done: !!result };

  useEffect(() => {
    if (paused || result) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(); setElapsed(e => e + (now - last)); last = now; }, 200);
    return () => clearInterval(id);
  }, [paused, result]);

  useEffect(() => {
    const onHide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const flush = useCallback(() => {
    if (live.current.done || stateRef.current === undefined) return;
    writeSave(key, { state: stateRef.current, elapsed: live.current.elapsed, hints: live.current.hints, mistakes: live.current.mistakes, updated: Date.now() });
  }, [key]);

  useEffect(() => {
    const id = setInterval(flush, 3000);
    window.addEventListener('beforeunload', flush);
    return () => { clearInterval(id); window.removeEventListener('beforeunload', flush); flush(); };
  }, [flush]);

  const track = useCallback((s: S) => { stateRef.current = s; flush(); }, [flush]);

  const complete = useCallback(() => {
    if (live.current.done) return;
    const { elapsed: time, hints: h, mistakes: m } = live.current;
    const stars = starsFor(h, m);
    const outcome = recordSolve(game, entry.id, { time, stars, hints: h, mistakes: m, at: Date.now(), level: entry.level, mode }, dailyKey);
    live.current.done = true;
    setResult({ time, stars, hints: h, mistakes: m, outcome });
  }, [game, entry, mode, dailyKey]);

  const restart = useCallback(() => {
    clearSave(key);
    stateRef.current = undefined;
    setElapsed(0); setHints(0); setMistakes(0); setResult(null); setPaused(false);
  }, [key]);

  return {
    saved: saved?.state as S | undefined, elapsed, paused, setPaused, hints, mistakes, result,
    addHint: () => setHints(h => h + 1), addMistake: () => setMistakes(m => m + 1), penalize: (ms: number) => setElapsed(e => e + ms),
    track, complete, restart,
  };
}
export type Session = ReturnType<typeof usePlaySession<any>>;

// ============================================================ hint ladder
export function useHintLadder<M>(compute: () => Hint<M>, apply: (m: M) => void, onOpen: () => void) {
  const [hint, setHint] = useState<Hint<M> | null>(null);
  const [rung, setRung] = useState(0);
  const open = () => {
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

export function HintCoach({ ladder, game }: { ladder: Ladder; game: GameId }) {
  const { hint, rung } = ladder;
  if (!hint) return null;
  const titles = ['', 'Where to look', 'The technique', 'The move'];
  const isCheck = hint.technique.startsWith('Check') || hint.technique === 'Reveal' || hint.technique === 'Start';
  return (
    <div className="card coach" role="dialog" aria-label="Hint">
      <div className="coach-steps">{[1, 2, 3].map(i => <i key={i} className={rung >= i ? 'on' : ''} />)}</div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="eyebrow">{titles[rung]}</span>
        <button className="btn ghost sm icon" onClick={ladder.close} aria-label="Close hint"><Icon.X /></button>
      </div>
      {rung === 1 && <p style={{ marginTop: 6, color: 'var(--text)' }}>{hint.nudge}</p>}
      {rung >= 2 && <div className="tech">{hint.technique}</div>}
      {rung === 2 && <p>{isCheck ? hint.explain : techniqueBlurb(game, hint.technique) || hint.nudge}</p>}
      {rung === 3 && <p>{hint.explain}</p>}
      <div className="row">
        {rung < 3 && <button className="btn sm" onClick={ladder.more}>{rung === 1 ? 'Which technique?' : 'Show me'}</button>}
        {rung === 3 && <button className="btn sm primary" onClick={ladder.apply}><Icon.Check /> Apply</button>}
      </div>
    </div>
  );
}

// ============================================================ shell
export function PlayShell(props: {
  game: GameId; entry: BankEntry<unknown>; mode: Mode; session: Session; ladder: Ladder;
  board: ReactNode; controls?: ReactNode; side?: ReactNode; onRestart: () => void;
}) {
  const { game, entry, mode, session, ladder } = props;
  const meta = gameById(game)!;
  const lvl = LEVELS[entry.level - 1];
  return (
    <div className="container" style={{ ['--game' as any]: meta.color }}>
      <div className="play">
        <div>
          <div className="play-bar">
            <Link to={`/g/${game}`} className="btn ghost icon" aria-label="Back"><Icon.Back /></Link>
            <div style={{ minWidth: 0 }}>
              <h1>{meta.name}</h1>
              <div className="row" style={{ gap: 6, marginTop: 2 }}>
                <span className="chip game">{lvl.name}</span>
                {mode === 'daily' && <span className="chip"><Icon.Calendar /> Daily #{dayNumber(dateKey())}</span>}
              </div>
            </div>
            <div className="spacer" />
            <span className="timer" aria-label="Elapsed time"><Icon.Clock />{fmtTime(session.elapsed)}</span>
            <button className="btn icon" onClick={() => session.setPaused(!session.paused)} aria-label={session.paused ? 'Resume' : 'Pause'}>
              {session.paused ? <Icon.Play /> : <Icon.Pause />}
            </button>
          </div>
          <div className="board-wrap">
            {props.board}
            {session.paused && !session.result && (
              <div className="pause-veil">
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ marginBottom: 12 }}>Paused</h2>
                  <button className="btn primary" onClick={() => session.setPaused(false)}><Icon.Play /> Resume</button>
                </div>
              </div>
            )}
          </div>
          {props.controls}
          <div className="mobile-coach">{<HintCoach ladder={ladder} game={game} />}</div>
        </div>
        <aside className="side">
          <div className="desktop-coach"><HintCoach ladder={ladder} game={game} /></div>
          <div className="card panel">
            <h4>This puzzle</h4>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="chip">#{entry.id}</span>
              <span className="chip"><Icon.Bulb /> {session.hints} hint{session.hints === 1 ? '' : 's'}</span>
              <span className="chip"><Icon.X /> {session.mistakes} mistake{session.mistakes === 1 ? '' : 's'}</span>
            </div>
            <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>{lvl.blurb}</p>
          </div>
          {props.side}
          <div className="row">
            <button className="btn sm ghost" onClick={props.onRestart}><Icon.Refresh /> Restart</button>
          </div>
        </aside>
      </div>
      {session.result && <ResultModal game={game} entry={entry} mode={mode} result={session.result} />}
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

function ResultModal({ game, entry, mode, result }: { game: GameId; entry: BankEntry<unknown>; mode: Mode; result: SessionResult }) {
  const nav = useNavigate();
  const meta = gameById(game)!;
  const [toast, setToast] = useState('');
  const lvl = LEVELS[entry.level - 1];
  const key = entry.grade.hardest;
  const title = result.stars === 3 ? 'Flawless.' : result.stars === 2 ? 'Well solved.' : 'Solved!';

  const share = async () => {
    const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    const head = mode === 'daily' ? `Classicade Daily #${dayNumber(dateKey())} · ${meta.name}` : `Classicade · ${meta.name} ${lvl.name}`;
    const text = `${head}\n${stars}  ${fmtTime(result.time)}${result.hints ? `  💡${result.hints}` : ''}${result.outcome.streak > 1 ? `  🔥${result.outcome.streak}` : ''}\n${location.origin}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setToast('Result copied. Paste it anywhere.'); setTimeout(() => setToast(''), 2200); }
    } catch { /* cancelled */ }
  };

  const next = async () => {
    const bank = await loadBank(game);
    const solved = getData().solves;
    const pool = bank.filter(e => e.level === entry.level);
    const nxt = pool.find(e => !solved[`${game}:${e.id}`] && e.id !== entry.id) ?? pool[(pool.indexOf(pool.find(e => e.id === entry.id)!) + 1) % pool.length];
    nav(`/play/${game}/classic/${nxt.id}`);
  };

  return (
    <>
      {result.stars >= 2 && <Confetti />}
      <div className="modal-back">
        <div className="card modal" style={{ ['--game' as any]: meta.color }}>
          <div className="eyebrow">{mode === 'daily' ? `Daily #${dayNumber(dateKey())} · ${meta.name}` : `${meta.name} · ${lvl.name}`}</div>
          <h2 style={{ marginTop: 6 }}>{title}</h2>
          <div className="stars">{[1, 2, 3].map(i => <Icon.Star key={i} className={i <= result.stars ? 'on' : ''} />)}</div>
          {result.outcome.isBest && result.hints === 0 && <div style={{ textAlign: 'center' }}><span className="badge-pb"><Icon.Trophy width={16} /> New personal best for {lvl.name}</span></div>}
          <div className="result-stats">
            <div><div className="v">{fmtTime(result.time)}</div><div className="k">Time</div></div>
            <div><div className="v">{result.hints}</div><div className="k">Hints</div></div>
            <div><div className="v">{result.mistakes}</div><div className="k">Mistakes</div></div>
          </div>
          {mode === 'daily' && (
            <div className="card panel" style={{ background: 'var(--surface-2)', boxShadow: 'none', marginBottom: 14 }}>
              <div className="row"><span className="streak"><Icon.Flame /> {result.outcome.streak}-day streak</span></div>
              <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>Come back tomorrow to keep it alive. Global leaderboards arrive with accounts.</div>
            </div>
          )}
          <div className="card panel" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
            <div className="eyebrow">Key technique</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: '4px 0' }}>{key}</div>
            <div className="muted" style={{ fontSize: 13 }}>{techniqueBlurb(game, key)}</div>
          </div>
          <div className="row" style={{ marginTop: 18, justifyContent: 'space-between' }}>
            <button className="btn" onClick={share}><Icon.Share /> Share</button>
            {mode === 'daily'
              ? <Link className="btn primary" to="/daily">Next daily <Icon.Next /></Link>
              : <button className="btn primary" onClick={next}>Next puzzle <Icon.Next /></button>}
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
