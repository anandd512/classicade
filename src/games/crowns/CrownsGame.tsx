import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { COLOR_NAMES, crownsHint, decodeRegions, geometry, type CrownsMove, type CrownsPuzzle } from '../../engine/crowns/crowns';
import { PlayShell, hintClasses, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import { setSetting, useSettings, type Mode } from '../../lib/store';
import './crowns.css';

export interface CrownsP { n: number; regions: string; solution: number[] }
interface S { marks: number[] } // 0 empty · 1 cross · 2 crown

/** Region colours, in the same order as COLOR_NAMES (the hint text names regions by colour).
 * Clear, saturated mid-tones: distinct from each other, vivid on dark, not garish on light,
 * and dark crowns/crosses stay readable on every one of them. */
export const REGION_COLORS = ['#b197fc', '#ffa94d', '#74c0fc', '#69db7c', '#c9ced6', '#ff8787', '#ffd43b', '#38d9a9', '#f783ac', '#d9a66b', '#e599f7', '#c0eb75'];

export default function CrownsGame({ entry, mode, dailyKey }: { entry: BankEntry<CrownsP>; mode: Mode; dailyKey?: string }) {
  const p: CrownsPuzzle = useMemo(() => ({ n: entry.puzzle.n, regions: decodeRegions(entry.puzzle.regions), solution: entry.puzzle.solution }), [entry]);
  const { n } = p;
  const geo = useMemo(() => geometry(n, p.regions), [p, n]);
  const session = usePlaySession<S>({ game: 'crowns', mode, entry, dailyKey });
  const settings = useSettings();
  const fresh = (): S => ({ marks: new Array(n * n).fill(0) });
  const [hist, setHist] = useState<{ stack: S[]; i: number }>(() => ({ stack: [session.saved ?? fresh()], i: 0 }));
  const cur = hist.stack[hist.i];
  const [preview, setPreview] = useState<number[] | null>(null);
  const marks = preview ?? cur.marks;

  const conflicts = useMemo(() => {
    const bad = new Set<number>();
    const crowns = cur.marks.flatMap((m, i) => (m === 2 ? [i] : []));
    for (const a of crowns) for (const b of crowns) if (a < b && geo.zone[a].includes(b)) { bad.add(a); bad.add(b); }
    return bad;
  }, [cur, geo]);

  const commit = useCallback((next: S) => {
    setHist(h => ({ stack: [...h.stack.slice(0, h.i + 1), next].slice(-300), i: Math.min(h.i + 1, 299) }));
    session.track(next);
    const won = p.solution.every((c, r) => next.marks[r * n + c] === 2) && next.marks.filter(m => m === 2).length === n;
    if (won) session.complete();
  }, [session, p, n]);

  const ladder = useHintLadder<CrownsMove>(
    () => crownsHint(p, cur.marks),
    m => {
      const marks = cur.marks.slice();
      for (const i of m.clear ?? []) marks[i] = 0;
      for (const i of m.cross) if (marks[i] !== 2) marks[i] = 1;
      if (m.crown !== undefined) marks[m.crown] = 2;
      commit({ marks });
    },
    session.addHint,
    session.hintsAllowed,
  );

  const setCell = (i: number, v: number) => {
    if (session.result) return;
    const next = cur.marks.slice();
    next[i] = v;
    if (v === 2 && geo.zone[i].some(z => next[z] === 2)) session.addMistake();
    ladder.close();
    commit({ marks: next });
  };

  // ------------------------------------------------ tap to cycle, drag to paint crosses
  const drag = useRef<{ start: number; moved: boolean; paint: number | null; work: number[] } | null>(null);
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const v = el?.closest<HTMLElement>('[data-i]')?.dataset.i;
    return v === undefined ? -1 : +v;
  };
  const onDown = (e: React.PointerEvent) => {
    if (session.result || session.paused) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const m = cur.marks[i];
    drag.current = { start: i, moved: false, paint: m === 0 ? 1 : m === 1 ? 0 : null, work: cur.marks.slice() };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.paint === null) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || (i === d.start && !d.moved)) return;
    d.moved = true;
    for (const j of [d.start, i]) if (d.work[j] !== 2) d.work[j] = d.paint;
    setPreview(d.work.slice());
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) { setPreview(null); ladder.close(); commit({ marks: d.work }); return; }
    const m = cur.marks[d.start];
    setCell(d.start, m === 0 ? 1 : m === 1 ? 2 : 0);
  };

  const undo = () => setHist(h => ({ ...h, i: Math.max(0, h.i - 1) }));
  useEffect(() => { session.track(cur); }, [hist.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { undo(); e.preventDefault(); }
      if (e.key === 'h' || e.key === 'H') ladder.open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const implied = useMemo(() => {
    const s = new Set<number>();
    if (settings.autoCross) marks.forEach((m, i) => { if (m === 2) geo.zone[i].forEach(z => s.add(z)); });
    return s;
  }, [marks, geo, settings.autoCross]);

  const hc = hintClasses(ladder);
  const crownsPlaced = cur.marks.filter(m => m === 2).length;

  const board = (
    <div className="crw-board" style={{ ['--n' as any]: n }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; setPreview(null); }}
      role="grid" aria-label="Crowns board" onContextMenu={e => e.preventDefault()}>
      {marks.map((m, i) => {
        const r = Math.floor(i / n), c = i % n, g = p.regions[i];
        let cls = 'crw-cell';
        if (c < n - 1 && p.regions[i + 1] !== g) cls += ' br';
        if (r < n - 1 && p.regions[i + n] !== g) cls += ' bb';
        if (conflicts.has(i)) cls += ' bad';
        cls += hc(i);
        return (
          <div key={i} data-i={i} data-r={g} className={cls} style={{ background: REGION_COLORS[g] }} role="gridcell"
            aria-label={`Row ${r + 1} column ${c + 1}, ${COLOR_NAMES[g]} region, ${m === 2 ? 'crown' : m === 1 ? 'crossed' : 'empty'}`}>
            {m === 2 ? <Icon.Crown className="crown" /> : m === 1 ? <Icon.Cross className="cross" /> : implied.has(i) ? <Icon.Cross className="cross auto" /> : null}
          </div>
        );
      })}
    </div>
  );

  const controls = (
    <div className="crw-controls">
      <div className="crw-progress">
        {Array.from({ length: n }, (_, i) => <i key={i} className={i < crownsPlaced ? 'on' : ''} />)}
      </div>
      <div className="sdk-tools" style={{ gridTemplateColumns: `repeat(${session.hintsAllowed ? 3 : 2}, 1fr)` }}>
        <button className="tool" onClick={undo} disabled={hist.i === 0}><Icon.Undo /><span>Undo</span></button>
        <button className="tool" onClick={() => { ladder.close(); commit({ marks: cur.marks.map(m => (m === 1 ? 0 : m)) }); }}><Icon.Eraser /><span>Clear marks</span></button>
        {session.hintsAllowed && <button className="tool hint" onClick={ladder.open}><Icon.Bulb /><span>Hint</span></button>}
      </div>
    </div>
  );

  const side = (
    <div className="card panel">
      <h4>How to play</h4>
      <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>Tap once to mark a cell empty, twice for a crown. Drag across cells to mark many at once.</p>
      <div className="toggle">
        <span>Auto-mark around crowns</span>
        <button className={'switch' + (settings.autoCross ? ' on' : '')} onClick={() => setSetting('autoCross', !settings.autoCross)} aria-pressed={settings.autoCross} aria-label="Auto cross" />
      </div>
    </div>
  );

  return (
    <PlayShell game="crowns" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); setHist({ stack: [fresh()], i: 0 }); ladder.close(); }} />
  );
}
