import { useCallback, useEffect, useMemo, useRef, useState , Suspense } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { GameGlyph, Icon, REACTIONS, type ReactionId } from '../components/icons';
import { DuelContext, type DuelBridge } from '../components/play';
import { LEVELS, type BankEntry, type Level } from '../engine/types';
import { ghostOf, type Ghost, type PlayableGame } from '../engine/validate';
import { useAuth } from '../lib/api';
import { RequireSignIn } from '../components/SignIn';
import { levelOfId, loadLevel } from '../lib/bank';
import { track } from '../lib/telemetry';
import { fmtTime } from '../lib/format';
import { GAMES, gameById } from '../lib/registry';
import { BOARDS, preloadBoard } from '../games/boards';


// ---------------------------------------------------------------- socket + identity
let socket: Socket | null = null;
const getSocket = () => (socket ??= io({ transports: ['websocket', 'polling'] }));
const pidKey = (code: string) => `classicade.duel.${code}`;
const LIVE = GAMES.filter(g => g.available);

interface Snap {
  code: string; game: PlayableGame; level: Level; state: 'lobby' | 'countdown' | 'playing' | 'finished'; round: number;
  puzzleId: string | null; startAt: number; serverNow: number; winner: number | null; you: number; quick?: boolean;
  players: { name: string; ready: boolean; connected: boolean; time: number | null; progress: number; rematch: boolean; signedIn: boolean; bot?: boolean }[];
}

export default function Duel() {
  const { code } = useParams();
  return (
    <RequireSignIn title={code ? 'Sign in to accept the duel' : 'Sign in to duel'}
      detail={code ? "You've been challenged to a puzzle race. Sign in and you'll go straight to the room." : undefined}>
      {code ? <DuelRoom key={code} code={code.toUpperCase()} /> : <DuelCreate />}
    </RequireSignIn>
  );
}

