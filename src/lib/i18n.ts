/**
 * UI language. English is the source; Hindi covers navigation, the main screens, play controls,
 * results and settings. Anything without a translation falls back to English.
 */
import { useSettings, getData } from './store';

const HI: Record<string, string> = {
  'nav.home': 'होम', 'nav.daily': 'डेली', 'nav.learn': 'सीखें', 'nav.duel': 'मुक़ाबला', 'nav.ranks': 'रैंक', 'nav.leaderboards': 'लीडरबोर्ड',
  'signin': 'साइन इन', 'signout': 'साइन आउट',
  'home.kicker': 'आज',
  'home.title1': 'क्लासिक पहेलियाँ,', 'home.title2': 'महारत से।',
  'home.lede': 'लॉजिक पहेलियाँ और शब्द खेल, शुरुआती से विश्व-स्तर तक जाँचे-परखे, और एक कोच जो जवाब नहीं, तरीका सिखाता है।',
  'home.playToday': 'आज का सेट खेलें', 'home.allGames': 'सभी खेल', 'home.continue': 'जारी रखें', 'home.games': 'खेल',
  'home.record': 'आपका रिकॉर्ड', 'home.fullStats': 'पूरे आँकड़े →', 'home.recommended': 'आपके लिए सुझाव',
  'daily.title': 'आज का सेट', 'daily.solved': 'हल', 'daily.streak': 'दिन की लय', 'daily.streakN': 'लगातार {n} दिन', 'daily.streak0': 'आज से अपनी लय शुरू करें', 'daily.next': 'अगला सेट',
  'daily.calendar': 'कैलेंडर', 'daily.calendarSub': 'पिछला कोई भी दिन अभ्यास के लिए खेलें',
  'daily.lede': 'आज दुनिया में सबको एक जैसी पहेलियाँ मिलती हैं। लय बनाए रखने के लिए हर दिन कम से कम एक हल करें।',
  'play.paused': 'रुका हुआ', 'play.resume': 'फिर शुरू करें', 'play.restart': 'फिर से शुरू', 'play.hint': 'संकेत', 'play.coach': 'कोच',
  'play.more': 'और', 'play.hints': 'संकेत', 'play.hint1': 'संकेत', 'play.mistakes': 'गलतियाँ', 'play.mistake1': 'गलती',
  'result.flawless': 'बेदाग़।', 'result.well': 'बढ़िया हल।', 'result.solved': 'हल हो गया!', 'result.time': 'समय',
  'result.share': 'शेयर करें', 'result.next': 'अगली पहेली', 'result.nextDaily': 'अगली डेली', 'result.challenge': 'दोस्त को चुनौती दें',
  'result.saveTitle': 'यह हल सहेजें', 'result.saveBody': 'मुफ़्त खाते से आपकी प्रगति, लय और रैंक हर डिवाइस पर रहती है।',
  'gate.free': 'मुफ़्त खाता', 'gate.lede': 'क्लासिकेड मुफ़्त है। आपका खाता हर डिवाइस पर आपकी प्रगति, लय और बेहतरीन समय सँभालता है।',
  'settings.title': 'सेटिंग्स', 'settings.theme': 'थीम', 'settings.language': 'भाषा', 'settings.sound': 'आवाज़', 'settings.haptics': 'कंपन',
  'settings.hideTimer': 'टाइमर छिपाएँ', 'settings.board': 'बोर्ड थीम', 'settings.colorblind': 'रंग-अंध मोड',
  'profile.title': 'आपका रिकॉर्ड', 'profile.bests': 'बेहतरीन समय', 'profile.skill': 'कौशल', 'profile.achievements': 'उपलब्धियाँ', 'profile.friends': 'दोस्त',
  'lb.today': 'आज', 'lb.all': 'सर्वकालिक', 'lb.everyone': 'सभी', 'lb.friends': 'दोस्त',
  'duel.quick': 'झटपट मुक़ाबला', 'duel.finding': 'प्रतिद्वंद्वी खोज रहे हैं…',
  'notfound.title': 'यह पेज नहीं मिला', 'notfound.body': 'लिंक पुराना हो सकता है। आज की पहेलियाँ इंतज़ार कर रही हैं।',
  'premium': 'प्रीमियम', 'freeInBeta': 'बीटा में मुफ़्त',
};

