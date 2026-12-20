import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './icons';
import { microsoftUrl, refreshAuth, startEmail, useAuth, verifyEmail } from '../lib/api';

// ---------------------------------------------------------------- open/close from anywhere
let open = false;
const subs = new Set<() => void>();
export function openSignIn() { open = true; subs.forEach(s => s()); }
function closeSignIn() { open = false; subs.forEach(s => s()); }
const useOpen = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => open);

const AUTH_ERRORS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled.',
  expired: 'That sign-in took too long. Please try again.',
  conflict: 'That email already has an account. Sign in with an email code for it instead.',
  failed: "Microsoft sign-in didn't work. Please try again.",
};

function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 21 21" width="18" height="18" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#f25022" /><rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" /><rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

/** Email code + Microsoft sign-in. Used in the modal and inline on the "sign in to play" gate. */
function SignInForm({ onStep }: { onStep?: (s: 'email' | 'code', email: string) => void }) {
  const auth = useAuth();
  const loc = useLocation();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [devCode, setDevCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (step === 'code') codeRef.current?.focus(); onStep?.(step, email); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true); setErr('');
    try { const r = await startEmail(email.trim()); setDevCode(r.devCode ?? ''); setStep('code'); } catch (x) { setErr((x as Error).message); }
    setBusy(false);
  };
  const verify = async (value = code) => {
    setBusy(true); setErr('');
    try { await verifyEmail(email.trim(), value); } catch (x) { setErr((x as Error).message); setCode(''); }
    setBusy(false);
  };

  if (!auth.online) return <p className="muted">You're offline. Connect to the internet to sign in.</p>;
  if (!auth.config.enabled) return <p className="muted">Sign-in isn't available right now. Please try again in a little while.</p>;
  return (
    <>
      {step === 'email' ? (
        <>
          {auth.config.microsoft && (
            <a className="btn" style={{ width: '100%' }} href={microsoftUrl(loc.pathname + loc.search)}><MicrosoftLogo /> Continue with Microsoft</a>
          )}
          {auth.config.microsoft && auth.config.email && <div className="divider"><span>or</span></div>}
          {auth.config.email && (
            <form onSubmit={sendCode} className="grid" style={{ gap: 10 }}>
              <input className="input" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email address" />
              <button className="btn primary" disabled={busy || !email.includes('@')} type="submit">{busy ? 'Sending…' : 'Email me a code'}</button>
            </form>
          )}
        </>
      ) : (
        <div className="grid" style={{ gap: 10 }}>
          {devCode ? (
            <p className="dev-code" role="status">
              <b>Development mode:</b> no email is sent when running locally. Your code is <span className="mono">{devCode}</span>
              <button className="btn sm" type="button" onClick={() => { setCode(devCode); verify(devCode); }}>Use it</button>
            </p>
          ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>We sent a 6-digit code to <b style={{ color: 'var(--text)' }}>{email}</b>. It expires in 10 minutes. Check your spam folder if it doesn't arrive within a minute.</p>}
          <input ref={codeRef} className="input code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" aria-label="6-digit code"
            value={code} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} />
          <button className="btn primary" disabled={busy || code.length !== 6} onClick={() => verify()}>{busy ? 'Checking…' : 'Sign in'}</button>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="btn ghost sm" onClick={() => setStep('email')}><Icon.Back /> Different email</button>
            <button className="btn ghost sm" disabled={busy} onClick={() => sendCode()}>Resend code</button>
          </div>
        </div>
      )}
      {err && <p role="alert" style={{ color: 'var(--bad)', fontSize: 13.5, margin: '12px 0 0' }}>{err}</p>}
    </>
  );
}

/** Mounted once in App. */
export function SignInHost() {
  const isOpen = useOpen();
  const auth = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [toast, setToast] = useState('');

  useEffect(() => { refreshAuth(); }, []);

  // OAuth callback errors come back as ?auth_error=<code>.
  useEffect(() => {
    const params = new URLSearchParams(loc.search);
    const e = params.get('auth_error');
    if (!e) return;
    params.delete('auth_error');
    nav({ pathname: loc.pathname, search: params.toString() ? `?${params}` : '' }, { replace: true });
    setToast(AUTH_ERRORS[e] ?? AUTH_ERRORS.failed);
    setTimeout(() => setToast(''), 4000);
  }, [loc, nav]);

  useEffect(() => { if (auth.me && isOpen) closeSignIn(); }, [auth.me, isOpen]);

  return (
    <>
      {toast && <div className="toast" role="status">{toast}</div>}
      {isOpen && (
        <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) closeSignIn(); }}>
          <div className="card modal signin" role="dialog" aria-label="Sign in" style={{ ['--game' as any]: 'var(--c-sudoku)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="eyebrow">Your Classicade account</span>
              <button className="btn ghost sm icon" onClick={closeSignIn} aria-label="Close"><Icon.X /></button>
            </div>
            <h2 style={{ margin: '6px 0 4px' }}>Sign in</h2>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: 14 }}>Play every game, join the daily leaderboards and keep your streak on every device. No password needed.</p>
            <SignInForm />
          </div>
        </div>
      )}
    </>
  );
}

/** Top-bar account control. */
export function AccountButton() {
  const auth = useAuth();
  if (!auth.ready || !auth.online || !auth.config.enabled) return null;
  if (!auth.me) return <button className="btn sm" onClick={openSignIn}>Sign in</button>;
  return (
    <Link to="/me" className="avatar" title={auth.me.displayName} aria-label="Your profile">
      {auth.me.displayName.slice(0, 1).toUpperCase()}
    </Link>
  );
}

/** Playing requires an account. Wraps every playable route; browsing stays open. */
export function RequireSignIn({ children, title, detail, compact }: { children: React.ReactNode; title?: string; detail?: string; compact?: boolean }) {
  const auth = useAuth();
  if (!auth.ready) return <div className={compact ? '' : 'container page'}><p className="faint">Loading…</p></div>;
  if (auth.me) return <>{children}</>;
  const card = (
      <div className={'card gate' + (compact ? ' compact' : '')}>
        <div className="gate-copy">
          <div className="eyebrow">Free account</div>
          <h1>{title ?? 'Sign in to play'}</h1>
          <p className="muted">{detail ?? 'Classicade is free. Your account keeps your progress, streaks and personal bests on every device.'}</p>
          <ul className="perks">
            <li><Icon.Check /> Daily puzzles with global leaderboards</li>
            <li><Icon.Check /> Streaks and stats that follow you between devices</li>
            <li><Icon.Check /> Duel friends with a link</li>
            <li><Icon.Check /> No password, ever: a code by email, or Microsoft</li>
          </ul>
        </div>
        <div className="gate-form"><SignInForm /></div>
      </div>
  );
  return compact ? card : <div className="container page">{card}</div>;
}
