import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DailyCalendar from '../components/DailyCalendar';
import { GameGlyph, Icon, Stars } from '../components/icons';
import { GAMES } from '../lib/registry';
import { addDays, dailyLevel, dateKey, dayNumber, msUntilNextDaily, parseKey, WEEKDAY } from '../lib/daily';
import { LEVELS } from '../engine/types';
import { fmtTime } from '../lib/format';
import { gameStreak, perfectDays, streakInfo, useStore } from '../lib/store';
import { api, useAuth } from '../lib/api';
import { activeEvent, eventProgress } from '../lib/achievements';
import { shareCard } from '../lib/share';
import { useT } from '../lib/i18n';

interface LbRow { rank: number; name: string; points: number; games?: number; isMe: boolean }

/** The top of today's all-games board, live. */
function TodayTop() {
  const [rows, setRows] = useState<LbRow[] | null>(null);
  const [me, setMe] = useState<LbRow | null>(null);
  const auth = useAuth();
  useEffect(() => {
    api<{ rows: LbRow[]; me: LbRow | null }>('/api/leaderboard?scope=today&game=all').then(b => { setRows(b.rows.slice(0, 5)); setMe(b.me); }).catch(() => setRows([]));
  }, [auth.me?.id]);
  return (
    <div className="card panel today-top">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ fontSize: 20 }}><Icon.Trophy width={18} style={{ verticalAlign: -2 }} /> Leading today</h3>
        <Link to="/leaderboard" className="faint" style={{ fontSize: 13 }}>Full board →</Link>
      </div>
      {!rows ? <p className="faint">Loading…</p> : !rows.length ? <p className="muted" style={{ fontSize: 14, margin: '8px 0 0' }}>No ranked solves yet today. Solve one and take the top spot.</p> : (
        <ol className="mini-lb">
          {rows.map((r, i) => <li key={i} className={r.isMe ? 'me' : ''}><span className="rk">{r.rank}</span><span className="nm">{r.name}</span><span className="faint">{r.games} game{r.games === 1 ? '' : 's'}</span><span className="mono">{r.points.toLocaleString()}</span></li>)}
          {me && !rows.some(r => r.isMe) && <li className="me"><span className="rk">{me.rank}</span><span className="nm">You</span><span className="faint">{me.games} games</span><span className="mono">{me.points.toLocaleString()}</span></li>}
        </ol>
      )}
    </div>
  );
}

