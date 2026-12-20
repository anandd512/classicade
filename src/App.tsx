import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BrandMark, Icon } from './components/icons';
import { setSetting, streakInfo, useSettings, useStore } from './lib/store';
import Home from './pages/Home';
import GameHub from './pages/GameHub';
import Play from './pages/Play';
import Daily from './pages/Daily';
import Profile from './pages/Profile';
import Leaderboard from './pages/Leaderboard';
import Duel from './pages/Duel';
import { CoursePage, LearnHub, LessonPage } from './pages/Learn';
import { AccountButton, SignInHost } from './components/SignIn';

export default function App() {
  const settings = useSettings();
  const streak = useStore(d => streakInfo(d).current);
  const loc = useLocation();
  useEffect(() => { document.documentElement.dataset.theme = settings.theme; }, [settings.theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const inGame = loc.pathname.startsWith('/play/') || /^\/duel\/\w+/.test(loc.pathname);
  // Game screens switch off pull-to-refresh, so a stray swipe can't reload mid-puzzle.
  useEffect(() => { document.documentElement.classList.toggle('in-game', inGame); }, [inGame]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand"><BrandMark className="brand-mark" />Classicade</Link>
          <nav className="topnav">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/daily">Daily</NavLink>
            <NavLink to="/learn">Learn</NavLink>
            <NavLink to="/duel">Duel</NavLink>
            <NavLink to="/leaderboard">Leaderboards</NavLink>
          </nav>
          <div className="spacer" />
          <Link to="/daily" className={'chip streak' + (streak ? '' : ' cold')} title="Daily streak"><Icon.Flame /> {streak}</Link>
          <button className="btn ghost icon" onClick={() => setSetting('theme', settings.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
            {settings.theme === 'dark' ? <Icon.Sun /> : <Icon.Moon />}
          </button>
          <AccountButton />
        </div>
      </header>
      <main style={{ flex: 1 }}>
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
          <Route path="*" element={<div className="container page"><h1>Not found</h1><p><Link to="/">Go home</Link></p></div>} />
        </Routes>
      </main>
      <SignInHost />
      {!inGame && (
        <nav className="tabbar">
          <NavLink to="/" end><Icon.Home />Home</NavLink>
          <NavLink to="/daily"><Icon.Calendar />Daily</NavLink>
          <NavLink to="/learn"><Icon.Book />Learn</NavLink>
          <NavLink to="/duel"><Icon.Swords />Duel</NavLink>
          <NavLink to="/leaderboard"><Icon.Trophy />Ranks</NavLink>
        </nav>
      )}
    </div>
  );
}
