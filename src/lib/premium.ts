/**
 * Classicade Premium. Payments aren't live yet, so during the beta everything is unlocked;
 * flipping ENFORCE turns the limits on without touching any screen.
 */
export const ENFORCE = false;

export interface PlanFeature { id: string; label: string; free: string; premium: string }
export const FEATURES: PlanFeature[] = [
  { id: 'daily', label: 'Daily set, streaks and leaderboards', free: 'Included', premium: 'Included' },
  { id: 'levels', label: 'Classic levels', free: 'Beginner to Skilled (guests: Beginner and Casual)', premium: 'All five, to World-Class' },
  { id: 'archive', label: 'Daily archive', free: 'Last 7 days', premium: 'Every day since launch' },
  { id: 'coach', label: 'Hint coach', free: '3 hints a day', premium: 'Unlimited' },
  { id: 'practice', label: 'Practice courses', free: 'First lessons of each course', premium: 'Every lesson and drill' },
  { id: 'stats', label: 'Stats', free: 'Totals and streaks', premium: 'Ratings, trends and time histograms' },
  { id: 'themes', label: 'Board themes', free: 'Classic', premium: 'Paper, High contrast and seasonal' },
  { id: 'duels', label: 'Duels', free: 'Friend rooms', premium: 'Quick match and rematch streaks' },
  { id: 'ads', label: 'Ads', free: 'None during beta', premium: 'Never' },
];
export const PRICE = { monthly: '₹149 / $2.99 a month', yearly: '₹999 / $19.99 a year' };

/** Is this feature available to this player? (Always true until ENFORCE is switched on.) */
export const hasPremium = (_feature: string, premiumAccount = false) => !ENFORCE || premiumAccount;
