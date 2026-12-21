import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BankEntry } from '../../engine/types';
import { morphHint, oneApart, type MorphMove, type MorphPuzzle } from '../../engine/morph/morph';
import { PlayShell, useHintLadder, usePlaySession } from '../../components/play';
import Keyboard, { usePhysicalKeys } from '../../components/Keyboard';
import { Icon } from '../../components/icons';
import { loadWordKit, type WordKit } from '../../lib/words';
import type { Mode } from '../../lib/store';
import './morph.css';

interface S { steps: string[]; draft: string; sel: number }

export default function MorphGame({ entry, mode, dailyKey }: { entry: BankEntry<MorphPuzzle>; mode: Mode; dailyKey?: string }) {
  const p = entry.puzzle;
  const n = p.start.length;
  const session = usePlaySession<S>({ game: 'morph', mode, entry, dailyKey });
  const [kit, setKit] = useState<WordKit | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadWordKit().then(setKit).catch(e => setErr(e.message)); }, []);
  const firstSel = (w: string) => Math.max(0, [...w].findIndex((c, i) => c !== p.end[i]));
  const [st, setSt] = useState<S>(() => session.saved ?? { steps: [], draft: p.start, sel: firstSel(p.start) });
  const [toast, setToast] = useState('');
  const [shake, setShake] = useState(0);

  const cur = st.steps.length ? st.steps[st.steps.length - 1] : p.start;
  const won = cur === p.end;
  const over = won || !!session.result;
  const common = useMemo(() => (kit ? new Set<string>(kit.common[n]) : new Set<string>()), [kit, n]);
  const say = (msg: string) => { setToast(msg); setShake(s => s + 1); window.setTimeout(() => setToast(''), 1600); };
  const update = useCallback((next: S) => { setSt(next); session.track(next); }, [session]);
  useEffect(() => { session.track(st); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ladder = useHintLadder<MorphMove>(
    () => morphHint(p, st.steps, common, kit?.valid ?? new Set()),
    m => { if (m.word) update({ ...st, draft: m.word, sel: [...m.word].findIndex((c, i) => c !== cur[i]) }); },
    session.addHint,
    session.hintsAllowed,
  );

  const submit = () => {
    if (over || !kit) return;
    const w = st.draft;
    if (w === cur) return say('Change one letter first');
    if (!oneApart(cur, w)) return say('Change exactly one letter');
    if (w !== p.end && !kit.valid.has(w)) return say(`${w.toUpperCase()} isn't a word`);
    if (w === p.start || st.steps.includes(w)) return say('Already on your ladder');
    const steps = [...st.steps, w];
    if (steps.length > p.par) session.addMistake();
    ladder.close();
    update({ steps, draft: w, sel: firstSel(w) });
    if (w === p.end) window.setTimeout(() => session.complete(), 450);
  };
  const handlers = {
    onLetter: (ch: string) => {
      if (over) return;
      const draft = st.draft.slice(0, st.sel) + ch + st.draft.slice(st.sel + 1);
      // A second change resets the first: the row only ever differs in the selected letter.
      const base = cur.slice(0, st.sel) + ch + cur.slice(st.sel + 1);
      update({ ...st, draft: oneApart(cur, draft) || draft === cur ? draft : base });
    },
    onBack: () => { if (!over) update({ ...st, draft: cur }); },
    onEnter: submit,
    onOther: (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') update({ ...st, sel: Math.max(0, st.sel - 1) });
      if (e.key === 'ArrowRight') update({ ...st, sel: Math.min(n - 1, st.sel + 1) });
    },
  };
  usePhysicalKeys(!!kit && !session.paused && !session.result, handlers);

  const undo = () => {
    if (!st.steps.length || over) return;
    const steps = st.steps.slice(0, -1);
    const back = steps.length ? steps[steps.length - 1] : p.start;
    ladder.close();
    update({ steps, draft: back, sel: firstSel(back) });
  };

  const Word = ({ word, kind, editable }: { word: string; kind: 'start' | 'step' | 'end' | 'draft'; editable?: boolean }) => (
    <div className={`mp-row ${kind}` + (editable && shake ? ' shake' : '')} data-shake={editable ? shake : undefined}>
      {[...word].map((c, i) => {
        const match = kind !== 'end' && c === p.end[i];
        const changed = editable && c !== cur[i];
        return (
          <button key={i} type="button" tabIndex={editable ? 0 : -1} disabled={!editable}
            className={'mp-tile' + (match ? ' match' : '') + (editable && i === st.sel ? ' sel' : '') + (changed ? ' changed' : '')}
            onClick={editable ? () => update({ ...st, sel: i }) : undefined} aria-label={`${c.toUpperCase()}${editable ? `, letter ${i + 1}` : ''}`}>
            {c.toUpperCase()}
          </button>
        );
      })}
    </div>
  );

  const board = (
    <div className="mp-wrap">
      {toast && <div className="hn-toast mp-toast" role="status">{toast}</div>}
      <div className="mp-head">
        <span className="chip">Par {p.par}</span>
        <span className={'chip' + (st.steps.length > p.par ? ' over' : '')}>{st.steps.length} step{st.steps.length === 1 ? '' : 's'}</span>
      </div>
      <div className="mp-ladder" style={{ ['--n' as any]: n }}>
        <Word word={p.start} kind="start" />
        {st.steps.filter(w => w !== p.end).map((w, i) => <Word key={i} word={w} kind="step" />)}
        {!won && <Word word={st.draft} kind="draft" editable />}
        <div className="mp-gap" aria-hidden>
          {Array.from({ length: Math.max(0, p.par - st.steps.length - 1) }, (_, i) => <i key={i} />)}
        </div>
        <Word word={p.end} kind={won ? 'step' : 'end'} />
      </div>
      {won && p.path?.length > 0 && (
        <div className="mp-par card" aria-label="Shortest route">
          <span className="eyebrow">{st.steps.length <= p.par ? 'You matched par' : `Par route · ${p.par} steps`}</span>
          <div className="mp-route">{[p.start, ...p.path.filter(w => w !== p.start)].map((w, i) => <span key={i}>{w.toUpperCase()}</span>)}</div>
        </div>
      )}
    </div>
  );

  const controls = err ? <p className="muted">{err}</p> : !kit ? <p className="faint" style={{ textAlign: 'center' }}>Loading words…</p> : (
    <>
      <div className="row" style={{ justifyContent: 'center', marginTop: 14, gap: 8 }}>
        <button className="btn sm" onClick={undo} disabled={!st.steps.length || over}><Icon.Undo /> Undo step</button>
        {session.hintsAllowed && !over && <button className="btn sm" onClick={ladder.open} style={{ color: 'var(--game-text)' }}><Icon.Bulb /> Coach</button>}
      </div>
      <Keyboard {...handlers} disabled={over} enterLabel="Add step" />
    </>
  );

  const side = (
    <div className="card panel">
      <h4>How to play</h4>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        <span className="touch-only">Tap the letter to change, pick its replacement, then Enter.</span>
        <span className="mouse-only">Click a letter (or use ← →), type its replacement, then Enter. Backspace resets the row.</span>
      </p>
      <p className="faint" style={{ fontSize: 12.5, margin: '10px 0 0' }}>Highlighted letters already match the target. Finish within par for three stars.</p>
    </div>
  );

  return (
    <PlayShell game="morph" entry={entry} mode={mode} session={session} ladder={ladder} board={board} controls={controls} side={side}
      onRestart={() => { session.restart(); update({ steps: [], draft: p.start, sel: firstSel(p.start) }); ladder.close(); }} />
  );
}
