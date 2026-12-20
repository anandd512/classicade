import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { BankEntry } from '../engine/types';
import { loadBank } from '../lib/bank';
import { DAILY_EPOCH_KEY, dateKey, pickDaily } from '../lib/daily';
import { gameById, type GameId } from '../lib/registry';
import type { Mode } from '../lib/store';
import SudokuGame from '../games/sudoku/SudokuGame';
import CrownsGame from '../games/crowns/CrownsGame';
import MinesGame from '../games/minesweeper/MinesGame';
import KakuroGame from '../games/kakuro/KakuroGame';
import NonogramGame from '../games/nonogram/NonogramGame';
import HunchGame from '../games/hunch/HunchGame';
import MorphGame from '../games/morph/MorphGame';
import CrosswordGame from '../games/crossword/CrosswordGame';
import { RequireSignIn } from '../components/SignIn';

/** Every game needs an account. */
export default function PlayGate() {
  const { game } = useParams();
  const meta = gameById(game ?? '');
  return <RequireSignIn title={meta ? `Sign in to play ${meta.name}` : undefined}><Play /></RequireSignIn>;
}

function Play() {
  const { game, mode, id } = useParams() as { game: GameId; mode: Mode; id?: string };
  const [entry, setEntry] = useState<BankEntry<any> | null>(null);
  const [err, setErr] = useState('');
  const [today] = useState(dateKey);
  const meta = gameById(game);

  useEffect(() => {
    setEntry(null);
    if (!meta?.available) return;
    loadBank(game).then(bank => {
      const archiveDay = mode === 'archive' && id && /^\d{4}-\d{2}-\d{2}$/.test(id) && id >= DAILY_EPOCH_KEY && id < today ? id : null;
      if (mode === 'archive' && !archiveDay) return setErr(id === today ? "That's today's puzzle. Play it from the Daily page." : 'No daily was published for that date.');
      const e = mode === 'daily' ? pickDaily(bank, game, today) : archiveDay ? pickDaily(bank, game, archiveDay) : bank.find(b => b.id === id);
      if (!e) setErr('Puzzle not found.'); else setEntry(e);
    }).catch(e => setErr(String(e.message ?? e)));
  }, [game, mode, id, meta, today]);

  if (!meta?.available) return <div className="container page"><h1>Not available yet</h1><p><Link to="/">Back home</Link></p></div>;
  if (err) return <div className="container page"><h1>Hmm.</h1><p className="muted">{err}</p><Link className="btn" to={`/g/${game}`}>Back</Link></div>;
  if (!entry) return <div className="container page"><p className="faint">Shuffling the deck…</p></div>;

  const props = { entry, mode, dailyKey: mode === 'daily' ? today : mode === 'archive' ? id : undefined };
  const k = `${mode}:${id ?? ''}:${entry.id}`;
  if (game === 'sudoku') return <SudokuGame key={k} {...props} />;
  if (game === 'crowns') return <CrownsGame key={k} {...props} />;
  if (game === 'minesweeper') return <MinesGame key={k} {...props} />;
  if (game === 'kakuro') return <KakuroGame key={k} {...props} />;
  if (game === 'nonogram') return <NonogramGame key={k} {...props} />;
  if (game === 'hunch') return <HunchGame key={k} {...props} />;
  if (game === 'morph') return <MorphGame key={k} {...props} />;
  if (game === 'crossword') return <CrosswordGame key={k} {...props} />;
  return null;
}
