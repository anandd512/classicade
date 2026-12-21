/**
 * Courses for the word games. Word puzzles don't have solver "steps" to replay, so each lesson
 * is a guide: the idea, a worked example shown step by step, a short quiz, then real puzzles.
 * Example rows use marks per letter: h = right place, n = in the word, m = not in the word,
 * x = highlighted, . = plain, b = bonus square.
 */
import type { Course } from './course';

export const WORD_COURSES: Course[] = [
  {
    game: 'hunch',
    intro: 'Six guesses, one hidden word. Learn to make every guess earn its keep, from a strong opener to hard mode.',
    modules: [
      {
        title: 'Reading the board', blurb: 'What the marks mean, and how to choose a first guess that tells you the most.',
        lessons: [
          {
            technique: 'Strong Openers', title: 'A strong opener', level: 1, task: 'guide',
            summary: 'Test the most common letters first.',
            concept: ['Your first guess knows nothing, so its only job is to learn. Words made of five different common letters (like ARISE or STARE) test the most likely letters at once.', 'Avoid repeated letters in your opener: a second E teaches you nothing new.'],
            why: 'Letters like E, A, R, I, O, T and S appear in most English words. Testing them first rules in, or rules out, the largest share of possible answers.',
            spot: ['Pick openers with three vowels or two vowels and three common consonants.', 'Keep a favourite opener: you’ll learn its patterns.'],
            example: [
              { caption: 'The opener ARISE tests three vowels and two common consonants.', rows: [{ word: 'arise', marks: 'mnmnh' }] },
              { caption: 'R and S are in the word but elsewhere; E is right; A and I are out. STORE moves S and R and tests T and O.', rows: [{ word: 'arise', marks: 'mnmnh' }, { word: 'store', marks: 'hmhhh', note: 'next guess' }] },
              { caption: 'Only P is left to find: SPORE.', rows: [{ word: 'arise', marks: 'mnmnh' }, { word: 'store', marks: 'hmhhh' }, { word: 'spore', marks: 'hhhhh' }] },
            ],
            quiz: [
              { q: 'Which is the stronger opener?', options: ['FUZZY', 'SLATE', 'MAMMA'], answer: 1, why: 'SLATE tests five different common letters; the others repeat letters or use rare ones.' },
              { q: 'Why avoid repeated letters in an opener?', options: ['They are not allowed', 'A repeat tests no new letter', 'They score fewer points'], answer: 1, why: 'Each tile should test a new letter so the guess teaches you as much as possible.' },
            ],
          },
          {
            technique: 'Reading Marks', title: 'Solid, ring and faded', level: 1, task: 'guide',
            summary: 'What each mark tells you, exactly.',
            concept: ['A solid tile is the right letter in the right place: keep it there.', 'A ringed tile is in the word, but not in that spot: move it.', 'A faded tile is not in the word at all: never use it again.'],
            why: 'Every mark removes possibilities. Using all of them at once, rather than one at a time, is what turns six guesses into plenty.',
            spot: ['After each guess, say what you know: fixed letters, letters to move, letters ruled out.'],
            example: [
              { caption: 'The answer is LEMON. CLOUD shows L and O ringed (somewhere else) and C, U, D faded.', rows: [{ word: 'cloud', marks: 'mnnmm' }] },
              { caption: 'So L is not second and O is not third. LEMON puts L first and O fourth.', rows: [{ word: 'cloud', marks: 'mnnmm' }, { word: 'lemon', marks: 'hhhhh' }] },
            ],
            quiz: [
              { q: 'A ringed R in position 2 means…', options: ['R is second', 'R is in the word, not second', 'R is not in the word'], answer: 1, why: 'Ringed: right letter, wrong place.' },
              { q: 'You see a faded T. Should your next guess contain T?', options: ['Yes, in a new spot', 'No, T is not in the word', 'Only at the end'], answer: 1, why: 'A faded tile means the letter is absent (unless the same letter is solid or ringed elsewhere in that guess).' },
            ],
          },
        ],
      },
      {
        title: 'Narrowing down', blurb: 'The traps that eat guesses, and how strong players escape them.',
        lessons: [
          {
            technique: 'Trap Families', title: 'Trap families', level: 3, task: 'guide',
            summary: 'When many words differ by one letter, test several at once.',
            concept: ['Some patterns have many answers: _IGHT (light, might, night, sight, tight, fight…). Guessing them one by one can run you out of guesses.', 'Instead, spend one guess on a word that tests several candidate first letters together, like FLIMS or MONTH, then finish.'],
            why: 'A guess that can’t be the answer but splits the remaining words into small groups beats a guess that might be right but usually isn’t.',
            spot: ['Four letters known and many options for the fifth? Stop guessing answers; test letters.'],
            example: [
              { caption: 'Known: _IGHT. Candidates: FIGHT, LIGHT, MIGHT, NIGHT, SIGHT, TIGHT.', rows: [{ word: 'light', marks: 'mhhhh' }] },
              { caption: 'FIRMS can’t be the answer, but it tests F, M and S in one go. The ringed M says MIGHT.', rows: [{ word: 'light', marks: 'mhhhh' }, { word: 'firms', marks: 'mhmnm', note: 'test guess' }, { word: 'might', marks: 'hhhhh' }] },
            ],
            quiz: [
              { q: 'Known: _ATCH with six candidates and three guesses left. Best move?', options: ['Guess them one by one', 'Play a word testing several first letters', 'Give up'], answer: 1, why: 'A testing guess guarantees you finish; guessing in turn might not.' },
            ],
          },
          {
            technique: 'Double Letters', title: 'Double letters', level: 3, task: 'guide',
            summary: 'Don’t forget that letters can repeat.',
            concept: ['Answers like SPEED, GEESE or ALLOY repeat letters. If you’re stuck with few letters left, try a repeat.', 'Marks count letters too: if your guess has two Es and only one is marked, the answer has exactly one E.'],
            why: 'Players rule out repeats without noticing, then run out of options that "fit".',
            spot: ['When every candidate seems ruled out, check whether a letter could appear twice.'],
            example: [{ caption: 'The answer is SPEED. ERODE marks both Es (and the D) as in the word but elsewhere: there are two Es.', rows: [{ word: 'erode', marks: 'nmmnn' }, { word: 'speed', marks: 'hhhhh' }] }],
            quiz: [{ q: 'Your guess LEVEL marks one E ringed and one E faded. How many Es does the answer have?', options: ['None', 'Exactly one', 'At least two'], answer: 1, why: 'One E marked, one faded: the answer has exactly one E.' }],
          },
          {
            technique: 'Hard Mode', title: 'Hard mode', level: 5, task: 'guide',
            summary: 'Every guess must use every clue you have.',
            concept: ['In hard mode, solid letters must stay in place and ringed letters must appear in every later guess.', 'You lose testing guesses, so plan earlier: a balanced opener and second guess matter more.'],
            why: 'The rule removes the escape hatch for trap families. Good first guesses are what keep you out of them.',
            spot: ['Before each guess, list what it must contain, then pick the candidate that splits the rest best.'],
            example: [{ caption: 'After CRANE with R solid and E ringed, every next guess must have R second and an E somewhere.', rows: [{ word: 'crane', marks: 'mhmmn' }, { word: 'treks', marks: 'hhhhh', note: 'allowed' }] }],
            quiz: [{ q: 'In hard mode after a ringed S, can your next guess leave S out?', options: ['Yes', 'No'], answer: 1, why: 'Hard mode requires every revealed letter in every later guess.' }],
          },
        ],
      },
    ],
  },
  {
    game: 'morph',
    intro: 'Turn one word into another, one letter at a time. Learn the moves that find the short route.',
    modules: [
      {
        title: 'Moves', blurb: 'The building blocks of every ladder.',
        lessons: [
          {
            technique: 'One Letter', title: 'One letter at a time', level: 1, task: 'guide',
            summary: 'Change exactly one letter, keep a real word.',
            concept: ['Each step changes one letter and must make a real word. The letters that already match the target stay put.', 'Count the letters that differ: that’s the least number of steps possible.'],
            why: 'If three letters differ, you need at least three steps. Par may be more when the direct route has no real words.',
            spot: ['Look at which letters already match the target: they’re highlighted.'],
            example: [{ caption: 'CAT to DOG: three letters differ, so at least three steps.', rows: [{ word: 'cat', marks: '...' }, { word: 'cot', marks: '.x.' }, { word: 'dot', marks: 'x..' }, { word: 'dog', marks: '..x' }] }],
            quiz: [{ q: 'COLD to WARM differs in how many letters?', options: ['Two', 'Three', 'Four'], answer: 2, why: 'C/W, O/A, L/R and D/M all differ: at least four steps.' }],
          },
          {
            technique: 'Vowel Pivots', title: 'Vowel pivots', level: 2, task: 'guide',
            summary: 'Swap the vowel to unlock new words.',
            concept: ['Vowels are the hinge of short words: PIN, PAN, PEN, PUN. Changing the vowel opens many neighbours at once.', 'When you’re stuck on a consonant, try a vowel swap first.'],
            why: 'Most short words have several vowel-swap neighbours, so a vowel step rarely dead-ends.',
            spot: ['If no consonant change makes a word, cycle the vowel.'],
            example: [{ caption: 'MILK to MALT: SILK and SILT set up the vowel pivot SILT to SALT, then MALT.', rows: [{ word: 'milk' }, { word: 'silk', marks: 'x...' }, { word: 'silt', marks: '...x' }, { word: 'salt', marks: '.x..' }, { word: 'malt', marks: 'x...' }] }],
            quiz: [{ q: 'You’re on BENT and need a word to move on. Which is a vowel pivot?', options: ['BEST', 'BUNT', 'RENT'], answer: 1, why: 'BUNT changes only the vowel.' }],
          },
        ],
      },
      {
        title: 'Routes', blurb: 'Planning ladders that reach par.',
        lessons: [
          {
            technique: 'Work Backwards', title: 'Work backwards', level: 4, task: 'guide',
            summary: 'Find the target’s neighbours, then aim at them.',
            concept: ['The target’s neighbours are your real goal. List two or three words one step from the target, and steer toward whichever is closest.', 'It halves the search: you meet in the middle.'],
            why: 'Routes are hard to see forwards but easy to check backwards: the last step is always to a neighbour of the target.',
            spot: ['Stuck midway? Write down the target’s neighbours and count which is fewest steps from you.'],
            example: [{ caption: 'Target WARM. Its neighbours include WART, WORM, FARM and HARM. From COLD, reach WORM via CORD, WORD, WORM, then WARM.', rows: [{ word: 'cold' }, { word: 'cord', marks: '..x.' }, { word: 'word', marks: 'x...' }, { word: 'worm', marks: '...x' }, { word: 'warm', marks: '.x..' }] }],
            quiz: [{ q: 'Which is one step from WARM?', options: ['FORM', 'HARM', 'WORD'], answer: 1, why: 'HARM changes only the first letter.' }],
          },
          {
            technique: 'Detours', title: 'Detours', level: 5, task: 'guide',
            summary: 'Sometimes you must undo a match to make progress.',
            concept: ['On hard ladders, the direct path has no real words. You may need to change a letter that already matches the target, then change it back later.', 'Par already accounts for this; a detour is not a mistake.'],
            why: 'The word graph has gaps. Stepping sideways reaches a part of it where the route continues.',
            spot: ['When every useful change makes a non-word, try changing a matched letter.'],
            example: [
              { caption: 'GOLD to GONE: only two letters differ, but GOND and GOLE aren\u2019t words, so the direct route is blocked.', rows: [{ word: 'gold' }, { word: 'gone', marks: 'xx..' }] },
              { caption: 'The detour: change the G away (BOLD), make the moves (BOND, BONE), then change it back (GONE). Four steps, and par.', rows: [{ word: 'gold' }, { word: 'bold', marks: 'x...' }, { word: 'bond', marks: '..x.' }, { word: 'bone', marks: '...x' }, { word: 'gone', marks: 'x...' }] },
            ],
            quiz: [{ q: 'Is changing a letter that already matches ever right?', options: ['Never', 'Sometimes, as a detour'], answer: 1, why: 'Some routes need a sidestep through the word graph.' }],
          },
        ],
      },
    ],
  },
  {
    game: 'crossword',
    intro: 'Solve like a regular: where to start, how clues signal their answers, and how themes help.',
    modules: [
      {
        title: 'Getting started', blurb: 'Every grid gives you a way in.',
        lessons: [
          {
            technique: 'Straight Clues', title: 'Sure things first', level: 1, task: 'guide',
            summary: 'Answer the clues you’re certain of, then use the crossings.',
            concept: ['Read every clue once and fill the ones you’re sure of, especially short ones.', 'Each letter you place is a free letter for the crossing answer. Two or three crossings usually make a hard clue obvious.'],
            why: 'Crosswords are built so every square belongs to two answers. Progress compounds.',
            spot: ['Fill-in-the-blank clues ("Rock ___ roll") are the easiest: start there.'],
            example: [{ caption: '"Rock ___ roll" is AND. Its A starts ACE, its N sits in a down answer, and the grid opens up.', rows: [{ word: 'and', marks: 'xxx' }, { word: 'ace', marks: 'x..' }] }],
            quiz: [{ q: 'Which clue is usually quickest to answer?', options: ['A one-word synonym', 'A fill-in-the-blank', 'A pun'], answer: 1, why: 'Blanks name the answer outright from a familiar phrase.' }],
          },
          {
            technique: 'Crossing Letters', title: 'Let crossings decide', level: 2, task: 'guide',
            summary: 'When two answers fit, the crossing letter chooses.',
            concept: ['"Feline pet" could be CAT or TOM. Write in only what you’re sure of, or the letters both share, and let a crossing answer settle it.'],
            why: 'A wrong guess spoils two answers at once. A pencil letter or a gap costs nothing.',
            spot: ['Use pencil mode for guesses; firm them up when a crossing confirms.'],
            example: [{ caption: 'Unsure between TALE and TELL? The crossing answer gives the second letter: A.', rows: [{ word: 'tale', marks: '.x..' }] }],
            quiz: [{ q: 'You think an answer is NOTE or TONE. What should you do?', options: ['Write NOTE in ink', 'Pencil it, or wait for a crossing', 'Skip the puzzle'], answer: 1, why: 'Let the crossings decide.' }],
          },
        ],
      },
      {
        title: 'How clues work', blurb: 'Clues follow conventions. Learn them and the answers come faster.',
        lessons: [
          {
            technique: 'Match the Form', title: 'Match the form', level: 2, task: 'guide',
            summary: 'Plural clue, plural answer. Past tense clue, past tense answer.',
            concept: ['A clue and its answer always match in form: "Felines" is CATS, "Ran" is SPED, "Quickly" is FAST or APACE.', 'Words like "briefly" or "informally" signal a short or casual answer: "Doctor, briefly" is DOC.'],
            why: 'Setters swap one word for another of the same grammar, so the form is a free hint about the answer’s ending.',
            spot: ['Check the clue’s ending: -s, -ed, -ing and -ly usually show in the answer.'],
            example: [{ caption: '"Showers" (plural) is RAINS, not RAIN.', rows: [{ word: 'rains', marks: '....x' }] }],
            quiz: [{ q: '"Dashed" is most likely…', options: ['RUN', 'RAN', 'RUNS'], answer: 1, why: 'Past tense clue, past tense answer.' }, { q: '"Sandwich shop, briefly" is…', options: ['DELI', 'DELICATESSEN', 'CAFE'], answer: 0, why: '"Briefly" signals a short form.' }],
          },
          {
            technique: 'Tricky Clues', title: 'Misdirection', level: 3, task: 'guide',
            summary: 'Tricky clues use a word in its less common sense.',
            concept: ['"Bank feature?" might be TELLER or RIVERSIDE. "Flower" can mean something that flows: a RIVER.', 'Read each word of a tricky clue in every sense it has.'],
            why: 'Harder clues hide the answer behind the most likely reading of a word.',
            spot: ['A clue that seems impossible usually has a second meaning. Look for nouns that are also verbs, and the reverse.'],
            example: [{ caption: '"Hen" for LAYER: a hen lays eggs.', rows: [{ word: 'layer', marks: 'xxxxx' }] }],
            quiz: [{ q: '"Number of fingers" (3 letters) is…', options: ['TEN', 'TOE', 'HAND'], answer: 0, why: 'Straight reading: ten fingers.' }, { q: '"Fish story?" could be…', options: ['TALE', 'TUNA', 'NET'], answer: 0, why: 'A "fish story" is a tall tale.' }],
          },
          {
            technique: 'Themed Puzzle', title: 'Themes', level: 4, task: 'guide',
            summary: 'Several answers share a theme, named above the grid.',
            concept: ['Themed puzzles name their theme ("In the garden"). Its answers are marked in the clue list.', 'Once you spot one theme answer, guess the others from the theme and their lengths.'],
            why: 'A theme narrows hundreds of possible words to a handful.',
            spot: ['Solve theme clues early: they’re often the longest across answers.'],
            example: [{ caption: 'Theme: In the garden. A 5-letter theme answer could be LILAC, PETAL, ACORN or CEDAR.', rows: [{ word: 'lilac', marks: 'xxxxx' }] }],
            quiz: [{ q: 'Theme "Down by the sea", 4 letters, starts with R?', options: ['REEF', 'ROSE', 'RAIN'], answer: 0, why: 'A reef is by the sea.' }],
          },
        ],
      },
    ],
  },
  {
    game: 'tiles',
    intro: 'Score big with seven tiles: hooks, bonus squares, parallel plays and keeping a good rack.',
    modules: [
      {
        title: 'Scoring', blurb: 'Where the points really come from.',
        lessons: [
          {
            technique: 'Hook', title: 'Hooks', level: 1, task: 'guide',
            summary: 'Add one letter to an existing word to make two words.',
            concept: ['A hook adds a letter to the start or end of a word already on the board, while your main word runs across it. You score both words.', 'S, E, D and R are the most common hooks.'],
            why: 'Two words for the price of one: every letter in both counts.',
            spot: ['Look for words on the board that take an S or E at the end.'],
            example: [{ caption: 'CAT is on the board. Playing SHOE down through an S on the end makes CATS too.', rows: [{ word: 'cats', marks: '...x' }, { word: 'shoe', marks: 'x...' }] }],
            quiz: [{ q: 'Which letter hooks onto the end of PLAN?', options: ['S', 'Q', 'Z'], answer: 0, why: 'PLANS is a word.' }],
          },
          {
            technique: 'Word Bonus', title: 'Bonus squares', level: 2, task: 'guide',
            summary: 'Reach the word multipliers with your best letters.',
            concept: ['Letter bonuses multiply one tile; word bonuses multiply the whole word, including every tile already on the board.', 'A modest word across a 3× word square often beats a clever word elsewhere.'],
            why: 'Word multipliers apply after letter bonuses and to the whole word, so they grow fastest.',
            spot: ['Before choosing a word, check which bonus squares you can reach from the tiles on the board.'],
            example: [{ caption: 'The same word scores 9 on plain squares, 27 across a 3× word square.', rows: [{ word: 'heron', marks: 'b....' }] }],
            quiz: [{ q: 'Which usually scores more?', options: ['A high-value letter on a 2× letter square', 'A whole word across a 3× word square'], answer: 1, why: 'Word bonuses multiply every letter in the word.' }],
          },
        ],
      },
      {
        title: 'Strategy', blurb: 'Playing for the target, not just this turn.',
        lessons: [
          {
            technique: 'Parallel Play', title: 'Parallel plays', level: 3, task: 'guide',
            summary: 'Lay a word alongside another to make several short words.',
            concept: ['Placing a word directly beside one on the board makes a two-letter word at every touching pair. Each one scores.', 'Learn the common two-letter words: AT, IN, ON, TO, AS, IS, IT, AN, OR, BE.'],
            why: 'Three or four extra short words can double the turn’s score.',
            spot: ['Look for a row next to a long word where your tiles make two-letter words with each letter above.'],
            example: [{ caption: 'IT is on the board. Playing SO directly underneath makes SO, IS and TO: three words in one turn.', rows: [{ word: 'it' }, { word: 'so', marks: 'xx' }] }],
            quiz: [{ q: 'Which is a valid two-letter word?', options: ['QX', 'AT', 'VR'], answer: 1, why: 'AT is a word; the others aren’t.' }],
          },
          {
            technique: 'Full Rack', title: 'Full rack', level: 5, task: 'guide',
            summary: 'Use all seven tiles for a 40-point bonus.',
            concept: ['Playing all seven tiles in one turn earns a 40-point bonus on top of the word’s score.', 'Keep a balanced rack (two or three vowels, common letters) to make one possible. Swapping a bad rack costs a turn but can set it up.'],
            why: '40 points is often more than a whole ordinary turn.',
            spot: ['Common seven-letter words use endings like -ING, -ED, -ER and -EST: look for them on your rack.'],
            example: [{ caption: 'A rack of A, E, I, N, R, S, T makes RETAINS, NASTIER or RETINAS: all seven tiles.', rows: [{ word: 'retains', marks: 'xxxxxxx' }] }],
            quiz: [{ q: 'How big is the full-rack bonus?', options: ['10', '25', '40'], answer: 2, why: 'Using all seven tiles adds 40 points.' }],
          },
        ],
      },
    ],
  },
];
