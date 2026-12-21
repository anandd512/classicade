import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { RequireSignIn } from '../components/SignIn';
import { LEVELS } from '../engine/types';
import { allLessons, COURSES, courseFor, lessonBySlug, slug, type CourseGame, type Lesson } from '../lib/course';
import { gameById } from '../lib/registry';
import { lessonKey, markWatched, recordDrill, useStore, type LessonProgress } from '../lib/store';
import { loadLessons, splitPositions, type LessonData } from '../learn/lessons';
import { Drill, LessonPlayer } from '../learn/Practice';
import { GuideApply, GuideExample, GuideQuiz } from '../learn/Guide';
import { levelOfId } from '../lib/bank';

function useLearn(game: string) {
  return useStore(d => {
    const out: Record<string, LessonProgress | undefined> = {};
    for (const l of allLessons(game)) out[l.technique] = d.learn[lessonKey(game, l.technique)];
    return JSON.stringify(out);
  });
}
const parse = (s: string) => JSON.parse(s) as Record<string, LessonProgress | undefined>;

function StatusDot({ p }: { p?: LessonProgress }) {
  if (p?.mastered) return <span className="status-dot done" title="Mastered"><Icon.Check /></span>;
  if (p?.watched || (p && Object.keys(p.drills).length)) return <span className="status-dot half" title="In progress" />;
  return <span className="status-dot" title="Not started" />;
}

