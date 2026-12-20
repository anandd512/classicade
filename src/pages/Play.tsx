import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { BankEntry } from '../engine/types';
import { loadBank } from '../lib/bank';
import { dateKey, pickDaily } from '../lib/daily';
import { gameById, type GameId } from '../lib/registry';
import type { Mode } from '../lib/store';
import SudokuGame from '../games/sudoku/SudokuGame';
import CrownsGame from '../games/crowns/CrownsGame';
import MinesGame from '../games/minesweeper/MinesGame';

export default function Play() {
  const { game, mode, id } = useParams() as { game: GameId; mode: Mode; id?: string };
  const [entry, setEntry] = useState<BankEntry<any> | null>(null);
  const [err, setErr] = useState('');
  const [today] = useState(dateKey);
  const meta = gameById(game);

  useEffect(() => {
    setEntry(null);
    if (!meta?.available) return;
    loadBank(game).then(bank => {
      const e = mode === 'daily' ? pickDaily(bank, game, today) : bank.find(b => b.id === id);
      if (!e) setErr('Puzzle not found.'); else setEntry(e);
    }).catch(e => setErr(String(e.message ?? e)));
  }, [game, mode, id, meta, today]);

  if (!meta?.available) return <div className="container page"><h1>Not available yet</h1><p><Link to="/">Back home</Link></p></div>;
  if (err) return <div className="container page"><h1>Hmm.</h1><p className="muted">{err}</p><Link className="btn" to={`/g/${game}`}>Back</Link></div>;
  if (!entry) return <div className="container page"><p className="faint">Shuffling the deck…</p></div>;

  const props = { entry, mode, dailyKey: mode === 'daily' ? today : undefined };
  const k = `${mode}:${entry.id}`;
  if (game === 'sudoku') return <SudokuGame key={k} {...props} />;
  if (game === 'crowns') return <CrownsGame key={k} {...props} />;
  if (game === 'minesweeper') return <MinesGame key={k} {...props} />;
  return null;
}
