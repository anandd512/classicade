/** Achievements and seasonal events, derived from the player's record (nothing extra to sync). */
import { GAMES } from './registry';
import { dateKey } from './daily';
import { parMs } from './par';
import { perfectDays, streakInfo, type getData } from './store';

type Data = ReturnType<typeof getData>;
export interface Achievement { id: string; name: string; detail: string; icon: 'Star' | 'Flame' | 'Trophy' | 'Bolt' | 'Book' | 'Calendar' | 'Crown' | 'Grid'; test: (d: Data) => boolean }

const live = () => GAMES.filter(g => g.available).map(g => g.id);
const solves = (d: Data) => Object.values(d.solves);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: 'First solve', detail: 'Solve any puzzle.', icon: 'Star', test: d => solves(d).length >= 1 },
  { id: 'ten', name: 'Warming up', detail: 'Solve 10 puzzles.', icon: 'Grid', test: d => solves(d).length >= 10 },
  { id: 'hundred', name: 'Centurion', detail: 'Solve 100 puzzles.', icon: 'Trophy', test: d => solves(d).length >= 100 },
  { id: 'flawless10', name: 'Clean hands', detail: '10 flawless solves (no hints, no mistakes).', icon: 'Star', test: d => solves(d).filter(r => r.stars === 3).length >= 10 },
  { id: 'flawless100', name: 'Flawless', detail: '100 flawless solves.', icon: 'Crown', test: d => solves(d).filter(r => r.stars === 3).length >= 100 },
  { id: 'streak7', name: 'One week', detail: 'A 7-day daily streak.', icon: 'Flame', test: d => streakInfo(d).best >= 7 },
  { id: 'streak30', name: 'Habit formed', detail: 'A 30-day daily streak.', icon: 'Flame', test: d => streakInfo(d).best >= 30 },
  { id: 'streak100', name: 'Unstoppable', detail: 'A 100-day daily streak.', icon: 'Flame', test: d => streakInfo(d).best >= 100 },
  { id: 'perfect', name: 'Perfect day', detail: 'Solve every daily puzzle in one day.', icon: 'Calendar', test: d => perfectDays(d, live()).length >= 1 },
  { id: 'polymath', name: 'Polymath', detail: 'Solve at least one puzzle of every game.', icon: 'Grid', test: d => live().every(g => Object.keys(d.solves).some(k => k.startsWith(g + ':'))) },
  { id: 'worldclass', name: 'World-class', detail: 'Solve a World-Class puzzle.', icon: 'Crown', test: d => solves(d).some(r => r.level === 5) },
  { id: 'speed', name: 'Lightning', detail: 'Solve a puzzle without hints in under half its par time.', icon: 'Bolt', test: d => Object.entries(d.solves).some(([k, r]) => r.hints === 0 && r.time < parMs(k.split(':')[0], r.level) / 2) },
  { id: 'scholar', name: 'Scholar', detail: 'Master 10 Practice lessons.', icon: 'Book', test: d => Object.values(d.learn).filter(l => l.mastered).length >= 10 },
  { id: 'archivist', name: 'Archivist', detail: 'Replay 10 past dailies from the calendar.', icon: 'Calendar', test: d => Object.values(d.archive).reduce((a, g) => a + Object.keys(g ?? {}).length, 0) >= 10 },
];

export interface SeasonEvent { id: string; name: string; blurb: string; from: string; to: string; goal: number; color: string }
/** Seasonal events: solve dailies inside the window to earn the badge. */
export const EVENTS: SeasonEvent[] = [
  { id: 'winter-2026', name: 'Winter Solstice', blurb: 'Solve 10 dailies between 18 December and 6 January to earn the Solstice badge.', from: '2026-12-18', to: '2027-01-06', goal: 10, color: '#7dd3fc' },
  { id: 'spring-2027', name: 'Spring Sprint', blurb: 'Solve 15 dailies from 20 March to 10 April.', from: '2027-03-20', to: '2027-04-10', goal: 15, color: '#a3e635' },
];

export function eventProgress(d: Data, e: SeasonEvent) {
  let n = 0;
  for (const [day, games] of Object.entries(d.daily)) if (day >= e.from && day <= e.to) n += Object.keys(games ?? {}).length;
  return { done: Math.min(n, e.goal), complete: n >= e.goal };
}
export const activeEvent = (today = dateKey()) => EVENTS.find(e => today >= e.from && today <= e.to) ?? null;

export const unlocked = (d: Data) => [
  ...ACHIEVEMENTS.filter(a => a.test(d)).map(a => a.id),
  ...EVENTS.filter(e => eventProgress(d, e).complete).map(e => `event:${e.id}`),
];
