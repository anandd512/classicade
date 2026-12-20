import { useEffect } from 'react';
import './keyboard.css';

export type KeyState = 'hit' | 'near' | 'miss' | undefined;

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function EnterIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 5v6a3 3 0 0 1-3 3H5" /><path d="m9 10-4 4 4 4" /></svg>;
}
function BackIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7 6-7Z" /><path d="m12 9 6 6M18 9l-6 6" /></svg>;
}

/**
 * On-screen keyboard shared by the word games. Physical keyboards work too: the hook below
 * forwards letters, Enter and Backspace while `active` is true.
 */
export default function Keyboard({ onLetter, onEnter, onBack, states = {}, disabled, enterLabel = 'Enter' }: {
  onLetter: (ch: string) => void; onEnter: () => void; onBack: () => void;
  states?: Record<string, KeyState>; disabled?: boolean; enterLabel?: string;
}) {
  return (
    <div className={'kb' + (disabled ? ' off' : '')} role="group" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div className="kb-row" key={row}>
          {r === 2 && <button className="kb-key wide" onClick={onEnter} aria-label={enterLabel}><EnterIcon /></button>}
          {[...row].map(ch => (
            <button key={ch} className={'kb-key' + (states[ch] ? ` ${states[ch]}` : '')} onClick={() => onLetter(ch)} aria-label={ch.toUpperCase()}>
              {ch.toUpperCase()}
            </button>
          ))}
          {r === 2 && <button className="kb-key wide" onClick={onBack} aria-label="Delete"><BackIcon /></button>}
        </div>
      ))}
    </div>
  );
}

export function usePhysicalKeys(active: boolean, handlers: { onLetter: (ch: string) => void; onEnter: () => void; onBack: () => void; onOther?: (e: KeyboardEvent) => void }) {
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) { handlers.onOther?.(e); return; }
      if (/^[a-zA-Z]$/.test(e.key)) { handlers.onLetter(e.key.toLowerCase()); e.preventDefault(); }
      else if (e.key === 'Enter') { handlers.onEnter(); e.preventDefault(); }
      else if (e.key === 'Backspace') { handlers.onBack(); e.preventDefault(); }
      else handlers.onOther?.(e);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
}
