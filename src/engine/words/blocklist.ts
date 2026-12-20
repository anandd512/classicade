/**
 * Words that must never be chosen by the app: as an answer, a puzzle word, a ladder rung, a
 * crossword entry or a computer move. Players may still type valid dictionary words, but the
 * app itself never puts these in front of anyone.
 *
 * Deliberately conservative: slurs, profanity, sexual and bodily terms, and words that are
 * innocent but too easily read as offensive in a family puzzle.
 */
const WORDS = `
anal anus arse arses arsehole ass asses asshole assholes bastard bastards bitch bitches bitchy
blowjob bollock bollocks boner boob boobs booby breast breasts bugger butt butts buttock buttocks
chink chinks clit clitoris cock cocks coon coons crap crappy cum cunt cunts damn damned dick dicks
dildo dildos dyke dykes fag fagged faggot faggots fags fart farts feces fellate fuck fucked fucker
fuckers fucking fucks gay gays genital genitals gook gooks hell hells homo homos honky horny
hooker hookers jap japs jizz kike kikes kinky knob knobs lesbo lez lezzie molest nazi nazis
negro negroes nigga nigger niggers nude nudes nudity orgasm orgasms orgy pecker penis penises
piss pissed pisses poop porn porno pussy pussies queer queers rape raped raper rapes rapist
rectal rectum retard retards scrotum semen sex sexy shit shits shitty slut sluts smut sodomy
spic spics spunk suck sucks tit tits titty turd turds twat twats urine vagina vaginas vulva
wank wanker wankers whore whores wop wops
kill kills killed murder murders suicide gun guns bomb bombs drug drugs drunk heroin cocaine
libido teat teats bawdy sexual erotic lust lusty slutty naked nipple nipples
`;

export const BLOCKLIST: ReadonlySet<string> = new Set(WORDS.split(/\s+/).filter(Boolean));

/** True if the app may choose this word. Also catches the worst slurs inside longer words. */
export function isClean(word: string): boolean {
  const w = word.toLowerCase();
  if (BLOCKLIST.has(w)) return false;
  return !/(nigg|fuck|cunt|faggot|shit)/.test(w);
}
