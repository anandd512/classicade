import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BrandMark, Icon } from './components/icons';
import { getData, setSetting, streakInfo, update, useSettings, useStore } from './lib/store';
import Home from './pages/Home';
import GameHub from './pages/GameHub';
import Play from './pages/Play';
import Daily from './pages/Daily';
const Profile = lazy(() => import('./pages/Profile'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Duel = lazy(() => import('./pages/Duel'));
const Legal = lazy(() => import('./pages/Legal'));
const Premium = lazy(() => import('./pages/Premium'));
import FriendInvite from './pages/FriendInvite';
const LearnHub = lazy(() => import('./pages/Learn').then(m => ({ default: m.LearnHub })));
const CoursePage = lazy(() => import('./pages/Learn').then(m => ({ default: m.CoursePage })));
const LessonPage = lazy(() => import('./pages/Learn').then(m => ({ default: m.LessonPage })));
import { AccountButton, SignInHost } from './components/SignIn';
import { useT } from './lib/i18n';
import { useInstall } from './lib/pwa';
import { ACHIEVEMENTS, EVENTS, unlocked } from './lib/achievements';
import { sfx } from './lib/sfx';
import { CONTACT_EMAIL } from './lib/site';

function NotFound() {
  const T = useT();
  return (
    <div className="container page">
      <div className="card empty-state">
        <Icon.Grid width={30} />
        <h1>{T('notfound.title')}</h1>
        <p className="muted">{T('notfound.body')}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn primary" to="/daily"><Icon.Calendar /> {T('home.playToday')}</Link>
          <Link className="btn" to="/">{T('nav.home')}</Link>
        </div>
      </div>
    </div>
  );
}

/** Offers "Add to Home Screen" from the second visit on (Android prompt, iOS instructions). */
function InstallBanner() {
  const inst = useInstall();
  if (!inst.kind) return null;
  return (
    <div className="install-banner card" role="region" aria-label="Install Classicade">
      <BrandMark className="brand-mark" />
      <div style={{ minWidth: 0 }}>
        <b>Install Classicade</b>
        <div className="muted" style={{ fontSize: 13 }}>
          {inst.kind === 'ios' ? <>Tap <Icon.Share width={14} style={{ verticalAlign: -2 }} /> Share, then “Add to Home Screen”.</> : 'Full screen, faster, and your puzzles work offline.'}
        </div>
      </div>
      {inst.kind === 'prompt' && <button className="btn sm primary" onClick={inst.install}><Icon.Download /> Install</button>}
      <button className="btn ghost sm icon" onClick={inst.dismiss} aria-label="Not now"><Icon.X /></button>
    </div>
  );
}

/** We only use an essential sign-in cookie, so this is a notice, not a consent form. */
function CookieNotice() {
  const [seen, setSeen] = useState(() => { try { return !!localStorage.getItem('classicade.cookieNotice'); } catch { return true; } });
  if (seen) return null;
  return (
    <div className="cookie-notice card" role="region" aria-label="Cookies">
      <span className="muted" style={{ fontSize: 13 }}>Classicade uses one essential cookie to keep you signed in, and no tracking cookies. <Link to="/privacy">Privacy</Link></span>
      <button className="btn sm" onClick={() => { try { localStorage.setItem('classicade.cookieNotice', '1'); } catch { /* ignore */ } setSeen(true); }}>OK</button>
    </div>
  );
}

/** Watches the record for newly earned achievements and celebrates them once. */
function AchievementToasts() {
  const d = useStore(s => s);
  const [toast, setToast] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    const now = unlocked(d);
    const seen = d.ach ?? {};
    const fresh = now.filter(id => !seen[id]);
    if (!fresh.length) { first.current = false; return; }
    update(x => { x.ach = x.ach ?? {}; for (const id of fresh) x.ach[id] = Date.now(); });
    // Achievements already earned before this feature existed are recorded silently.
    if (first.current && Object.keys(seen).length === 0 && fresh.length > 1) { first.current = false; return; }
    first.current = false;
    const id = fresh[fresh.length - 1];
    const name = id.startsWith('event:') ? EVENTS.find(e => `event:${e.id}` === id)?.name + ' badge' : ACHIEVEMENTS.find(a => a.id === id)?.name;
    setToast(`Achievement unlocked: ${name}`);
    sfx.achievement();
  }, [d]);
  // Its own timer: recording the achievement re-renders the store, which must not cancel the hide.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  return toast ? <button type="button" className="ach-toast" role="status" onClick={() => setToast(null)} aria-label={`${toast}. Dismiss`}><Icon.Trophy width={15} /> {toast}</button> : null;
}

