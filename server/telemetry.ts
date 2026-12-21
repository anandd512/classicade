/**
 * Observability without a vendor SDK.
 *
 *   POST /api/t/event  {name, props?}         product events (funnel: land, sign-in, first solve…)
 *   POST /api/t/error  {message, stack?, url?} client-side errors
 *   GET  /api/admin/metrics?days=14           daily event counts (ADMIN_EMAILS only)
 *
 * Every event and error is written as one JSON line to stdout, which App Service keeps in its
 * log stream. Daily counts are also kept in the store (meta `metrics:<day>`), flushed once a
 * minute. When APPLICATIONINSIGHTS_CONNECTION_STRING is set, events, errors and server
 * exceptions are also forwarded to Application Insights over its ingestion API.
 */
import express from 'express';
import { dateKey, addDays } from '../src/lib/daily';
import { noStore, rateLimit } from './http';
import type { Auth } from './auth';
import type { Store } from './store';

const EVENT_NAMES = new Set([
  'app_open', 'first_visit', 'return_visit', 'signin_open', 'signin_done', 'puzzle_start', 'puzzle_solve',
  'daily_solve', 'set_complete', 'hint', 'share', 'duel_create', 'duel_quick', 'challenge_open', 'install_prompt',
  'install_done', 'friend_add', 'guest_gate', 'premium_view', 'lesson_done',
]);

/** One structured log line. */
export function log(kind: string, data: Record<string, unknown> = {}) {
  try { console.log(JSON.stringify({ t: new Date().toISOString(), kind, ...data })); } catch { /* never throw from logging */ }
}

// ---------------------------------------------------------------- Application Insights (optional)
const ai = (() => {
  const cs = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING;
  if (!cs) return null;
  const parts = Object.fromEntries(cs.split(';').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k.toLowerCase(), v]));
  const key = parts.instrumentationkey;
  const endpoint = (parts.ingestionendpoint || 'https://dc.services.visualstudio.com/').replace(/\/+$/, '');
  return key ? { key, url: `${endpoint}/v2/track` } : null;
})();

function forward(type: 'Event' | 'Exception', data: Record<string, unknown>) {
  if (!ai) return;
  const envelope = type === 'Event'
    ? { name: 'Microsoft.ApplicationInsights.Event', iKey: ai.key, time: new Date().toISOString(), data: { baseType: 'EventData', baseData: { ver: 2, name: data.name, properties: data.props } } }
    : { name: 'Microsoft.ApplicationInsights.Exception', iKey: ai.key, time: new Date().toISOString(), data: { baseType: 'ExceptionData', baseData: { ver: 2, exceptions: [{ typeName: 'Error', message: String(data.message).slice(0, 1000), hasFullStack: !!data.stack, stack: String(data.stack ?? '').slice(0, 8000) }], properties: { source: data.source, url: data.url } } } };
  fetch(ai.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(envelope) }).catch(() => undefined);
}

export function reportServerError(err: unknown, where: string) {
  const e = err as Error;
  log('server_error', { where, message: e?.message, stack: e?.stack?.split('\n').slice(0, 6).join(' | ') });
  forward('Exception', { message: e?.message, stack: e?.stack, source: 'server', url: where });
}

// ---------------------------------------------------------------- daily counters
const pending = new Map<string, number>();
const bump = (name: string) => pending.set(name, (pending.get(name) ?? 0) + 1);

async function flush(store: Store) {
  if (!pending.size) return;
  const day = dateKey();
  const batch = new Map(pending);
  pending.clear();
  try {
    const cur = await store.getMeta(`metrics:${day}`);
    const counts: Record<string, number> = cur?.value ? JSON.parse(cur.value) : {};
    for (const [k, v] of batch) counts[k] = (counts[k] ?? 0) + v;
    await store.putMeta({ id: `metrics:${day}`, value: JSON.stringify(counts), at: Date.now() });
  } catch (err) {
    for (const [k, v] of batch) pending.set(k, (pending.get(k) ?? 0) + v);
    log('metrics_flush_failed', { message: (err as Error).message });
  }
}

const cleanProps = (p: unknown) => {
  if (!p || typeof p !== 'object') return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(p as Record<string, unknown>).slice(0, 12)) {
    if (!/^[a-z_]{1,24}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 64);
  }
  return out;
};

export function createTelemetryRouter({ store, auth }: { store: Store; auth: Auth }) {
  const router = express.Router();
  // sendBeacon posts text/plain, so accept any content type here (no state is changed for anyone else).
  const body = express.json({ limit: '16kb', type: () => true });
  const limit = rateLimit({ windowMs: 60 * 1000, max: 120 });
  setInterval(() => { flush(store); }, 60_000).unref();
  router.use('/api/t', noStore);

  router.post('/api/t/event', limit, body, (req, res) => {
    const name = String(req.body?.name ?? '');
    if (!EVENT_NAMES.has(name)) return res.status(204).end();
    const props = cleanProps(req.body?.props);
    bump(name);
    if (typeof props.game === 'string') bump(`${name}:${props.game}`);
    log('event', { name, ...props });
    forward('Event', { name, props });
    res.status(204).end();
  });

  router.post('/api/t/error', limit, body, (req, res) => {
    const message = String(req.body?.message ?? '').slice(0, 500);
    if (!message) return res.status(204).end();
    const stack = String(req.body?.stack ?? '').slice(0, 4000);
    const url = String(req.body?.url ?? '').slice(0, 200);
    bump('client_error');
    log('client_error', { message, url, stack: stack.split('\n').slice(0, 5).join(' | ') });
    forward('Exception', { message, stack, url, source: 'client' });
    res.status(204).end();
  });

  router.get('/api/admin/metrics', noStore, async (req, res) => {
    const user = await auth.requireUser(req, res);
    if (!user) return;
    const admins = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!user.email || !admins.includes(user.email.toLowerCase())) return res.status(403).json({ error: 'Admins only.' });
    await flush(store);
    const days = Math.max(1, Math.min(60, Number(req.query.days) || 14));
    const out: Record<string, Record<string, number>> = {};
    for (let i = 0; i < days; i++) {
      const day = addDays(dateKey(), -i);
      const m = await store.getMeta(`metrics:${day}`);
      out[day] = m?.value ? JSON.parse(m.value) : {};
    }
    res.json({ days: out });
  });

  return router;
}
