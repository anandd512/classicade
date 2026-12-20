import { GameGlyph } from '../components/icons';
import { GAMES } from '../lib/registry';
import { LEVELS } from '../engine/types';
import { bestTime, levelProgress, setSetting, streakInfo, totals, update, useSettings, useStore, type Settings } from '../lib/store';
import { fmtTime } from '../lib/format';

const TOGGLES: [keyof Settings, string, string][] = [
  ['showMistakes', 'Show mistakes', 'Highlight wrong digits immediately (Classic only; never in Daily).'],
  ['highlightPeers', 'Highlight row, column & box', 'Shade the cells that share a unit with your selection.'],
  ['autoCross', 'Auto-✕ in Crowns', 'Faintly mark cells ruled out by a placed crown.'],
];

export default function Profile() {
  const d = useStore(s => s);
  const settings = useSettings();
  const t = totals(d);
  const streak = streakInfo(d);

  return (
    <div className="container page">
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Profile</div>
        <h1 style={{ fontSize: 'clamp(30px, 4.6vw, 44px)', marginTop: 6 }}>Your record</h1>
      </section>
      <div className="stats-strip">
        <div className="card stat"><div className="v">{t.solved}</div><div className="k">Puzzles solved</div></div>
        <div className="card stat"><div className="v">{t.threeStar}</div><div className="k">Flawless (3★)</div></div>
        <div className="card stat"><div className="v">{streak.best}</div><div className="k">Best streak</div></div>
        <div className="card stat"><div className="v">{fmtTime(t.time)}</div><div className="k">Time solving</div></div>
      </div>

      <div className="section-head"><h2>Personal bests</h2><span className="faint" style={{ fontSize: 13 }}>hint-free solves only</span></div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {GAMES.filter(g => g.available).map(g => (
          <div key={g.id} className="card panel" style={{ ['--game' as any]: g.color }}>
            <div className="row" style={{ marginBottom: 10 }}><GameGlyph id={g.id} className="glyph" /><h3 style={{ fontSize: 20 }}>{g.name}</h3></div>
            {LEVELS.map(l => {
              const b = bestTime(g.id, l.id);
              const p = levelProgress(d, g.id, l.id);
              return (
                <div key={l.id} className="toggle" style={{ padding: '7px 0' }}>
                  <span>{l.name}</span>
                  <span className="faint" style={{ fontSize: 12.5 }}>{p.solved} solved · {p.three}★★★</span>
                  <span className="mono" style={{ minWidth: 56, textAlign: 'right' }}>{b !== undefined ? fmtTime(b) : '—'}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="section-head"><h2>Settings</h2></div>
      <div className="card panel" style={{ maxWidth: 640 }}>
        <div className="toggle">
          <div><div>Theme</div><div className="faint" style={{ fontSize: 12.5 }}>Night arcade or warm paper.</div></div>
          <div className="seg">
            <button className={settings.theme === 'dark' ? 'on' : ''} onClick={() => setSetting('theme', 'dark')}>Dark</button>
            <button className={settings.theme === 'light' ? 'on' : ''} onClick={() => setSetting('theme', 'light')}>Light</button>
          </div>
        </div>
        {TOGGLES.map(([k, label, help]) => (
          <div key={k} className="toggle">
            <div><div>{label}</div><div className="faint" style={{ fontSize: 12.5 }}>{help}</div></div>
            <button className={'switch' + (settings[k] ? ' on' : '')} aria-pressed={!!settings[k]} aria-label={label} onClick={() => setSetting(k, !settings[k] as never)} />
          </div>
        ))}
        <div className="toggle">
          <div><div>Reset progress</div><div className="faint" style={{ fontSize: 12.5 }}>Erase all solves, streaks and saved games on this device.</div></div>
          <button className="btn sm" style={{ color: 'var(--bad)' }} onClick={() => { if (confirm('Erase all progress on this device?')) update(x => { x.solves = {}; x.daily = {}; x.saves = {}; }); }}>Reset</button>
        </div>
      </div>
    </div>
  );
}
