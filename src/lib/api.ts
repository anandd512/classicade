/**
 * Talks to the Classicade server. The session is an HttpOnly cookie, so the client only
 * keeps a cached copy of "who am I" for rendering.
 */
import { useSyncExternalStore } from 'react';
import { clearPending, mergeServerDailies, readPending, setStoreUser } from './store';
import { dateKey } from './daily';
import { track } from './telemetry';
import { clearBankCache } from './bank';

export interface Me { id: string; email: string | null; displayName: string; nameChosen?: boolean; friendCode?: string | null; providers: string[] }
export interface AuthConfig { enabled: boolean; email: boolean; microsoft: boolean }

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || 'Something went wrong.');
  return data as T;
}

// ---------------------------------------------------------------- auth state
interface AuthState { ready: boolean; online: boolean; me: Me | null; config: AuthConfig }
let state: AuthState = { ready: false, online: false, me: null, config: { enabled: false, email: false, microsoft: false } };
const subs = new Set<() => void>();
const ME_KEY = 'classicade.me';
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  if ('me' in patch) {
    // Remembered so a signed-in player can keep playing offline; progress follows the account.
    if (patch.me) localStorage.setItem(ME_KEY, JSON.stringify(patch.me)); else if (state.online) localStorage.removeItem(ME_KEY);
    setStoreUser(patch.me?.id ?? null);
    if (!patch.me) clearBankCache();
  }
  subs.forEach(s => s());
};

export const useAuth = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => state);
/** Runs cb whenever the auth state changes (sign-in, sign-out, offline). */
export const onAuth = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };
export const getAuth = () => state;

export async function refreshAuth() {
  try {
    const [config, me] = await Promise.all([api<AuthConfig>('/api/auth/config'), api<{ user: Me | null }>('/api/me')]);
    set({ ready: true, online: true, config, me: me.user });
    if (me.user) { submitPending(); syncDailies(); }
  } catch {
    // Offline: whoever last signed in on this device can keep playing; their solves stay local.
    let cached: Me | null = null;
    try { cached = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch { /* ignore */ }
    set({ ready: true, online: false, me: cached });
  }
}

export async function syncDailies() {
  try {
    const { results } = await api<{ results: { day: string; game: string; time: number; hints: number; mistakes: number; stars: number }[] }>('/api/daily/mine');
    mergeServerDailies(results);
  } catch { /* offline: local record stands */ }
}

export const startEmail = (email: string) => api<{ ok: true; devCode?: string }>('/api/auth/email/start', { body: { email } });
export async function verifyEmail(email: string, code: string) {
  const { user } = await api<{ user: Me }>('/api/auth/email/verify', { body: { email, code } });
  set({ me: user });
  track('signin_done', { method: 'email' });
  await submitPending();
  syncDailies();
  return user;
}
export const microsoftUrl = (returnTo = location.pathname) => `/api/auth/oauth/microsoft/start?returnTo=${encodeURIComponent(returnTo)}`;
export async function signOut() { await api('/api/auth/logout', { body: {} }); set({ me: null }); }
export async function rename(displayName: string) {
  const { user } = await api<{ user: Me }>('/api/me', { method: 'PATCH', body: { displayName } });
  set({ me: user });
}
export async function deleteAccount() { await api('/api/me', { method: 'DELETE', body: {} }); set({ me: null }); }

// ---------------------------------------------------------------- daily
const tokenKey = (game: string, day: string) => `classicade.dailyToken.${day}.${game}`;

/** Asks the server to start the clock on today's puzzle (once per game per day). */
export async function ensureDailyToken(game: string, day: string) {
  if (!state.online || localStorage.getItem(tokenKey(game, day))) return;
  try {
    const r = await api<{ day: string; token: string }>('/api/daily/start', { body: { game } });
    if (r.day === day) localStorage.setItem(tokenKey(game, day), r.token);
  } catch { /* offline: the solve will just be unranked */ }
}

export interface SubmitResult { first: boolean; ranked: boolean; rank: number | null; of: number; points: number }

export async function submitDaily(game: string, day: string, payload: { state: unknown; time: number; hints: number; mistakes: number; trace: number[] }): Promise<SubmitResult | null> {
  if (!state.online || !state.me) return null;
  return api<SubmitResult>('/api/daily/submit', { body: { game, day, token: localStorage.getItem(tokenKey(game, day)), ...payload, time: Math.round(payload.time) } });
}

/** Today's dailies a guest solved before signing in: submitted (and ranked if the clock checks out). */
let pendingRun: Promise<void> | null = null;
export function submitPending() {
  pendingRun ??= (async () => {
    const today = dateKey();
    for (const p of readPending()) {
      if (p.day !== today) continue;
      try { await submitDaily(p.game, p.day, p); } catch { /* already submitted or expired */ }
    }
    clearPending();
  })().finally(() => { pendingRun = null; });
  return pendingRun;
}

export interface Distribution { total: number; buckets: { from: number; to: number; count: number }[]; median?: number; you: number | null; fasterThan: number | null }
export const dailyDistribution = (game: string) => api<Distribution>(`/api/daily/distribution?game=${game}`);

// ---------------------------------------------------------------- friends and reports
export interface Friend { name: string; code: string | null }
export const getFriends = () => api<{ code: string; friends: Friend[] }>('/api/friends');
export const addFriend = (code: string) => api<{ ok: true; name: string }>('/api/friends', { body: { code } });
export const removeFriend = (code: string) => api('/api/friends/' + encodeURIComponent(code), { method: 'DELETE', body: {} });
export const reportName = (name: string, where: string) => api('/api/report', { body: { name, where } });
