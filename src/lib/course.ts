/**
 * Practice courses: one lesson per solving technique, ordered from beginner to world-class.
 * `technique` matches the name the game's logic solver gives a step, so demonstrations and
 * drills are harvested straight from real graded puzzles (scripts/build-lessons.ts).
 * Pure data: shared by the browser and the build script.
 */
import type { Level } from '../engine/types';
import { WORD_COURSES } from './wordCourses';

export type CourseGame = 'sudoku' | 'crowns' | 'minesweeper' | 'kakuro' | 'nonogram' | 'hunch' | 'morph' | 'crossword' | 'tiles';
/** Courses whose lessons are guides (worked example + quiz) rather than solver demonstrations. */
export const GUIDE_GAMES: CourseGame[] = ['hunch', 'morph', 'crossword', 'tiles'];

export interface GuideStep { caption: string; rows: { word: string; marks?: string; note?: string }[] }
export interface QuizItem { q: string; options: string[]; answer: number; why: string }

export interface Lesson {
  technique: string;
  title: string;
  level: Level;
  summary: string;
  /** What it is, in plain words. */
  concept: string[];
  /** Why it is always right: the bit that makes it stick. */
  why: string;
  /** How a strong player spots it in a real game. */
  spot: string[];
  /** Drill task: 'place' a value/crown, 'eliminate' candidates/cells, 'deduce' (Minesweeper: reveal
   * and/or flag), 'paint' (Nonogram: fill and cross the cells a deduction proves). */
  task: 'place' | 'eliminate' | 'deduce' | 'paint' | 'guide';
  /** Guide lessons: a worked example shown step by step, and a short quiz. */
  example?: GuideStep[];
  quiz?: QuizItem[];
}

export interface Module { title: string; blurb: string; lessons: Lesson[] }
export interface Course { game: CourseGame; intro: string; modules: Module[] }

