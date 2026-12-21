import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { BankEntry } from '../../engine/types';
import { applyMove, BONUS, replay, scorePlacement, SIZE, tilesHint, VALUES, type Placement, type TilesMove, type TilesMoveHint, type TilesPuzzle } from '../../engine/tiles/tiles';
import { hintClasses, PlayShell, useHintLadder, usePlaySession } from '../../components/play';
import { Icon } from '../../components/icons';
import { loadWordKit, type WordKit } from '../../lib/words';
import { loadLevel } from '../../lib/bank';
import { getData, type Mode } from '../../lib/store';
import './tiles.css';

type Dir = 'across' | 'down';
interface Pending { cell: number; idx: number }
/** words: the main word of each move ('' for a swap), for the turn log and definitions. */
interface S { moves: TilesMove[]; words: string[]; pending: Pending[]; cursor: number; dir: Dir; order: number[] }

const BONUS_LABEL: Record<string, string> = { l: '2L', L: '3L', w: '2W', W: '3W' };
const MID = Math.floor((SIZE * SIZE) / 2);

function Tile({ letter, ghost }: { letter: string; ghost?: boolean }) {
  // The q tile is a QU tile.
  return <span className={'tl-tile' + (ghost ? ' ghost' : '') + (letter === 'q' ? ' qu' : '')}><b>{letter === 'q' ? 'Qu' : letter.toUpperCase()}</b><i>{VALUES[letter]}</i></span>;
}

