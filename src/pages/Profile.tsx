import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { openSignIn } from '../components/SignIn';
import { addFriend, deleteAccount, getFriends, removeFriend, rename, signOut, useAuth, type Friend } from '../lib/api';
import { GAMES } from '../lib/registry';
import { LEVELS } from '../engine/types';
import { bestTime, levelProgress, perfectDays, setSetting, streakInfo, totals, update, useSettings, useStore, type BoardTheme, type Settings } from '../lib/store';
import { fmtTime } from '../lib/format';
import { ratingFor, ratingLabel, solvesOf } from '../lib/rating';
import { ACHIEVEMENTS, EVENTS, eventProgress } from '../lib/achievements';
import { useT } from '../lib/i18n';
import { ENFORCE } from '../lib/premium';

const LIVE = () => GAMES.filter(g => g.available);

function AccountCard() {
  const auth = useAuth();
  const T = useT();
  const [name, setName] = useState(auth.me?.displayName ?? '');
  const [msg, setMsg] = useState('');
  useEffect(() => setName(auth.me?.displayName ?? ''), [auth.me?.displayName]);
  if (!auth.ready || !auth.online || !auth.config.enabled) return null;
  if (!auth.me) return (
    <div className="card panel row" style={{ justifyContent: 'space-between', marginTop: 8, padding: 18 }}>
      <div><b>You're playing as a guest</b><div className="muted" style={{ fontSize: 13.5 }}>Your progress is saved on this device. Sign in to keep it everywhere and join the leaderboards.</div></div>
      <button className="btn primary" onClick={openSignIn}>{T('signin')}</button>
    </div>
  );
  const save = async () => {
    try { await rename(name); setMsg('Saved.'); } catch (e) { setMsg((e as Error).message); }
    setTimeout(() => setMsg(''), 2500);
  };
  return (
    <div className="card panel account" style={{ marginTop: 8 }}>
      <div className="row">
        <span className="avatar" style={{ width: 44, height: 44, fontSize: 18 }}>{auth.me.displayName.slice(0, 1).toUpperCase()}</span>
        <div style={{ minWidth: 0 }}>
          <b>{auth.me.displayName}</b>
          <div className="faint" style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>{auth.me.email ?? 'Microsoft account'} · {auth.me.providers.map(p => (p === 'microsoft' ? 'Microsoft' : 'Email code')).join(' + ')}</div>
        </div>
      </div>
      <div className="row">
        <input className="input" maxLength={20} value={name} onChange={e => setName(e.target.value)} aria-label="Display name" style={{ maxWidth: 280 }} />
        <button className="btn" disabled={!name.trim() || name === auth.me.displayName} onClick={save}>Rename</button>
        {msg && <span className="faint" style={{ fontSize: 13 }} role="status">{msg}</span>}
      </div>
      <div className="faint" style={{ fontSize: 12.5 }}>Your display name appears on public leaderboards and in duels{auth.me.nameChosen ? '' : '. We picked one for you: make it yours'}.</div>
      <div className="row">
        <button className="btn sm" onClick={() => signOut()}><Icon.Back /> {T('signout')}</button>
        <button className="btn sm ghost" style={{ color: 'var(--bad)' }} onClick={async () => { if (confirm('Delete your account and remove you from every leaderboard? This cannot be undone.')) await deleteAccount(); }}>Delete account</button>
      </div>
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="faint" style={{ fontSize: 12 }}>—</span>;
  const lo = Math.min(...values), hi = Math.max(...values), w = 96, h = 26;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - lo) / Math.max(1, hi - lo)) * (h - 4) - 2}`).join(' ');
  return <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** One row per game: skill, trend and solves; tap to see each level. */
function GamesTable() {
  const d = useStore(s => s);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="card games-table">
      <div className="gt-row head" aria-hidden>
        <span>Game</span><span>Skill</span><span className="hide-sm">Trend</span><span>Solved</span><span />
      </div>
      {LIVE().map(g => {
        const { rating, trend, games } = ratingFor(d.solves, g.id);
        const isOpen = open === g.id;
        return (
          <div key={g.id} className={'gt-group' + (isOpen ? ' open' : '')} style={{ ['--c' as any]: g.color }}>
            <button className="gt-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : g.id)} aria-label={`${g.name}: ${games} solved${games ? `, rating ${rating}` : ''}`}>
              <span className="gt-name"><GameGlyph id={g.id} className="glyph" />{g.name}</span>
              <span>{games ? <><b className="mono">{rating}</b> <span className="faint hide-sm">{ratingLabel(rating)}</span></> : <span className="faint">—</span>}</span>
              <span className="hide-sm" style={{ color: g.color }}><Spark values={trend} /></span>
              <span className="mono">{games}</span>
              <span><Icon.Next width={16} style={{ transform: isOpen ? 'rotate(90deg)' : undefined, transition: 'transform .2s' }} /></span>
            </button>
            {isOpen && (
              <div className="gt-levels">
                {LEVELS.map(l => {
                  const b = bestTime(g.id, l.id);
                  const p = levelProgress(d, g.id, l.id);
                  const list = solvesOf(d.solves, g.id).filter(s => s.level === l.id);
                  const avg = list.length ? list.reduce((a, s) => a + s.time, 0) / list.length : undefined;
                  return (
                    <div key={l.id} className="gt-level">
                      <span>{l.name}</span>
                      <span className="faint">{p.solved} solved · {p.three} flawless</span>
                      <span className="faint hide-sm">avg {avg !== undefined ? fmtTime(avg) : '—'}</span>
                      <span className="mono" title="Best hint-free time">{b !== undefined ? fmtTime(b) : '—'}</span>
                    </div>
                  );
                })}
                <div className="faint" style={{ fontSize: 12 }}>Best times count hint-free solves only.</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Achievements() {
  const d = useStore(s => s);
  const got = d.ach ?? {};
  return (
    <div className="ach-grid">
      {ACHIEVEMENTS.map(a => {
        const I = Icon[a.icon];
        const on = !!got[a.id];
        return (
          <div key={a.id} className={'card ach' + (on ? ' on' : '')} title={a.detail}>
            <I width={22} />
            <b>{a.name}</b>
            <span className="faint">{a.detail}</span>
          </div>
        );
      })}
      {EVENTS.map(e => {
        const p = eventProgress(d, e);
        const on = !!got[`event:${e.id}`];
        return (
          <div key={e.id} className={'card ach event' + (on ? ' on' : '')} style={{ ['--c' as any]: e.color }} title={e.blurb}>
            <Icon.Snow width={22} />
            <b>{e.name}</b>
            <span className="faint">{on ? 'Badge earned' : `${p.done}/${e.goal} dailies · ${e.from.slice(5)} to ${e.to.slice(5)}`}</span>
          </div>
        );
      })}
    </div>
  );
}

function Friends() {
  const auth = useAuth();
  const [data, setData] = useState<{ code: string; friends: Friend[] } | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => getFriends().then(setData).catch(() => undefined);
  useEffect(() => { if (auth.me) load(); }, [auth.me]);
  if (!auth.me) return <p className="muted">Sign in to add friends and compare dailies on a private leaderboard.</p>;
  if (!data) return <p className="faint">Loading…</p>;
  const link = `${location.origin}/friend/${data.code}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: 'Add me on Classicade and race me on the daily puzzles', url: link });
      else { await navigator.clipboard.writeText(link); setMsg('Link copied.'); }
    } catch { /* cancelled */ }
  };
  const add = async () => {
    try { const r = await addFriend(code.trim()); setMsg(`Added ${r.name}.`); setCode(''); load(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card panel" style={{ display: 'grid', gap: 12 }}>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <div><div className="faint" style={{ fontSize: 12.5 }}>Your friend code</div><b className="mono" style={{ fontSize: 20, letterSpacing: '.08em' }}>{data.code}</b></div>
        <button className="btn sm primary" onClick={share}><Icon.Link /> Share invite link</button>
      </div>
      <div className="row">
        <input className="input" placeholder="Friend's code" value={code} maxLength={8} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} aria-label="Friend code" style={{ maxWidth: 200 }} />
        <button className="btn sm" disabled={code.length !== 8} onClick={add}>Add</button>
        {msg && <span className="faint" style={{ fontSize: 13 }} role="status">{msg}</span>}
      </div>
      {data.friends.length ? (
        <ul className="friend-list">
          {data.friends.map(f => (
            <li key={f.code ?? f.name}><span className="avatar sm">{f.name.slice(0, 1).toUpperCase()}</span>{f.name}
              {f.code && <button className="btn ghost sm icon" onClick={async () => { await removeFriend(f.code!); load(); }} aria-label={`Remove ${f.name}`}><Icon.X /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="faint" style={{ margin: 0, fontSize: 13 }}>No friends yet. Share your link: you'll both appear on each other's friends leaderboard.</p>}
      {data.friends.length > 0 && <Link to="/leaderboard?friends=1" className="faint" style={{ fontSize: 13 }}>Friends leaderboard →</Link>}
    </div>
  );
}

const TOGGLES: [keyof Settings, string, string][] = [
  ['sound', 'settings.sound', 'Soft clicks, a chime for hints and a chord when you solve.'],
  ['haptics', 'settings.haptics', 'A light buzz on phones for placements and mistakes.'],
  ['hideTimer', 'settings.hideTimer', 'Classic only. The clock still runs; you just won’t see it.'],
  ['colorblind', 'settings.colorblind', 'Adds patterns to Crowns regions and Hunch tiles, so nothing relies on colour alone.'],
  ['showMistakes', 'Show mistakes', 'Highlight wrong digits immediately (Classic only; never in Daily).'],
  ['highlightPeers', 'Highlight row, column & box', 'Shade the cells that share a unit with your selection.'],
  ['autoCross', 'Auto-marks in Crowns', 'Faintly cross out cells ruled out by a placed crown.'],
  ['autoCheck', 'Crossword auto-check', 'Mark wrong letters as you type (Classic only). Counts as one hint.'],
];
const BOARDS: [BoardTheme, string][] = [['classic', 'Classic'], ['paper', 'Paper'], ['contrast', 'High contrast'], ['winter', 'Winter']];

export default function Profile() {
  const d = useStore(s => s);
  const settings = useSettings();
  const T = useT();
  const t = totals(d);
  const streak = streakInfo(d);
  const perfect = perfectDays(d, LIVE().map(g => g.id)).length;

  return (
    <div className="container page">
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Profile</div>
        <h1 style={{ fontSize: 'clamp(30px, 4.6vw, 44px)', marginTop: 6 }}>{T('profile.title')}</h1>
      </section>
      <AccountCard />
      <div style={{ height: 16 }} />
      <div className="stats-strip">
        <div className="card stat"><div className="v">{t.solved}</div><div className="k">Puzzles solved</div></div>
        <div className="card stat"><div className="v">{t.threeStar}</div><div className="k">Flawless solves</div></div>
        <div className="card stat"><div className="v">{streak.best}</div><div className="k">Best streak</div></div>
        <div className="card stat"><div className="v">{perfect}</div><div className="k">Perfect days</div></div>
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>
        <Icon.Snow width={13} style={{ verticalAlign: -2 }} /> {streak.freezes} streak freeze{streak.freezes === 1 ? '' : 's'} banked · next in {streak.nextFreezeIn} day{streak.nextFreezeIn === 1 ? '' : 's'} · {fmtTime(t.time)} spent solving
      </p>

      <div className="section-head"><h2>{T('profile.skill')}</h2><span className="faint" style={{ fontSize: 13 }}>tap a game for each level</span></div>
      <GamesTable />

      <div className="section-head"><h2>{T('profile.achievements')}</h2><span className="faint" style={{ fontSize: 13 }}>{Object.keys(d.ach ?? {}).length} earned</span></div>
      <Achievements />

      <div className="section-head"><h2>{T('profile.friends')}</h2></div>
      <Friends />

      <div className="section-head"><h2>{T('settings.title')}</h2></div>
      <div className="card panel settings" style={{ maxWidth: 720 }}>
        <div className="toggle">
          <div><div>{T('settings.theme')}</div><div className="faint" style={{ fontSize: 12.5 }}>Night arcade or warm paper.</div></div>
          <div className="seg">
            <button className={settings.theme === 'dark' ? 'on' : ''} onClick={() => setSetting('theme', 'dark')}>Dark</button>
            <button className={settings.theme === 'light' ? 'on' : ''} onClick={() => setSetting('theme', 'light')}>Light</button>
          </div>
        </div>
        <div className="toggle">
          <div><div>{T('settings.board')}</div><div className="faint" style={{ fontSize: 12.5 }}>Colours for the puzzle boards.{ENFORCE ? ' Premium.' : ''}</div></div>
          <div className="seg wrap">{BOARDS.map(([id, label]) => <button key={id} className={settings.boardTheme === id ? 'on' : ''} onClick={() => setSetting('boardTheme', id)}>{label}</button>)}</div>
        </div>
        <div className="toggle">
          <div><div>{T('settings.language')}</div><div className="faint" style={{ fontSize: 12.5 }}>Hindi is in beta: menus and buttons are translated; rules, hints, puzzles and clues stay in English for now.</div></div>
          <div className="seg">
            <button className={settings.lang === 'en' ? 'on' : ''} onClick={() => setSetting('lang', 'en')}>English</button>
            <button className={settings.lang === 'hi' ? 'on' : ''} onClick={() => setSetting('lang', 'hi')} lang="hi">हिन्दी <span className="beta-tag">Beta</span></button>
          </div>
        </div>
        {TOGGLES.map(([k, label, help]) => (
          <div key={k} className="toggle">
            <div><div>{T(label)}</div><div className="faint" style={{ fontSize: 12.5 }}>{help}</div></div>
            <button className={'switch' + (settings[k] ? ' on' : '')} role="switch" aria-checked={!!settings[k]} aria-label={T(label)} onClick={() => setSetting(k, !settings[k] as never)} />
          </div>
        ))}
        <div className="toggle">
          <div><div>Reset progress</div><div className="faint" style={{ fontSize: 12.5 }}>Erase all solves, streaks and saved games on this device.</div></div>
          <button className="btn sm" style={{ color: 'var(--bad)' }} onClick={() => { if (confirm('Erase all progress on this device?')) update(x => { x.solves = {}; x.daily = {}; x.saves = {}; x.archive = {}; x.ach = {}; }); }}>Reset</button>
        </div>
      </div>

      <p className="faint credits">
        Word games use the ENABLE word list (public domain), the 12dicts lists by Alan Beale (public domain) and definitions from
        {' '}<a href="/words/WORDNET-LICENSE.txt">WordNet 3.0, © 2006 Princeton University</a>. Crossword clues are original to Classicade.
        {' '}<Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>
      </p>
    </div>
  );
}