function Ring({ value, size = 54 }: { value: number; size?: number }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-3)" strokeWidth="5" fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--game)" strokeWidth="5" fill="none" strokeLinecap="round"
        strokeDasharray={`${c * value} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" fontSize="12" fontWeight="700" fill="currentColor">{Math.round(value * 100)}%</text>
    </svg>
  );
}

const nextLesson = (game: string, prog: Record<string, LessonProgress | undefined>) => allLessons(game).find(l => !prog[l.technique]?.mastered) ?? allLessons(game)[0];

// ================================================================ hub
export function LearnHub() {
  return (
    <div className="container page">
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Practice</div>
        <h1 style={{ fontSize: 'clamp(30px, 4.6vw, 46px)', marginTop: 6 }}>From beginner to world-class, one technique at a time.</h1>
        <p className="muted" style={{ maxWidth: 680, fontSize: 16 }}>
          Every lesson teaches one technique: what it is and why it always works. Logic lessons then show it step by step on a real puzzle and drill it; word-game lessons work through an example and finish with a short quiz.
        </p>
      </section>
      <div className="games-grid">
        {COURSES.map(c => <CourseCard key={c.game} game={c.game} />)}
      </div>
      <div className="section-head"><h2>How a lesson works</h2></div>
      <div className="rules">
        {[['Learn', 'The idea in plain words, and why it is always right.'], ['Watch', 'A narrated demonstration on a real position (logic games), or a worked example (word games).'], ['Practice', 'Drills where this technique is the next move, or a short quiz. Instant feedback.'], ['Apply', 'Full puzzles from the bank that need it.']].map(([t, d], i) => (
          <div key={t} className="card rule"><b>{i + 1}</b><span><strong>{t}.</strong> {d}</span></div>
        ))}
      </div>
    </div>
  );
}

function CourseCard({ game }: { game: CourseGame }) {
  const meta = gameById(game)!;
  const prog = parse(useLearn(game));
  const lessons = allLessons(game);
  const mastered = lessons.filter(l => prog[l.technique]?.mastered).length;
  const next = nextLesson(game, prog);
  return (
    <Link to={`/learn/${game}`} className="card game-card" style={{ ['--c' as any]: meta.color, ['--game' as any]: meta.color }}>
      <div className="row" style={{ justifyContent: 'space-between', position: 'relative', zIndex: 1 }}>
        <GameGlyph id={game} className="glyph" />
        <Ring value={mastered / lessons.length} />
      </div>
      <h3>{meta.name}</h3>
      <p>{courseFor(game)!.intro}</p>
      <div className="foot">
        <span className="chip">{lessons.length} lessons · {mastered} mastered</span>
        <span className="chip game">{mastered ? 'Continue' : 'Start'}: {next.title}</span>
      </div>
    </Link>
  );
}

// ================================================================ course outline
export function CoursePage() {
  const { game } = useParams() as { game: CourseGame };
  const course = courseFor(game);
  const meta = gameById(game);
  const prog = parse(useLearn(game));
  if (!course || !meta) return <div className="container page"><h1>No such course</h1></div>;
  const lessons = allLessons(game);
  const mastered = lessons.filter(l => prog[l.technique]?.mastered).length;
  const next = nextLesson(game, prog);
  return (
    <div className="container page" style={{ ['--game' as any]: meta.color }}>
      <div className="hub-head">
        <GameGlyph id={game} className="glyph" />
        <div>
          <Link to="/learn" className="faint" style={{ fontSize: 13 }}>← All courses</Link>
          <h1>{meta.name} course</h1>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 16 }}>{course.intro}</p>
        </div>
      </div>
      <div className="card panel row wrap" style={{ justifyContent: 'space-between', marginTop: 12, padding: 18 }}>
        <div className="row"><Ring value={mastered / lessons.length} size={60} /><div><b>{mastered} of {lessons.length} mastered</b><div className="faint" style={{ fontSize: 13 }}>Lessons are open in any order. This is the recommended path.</div></div></div>
        <Link className="btn primary" to={`/learn/${game}/${slug(next.technique)}`}>{mastered ? 'Continue' : 'Start'}: {next.title} <Icon.Next /></Link>
      </div>
      {course.modules.map((m, mi) => (
        <section key={m.title}>
          <div className="section-head"><h2><span className="faint" style={{ fontSize: 16, marginRight: 8 }}>{mi + 1}</span>{m.title}</h2></div>
          <p className="muted" style={{ marginTop: -6, maxWidth: 760 }}>{m.blurb}</p>
          <div className="ladder">
            {m.lessons.map(l => (
              <Link key={l.technique} to={`/learn/${game}/${slug(l.technique)}`} className="card rung lesson-row">
                <StatusDot p={prog[l.technique]} />
                <div><h3>{l.title}</h3><div className="meta">{l.summary}</div></div>
                <span className="chip game">{LEVELS[l.level - 1].name}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ================================================================ lesson
type Tab = 'learn' | 'watch' | 'practice' | 'apply';

export function LessonPage() {
  const { game, lesson: lessonSlug } = useParams() as { game: CourseGame; lesson: string };
  const lesson = lessonBySlug(game, lessonSlug);
  const meta = gameById(game);
  const [params, setParams] = useSearchParams();
  const tab = (['learn', 'watch', 'practice', 'apply'].includes(params.get('tab') ?? '') ? params.get('tab') : 'learn') as Tab;
  const setTab = (t: Tab) => setParams(p => { p.set('tab', t); return p; }, { replace: true });
  const prog = parse(useLearn(game));
  if (!lesson || !meta) return <div className="container page"><h1>No such lesson</h1><Link to="/learn">All courses</Link></div>;
  const p = prog[lesson.technique];
  const lessons = allLessons(game);
  const idx = lessons.indexOf(lesson);
  const prev = lessons[idx - 1], next = lessons[idx + 1];
  const guide = lesson?.task === 'guide';
  const tabs: [Tab, string, boolean][] = [
    ['learn', 'Learn', true], ['watch', guide ? 'Example' : 'Watch', !!p?.watched], ['practice', guide ? 'Quiz' : 'Practice', !!p?.mastered], ['apply', 'Apply', false],
  ];

  return (
    <div className="container page lesson-page" style={{ ['--game' as any]: meta.color }}>
      <div className="lesson-head">
        <Link to={`/learn/${game}`} className="faint" style={{ fontSize: 13 }}>← {meta.name} course · lesson {idx + 1} of {lessons.length}</Link>
        <div className="row wrap" style={{ gap: 10, marginTop: 6 }}>
          <h1>{lesson.title}</h1>
          <span className="chip game">{LEVELS[lesson.level - 1].name}</span>
          {p?.mastered && <span className="chip" style={{ color: 'var(--good)' }}><Icon.Check /> Mastered</span>}
        </div>
        <p className="muted" style={{ margin: '4px 0 0', fontSize: 16 }}>{lesson.summary}</p>
      </div>
      <div className="seg lesson-tabs" role="tablist">
        {tabs.map(([t, label, ok], i) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {ok && t !== 'learn' ? <Icon.Check /> : <span className="tab-n">{i + 1}</span>}{label}
          </button>
        ))}
      </div>

      {tab === 'learn' && <LearnTab lesson={lesson} onNext={() => setTab('watch')} />}
      {tab !== 'learn' && guide && <LessonContent game={game} lesson={lesson} tab={tab} setTab={setTab} />}
      {tab !== 'learn' && !guide && (
        <RequireSignIn compact title={`Sign in to ${tab === 'watch' ? 'watch the demonstration' : tab === 'practice' ? 'practise' : 'play'}`}
          detail="Lessons are free. Your account keeps your progress through every course.">
          <LessonContent game={game} lesson={lesson} tab={tab} setTab={setTab} />
        </RequireSignIn>
      )}

      <div className="row lesson-nav">
        {prev ? <Link className="btn ghost" to={`/learn/${game}/${slug(prev.technique)}`}><Icon.Back /> {prev.title}</Link> : <span />}
        <span className="spacer" />
        {next && <Link className="btn" to={`/learn/${game}/${slug(next.technique)}`}>{next.title} <Icon.Next /></Link>}
      </div>
    </div>
  );
}

function LearnTab({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  return (
    <div className="lesson-learn">
      <div className="card panel">
        <h4>The idea</h4>
        {lesson.concept.map((c, i) => <p key={i}>{c}</p>)}
      </div>
      <div className="card panel why">
        <h4>Why it always works</h4>
        <p>{lesson.why}</p>
      </div>
      <div className="card panel">
        <h4>How to spot it</h4>
        <ul className="perks">{lesson.spot.map((s, i) => <li key={i}><Icon.Check /> {s}</li>)}</ul>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn primary" onClick={onNext}><Icon.Play /> {lesson.task === 'guide' ? 'See an example' : 'Watch it in action'}</button>
      </div>
    </div>
  );
}

function LessonContent(props: { game: CourseGame; lesson: Lesson; tab: Tab; setTab: (t: Tab) => void }) {
  const { game, lesson, tab, setTab } = props;
  if (lesson.task === 'guide') {
    if (tab === 'watch') return <GuideExample game={game} lesson={lesson} onDone={() => setTab('practice')} />;
    if (tab === 'practice') return <GuideQuiz game={game} lesson={lesson} onDone={() => setTab('apply')} />;
    return <GuideApply game={game} lesson={lesson} />;
  }
  return <SolverLessonContent {...props} />;
}

function SolverLessonContent({ game, lesson, tab, setTab }: { game: CourseGame; lesson: Lesson; tab: Tab; setTab: (t: Tab) => void }) {
  const [data, setData] = useState<LessonData | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { setData(null); loadLessons(game).then(d => setData(d[lesson.technique] ?? { positions: [], apply: [] })).catch(e => setErr(e.message)); }, [game, lesson]);
  const { demos, drills } = useMemo(() => splitPositions(data?.positions ?? []), [data]);
  const onWatched = useCallback(() => markWatched(game, lesson.technique, drills.length), [game, lesson, drills.length]);
  if (err) return <p className="muted">{err}</p>;
  if (!data) return <p className="faint">Loading the lesson…</p>;
  if (tab === 'watch') return demos.length
    ? <div className="lesson-watch"><LessonPlayer game={game} lesson={lesson} demos={demos} onWatched={onWatched} />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="btn primary" onClick={() => setTab(drills.length ? 'practice' : 'apply')}>{drills.length ? 'Now you try' : 'Try it in a puzzle'} <Icon.Next /></button>
        </div></div>
    : <p className="muted">No demonstration for this technique yet.</p>;
  if (tab === 'practice') return <DrillRun game={game} lesson={lesson} drills={drills} onDone={() => setTab('apply')} />;
  return <ApplyTab game={game} lesson={lesson} ids={data.apply} />;
}

function DrillRun({ game, lesson, drills, onDone }: { game: CourseGame; lesson: Lesson; drills: LessonData['positions']; onDone: () => void }) {
  const prog = parse(useLearn(game))[lesson.technique];
  const firstOpen = drills.findIndex((_, i) => !prog?.drills[i]?.ok || prog.drills[i].shown);
  const [k, setK] = useState(firstOpen >= 0 ? firstOpen : 0);
  const [answered, setAnswered] = useState(false);
  if (!drills.length) return (
    <div className="card soon-panel"><Icon.Star width={28} /><h3 style={{ fontSize: 20 }}>Too rare to drill</h3>
      <p className="muted" style={{ margin: 0, maxWidth: 520 }}>{lesson.title} turns up so rarely that even thousands of graded puzzles gave us just one clean example. Watching the demonstration completes this lesson.</p></div>
  );
  return (
    <div className="lesson-practice">
      <div className="row drill-steps">
        {drills.map((_, i) => {
          const r = prog?.drills[i];
          return <button key={i} className={'drill-dot' + (i === k ? ' on' : '') + (r?.ok && !r.shown ? ' ok' : r?.shown ? ' shown' : '')} onClick={() => { setK(i); setAnswered(false); }} aria-label={`Drill ${i + 1}`}>{i + 1}</button>;
        })}
        <span className="faint" style={{ fontSize: 13, marginLeft: 6 }}>Drill {k + 1} of {drills.length}</span>
      </div>
      <Drill key={k} game={game} lesson={lesson} pos={drills[k]} onResult={r => { recordDrill(game, lesson.technique, k, r, drills.length); setAnswered(true); }} />
      {answered && (
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
          {k < drills.length - 1
            ? <button className="btn primary" onClick={() => { setK(k + 1); setAnswered(false); }}>Next drill <Icon.Next /></button>
            : <button className="btn primary" onClick={onDone}>Use it in a real puzzle <Icon.Next /></button>}
        </div>
      )}
      {prog?.mastered && <p className="badge-pb" style={{ marginTop: 12 }}><Icon.Trophy width={16} /> Lesson mastered</p>}
    </div>
  );
}

function ApplyTab({ game, lesson, ids }: { game: CourseGame; lesson: Lesson; ids: string[] }) {
  const nav = useNavigate();
  const levels: Record<string, number> = Object.fromEntries(ids.map(id => [id, levelOfId(id) ?? 0]));
  if (!ids.length) return <p className="muted">This technique is too rare to appear in our puzzle bank yet. You'll meet it in World-Class puzzles.</p>;
  return (
    <div className="lesson-apply">
      <p className="muted">These puzzles from the bank need the {lesson.title} at least once. Use the hint coach if you get stuck: it will point to the technique when it's the next step.</p>
      <div className="grid" style={{ gap: 10 }}>
        {ids.map((id, i) => (
          <button key={id} className="card cal-game" onClick={() => nav(`/play/${game}/classic/${id}`)} style={{ textAlign: 'left' }}>
            <GameGlyph id={game} className="glyph" />
            <div><b>Puzzle {i + 1}</b><div className="faint" style={{ fontSize: 12.5 }}>#{id}{levels[id] ? ` · ${LEVELS[levels[id] - 1].name}` : ''}</div></div>
            <span className="chip game">Play <Icon.Next /></span>
          </button>
        ))}
      </div>
    </div>
  );
}
