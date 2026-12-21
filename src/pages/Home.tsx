import { Link } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { GAMES, type GameId } from '../lib/registry';
import { dailyLevel, dateKey, dayNumber, parseKey, WEEKDAY } from '../lib/daily';
import { LEVELS } from '../engine/types';
import { fmtTime } from '../lib/format';
import { levelProgress, streakInfo, totals, useStore } from '../lib/store';
import { ratingFor, ratingLabel, recommendedLevel } from '../lib/rating';
import { activeEvent, eventProgress } from '../lib/achievements';
import { useT } from '../lib/i18n';
import { useAuth } from '../lib/api';
import { GUEST_CLASSIC_MAX } from '../lib/bank';

const LIVE = () => GAMES.filter(g => g.available);

export function DailyCard() {
  const today = dateKey();
  const d = useStore(s => s);
  const T = useT();
  const done = d.daily[today] ?? {};
  const playable = LIVE();
  const solvedCount = playable.filter(g => done[g.id]).length;
  const streak = streakInfo(d);
  const lvl = LEVELS[dailyLevel('sudoku', today) - 1];
  return (
    <div className="card daily-card">
      <div className="daily-head">
        <div>
          <div className="eyebrow">Daily #{dayNumber(today)} · {WEEKDAY[parseKey(today).getDay()]}</div>
          <h2 style={{ marginTop: 4 }}>{T('daily.title')}</h2>
          <div className="muted" style={{ fontSize: 13.5 }}>{solvedCount}/{playable.length} {T('daily.solved')} · {lvl.name}</div>
        </div>
        <span className={'chip streak' + (streak.current ? '' : ' cold')} style={{ height: 34, fontSize: 14 }}><Icon.Flame /> {streak.current}</span>
      </div>
      <div className="daily-tiles">
        {playable.map(g => {
          const rec = done[g.id];
          return (
            <Link key={g.id} to={`/play/${g.id}/daily`} className={'daily-tile' + (rec ? ' done' : '')} style={{ ['--c' as any]: g.color }} aria-label={`${g.name} daily${rec ? `, solved in ${fmtTime(rec.time)}` : ''}`}>
              {rec && <Icon.Check className="check" />}
              <GameGlyph id={g.id} className="glyph" />
              <span className="label">{g.name}</span>
              <span className="status">{rec ? fmtTime(rec.time) : 'Play'}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** The most useful next step for this player: a level stretch in the game they play most. */
function Recommended() {
  const d = useStore(s => s);
  const T = useT();
  const signedIn = !!useAuth().me;
  const counts = LIVE().map(g => ({ g, n: Object.keys(d.solves).filter(k => k.startsWith(g.id + ':')).length })).sort((a, b) => b.n - a.n);
  const picks = counts.filter(c => c.n > 0).slice(0, 2);
  if (!picks.length) return null;
  return (
    <>
      <div className="section-head"><h2>{T('home.recommended')}</h2></div>
      <div className="rec-row">
        {picks.map(({ g }) => {
          const rec = recommendedLevel(d.solves, g.id);
          const lvl = Math.min(rec.level, signedIn ? 5 : GUEST_CLASSIC_MAX);
          const { rating } = ratingFor(d.solves, g.id);
          return (
            <Link key={g.id} to={`/g/${g.id}?level=${lvl}`} className="card rec-card" style={{ ['--c' as any]: g.color }}>
              <GameGlyph id={g.id} className="glyph" />
              <div style={{ minWidth: 0 }}>
                <b>{g.name} · {LEVELS[lvl - 1].name}</b>
                <div className="faint" style={{ fontSize: 12.5 }}>{rec.why} · rating {rating}</div>
              </div>
              <Icon.Next />
            </Link>
          );
        })}
      </div>
    </>
  );
}

function EventBanner() {
  const d = useStore(s => s);
  const e = activeEvent();
  if (!e) return null;
  const p = eventProgress(d, e);
  return (
    <Link to="/daily" className="card event-banner" style={{ ['--c' as any]: e.color }}>
      <Icon.Snow width={22} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <b>{e.name}</b> <span className="faint" style={{ fontSize: 12.5 }}>· until {parseKey(e.to).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
        <div className="muted" style={{ fontSize: 13 }}>{e.blurb}</div>
        <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${(p.done / e.goal) * 100}%` }} /></div>
      </div>
      <span className="mono" style={{ fontSize: 13 }}>{p.done}/{e.goal}</span>
    </Link>
  );
}

function gameLine(d: ReturnType<typeof useStore<any>>, id: GameId) {
  let solved = 0;
  for (const l of LEVELS) solved += levelProgress(d, id, l.id).solved;
  return { solved, skill: solved ? ratingLabel(ratingFor(d.solves, id).rating) : '' };
}

export default function Home() {
  const d = useStore(s => s);
  const T = useT();
  const t = totals(d);
  const streak = streakInfo(d);
  const saves = Object.entries(d.saves).sort((a, b) => b[1].updated - a[1].updated).slice(0, 6);
  return (
    <div className="container page home">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">{parseKey(dateKey()).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <h1>{T('home.title1')} <em>{T('home.title2')}</em></h1>
          <p className="muted hero-lede">{T('home.lede')}</p>
          <div className="row wrap">
            <Link to="/daily" className="btn primary" style={{ ['--game' as any]: 'var(--c-sudoku)' }}><Icon.Calendar /> {T('home.playToday')}</Link>
            <a href="#games" className="btn"><Icon.Grid /> {T('home.allGames')}</a>
          </div>
        </div>
        <DailyCard />
      </section>

      {saves.length > 0 && (
        <>
          <div className="section-head"><h2>{T('home.continue')}</h2></div>
          <div className="continue-rail" role="list">
            {saves.map(([k, s]) => {
              const [game, mode, id] = k.split(':');
              const g = GAMES.find(x => x.id === game);
              if (!g) return null;
              return (
                <Link role="listitem" key={k} to={mode === 'daily' ? `/play/${game}/daily` : `/play/${game}/${mode}/${id}`} className="card continue-card" style={{ ['--c' as any]: g.color }}>
                  <GameGlyph id={g.id} className="glyph" />
                  <div style={{ minWidth: 0 }}>
                    <b>{g.name}</b>
                    <div className="faint" style={{ fontSize: 12 }}>{mode === 'daily' ? 'Daily' : mode === 'archive' ? `Archive · ${id}` : `#${id}`} · {fmtTime(s.elapsed)}</div>
                  </div>
                  <Icon.Play width={16} />
                </Link>
              );
            })}
          </div>
        </>
      )}

      <EventBanner />
      <Recommended />

      <div className="section-head" id="games"><h2>{T('home.games')}</h2><span className="faint" style={{ fontSize: 13 }}>{LIVE().length} games · 5 levels each</span></div>
      <div className="games-grid compact-mobile">
        {LIVE().map(g => {
          const line = gameLine(d, g.id);
          return (
            <Link key={g.id} to={`/g/${g.id}`} className="card game-card" style={{ ['--c' as any]: g.color }}>
              <GameGlyph id={g.id} className="glyph" />
              <h3>{g.name}</h3>
              <p>{g.tagline}</p>
              <div className="foot">
                {line.solved
                  ? <span className="chip game">{line.solved} solved · {line.skill}</span>
                  : <span className="chip">New</span>}
              </div>
            </Link>
          );
        })}
      </div>

      <div className="section-head"><h2>{T('home.record')}</h2><Link to="/me" className="faint" style={{ fontSize: 13 }}>{T('home.fullStats')}</Link></div>
      <div className="stats-strip">
        <div className="card stat"><div className="v">{t.solved}</div><div className="k">Puzzles solved</div></div>
        <div className="card stat"><div className="v">{t.threeStar}</div><div className="k">Flawless solves</div></div>
        <div className="card stat"><div className="v">{streak.current}</div><div className="k">Current streak</div></div>
        <div className="card stat"><div className="v">{streak.best}</div><div className="k">Best streak</div></div>
      </div>
    </div>
  );
}
