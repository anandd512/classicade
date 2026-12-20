import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { BankEntry } from '../../engine/types';
import { hardModeProblem, hunchHint, scoreGuess, type HunchMove, type HunchPuzzle, type Turn } from '../../engine/hunch/hunch';
import { PlayShell, useHintLadder, usePlaySession } from '../../components/play';
import Keyboard, { usePhysicalKeys, type KeyState } from '../../components/Keyboard';
import { Icon } from '../../components/icons';
import { loadWordKit, type WordKit } from '../../lib/words';
import { loadBank } from '../../lib/bank';
import { getData, type Mode } from '../../lib/store';
import './hunch.css';

interface S { guesses: string[]; draft: string }
/** Guesses beyond this count against the star rating. */
const PAR = 4;

export default function HunchGame({ entry, mode, dailyKey }: { entry: BankEntry<HunchPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const session = usePlaySession<S>({ game: 'hunch', mode, entry, dailyKey });
  const [kit, setKit] = useState<WordKit | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadWordKit().then(setKit).catch(e => setErr(e.message)); }, []);
  const [st, setSt] = useState<S>(() => session.saved ?? { guesses: [], draft: '' });
  const [toast, setToast] = useState('');
  const [shake, setShake] = useState(0);
  const [revealRow, setRevealRow] = useState(-1);
  const nav = useNavigate();

  const turns: Turn[] = useMemo(() => st.guesses.map(g => ({ guess: g, marks: scoreGuess(g, p.answer) })), [st.guesses, p.answer]);
  const won = st.guesses[st.guesses.length - 1] === p.answer;
  const lost = !won && st.guesses.length >= p.maxGuesses;
  const over = won || lost || !!session.result;

  const pool = useMemo(() => (kit ? kit.common[p.length].filter((w: string) => kit.valid.has(w)) : []), [kit, p.length]);
  const say = (msg: string) => { setToast(msg); setShake(s => s + 1); window.setTimeout(() => setToast(''), 1600); };
  const update = useCallback((next: S) => { setSt(next); session.track(next); }, [session]);
  useEffect(() => { session.track(st); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ladder = useHintLadder<HunchMove>(
    () => hunchHint(p, turns, pool, kit?.openers[p.length]),
    m => update({ ...st, draft: m.guess }),
    session.addHint,
    session.hintsAllowed,
  );

  const submit = () => {
    if (over || !kit) return;
    const g = st.draft;
    if (g.length < p.length) return say('Not enough letters');
    if (g !== p.answer && !kit.valid.has(g)) return say('Not in the word list');
    if (st.guesses.includes(g)) return say('Already guessed');
    if (p.hard) { const why = hardModeProblem(g, turns); if (why) return say(why); }
    const guesses = [...st.guesses, g];
    if (guesses.length > PAR && g !== p.answer) session.addMistake();
    ladder.close();
    setRevealRow(guesses.length - 1);
    update({ guesses, draft: '' });
    if (g === p.answer) window.setTimeout(() => session.complete(), p.length * 140 + 450);
  };
  const handlers = {
    onLetter: (ch: string) => { if (!over && st.draft.length < p.length) update({ ...st, draft: st.draft + ch }); },
    onBack: () => { if (!over) update({ ...st, draft: st.draft.slice(0, -1) }); },
    onEnter: submit,
  };
  usePhysicalKeys(!!kit && !session.paused && !session.result, handlers);

  const keyStates = useMemo(() => {
    const out: Record<string, KeyState> = {};
    const rank = { miss: 0, near: 1, hit: 2 } as const;
    for (const t of turns) t.marks.forEach((m, i) => {
      const ch = t.guess[i];
      const s: KeyState = m === 2 ? 'hit' : m === 1 ? 'near' : 'miss';
      if (!out[ch] || rank[s] > rank[out[ch]!]) out[ch] = s;
    });
    return out;
  }, [turns]);

  const nextPuzzle = async () => {
    const bank = await loadBank('hunch');
    const solved = getData().solves;
    const pool2 = bank.filter(e => e.level === entry.level);
    const nxt = pool2.find(e => !solved[`hunch:${e.id}`] && e.id !== entry.id) ?? pool2[0];
    nav(`/play/hunch/classic/${nxt.id}`);
  };

  const rowsRef = useRef<HTMLDivElement>(null);
  const board = (
    <div className="hn-wrap">
      {toast && <div className="hn-toast" role="status">{toast}</div>}
      <div ref={rowsRef} className="hn-board" style={{ ['--len' as any]: p.length }} aria-label="Guesses">
        {Array.from({ length: p.maxGuesses }, (_, r) => {
          const done = r < st.guesses.length;
          const word = done ? st.guesses[r] : r === st.guesses.length && !over ? st.draft : '';
          const marks = done ? turns[r].marks : null;
          const isCurrent = r === st.guesses.length && !over;
          return (
            <div key={r} className={'hn-row' + (isCurrent && shake ? ' shake' : '')} data-shake={isCurrent ? shake : undefined}>
              {Array.from({ length: p.length }, (_, i) => {
                const ch = word[i] ?? '';
                const m = marks?.[i];
                const cls = 'hn-tile' + (ch ? ' filled' : '') + (m === 2 ? ' hit' : m === 1 ? ' near' : m === 0 ? ' miss' : '') + (done && r === revealRow ? ' flip' : '');
                return (
                  <div key={i} className={cls} style={{ ['--i' as any]: i }} aria-label={ch ? `${ch.toUpperCase()}${m === 2 ? ', right place' : m === 1 ? ', in the word' : m === 0 ? ', not in the word' : ''}` : 'empty'}>
                    {ch.toUpperCase()}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {lost && (
        <div className="card hn-lost">
          <span className="eyebrow">Out of guesses</span>
          <div className="hn-answer">{[...p.answer].map((c, i) => <span key={i}>{c.toUpperCase()}</span>)}</div>
          <div className="row" style={{ justifyContent: 'center' }}>
            {mode === 'classic' ? <button className="btn primary" onClick={nextPuzzle}>Next word <Icon.Next /></button> : <Link className="btn primary" to="/daily">Back to Daily</Link>}
          </div>
        </div>
      )}
    </div>
  );

  const controls = err ? <p className="muted">{err}</p> : !kit ? <p className="faint" style={{ textAlign: 'center' }}>Loading words…</p> : (
    <>
      {session.hintsAllowed && !over && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn sm" onClick={ladder.open} style={{ color: 'var(--game-text)' }}><Icon.Bulb /> Coach</button>
        </div>
      )}
      <Keyboard {...handlers} states={keyStates} disabled={over} />
    </>
  );

  const side = (
    <div className="card panel">
      <h4>How to read it</h4>
      <div className="hn-legend">
        <span><i className="hn-tile filled hit">A</i>Right place</span>
        <span><i className="hn-tile filled near">B</i>In the word, elsewhere</span>
        <span><i className="hn-tile filled miss">C</i>Not in the word</span>
      </div>
      {p.hard && <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>Hard mode: letters you've found must stay in place, and found letters must be used again.</p>}
      <p className="faint" style={{ fontSize: 12.5, margin: '12px 0 0' }}>Solve within {PAR} guesses without the coach for three stars.</p>
    </div>
  );

  return (
    <PlayShell game="hunch" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); update({ guesses: [], draft: '' }); ladder.close(); }} />
  );
}
