/**
 * Duel rooms: two players race on the same puzzle. Shared by link: /duel/<CODE>.
 *
 * Socket events (client → server, all with an ack callback):
 *   duel:create  {game, level, name}       → {code, pid}
 *   duel:join    {code, name, pid?}        → {pid}   (pid rejoins a seat after a refresh)
 *   duel:ready   {ready}
 *   duel:progress {ghost}                  relayed to the opponent (throttled by clients)
 *   duel:solved  {state, penalties}        server checks the board; first valid solve wins
 *   duel:react   {id}            one of the reaction ids (art is drawn client-side)
 *   duel:rematch
 *   duel:leave
 *   duel:quick   {game, level}             → {code, pid}  join a waiting stranger, or wait for one;
 *                                           after BOT_WAIT_MS a ghost runner (paced on real solve
 *                                           times) takes the other seat
 * Server → client: duel:room (snapshot, personalised with `you`), duel:progress, duel:react.
 *
 * The server owns the clock: it schedules the start and measures every finish itself.
 */
import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { Level } from '../src/engine/types';
import { isSolved, type PlayableGame } from '../src/engine/validate';
import { entryById, isPlayable, randomEntry } from './bank';
import { wordCheck } from './words';
import { cleanDisplayName } from './auth/users';
import type { Auth } from './auth';
import type { Store } from './store';
import type express from 'express';
import { addDays, dailyLevel, dateKey } from '../src/lib/daily';
import { log } from './telemetry';
import { parMs } from '../src/lib/par';

const BOT_WAIT_MS = 12_000;

const COUNTDOWN_MS = 3500;
const PENALTY_MS = 30_000;
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
const REACTION_IDS = new Set(['fire', 'bolt', 'wow', 'heart', 'smile', 'thumb']);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface Player {
  pid: string; name: string; userId: string | null; socketId: string | null;
  ready: boolean; time: number | null; progress: number; ghost: unknown; rematch: boolean;
  /** A ghost runner: finishes at botTime ms unless the human gets there first. */
  bot?: boolean; botTime?: number;
}
interface Room {
  code: string; game: PlayableGame; level: Level; puzzleId: string | null; played: Set<string>;
  state: 'lobby' | 'countdown' | 'playing' | 'finished';
  startAt: number; winner: number | null; players: Player[]; lastActive: number; round: number;
  quick?: boolean;
}

const rooms = new Map<string, Room>();

function newCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
}

/** What each player sees. Never includes the other player's pid (the rejoin secret). */
function snapshot(room: Room, you: number) {
  return {
    code: room.code, game: room.game, level: room.level, state: room.state, round: room.round,
    puzzleId: room.state === 'lobby' ? null : room.puzzleId,
    startAt: room.startAt, serverNow: Date.now(), winner: room.winner, you,
    quick: !!room.quick,
    players: room.players.map(p => ({ name: p.name, ready: p.ready, connected: !!p.socketId || !!p.bot, time: p.time, progress: p.progress, rematch: p.rematch, signedIn: !!p.userId, bot: !!p.bot })),
  };
}