export default function App() {
  const settings = useSettings();
  const streak = useStore(d => streakInfo(d).current);
  const loc = useLocation();
  const T = useT();
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = settings.theme;
    el.dataset.board = settings.boardTheme;
    el.dataset.colorblind = settings.colorblind ? 'on' : 'off';
    el.lang = settings.lang;
  }, [settings.theme, settings.boardTheme, settings.colorblind, settings.lang]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const inGame = loc.pathname.startsWith('/play/') || /^\/duel\/\w+/.test(loc.pathname);
  // Game screens switch off pull-to-refresh, so a stray swipe can't reload mid-puzzle.
  useEffect(() => { document.documentElement.classList.toggle('in-game', inGame); }, [inGame]);
  // The server's text fallback (for search engines) is replaced as soon as the app renders.
  useEffect(() => { document.querySelector('.prerender')?.remove(); }, []);

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand"><BrandMark className="brand-mark" />Classicade</Link>
          <nav className="topnav" aria-label="Main">
            <NavLink to="/" end>{T('nav.home')}</NavLink>
            <NavLink to="/daily">{T('nav.daily')}</NavLink>
            <NavLink to="/learn">{T('nav.learn')}</NavLink>
            <NavLink to="/duel">{T('nav.duel')}</NavLink>
            <NavLink to="/leaderboard">{T('nav.leaderboards')}</NavLink>
          </nav>
          <div className="spacer" />
          <Link to="/daily" className={'chip streak' + (streak ? '' : ' cold')} title="Daily streak" aria-label={`${streak}-day streak`}><Icon.Flame /> {streak}</Link>
          <button className="btn ghost icon" onClick={() => setSetting('theme', getData().settings.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
            {settings.theme === 'dark' ? <Icon.Sun /> : <Icon.Moon />}
          </button>
          <AccountButton />
        </div>
      </header>
      <main id="main" style={{ flex: 1 }}>
        <Suspense fallback={<div className="container page"><p className="faint">Loading…</p></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/g/:game" element={<GameHub />} />
          <Route path="/play/:game/:mode/:id?" element={<Play />} />
          <Route path="/daily" element={<Daily />} />
          <Route path="/me" element={<Profile />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/learn" element={<LearnHub />} />
          <Route path="/learn/:game" element={<CoursePage />} />
          <Route path="/learn/:game/:lesson" element={<LessonPage />} />
          <Route path="/duel" element={<Duel />} />
          <Route path="/duel/:code" element={<Duel />} />
          <Route path="/privacy" element={<Legal doc="privacy" />} />
          <Route path="/terms" element={<Legal doc="terms" />} />
          <Route path="/premium" element={<Premium />} />
          <Route path="/friend/:code" element={<FriendInvite />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      {!inGame && (
        <footer className="footer">
          <div className="container">
            <span className="faint">© {new Date().getFullYear()} Classicade</span>
            <nav aria-label="Legal">
              <Link to="/premium">{T('premium')}</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>}
            </nav>
          </div>
        </footer>
      )}
      <SignInHost />
      <AchievementToasts />
      {!inGame && <InstallBanner />}
      <CookieNotice />
      {!inGame && (
        <nav className="tabbar" aria-label="Main">
          <NavLink to="/" end><Icon.Home />{T('nav.home')}</NavLink>
          <NavLink to="/daily"><Icon.Calendar />{T('nav.daily')}</NavLink>
          <NavLink to="/learn"><Icon.Book />{T('nav.learn')}</NavLink>
          <NavLink to="/duel"><Icon.Swords />{T('nav.duel')}</NavLink>
          <NavLink to="/leaderboard"><Icon.Trophy />{T('nav.ranks')}</NavLink>
        </nav>
      )}
    </div>
  );
}
