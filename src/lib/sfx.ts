/**
 * Sound and haptics. Every sound is synthesised with WebAudio (no audio files), short and soft,
 * so it works offline and never needs licensing. Both respect the player's settings.
 */
import { getData } from './store';

let ctx: AudioContext | null = null;
const audio = () => {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  return ctx;
};

function tone(freq: number, dur: number, { type = 'sine', gain = 0.06, at = 0, slide }: { type?: OscillatorType; gain?: number; at?: number; slide?: number } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const vibrate = (pattern: number | number[]) => { try { if (getData().settings.haptics) navigator.vibrate?.(pattern); } catch { /* unsupported */ } };
const on = () => getData().settings.sound;

let lastTick = 0;
export const sfx = {
  /** A placement or keystroke. Throttled so drags don't buzz. */
  tick() {
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    if (on()) tone(880, 0.035, { type: 'triangle', gain: 0.025 });
    vibrate(6);
  },
  error() {
    if (on()) tone(220, 0.16, { type: 'sawtooth', gain: 0.03, slide: 160 });
    vibrate([18, 40, 18]);
  },
  hint() {
    if (on()) { tone(660, 0.12, { gain: 0.04 }); tone(990, 0.16, { gain: 0.035, at: 0.08 }); }
    vibrate(10);
  },
  solve() {
    if (on()) [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.42, { gain: 0.05, at: i * 0.085, type: 'triangle' }));
    vibrate([12, 60, 12, 60, 30]);
  },
  achievement() {
    if (on()) [784, 1175].forEach((f, i) => tone(f, 0.3, { gain: 0.045, at: i * 0.1 }));
    vibrate([10, 50, 20]);
  },
};
