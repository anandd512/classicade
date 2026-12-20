import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '../components/icons';
import { REGION_COLORS } from '../games/crowns/CrownsGame';
import type { Highlights } from './lessons';
import '../games/sudoku/sudoku.css';
import '../games/crowns/crowns.css';
import '../games/minesweeper/mines.css';
import '../games/kakuro/kakuro.css';
import '../games/nonogram/nonogram.css';
import { cluesOf, runsOf } from '../engine/nonogram/nonogram';

const hlClass = (hl: Highlights) => {
  const area = new Set(hl.area ?? []), ev = new Set(hl.evidence ?? []), focus = new Set(hl.focus ?? []);
  return (i: number) => (focus.has(i) ? ' h-focus' : ev.has(i) ? ' h-ev' : area.has(i) ? ' h-area' : '');
};

/** Row/column labels around a board, so "R4C7" in an explanation is easy to find. */
function Coords({ rows, cols, pad = 0, gap = 0, children }: { rows: number; cols: number; pad?: number; gap?: number; children: ReactNode }) {
  const style = { ['--r' as any]: rows, ['--c' as any]: cols, ['--pad' as any]: `${pad}px`, ['--gap' as any]: `${gap}px` } as CSSProperties;
  return (
    <div className="coords" style={style}>
      <span />
      <div className="top" aria-hidden>{Array.from({ length: cols }, (_, i) => <span key={i}>C{i + 1}</span>)}</div>
      <div className="left" aria-hidden>{Array.from({ length: rows }, (_, i) => <span key={i}>R{i + 1}</span>)}</div>
      <div>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- sudoku
export function SudokuLessonBoard(props: {
  values: number[]; cand: number[]; showCands: boolean; hl: Highlights;
  targets?: Set<string>; struck?: Set<string>; wrong?: Set<string>;
  placed?: { cell: number; digit: number; tone: 'good' | 'bad' | 'plain' } | null;
  selected?: number | null; onCell?: (c: number) => void; onCand?: (c: number, d: number) => void;
}) {
  const hc = hlClass(props.hl);
  return (
    <Coords rows={9} cols={9} pad={2.5}>
      <div className="sdk-board lesson" role="grid" aria-label="Sudoku position">
        {props.values.map((v, i) => {
          const r = Math.floor(i / 9), c = i % 9;
          const placed = props.placed?.cell === i ? props.placed : null;
          let cls = 'sdk-cell' + (v ? ' given' : '') + hc(i);
          if (c % 3 === 2 && c < 8) cls += ' br';
          if (r % 3 === 2 && r < 8) cls += ' bb';
          if (props.selected === i) cls += ' sel';
          if (placed) cls += ` placed ${placed.tone}`;
          return (
            <div key={i} className={cls} role="gridcell" onClick={() => props.onCell?.(i)} aria-label={`R${r + 1}C${c + 1}`}>
              {v ? <span className="v">{v}</span> : placed ? <span className="v">{placed.digit}</span> : props.showCands && props.cand[i] ? (
                <span className="notes">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
                    const has = props.cand[i] & (1 << d);
                    const k = `${i}:${d}`;
                    const cl = !has ? '' : props.wrong?.has(k) ? 'wrong' : props.struck?.has(k) ? 'struck' : props.targets?.has(k) ? 'target' : '';
                    return (
                      <i key={d} className={cl} onClick={has && props.onCand ? e => { e.stopPropagation(); props.onCand!(i, d); } : undefined}
                        role={has && props.onCand ? 'button' : undefined} aria-label={has ? `candidate ${d}` : undefined}>{has ? d : ''}</i>
                    );
                  })}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </Coords>
  );
}

// ---------------------------------------------------------------- crowns
export function CrownsLessonBoard(props: {
  n: number; regions: number[]; marks: number[]; hl: Highlights;
  targets?: Set<number>; wrong?: Set<number>; good?: Set<number>; onCell?: (i: number) => void;
}) {
  const { n, regions, marks } = props;
  const hc = hlClass(props.hl);
  return (
    <Coords rows={n} cols={n} pad={3}>
      <div className="crw-board lesson" style={{ ['--n' as any]: n }} role="grid" aria-label="Crowns position">
        {marks.map((m, i) => {
          const r = Math.floor(i / n), c = i % n, g = regions[i];
          let cls = 'crw-cell' + hc(i);
          if (c < n - 1 && regions[i + 1] !== g) cls += ' br';
          if (r < n - 1 && regions[i + n] !== g) cls += ' bb';
          if (props.wrong?.has(i)) cls += ' wrong';
          if (props.targets?.has(i)) cls += ' target';
          return (
            <div key={i} className={cls} style={{ background: REGION_COLORS[g] }} onClick={() => props.onCell?.(i)} role="gridcell" aria-label={`R${r + 1}C${c + 1}`}>
              {m === 2 ? <Icon.Crown className={'crown' + (props.good?.has(i) ? ' good' : '')} /> : m === 1 ? <span className="cross">✕</span> : props.targets?.has(i) ? <span className="cross tgt">✕</span> : null}
            </div>
          );
        })}
      </div>
    </Coords>
  );
}

// ---------------------------------------------------------------- minesweeper
export function MinesLessonBoard(props: {
  w: number; h: number; nums: Int8Array; open: number[]; flags: number[]; hl: Highlights;
  safeTargets?: Set<number>; mineTargets?: Set<number>; wrong?: Set<number>;
  onCell?: (i: number, flag: boolean) => void;
}) {
  const { w, h, nums, open, flags } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cell = Math.max(20, Math.min(36, Math.floor((avail - 40 - 2 * (w - 1)) / w)));
  const hc = hlClass(props.hl);
  const press = useRef<{ i: number; t: ReturnType<typeof setTimeout>; long: boolean } | null>(null);
  return (
    <div ref={ref} className="ms-wrap lesson">
      <Coords rows={h} cols={w} pad={8} gap={2}>
        <div className="ms-board" style={{ gridTemplateColumns: `repeat(${w}, ${cell}px)`, ['--cell' as any]: `${cell}px` }} onContextMenu={e => e.preventDefault()}>
          {Array.from({ length: w * h }, (_, i) => {
            const isOpen = !!open[i];
            let cls = 'ms-cell' + (isOpen ? ' open' : '') + hc(i);
            if (props.safeTargets?.has(i)) cls += ' tgt-safe';
            if (props.mineTargets?.has(i)) cls += ' tgt-mine';
            if (props.wrong?.has(i)) cls += ' wrong';
            return (
              <button key={i} className={cls} aria-label={rcLabel(w, i)}
                onPointerDown={e => {
                  if (e.button === 2) return;
                  const t = setTimeout(() => { if (press.current) { press.current.long = true; props.onCell?.(i, true); } }, 380);
                  press.current = { i, t, long: false };
                }}
                onPointerUp={e => {
                  const p = press.current; press.current = null;
                  if (!p) return;
                  clearTimeout(p.t);
                  if (!p.long && p.i === i) props.onCell?.(i, e.button === 2);
                }}
                onPointerLeave={() => { if (press.current?.i === i) { clearTimeout(press.current.t); press.current = null; } }}
                onContextMenu={e => { e.preventDefault(); if (e.nativeEvent instanceof MouseEvent && (e.nativeEvent as PointerEvent).pointerType !== 'touch') props.onCell?.(i, true); }}>
                {isOpen && nums[i] > 0 ? <b className={`n${nums[i]}`}>{nums[i]}</b> : !isOpen && flags[i] ? <Icon.Flag /> : null}
              </button>
            );
          })}
        </div>
      </Coords>
    </div>
  );
}
const rcLabel = (w: number, i: number) => `R${Math.floor(i / w) + 1}C${(i % w) + 1}`;

// ---------------------------------------------------------------- kakuro
export function KakuroLessonBoard(props: {
  w: number; h: number; grid: string; across: Record<number, number>; down: Record<number, number>;
  values: number[]; cand: number[]; showCands: boolean; hl: Highlights;
  targets?: Set<string>; struck?: Set<string>; wrong?: Set<string>;
  placed?: { cell: number; digit: number; tone: 'good' | 'bad' | 'plain' } | null;
  selected?: number | null; onCell?: (c: number) => void; onCand?: (c: number, d: number) => void;
}) {
  const { w, h, grid } = props;
  const hc = hlClass(props.hl);
  return (
    <Coords rows={h} cols={w} pad={2.5} gap={1}>
      <div className="kk-board lesson" style={{ ['--w' as any]: w, ['--h' as any]: h }} role="grid" aria-label="Kakuro position">
        {Array.from(grid, (ch, i) => {
          if (ch === '#') {
            const a = props.across[i], d = props.down[i];
            return (
              <div key={i} className={'kk-cell block' + (a || d ? ' clue' : '')}>
                {a ? <span className="kk-clue a">{a}</span> : null}
                {d ? <span className="kk-clue d">{d}</span> : null}
              </div>
            );
          }
          const v = props.values[i];
          const placed = props.placed?.cell === i ? props.placed : null;
          let cls = 'kk-cell white sdk-cell' + hc(i);
          if (props.selected === i) cls += ' sel';
          if (placed) cls += ` placed ${placed.tone}`;
          return (
            <div key={i} className={cls} role="gridcell" onClick={() => props.onCell?.(i)} aria-label={`R${Math.floor(i / w) + 1}C${(i % w) + 1}`}>
              {v ? <span className="v">{v}</span> : placed ? <span className="v">{placed.digit}</span> : props.showCands && props.cand[i] ? (
                <span className="notes">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
                    const has = props.cand[i] & (1 << d);
                    const k = `${i}:${d}`;
                    const cl = !has ? '' : props.wrong?.has(k) ? 'wrong' : props.struck?.has(k) ? 'struck' : props.targets?.has(k) ? 'target' : '';
                    return (
                      <i key={d} className={cl} onClick={has && props.onCand ? e => { e.stopPropagation(); props.onCand!(i, d); } : undefined}
                        role={has && props.onCand ? 'button' : undefined} aria-label={has ? `candidate ${d}` : undefined}>{has ? d : ''}</i>
                    );
                  })}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </Coords>
  );
}

// ---------------------------------------------------------------- nonogram
export function NonogramLessonBoard(props: {
  w: number; h: number; solution: string; cells: number[]; hl: Highlights;
  fillTargets?: Set<number>; crossTargets?: Set<number>; wrong?: Set<number>; onCell?: (i: number) => void;
}) {
  const { w, h, cells } = props;
  const clues = cluesOf({ w, h, solution: props.solution });
  const ref = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(500);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const maxRow = Math.max(...clues.rows.map(r => Math.max(1, r.length)));
  const cell = Math.max(13, Math.min(32, Math.floor((avail - 8) / (w + maxRow * 0.62))));
  const hc = hlClass(props.hl);
  const area = new Set(props.hl.area ?? []);
  const lineHit = (cellsOfLine: number[]) => cellsOfLine.some(c => area.has(c)) && cellsOfLine.every(c => area.has(c));
  return (
    <div ref={ref} className="ng-wrap">
      <div className="ng" style={{ ['--cell' as any]: `${cell}px`, ['--clue' as any]: `${Math.max(9.5, Math.min(14, cell * 0.5))}px`, ['--w' as any]: w, ['--h' as any]: h }}>
        <div className="ng-corner" />
        <div className="ng-cols" aria-hidden>
          {clues.cols.map((cl, c) => {
            const line = Array.from({ length: h }, (_, r) => r * w + c);
            const done = cl.length && runsOf(line.map(i => cells[i] === 1)).join() === cl.join();
            return <div key={c} className={'ng-col' + (done ? ' done' : '') + (lineHit(line) ? ' on' : '')}>{(cl.length ? cl : [0]).map((n, k) => <span key={k}>{n}</span>)}</div>;
          })}
        </div>
        <div className="ng-rows" aria-hidden>
          {clues.rows.map((cl, r) => {
            const line = Array.from({ length: w }, (_, c) => r * w + c);
            const done = cl.length && runsOf(line.map(i => cells[i] === 1)).join() === cl.join();
            return <div key={r} className={'ng-row' + (done ? ' done' : '') + (lineHit(line) ? ' on' : '')}>{(cl.length ? cl : [0]).map((n, k) => <span key={k}>{n}</span>)}</div>;
          })}
        </div>
        <div className="ng-board lesson" role="grid" aria-label="Nonogram position">
          {cells.map((m, i) => {
            const r = Math.floor(i / w), c = i % w;
            let cls = 'ng-cell' + hc(i);
            if (m === 1) cls += ' fill'; else if (m === 2) cls += ' cross';
            if (props.fillTargets?.has(i)) cls += ' tgt-fill';
            if (props.crossTargets?.has(i)) cls += ' tgt-cross';
            if (props.wrong?.has(i)) cls += ' wrong';
            if (c % 5 === 4 && c < w - 1) cls += ' br5';
            if (r % 5 === 4 && r < h - 1) cls += ' bb5';
            return <div key={i} className={cls} role="gridcell" onClick={() => props.onCell?.(i)} aria-label={`Row ${r + 1} column ${c + 1}`} />;
          })}
        </div>
      </div>
    </div>
  );
}
