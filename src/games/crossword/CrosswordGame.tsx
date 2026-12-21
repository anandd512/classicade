import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { crosswordHint, slotsOf, type CrosswordMove, type CrosswordPuzzle, type Slot } from '../../engine/crossword/crossword';
import { hintClasses, PlayShell, useHintLadder, usePlaySession } from '../../components/play';
import Keyboard, { usePhysicalKeys } from '../../components/Keyboard';
import { Icon } from '../../components/icons';
import { useSettings, type Mode } from '../../lib/store';
import './crossword.css';

type Dir = 'across' | 'down';
interface S { letters: string[]; cur: number; dir: Dir; wrong: number[]; revealed: number[]; pencil?: number[]; autoUsed?: boolean }

export default function CrosswordGame({ entry, mode, dailyKey }: { entry: BankEntry<CrosswordPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const session = usePlaySession<S>({ game: 'crossword', mode, entry, dailyKey });
  const slots = useMemo(() => slotsOf(p.w, p.h, p.grid), [p]);
  const numbers = useMemo(() => new Map(slots.map(s => [s.cells[0], s.num])), [slots]);
  const slotAt = useMemo(() => {
    const m = { across: new Map<number, Slot>(), down: new Map<number, Slot>() };
    for (const s of slots) for (const c of s.cells) m[s.dir].set(c, s);
    return m;
  }, [slots]);
  const fresh = (): S => ({ letters: Array.from(p.grid, () => ''), cur: slots[0].cells[0], dir: slots[0].dir, wrong: [], revealed: [] });
  // A save from an older version of this puzzle id (different grid) is ignored rather than trusted.
  const [st, setSt] = useState<S>(() => (session.saved && session.saved.letters?.length === p.grid.length ? session.saved : fresh()));
  const [toast, setToast] = useState('');
  const settings = useSettings();
  const [pencilMode, setPencilMode] = useState(false);
  // Auto-check marks wrong letters as you type (Classic only); switching it on costs one hint.
  const autoCheck = settings.autoCheck && mode === 'classic';
  const themeSlots = useMemo(() => new Set(p.theme?.slots ?? []), [p]);
  const toastTimer = useRef(0);
  const say = (msg: string) => { setToast(msg); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 1800); };

  const solved = useMemo(() => Array.from(p.solution).every((ch, i) => ch === '#' || st.letters[i] === ch), [p, st.letters]);
  const over = solved || !!session.result;
  const update = useCallback((next: S) => { setSt(next); session.track(next); }, [session]);
  useEffect(() => { session.track(st); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const active = slotAt[st.dir].get(st.cur) ?? slotAt[st.dir === 'across' ? 'down' : 'across'].get(st.cur)!;
  const activeSet = new Set(active.cells);
  const filled = (s: Slot, L = st.letters) => s.cells.every(c => L[c]);

  // ------------------------------------------------------------ navigation
  const select = (cell: number, dir: Dir = st.dir) => {
    const d = slotAt[dir].get(cell) ? dir : dir === 'across' ? 'down' : 'across';
    return { cur: cell, dir: d };
  };
  const firstEmpty = (s: Slot, L: string[]) => s.cells.find(c => !L[c]) ?? s.cells[0];
  const nextSlot = (from: Slot, step: 1 | -1, L: string[], skipFull = true) => {
    const i = slots.indexOf(from);
    for (let k = 1; k <= slots.length; k++) {
      const s = slots[(i + step * k + slots.length * 2) % slots.length];
      if (!skipFull || !filled(s, L)) return s;
    }
    return slots[(i + step + slots.length) % slots.length];
  };
  const jumpTo = (s: Slot, L = st.letters) => ({ cur: firstEmpty(s, L), dir: s.dir });

  const tapCell = (i: number) => {
    if (over || p.grid[i] === '#') return;
    if (i === st.cur) {
      const other: Dir = st.dir === 'across' ? 'down' : 'across';
      if (slotAt[other].get(i)) update({ ...st, dir: other });
      return;
    }
    update({ ...st, ...select(i) });
  };
  const pickSlot = (s: Slot) => { if (!over) update({ ...st, ...jumpTo(s) }); };

  const finishCheck = (L: string[]) => {
    const full = Array.from(p.grid).every((ch, i) => ch === '#' || L[i]);
    if (!full) return;
    if (Array.from(p.solution).every((ch, i) => ch === '#' || L[i] === ch)) { ladder.close(); window.setTimeout(() => session.complete(), 600); }
    else { session.addMistake(); say('Not quite. Something doesn’t fit yet.'); }
  };

  const type = (ch: string) => {
    if (over) return;
    const L = [...st.letters];
    const locked = st.revealed.includes(st.cur);
    if (!locked) L[st.cur] = ch;
    const wrong = st.wrong.filter(c => c !== st.cur);
    const pencil = (st.pencil ?? []).filter(c => c !== st.cur);
    if (pencilMode && !locked) pencil.push(st.cur);
    let autoUsed = st.autoUsed;
    if (autoCheck && !autoUsed) { autoUsed = true; session.addHint(); }
    // Advance to the next empty square in this answer, else the next unfinished answer.
    const idx = active.cells.indexOf(st.cur);
    const ahead = active.cells.slice(idx + 1).find(c => !L[c]) ?? active.cells.slice(0, idx).find(c => !L[c]);
    let nav: Pick<S, 'cur' | 'dir'>;
    if (ahead !== undefined && active.cells.indexOf(ahead) > idx) nav = { cur: ahead, dir: st.dir };
    else if (filled(active, L)) nav = jumpTo(nextSlot(active, 1, L), L);
    else nav = { cur: ahead ?? st.cur, dir: st.dir };
    ladder.close();
    update({ ...st, letters: L, wrong, pencil, autoUsed, ...nav });
    if (!locked) finishCheck(L);
  };
  const back = () => {
    if (over) return;
    const L = [...st.letters];
    let cur = st.cur;
    if (!L[cur] || st.revealed.includes(cur)) {
      const idx = active.cells.indexOf(cur);
      if (idx > 0) cur = active.cells[idx - 1];
    }
    if (!st.revealed.includes(cur)) L[cur] = '';
    update({ ...st, letters: L, cur, wrong: st.wrong.filter(c => c !== cur), pencil: (st.pencil ?? []).filter(c => c !== cur) });
  };
  const move = (dr: number, dc: number) => {
    const dir: Dir = dc ? 'across' : 'down';
    if (dir !== st.dir && slotAt[dir].get(st.cur)) return update({ ...st, dir });
    let r = Math.floor(st.cur / p.w) + dr, c = (st.cur % p.w) + dc;
    while (r >= 0 && r < p.h && c >= 0 && c < p.w) {
      const i = r * p.w + c;
      if (p.grid[i] !== '#') return update({ ...st, ...select(i, dir) });
      r += dr; c += dc;
    }
  };
  const handlers = {
    onLetter: type,
    onBack: back,
    onEnter: () => { if (!over) update({ ...st, ...jumpTo(nextSlot(active, 1, st.letters)) }); },
    onOther: (e: KeyboardEvent) => {
      if (over) return;
      const k = e.key;
      if (k === 'ArrowLeft') { e.preventDefault(); move(0, -1); }
      else if (k === 'ArrowRight') { e.preventDefault(); move(0, 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); move(-1, 0); }
      else if (k === 'ArrowDown') { e.preventDefault(); move(1, 0); }
      else if (k === 'Tab') { e.preventDefault(); update({ ...st, ...jumpTo(nextSlot(active, e.shiftKey ? -1 : 1, st.letters)) }); }
      else if (k === ' ') { e.preventDefault(); tapCell(st.cur); }
      else if (k === 'Delete') { e.preventDefault(); if (!st.revealed.includes(st.cur)) { const L = [...st.letters]; L[st.cur] = ''; update({ ...st, letters: L }); } }
    },
  };
  usePhysicalKeys(!session.paused && !session.result, handlers);

  // ------------------------------------------------------------ help
  const ladder = useHintLadder<CrosswordMove>(
    () => crosswordHint(p, st.letters, active.id),
    m => {
      const L = [...st.letters]; L[m.cell] = m.letter;
      const next = { ...st, letters: L, wrong: st.wrong.filter(c => c !== m.cell), revealed: [...new Set([...st.revealed, m.cell])], ...select(m.cell) };
      update(next);
      finishCheck(L);
    },
    session.addHint,
    session.hintsAllowed,
  );
  const check = () => {
    if (over) return;
    const wrong = st.letters.flatMap((ch, i) => (ch && ch !== p.solution[i] ? [i] : []));
    session.addHint();
    update({ ...st, wrong });
    say(wrong.length ? `${wrong.length} square${wrong.length === 1 ? '' : 's'} to fix` : 'Everything so far is right');
  };
  const hc = hintClasses(ladder);
  /** Fills the current answer; each letter revealed counts as a hint. */
  const revealWord = () => {
    if (over) return;
    const L = [...st.letters];
    const revealed = new Set(st.revealed);
    for (const c of active.cells) if (L[c] !== p.solution[c]) { L[c] = p.solution[c]; revealed.add(c); session.addHint(); }
    ladder.close();
    update({ ...st, letters: L, wrong: st.wrong.filter(c => !active.cells.includes(c)), revealed: [...revealed] });
    finishCheck(L);
  };
  // Swipe the clue bar sideways to move between clues.
  const swipe = useRef<number | null>(null);

  // ------------------------------------------------------------ clue list scroll-follow (list only, never the page)
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = listRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-slot="${active.id}"]`);
    if (!box || !el) return;
    const col = el.closest<HTMLElement>('.xw-list-col');
    if (!col) return;
    const top = el.offsetTop - col.offsetTop;
    if (top < col.scrollTop || top + el.offsetHeight > col.scrollTop + col.clientHeight) col.scrollTop = top - col.clientHeight / 3;
  }, [active.id]);

  const crossing = slotAt[active.dir === 'across' ? 'down' : 'across'].get(st.cur);
  const themeCells = new Set(slots.filter(s => themeSlots.has(s.id)).flatMap(s => s.cells));
  const board = (
    <div className="xw-wrap">
      {p.theme && <div className="xw-theme"><span className="eyebrow">Theme</span> {p.theme.name}</div>}
      {toast && <div className="hn-toast xw-toast" role="status">{toast}</div>}
      <div className={'xw-board' + (p.w >= 11 ? ' big' : '') + (solved ? ' solved' : '')} style={{ ['--w' as any]: p.w, ['--h' as any]: p.h }} role="grid" aria-label="Crossword grid">
        {Array.from(p.grid, (ch, i) => {
          if (ch === '#') return <div key={i} className="xw-cell block" aria-hidden />;
          const num = numbers.get(i);
          const autoWrong = autoCheck && !!st.letters[i] && st.letters[i] !== p.solution[i];
          const inTheme = solved && themeCells.has(i);
          const cls = 'xw-cell' + (i === st.cur && !over ? ' cur' : activeSet.has(i) && !over ? ' word' : '') + (st.wrong.includes(i) || autoWrong ? ' wrong' : '') + (st.revealed.includes(i) ? ' revealed' : '') + ((st.pencil ?? []).includes(i) ? ' pencil' : '') + (inTheme ? ' theme' : '') + hc(i);
          return (
            <button key={i} type="button" className={cls} onClick={() => tapCell(i)} style={solved ? { animationDelay: `${(Math.floor(i / p.w) + (i % p.w)) * 45}ms` } : undefined}
              aria-label={`${num ? `${num}, ` : ''}${st.letters[i] ? st.letters[i].toUpperCase() : 'empty'}`}>
              {num && <span className="xw-num">{num}</span>}
              <span className="xw-letter">{st.letters[i].toUpperCase()}</span>
            </button>
          );
        })}
      </div>
      <div className="xw-bar" aria-live="polite"
        onTouchStart={e => { swipe.current = e.touches[0].clientX; }}
        onTouchEnd={e => { const x0 = swipe.current; swipe.current = null; if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) pickSlot(nextSlot(active, dx < 0 ? 1 : -1, st.letters, false)); }}>
        <button className="xw-bar-btn nav" onClick={() => pickSlot(nextSlot(active, -1, st.letters, false))} aria-label="Previous clue"><Icon.Back /></button>
        <button className="xw-bar-clue" onClick={() => tapCell(st.cur)} aria-label={crossing ? 'Switch direction' : undefined}>
          <span className="xw-bar-id">{active.num}{active.dir === 'across' ? 'A' : 'D'}</span>
          <span className="xw-bar-text">{p.clues[active.id]}{themeSlots.has(active.id) && <i className="xw-tag">theme</i>}</span>
        </button>
        <button className="xw-bar-btn nav next" onClick={() => pickSlot(nextSlot(active, 1, st.letters, false))} aria-label="Next clue"><Icon.Back /></button>
        <span className="xw-tools">
          <button className={'xw-bar-btn' + (pencilMode ? ' on' : '')} onClick={() => setPencilMode(m => !m)} aria-pressed={pencilMode} aria-label="Pencil: mark letters you're unsure of"><Icon.Pencil /></button>
          <button className="xw-bar-btn" onClick={check} disabled={over || !session.hintsAllowed} aria-label="Check letters (counts as a hint)"><Icon.Check /></button>
          {session.hintsAllowed && <button className="xw-bar-btn coach" onClick={ladder.open} disabled={over} aria-label="Coach"><Icon.Bulb /></button>}
        </span>
      </div>
    </div>
  );

  const controls = (
    <>
      <div className="row xw-controls" style={{ justifyContent: 'center', marginTop: 12, gap: 8 }}>
        <button className={'btn sm' + (pencilMode ? ' on' : '')} onClick={() => setPencilMode(m => !m)} aria-pressed={pencilMode} title="Pencil: letters you're unsure of show faded"><Icon.Pencil /> Pencil {pencilMode ? 'on' : 'off'}</button>
        <button className="btn sm" onClick={check} disabled={over || !session.hintsAllowed} title="Highlights wrong letters. Counts as a hint."><Icon.Check /> Check</button>
        {session.hintsAllowed && !over && <button className="btn sm" onClick={ladder.open} style={{ color: 'var(--game-text)' }}><Icon.Bulb /> Coach</button>}
      </div>
      <div className="xw-kb"><Keyboard {...handlers} disabled={over} enterLabel="Next clue" /></div>
    </>
  );

  const List = ({ dir }: { dir: Dir }) => (
    <div className="xw-list-col">
      <h4>{dir === 'across' ? 'Across' : 'Down'}</h4>
      <ol>
        {slots.filter(s => s.dir === dir).map(s => (
          <li key={s.id} data-slot={s.id} className={(s.id === active.id ? 'on' : crossing?.id === s.id ? 'cross' : '') + (filled(s) ? ' done' : '')}>
            <button type="button" onClick={() => pickSlot(s)}>
              <b>{s.num}</b><span>{p.clues[s.id]}{themeSlots.has(s.id) && <i className="xw-tag">theme</i>}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
  const side = (
    <div className="card panel xw-lists" ref={listRef}>
      <List dir="across" />
      <List dir="down" />
      <p className="faint mouse-only" style={{ fontSize: 12, margin: '10px 0 0' }}>Type to fill. Space switches direction, Tab jumps to the next clue.{autoCheck ? ' Auto-check is on.' : ''}</p>
    </div>
  );

  return (
    <PlayShell game="crossword" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      menu={session.hintsAllowed && !over ? [{ label: 'Reveal this answer', icon: <Icon.Bulb />, onClick: revealWord }] : []}
      onRestart={() => { session.restart(); update(fresh()); ladder.close(); }} />
  );
}
