import { useEffect, useMemo, useRef, useState } from 'react';
import { readable } from '../lib/format';
import { Icon } from '../components/icons';
import { decodeRegions } from '../engine/crowns/crowns';
import type { CourseGame, Lesson } from '../lib/course';
import { CrownsLessonBoard, KakuroLessonBoard, MinesLessonBoard, NonogramLessonBoard, SudokuLessonBoard } from './boards';
import { frameDuration, framesFor, isCrownsLastCell, isKakuroPlacement, isSudokuSingle, kakuroValues, minesNumbers, type CrownsPos, type Frame, type KakuroPos, type MinesPos, type NonogramPos, type Position, type SudokuPos } from './lessons';

const digits = (s: string) => Array.from(s, Number);

/** Renders any lesson position, optionally showing a demonstration frame's state. */
function PositionView({ game, lesson, pos, frame }: { game: CourseGame; lesson: Lesson; pos: Position; frame: Frame }) {
  if (game === 'kakuro') {
    const p = pos as KakuroPos;
    const elims = new Set((p.step.elims ?? []).map(([c, d]) => `${c}:${d}`));
    return (
      <KakuroLessonBoard w={p.w} h={p.h} grid={p.grid} across={p.across} down={p.down} values={kakuroValues(p)} cand={p.cand}
        showCands={lesson.task === 'eliminate'} hl={frame.hl} targets={frame.targets ? elims : undefined} struck={frame.applied ? elims : undefined}
        placed={frame.applied && p.step.place ? { cell: p.step.place[0], digit: p.step.place[1], tone: 'good' } : null} />
    );
  }
  if (game === 'nonogram') {
    const p = pos as NonogramPos;
    const cells = digits(p.cells);
    if (frame.applied) for (const [c, v] of p.step.set) cells[c] = v;
    const fills = new Set(p.step.set.filter(x => x[1] === 1).map(x => x[0])), crosses = new Set(p.step.set.filter(x => x[1] === 2).map(x => x[0]));
    return <NonogramLessonBoard w={p.w} h={p.h} solution={p.solution} cells={cells} hl={frame.hl}
      fillTargets={frame.targets ? fills : undefined} crossTargets={frame.targets ? crosses : undefined} />;
  }
  if (game === 'sudoku') {
    const p = pos as SudokuPos;
    const elims = new Set((p.step.elims ?? []).map(([c, d]) => `${c}:${d}`));
    return (
      <SudokuLessonBoard values={digits(p.values)} cand={p.cand} showCands={lesson.level >= 3} hl={frame.hl}
        targets={frame.targets ? elims : undefined} struck={frame.applied ? elims : undefined}
        placed={frame.applied && p.step.place ? { cell: p.step.place[0], digit: p.step.place[1], tone: 'good' } : null} />
    );
  }
  if (game === 'crowns') {
    const p = pos as CrownsPos;
    const marks = digits(p.marks);
    if (frame.applied) { for (const i of p.step.elims ?? []) marks[i] = 1; if (p.step.place !== undefined) marks[p.step.place] = 2; }
    return <CrownsLessonBoard n={p.n} regions={decodeRegions(p.regions)} marks={marks} hl={frame.hl} targets={frame.targets ? new Set(p.step.elims) : undefined}
      good={frame.applied && p.step.place !== undefined ? new Set([p.step.place]) : undefined} />;
  }
  const p = pos as MinesPos;
  const open = digits(p.open), flags = digits(p.flags);
  if (frame.applied) { for (const i of p.step.safe) open[i] = 1; for (const i of p.step.mines) flags[i] = 1; }
  return <MinesLessonBoard w={p.w} h={p.h} nums={minesNumbers(p)} open={open} flags={flags} hl={frame.hl}
    safeTargets={frame.targets ? new Set(p.step.safe) : undefined} mineTargets={frame.targets ? new Set(p.step.mines) : undefined} />;
}

