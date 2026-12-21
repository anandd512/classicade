import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { cluesOf, nonogramHint, runsOf, type NonogramMove, type NonogramPuzzle } from '../../engine/nonogram/nonogram';
import { PlayShell, hintClasses, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import { useSettings, type Mode } from '../../lib/store';
import '../sudoku/sudoku.css';
import './nonogram.css';

interface S { marks: number[] } // 0 empty · 1 filled · 2 crossed

export default function NonogramGame({ entry, mode, dailyKey }: { entry: BankEntry<NonogramPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const { w, h } = p;
  const clues = useMemo(() => cluesOf(p), [p]);
  const session = usePlaySession<S>({ game: 'nonogram', mode, entry, dailyKey });
  const settings = useSettings();
  const showMistakes = settings.showMistakes && mode === 'classic';
  const fresh = (): S => ({ marks: new Array(w * h).fill(0) });
  const [hist, setHist] = useState<{ stack: S[]; i: number }>(() => ({ stack: [session.saved ?? fresh()], i: 0 }));
  const cur = hist.stack[hist.i];
  const [preview, setPreview] = useState<number[] | null>(null);
  const marks = preview ?? cur.marks;
  const [tool, setTool] = useState<'fill' | 'cross'>('fill');
  const [focus, setFocus] = useState<number | null>(null);
  const solved = !!session.result;

  const commit = useCallback((next: S) => {
    setHist(hh => ({ stack: [...hh.stack.slice(0, hh.i + 1), next].slice(-300), i: Math.min(hh.i + 1, 299) }));
    session.track(next);
    if (Array.from(p.solution).every((ch, i) => (next.marks[i] === 1) === (ch === '1'))) session.complete();
  }, [session, p]);

  const ladder = useHintLadder<NonogramMove>(
    () => nonogramHint(p, cur.marks),
    m => { const next = cur.marks.slice(); for (const [c, v] of m.set) next[c] = v; commit({ marks: next }); },
    session.addHint,
    session.hintsAllowed,
  );

  // ------------------------------------------------ sizing: fit the clues and the grid to the screen
  const wrapRef = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(600);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const maxRowClue = Math.max(...clues.rows.map(r => Math.max(1, r.length)));
  const maxColClue = Math.max(...clues.cols.map(c => Math.max(1, c.length)));
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  let cell = Math.floor((avail - 8) / (w + maxRowClue * 0.62));
  cell = Math.min(cell, Math.floor((vh - (avail < 700 ? 330 : 190)) / (h + maxColClue * 0.62)));
  cell = Math.max(10, Math.min(w <= 10 ? 46 : 36, cell));
  // Phones: when the whole grid would mean tiny squares, zoom in by default; the clues stay pinned while you pan.
  const zoomable = cell < 22;
  // null = automatic (on only where squares would be tiny), until the player picks.
  const [zoomPick, setZoom] = useState<boolean | null>(null);
  const zoom = zoomPick ?? cell < 16;
  if (zoomable && zoom) cell = 26;
  const clueFont = Math.max(9.5, Math.min(14, cell * 0.5));

  // ------------------------------------------------ tap to toggle, drag to paint a straight line
  const drag = useRef<{ start: number; value: number; axis: 'row' | 'col' | null; work: number[]; moved: boolean } | null>(null);
  const cellAt = (x: number, y: number) => {
    const v = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-i]')?.dataset.i;
    return v === undefined ? -1 : +v;
  };
  const paintValue = (m: number) => (tool === 'fill' ? (m === 1 ? 0 : 1) : (m === 2 ? 0 : 2));
  const onDown = (e: React.PointerEvent) => {
    if (solved || session.paused) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { start: i, value: paintValue(cur.marks[i]), axis: null, work: cur.marks.slice(), moved: false };
    drag.current.work[i] = drag.current.value;
    setFocus(i);
    setPreview(drag.current.work.slice());
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === d.start && !d.moved) return;
    const sr = Math.floor(d.start / w), sc = d.start % w, r = Math.floor(i / w), c = i % w;
    d.axis ??= r === sr ? 'row' : 'col';
    d.moved = true;
    const work = cur.marks.slice();
    const [from, to] = d.axis === 'row' ? [Math.min(sc, c), Math.max(sc, c)] : [Math.min(sr, r), Math.max(sr, r)];
    for (let k = from; k <= to; k++) {
      const j = d.axis === 'row' ? sr * w + k : k * w + sc;
      // Painting never overwrites the other kind of mark (fills skip crosses and vice versa).
      if (d.value === 0 || work[j] === 0 || work[j] === d.value) work[j] = d.value;
    }
    d.work = work;
    setFocus(d.axis === 'row' ? sr * w + c : r * w + sc);
    setPreview(work.slice());
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setPreview(null);
    if (!d) return;
    const changed = d.work.some((v, i) => v !== cur.marks[i]);
    if (!changed) return;
    if (d.value === 1) for (let i = 0; i < w * h; i++) if (d.work[i] === 1 && cur.marks[i] !== 1 && p.solution[i] !== '1') session.addMistake();
    ladder.close();
    commit({ marks: d.work });
  };

  const undo = () => setHist(hh => ({ ...hh, i: Math.max(0, hh.i - 1) }));
  useEffect(() => { session.track(cur); }, [hist.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { undo(); e.preventDefault(); }
      if (e.key === 'x' || e.key === 'X') setTool(t => (t === 'fill' ? 'cross' : 'fill'));
      if (e.key === 'h' || e.key === 'H') ladder.open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lineDone = (cells: number[], clue: number[]) => runsOf(cells.map(i => marks[i] === 1)).join() === clue.join() && clue.length > 0;
  const rowDone = clues.rows.map((cl, r) => lineDone(Array.from({ length: w }, (_, c) => r * w + c), cl));
  const colDone = clues.cols.map((cl, c) => lineDone(Array.from({ length: h }, (_, r) => r * w + c), cl));
  const fr = focus === null ? -1 : Math.floor(focus / w), fc = focus === null ? -1 : focus % w;
  const hc = hintClasses(ladder);

  const board = (
    <div ref={wrapRef} className={'ng-wrap' + (zoomable && zoom ? ' zoomed' : '')}>
      <div className={'ng' + (solved ? ' solved' : '')} style={{ ['--cell' as any]: `${cell}px`, ['--clue' as any]: `${clueFont}px`, ['--w' as any]: w, ['--h' as any]: h }}>
        <div className="ng-corner" />
        <div className="ng-cols" aria-hidden>
          {clues.cols.map((cl, c) => (
            <div key={c} className={'ng-col' + (colDone[c] ? ' done' : '') + (c === fc ? ' on' : '') + (c % 5 === 4 && c < w - 1 ? ' five' : '')}>
              {(cl.length ? cl : [0]).map((n, k) => <span key={k}>{n}</span>)}
            </div>
          ))}
        </div>
        <div className="ng-rows" aria-hidden>
          {clues.rows.map((cl, r) => (
            <div key={r} className={'ng-row' + (rowDone[r] ? ' done' : '') + (r === fr ? ' on' : '') + (r % 5 === 4 && r < h - 1 ? ' five' : '')}>
              {(cl.length ? cl : [0]).map((n, k) => <span key={k}>{n}</span>)}
            </div>
          ))}
        </div>
        <div className="ng-board" role="grid" aria-label="Nonogram board" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={() => { drag.current = null; setPreview(null); }} onContextMenu={e => e.preventDefault()}>
          {marks.map((m, i) => {
            const r = Math.floor(i / w), c = i % w;
            let cls = 'ng-cell';
            if (m === 1) cls += ' fill'; else if (m === 2) cls += ' cross';
            if (showMistakes && ((m === 1 && p.solution[i] !== '1') || (m === 2 && p.solution[i] === '1'))) cls += ' bad';
            if (!solved && (r === fr || c === fc)) cls += ' cross-hair';
            if (c % 5 === 4 && c < w - 1) cls += ' br5';
            if (r % 5 === 4 && r < h - 1) cls += ' bb5';
            cls += hc(i);
            return <div key={i} data-i={i} className={cls} role="gridcell" aria-label={`Row ${r + 1} column ${c + 1}, ${m === 1 ? 'filled' : m === 2 ? 'crossed' : 'empty'}`} />;
          })}
        </div>
      </div>
    </div>
  );

  const controls = (
    <div className="ms-controls">
      <div className="seg" role="radiogroup" aria-label="Tap action">
        <button className={tool === 'fill' ? 'on' : ''} onClick={() => setTool('fill')} aria-pressed={tool === 'fill'}><span className="ng-swatch" /> Fill</button>
        <button className={tool === 'cross' ? 'on' : ''} onClick={() => setTool('cross')} aria-pressed={tool === 'cross'}><Icon.X /> Cross</button>
      </div>
      <button className="btn sm" onClick={undo} disabled={hist.i === 0}><Icon.Undo /> Undo</button>
      {session.hintsAllowed && <button className="btn sm" onClick={ladder.open} style={{ color: 'var(--game-text)' }}><Icon.Bulb /> Hint</button>}
      {zoomable && <button className="btn sm" onClick={() => setZoom(!zoom)} aria-pressed={zoom}><Icon.Grid /> {zoom ? 'Fit' : 'Zoom'}</button>}
    </div>
  );

  const side = (
    <div className="card panel">
      <h4>How to play</h4>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        <span className="touch-only">Tap a cell to fill it, or switch to Cross to mark it empty. Drag along a row or column to paint many at once.</span>
        <span className="mouse-only">Click to fill, or switch to Cross to mark empty. Drag along a row or column to paint many. X switches tool · H hint · Ctrl+Z undo.</span>
      </p>
      <p className="faint" style={{ fontSize: 12.5, margin: '10px 0 0' }}>A clue dims once its line matches.</p>
    </div>
  );

  return (
    <PlayShell game="nonogram" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); setHist({ stack: [fresh()], i: 0 }); ladder.close(); }} />
  );
}
