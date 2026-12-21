import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { computeNumbers, floodReveal, minesHint, neighborsOf, type MinesMove, type MinesPuzzle } from '../../engine/minesweeper/minesweeper';
import { PlayShell, hintClasses, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import type { Mode } from '../../lib/store';
import './mines.css';

interface S { open: number[]; flags: number[] }
const PENALTY = 30000;

export default function MinesGame({ entry, mode, dailyKey }: { entry: BankEntry<MinesPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const { w, h } = p;
  const nums = useMemo(() => computeNumbers(p), [p]);
  const nb = useMemo(() => neighborsOf(w, h), [w, h]);
  const safeTotal = w * h - p.mines.length;
  const session = usePlaySession<S>({ game: 'minesweeper', mode, entry, dailyKey });
  const fresh = (): S => ({ open: new Array(w * h).fill(0), flags: new Array(w * h).fill(0) });
  // A save from an older version of this puzzle id (other mines) is dropped rather than trusted.
  const [st, setSt] = useState<S>(() => {
    const s = session.saved;
    const mines = new Set(p.mines);
    return s && s.open?.length === w * h && !s.open.some((o, i) => o && mines.has(i)) ? s : fresh();
  });
  const [boom, setBoom] = useState<number | null>(null);
  const [tool, setTool] = useState<'dig' | 'flag'>('dig');
  const [nudge, setNudge] = useState(false);
  const started = st.open.some(Boolean);

  // ------------------------------------------------ responsive layout (rotate wide boards on portrait screens)
  const wrapRef = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(800);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const transpose = w > h && avail < w * 24;
  const cols = transpose ? h : w, rows = transpose ? w : h;
  const pad = avail < 500 ? 6 : 8;
  // Small boards may use bigger squares when there is room (a 9×9 board shouldn't look lost on a laptop).
  const fit = Math.max(12, Math.min(cols <= 12 ? 52 : 38, Math.floor((avail - 2 * pad - 2 * (cols - 1)) / cols)));
  // Phones: big boards default to comfortable squares you can pan around; Fit shows the whole board.
  const zoomable = fit < 26;
  // null = automatic (on only where squares would be tiny), until the player picks.
  const [zoomPick, setZoom] = useState<boolean | null>(null);
  const zoom = zoomPick ?? fit < 18;
  const cell = zoomable && zoom ? 30 : fit;
  const idxAt = (r: number, c: number) => (transpose ? c * w + r : r * w + c);

  const commit = useCallback((next: S) => {
    setSt(next);
    session.track(next);
    if (next.open.reduce((a, b) => a + b, 0) === safeTotal) session.complete();
  }, [session, safeTotal]);

  const reveal = (base: S, cells: number[]): { next: S; hit: number | null } => {
    const open = Uint8Array.from(base.open), flag = Uint8Array.from(base.flags);
    for (const c of cells) {
      if (flag[c] || open[c]) continue;
      if (nums[c] < 0) return { next: base, hit: c };
      floodReveal({ w, h, nums, open, flag }, c);
    }
    return { next: { open: Array.from(open), flags: base.flags }, hit: null };
  };

  const ladder = useHintLadder<MinesMove>(
    () => minesHint(p, st.open, st.flags),
    m => {
      const flags = st.flags.slice();
      for (const i of m.unflag) flags[i] = 0;
      for (const i of m.flag) flags[i] = 1;
      const { next } = reveal({ open: st.open, flags }, m.reveal);
      commit(next);
    },
    session.addHint,
    session.hintsAllowed,
  );

  // One-time coach mark for touch players: long-press flags.
  const TIP = 'classicade.tip.msFlag';
  const [tip, setTip] = useState(() => { try { return !localStorage.getItem(TIP) && matchMedia('(pointer: coarse)').matches; } catch { return false; } });
  const dismissTip = () => { try { localStorage.setItem(TIP, '1'); } catch { /* ignore */ } setTip(false); };
  const toggleFlag = (i: number) => {
    if (tip) dismissTip();
    if (st.open[i] || !started) return;
    const flags = st.flags.slice();
    flags[i] = flags[i] ? 0 : 1;
    ladder.close();
    commit({ open: st.open, flags });
  };

  const dig = (i: number) => {
    if (!started && i !== p.start) { setNudge(true); setTimeout(() => setNudge(false), 900); return; }
    let targets: number[] = [];
    if (st.open[i]) {
      if (nums[i] <= 0) return;
      const f = nb[i].filter(j => st.flags[j]).length;
      if (f !== nums[i]) return;
      targets = nb[i].filter(j => !st.open[j] && !st.flags[j]);   // chord
    } else if (!st.flags[i]) targets = [i];
    if (!targets.length) return;
    const { next, hit } = reveal(st, targets);
    ladder.close();
    if (hit !== null) { setBoom(hit); session.addMistake(); session.setPaused(false); return; }
    commit(next);
  };

  const rewind = () => { setBoom(null); session.penalize(PENALTY); };

  // ------------------------------------------------ pointer: click, right-click, long-press
  const press = useRef<{ i: number; t: ReturnType<typeof setTimeout>; long: boolean } | null>(null);
  const lastPointer = useRef<string>('mouse');
  const onDown = (e: React.PointerEvent, i: number) => {
    lastPointer.current = e.pointerType;
    if (e.button === 2 || boom !== null || session.result) return;
    const t = setTimeout(() => { if (press.current) { press.current.long = true; toggleFlag(i); navigator.vibrate?.(15); } }, 380);
    press.current = { i, t, long: false };
  };
  const onUp = (i: number) => {
    const pr = press.current;
    press.current = null;
    if (!pr) return;
    clearTimeout(pr.t);
    if (pr.long || pr.i !== i) return;
    if (tool === 'flag' && !st.open[i]) toggleFlag(i); else dig(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') setTool(t => (t === 'dig' ? 'flag' : 'dig'));
      if (e.key === 'h' || e.key === 'H') ladder.open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const won = !!session.result;
  const minesLeft = p.mines.length - st.flags.reduce((a, b) => a + b, 0);
  const hc = hintClasses(ladder);
  const mineSet = useMemo(() => new Set(p.mines), [p]);

  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = idxAt(r, c);
    const isOpen = !!st.open[i];
    let cls = 'ms-cell' + (isOpen ? ' open' : '') + hc(i);
    let content: React.ReactNode = null;
    if (boom === i) { cls += ' boom'; content = <Icon.Mine />; }
    else if (isOpen && nums[i] > 0) content = <b className={`n${nums[i]}`}>{nums[i]}</b>;
    else if (!isOpen && (st.flags[i] || (won && mineSet.has(i)))) content = <Icon.Flag />;
    if (!started && i === p.start) cls += ' start' + (nudge ? ' nudge' : '');
    cells.push(
      <button key={i} className={cls} onPointerDown={e => onDown(e, i)} onPointerUp={() => onUp(i)} onPointerLeave={() => { if (press.current?.i === i) { clearTimeout(press.current.t); press.current = null; } }}
        onContextMenu={e => { e.preventDefault(); if (lastPointer.current === 'mouse') toggleFlag(i); }} aria-label={`Row ${Math.floor(i / w) + 1} column ${(i % w) + 1}, ${isOpen ? (nums[i] > 0 ? nums[i] : 'clear') : st.flags[i] ? 'flagged' : 'hidden'}`}>
        {content}
      </button>,
    );
  }

  const board = (
    <div ref={wrapRef} className="ms-wrap">
      <div className="ms-board" style={{ gridTemplateColumns: `repeat(${cols}, ${cell}px)`, padding: pad, ['--cell' as any]: `${cell}px` }}>{cells}</div>
      {boom !== null && (
        <div className="ms-boom card">
          <Icon.Mine width={36} height={36} style={{ color: 'var(--bad)' }} />
          <h3>Boom.</h3>
          <p className="muted">That one was a mine. Every board here is solvable without guessing, so there was a safe deduction somewhere.</p>
          <button className="btn primary" onClick={rewind}><Icon.Undo /> Rewind (+30s)</button>
        </div>
      )}
    </div>
  );

  const controls = (
    <>
    {tip && started && !session.result && (
      <div className="coach-mark" role="note">
        <Icon.Flag width={16} /> <span><b>Tip:</b> press and hold a square to flag it, or switch the tap action to Flag.</span>
        <button className="btn ghost sm icon" onClick={dismissTip} aria-label="Got it"><Icon.X /></button>
      </div>
    )}
    <div className="ms-controls">
      <span className="chip"><Icon.Mine /> {minesLeft}</span>
      <div className="seg" role="radiogroup" aria-label="Tap action">
        <button className={tool === 'dig' ? 'on' : ''} onClick={() => setTool('dig')} aria-pressed={tool === 'dig'}><Icon.Shovel /> Dig</button>
        <button className={tool === 'flag' ? 'on' : ''} onClick={() => setTool('flag')} aria-pressed={tool === 'flag'}><Icon.Flag /> Flag</button>
      </div>
      {session.hintsAllowed && <button className="btn sm" onClick={ladder.open} style={{ color: 'var(--game-text)' }}><Icon.Bulb /> Hint</button>}
      {zoomable && <button className="btn sm" onClick={() => setZoom(!zoom)} aria-pressed={zoom}><Icon.Grid /> {zoom ? 'Fit board' : 'Zoom in'}</button>}
    </div>
    </>
  );

  const side = (
    <div className="card panel">
      <h4>Controls</h4>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        <span className="mouse-only">Click to dig · right-click to flag · click a satisfied number to open its neighbours · F toggles tool · H hint.</span>
        <span className="touch-only">Tap to dig · long-press (or switch to Flag) to flag · tap a satisfied number to open all its neighbours.</span>
      </p>
      {!started && <p style={{ fontSize: 13, marginBottom: 0, color: 'var(--game-text)' }}>Start on the ringed cell. It's a guaranteed opening.</p>}
    </div>
  );

  return (
    <PlayShell game="minesweeper" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); setSt(fresh()); setBoom(null); ladder.close(); }} />
  );
}