// ================================================================ demonstration player
export function LessonPlayer({ game, lesson, demos, onWatched }: { game: CourseGame; lesson: Lesson; demos: Position[]; onWatched: () => void }) {
  const [ex, setEx] = useState(0);
  const pos = demos[ex];
  const frames = useMemo(() => framesFor(game, lesson, pos), [game, lesson, pos]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const fill = useRef<HTMLElement | null>(null);
  const elapsed = useRef(0);
  const watched = useRef(false);

  useEffect(() => { setI(0); elapsed.current = 0; setPlaying(true); }, [ex]);
  useEffect(() => {
    if (!playing) return;
    const dur = frameDuration(frames[i]) / speed;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      elapsed.current += now - last; last = now;
      const p = Math.min(1, elapsed.current / dur);
      if (fill.current) fill.current.style.width = `${p * 100}%`;
      if (p >= 1) {
        elapsed.current = 0;
        if (i < frames.length - 1) setI(i + 1);
        else { setPlaying(false); if (!watched.current) { watched.current = true; onWatched(); } }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, i, speed, frames, onWatched]);

  const go = (k: number) => { elapsed.current = 0; setI(Math.max(0, Math.min(frames.length - 1, k))); if (fill.current) fill.current.style.width = '0%'; };
  const atEnd = !playing && i === frames.length - 1;

  return (
    <div className="player">
      <div className="player-bars" role="tablist" aria-label="Demonstration steps">
        {frames.map((_, k) => (
          <button key={k} className={'seg-bar' + (k < i ? ' done' : '')} onClick={() => go(k)} aria-label={`Step ${k + 1}`} aria-current={k === i}>
            {k === i && <i ref={el => { fill.current = el; }} style={{ width: atEnd ? '100%' : '0%' }} />}
          </button>
        ))}
      </div>
      <div className="player-stage" onClick={() => setPlaying(p => !p)}>
        <PositionView game={game} lesson={lesson} pos={pos} frame={frames[i]} />
      </div>
      <p className="caption" aria-live="polite">{readable(frames[i].caption)}</p>
      <div className="player-controls">
        <button className="btn ghost icon" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous step"><Icon.Back /></button>
        <button className="btn primary icon" onClick={() => (atEnd ? (go(0), setPlaying(true)) : setPlaying(p => !p))} aria-label={playing ? 'Pause' : 'Play'}>
          {atEnd ? <Icon.Refresh /> : playing ? <Icon.Pause /> : <Icon.Play />}
        </button>
        <button className="btn ghost icon" onClick={() => go(i + 1)} disabled={i === frames.length - 1} aria-label="Next step"><Icon.Next /></button>
        <button className="btn ghost sm" onClick={() => setSpeed(s => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))} aria-label="Playback speed">{speed}×</button>
        <span className="spacer" />
        {demos.length > 1 && <button className="btn sm" onClick={() => setEx(x => (x + 1) % demos.length)}>Another example</button>}
      </div>
    </div>
  );
}

// ================================================================ drills
export interface DrillResult { ok: boolean; mistakes: number; shown: boolean }

const PROMPTS: Record<string, (t: string) => string> = {
  'sudoku:place': t => `Find the ${t}: tap the cell, then its digit.`,
  'sudoku:eliminate': t => `Apply the ${t}: tap every candidate it removes.`,
  'crowns:place': t => `Place the crown that the ${t} forces.`,
  'crowns:eliminate': t => `Tap every cell the ${t} rules out.`,
  'kakuro:place': t => `Find the digit the ${t} gives: tap the cell, then its digit.`,
  'kakuro:eliminate': t => `Apply the ${t}: tap every candidate it removes.`,
  'nonogram:paint': t => `Apply the ${t}: fill and cross out exactly the cells it decides.`,
  'minesweeper:deduce': () => 'Open the safe cells (tap) and flag the mines (long-press, right-click or Flag mode) that this deduction proves.',
};

export function Drill({ game, lesson, pos, onResult }: { game: CourseGame; lesson: Lesson; pos: Position; onResult: (r: DrillResult) => void }) {
  const st = pos.step;
  const [mistakes, setMistakes] = useState(0);
  const [status, setStatus] = useState<'play' | 'right' | 'shown'>('play');
  const [msg, setMsg] = useState('');
  // Generic working state
  const [sel, setSel] = useState<number | null>(null);
  const [placed, setPlaced] = useState<{ cell: number; digit: number; tone: 'good' | 'bad' | 'plain' } | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());          // sudoku struck "c:d" / crowns "c" / mines "o:c" or "f:c"
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<'dig' | 'flag'>('dig');

  const finish = (ok: boolean, shown: boolean) => {
    setStatus(shown ? 'shown' : 'right');
    setMsg(readable(shown ? `Here's the answer. ${st.text}` : `Correct! ${st.text}`));
    onResult({ ok, mistakes, shown });
  };
  const miss = (why: string, key?: string) => {
    setMistakes(m => m + 1); setMsg(why);
    if (key) { setWrong(new Set([key])); setTimeout(() => setWrong(new Set()), 900); }
  };
  const live = status === 'play';

  // ---------------------------------------------------------------- per game
  let board: React.ReactNode, extra: React.ReactNode = null;
  if (game === 'kakuro') {
    const p = pos as KakuroPos;
    const vals = kakuroValues(p);
    const elims = new Set((p.step.elims ?? []).map(([c, d]) => `${c}:${d}`));
    const rcName = (c: number) => `R${Math.floor(c / p.w) + 1}C${(c % p.w) + 1}`;
    const pick = (d: number) => {
      if (!live || sel === null) return;
      if (isKakuroPlacement(p, sel, d)) { setPlaced({ cell: sel, digit: d, tone: 'good' }); finish(true, false); }
      else {
        setPlaced({ cell: sel, digit: d, tone: 'bad' }); setTimeout(() => setPlaced(null), 900);
        miss(+p.solution[sel] === d ? `${d} is right there, but the ${lesson.title} doesn't prove it yet. Look in the highlighted runs.` : `Not ${d} in ${rcName(sel)}.`);
      }
    };
    board = status === 'shown' && p.step.place
      ? <KakuroLessonBoard {...p} values={vals} cand={p.cand} showCands={false} hl={{ focus: [p.step.place[0]] }} placed={{ cell: p.step.place[0], digit: p.step.place[1], tone: 'good' }} />
      : (
        <KakuroLessonBoard {...p} values={vals} cand={p.cand} showCands={lesson.task === 'eliminate'} hl={{ area: p.step.area }}
          struck={status === 'shown' ? elims : done} wrong={wrong} selected={sel} placed={placed}
          onCell={c => { if (live && p.grid[c] === '.' && !vals[c]) setSel(c); }}
          onCand={lesson.task === 'eliminate' && live ? (c, d) => {
            const k = `${c}:${d}`;
            if (done.has(k)) return;
            if (!elims.has(k)) return miss(`The ${lesson.title} doesn't rule out ${d} in ${rcName(c)}.`, k);
            const next = new Set(done).add(k);
            setDone(next); setMsg(next.size < elims.size ? `Good. ${elims.size - next.size} more to go.` : '');
            if (next.size === elims.size) finish(true, false);
          } : undefined} />
      );
    if (lesson.task === 'place') extra = (
      <div className="sdk-pad drill-pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <button key={d} className="key" disabled={!live || sel === null} onClick={() => pick(d)}><b>{d}</b></button>)}
      </div>
    );
  } else if (game === 'nonogram') {
    const p = pos as NonogramPos;
    const cells = digits(p.cells);
    const need = new Map(p.step.set.map(([c, v]) => [c, v]));
    for (const k of done) { const [c, v] = k.split(':').map(Number); cells[c] = v; }
    if (status === 'shown') for (const [c, v] of p.step.set) cells[c] = v;
    board = (
      <NonogramLessonBoard w={p.w} h={p.h} solution={p.solution} cells={cells} hl={{ area: p.step.area }} wrong={new Set([...wrong].map(Number))}
        onCell={i => {
          if (!live || cells[i] !== 0) return;
          const v = tool === 'dig' ? 1 : 2;
          const want = need.get(i);
          if (want === undefined) return miss(p.solution[i] === '1' && v === 1 ? "That cell is filled in the picture, but this deduction doesn't decide it yet." : "This deduction doesn't decide that cell.", String(i));
          if (want !== v) return miss(want === 1 ? 'That cell must be filled, not crossed.' : 'That cell must be empty: cross it out instead.', String(i));
          const next = new Set(done).add(`${i}:${v}`);
          setDone(next); setMsg(next.size < need.size ? `Good. ${need.size - next.size} more to go.` : '');
          if (next.size === need.size) finish(true, false);
        }} />
    );
    extra = (
      <div className="seg" role="radiogroup" aria-label="Tap action" style={{ margin: '10px auto 0' }}>
        <button className={tool === 'dig' ? 'on' : ''} onClick={() => setTool('dig')}><span className="ng-swatch" /> Fill</button>
        <button className={tool === 'flag' ? 'on' : ''} onClick={() => setTool('flag')}><Icon.X /> Cross</button>
      </div>
    );
  } else if (game === 'sudoku') {
    const p = pos as SudokuPos;
    const elims = new Set((p.step.elims ?? []).map(([c, d]) => `${c}:${d}`));
    const pick = (d: number) => {
      if (!live || sel === null) return;
      if (isSudokuSingle(lesson.technique, p, sel, d)) { setPlaced({ cell: sel, digit: d, tone: 'good' }); finish(true, false); }
      else {
        setPlaced({ cell: sel, digit: d, tone: 'bad' }); setTimeout(() => setPlaced(null), 900);
        miss(+p.solution[sel] === d ? `${d} is right for that cell, but it isn't found by a ${lesson.technique}. Look for the one this lesson is about.` : `Not ${d} there. Look again in the highlighted area.`);
      }
    };
    board = (
      <SudokuLessonBoard values={digits(p.values)} cand={p.cand} showCands={lesson.level >= 3} hl={{ area: p.step.area, focus: status === 'shown' && p.step.place ? [p.step.place[0]] : undefined }}
        struck={done} wrong={new Set([...wrong])} selected={sel} placed={placed}
        onCell={c => { if (live && !+p.values[c]) setSel(c); }}
        onCand={lesson.task === 'eliminate' && live ? (c, d) => {
          const k = `${c}:${d}`;
          if (done.has(k)) return;
          if (!elims.has(k)) return miss(`The ${lesson.technique} doesn't rule out ${d} in R${Math.floor(c / 9) + 1}C${(c % 9) + 1}.`, k);
          const next = new Set(done).add(k);
          setDone(next); setMsg(next.size < elims.size ? `Good. ${elims.size - next.size} more to go.` : '');
          if (next.size === elims.size) finish(true, false);
        } : undefined} />
    );
    if (lesson.task === 'place') extra = (
      <div className="sdk-pad drill-pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <button key={d} className="key" disabled={!live || sel === null} onClick={() => pick(d)}><b>{d}</b></button>)}
      </div>
    );
    if (status === 'shown') {
      if (p.step.place) board = <SudokuLessonBoard values={digits(p.values)} cand={p.cand} showCands={lesson.level >= 3} hl={{ focus: [p.step.place[0]] }} placed={{ cell: p.step.place[0], digit: p.step.place[1], tone: 'good' }} />;
      else board = <SudokuLessonBoard values={digits(p.values)} cand={p.cand} showCands hl={{ area: p.step.area }} struck={elims} />;
    }
  } else if (game === 'crowns') {
    const p = pos as CrownsPos;
    const marks = digits(p.marks);
    const elims = new Set(p.step.elims ?? []);
    for (const k of done) marks[+k] = lesson.task === 'place' ? 2 : 1;
    if (status === 'shown') { for (const i of elims) marks[i] = 1; if (p.step.place !== undefined) marks[p.step.place] = 2; }
    board = (
      <CrownsLessonBoard n={p.n} regions={decodeRegions(p.regions)} marks={marks} hl={{ area: p.step.area }} wrong={new Set([...wrong].map(Number))}
        good={lesson.task === 'place' ? new Set([...done].map(Number)) : undefined}
        onCell={i => {
          if (!live || digits(p.marks)[i] !== 0 || done.has(String(i))) return;
          if (lesson.task === 'place') {
            if (isCrownsLastCell(p, i)) { setDone(new Set([String(i)])); finish(true, false); }
            else miss("A crown there isn't forced yet. Find a row, column or region with only one open cell left.", String(i));
            return;
          }
          if (!elims.has(i)) return miss(`The ${lesson.technique} doesn't rule that cell out.`, String(i));
          const next = new Set(done).add(String(i));
          setDone(next); setMsg(next.size < elims.size ? `Good. ${elims.size - next.size} more to go.` : '');
          if (next.size === elims.size) finish(true, false);
        }} />
    );
  } else {
    const p = pos as MinesPos;
    const open = digits(p.open), flags = digits(p.flags);
    const safe = new Set(p.step.safe), mines = new Set(p.step.mines), allMines = new Set(p.mines);
    for (const k of done) { const [t, c] = k.split(':'); if (t === 'o') open[+c] = 1; else flags[+c] = 1; }
    if (status === 'shown') { for (const i of safe) open[i] = 1; for (const i of mines) flags[i] = 1; }
    const need = safe.size + mines.size;
    board = (
      <MinesLessonBoard w={p.w} h={p.h} nums={minesNumbers(p)} open={open} flags={flags} hl={{ area: p.step.area }}
        wrong={new Set([...wrong].map(Number))}
        onCell={(i, longOrRight) => {
          if (!live || open[i]) return;
          const flag = longOrRight || tool === 'flag';
          if (flag) {
            if (flags[i] && done.has(`f:${i}`)) return;
            if (!mines.has(i)) return miss(allMines.has(i) ? "That is a mine, but this deduction doesn't prove it. Stick to what the highlighted numbers tell you." : "That cell isn't a mine.", String(i));
          } else {
            if (allMines.has(i)) return miss('Boom: that cell is a mine.', String(i));
            if (!safe.has(i)) return miss("That cell happens to be safe, but this deduction doesn't prove it.", String(i));
          }
          const next = new Set(done).add(`${flag ? 'f' : 'o'}:${i}`);
          setDone(next); setMsg(next.size < need ? `Good. ${need - next.size} more to go.` : '');
          if (next.size === need) finish(true, false);
        }} />
    );
    extra = (
      <div className="seg" role="radiogroup" aria-label="Tap action" style={{ margin: '10px auto 0' }}>
        <button className={tool === 'dig' ? 'on' : ''} onClick={() => setTool('dig')}><Icon.Shovel /> Open</button>
        <button className={tool === 'flag' ? 'on' : ''} onClick={() => setTool('flag')}><Icon.Flag /> Flag</button>
      </div>
    );
  }

  return (
    <div className="drill">
      <p className="drill-prompt"><b>{PROMPTS[`${game}:${lesson.task}`]?.(lesson.title)}</b> It's in the highlighted area.</p>
      <div className="drill-board">{board}</div>
      {extra}
      <div className={'drill-msg' + (status === 'right' ? ' good' : status === 'shown' ? ' shown' : msg && !msg.startsWith('Good') ? ' bad' : '')} aria-live="polite">{msg || ' '}</div>
      {live && <button className="btn sm ghost" onClick={() => finish(false, true)}>Show me</button>}
    </div>
  );
}
