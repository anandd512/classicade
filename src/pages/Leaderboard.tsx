import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GameGlyph, Icon } from '../components/icons';
import { openSignIn } from '../components/SignIn';
import { api, reportName, useAuth } from '../lib/api';
import { useT } from '../lib/i18n';
import { GAMES } from '../lib/registry';
import { fmtTime } from '../lib/format';
import { msUntilNextDaily } from '../lib/daily';

interface Row { rank: number; name: string; points: number; time?: number; hints?: number; games?: number; wins?: number; solves?: number; isMe: boolean }
interface Board { rows: Row[]; me: Row | null; total: number; day?: string; through?: string }

const LIVE = GAMES.filter(g => g.available);

export default function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope') === 'all' ? 'all' : 'today';
  const game = LIVE.some(g => g.id === params.get('game')) ? params.get('game')! : 'all';
  const auth = useAuth();
  const T = useT();
  const friends = params.get('friends') === '1' && !!auth.me;
  const [board, setBoard] = useState<Board | null>(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    setBoard(null); setErr('');
    api<Board>(`/api/leaderboard?scope=${scope}&game=${game}${friends ? '&friends=1' : ''}`).then(setBoard).catch(e => setErr(e.message));
  }, [scope, game, friends, auth.me?.id]);
  const report = async (name: string) => {
    if (!confirm(`Report the name "${name}" as inappropriate?`)) return;
    try { await reportName(name, 'leaderboard'); setNote('Thanks. We\u2019ll review that name.'); } catch { setNote('Could not send the report. Please try again.'); }
    setTimeout(() => setNote(''), 3000);
  };

  const set = (k: string, v: string) => { const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace: true }); };
  const meta = GAMES.find(g => g.id === game);
  const hrs = Math.floor(msUntilNextDaily() / 3600000), mins = Math.floor((msUntilNextDaily() % 3600000) / 60000);

  // Per-game rows rank by time plus 30s for each hint, so that is the time shown.
  const value = (r: Row) => (scope === 'today' && game !== 'all' ? fmtTime((r.time ?? 0) + (r.hints ?? 0) * 30000) : `${r.points.toLocaleString()} pts`);
  const sub = (r: Row) => {
    if (scope === 'today' && game !== 'all') return `${r.points} pts${r.hints ? ` · solved in ${fmtTime(r.time ?? 0)} + ${r.hints} hint${r.hints > 1 ? 's' : ''} × 30s` : ' · no hints'}`;
    if (scope === 'today') return `${r.games} game${r.games === 1 ? '' : 's'} solved`;
    return `${r.wins ?? 0} daily win${r.wins === 1 ? '' : 's'} · ${r.solves ?? 0} solves`;
  };
  const RowView = ({ r }: { r: Row }) => (
    <div className={`lb-row${r.isMe ? ' me' : ''}${r.rank <= 3 ? ` top${r.rank}` : ''}`}>
      <span className="rk">{r.rank === 1 ? <Icon.Crown width={22} style={{ color: '#ffc94a', verticalAlign: 'middle' }} /> : r.rank ?? '—'}</span>
      <div style={{ minWidth: 0 }}><div className="nm">{r.name}{r.isMe && <span className="faint"> (you)</span>}</div><div className="sub">{sub(r)}</div></div>
      {!r.isMe ? <button className="btn ghost sm icon report" onClick={() => report(r.name)} aria-label={`Report the name ${r.name}`} title="Report name"><Icon.Flag2 width={14} /></button> : <span />}
      <span className="val">{value(r)}</span>
    </div>
  );

  return (
    <div className="container page" style={{ ['--game' as any]: meta?.color ?? 'var(--c-sudoku)' }}>
      <section style={{ padding: '26px 0 4px' }}>
        <div className="eyebrow">Leaderboards</div>
        <h1 style={{ fontSize: 'clamp(30px, 4.6vw, 44px)', marginTop: 6 }}>{scope === 'today' ? "Today's champions" : 'All-time greats'}</h1>
        <p className="muted" style={{ maxWidth: 640, fontSize: 15 }}>
          {scope === 'today'
            ? `Everyone plays the same daily puzzles. The fastest solver of each game scores 1000 points, everyone else a share of that. Resets in ${hrs}h ${mins}m (midnight India time).`
            : 'Every daily you solve adds its points here once the day ends. Consistency beats a single lucky day.'}
        </p>
      </section>

      <div className="lb-tabs">
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="seg">
            <button className={scope === 'today' ? 'on' : ''} onClick={() => set('scope', 'today')}><Icon.Calendar /> {T('lb.today')}</button>
            <button className={scope === 'all' ? 'on' : ''} onClick={() => set('scope', 'all')}><Icon.Trophy /> {T('lb.all')}</button>
          </div>
          {auth.me && (
            <div className="seg">
              <button className={!friends ? 'on' : ''} onClick={() => set('friends', '0')}><Icon.Globe /> {T('lb.everyone')}</button>
              <button className={friends ? 'on' : ''} onClick={() => set('friends', '1')}><Icon.Users /> {T('lb.friends')}</button>
            </div>
          )}
        </div>
        <div className="seg scroll-x" role="tablist" aria-label="Game">
          <button className={game === 'all' ? 'on' : ''} onClick={() => set('game', 'all')}><Icon.Grid /> All games</button>
          {LIVE.map(g => (
            <button key={g.id} className={game === g.id ? 'on' : ''} onClick={() => set('game', g.id)} style={{ ['--c' as any]: g.color }}>
              <GameGlyph id={g.id} className="glyph" />{g.name}
            </button>
          ))}
        </div>
      </div>

      {auth.ready && auth.online && auth.config.enabled && !auth.me && (
        <div className="card panel row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <span className="muted" style={{ fontSize: 14 }}>Sign in to put your name on the board. Your solves today will count.</span>
          <button className="btn sm primary" onClick={openSignIn}>Sign in</button>
        </div>
      )}

      <div className="card lb">
        {err ? <p className="muted" style={{ padding: 16 }}>{auth.online ? err : 'Leaderboards need a connection to the Classicade server.'}</p>
          : !board ? <p className="faint" style={{ padding: 16 }}>Loading…</p>
          : !board.rows.length ? (
            <div className="soon-panel">
              {friends ? <Icon.Users width={28} /> : <Icon.Trophy width={28} />}
              <h3 style={{ fontSize: 20 }}>{friends ? 'No friends on this board yet' : scope === 'today' ? 'No ranked solves yet today' : 'The board fills up as days end'}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{friends ? 'Share your friend link from your profile, then race each other on the daily.' : scope === 'today' ? 'Be the first. The top spot is wide open.' : 'Solve dailies while signed in, and your points land here after midnight India time.'}</p>
              <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
                {friends ? <Link className="btn primary" to="/me"><Icon.Link /> Invite friends</Link> : <Link className="btn primary" to={meta ? `/play/${meta.id}/daily` : '/daily'}><Icon.Play /> Play today's {meta ? meta.name : 'set'}</Link>}
              </div>
            </div>
          ) : (
            <>
              {board.rows.map((r, i) => <RowView key={i} r={r} />)}
              {board.me && !board.rows.some(r => r.isMe) && (<><div className="lb-sep">⋯</div><RowView r={board.me} /></>)}
            </>
          )}
      </div>
      {note && <div className="toast" role="status">{note}</div>}
      {board && board.total > board.rows.length && <p className="faint" style={{ fontSize: 12.5, textAlign: 'center' }}>Showing the top {board.rows.length} of {board.total}.</p>}
    </div>
  );
}