export const slug = (technique: string) => technique.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const COURSES: Course[] = [
  {
    game: 'sudoku',
    intro: 'From your first grid to the forcing chains that crack the hardest puzzles in print. Each technique builds on the ones before it.',
    modules: [
      {
        title: 'Foundations',
        blurb: 'Every digit in a Sudoku is placed by one of three simple ideas. Master them and Beginner and Casual puzzles fall without a single pencil mark.',
        lessons: [
          {
            technique: 'Full House', title: 'Full House', level: 1, task: 'place',
            summary: 'A row, column or box with one gap left.',
            concept: ['Every row, column and 3×3 box holds 1 to 9 exactly once. When eight of its cells are filled, the last cell can only take the missing digit.'],
            why: 'Nine cells, nine digits, no repeats: once eight digits are used, there is exactly one left for the last cell.',
            spot: ['Late in a puzzle, sweep for units that are nearly full.', 'Count the digits present and name the one that is missing.'],
          },
          {
            technique: 'Hidden Single', title: 'Hidden Single', level: 1, task: 'place',
            summary: 'A digit with only one possible home in a box, row or column.',
            concept: [
              'Pick a digit, say 7, and a box that does not have a 7 yet. Every 7 already on the grid blocks its own row and column. If those blocks rule out every empty cell of the box but one, the 7 must go there.',
              'It is "hidden" because the cell itself may still allow other digits: it is the box that forces it.',
            ],
            why: 'The box must contain a 7 somewhere. If only one cell can legally hold it, that cell is the 7.',
            spot: ['Scan one digit at a time across all nine boxes: start with digits that already appear often.', 'Cross-hatch: imagine lines running from each placed copy of the digit through its row and column.'],
          },
          {
            technique: 'Naked Single', title: 'Naked Single', level: 2, task: 'place',
            summary: 'A cell that can only be one digit.',
            concept: ['Look at a single cell. Collect every digit in its row, its column and its box. If eight different digits appear among them, the cell must be the ninth.'],
            why: 'A cell must hold some digit from 1 to 9, and its three units have already used eight of them.',
            spot: ['Check cells at the crossing of a busy row and a busy column.', 'When hidden singles dry up, naked singles are usually what is left.'],
          },
        ],
      },
      {
        title: 'Candidates',
        blurb: 'Skilled puzzles need pencil marks: the list of digits still possible in each cell. These techniques do not place digits directly. They remove candidates until a single appears.',
        lessons: [
          {
            technique: 'Pointing Pair', title: 'Pointing Pair', level: 3, task: 'eliminate',
            summary: 'A box points a digit down one line.',
            concept: ['Inside a box, if every candidate for a digit sits on the same row (or column), then the box\'s copy of that digit is on that line. No other cell of the line, outside the box, can have it.'],
            why: 'The line can hold the digit only once, and the box is guaranteed to put it there.',
            spot: ['In each box, look for a digit whose candidates line up in two or three cells.', 'Then remove it from the rest of that row or column.'],
          },
          {
            technique: 'Box/Line Reduction', title: 'Box/Line Reduction', level: 3, task: 'eliminate',
            summary: 'A line traps a digit inside one box.',
            concept: ['The mirror of the pointing pair. If all of a row\'s candidates for a digit fall inside one box, the row\'s copy of that digit is in that box, so the box\'s other cells cannot have it.'],
            why: 'The box holds the digit once, and the row has already claimed that copy.',
            spot: ['Check rows and columns where a digit has only two or three candidates.', 'If they share a box, clear the digit from the rest of the box.'],
          },
          {
            technique: 'Naked Pair', title: 'Naked Pair', level: 3, task: 'eliminate',
            summary: 'Two cells, the same two candidates.',
            concept: ['If two cells in a unit both have exactly the candidates {4,7}, one is 4 and the other is 7. We just don\'t know which yet. Either way, 4 and 7 are used up in that unit.'],
            why: 'Two digits are locked into two cells, so no other cell in the unit can take either of them.',
            spot: ['Look for matching two-candidate cells in the same row, column or box.', 'If they share both a line and a box, you can clear both units.'],
          },
          {
            technique: 'Hidden Pair', title: 'Hidden Pair', level: 3, task: 'eliminate',
            summary: 'Two digits that only fit in the same two cells.',
            concept: ['In a unit, if digits 2 and 9 can each only go in the same two cells, those two cells must be 2 and 9. Any other candidates in those cells are impossible.'],
            why: 'Both digits need a home in the unit, and these two cells are the only ones offered.',
            spot: ['Count each digit\'s candidates in a unit: pairs of digits with exactly two spots are suspects.', 'Hidden pairs often hide inside cells crowded with candidates.'],
          },
          {
            technique: 'Naked Triple', title: 'Naked Triple', level: 3, task: 'eliminate',
            summary: 'Three cells sharing just three digits.',
            concept: ['Three cells in a unit whose candidates, together, are only three digits, such as {1,5}, {1,8} and {5,8}. Those three digits fill those three cells, so they can leave the rest of the unit.', 'Not every cell needs all three digits.'],
            why: 'Three cells need three different digits, and only three are available to them.',
            spot: ['Look for cells with two or three candidates drawn from the same small set.'],
          },
        ],
      },
      {
        title: 'Advanced',
        blurb: 'Expert puzzles are built around patterns that span the grid. Each one turns "either this or that" into a certainty.',
        lessons: [
          {
            technique: 'Hidden Triple', title: 'Hidden Triple', level: 4, task: 'eliminate',
            summary: 'Three digits confined to three cells.',
            concept: ['If three digits in a unit can only go in the same three cells, those cells are reserved for them, so every other candidate in those cells goes.'],
            why: 'Three digits must be placed, and these three cells are their only options.',
            spot: ['Hard to see by eye: count where each missing digit can go in a crowded unit.'],
          },
          {
            technique: 'X-Wing', title: 'X-Wing', level: 4, task: 'eliminate',
            summary: 'A rectangle that locks a digit into two columns.',
            concept: [
              'Find a digit that appears exactly twice in each of two rows, and in the same two columns. The four cells form a rectangle.',
              'In the first row the digit takes one corner; that forces the opposite corner in the second row. Either way, each of the two columns gets its copy from these rows.',
            ],
            why: 'Whichever diagonal is true, both columns are already supplied, so the digit can be removed from the rest of those columns.',
            spot: ['Pick one digit and look for rows where it has exactly two candidates.', 'Two such rows with matching columns make an X-Wing. It works with rows and columns swapped, too.'],
          },
          {
            technique: 'XY-Wing', title: 'XY-Wing', level: 4, task: 'eliminate',
            summary: 'A pivot and two wings that trap a digit.',
            concept: [
              'A pivot cell {X,Y} sees two "wing" cells, {X,Z} and {Y,Z}. If the pivot is X, the first wing becomes Z. If the pivot is Y, the second wing becomes Z.',
              'One of the wings is always Z.',
            ],
            why: 'Any cell that sees both wings would clash with whichever wing turns out to be Z, so it cannot be Z.',
            spot: ['Start from a two-candidate cell and look for two-candidate cells it sees that share one digit each with it.', 'The digit the wings share is the one you remove.'],
          },
          {
            technique: 'XYZ-Wing', title: 'XYZ-Wing', level: 4, task: 'eliminate',
            summary: 'An XY-Wing whose pivot also holds Z.',
            concept: ['Pivot {X,Y,Z} with wings {X,Z} and {Y,Z}. Now the pivot itself might be Z too, so Z is guaranteed in one of the three cells.'],
            why: 'One of the three cells is Z, so only a cell that sees all three can lose Z.',
            spot: ['Look for a three-candidate cell that sees two two-candidate cells built from its digits.'],
          },
          {
            technique: 'Simple Colouring', title: 'Simple Colouring', level: 4, task: 'eliminate',
            summary: 'Follow a chain of either-or links on one digit.',
            concept: [
              'When a digit appears exactly twice in a unit, one of the two cells is true: a strong link. Chain these links together and alternate two colours.',
              'One colour is entirely true and the other entirely false. We just don\'t know which yet.',
            ],
            why: 'If two cells of the same colour see each other, that colour can\'t be true. A cell that sees both colours sees a true copy whichever way it goes.',
            spot: ['Pick a digit with many two-candidate units and draw the chain.', 'Check for same-colour clashes first, then cells that see both colours.'],
          },
          {
            technique: 'Swordfish', title: 'Swordfish', level: 4, task: 'eliminate',
            summary: 'The X-Wing, stretched across three lines.',
            concept: ['A digit is confined to the same three columns across three rows (two or three candidates per row). Those three rows supply all three columns.'],
            why: 'The three rows put exactly one copy into each of the three columns, so the rest of those columns can\'t have it.',
            spot: ['Look for a digit that is sparse across several rows, and check whether three of those rows cover only three columns.'],
          },
          {
            technique: 'Naked Quad', title: 'Naked Quad', level: 4, task: 'eliminate',
            summary: 'Four cells, four digits.',
            concept: ['Four cells in a unit whose candidates together are only four digits. Those digits are locked in, exactly as with pairs and triples.'],
            why: 'Four cells need four different digits, and only four are available.',
            spot: ['Usually found in units with many empty cells. Check the complement: the other cells may form a hidden subset.'],
          },
        ],
      },
      {
        title: 'World-Class',
        blurb: 'The rare patterns and reasoning that crack minimal-clue puzzles: the tools of championship solvers.',
        lessons: [
          {
            technique: 'Hidden Quad', title: 'Hidden Quad', level: 5, task: 'eliminate',
            summary: 'Four digits confined to four cells.',
            concept: ['Four digits of a unit can only go in the same four cells. Clear every other candidate from those cells.'],
            why: 'The four digits must be placed in the unit, and these are their only cells.',
            spot: ['Very rare: look in units with many empty cells and few placed digits.'],
          },
          {
            technique: 'Jellyfish', title: 'Jellyfish', level: 5, task: 'eliminate',
            summary: 'The four-line fish.',
            concept: ['A digit confined to four columns across four rows. The rows supply all four columns, so the rest of those columns lose the digit.'],
            why: 'Same counting as the X-Wing and Swordfish, with four lines.',
            spot: ['Only worth hunting when every simpler technique is exhausted.'],
          },
          {
            technique: 'Forcing Chain', title: 'Forcing Chain', level: 5, task: 'eliminate',
            summary: 'Assume, follow, and catch a contradiction.',
            concept: ['Take a cell with two or three candidates and suppose one of them is true. Follow only the forced singles that result. If you reach a cell with no candidates, or a unit with nowhere for a digit, the assumption was impossible.'],
            why: 'A true candidate can never lead to a contradiction, so any candidate that does is false.',
            spot: ['Try bivalue cells first: chains from them are short and clean.', 'Write nothing down until the contradiction appears; then remove just that one candidate.'],
          },
        ],
      },
    ],
  },
  {
    game: 'crowns',
    intro: 'One crown per row, column and colour, and no two touching. These eight ideas take you from 5×5 to 11×11.',
    modules: [
      {
        title: 'Foundations',
        blurb: 'Most crowns are found by narrowing a row, column or region down to its last cell.',
        lessons: [
          {
            technique: 'Last Cell', title: 'Last Cell', level: 1, task: 'place',
            summary: 'Only one cell left that can hold a crown.',
            concept: ['Every row, column and colour region needs exactly one crown. When all but one of its cells are ruled out, the crown goes in the last one.', 'Placing a crown rules out its whole row, column, region and the eight cells around it.'],
            why: 'The unit must have a crown, and only one cell remains.',
            spot: ['Small regions are the best place to start.', 'After every crown, mark its row, column, region and neighbours as empty.'],
          },
          {
            technique: 'Region Claims a Line', title: 'Region Claims a Line', level: 1, task: 'eliminate',
            summary: 'A region that fits in one row owns that row\'s crown.',
            concept: ['If every open cell of a colour region lies in one row, the region\'s crown is in that row, and so is the row\'s crown. They are the same crown. Every other cell in the row is empty.'],
            why: 'A row has exactly one crown, and the region is guaranteed to put it there.',
            spot: ['Look for thin, flat regions, and for regions whittled down to one line by earlier marks.'],
          },
          {
            technique: 'Line Claims a Region', title: 'Line Claims a Region', level: 2, task: 'eliminate',
            summary: 'A row that only touches one region owns that region\'s crown.',
            concept: ['If all the open cells of a row lie inside one region, the row\'s crown is that region\'s crown, so the region\'s cells elsewhere are empty.'],
            why: 'The region gets one crown, and the row is guaranteed to supply it.',
            spot: ['Check rows and columns that have been narrowed to a short stretch of one colour.'],
          },
        ],
      },
      {
        title: 'Intermediate',
        blurb: 'Bigger boards need you to look ahead one move.',
        lessons: [
          {
            technique: 'Overreach', title: 'Overreach', level: 2, task: 'eliminate',
            summary: 'A crown here would wipe out a whole region.',
            concept: ['Imagine a crown on a cell. It would empty its row, column, region and the cells around it. If that would leave some other region (or row, or column) with no open cell at all, the cell can\'t hold a crown.'],
            why: 'Every region needs a crown. A move that leaves one with nowhere to go is impossible.',
            spot: ['Check cells next to small regions: their neighbourhood often covers the whole region.', 'A two-cell region rules out every cell that touches both of its cells.'],
          },
          {
            technique: 'Pair Lock', title: 'Pair Lock', level: 3, task: 'eliminate',
            summary: 'Two regions squeezed into two rows.',
            concept: ['If two regions can only place their crowns in the same two rows, those two crowns use up both rows. No other region can have a crown in those rows.'],
            why: 'Two rows hold exactly two crowns, and these two regions have claimed them.',
            spot: ['Look for two regions that share the same pair of rows (or columns).', 'It also works in reverse: two rows whose open cells lie in only two regions.'],
          },
        ],
      },
      {
        title: 'Advanced',
        blurb: 'Expert and world-class boards are won by counting crowns across several lines at once.',
        lessons: [
          {
            technique: 'Triple Lock', title: 'Triple Lock', level: 4, task: 'eliminate',
            summary: 'Three regions confined to three lines.',
            concept: ['The pair lock with three: three regions whose crowns must fall within the same three rows fill all three rows.'],
            why: 'Three rows, three crowns, all claimed.',
            spot: ['Large boards: sort regions by the rows they can still use, and look for three that share a set of three.'],
          },
          {
            technique: '4-Lock', title: 'Four Lock', level: 5, task: 'eliminate',
            summary: 'Four regions confined to four lines.',
            concept: ['Four regions that only fit within the same four rows (or columns) use all four lines up.'],
            why: 'The same pigeonhole counting, four at a time.',
            spot: ['Rare. Look for a band of four rows where four regions live entirely.'],
          },
          {
            technique: 'What-If', title: 'What-If', level: 5, task: 'eliminate',
            summary: 'Follow a crown\'s consequences to a dead end.',
            concept: ['Suppose a crown on a cell, then follow only the forced moves (last cells and claims). If some row, column or region runs out of room, the supposed crown was impossible.'],
            why: 'A correct crown never leads to a contradiction.',
            spot: ['Try cells whose placement would force many marks: corners of small regions are good candidates.'],
          },
        ],
      },
    ],
  },
  {
    game: 'minesweeper',
    intro: 'Every board here is solvable without guessing. These five techniques are all the logic you will ever need.',
    modules: [
      {
        title: 'Foundations',
        blurb: 'A number counts the mines in the eight cells around it. Two simple questions about each number clear most of any board.',
        lessons: [
          {
            technique: 'Satisfied Number', title: 'Satisfied Number', level: 1, task: 'deduce',
            summary: 'A number that already has all its mines.',
            concept: ['If a 2 already touches two flagged mines, its other hidden neighbours must be safe. Open them all at once by clicking the number (called chording).'],
            why: 'The number\'s count is complete: any further mine would make it wrong.',
            spot: ['After every flag, re-check the numbers around it.', '1s next to a flag are the most common source of free cells.'],
          },
          {
            technique: 'Forced Mines', title: 'Forced Mines', level: 1, task: 'deduce',
            summary: 'As many hidden cells as mines still needed.',
            concept: ['If a 3 has exactly three hidden neighbours (and no flags), all three are mines. More generally: when mines still needed equals hidden neighbours, flag them all.'],
            why: 'There is no room for any of them to be safe.',
            spot: ['Corners and edges: numbers there have fewer neighbours, so this happens often.'],
          },
        ],
      },
      {
        title: 'Patterns',
        blurb: 'When no single number decides a cell, two neighbouring numbers together often do.',
        lessons: [
          {
            technique: 'Pattern', title: 'Comparing Neighbours (1-1, 1-2)', level: 2, task: 'deduce',
            summary: 'Two numbers that share cells limit each other.',
            concept: [
              'Take two adjacent numbers. The cells they share can only hold so many mines, so whatever the second number still needs must come from its own private cells.',
              'The classic cases are 1-1 (the cell beyond the second 1 is safe) and 1-2 (the cell beyond the 2 is a mine).',
            ],
            why: 'Mines in the shared cells count for both numbers, so subtracting one number from the other tells you about the cells only one of them sees.',
            spot: ['Walk along an edge of opened cells comparing each number with its neighbour.', 'Learn 1-1 and 1-2 by sight; they appear on almost every board.'],
          },
        ],
      },
      {
        title: 'Advanced',
        blurb: 'Expert and world-class boards end with tangled edges and an exact mine count.',
        lessons: [
          {
            technique: 'Frontier Logic', title: 'Frontier Logic', level: 4, task: 'deduce',
            summary: 'Try every arrangement along an edge.',
            concept: ['Along a stretch of edge, list the ways mines could sit that satisfy every number. A cell that is safe in every arrangement is safe, and a cell that is a mine in every arrangement is a mine.'],
            why: 'One of those arrangements is the real board, so anything true in all of them is true.',
            spot: ['Use it on short, tangled edges where the patterns don\'t apply.', 'Usually only two or three arrangements are possible: write them down.'],
          },
          {
            technique: 'Mine Count', title: 'Mine Count', level: 4, task: 'deduce',
            summary: 'Use the total mines left to decide the endgame.',
            concept: ['The counter tells you exactly how many mines remain. Arrangements of the last edge that use the wrong number of mines are impossible, and if the edge needs every remaining mine, every cell away from it is safe.'],
            why: 'The total is a rule too: the real board uses exactly that many mines.',
            spot: ['In the last few moves, compare the mines left with what each possible arrangement needs.'],
          },
        ],
      },
    ],
  },
  {
    game: 'kakuro',
    intro: 'Kakuro is Sudoku\'s arithmetic cousin. These nine ideas take you from a first 5×5 to the hardest grids we publish.',
    modules: [
      {
        title: 'Foundations',
        blurb: 'Every run is a sum with no repeated digits. Three ideas place most digits in easy grids.',
        lessons: [
          {
            technique: 'Unique Sum', title: 'Unique Sums', level: 1, task: 'eliminate',
            summary: 'Some sums can only be made one way.',
            concept: ['Certain totals have exactly one set of digits. 3 in two cells is always {1,2}; 4 in two is {1,3}; 16 in two is {7,9}; 17 in two is {8,9}; 6 in three is {1,2,3}; 24 in three is {7,8,9}.', 'When you see one, every cell in that run can only hold those digits.'],
            why: 'A run must add up to its clue with distinct digits. If only one set of digits does that, those are the digits.',
            spot: ['Learn the extremes: the smallest and largest totals for each length are always unique.', 'Start every puzzle by marking these runs.'],
          },
          {
            technique: 'Crossing Runs', title: 'Crossing Runs', level: 1, task: 'place',
            summary: 'A cell must suit both its across run and its down run.',
            concept: ['Every white cell sits in an across run and a down run. Its digit has to be possible in both. Intersect the two lists, and often only one digit survives.'],
            why: 'The cell has one digit, and it counts toward both sums at once.',
            spot: ['Look where a unique-sum run crosses another tight run.', '{1,2} crossing {1,3} can only meet at 1.'],
          },
          {
            technique: 'Last Cell', title: 'Last Cell', level: 1, task: 'place',
            summary: 'One empty cell left in a run: subtract.',
            concept: ['When every cell but one in a run is filled, the last digit is the clue minus the digits already there.'],
            why: 'The run must add up to its clue exactly.',
            spot: ['Each time you place a digit, check the runs it completes.'],
          },
        ],
      },
      {
        title: 'Intermediate',
        blurb: 'Most runs can be made several ways. Narrowing down which ways still fit is the heart of Kakuro.',
        lessons: [
          {
            technique: 'Combination Check', title: 'Combination Check', level: 2, task: 'eliminate',
            summary: 'Rule out digits that fit none of the remaining ways to make a sum.',
            concept: ['List the digit sets that make a run\'s sum. Cross out any set that clashes with digits already placed, or needs a digit no cell can take. Digits that appear in none of the surviving sets can go from every cell in the run.'],
            why: 'The run\'s digits must be one of the sets that make its sum; if a digit is in none of the possible sets, it can\'t be there.',
            spot: ['Use the combination helper beside the board while you learn the common sets.', 'Long runs with mid-range sums are where this pays off.'],
          },
          {
            technique: 'Required Digit', title: 'Required Digit', level: 2, task: 'place',
            summary: 'A digit every way needs, with only one home.',
            concept: ['Sometimes every remaining set for a run contains the same digit, say 9. The run must use it, and if only one cell can still take a 9, it goes there.'],
            why: 'Whichever set the run uses, the 9 is in it, and there is only one place for it.',
            spot: ['High sums need 9s and low sums need 1s: look for the single cell that can hold them.'],
          },
        ],
      },
      {
        title: 'Advanced',
        blurb: 'Expert grids need you to reason about whole runs at once.',
        lessons: [
          {
            technique: 'Run Pair', title: 'Run Pair', level: 3, task: 'eliminate',
            summary: 'Two cells, the same two candidates.',
            concept: ['If two cells in a run can only be {4,6}, they take the 4 and the 6 between them. No other cell in that run can use either digit.'],
            why: 'A run can\'t repeat a digit, and both digits are already spoken for.',
            spot: ['Look for matching two-candidate cells inside longer runs.'],
          },
          {
            technique: 'Small Run Check', title: 'Small Run Check', level: 3, task: 'eliminate',
            summary: 'Try every filling of a short run.',
            concept: ['With two or three open cells left, you can try every arrangement by eye. Any digit that never works in a particular cell can be removed from it.'],
            why: 'One of the arrangements is the answer; a digit that fails in all of them is impossible.',
            spot: ['Short runs crossing a solved region are ideal: their candidates are already narrow.'],
          },
          {
            technique: 'Full Run Check', title: 'Full Run Check', level: 4, task: 'eliminate',
            summary: 'The same idea on long runs.',
            concept: ['For a run with four or more open cells, list every way to fill it from its candidates and its sum. Digits that never appear in a cell, in any arrangement, go.'],
            why: 'Exhaustive, so always sound: anything true in every arrangement is true.',
            spot: ['Combine with bounds: the smallest and largest possible digits in the other cells limit each cell.'],
          },
          {
            technique: 'What-If', title: 'What-If', level: 5, task: 'eliminate',
            summary: 'Assume a digit and follow it to a contradiction.',
            concept: ['Pick a cell with two or three candidates and suppose one of them. Follow the forced moves. If some run can no longer add up, or a cell runs out of digits, the supposition was false.'],
            why: 'A correct digit can never lead to a contradiction.',
            spot: ['Choose cells where both runs are tight: contradictions come quickly.'],
          },
        ],
      },
    ],
  },
  {
    game: 'nonogram',
    intro: 'Paint by logic. Five techniques, all line by line, take you from an 8×8 sketch to a 20×20 picture.',
    modules: [
      {
        title: 'Foundations',
        blurb: 'Read each clue as runs of filled cells, in order, with gaps between. Two ideas start every puzzle.',
        lessons: [
          {
            technique: 'Big Overlap', title: 'Big Overlap', level: 1, task: 'paint',
            summary: 'Slide the runs left, then right: the overlap is filled.',
            concept: ['Take a line and its clue. Pack every run as far left as it can go, then as far right. Any cell covered by the same run in both positions must be filled.', 'A clue of 7 in a line of 10 always fills the middle 4.'],
            why: 'Wherever the run sits, it covers those cells.',
            spot: ['Start with the lines whose clues (plus gaps) nearly fill them.', 'Big single numbers first.'],
          },
          {
            technique: 'Finished Line', title: 'Finished Line', level: 1, task: 'paint',
            summary: 'All runs found: the rest of the line is empty.',
            concept: ['Once a line\'s filled cells match its clue exactly, every other cell in it is empty. Cross them out.'],
            why: 'The clue lists every filled cell in the line.',
            spot: ['After each fill, check whether the row or column is now complete.', 'A clue of 0 means the whole line is empty.'],
          },
        ],
      },
      {
        title: 'Intermediate',
        blurb: 'As cells get marked, the same overlap idea gets sharper.',
        lessons: [
          {
            technique: 'Edge Reach', title: 'Edge Reach', level: 2, task: 'paint',
            summary: 'Use the marks already there to see how far each run can reach.',
            concept: ['Known filled and crossed cells limit where each run can go. Slide each run as far left and right as the marks allow: overlaps are filled, and cells no run can reach are empty.', 'A filled cell near an edge often forces the first run to cover it, so cells beyond its length are empty.'],
            why: 'Each run must sit somewhere consistent with the marks; anything true at both extremes is true everywhere.',
            spot: ['Lines touching a newly finished line usually gain a mark at their edge; reach in from there.'],
          },
        ],
      },
      {
        title: 'Advanced',
        blurb: 'Expert and world-class pictures need the full logic of a line, and sometimes a careful what-if.',
        lessons: [
          {
            technique: 'Line Logic', title: 'Line Logic', level: 4, task: 'paint',
            summary: 'Every way the runs can fit the line.',
            concept: ['Consider every arrangement of the clue\'s runs that fits the cells already known. Cells that are filled in all of them are filled; cells empty in all of them are empty.', 'This catches what overlaps miss: which run a filled cell belongs to, and gaps too small for any run.'],
            why: 'One of the arrangements is the real line, so anything common to all of them is certain.',
            spot: ['Use it on lines with several runs and scattered marks.', 'Gaps shorter than the smallest remaining run must be empty.'],
          },
          {
            technique: 'What-If', title: 'What-If', level: 5, task: 'paint',
            summary: 'Assume a cell and follow the lines to a contradiction.',
            concept: ['Suppose a cell is filled (or empty) and follow the forced lines. If some row or column can no longer fit its clue, the opposite must be true.'],
            why: 'A correct mark never leads to a contradiction.',
            spot: ['Pick cells where a row and a column are both nearly decided.'],
          },
        ],
      },
    ],
  },
];

COURSES.push(...WORD_COURSES);

export const courseFor = (game: string) => COURSES.find(c => c.game === game) ?? null;
export const allLessons = (game: string) => courseFor(game)?.modules.flatMap(m => m.lessons) ?? [];
export const lessonBySlug = (game: string, s: string) => allLessons(game).find(l => slug(l.technique) === s) ?? null;
