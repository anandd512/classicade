/**
 * Product events and client errors, sent to our own server (no third-party trackers, no
 * cookies). Events carry a coarse game/level/mode, never puzzle content or personal data.
 */
type Props = Record<string, string | number | boolean | undefined>;

const send = (path: string, body: unknown) => {
  try {
    const data = JSON.stringify(body);
    if (navigator.sendBeacon && navigator.sendBeacon(path, new Blob([data], { type: 'text/plain' }))) return;
    fetch(path, { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => undefined);
  } catch { /* never break the app for telemetry */ }
};

export function track(name: string, props: Props = {}) {
  const clean: Props = {};
  for (const [k, v] of Object.entries(props)) if (v !== undefined) clean[k] = v;
  send('/api/t/event', { name, props: clean });
}

let errorsSent = 0;
function reportError(message: string, stack?: string) {
  if (errorsSent++ > 20) return; // a broken loop shouldn't flood the server
  send('/api/t/error', { message, stack, url: location.pathname });
}

const VISITS = 'classicade.visits';
/** Install once at start-up: error capture plus first-visit / return-visit funnel events. */
export function initTelemetry() {
  window.addEventListener('error', e => reportError(e.message || 'error', e.error?.stack));
  window.addEventListener('unhandledrejection', e => reportError(String((e.reason as Error)?.message ?? e.reason), (e.reason as Error)?.stack));
  let v: { first: number; last: number; count: number } | null = null;
  try { v = JSON.parse(localStorage.getItem(VISITS) || 'null'); } catch { /* ignore */ }
  const now = Date.now();
  if (!v) {
    v = { first: now, last: now, count: 1 };
    track('first_visit', { referrer: document.referrer ? new URL(document.referrer).hostname : 'direct' });
  } else if (now - v.last > 30 * 60 * 1000) {
    v.count++;
    track('return_visit', { days_since_first: Math.floor((now - v.first) / 86400000), visit: v.count });
  }
  v.last = now;
  try { localStorage.setItem(VISITS, JSON.stringify(v)); } catch { /* ignore */ }
  track('app_open', { standalone: matchMedia('(display-mode: standalone)').matches });
}

export const visitCount = () => { try { return (JSON.parse(localStorage.getItem(VISITS) || 'null') as { count: number } | null)?.count ?? 1; } catch { return 1; } };
