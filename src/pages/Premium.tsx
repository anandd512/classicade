import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/icons';
import { ENFORCE, FEATURES, PRICE } from '../lib/premium';
import { track } from '../lib/telemetry';
import { useT } from '../lib/i18n';

export default function Premium() {
  const T = useT();
  useEffect(() => { track('premium_view'); }, []);
  return (
    <div className="container page" style={{ ['--game' as any]: 'var(--c-sudoku)' }}>
      <section style={{ padding: '26px 0 8px', maxWidth: 680 }}>
        <div className="eyebrow">Classicade Premium</div>
        <h1 style={{ fontSize: 'clamp(32px, 5vw, 48px)', marginTop: 6 }}>Every puzzle. Every level. No limits.</h1>
        <p className="muted" style={{ fontSize: 16 }}>
          The daily set, streaks and leaderboards are free forever. Premium is for players who want the whole library: every level to World-Class, the full archive, unlimited coaching and deep stats.
        </p>
        {!ENFORCE && <span className="chip game" style={{ height: 30 }}><Icon.Sparkles /> {T('freeInBeta')}: everything is unlocked</span>}
      </section>

      <div className="plans">
        <div className="card plan">
          <div className="eyebrow">Free</div>
          <div className="price">₹0</div>
          <p className="muted">Daily puzzles and the first three levels of every game.</p>
        </div>
        <div className="card plan featured">
          <div className="eyebrow">Premium</div>
          <div className="price">{PRICE.monthly}</div>
          <p className="muted">or {PRICE.yearly}: two months free.</p>
          <button className="btn primary" disabled title="Payments open after the beta">{ENFORCE ? 'Upgrade' : 'Included during beta'}</button>
        </div>
      </div>

      <div className="card compare" role="table" aria-label="Free and Premium compared">
        <div className="compare-row head" role="row"><span role="columnheader" /><span role="columnheader">Free</span><span role="columnheader">Premium</span></div>
        {FEATURES.map(f => (
          <div key={f.id} className="compare-row" role="row">
            <span role="rowheader">{f.label}</span>
            <span role="cell" className="muted">{f.free}</span>
            <span role="cell"><Icon.Check width={15} style={{ color: 'var(--good)', verticalAlign: -2 }} /> {f.premium}</span>
          </div>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 12.5 }}>Prices are indicative and may change before launch. See the <Link to="/terms">terms</Link>.</p>
    </div>
  );
}