export default function TilesGame({ entry, mode, dailyKey }: { entry: BankEntry<TilesPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const nav = useNavigate();
  const session = usePlaySession<S>({ game: 'tiles', mode, entry, dailyKey });
  const [kit, setKit] = useState<WordKit | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadWordKit().then(setKit).catch(e => setErr(e.message)); }, []);
  // Start the cursor just after the starter word, or just before it when the word reaches the edge.
  const startCursor = (() => { const c = p.start.cell % SIZE; return c + p.start.word.length < SIZE ? p.start.cell + p.start.word.length : c > 0 ? p.start.cell - 1 : p.start.cell + SIZE; })();
  const fresh = (): S => ({ moves: [], words: [], pending: [], cursor: startCursor, dir: 'across', order: [0, 1, 2, 3, 4, 5, 6] });
  // A save from an older version of this puzzle id (other tiles) no longer replays: start fresh.
  const [st, setSt] = useState<S>(() => (session.saved && replay(p, session.saved.moves, () => true) ? session.saved : fresh()));
  const [toast, setToast] = useState('');
  const [shake, setShake] = useState(0);
  const say = (m: string, bad = false) => { setToast(m); if (bad) setShake(s => s + 1); window.setTimeout(() => setToast(''), 2000); };
  const update = useCallback((next: S) => { setSt(next); session.track(next); }, [session]);
  useEffect(() => { session.track(st); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isWord = useCallback((w: string) => !!kit?.valid.has(w), [kit]);
  // The committed position is always rebuilt from the move list (the same replay the server runs).
  const base = useMemo(() => replay(p, st.moves, kit ? isWord : () => true), [p, st.moves, kit, isWord]);
  const won = !!base && base.total >= p.target;
  const out = !!base && !won && base.turns >= p.turns;
  const over = won || out || !!session.result;
  const rack = base?.rack ?? [];
  const usedIdx = new Set(st.pending.map(x => x.idx));
  const pendingAt = new Map(st.pending.map(x => [x.cell, rack[x.idx]]));
  const placement: Placement[] = st.pending.map(x => [x.cell, rack[x.idx]]);
  const preview = base && kit && placement.length ? scorePlacement(base.board, placement, isWord) : null;
  const common = useMemo(() => (kit ? Object.fromEntries(Object.entries(kit.common).map(([k, v]) => [Number(k), v])) as Record<number, string[]> : {}), [kit]);

  const ladder = useHintLadder<TilesMoveHint>(
    () => tilesHint(p, base!, common, isWord),
    m => {
      if (!m.placed.length) return;
      const free = rack.map((_, i) => i);
      const pending: Pending[] = [];
      for (const [cell, letter] of m.placed) {
        const k = free.findIndex(i => rack[i] === letter);
        if (k < 0) return;
        pending.push({ cell, idx: free[k] });
        free.splice(k, 1);
      }
      update({ ...st, pending });
    },
    session.addHint,
    session.hintsAllowed,
  );

  // ------------------------------------------------------------ placing
  const occupied = (c: number) => !!base?.board[c] || pendingAt.has(c);
  const stepFrom = (c: number, dir: Dir) => {
    const r = Math.floor(c / SIZE), col = c % SIZE;
    for (let k = 1; k < SIZE; k++) {
      const rr = dir === 'down' ? r + k : r, cc = dir === 'across' ? col + k : col;
      if (rr >= SIZE || cc >= SIZE) return -1;
      const i = rr * SIZE + cc;
      if (!occupied(i)) return i;
    }
    return -1;
  };
  const placeIdx = (idx: number) => {
    if (over || !base || usedIdx.has(idx)) return;
    let cell = st.cursor;
    if (cell < 0 || occupied(cell)) cell = cell >= 0 ? stepFrom(cell, st.dir) : -1;
    if (cell < 0) return say('Pick an empty square first');
    const pending = [...st.pending, { cell, idx }];
    const nextCursor = (() => { const r = Math.floor(cell / SIZE), col = cell % SIZE; for (let k = 1; k < SIZE; k++) { const rr = st.dir === 'down' ? r + k : r, cc = st.dir === 'across' ? col + k : col; if (rr >= SIZE || cc >= SIZE) return cell; const i = rr * SIZE + cc; if (!base.board[i] && !pending.some(x => x.cell === i)) return i; } return cell; })();
    ladder.close();
    update({ ...st, pending, cursor: nextCursor });
  };
  /** Drops a rack tile on a chosen empty square (drag and drop). */
  const placeAt = (cell: number, idx: number) => {
    if (over || !base || usedIdx.has(idx) || occupied(cell)) return;
    ladder.close();
    update({ ...st, pending: [...st.pending, { cell, idx }], cursor: stepFrom(cell, st.dir) >= 0 ? stepFrom(cell, st.dir) : cell });
  };
  const drag = useRef<{ idx: number; x: number; y: number; moved: boolean } | null>(null);
  const [ghost, setGhost] = useState<{ idx: number; x: number; y: number } | null>(null);
  const onRackDown = (e: React.PointerEvent, idx: number) => {
    if (over || usedIdx.has(idx)) return;
    drag.current = { idx, x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onRackMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true;
    if (d.moved) setGhost({ idx: d.idx, x: e.clientX, y: e.clientY });
  };
  const onRackUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    if (!d) return;
    if (!d.moved) return placeIdx(d.idx);
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]');
    if (target) placeAt(Number(target.dataset.cell), d.idx);
  };
  const undoTurn = () => {
    if (!st.moves.length || won || session.result) return;
    ladder.close();
    update({ ...st, moves: st.moves.slice(0, -1), words: st.words.slice(0, -1), pending: [], order: [0, 1, 2, 3, 4, 5, 6] });
  };

  const tapCell = (c: number) => {
    if (over || !base) return;
    if (pendingAt.has(c)) { ladder.close(); return update({ ...st, pending: st.pending.filter(x => x.cell !== c), cursor: c }); }
    if (base.board[c]) return;
    if (c === st.cursor) return update({ ...st, dir: st.dir === 'across' ? 'down' : 'across' });
    update({ ...st, cursor: c });
  };
  const back = () => {
    if (!st.pending.length) return;
    const last = st.pending[st.pending.length - 1];
    update({ ...st, pending: st.pending.slice(0, -1), cursor: last.cell });
  };
  const recall = () => { ladder.close(); update({ ...st, pending: [] }); };
  const shuffleRack = () => {
    const o = [...st.order];
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    update({ ...st, order: o });
  };

  const commitMove = (move: TilesMove, words: string[]) => {
    const r = applyMove(p, base!, move, isWord);
    if ('error' in r) return r;
    const next: S = { ...st, moves: [...st.moves, move], words: [...st.words, words[0] ?? ''], pending: [], order: [0, 1, 2, 3, 4, 5, 6] };
    ladder.close();
    update(next);
    if (r.state.total >= p.target) window.setTimeout(() => session.complete(), 700);
    return r;
  };
  const play = () => {
    if (over || !base || !kit) return;
    if (!placement.length) return say('Place some tiles first');
    const check = scorePlacement(base.board, placement, isWord);
    if (!check.ok) { if (check.bad) session.addMistake(); return say(check.error, true); }
    const r = commitMove({ p: placement }, check.words.map(w => w.word));
    if (!('error' in r)) say(`${check.words[0].word.toUpperCase()} +${check.score}${check.bonus ? ' · full rack!' : ''}`);
  };
  const swap = () => {
    if (over || !base) return;
    if (!confirm('Swap all seven tiles for new ones? This uses a turn and scores nothing.')) return;
    const r = commitMove({ swap: true }, []);
    if ('error' in r) say(r.error, true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (session.paused || session.result || over || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (/^[a-zA-Z]$/.test(k)) {
        const idx = st.order.find(i => i < rack.length && rack[i] === k.toLowerCase() && !usedIdx.has(i));
        if (idx !== undefined) placeIdx(idx); else say(`No ${k.toUpperCase()} on your rack`);
        e.preventDefault();
      } else if (k === 'Backspace') { back(); e.preventDefault(); }
      else if (k === 'Enter') { play(); e.preventDefault(); }
      else if (k === ' ') { update({ ...st, dir: st.dir === 'across' ? 'down' : 'across' }); e.preventDefault(); }
      else if (k === 'Escape') recall();
      else if (k.startsWith('Arrow')) {
        e.preventDefault();
        const d = { ArrowUp: -SIZE, ArrowDown: SIZE, ArrowLeft: -1, ArrowRight: 1 }[k] ?? 0;
        const c = st.cursor + d;
        if (c >= 0 && c < SIZE * SIZE && (d === SIZE || d === -SIZE || Math.floor(c / SIZE) === Math.floor(st.cursor / SIZE))) update({ ...st, cursor: c });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const nextPuzzle = async () => {
    const pool = await loadLevel('tiles', entry.level);
    const solved = getData().solves;
    const nxt = pool.find(e => !solved[`tiles:${e.id}`] && e.id !== entry.id) ?? pool[0];
    nav(`/play/tiles/classic/${nxt.id}`);
  };

  const hc = hintClasses(ladder);
  const pct = base ? Math.min(100, (base.total / p.target) * 100) : 0;
  const lastCells = new Set((() => { const m = st.moves[st.moves.length - 1]; return m && 'p' in m ? m.p.map(([c]) => c) : []; })());

  const board = !base ? <p className="faint">Loading…</p> : (
    <div className="tl-wrap">
      {toast && <div className="hn-toast tl-toast" role="status">{toast}</div>}
      <div className="tl-score" aria-live="polite">
        <div className="tl-total"><b className="mono">{base.total}</b><span className="faint"> / {p.target}</span></div>
        <div className="tl-bar"><i style={{ width: `${pct}%` }} /></div>
        <div className="tl-turns" aria-label={`Turn ${Math.min(base.turns + 1, p.turns)} of ${p.turns}`}>
          {Array.from({ length: p.turns }, (_, i) => <span key={i} className={i < base.turns ? 'used' : i === base.turns ? 'now' : ''} title={i < base.scores.length ? `Turn ${i + 1}: ${base.scores[i]}` : undefined}>{i < base.scores.length ? base.scores[i] : ''}</span>)}
        </div>
      </div>
      <div className={'tl-board' + (shake ? ' shake' : '')} key={shake} role="grid" aria-label="Tiles board">
        {base.board.map((ch, i) => {
          const pend = pendingAt.get(i);
          const b = BONUS[i];
          const cls = 'tl-cell' + (b !== '.' ? ` b-${b === b.toUpperCase() ? 'big' : 'small'}-${b.toLowerCase()}` : '') + (ch ? ' has' : '') + (pend ? ' pending' : '')
            + (i === st.cursor && !over && !ch && !pend ? ` cursor ${st.dir}` : '') + (lastCells.has(i) ? ' last' : '') + (i === MID && !ch ? ' mid' : '') + hc(i);
          return (
            <button key={i} type="button" data-cell={i} className={cls} onClick={() => tapCell(i)}
              aria-label={ch ? `${ch.toUpperCase()}, ${VALUES[ch]} points` : pend ? `${pend.toUpperCase()}, placed this turn` : b !== '.' ? `Empty, ${BONUS_LABEL[b]} bonus` : 'Empty'}>
              {ch ? <Tile letter={ch} /> : pend ? <Tile letter={pend} ghost /> : b !== '.' ? <span className="tl-bonus">{BONUS_LABEL[b]}</span> : null}
            </button>
          );
        })}
      </div>
      {out && (
        <div className="card hn-lost tl-out">
          <span className="eyebrow">Out of turns</span>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28 }}>{base.total} of {p.target}</div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>Our computer player scored {entry.grade.score} with these tiles. Try again: they come out of the bag in the same order.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => { session.restart(); update(fresh()); ladder.close(); }}><Icon.Refresh /> Try again</button>
            {mode === 'classic' ? <button className="btn" onClick={nextPuzzle}>Next puzzle <Icon.Next /></button> : <Link className="btn" to="/daily">Back to Daily</Link>}
          </div>
        </div>
      )}
    </div>
  );

  const controls = err ? <p className="muted">{err}</p> : !kit || !base ? <p className="faint" style={{ textAlign: 'center' }}>Loading words…</p> : (
    <div className="tl-controls">
      <div className="tl-rack" role="group" aria-label="Your rack">
        {st.order.filter(i => i < rack.length).map(i => (
          <button key={i} className={'tl-rack-tile' + (usedIdx.has(i) ? ' used' : '') + (ghost?.idx === i ? ' lifted' : '')}
            onPointerDown={e => onRackDown(e, i)} onPointerMove={onRackMove} onPointerUp={onRackUp} onPointerCancel={() => { drag.current = null; setGhost(null); }}
            onClick={e => { if (e.detail === 0) placeIdx(i); }} disabled={usedIdx.has(i) || over} aria-label={`${rack[i] === 'q' ? 'QU' : rack[i].toUpperCase()}, ${VALUES[rack[i]]} points`}>
            <Tile letter={rack[i]} />
          </button>
        ))}
      </div>
      <div className="tl-actions">
        <button className="btn sm" onClick={shuffleRack} disabled={over} aria-label="Shuffle rack"><Icon.Refresh /> <span className="hide-sm">Shuffle</span></button>
        <button className="btn sm" onClick={recall} disabled={over || !st.pending.length} aria-label="Recall tiles"><Icon.Undo /> <span className="hide-sm">Recall</span></button>
        {mode === 'classic' && st.moves.length > 0 && !over && <button className="btn sm" onClick={undoTurn} aria-label="Undo last turn"><Icon.Undo /> <span className="hide-sm">Undo turn</span></button>}
        <button className="btn sm" onClick={swap} disabled={over || base.bagPos + 7 > p.bag.length} aria-label="Swap tiles"><Icon.Shovel /> <span className="hide-sm">Swap</span></button>
        {session.hintsAllowed && <button className="btn sm" onClick={ladder.open} disabled={over} style={{ color: 'var(--game-text)' }} aria-label="Coach"><Icon.Bulb /> <span className="hide-sm">Coach</span></button>}
        <button className="btn primary tl-play" onClick={play} disabled={over || !st.pending.length}>
          Play{preview ? (preview.ok ? <b className="mono"> +{preview.score}</b> : null) : null}
        </button>
      </div>
      {preview && !preview.ok && <p className="faint tl-why">{preview.error}</p>}
      {ghost && <span className="tl-drag" style={{ left: ghost.x, top: ghost.y }} aria-hidden><Tile letter={rack[ghost.idx]} /></span>}
    </div>
  );

  const side = (
    <div className="card panel">
      <h4>Turns</h4>
      {base && base.scores.length ? (
        <ol className="tl-log">
          {st.moves.map((m, i) => <li key={i}><span>{'swap' in m ? <i className="faint">swapped</i> : (st.words[i] ?? '').toUpperCase()}</span><b className="mono">+{base.scores[i]}</b></li>)}
        </ol>
      ) : <p className="faint" style={{ fontSize: 13, margin: 0 }}>Tap a square, then tap tiles (or type) to lay a word. Tap the square again to switch between across and down.</p>}
      <p className="faint" style={{ fontSize: 12, margin: '12px 0 0' }}>2L/3L multiply a letter, 2W/3W the whole word. All seven tiles in one turn: +40. The Q tile spells QU.</p>
      <p className="faint" style={{ fontSize: 12, margin: '8px 0 0' }}>Benchmark: our computer player scored <b>{entry.grade.score}</b> with these tiles using only everyday words. Your target is {Math.round((p.target / Math.max(1, entry.grade.score)) * 100)}% of that.</p>
    </div>
  );

  return (
    <PlayShell game="tiles" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); update(fresh()); ladder.close(); }} />
  );
}