const EN: Record<string, string> = {
  'nav.home': 'Home', 'nav.daily': 'Daily', 'nav.learn': 'Learn', 'nav.duel': 'Duel', 'nav.ranks': 'Ranks', 'nav.leaderboards': 'Leaderboards',
  'signin': 'Sign in', 'signout': 'Sign out',
  'home.kicker': 'Today',
  'home.title1': 'Classic puzzles,', 'home.title2': 'mastered.',
  'home.lede': 'Logic puzzles and word games, hand-graded from beginner to world-class, with a coach that teaches the technique instead of giving away the answer.',
  'home.playToday': "Play today's set", 'home.allGames': 'All games', 'home.continue': 'Continue', 'home.games': 'The games',
  'home.record': 'Your record', 'home.fullStats': 'Full stats →', 'home.recommended': 'Recommended for you',
  'daily.title': "Today's set", 'daily.solved': 'solved', 'daily.streak': 'day streak', 'daily.streakN': '{n}-day streak', 'daily.streak0': 'Start your streak today', 'daily.next': 'Next set in',
  'daily.calendar': 'Calendar', 'daily.calendarSub': 'Replay any past day as practice',
  'daily.lede': 'Everyone in the world gets the same puzzles today. Puzzles range from Beginner to Skilled, building through the week from an easy Monday to a meatier weekend. Solve at least one each day to keep your streak.',
  'play.paused': 'Paused', 'play.resume': 'Resume', 'play.restart': 'Restart', 'play.hint': 'Hint', 'play.coach': 'Coach',
  'play.more': 'More', 'play.hints': 'hints', 'play.hint1': 'hint', 'play.mistakes': 'mistakes', 'play.mistake1': 'mistake',
  'result.flawless': 'Flawless.', 'result.well': 'Well solved.', 'result.solved': 'Solved!', 'result.time': 'Time',
  'result.share': 'Share', 'result.next': 'Next puzzle', 'result.nextDaily': 'Next daily', 'result.challenge': 'Challenge a friend',
  'result.saveTitle': 'Save this solve', 'result.saveBody': 'A free account keeps your progress, streak and rank on every device.',
  'gate.free': 'Free account', 'gate.lede': 'Classicade is free. Your account keeps your progress, streaks and personal bests on every device.',
  'settings.title': 'Settings', 'settings.theme': 'Theme', 'settings.language': 'Language', 'settings.sound': 'Sound', 'settings.haptics': 'Haptics',
  'settings.hideTimer': 'Hide the timer', 'settings.board': 'Board theme', 'settings.colorblind': 'Colour-blind mode',
  'profile.title': 'Your record', 'profile.bests': 'Personal bests', 'profile.skill': 'Skill', 'profile.achievements': 'Achievements', 'profile.friends': 'Friends',
  'lb.today': 'Today', 'lb.all': 'All-time', 'lb.everyone': 'Everyone', 'lb.friends': 'Friends',
  'duel.quick': 'Quick match', 'duel.finding': 'Finding an opponent…',
  'notfound.title': "This page doesn't exist", 'notfound.body': "The link may be old. Today's puzzles are waiting.",
  'premium': 'Premium', 'freeInBeta': 'Free during beta',
};

const DICTS = { en: EN, hi: HI };

export const t = (key: string) => (DICTS[getData().settings.lang] ?? EN)[key] ?? EN[key] ?? key;

/** Re-renders when the language changes. */
export function useT() {
  const { lang } = useSettings();
  return (key: string) => (DICTS[lang] ?? EN)[key] ?? EN[key] ?? key;
}