export function attachDuel(io: Server, app: express.Express, { auth, store }: { auth: Auth; store: Store }) {
  /** Duels are for signed-in players; their account name is what the opponent sees. */
  const accountName = async (userId: string | null) => {
    if (!userId) return null;
    const user = await store.getUser(userId).catch(() => null);
    return user ? cleanDisplayName(user.displayName) || 'Player' : null;
  };

  const broadcast = (room: Room) => {
    room.players.forEach((p, i) => { if (p.socketId) io.to(p.socketId).emit('duel:room', snapshot(room, i)); });
  };

  const start = (room: Room) => {
    const entry = randomEntry(room.game, room.level, room.played);
    room.puzzleId = entry.id;
    room.played.add(entry.id);
    room.state = 'countdown';
    room.round++;
    room.startAt = Date.now() + COUNTDOWN_MS;
    room.winner = null;
    for (const p of room.players) { p.time = null; p.progress = 0; p.ghost = null; p.rematch = false; }
    broadcast(room);
    const round = room.round;
    setTimeout(() => { if (room.round === round && room.state === 'countdown') { room.state = 'playing'; broadcast(room); } }, COUNTDOWN_MS);
    const botSeat = room.players.findIndex(p => p.bot);
    if (botSeat >= 0) runBot(room, botSeat, round);
  };

  /** How long the ghost takes: a recent real daily solve at this level when there is one. */
  const botTimeFor = async (game: PlayableGame, level: Level) => {
    const times: number[] = [];
    for (let i = 1; i <= 7 && times.length < 40; i++) {
      const day = addDays(dateKey(), -i);
      if (dailyLevel(game, day) !== level) continue;
      const rows = await store.listResults(day, game).catch(() => []);
      for (const r of rows) if (r.ranked) times.push(r.time);
    }
    if (times.length >= 3) return times[Math.floor(Math.random() * times.length)];
    const par = parMs(game, level);
    return Math.round(par * (0.75 + Math.random() * 0.6));
  };

  const runBot = (room: Room, seat: number, round: number) => {
    const bot = room.players[seat];
    const total = bot.botTime ?? 300_000;
    const tick = setInterval(() => {
      if (room.round !== round || room.state === 'finished' || room.state === 'lobby') return clearInterval(tick);
      if (room.state !== 'playing') return;
      const t = Date.now() - room.startAt;
      if (t >= total) {
        clearInterval(tick);
        bot.time = total; bot.progress = 1;
        room.winner = room.winner ?? seat;
        room.state = 'finished';
        return broadcast(room);
      }
      // Steady with a little wobble, the way people actually solve.
      bot.progress = Math.min(0.97, Math.max(bot.progress, (t / total) * (0.9 + Math.random() * 0.15)));
      const cols = 10;
      const ghost = { progress: bot.progress, cols, rows: 1, cells: Array.from({ length: cols }, (_, i) => (i < Math.floor(bot.progress * cols) ? 1 : 0)) };
      bot.ghost = ghost;
      io.to(`duel:${room.code}`).emit('duel:progress', { seat, ghost });
    }, 1500);
  };

  const addBot = async (room: Room) => {
    if (room.state !== 'lobby' || room.players.length !== 1 || !room.players[0].socketId) return;
    const botTime = await botTimeFor(room.game, room.level);
    if (room.state !== 'lobby' || room.players.length !== 1) return;
    room.players.push({ pid: 'bot', name: 'Ghost runner', userId: null, socketId: null, ready: true, time: null, progress: 0, ghost: null, rematch: false, bot: true, botTime });
    room.players[0].ready = true;
    start(room);
  };

  // Invite preview: what a link shows before you join.
  app.get('/api/duel/:code', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const room = rooms.get(String(req.params.code || '').toUpperCase());
    if (!room) return res.status(404).json({ error: 'not_found' });
    res.json({ code: room.code, game: room.game, level: room.level, state: room.state, host: room.players[0]?.name ?? null, seats: 2 - room.players.length });
  });

  io.on('connection', (socket: Socket) => {
    const userId = auth.userIdFromCookie(socket.request.headers.cookie);
    let current: { room: Room; seat: number } | null = null;
    type Ack = (r: unknown) => void;
    const ack = (cb: unknown): Ack => (typeof cb === 'function' ? (cb as Ack) : () => undefined);

    const seatIn = (room: Room, seat: number) => {
      current = { room, seat };
      room.players[seat].socketId = socket.id;
      room.lastActive = Date.now();
      socket.join(`duel:${room.code}`);
    };

    socket.on('duel:create', async (payload, cb) => {
      const { game, level } = payload ?? {};
      const name = await accountName(userId);
      if (!name) return ack(cb)({ error: 'Sign in to start a duel.', signIn: true });
      if (!isPlayable(game) || ![1, 2, 3, 4, 5].includes(level)) return ack(cb)({ error: 'Pick a game and level.' });
      const room: Room = { code: newCode(), game, level, puzzleId: null, played: new Set(), state: 'lobby', startAt: 0, winner: null, players: [], lastActive: Date.now(), round: 0 };
      const pid = crypto.randomBytes(16).toString('base64url');
      room.players.push({ pid, name, userId, socketId: null, ready: false, time: null, progress: 0, ghost: null, rematch: false });
      rooms.set(room.code, room);
      seatIn(room, 0);
      ack(cb)({ code: room.code, pid });
      broadcast(room);
    });

    socket.on('duel:quick', async (payload, cb) => {
      const { game, level } = payload ?? {};
      const name = await accountName(userId);
      if (!name) return ack(cb)({ error: 'Sign in to find an opponent.', signIn: true });
      if (!isPlayable(game) || ![1, 2, 3, 4, 5].includes(level)) return ack(cb)({ error: 'Pick a game and level.' });
      const pid = crypto.randomBytes(16).toString('base64url');
      const waiting = [...rooms.values()].find(r => r.quick && r.state === 'lobby' && r.game === game && r.level === level
        && r.players.length === 1 && !!r.players[0].socketId && r.players[0].userId !== userId);
      if (waiting) {
        waiting.players.push({ pid, name, userId, socketId: null, ready: true, time: null, progress: 0, ghost: null, rematch: false });
        waiting.players[0].ready = true;
        seatIn(waiting, 1);
        ack(cb)({ code: waiting.code, pid });
        log('duel_matched', { game, level });
        return start(waiting);
      }
      const room: Room = { code: newCode(), game, level, puzzleId: null, played: new Set(), state: 'lobby', startAt: 0, winner: null, players: [], lastActive: Date.now(), round: 0, quick: true };
      room.players.push({ pid, name, userId, socketId: null, ready: false, time: null, progress: 0, ghost: null, rematch: false });
      rooms.set(room.code, room);
      seatIn(room, 0);
      ack(cb)({ code: room.code, pid });
      broadcast(room);
      setTimeout(() => { addBot(room).catch(() => undefined); }, BOT_WAIT_MS);
    });

    socket.on('duel:join', async (payload, cb) => {
      const room = rooms.get(String(payload?.code || '').toUpperCase());
      if (!room) return ack(cb)({ error: 'This duel has ended or the link is wrong.' });
      const name = await accountName(userId);
      if (!name) return ack(cb)({ error: 'Sign in to join this duel.', signIn: true });
      // Rejoin: the seat's secret pid, from the same account.
      const back = room.players.findIndex(p => typeof payload?.pid === 'string' && p.pid === payload.pid && p.userId === userId);
      if (back >= 0) { seatIn(room, back); ack(cb)({ pid: room.players[back].pid }); return broadcast(room); }
      if (room.players.some(p => p.userId === userId)) {
        const seat = room.players.findIndex(p => p.userId === userId); // same account, new tab/device
        seatIn(room, seat); ack(cb)({ pid: room.players[seat].pid }); return broadcast(room);
      }
      if (room.players.length >= 2) return ack(cb)({ error: 'This duel already has two players.' });
      const pid = crypto.randomBytes(16).toString('base64url');
      room.players.push({ pid, name, userId, socketId: null, ready: false, time: null, progress: 0, ghost: null, rematch: false });
      seatIn(room, room.players.length - 1);
      ack(cb)({ pid });
      broadcast(room);
    });

    socket.on('duel:ready', (payload, cb) => {
      if (!current || current.room.state !== 'lobby') return ack(cb)({ error: 'Not in a lobby.' });
      const { room, seat } = current;
      room.players[seat].ready = !!payload?.ready;
      if (room.players.length === 2 && room.players.every(p => p.ready)) start(room); else broadcast(room);
      ack(cb)({ ok: true });
    });

    socket.on('duel:progress', payload => {
      if (!current || current.room.state !== 'playing') return;
      const g = payload?.ghost;
      if (!g || typeof g.progress !== 'number' || !Array.isArray(g.cells) || g.cells.length > 400) return;
      const { room, seat } = current;
      const p = room.players[seat];
      p.progress = Math.max(0, Math.min(1, g.progress));
      p.ghost = { progress: p.progress, cols: g.cols | 0, rows: g.rows | 0, cells: g.cells.map((x: unknown) => Math.max(0, Math.min(1, Number(x) || 0))) };
      room.lastActive = Date.now();
      socket.to(`duel:${room.code}`).emit('duel:progress', { seat, ghost: p.ghost });
    });

    socket.on('duel:solved', (payload, cb) => {
      if (!current || current.room.state !== 'playing') return ack(cb)({ error: 'Not playing.' });
      const { room, seat } = current;
      const p = room.players[seat];
      if (p.time !== null) return ack(cb)({ ok: true });
      const entry = room.puzzleId ? entryById(room.game, room.puzzleId) : null;
      if (!entry || !isSolved(room.game, entry.puzzle, payload?.state, wordCheck())) return ack(cb)({ error: "That board isn't solved." });
      const penalties = Math.max(0, Math.min(50, Number.isInteger(payload?.penalties) ? payload.penalties : 0));
      p.time = Date.now() - room.startAt + penalties * PENALTY_MS;
      p.progress = 1;
      room.winner = room.winner ?? seat;
      room.state = 'finished';
      ack(cb)({ ok: true });
      broadcast(room);
    });

    socket.on('duel:react', payload => {
      if (!current || !REACTION_IDS.has(payload?.id)) return;
      io.to(`duel:${current.room.code}`).emit('duel:react', { seat: current.seat, id: payload.id });
    });

    socket.on('duel:rematch', (_p, cb) => {
      if (!current || current.room.state !== 'finished') return ack(cb)({ error: 'Not finished.' });
      const { room, seat } = current;
      room.players[seat].rematch = true;
      for (const b of room.players) if (b.bot) { b.rematch = true; b.botTime = Math.round((b.botTime ?? 300_000) * (0.85 + Math.random() * 0.3)); }
      if (room.players.length === 2 && room.players.every(p => p.rematch)) start(room); else broadcast(room);
      ack(cb)({ ok: true });
    });

    const leave = () => {
      if (!current) return;
      const { room, seat } = current;
      const p = room.players[seat];
      if (p && p.socketId === socket.id) p.socketId = null;
      // A lobby seat that's left is freed so someone else can take it.
      if (room.state === 'lobby' && seat === 1 && !p.socketId) room.players.splice(1, 1);
      socket.leave(`duel:${room.code}`);
      current = null;
      broadcast(room);
    };
    socket.on('duel:leave', leave);
    socket.on('disconnect', leave);
  });

  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) if (now - room.lastActive > ROOM_IDLE_MS && room.players.every(p => !p.socketId)) rooms.delete(code);
  }, 10 * 60 * 1000).unref();
}