// ================================================================ create
function DuelCreate() {
  const nav = useNavigate();
  const me = useAuth().me!;
  const [game, setGame] = useState<PlayableGame>('sudoku');
  const [level, setLevel] = useState<Level>(2);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (event: 'duel:create' | 'duel:quick') => {
    setBusy(true); setErr('');
    track(event === 'duel:quick' ? 'duel_quick' : 'duel_create', { game, level });
    getSocket().timeout(8000).emit(event, { game, level }, (e: Error | null, r: { code?: string; pid?: string; error?: string }) => {
      setBusy(false);
      if (e || !r?.code) return setErr(r?.error || "Couldn't reach the duel server. Check your connection.");
      sessionStorage.setItem(pidKey(r.code), r.pid!);
      nav(`/duel/${r.code}`, { replace: true });
    });
  };
  const create = () => go('duel:create');

  const meta = gameById(game)!;
  return (
    <div className="container page" style={{ ['--game' as any]: meta.color }}>
      <section style={{ padding: '26px 0 8px' }}>
        <div className="eyebrow">Duel</div>
        <h1 style={{ fontSize: 'clamp(30px, 4.6vw, 46px)', marginTop: 6 }}>Race someone. Same puzzle, live.</h1>
        <p className="muted" style={{ maxWidth: 620, fontSize: 16 }}>Quick match pairs you with another player at your level, or a ghost runner paced on real solve times if nobody's around. Or create a room and send a friend the link. No hints, no pauses: pure solving.</p>
      </section>
      <div className="duel-grid">
        <div className="card panel" style={{ padding: 20, display: 'grid', gap: 18 }}>
          <div>
            <h4>Game</h4>
            <div className="pick">
              {LIVE.map(g => (
                <button key={g.id} className={game === g.id ? 'on' : ''} onClick={() => setGame(g.id as PlayableGame)} style={{ ['--game' as any]: g.color }}>
                  <GameGlyph id={g.id} className="glyph" />{g.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h4>Level</h4>
            <div className="levels">{LEVELS.map(l => <button key={l.id} className={level === l.id ? 'on' : ''} onClick={() => setLevel(l.id)}>{l.name}</button>)}</div>
            <p className="faint" style={{ fontSize: 12.5, margin: '8px 0 0' }}>{meta.levels[level]}</p>
          </div>
          <p className="faint" style={{ fontSize: 12.5, margin: 0 }}>You'll appear as <b style={{ color: 'var(--text)' }}>{me.displayName}</b>. Change it on your profile.</p>
          <div className="duel-actions">
            <button className="btn primary" disabled={busy} onClick={() => go('duel:quick')}><Icon.Bolt /> {busy ? 'Connecting…' : 'Quick match'}</button>
            <button className="btn" disabled={busy} onClick={create}><Icon.Link /> Room for a friend</button>
          </div>
          {err && <p style={{ color: 'var(--bad)', margin: 0, fontSize: 13.5 }}>{err}</p>}
        </div>
        <div className="card panel" style={{ padding: 20 }}>
          <h4>How a duel works</h4>
          <ol className="muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 14 }}>
            <li>Quick match finds an opponent at your game and level within seconds; a ghost runner steps in if nobody's waiting.</li>
            <li>Or create a room and share its link by WhatsApp, chat or anything else.</li>
            <li>When you're both ready, a 3-2-1 countdown starts the clock for both of you at the same instant.</li>
            <li>You see your opponent's board fill up live (where they've written, never what).</li>
            <li>The first correct solve wins. The server checks every board and keeps the time.</li>
            <li>Rematch with one tap. You'll get a fresh puzzle at the same level.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}

// ================================================================ room
function DuelRoom({ code }: { code: string }) {
  const [room, setRoom] = useState<Snap | null>(null);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<{ game: PlayableGame; level: Level; host: string | null; seats: number } | null>(null);
  const [pid, setPid] = useState(() => sessionStorage.getItem(pidKey(code)));
  const [oppGhost, setOppGhost] = useState<Ghost | null>(null);
  const [myGhost, setMyGhost] = useState<Ghost | null>(null);
  const [entry, setEntry] = useState<BankEntry<any> | null>(null);
  const [floats, setFloats] = useState<{ key: number; id: ReactionId; x: number }[]>([]);
  const [now, setNow] = useState(Date.now());
  const offset = useRef(0);

  // Join (or rejoin after a refresh or dropped connection).
  const join = useCallback((withPid: string | null) => {
    getSocket().timeout(8000).emit('duel:join', { code, pid: withPid }, (e: Error | null, r: { pid?: string; error?: string }) => {
      if (e) return setErr("Couldn't reach the duel server. Check your connection.");
      if (r?.error) return setErr(r.error);
      sessionStorage.setItem(pidKey(code), r.pid!);
      setPid(r.pid!);
    });
  }, [code]);

  useEffect(() => {
    const s = getSocket();
    const onRoom = (snap: Snap) => { offset.current = snap.serverNow - Date.now(); setRoom(snap); };
    const onProgress = ({ ghost }: { ghost: Ghost }) => setOppGhost(ghost);
    const onReact = ({ id }: { id: ReactionId }) => {
      if (!REACTIONS.some(r => r.id === id)) return;
      const key = Math.random();
      setFloats(f => [...f, { key, id, x: 20 + Math.random() * 60 }]);
      setTimeout(() => setFloats(f => f.filter(x => x.key !== key)), 1800);
    };
    const onConnect = () => { const p = sessionStorage.getItem(pidKey(code)); if (p) join(p); };
    s.on('duel:room', onRoom); s.on('duel:progress', onProgress); s.on('duel:react', onReact); s.on('connect', onConnect);
    if (pid) join(pid);
    else fetch(`/api/duel/${code}`).then(r => (r.ok ? r.json() : Promise.reject())).then(setPreview).catch(() => setErr('This duel has ended or the link is wrong.'));
    return () => {
      s.off('duel:room', onRoom); s.off('duel:progress', onProgress); s.off('duel:react', onReact); s.off('connect', onConnect);
      s.emit('duel:leave');
    };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch the board's code as soon as we know the game, so the race never starts on a spinner.
  useEffect(() => { if (room?.game) preloadBoard(room.game); }, [room?.game]);
  // Load the puzzle once the server deals it.
  useEffect(() => {
    if (!room?.puzzleId) { setEntry(null); return; }
    loadLevel(room.game, levelOfId(room.puzzleId) ?? room.level).then(b => setEntry(b.find(e => e.id === room.puzzleId) ?? null));
    setOppGhost(null); setMyGhost(null);
  }, [room?.puzzleId, room?.round, room?.game]);

  useEffect(() => {
    if (room?.state !== 'countdown' && room?.state !== 'playing') return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [room?.state]);

  // Progress is sent at most ~3 times a second.
  const lastSent = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bridge: DuelBridge | null = useMemo(() => {
    if (!room || !entry) return null;
    const send = (state: unknown) => {
      const g = ghostOf(room.game, entry.puzzle, state);
      setMyGhost(g);
      const go = () => { lastSent.current = Date.now(); getSocket().emit('duel:progress', { ghost: g }); };
      if (pending.current) clearTimeout(pending.current);
      const wait = 300 - (Date.now() - lastSent.current);
      if (wait <= 0) go(); else pending.current = setTimeout(go, wait);
    };
    return {
      onProgress: send,
      onSolved: (state, penalties) => getSocket().emit('duel:solved', { state, penalties }, (r: { error?: string }) => { if (r?.error) setErr(r.error); }),
      finished: room.state === 'finished',
      panel: null,
      compact: null,
      saveKey: `classicade.duelboard.${room.code}.${room.round}`,
      startAtLocal: room.startAt - offset.current,
    };
  }, [room, entry]);

  if (err && !room) return <div className="container page"><div className="card soon-panel"><Icon.Swords width={28} /><h2>Hmm.</h2><p className="muted" style={{ margin: 0 }}>{err}</p><Link className="btn primary" to="/duel">Start a new duel</Link></div></div>;

  // ---- invitee: pick a name, then take the seat
  if (!room) {
    if (!preview) return <div className="container page"><p className="faint">Connecting…</p></div>;
    const meta = gameById(preview.game)!;
    return (
      <div className="container page" style={{ ['--game' as any]: meta.color }}>
        <div className="card modal" style={{ margin: '40px auto' }}>
          <GameGlyph id={preview.game} className="glyph" />
          <div className="eyebrow" style={{ marginTop: 10 }}>You're challenged</div>
          <h2 style={{ margin: '6px 0' }}>{preview.host ?? 'A friend'} wants to duel</h2>
          <p className="muted" style={{ marginTop: 0 }}>{meta.name} · {LEVELS[preview.level - 1].name}. Same puzzle, live progress, first correct solve wins.</p>
          {preview.seats > 0 ? (
            <button className="btn primary" style={{ width: '100%' }} onClick={() => join(null)}><Icon.Swords /> Take the challenge</button>
          ) : <p className="muted">This duel already has two players.</p>}
        </div>
      </div>
    );
  }

  const meta = gameById(room.game)!;
  const me = room.players[room.you], opp = room.players[1 - room.you];
  const link = `${location.origin}/duel/${room.code}`;
  const clock = now + offset.current;
  const react = (id: ReactionId) => getSocket().emit('duel:react', { id });

  // ---- lobby
  if (room.state === 'lobby' && room.quick) {
    return (
      <div className="container page" style={{ ['--game' as any]: meta.color }}>
        <div className="card empty-state finding">
          <span className="pulse-dot" aria-hidden />
          <h1>Finding an opponent…</h1>
          <p className="muted">{meta.name} · {LEVELS[room.level - 1].name}. If nobody joins in a few seconds, a ghost runner paced on real solve times takes the other seat.</p>
          <Link className="btn" to="/duel">Cancel</Link>
        </div>
      </div>
    );
  }
  if (room.state === 'lobby') {
    const share = async () => { try { await navigator.share?.({ title: 'Classicade duel', text: `Duel me at ${meta.name}!`, url: link }); } catch { /* cancelled */ } };
    return (
      <div className="container page" style={{ ['--game' as any]: meta.color }}>
        <section style={{ padding: '26px 0 8px' }}>
          <div className="eyebrow">Duel room · {room.code}</div>
          <h1 style={{ fontSize: 'clamp(28px, 4.4vw, 42px)', marginTop: 6 }}>{meta.name} · {LEVELS[room.level - 1].name}</h1>
        </section>
        <div className="duel-grid">
          <div className="card panel" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <h4>Players</h4>
            {[0, 1].map(i => {
              const p = room.players[i];
              return p ? (
                <div key={i} className="seat">
                  <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                  <div><b>{p.name}</b>{i === room.you && <span className="faint"> (you)</span>}<div className="faint" style={{ fontSize: 12 }}>{p.connected ? (i === 0 ? 'Host' : 'Challenger') : 'Reconnecting…'}</div></div>
                  <span className={'chip st' + (p.ready ? ' game' : '')}>{p.ready ? <><Icon.Check /> Ready</> : 'Not ready'}</span>
                </div>
              ) : <div key={i} className="seat empty"><Icon.User width={22} /> Waiting for your opponent to open the link…</div>;
            })}
            <button className={'btn' + (me.ready ? '' : ' primary')} onClick={() => getSocket().emit('duel:ready', { ready: !me.ready })} disabled={!opp && !me.ready}>
              {me.ready ? 'Not ready yet' : opp ? "I'm ready" : 'Waiting for opponent'}
            </button>
            <p className="faint" style={{ fontSize: 12.5, margin: 0 }}>The countdown starts as soon as you're both ready.</p>
          </div>
          <div className="card panel" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <h4>Invite</h4>
            <div className="invite">
              <input className="input" readOnly value={link} onFocus={e => e.target.select()} aria-label="Invite link" />
              <button className="btn" onClick={() => navigator.clipboard.writeText(link)}>Copy</button>
            </div>
            <div className="row wrap">
              <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`Duel me at ${meta.name} on Classicade: ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
              {'share' in navigator && <button className="btn" onClick={share}><Icon.Share /> Share</button>}
            </div>
            <p className="faint" style={{ fontSize: 12.5, margin: 0 }}>Room code <b className="mono" style={{ color: 'var(--text)' }}>{room.code}</b>. Links stay open until both players leave.</p>
          </div>
        </div>
      </div>
    );
  }

  // ---- countdown / race / result
  const left = Math.ceil((room.startAt - clock) / 1000);
  const panel = (
    <div className="card opp">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="eyebrow">Opponent</span>
        <span className="mono faint" style={{ fontSize: 13 }}>{fmtTime(Math.max(0, clock - room.startAt))}</span>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <span className="avatar">{opp?.name.slice(0, 1).toUpperCase()}</span>
        <div style={{ flex: 1 }}>
          <b>{opp?.name}</b>{!opp?.connected && <span className="faint" style={{ fontSize: 12 }}> · reconnecting…</span>}
          <div className="bar"><i style={{ width: `${Math.round((oppGhost?.progress ?? opp?.progress ?? 0) * 100)}%` }} /></div>
        </div>
        <span className="mono" style={{ fontWeight: 700 }}>{Math.round((oppGhost?.progress ?? opp?.progress ?? 0) * 100)}%</span>
      </div>
      {oppGhost && <GhostGrid g={oppGhost} />}
      <div className="row" style={{ marginTop: 14 }}>
        <span className="faint" style={{ fontSize: 12.5, width: 34 }}>You</span>
        <div className="bar" style={{ flex: 1, marginTop: 0 }}><i style={{ width: `${Math.round((myGhost?.progress ?? 0) * 100)}%`, background: 'var(--text-2)' }} /></div>
      </div>
      <div className="reacts">{REACTIONS.map(r => <button key={r.id} onClick={() => react(r.id)} aria-label={`Send: ${r.label}`} style={{ color: r.color }}><r.Icon /></button>)}</div>
    </div>
  );

  const oppPct = Math.round((oppGhost?.progress ?? opp?.progress ?? 0) * 100);
  // Phones: a slim race bar above the board, so the opponent is visible without scrolling.
  const compact = (
    <div className="race-bar">
      <span className="avatar">{opp?.name.slice(0, 1).toUpperCase()}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
          <b className="nm">{opp?.name}{!opp?.connected && <span className="faint"> · away</span>}</b>
          <span className="mono">{oppPct}%</span>
        </div>
        <div className="bar"><i style={{ width: `${oppPct}%` }} /></div>
        <div className="bar mine"><i style={{ width: `${Math.round((myGhost?.progress ?? 0) * 100)}%` }} /></div>
      </div>
      <button className="btn ghost sm icon" onClick={() => react('thumb')} aria-label="Send: well played" style={{ color: '#3ddc97' }}><Icon.ThumbsUp /></button>
      <button className="btn ghost sm icon" onClick={() => react('fire')} aria-label="Send: on fire" style={{ color: '#ff8a3d' }}><Icon.Flame /></button>
    </div>
  );

  const Game = BOARDS[room.game] as React.ComponentType<{ entry: BankEntry<any>; mode: 'duel' }>;
  return (
    <div style={{ ['--game' as any]: meta.color }}>
      {room.state === 'countdown' && <div className="countdown"><div style={{ textAlign: 'center' }}><b key={left}>{left > 0 ? left : 'Go!'}</b><p className="muted">{me.name} vs {opp?.name}</p></div></div>}
      {entry && bridge && room.state !== 'countdown' && (
        <DuelContext.Provider value={{ ...bridge, panel, compact }}>
          <Suspense fallback={<div className="board-skeleton" />}><Game key={room.round} entry={entry} mode="duel" /></Suspense>
        </DuelContext.Provider>
      )}
      {room.state === 'finished' && <DuelResult room={room} oppProgress={oppGhost?.progress ?? opp?.progress ?? 0} />}
      {floats.map(f => { const r = REACTIONS.find(x => x.id === f.id)!; return <span key={f.key} className="float-react" style={{ left: `${f.x}%`, bottom: 80, color: r.color }}><r.Icon /></span>; })}
    </div>
  );
}

function GhostGrid({ g }: { g: Ghost }) {
  return (
    <div className={'ghost' + (g.cols === 1 ? ' strips' : '')} style={{ gridTemplateColumns: `repeat(${g.cols}, 1fr)` }} aria-hidden>
      {g.cells.map((v, i) => <i key={i} style={{ background: v ? `color-mix(in srgb, var(--game) ${Math.round(v * 100)}%, var(--surface-3))` : undefined }} />)}
    </div>
  );
}

function DuelResult({ room, oppProgress }: { room: Snap; oppProgress: number }) {
  const me = room.players[room.you], opp = room.players[1 - room.you];
  const won = room.winner === room.you;
  const winner = room.players[room.winner ?? 0];
  return (
    <div className="modal-back">
      <div className="card modal" style={{ textAlign: 'center' }}>
        <div className="eyebrow">Duel · {gameById(room.game)!.name} · {LEVELS[room.level - 1].name}</div>
        {won && <Icon.Trophy width={40} height={40} style={{ color: '#ffc94a', marginTop: 6 }} />}
        <h2 style={{ margin: '8px 0' }}>{won ? 'You win' : `${winner.name} wins`}</h2>
        <div className="result-stats" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div><div className="v">{won ? fmtTime(me.time ?? 0) : `${Math.round((me.progress || 0) * 100)}%`}</div><div className="k">{me.name} (you)</div></div>
          <div><div className="v">{!won ? fmtTime(opp.time ?? 0) : `${Math.round(oppProgress * 100)}%`}</div><div className="k">{opp.name}</div></div>
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn" to="/duel">Leave</Link>
          <button className="btn primary" disabled={me.rematch} onClick={() => getSocket().emit('duel:rematch')}>
            <Icon.Refresh /> {me.rematch ? `Waiting for ${opp.name}…` : opp.rematch ? 'Accept rematch' : 'Rematch'}
          </button>
        </div>
        {opp.rematch && !me.rematch && <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>{opp.name} wants a rematch.</p>}
      </div>
    </div>
  );
}