export default function Daily() {
  const d = useStore(s => s);
  const T = useT();
  const today = dateKey();
  const [left, setLeft] = useState(msUntilNextDaily());
  const [toast, setToast] = useState('');
  useEffect(() => { const id = setInterval(() => setLeft(msUntilNextDaily()), 1000); return () => clearInterval(id); }, []);
  const hh = Math.floor(left / 3600000), mm = Math.floor((left % 3600000) / 60000), ss = Math.floor((left % 60000) / 1000);
  const streak = streakInfo(d);
  const live = GAMES.filter(g => g.available);
  const done = d.daily[today] ?? {};
  const solved = live.filter(g => done[g.id]).length;
  const perfect = perfectDays(d, live.map(g => g.id));
  // Show the current week, Monday to Sunday.
  const dow = (parseKey(today).getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
  const ev = activeEvent();

  const shareSet = async () => {
    const msg = await shareCard({ kind: 'set', heading: `Classicade Daily #${dayNumber(today)}`, streak: streak.current, games: live.map(g => ({ id: g.id, name: g.name, time: done[g.id]?.time, stars: done[g.id]?.stars })) },
      `Classicade Daily #${dayNumber(today)}: ${solved}/${live.length} solved${streak.current > 1 ? ` · ${streak.current}-day streak` : ''}\n${location.origin}/daily`);
    if (msg) { setToast(msg); setTimeout(() => setToast(''), 2600); }
  };

  return (
    <div className="container page">
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Daily #{dayNumber(today)}</div>
        <h1 style={{ fontSize: 'clamp(32px, 5vw, 48px)', marginTop: 6 }}>{WEEKDAY[parseKey(today).getDay()]}'s puzzles</h1>
        <p className="muted" style={{ maxWidth: 620, fontSize: 16 }}>{T('daily.lede')}</p>
      </section>

      <div className="card panel" style={{ padding: 20 }}>
        <div className="streak-card">
          <span className={'streak' + (streak.current ? '' : ' cold')} style={{ fontSize: 22, fontFamily: 'var(--font-display)' }}><Icon.Flame style={{ width: 26, height: 26 }} /> {streak.current ? T('daily.streakN').replace('{n}', String(streak.current)) : T('daily.streak0')}</span>
          <span className="faint" style={{ fontSize: 13 }}>Best: {streak.best} · {T('daily.next')} <span className="mono">{hh}:{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</span></span>
        </div>
        <div className="week">
          {week.map(k => {
            const played = !!d.daily[k] && Object.keys(d.daily[k]!).length > 0;
            const frozen = streak.frozen.includes(k);
            const all = perfect.includes(k);
            return (
              <div key={k} className={'d' + (played ? ' done' : '') + (frozen ? ' frozen' : '') + (all ? ' perfect' : '') + (k === today ? ' today' : '')} title={frozen ? 'Streak freeze used' : all ? 'Perfect day' : undefined}>
                {WEEKDAY[parseKey(k).getDay()].slice(0, 3)}
                <b>{frozen ? <Icon.Snow width={14} /> : all ? <Icon.Star width={14} /> : played ? <Icon.Check width={14} /> : LEVELS[dailyLevel('sudoku', k) - 1].name[0]}</b>
              </div>
            );
          })}
        </div>
        <div className="freeze-line faint">
          <Icon.Snow width={14} /> {streak.freezes} streak freeze{streak.freezes === 1 ? '' : 's'} banked. Every 7 days in a row earns one (up to 2); a missed day uses one instead of ending your streak.
        </div>
      </div>

      {ev && (() => { const p = eventProgress(d, ev); return (
        <div className="card event-banner" style={{ ['--c' as any]: ev.color, marginTop: 14 }}>
          <Icon.Snow width={22} />
          <div style={{ minWidth: 0, flex: 1 }}><b>{ev.name}</b><div className="muted" style={{ fontSize: 13 }}>{ev.blurb}</div><div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${(p.done / ev.goal) * 100}%` }} /></div></div>
          <span className="mono" style={{ fontSize: 13 }}>{p.done}/{ev.goal}</span>
        </div>
      ); })()}

      <div className="section-head">
        <h2>{T('daily.title')}</h2>
        <span className="row" style={{ gap: 10 }}>
          <span className="faint" style={{ fontSize: 13 }}>{solved}/{live.length} {T('daily.solved')}</span>
          {solved > 0 && <button className="btn sm" onClick={shareSet}><Icon.Share /> Share</button>}
        </span>
      </div>
      {solved === live.length && (
        <div className="card perfect-banner"><Icon.Star width={22} /> <div><b>Perfect day.</b> <span className="muted">Every puzzle in today's set, solved.</span></div></div>
      )}
      <div className="daily-list">
        {live.map(g => {
          const rec = done[g.id];
          const lvl = LEVELS[dailyLevel(g.id, today) - 1];
          return (
            <Link key={g.id} to={`/play/${g.id}/daily`} className={'card daily-row' + (rec ? ' done' : '')} style={{ ['--c' as any]: g.color }}>
              <GameGlyph id={g.id} className="glyph" />
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <h3 style={{ fontSize: 19 }}>{g.name}</h3>
                  {rec && <Icon.Check width={18} style={{ color: g.color }} />}
                </div>
                <div className="faint" style={{ fontSize: 12.5 }}>
                  {rec ? <>Solved · {fmtTime(rec.time)} · <Stars n={rec.stars} /></> : <>{lvl.name}{gameStreak(d, g.id) > 0 && <> · <Icon.Flame width={12} height={12} style={{ color: '#ff8a3d', verticalAlign: -1 }} /> {gameStreak(d, g.id)}</>}</>}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <TodayTop />

      <div className="section-head"><h2>{T('daily.calendar')}</h2><span className="faint" style={{ fontSize: 13 }}>{T('daily.calendarSub')}</span></div>
      <DailyCalendar />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
