import { Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { BankEntry } from '../engine/types';
import { GUEST_CLASSIC_MAX, levelOfId, loadLevel } from '../lib/bank';
import { DAILY_EPOCH_KEY, dailyLevel, dateKey, pickDaily } from '../lib/daily';
import { gameById, type GameId } from '../lib/registry';
import type { Mode } from '../lib/store';
import { useAuth } from '../lib/api';
import { track } from '../lib/telemetry';
import { BOARDS } from '../games/boards';
import { RequireSignIn } from '../components/SignIn';

/**
 * Guests can try the Daily, the archive and the first Classic levels; Expert and World-Class
 * (and duels) need a free account.
 */
export default function PlayGate() {
  const { game, mode, id } = useParams() as { game: GameId; mode: Mode; id?: string };
  const auth = useAuth();
  const meta = gameById(game ?? '');
  const level = mode === 'classic' && id ? levelOfId(id) : null;
  const guestOk = mode === 'daily' || mode === 'archive' || (mode === 'classic' && level !== null && level <= GUEST_CLASSIC_MAX);
  useEffect(() => { if (auth.ready && !auth.me && !guestOk) track('guest_gate', { game, level: level ?? 0 }); }, [auth.ready, auth.me, guestOk, game, level]);
  if (guestOk || !auth.config.enabled) return <Play />;
  return (
    <RequireSignIn
      title={meta ? `Sign in to play ${meta.name} at this level` : undefined}
      detail="Beginner, Casual and every Daily are open to everyone. Skilled and above need a free account, which also keeps your progress, streaks and personal bests on every device.">
      <Play />
    </RequireSignIn>
  );
}

function Play() {
  const { game, mode, id } = useParams() as { game: GameId; mode: Mode; id?: string };
  const [entry, setEntry] = useState<BankEntry<any> | null>(null);
  const [err, setErr] = useState('');
  const [today] = useState(dateKey);
  const meta = gameById(game);

  useEffect(() => {
    setEntry(null); setErr('');
    if (!meta?.available) return;
    const archiveDay = mode === 'archive' && id && /^\d{4}-\d{2}-\d{2}$/.test(id) && id >= DAILY_EPOCH_KEY && id < today ? id : null;
    if (mode === 'archive' && !archiveDay) { setErr(id === today ? "That's today's puzzle. Play it from the Daily page." : 'No daily was published for that date.'); return; }
    const day = mode === 'daily' ? today : archiveDay;
    const level = day ? dailyLevel(game, day) : id ? levelOfId(id) : null;
    if (!level) { setErr('Puzzle not found.'); return; }
    loadLevel(game, level).then(pool => {
      const e = day ? pickDaily(pool, game, day) : pool.find(b => b.id === id);
      if (!e) setErr('Puzzle not found.'); else setEntry(e);
    }).catch(e => setErr(String(e.message ?? e)));
  }, [game, mode, id, meta, today]);

  if (!meta?.available) return <div className="container page"><h1>Not available yet</h1><p><Link to="/">Back home</Link></p></div>;
  if (err) return <div className="container page"><div className="card empty-state"><h1>Hmm.</h1><p className="muted">{err}</p><Link className="btn" to={`/g/${game}`}>Back to {meta.name}</Link></div></div>;
  if (!entry) return <div className="container page"><div className="board-skeleton" aria-label="Loading puzzle" /></div>;

  const props = { entry, mode, dailyKey: mode === 'daily' ? today : mode === 'archive' ? id : undefined };
  const k = `${mode}:${id ?? ''}:${entry.id}`;
  const Board = BOARDS[game as keyof typeof BOARDS] as React.ComponentType<any> | undefined;
  if (!Board) return null;
  return <Suspense fallback={<div className="container page"><div className="board-skeleton" aria-label="Loading puzzle" /></div>}><Board key={k} {...props} /></Suspense>;
}
