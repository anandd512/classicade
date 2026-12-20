import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { gameById, type GameId } from '../lib/registry';
import { LEVELS, type BankEntry, type Level } from '../engine/types';
import { loadBank } from '../lib/bank';
import { bestTime, gameStreak, getData, levelProgress, useStore } from '../lib/store';
import { fmtTime } from '../lib/format';
import { dailyLevel, dateKey } from '../lib/daily';
import { useAuth } from '../lib/api';
import { openSignIn } from '../components/SignIn';

export default function GameHub() {
  const { game } = useParams() as { game: GameId };
  const meta = gameById(game);
  const nav = useNavigate();
  const [bank, setBank] = useState<BankEntry<unknown>[] | null>(null);
  const d = useStore(s => s);
  const me = useAuth().me;
  useEffect(() => { setBank(null); if (meta?.available && me) loadBank(game).then(setBank).catch(() => setBank(null)); }, [game, meta, me]);
  if (!meta) return <div className="container page"><h1>Unknown game</h1></div>;

  const today = dateKey();
  const dailyDone = d.daily[today]?.[game];

  const playLevel = (level: Level) => {
    if (!me) return openSignIn();
    if (!bank) return;
    const pool = bank.filter(e => e.level === level);
    const data = getData();
    const inProgress = pool.find(e => data.saves[`${game}:classic:${e.id}`]);
    const next = inProgress ?? pool.find(e => !data.solves[`${game}:${e.id}`]) ?? pool[Math.floor(Math.random() * pool.length)];
    nav(`/play/${game}/classic/${next.id}`);
  };

  return (
    <div className="container page" style={{ ['--game' as any]: meta.color }}>
      <div className="hub-head">
        <GameGlyph id={meta.id} className="glyph" />
        <div>
          <Link to="/" className="faint" style={{ fontSize: 13 }}>← All games</Link>
          <h1>{meta.name}</h1>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 16 }}>{meta.tagline}</p>
        </div>
      </div>
      <div className="rules">
        {meta.rules.map((r, i) => <div key={i} className="card rule"><b>{i + 1}</b><span>{r}</span></div>)}
      </div>

      {!meta.available ? (
        <div className="card soon-panel" style={{ marginTop: 28 }}>
          <Icon.Lock width={28} />
          <h2>Arriving in {meta.phase}</h2>
          <p className="muted" style={{ maxWidth: 460, margin: 0 }}>
            We're building a technique solver for {meta.name} so every puzzle is graded by the logic it actually needs, not guessed at.
          </p>
        </div>
      ) : (
        <>
          <div className="section-head"><h2>Modes</h2></div>
          <div className="modes">
            <a href="#levels" className="card mode">
              <div className="ic"><Icon.Grid /></div><h3>Classic</h3>
              <p>Five graded levels, from Beginner to World-Class, with a hint coach.</p>
            </a>
            <Link to={`/play/${game}/daily`} className="card mode">
              <div className="ic"><Icon.Calendar /></div><h3>Daily</h3>
              <p>{dailyDone ? `Solved in ${fmtTime(dailyDone.time)}. See you tomorrow.` : `Today: ${LEVELS[dailyLevel(game, today) - 1].name}. Same puzzle for everyone.`}</p>
              <span className="chip" style={{ width: 'fit-content' }}><Icon.Flame style={{ color: '#ff8a3d' }} /> {gameStreak(d, game)} day streak</span>
            </Link>
            <div className="card mode locked">
              <div className="ic"><Icon.Book /></div><h3>Practice</h3>
              <p>A guided course: every technique explained, demonstrated, then drilled.</p>
              <span className="chip" style={{ width: 'fit-content' }}><Icon.Lock /> Phase 2</span>
            </div>
            <Link to="/duel" className="card mode">
              <div className="ic"><Icon.Swords /></div><h3>Duel</h3>
              <p>Race a friend on the same puzzle via a room link, watching each other's progress live.</p>
            </Link>
          </div>

          <div className="section-head" id="levels"><h2>Levels</h2><span className="faint" style={{ fontSize: 13 }}>{!me ? 'Sign in to play' : bank ? `${bank.length} hand-graded puzzles` : 'Loading…'}</span></div>
          <div className="ladder">
            {LEVELS.map(l => {
              const total = bank?.filter(e => e.level === l.id).length ?? 0;
              const prog = levelProgress(d, game, l.id);
              const best = bestTime(game, l.id);
              return (
                <button key={l.id} className="card rung" onClick={() => playLevel(l.id)} disabled={!!me && !bank} style={{ textAlign: 'left', border: '1px solid var(--line)' }}>
                  <div className="lvl"><div className="pips">{[1, 2, 3, 4, 5].map(i => <i key={i} className={'pip' + (i <= l.id ? ' on' : '')} />)}</div></div>
                  <div>
                    <h3>{l.name}</h3>
                    <div className="meta">{meta.levels[l.id]}{best !== undefined && <> · Best <b>{fmtTime(best)}</b></>}</div>
                  </div>
                  <div className="progress">
                    {me ? `${prog.solved}/${total} solved` : 'Sign in to play'}
                    <div className="bar"><i style={{ width: `${total ? (prog.solved / total) * 100 : 0}%` }} /></div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
