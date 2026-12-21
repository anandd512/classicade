import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { PEERS, UNITS, initState, parseGrid, sudokuHint, type SudokuMove } from '../../engine/sudoku/sudoku';
import { PlayShell, hintClasses, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import { useSettings, type Mode } from '../../lib/store';
import './sudoku.css';

export interface SudokuP { givens: string; solution: string }
interface S { values: number[]; notes: number[] }

export default function SudokuGame({ entry, mode, dailyKey }: { entry: BankEntry<SudokuP>; mode: Mode; dailyKey?: string }) {
  const givens = useMemo(() => parseGrid(entry.puzzle.givens), [entry]);
  const solution = useMemo(() => parseGrid(entry.puzzle.solution), [entry]);
  const session = usePlaySession<S>({ game: 'sudoku', mode, entry, dailyKey });
  const settings = useSettings();
  const showMistakes = settings.showMistakes && mode === 'classic';

  const fresh = (): S => ({ values: givens.slice(), notes: new Array(81).fill(0) });
  const [hist, setHist] = useState<{ stack: S[]; i: number }>(() => ({ stack: [session.saved ?? fresh()], i: 0 }));
  const cur = hist.stack[hist.i];
  const [sel, setSelOne] = useState<number>(() => givens.findIndex(v => !v));
  // Extra cells for multi-select notes: drag across cells, or Ctrl/Shift-click to add.
  const [multi, setMulti] = useState<number[]>([]);
  const setSel = (i: number | ((s: number) => number)) => { setMulti([]); setSelOne(i as number); };
  const dragging = useRef(false);
  const [notesMode, setNotesMode] = useState(false);

  const commit = useCallback((next: S) => {
    setHist(h => ({ stack: [...h.stack.slice(0, h.i + 1), next].slice(-300), i: Math.min(h.i + 1, 299) }));
    session.track(next);
    if (next.values.every((v, i) => v === solution[i])) session.complete();
  }, [session, solution]);

  const ladder = useHintLadder<SudokuMove>(
    () => sudokuHint(cur.values, solution),
    m => { setSel(m.cell); place(m.cell, m.digit, true); },
    session.addHint,
    session.hintsAllowed,
  );

  function place(cell: number, d: number, fromHint = false) {
    if (givens[cell] || session.result) return;
    const values = cur.values.slice(), notes = cur.notes.slice();
    if (d === 0 || values[cell] === d) { values[cell] = 0; }
    else {
      values[cell] = d; notes[cell] = 0;
      for (const p of PEERS[cell]) notes[p] &= ~(1 << d);
      if (!fromHint && d !== solution[cell]) session.addMistake();
    }
    ladder.close();
    commit({ values, notes });
  }

  /** Toggles a candidate in the selected cell, or in every selected cell at once. */
  function toggleNote(cell: number, d: number) {
    const targets = [...new Set([cell, ...multi])].filter(c => c >= 0 && !givens[c] && !cur.values[c]);
    if (!targets.length) return;
    const notes = cur.notes.slice();
    const allHave = targets.every(c => notes[c] & (1 << d));
    for (const c of targets) notes[c] = allHave ? notes[c] & ~(1 << d) : notes[c] | (1 << d);
    ladder.close();
    commit({ values: cur.values, notes });
  }
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-i]');
    return el ? Number(el.dataset.i) : -1;
  };
  const onCellDown = (e: React.PointerEvent, i: number) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault();
      setMulti(m => (m.includes(i) ? m.filter(x => x !== i) : i === sel ? m : [...m, i]));
      return;
    }
    dragging.current = true;
    setSel(i);
  };
  const onBoardMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i >= 0 && i !== sel && !multi.includes(i)) setMulti(m => [...m, i]);
  };
  useEffect(() => { const up = () => { dragging.current = false; }; window.addEventListener('pointerup', up); return () => window.removeEventListener('pointerup', up); }, []);

  const input = (d: number) => {
    if (sel < 0) return;
    if (notesMode && d) toggleNote(sel, d); else place(sel, d);
  };

  const autoNotes = () => {
    const st = initState(cur.values);
    ladder.close();
    commit({ values: cur.values, notes: st.cand.map(m => m) });
  };

  const undo = () => setHist(h => ({ ...h, i: Math.max(0, h.i - 1) }));
  const redo = () => setHist(h => ({ ...h, i: Math.min(h.stack.length - 1, h.i + 1) }));
  useEffect(() => { session.track(cur); }, [hist.i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (session.paused || session.result) return;
      const k = e.key;
      if (/^[1-9]$/.test(k)) { (e.shiftKey ? toggleNote : notesMode ? toggleNote : place)(sel, +k); e.preventDefault(); return; }
      if (k === 'Backspace' || k === 'Delete' || k === '0') { place(sel, 0); return; }
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); return; }
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'y') { redo(); e.preventDefault(); return; }
      if (k === 'n' || k === 'N') { setNotesMode(m => !m); return; }
      if (k === 'h' || k === 'H') { ladder.open(); return; }
      const mv: Record<string, number> = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
      if (k in mv) {
        e.preventDefault();
        setSel(s => {
          const r = Math.floor(s / 9), c = s % 9;
          if (k === 'ArrowUp') return ((r + 8) % 9) * 9 + c;
          if (k === 'ArrowDown') return ((r + 1) % 9) * 9 + c;
          if (k === 'ArrowLeft') return r * 9 + ((c + 8) % 9);
          return r * 9 + ((c + 1) % 9);
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Conflicts are rule violations (always visible). Wrong-vs-solution only when the setting allows.
  const conflicts = useMemo(() => {
    const bad = new Set<number>();
    for (const u of UNITS) {
      const seen = new Map<number, number>();
      for (const c of u) { const v = cur.values[c]; if (!v) continue; if (seen.has(v)) { bad.add(c); bad.add(seen.get(v)!); } else seen.set(v, c); }
    }
    return bad;
  }, [cur]);
  const counts = useMemo(() => { const n = new Array(10).fill(0); cur.values.forEach(v => n[v]++); return n; }, [cur]);
  const selVal = sel >= 0 ? cur.values[sel] : 0;
  const peerSet = useMemo(() => new Set(sel >= 0 && settings.highlightPeers ? PEERS[sel] : []), [sel, settings.highlightPeers]);
  const hc = hintClasses(ladder);

  const board = (
    <div className="sdk-board" role="grid" aria-label="Sudoku board" onPointerMove={onBoardMove}>
      {cur.values.map((v, i) => {
        const given = !!givens[i];
        const wrong = !given && v && showMistakes && v !== solution[i];
        let cls = 'sdk-cell';
        if (given) cls += ' given';
        if (i === sel) cls += ' sel';
        else if (multi.includes(i)) cls += ' multi';
        else if (selVal && v === selVal) cls += ' same';
        else if (peerSet.has(i)) cls += ' peer';
        if (conflicts.has(i) || wrong) cls += ' bad';
        const r = Math.floor(i / 9), c = i % 9;
        if (c % 3 === 2 && c < 8) cls += ' br';
        if (r % 3 === 2 && r < 8) cls += ' bb';
        cls += hc(i);
        return (
          <button key={i} data-i={i} className={cls} onPointerDown={e => onCellDown(e, i)} onClick={e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !multi.length) setSel(i); }}
            aria-selected={i === sel || multi.includes(i)} aria-label={`Row ${r + 1} column ${c + 1}${given ? ', given' : ''}${v ? `, ${v}` : cur.notes[i] ? `, notes ${[1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => cur.notes[i] & (1 << d)).join(' ')}` : ', empty'}`}>
            {v ? <span className="v">{v}</span> : cur.notes[i] ? (
              <span className="notes">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <i key={d} className={selVal === d && cur.notes[i] & (1 << d) ? 'hl' : ''}>{cur.notes[i] & (1 << d) ? d : ''}</i>)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const controls = (
    <div className="sdk-controls">
      <div className="sdk-tools" style={session.hintsAllowed ? undefined : { gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <button className="tool" onClick={undo} disabled={hist.i === 0}><Icon.Undo /><span>Undo</span></button>
        <button className="tool" onClick={() => place(sel, 0)}><Icon.Eraser /><span>Erase</span></button>
        <button className={'tool' + (notesMode ? ' on' : '')} onClick={() => setNotesMode(m => !m)} aria-pressed={notesMode}>
          <Icon.Pencil /><span>Notes {notesMode ? 'on' : 'off'}</span>
        </button>
        {session.hintsAllowed && <button className="tool hint" onClick={ladder.open}><Icon.Bulb /><span>Hint</span></button>}
      </div>
      <div className="sdk-pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => (
          <button key={d} className={'key' + (counts[d] >= 9 ? ' done' : '')} onClick={() => input(d)}>
            <b>{d}</b><small>{Math.max(0, 9 - counts[d])}</small>
          </button>
        ))}
      </div>
    </div>
  );

  const side = (
    <div className="card panel desktop-only">
      <h4>Tools</h4>
      <button className="btn sm" onClick={autoNotes} style={{ width: '100%' }}><Icon.Pencil /> Fill all candidates</button>
      <p className="faint mouse-only" style={{ fontSize: 12, margin: '10px 0 0' }}>
        Keys: 1–9 place · Shift+digit note · N notes · H hint · arrows move · Ctrl+Z undo. Drag or Ctrl-click to note several cells at once.
      </p>
    </div>
  );

  return (
    <PlayShell game="sudoku" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      menu={[{ label: 'Fill all candidates', icon: <Icon.Pencil />, onClick: autoNotes }]}
      onRestart={() => { session.restart(); setHist({ stack: [fresh()], i: 0 }); ladder.close(); }} />
  );
}
