/** Service worker registration and the "install the app" prompt. */
import { useSyncExternalStore } from 'react';
import { track, visitCount } from './telemetry';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
const subs = new Set<() => void>();
const ping = () => subs.forEach(s => s());
const DISMISS = 'classicade.installDismissed';

export function initPwa() {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallEvent; ping(); });
  window.addEventListener('appinstalled', () => { deferred = null; track('install_done'); ping(); });
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
const dismissed = () => { try { return Number(localStorage.getItem(DISMISS) || 0) > Date.now() - 14 * 86400000; } catch { return true; } };

/** What the install banner should offer right now: a native prompt, iOS instructions, or nothing. */
export function useInstall() {
  useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => deferred);
  const eligible = !standalone() && !dismissed() && visitCount() >= 2;
  return {
    kind: !eligible ? null : deferred ? 'prompt' as const : isIos() ? 'ios' as const : null,
    install: async () => { if (!deferred) return; track('install_prompt'); await deferred.prompt(); deferred = null; ping(); },
    dismiss: () => { try { localStorage.setItem(DISMISS, String(Date.now())); } catch { /* ignore */ } ping(); },
  };
}
