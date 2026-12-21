/**
 * Keeps Classic, Practice, achievements and games in progress in step across a player's
 * devices. Pushes this device's progress a few seconds after it changes (and every 30s while
 * playing, since saves are written without notifying), and when the page is hidden; the server
 * merges and returns the union, which is folded back in. Offline, everything stays local and
 * syncs on the next visit.
 */
import { getAuth, onAuth } from './api';
import { applyProgress, progressPayload, subscribeStore } from './store';
import { fingerprint } from './progressMerge';

let lastSynced = '';
let lastUser: string | null = null;
let running: Promise<void> | null = null;
let timer = 0;

const signedIn = () => { const a = getAuth(); return a.online && !!a.me; };

export function syncNow(): Promise<void> {
  if (!signedIn()) return Promise.resolve();
  running ??= (async () => {
    try {
      const res = await fetch('/api/progress', {
        method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: progressPayload() }),
      });
      if (!res.ok) return;
      const { data } = await res.json();
      applyProgress(data);
      lastSynced = fingerprint(progressPayload());
    } catch { /* offline: try again later */ }
  })().finally(() => { running = null; });
  return running;
}

const changed = () => fingerprint(progressPayload()) !== lastSynced;
const schedule = (ms = 4000) => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (changed()) syncNow(); }, ms); };

export function initSync() {
  onAuth(() => {
    const id = getAuth().me?.id ?? null;
    if (id && id !== lastUser) { lastUser = id; lastSynced = ''; syncNow(); }
    if (!id) lastUser = null;
  });
  subscribeStore(() => { if (signedIn()) schedule(); });
  window.setInterval(() => { if (signedIn() && changed()) syncNow(); }, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !signedIn() || !changed()) return;
    // keepalive lets the request finish as the tab goes to the background or closes.
    fetch('/api/progress', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: progressPayload() }) }).catch(() => undefined);
    lastSynced = fingerprint(progressPayload());
  });
  // Coming back to the tab: pick up what other devices did meanwhile.
  window.addEventListener('focus', () => { if (signedIn()) schedule(500); });
}
