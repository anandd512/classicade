import { Link } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { GAMES } from '../lib/registry';
import { addDays, dailyLevel, dateKey, dayNumber, parseKey, WEEKDAY } from '../lib/daily';
import { LEVELS } from '../engine/types';
import { fmtTime } from '../lib/format';
import { gameStreak, streakInfo, useStore } from '../lib/store';

export default function Daily() {
  const d = useStore(s => s);
  const today = dateKey();
  const streak = streakInfo(d);
  const done = d.daily[today] ?? {};
  // Show the current week, Monday to Sunday.
  const dow = (parseKey(today).getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));

  return (
    <div className="container page">
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Daily #{dayNumber(today)}</div>
        <h1 style={{ fontSize: 'clamp(32px, 5vw, 48px)', marginTop: 6 }}>{WEEKDAY[parseKey(today).getDay()]}'s puzzles</h1>
        <p className="muted" style={{ maxWidth: 620, fontSize: 16 }}>
          Everyone in the world gets the same puzzles today. Difficulty climbs through the week, from a gentle Monday to a world-class Sunday. Solve at least one each day to keep your streak.
        </p>
      </section>

      <div className="card panel" style={{ padding: 20 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className={'streak' + (streak.current ? '' : ' cold')} style={{ fontSize: 22, fontFamily: 'var(--font-display)' }}><Icon.Flame style={{ width: 26, height: 26 }} /> {streak.current}-day streak</span>
          <span className="faint" style={{ fontSize: 13 }}>Best: {streak.best}</span>
        </div>
        <div className="week">
          {week.map(k => {
            const played = !!d.daily[k] && Object.keys(d.daily[k]!).length > 0;
            return (
              <div key={k} className={'d' + (played ? ' done' : '') + (k === today ? ' today' : '')}>
                {WEEKDAY[parseKey(k).getDay()].slice(0, 3)}
                <b>{played ? <Icon.Check width={14} /> : LEVELS[dailyLevel('sudoku', k) - 1].name[0]}</b>
              </div>
            );
          })}
        </div>
      </div>

      <div className="section-head"><h2>Today's set</h2></div>
      <div className="daily-list">
        {GAMES.map(g => {
          const rec = done[g.id];
          const lvl = LEVELS[dailyLevel(g.id, today) - 1];
          return (
            <Link key={g.id} to={`/play/${g.id}/daily`} className={'card daily-row' + (g.available ? '' : ' soon')} style={{ ['--c' as any]: g.color }}>
              <GameGlyph id={g.id} className="glyph" />
              <div>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <h3 style={{ fontSize: 19 }}>{g.name}</h3>
                  {rec && <Icon.Check width={18} style={{ color: g.color }} />}
                </div>
                <div className="faint" style={{ fontSize: 12.5 }}>
                  {!g.available ? g.phase : rec ? `Solved · ${fmtTime(rec.time)} · ${'★'.repeat(rec.stars)}` : `${lvl.name} · ${gameStreak(d, g.id)}🔥`}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="card soon-panel" style={{ marginTop: 28 }}>
        <Icon.Trophy width={28} />
        <h3 style={{ fontSize: 22 }}>Global leaderboards</h3>
        <p className="muted" style={{ maxWidth: 520, margin: 0, fontSize: 14 }}>
          Daily winners per game, all-time champions, and an across-games crown arrive in Phase 2 with accounts. Your solves are already being recorded on this device.
        </p>
      </div>
    </div>
  );
}
