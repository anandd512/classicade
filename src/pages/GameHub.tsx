import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { gameById, type GameId } from '../lib/registry';
import { LEVELS, type BankEntry, type Level } from '../engine/types';
import { GUEST_CLASSIC_MAX, loadLevel } from '../lib/bank';
import { ratingFor, ratingLabel, recommendedLevel } from '../lib/rating';
import { track } from '../lib/telemetry';
import { bestTime, gameStreak, getData, levelProgress, useStore } from '../lib/store';
import { fmtTime } from '../lib/format';
import { dailyLevel, dateKey } from '../lib/daily';
import { useAuth } from '../lib/api';
import { openSignIn } from '../components/SignIn';
import { courseFor } from '../lib/course';
import { ENFORCE } from '../lib/premium';

export default function GameHub() {
  const { game } = useParams() as { game: GameId };
  const meta = gameById(game);
  const nav = useNavigate();
  const [bank, setBank] = useState<BankEntry<unknown>[] | null>(null);
  const d = useStore(s => s);
  const auth = useAuth();
  const me = auth.me;
  const [params] = useSearchParams();
  // Guests load the levels they can play; everyone sees how many puzzles each level holds.
  useEffect(() => {
    setBank(null);
    if (!meta?.available) return;
    const levels = ([1, 2, 3, 4, 5] as Level[]).filter(l => me || l <= GUEST_CLASSIC_MAX);
    Promise.all(levels.map(l => loadLevel(game, l))).then(b => setBank(b.flat())).catch(() => setBank([]));
  }, [game, meta, me]);
  if (!meta) return <div className="container page"><h1>Unknown game</h1></div>;
  const canPlay = (l: Level) => !!me || l <= GUEST_CLASSIC_MAX || !auth.config.enabled;
  const rec = recommendedLevel(d.solves, game);
  const focus = (Number(params.get('level')) || rec.level) as Level;
  const skill = ratingFor(d.solves, game);

  const today = dateKey();
  const dailyDone = d.daily[today]?.[game];

  const playLevel = (level: Level) => {
    if (!canPlay(level)) { track('guest_gate', { game, level, from: 'hub' }); return openSignIn(); }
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
            {courseFor(game) && <Link to={`/learn/${game}`} className="card mode">
              <div className="ic"><Icon.Book /></div><h3>Practice</h3>
              <p>A guided course: every technique explained, demonstrated, then drilled.</p>
            </Link>}
            <Link to="/duel" className="card mode">
              <div className="ic"><Icon.Swords /></div><h3>Duel</h3>
              <p>Race a friend on the same puzzle via a room link, watching each other's progress live.</p>
            </Link>
          </div>

          <div className="section-head" id="levels"><h2>Levels</h2><span className="faint" style={{ fontSize: 13 }}>{skill.games ? `Your rating ${skill.rating} · ${ratingLabel(skill.rating)}` : !me ? 'Beginner and Casual are open to everyone' : 'Hand-graded puzzles'}</span></div>
          <div className="ladder">
            {LEVELS.map(l => {
              const total = bank?.filter(e => e.level === l.id).length ?? 0;
              const prog = levelProgress(d, game, l.id);
              const best = bestTime(game, l.id);
              const locked = !canPlay(l.id);
              const isRec = l.id === focus;
              return (
                <button key={l.id} className={'card rung' + (isRec ? ' recommended' : '') + (locked ? ' locked' : '')} onClick={() => playLevel(l.id)} disabled={!locked && !bank} style={{ textAlign: 'left' }}>
                  <div className="lvl"><div className="pips">{[1, 2, 3, 4, 5].map(i => <i key={i} className={'pip' + (i <= l.id ? ' on' : '')} />)}</div></div>
                  <div>
                    <h3>{l.name}{isRec && <span className="chip game rec-chip">{skill.games ? rec.why : 'Start here'}</span>}{l.id >= 4 && !ENFORCE && <span className="chip rec-chip premium-chip" title="Part of Premium after the beta">Premium · free in beta</span>}</h3>
                    <div className="meta">{meta.levels[l.id]}{best !== undefined && <> · Best <b>{fmtTime(best)}</b></>}</div>
                  </div>
                  <div className="progress">
                    {locked ? <><Icon.Lock width={13} style={{ verticalAlign: -2 }} /> Free account</> : total ? `${prog.solved}/${total} solved` : `${prog.solved} solved`}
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
