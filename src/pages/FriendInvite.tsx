import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import { RequireSignIn } from '../components/SignIn';
import { addFriend } from '../lib/api';
import { track } from '../lib/telemetry';

/** /friend/<CODE>: connects the visitor with whoever shared the link. */
function Accept() {
  const { code = '' } = useParams();
  const [state, setState] = useState<{ ok: boolean; msg: string } | null>(null);
  useEffect(() => {
    addFriend(code).then(r => { track('friend_add'); setState({ ok: true, msg: `You and ${r.name} are now friends.` }); })
      .catch(e => setState({ ok: false, msg: (e as Error).message }));
  }, [code]);
  return (
    <div className="card empty-state">
      <Icon.Users width={30} />
      <h1>{!state ? 'Connecting…' : state.ok ? 'Friends!' : 'Hmm.'}</h1>
      <p className="muted">{state?.msg ?? ''}</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Link className="btn primary" to="/leaderboard?friends=1"><Icon.Trophy /> Friends leaderboard</Link>
        <Link className="btn" to="/daily"><Icon.Calendar /> Today's set</Link>
      </div>
    </div>
  );
}

export default function FriendInvite() {
  return (
    <div className="container page">
      <RequireSignIn compact title="Sign in to add a friend" detail="Friends see each other on a private daily leaderboard. Sign in (it's free), and you'll be connected right away.">
        <Accept />
      </RequireSignIn>
    </div>
  );
}
