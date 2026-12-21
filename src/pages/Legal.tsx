import { Link } from 'react-router-dom';
import { CONTACT_EMAIL, OPERATOR, SITE_NAME } from '../lib/site';

const UPDATED = '21 December 2026';
const contact = CONTACT_EMAIL ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : 'the contact address shown in the site footer';

function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="faint">Last updated {UPDATED}</p>
      <p>{SITE_NAME} is a puzzle website run by {OPERATOR}. This policy explains what we collect when you play, why, and the choices you have. We keep it short because we collect very little.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account details.</b> If you sign in, your email address (for email codes) or the ID and email Microsoft shares with us, and the display name you choose. New accounts get a generated name such as “Quiet Falcon 42”; we never derive it from your email.</li>
        <li><b>Daily results.</b> For each daily puzzle you submit: your time, hints, mistakes, a timing trace of your inputs (used only to keep leaderboards fair) and the finished board.</li>
        <li><b>Game progress.</b> Classic solves, Practice lessons, achievements and games in progress, so they follow you between devices.</li>
        <li><b>Friends.</b> The accounts you connect with through a friend link.</li>
        <li><b>Usage events.</b> Coarse, anonymous product events (for example “a Sudoku Beginner puzzle was solved”) and error reports, used to fix bugs and improve the games. We store only daily totals of these events. They never contain your email or puzzle answers.</li>
        <li><b>Technical data.</b> Your IP address is used briefly to limit abuse (for example too many sign-in attempts) and appears in short-lived server logs.</li>
      </ul>
      <p>If you play without an account, your progress stays in your browser's storage on your device. Settings (theme, sound, language) always stay on the device.</p>

      <h2>Cookies</h2>
      <p>We set one essential cookie that keeps you signed in, plus a short-lived one during Microsoft sign-in. We don't use advertising or tracking cookies, and we don't sell or share your data with advertisers.</p>

      <h2>Who processes it</h2>
      <p>The service runs on Microsoft Azure: App Service and Cosmos DB in the Central India region. Sign-in emails are sent with Azure Communication Services, with its data kept in India. Microsoft sign-in is handled by Microsoft under its own privacy statement.</p>

      <h2>What others see</h2>
      <p>Your display name, daily times and points appear on public leaderboards, and to opponents in duels. Your email is never shown.</p>

      <h2>How long we keep it</h2>
      <p>Account data, results and synced progress are kept while your account exists. Sign-in codes expire after 10 minutes. Server logs are not archived: they exist only briefly in the hosting platform's live log stream.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Rename yourself at any time on your profile.</li>
        <li>Delete your account from your profile: this removes your account, results, synced progress and leaderboard standings straight away.</li>
        <li>Play as a guest without an account; guest progress stays on your device.</li>
        <li>Ask us for a copy of your data, or for corrections, at {contact}.</li>
      </ul>

      <h2>Children</h2>
      <p>{SITE_NAME} is for everyone, but accounts are for people aged 13 and over. If you are under 18, please use {SITE_NAME} with a parent or guardian's permission.</p>

      <h2>Changes</h2>
      <p>If we change this policy we'll update the date above, and tell signed-in players about significant changes.</p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Terms of use</h1>
      <p className="faint">Last updated {UPDATED}</p>
      <p>By using {SITE_NAME} you agree to these terms. If you don't agree, please don't use the service.</p>

      <h2>Your account</h2>
      <p>Keep your sign-in method secure. You're responsible for activity on your account. You may delete it at any time from your profile.</p>

      <h2>Fair play</h2>
      <ul>
        <li>Solve puzzles yourself. Don't use solvers, bots, scripts or other automation for ranked dailies or duels.</li>
        <li>Don't try to break, overload or reverse-engineer the service.</li>
        <li>Choose a display name that isn't offensive, misleading or someone else's. We may change names that break this rule, and remove results that break the fair-play rules.</li>
      </ul>

      <h2>Content</h2>
      <p>The puzzles, clues, artwork and software are owned by {OPERATOR} or its licensors. Word lists are used under their licences (see your profile's credits). You may share screenshots and results; please don't copy the puzzles in bulk.</p>

      <h2>Premium</h2>
      <p>Some features may become part of a paid plan. During the beta everything is free. Before any charge, we'll show the price and terms clearly and ask you to confirm.</p>

      <h2>Availability and liability</h2>
      <p>We work hard to keep {SITE_NAME} running, but it's provided “as is”, without warranties. To the extent the law allows, we aren't liable for indirect losses or lost progress. Nothing in these terms limits rights you have under consumer law.</p>

      <h2>Changes and contact</h2>
      <p>We may update these terms and will change the date above when we do. Questions: {contact}.</p>
    </>
  );
}

export default function Legal({ doc }: { doc: 'privacy' | 'terms' }) {
  return (
    <div className="container page">
      <article className="legal card">
        {doc === 'privacy' ? <Privacy /> : <Terms />}
        <p className="faint" style={{ marginTop: 28 }}>See also: {doc === 'privacy' ? <Link to="/terms">Terms of use</Link> : <Link to="/privacy">Privacy policy</Link>}</p>
      </article>
    </div>
  );
}
