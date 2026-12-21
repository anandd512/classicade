import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GameGlyph, Icon, Stars } from './icons';
import { LEVELS } from '../engine/types';
import { GAMES, type GameId } from '../lib/registry';
import { DAILY_EPOCH_KEY, dailyLevel, dateKey, dayNumber, parseKey , addDays } from '../lib/daily';
import { fmtTime } from '../lib/format';
import { useStore } from '../lib/store';

const LIVE = GAMES.filter(g => g.available);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/**
 * Every daily ever published, by month. Today's set is the competitive one; any earlier day
 * can be replayed as practice (never ranked, never counted toward streaks).
 */
export default function DailyCalendar() {
  const today = dateKey();
  const [ty, tm] = today.split('-').map(Number);
  const [ey, em] = DAILY_EPOCH_KEY.split('-').map(Number);
  const [view, setView] = useState({ y: ty, m: tm - 1 });
  // Today's set has its own list on the Daily page, so the calendar opens on yesterday.
  const [sel, setSel] = useState(() => (addDays(today, -1) >= DAILY_EPOCH_KEY ? addDays(today, -1) : today));
  const d = useStore(s => s);

  const solvedOn = (k: string, g: GameId) => d.daily[k]?.[g] ?? d.archive[k]?.[g];
  const canPrev = view.y > ey || (view.y === ey && view.m > em - 1);
  const canNext = view.y < ty || (view.y === ty && view.m < tm - 1);
  const move = (delta: number) => setView(v => { const t = v.m + delta; return { y: v.y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const days = new Date(view.y, view.m + 1, 0).getDate();
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => key(view.y, view.m, i + 1))];
  }, [view]);

  const selLive = sel === today;
  return (
    <div className="cal-wrap">
      <div className="card cal">
        <div className="cal-head">
          <button className="btn ghost icon sm" disabled={!canPrev} onClick={() => move(-1)} aria-label="Previous month"><Icon.Back /></button>
          <b>{MONTHS[view.m]} {view.y}</b>
          <button className="btn ghost icon sm" disabled={!canNext} onClick={() => move(1)} aria-label="Next month"><Icon.Next /></button>
        </div>
        <div className="cal-grid" role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`}>
          {DOW.map(x => <span key={x} className="cal-dow">{x.slice(0, 1)}</span>)}
          {cells.map((k, i) => {
            if (!k) return <span key={`e${i}`} />;
            const future = k > today, early = k < DAILY_EPOCH_KEY;
            const solved = LIVE.filter(g => solvedOn(k, g.id as GameId));
            const all = solved.length === LIVE.length;
            return (
              <button key={k} disabled={future || early} onClick={() => setSel(k)}
                className={'cal-day' + (k === today ? ' today' : '') + (k === sel ? ' sel' : '') + (all ? ' all' : '')}
                aria-label={`${parseKey(k).toDateString()}, ${solved.length} of ${LIVE.length} solved`}>
                <span className="n">{Number(k.slice(8))}</span>
                <span className="dots">{LIVE.map(g => <i key={g.id} style={{ background: solvedOn(k, g.id as GameId) ? g.color : undefined }} />)}</span>
              </button>
            );
          })}
        </div>
        <div className="cal-legend faint">
          {LIVE.map(g => <span key={g.id}><i style={{ background: g.color }} />{g.name}</span>)}
        </div>
      </div>

      <div className="card cal-day-panel">
        <div className="eyebrow">Daily #{dayNumber(sel)} · {parseKey(sel).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h3 style={{ fontSize: 22, margin: '6px 0 4px' }}>{selLive ? "Today's set" : 'From the archive'}</h3>
        <p className="muted" style={{ fontSize: 13.5, margin: '0 0 12px' }}>
          {selLive ? 'Counts toward the leaderboard and your streak.' : 'Practice run: past dailies never count toward leaderboards or your streak.'}
        </p>
        {selLive ? <p className="faint" style={{ fontSize: 13, margin: 0 }}>Today's puzzles are listed above. Pick an earlier day to replay it.</p> : <div className="grid" style={{ gap: 8 }}>
          {LIVE.map(g => {
            const rec = solvedOn(sel, g.id as GameId);
            const to = selLive ? `/play/${g.id}/daily` : `/play/${g.id}/archive/${sel}`;
            return (
              <Link key={g.id} to={to} className="cal-game" style={{ ['--game' as any]: g.color }}>
                <GameGlyph id={g.id} className="glyph" />
                <div style={{ minWidth: 0 }}>
                  <b>{g.name}</b>
                  <div className="faint" style={{ fontSize: 12.5 }}>{LEVELS[dailyLevel(g.id, sel) - 1].name}{rec ? <> · solved in {fmtTime(rec.time)} <Stars n={rec.stars} /></> : null}</div>
                </div>
                <span className={'chip' + (rec ? '' : ' game')}>{rec ? 'Play again' : 'Play'} <Icon.Next /></span>
              </Link>
            );
          })}
        </div>}
      </div>
    </div>
  );
}
