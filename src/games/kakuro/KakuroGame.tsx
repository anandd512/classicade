import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { COMBOS, initKState, kakuroGeometry, kakuroHint, type KakuroMove, type KakuroPuzzle } from '../../engine/kakuro/kakuro';
import { digitsOf } from '../../engine/sudoku/sudoku';
import { PlayShell, hintClasses, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import { useSettings, type Mode } from '../../lib/store';
import '../sudoku/sudoku.css';
import './kakuro.css';

interface S { values: number[]; notes: number[] }

export default function KakuroGame({ entry, mode, dailyKey }: { entry: BankEntry<KakuroPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const { w, h } = p;
  const geo = useMemo(() => kakuroGeometry(p), [p]);
  const whites = geo.whites;
  const session = usePlaySession<S>({ game: 'kakuro', mode, entry, dailyKey });
  const settings = useSettings();
  const showMistakes = settings.showMistakes && mode === 'classic';
  const fresh = (): S => ({ values: new Array(w * h).fill(0), notes: new Array(w * h).fill(0) });
  const [hist, setHist] = useState<{ stack: S[]; i: number }>(() => ({ stack: [session.saved ?? fresh()], i: 0 }));
  const cur = hist.stack[hist.i];
  const [sel, setSel] = useState<number>(whites[0]);
  const [notesMode, setNotesMode] = useState(false);

  const commit = useCallback((next: S) => {
    setHist(hh => ({ stack: [...hh.stack.slice(0, hh.i + 1), next].slice(-300), i: Math.min(hh.i + 1, 299) }));
    session.track(next);
    if (whites.every(c => next.values[c] === +p.solution[c])) session.complete();
  }, [session, whites, p]);

  const ladder = useHintLadder<KakuroMove>(
    () => kakuroHint(p, cur.values),
    m => { setSel(m.cell); place(m.cell, m.digit, true); },
    session.addHint,
    session.hintsAllowed,
  );

  function place(cell: number, d: number, fromHint = false) {
    if (p.grid[cell] !== '.' || session.result) return;
    const values = cur.values.slice(), notes = cur.notes.slice();
    if (d === 0 || values[cell] === d) values[cell] = 0;
    else {
      values[cell] = d; notes[cell] = 0;
      for (const r of geo.cellRuns.get(cell)!) for (const x of geo.runs[r].cells) notes[x] &= ~(1 << d);
      if (!fromHint && d !== +p.solution[cell]) session.addMistake();
    }
    ladder.close();
    commit({ values, notes });
  }
  function toggleNote(cell: number, d: number) {
    if (p.grid[cell] !== '.' || cur.values[cell]) return;
    const notes = cur.notes.slice();
    notes[cell] ^= 1 << d;
    ladder.close();
    commit({ values: cur.values, notes });
  }
  const input = (d: number) => (notesMode && d ? toggleNote(sel, d) : place(sel, d));
  const undo = () => setHist(hh => ({ ...hh, i: Math.max(0, hh.i - 1) }));
  const autoNotes = () => { ladder.close(); commit({ values: cur.values, notes: initKState(p, cur.values, true).cand }); };
  useEffect(() => { session.track(cur); }, [hist.i]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Arrow keys jump to the next white cell in that direction. */
  const step = (dr: number, dc: number) => setSel(s => {
    let r = Math.floor(s / w), c = s % w;
    for (let k = 0; k < Math.max(w, h); k++) {
      r = (r + dr + h) % h; c = (c + dc + w) % w;
      if (p.grid[r * w + c] === '.') return r * w + c;
    }
    return s;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (session.paused || session.result) return;
      const k = e.key;
      if (/^[1-9]$/.test(k)) { (e.shiftKey || notesMode ? toggleNote : place)(sel, +k); e.preventDefault(); return; }
      if (k === 'Backspace' || k === 'Delete' || k === '0') { place(sel, 0); return; }
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { undo(); e.preventDefault(); return; }
      if (k === 'n' || k === 'N') { setNotesMode(m => !m); return; }
      if (k === 'h' || k === 'H') { ladder.open(); return; }
      const mv: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (k in mv) { e.preventDefault(); step(...mv[k]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Rule checks: repeated digits in a run, and runs whose digits can no longer hit their sum.
  const { bad, badClues } = useMemo(() => {
    const bad = new Set<number>(), badClues = new Set<string>();
    for (const run of geo.runs) {
      const seen = new Map<number, number>();
      let sum = 0, filled = 0;
      for (const c of run.cells) {
        const v = cur.values[c];
        if (!v) continue;
        sum += v; filled++;
        if (seen.has(v)) { bad.add(c); bad.add(seen.get(v)!); } else seen.set(v, c);
      }
      if (sum > run.sum || (filled === run.cells.length && sum !== run.sum)) badClues.add(`${run.clue}:${run.dir}`);
    }
    if (showMistakes) for (const c of whites) if (cur.values[c] && cur.values[c] !== +p.solution[c]) bad.add(c);
    return { bad, badClues };
  }, [cur, geo, showMistakes, whites, p]);

  const selRuns = geo.cellRuns.get(sel)?.map(r => geo.runs[r]) ?? [];
  const peerSet = useMemo(() => new Set(settings.highlightPeers ? selRuns.flatMap(r => r.cells) : []), [sel, settings.highlightPeers]); // eslint-disable-line react-hooks/exhaustive-deps
  const selVal = cur.values[sel] ?? 0;
  const hc = hintClasses(ladder);

  const board = (
    <div className="kk-board" style={{ ['--w' as any]: w, ['--h' as any]: h }} role="grid" aria-label="Kakuro board">
      {Array.from(p.grid, (ch, i) => {
        const r = Math.floor(i / w), c = i % w;
        if (ch === '#') {
          const a = p.across[i], d = p.down[i];
          return (
            <div key={i} className={'kk-cell block' + (a || d ? ' clue' : '')} aria-label={a || d ? `Clue: ${a ? `across ${a}` : ''} ${d ? `down ${d}` : ''}` : undefined}>
              {a ? <span className={'kk-clue a' + (badClues.has(`${i}:across`) ? ' bad' : '')}>{a}</span> : null}
              {d ? <span className={'kk-clue d' + (badClues.has(`${i}:down`) ? ' bad' : '')}>{d}</span> : null}
            </div>
          );
        }
        const v = cur.values[i];
        let cls = 'kk-cell white sdk-cell';
        if (i === sel) cls += ' sel'; else if (selVal && v === selVal && peerSet.has(i)) cls += ' same'; else if (peerSet.has(i)) cls += ' peer';
        if (bad.has(i)) cls += ' bad';
        cls += hc(i);
        return (
          <button key={i} className={cls} onClick={() => setSel(i)} aria-label={`Row ${r + 1} column ${c + 1}${v ? `, ${v}` : ', empty'}`}>
            {v ? <span className="v">{v}</span> : cur.notes[i] ? (
              <span className="notes">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <i key={d}>{cur.notes[i] & (1 << d) ? d : ''}</i>)}</span>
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
        <button className={'tool' + (notesMode ? ' on' : '')} onClick={() => setNotesMode(m => !m)} aria-pressed={notesMode}><Icon.Pencil /><span>Notes {notesMode ? 'on' : 'off'}</span></button>
        {session.hintsAllowed && <button className="tool hint" onClick={ladder.open}><Icon.Bulb /><span>Hint</span></button>}
      </div>
      <div className="sdk-pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <button key={d} className="key" onClick={() => input(d)}><b>{d}</b></button>)}
      </div>
    </div>
  );

  // Combination helper: every set of digits that can make each run's sum.
  const side = (
    <div className="card panel">
      <h4>Combinations</h4>
      {selRuns.map(run => {
        let placed = 0;
        for (const x of run.cells) if (cur.values[x]) placed |= 1 << cur.values[x];
        const combos = COMBOS[run.cells.length][run.sum] ?? [];
        return (
          <div key={run.id} className="kk-combos">
            <div className="faint" style={{ fontSize: 12.5 }}>{run.dir === 'across' ? 'Across' : 'Down'}: {run.sum} in {run.cells.length}</div>
            <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
              {combos.map(m => <span key={m} className={'chip' + ((m & placed) !== placed ? ' dim' : '')}>{digitsOf(m).join('')}</span>)}
            </div>
          </div>
        );
      })}
      <button className="btn sm" onClick={autoNotes} style={{ width: '100%', marginTop: 12 }}><Icon.Pencil /> Fill all candidates</button>
      <p className="faint mouse-only" style={{ fontSize: 12, margin: '10px 0 0' }}>Keys: 1–9 place · Shift+digit note · N notes · H hint · arrows move · Ctrl+Z undo</p>
    </div>
  );

  return (
    <PlayShell game="kakuro" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); setHist({ stack: [fresh()], i: 0 }); ladder.close(); }} />
  );
}
