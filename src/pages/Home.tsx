import { Link } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { GAMES } from '../lib/registry';
import { dailyLevel, dateKey, dayNumber, parseKey, WEEKDAY } from '../lib/daily';
import { LEVELS } from '../engine/types';
import { fmtTime } from '../lib/format';
import { streakInfo, totals, useStore } from '../lib/store';

export function DailyCard() {
  const today = dateKey();
  const d = useStore(s => s);
  const done = d.daily[today] ?? {};
  const playable = GAMES.filter(g => g.available);
  const solvedCount = playable.filter(g => done[g.id]).length;
  const streak = streakInfo(d);
  const lvl = LEVELS[dailyLevel('sudoku', today) - 1];
  return (
    <div className="card daily-card">
      <div className="daily-head">
        <div>
          <div className="eyebrow">Daily #{dayNumber(today)} · {WEEKDAY[parseKey(today).getDay()]}</div>
          <h2 style={{ marginTop: 4 }}>Today's Set</h2>
          <div className="muted" style={{ fontSize: 13.5 }}>{solvedCount}/{playable.length} solved · today is <b style={{ color: 'var(--text)' }}>{lvl.name}</b></div>
        </div>
        <span className={'chip streak' + (streak.current ? '' : ' cold')} style={{ height: 34, fontSize: 14 }}><Icon.Flame /> {streak.current} day{streak.current === 1 ? '' : 's'}</span>
      </div>
      <div className="daily-tiles">
        {GAMES.map(g => {
          const rec = done[g.id];
          return (
            <Link key={g.id} to={`/play/${g.id}/daily`} className={'daily-tile' + (rec ? ' done' : '') + (g.available ? '' : ' soon')} style={{ ['--c' as any]: g.color }}>
              {rec && <Icon.Check className="check" />}
              <GameGlyph id={g.id} className="glyph" />
              <span className="label">{g.name}</span>
              <span className="status">{rec ? fmtTime(rec.time) : g.available ? 'Play' : 'Soon'}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function Home() {
  const d = useStore(s => s);
  const t = totals(d);
  const streak = streakInfo(d);
  const saves = Object.entries(d.saves).sort((a, b) => b[1].updated - a[1].updated).slice(0, 3);
  return (
    <div className="container page">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">{parseKey(dateKey()).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <h1>Classic puzzles, <em>mastered.</em></h1>
          <p className="muted" style={{ fontSize: 17, margin: 0, maxWidth: 520 }}>
            Logic puzzles and word games, hand-graded from beginner to world-class, with a coach that teaches the technique instead of giving away the answer.
          </p>
          <div className="row wrap">
            <Link to="/daily" className="btn primary" style={{ ['--game' as any]: 'var(--c-sudoku)' }}><Icon.Calendar /> Play today's set</Link>
            <a href="#games" className="btn"><Icon.Grid /> All games</a>
          </div>
        </div>
        <DailyCard />
      </section>

      {saves.length > 0 && (
        <>
          <div className="section-head"><h2>Continue</h2></div>
          <div className="games-grid">
            {saves.map(([k, s]) => {
              const [game, mode, id] = k.split(':');
              const g = GAMES.find(x => x.id === game)!;
              return (
                <Link key={k} to={mode === 'daily' ? `/play/${game}/daily` : `/play/${game}/${mode}/${id}`} className="card game-card" style={{ ['--c' as any]: g.color, minHeight: 0 }}>
                  <div className="row"><GameGlyph id={g.id} className="glyph" /><div><h3>{g.name}</h3><div className="faint" style={{ fontSize: 12.5 }}>{mode === 'daily' ? 'Daily' : mode === 'archive' ? `Daily archive · ${id}` : `Puzzle ${id}`}</div></div></div>
                  <div className="foot"><span className="chip"><Icon.Clock /> {fmtTime(s.elapsed)}</span><span className="chip game">Resume <Icon.Next /></span></div>
                </Link>
              );
            })}
          </div>
        </>
      )}

      <div className="section-head" id="games"><h2>The games</h2><span className="faint" style={{ fontSize: 13 }}>{GAMES.filter(g => g.available).length} live · more every phase</span></div>
      <div className="games-grid">
        {GAMES.map(g => (
          <Link key={g.id} to={`/g/${g.id}`} className={'card game-card' + (g.available ? '' : ' soon')} style={{ ['--c' as any]: g.color }}>
            {!g.available && <span className="chip ribbon"><Icon.Lock /> {g.phase}</span>}
            <GameGlyph id={g.id} className="glyph" />
            <h3>{g.name}</h3>
            <p>{g.tagline}</p>
            <div className="foot">
              {g.available ? <span className="chip game">5 levels · Daily</span> : <span className="chip">Coming soon</span>}
            </div>
          </Link>
        ))}
      </div>

      <div className="section-head"><h2>Your record</h2><Link to="/me" className="faint" style={{ fontSize: 13 }}>Full stats →</Link></div>
      <div className="stats-strip">
        <div className="card stat"><div className="v">{t.solved}</div><div className="k">Puzzles solved</div></div>
        <div className="card stat"><div className="v">{t.threeStar}</div><div className="k">Flawless solves</div></div>
        <div className="card stat"><div className="v">{streak.current}</div><div className="k">Current streak</div></div>
        <div className="card stat"><div className="v">{streak.best}</div><div className="k">Best streak</div></div>
      </div>
    </div>
  );
}
