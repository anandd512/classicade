/** Guide lessons for the word games: a stepped worked example, a quiz, and real puzzles. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/icons';
import type { CourseGame, Lesson } from '../lib/course';
import { loadLevel } from '../lib/bank';
import { getData, markWatched, recordDrill } from '../lib/store';
import { gameById } from '../lib/registry';

const MARK: Record<string, string> = { h: 'hit', n: 'near', m: 'miss', x: 'hl', b: 'bonus', '.': '' };

export function GuideExample({ game, lesson, onDone }: { game: CourseGame; lesson: Lesson; onDone: () => void }) {
  const steps = lesson.example ?? [];
  const [k, setK] = useState(0);
  useEffect(() => { if (k === steps.length - 1) markWatched(game, lesson.technique, lesson.quiz?.length ?? 0); }, [k, steps.length, game, lesson]);
  if (!steps.length) return <p className="muted">No worked example for this lesson yet.</p>;
  const s = steps[k];
  return (
    <div className="card panel guide">
      <div className="guide-rows" aria-live="polite">
        {s.rows.map((r, i) => (
          <div key={i} className="guide-row">
            <div className="guide-word">
              {[...r.word].map((ch, j) => <span key={j} className={'gt ' + (MARK[r.marks?.[j] ?? '.'] ?? '')}>{ch.toUpperCase()}</span>)}
            </div>
            {r.note && <span className="faint" style={{ fontSize: 12 }}>{r.note}</span>}
          </div>
        ))}
      </div>
      <p style={{ margin: '14px 0 0' }}>{s.caption}</p>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
        <span className="faint" style={{ fontSize: 13 }}>Step {k + 1} of {steps.length}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" disabled={k === 0} onClick={() => setK(k - 1)}><Icon.Back /> Back</button>
          {k < steps.length - 1
            ? <button className="btn sm primary" onClick={() => setK(k + 1)}>Next <Icon.Next /></button>
            : <button className="btn sm primary" onClick={onDone}>Quick quiz <Icon.Next /></button>}
        </div>
      </div>
    </div>
  );
}

export function GuideQuiz({ game, lesson, onDone }: { game: CourseGame; lesson: Lesson; onDone: () => void }) {
  const items = lesson.quiz ?? [];
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [wrong, setWrong] = useState(0);
  if (!items.length) return <p className="muted">No quiz for this lesson.</p>;
  const q = items[k];
  const choose = (i: number) => {
    if (picked !== null && picked === q.answer) return;
    setPicked(i);
    if (i === q.answer) recordDrill(game, lesson.technique, k, { ok: true, mistakes: wrong, shown: false }, items.length);
    else setWrong(w => w + 1);
  };
  const done = picked === q.answer;
  return (
    <div className="card panel quiz">
      <div className="eyebrow">Question {k + 1} of {items.length}</div>
      <h3 style={{ fontSize: 20, margin: '6px 0 12px' }}>{q.q}</h3>
      <div className="quiz-options">
        {q.options.map((o, i) => (
          <button key={i} className={'quiz-opt' + (picked === i ? (i === q.answer ? ' right' : ' wrong') : '')} onClick={() => choose(i)} aria-pressed={picked === i}>
            {o}
          </button>
        ))}
      </div>
      {picked !== null && <p className={done ? '' : 'muted'} style={{ margin: '12px 0 0' }}>{done ? <><Icon.Check width={16} style={{ color: 'var(--good)', verticalAlign: -3 }} /> {q.why}</> : 'Not quite. Try another answer.'}</p>}
      {done && (
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          {k < items.length - 1
            ? <button className="btn primary" onClick={() => { setK(k + 1); setPicked(null); setWrong(0); }}>Next question <Icon.Next /></button>
            : <button className="btn primary" onClick={onDone}>Try it in a puzzle <Icon.Next /></button>}
        </div>
      )}
    </div>
  );
}

export function GuideApply({ game, lesson }: { game: CourseGame; lesson: Lesson }) {
  const [ids, setIds] = useState<string[] | null>(null);
  const meta = gameById(game)!;
  useEffect(() => {
    loadLevel(game, lesson.level).then(pool => {
      const solved = getData().solves;
      const fits = pool.filter(e => e.grade.hardest === lesson.technique || Object.keys(e.grade.techniques ?? {}).includes(lesson.technique));
      const list = (fits.length >= 3 ? fits : pool).filter(e => !solved[`${game}:${e.id}`]).slice(0, 3);
      setIds(list.map(e => e.id));
    }).catch(() => setIds([]));
  }, [game, lesson]);
  if (!ids) return <p className="faint">Finding puzzles…</p>;
  if (!ids.length) return <p className="muted">{meta.name} puzzles at this level aren't available yet.</p>;
  return (
    <div className="lesson-apply">
      <p className="muted">Put {lesson.title.toLowerCase()} to work in a real {meta.name} puzzle.</p>
      <div className="grid" style={{ gap: 8 }}>
        {ids.map((id, i) => (
          <Link key={id} className="card rung lesson-row" to={`/play/${game}/classic/${id}`}>
            <span className="status-dot" />
            <div><h3>Puzzle {i + 1}</h3><div className="meta">#{id}</div></div>
            <span className="chip game">Play <Icon.Next /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}
