# Classicade: product plan

## Principles
1. **Every puzzle is graded by the logic it requires.** Each game has a human-technique solver. A puzzle's level is set by the hardest technique a human needs, plus size and search load. Puzzles are never graded by clue count alone.
2. **Hints teach.** Hints come as a three-rung ladder: *where to look* → *which technique* → *the exact move*. A wrong entry is always caught first.
3. **Fair competition.** Daily and Duel puzzles are identical for everyone. Minesweeper boards are proven no-guess with a fixed start, and Daily never reveals mistakes.
4. **Local-first.** Play works offline and instantly. Accounts sync on top.

## Level design (puzzlemaster notes)
| Level | Sudoku | Crowns | Minesweeper |
|---|---|---|---|
| Beginner | Hidden singles only, 36+ givens | 5–6, last-cell logic | 9×9/10, counting only |
| Casual | Naked singles, ~27–32 givens | 7×7, claims and overreach | 12×12/22, first patterns |
| Skilled | Locked candidates, pairs, triples | 8×8, overreach-heavy | 16×16/40, 1-2/1-1 patterns |
| Expert | X-Wing, XY/XYZ-Wing, Swordfish, colouring | 9×9, pair/triple locks | 30×16/99, patterns and counting |
| World-Class | Forcing chains, minimal grids | 10–11, deep locks and what-ifs | 30×20/130, frontier logic and endgames |

Banks are curated round-robin across each level's *key technique*, so a level is a varied diet rather than one trick repeated. Daily puzzles use only levels 1–3 so they appeal to everyone, ramping through the week: Mon–Tue Beginner, Wed–Fri Casual, Sat–Sun Skilled. Expert and World-Class live in Classic mode.

## Phases
### Phase 1: Foundation ✅
Design system (dark/light), Home, Game hubs, level ladder, Daily set with streaks, Profile/stats/settings, save/resume, share results.
Sudoku, Crowns and Minesweeper, each with generator, grader, curated bank and hint coach.

### Phase 2a: Accounts, leaderboards and duels ✅
- **Hosting:** an Azure Web App running one Node 24 process (app, API and duel sockets), deployed by GitHub Actions, like CardArena.
- **Accounts are required to play:** email codes or Microsoft. Puzzle banks are served to signed-in players only, and progress is kept per account.
- **The daily resets at midnight India time for everyone.** Daily puzzles use levels 1–3 only. Solves are verified by the server (board check plus a start token), and hints add 30s each.
- **Leaderboards:**
  - today, per game and across games (1000 points to the fastest, a share for everyone else);
  - all-time, with points folded in as each day ends.
- **Daily calendar:** any past day can be replayed as practice, never ranked and never counted toward streaks.
- **Duels:** `/duel/<code>` rooms, a server-timed countdown, live opponent progress ("ghosts" that never leak answers), reactions, rematch, and resume after a reload.
- **Mobile web:**
  - saves on every move and on page hide, so a reload or a killed tab never loses a game;
  - no pull-to-refresh on game screens;
  - touch fixes for iOS and Android;
  - installable (manifest and icons).

### Phase 2b: Practice ✅
- A course per game (Sudoku 18 lessons, Crowns 8, Minesweeper 5), ordered Foundations → World-Class, one lesson per solver technique.
- Each lesson has four parts:
  - **Learn:** the idea, why it always works, and how to spot it.
  - **Watch:** a narrated demonstration on a real position, with play/pause, step and speed controls. Frames are generated from the solver's own steps.
  - **Practice:** drills where the technique is the simplest next move, with instant feedback and "Show me".
  - **Apply:** bank puzzles that need the technique.
- Positions are harvested from the graded banks (`npm run lessons`), and every stored answer is verified by tests.
- Progress and mastery are saved per account. Explanations are public; demonstrations and drills need sign-in.

### Phase 2c: Kakuro and Nonogram ✅
- **Kakuro:**
  - Constructive symmetric layouts.
  - Digit fills biased toward telling sums.
  - Uniqueness reached by a guided repair (tabu search toward sums with the fewest combinations).
  - A 9-technique grader, from Unique Sums to What-If.
  - A combination helper in play.
- **Nonogram:**
  - Procedural, often mirror-symmetric pictures.
  - An exact line solver plus human-style overlap reasoning.
  - A 5-technique grader.
  - Drag-to-paint, line locking, clue dimming and a picture reveal.
- **Both games:** five levels, Daily, calendar archive, Duel ghosts and Practice courses (Kakuro 9 lessons, Nonogram 5).

### Phase 3a: Word games and design refresh ✅
- **Word data:** ENABLE (validity) and 12dicts (common words), both public domain, plus a blocklist so the app never chooses an offensive word.
- **Hunch:** guess the hidden word.
  - Original feedback (solid, ring, faded) that never relies on colour alone.
  - Difficulty comes from word structure (trap families, repeats, rare letters), never obscurity.
  - Hard mode at the top level.
  - A coach that picks the most informative guess.
- **Morph:** turn one word into another, one letter at a time.
  - Every puzzle has a par.
  - Ladders are built on common words.
  - Hints find the shortest path from wherever you are.
- **Design refresh:**
  - Instrument Serif, Geist and Geist Mono.
  - Flat surfaces with hairline borders.
  - SVG assets everywhere: no emoji or symbol glyphs remain in the UI.

### Phase 3b: Crossword ✅
- **Clues:** an original clue database in `data/clues/`, 1,400 everyday answers, each with a straightforward and a trickier clue. The bank build rejects any clue that contains its own answer.
- **Grids:** 180°-symmetric templates (every answer at least 3 letters), filled by a fast bitset backtracker that never repeats a word.
- **Levels:**
  - 5×5 minis, then 7×7, then 9×9.
  - Clue style sets the difficulty within a size.
  - The Daily uses levels 1–3.
- **Play:**
  - Tap or type to fill; tap a square again to switch direction.
  - A clue bar and live clue lists.
  - Check (counts as a hint) and a coach that fixes errors first, then reveals a letter.
- **Ghosts:** duel ghosts show filled squares, never letters.

### Phase 3c: Tiles ✅
- **The puzzle:** a score-attack word puzzle, not a head-to-head game.
  - Everyone gets the same seeded tile bag and a starter word on an 11×11 board.
  - You reach a target score within a fixed number of turns (4 to 6).
  - The board's bonus layout, letter values and 100-tile mix are Classicade's own.
- **Targets:** set by a greedy player that uses only everyday words. Any word in ENABLE is legal for you.
- **Server replay:** the server replays every move, which checks the rack, the placement rules, every word and the score.
- **Coach:** a move generator finds the best play, and plays that win outright are preferred.
- **Duels:** ghosts show per-turn scores only.

### Phase 4: Product layer ✅
- **Try before you sign in:**
  - Guests can play the Daily, the archive and Classic levels 1–2. Their progress lives on the device and merges into their account at sign-in.
  - A guest's daily solve can still be ranked after sign-in, because the start token isn't tied to an account.
- **Banks per level:** each level is its own file (`/bank/<game>/<level>.json`). Levels 1–3 are public, and Expert and World-Class need an account.
- **Names and moderation:**
  - New accounts get generated names (“Quiet Falcon 42”), and old email-derived names are replaced once.
  - Names pass a blocklist that also catches digit-disguised words, and anyone can report a name.
- **Fair play:** daily submissions carry a move trace. Solves with too few inputs, or a sustained pace faster than a person can type, are stored but never ranked.
- **Retention:**
  - Streak freezes: every 7 days earns one, up to 2.
  - Perfect days and a set-progress meter.
  - A shareable daily set card and a live “leading today” board.
- **Skill:**
  - A per-game rating from your own solves, with a recommended next level on Home and in each hub.
  - Profile trends, averages per level, and today's time histogram on the result screen.
- **Social:**
  - Friend codes and invite links, and a friends leaderboard (today and all-time).
  - Quick-match duels, with a ghost runner paced on real solve times when nobody's waiting.
  - Challenge links ("Beat my 3:12").
  - Image share cards.
- **Play:**
  - Synthesised sound and haptics, an option to hide the timer, and an overflow menu.
  - A slimmer mobile play layout.
  - Sudoku multi-cell notes, the Morph par route, and a Minesweeper flag tip.
  - Crossword pencil mode, auto-check, themed puzzles (levels 4–5) and an 11×11 top level.
- **Learning:** WordNet definitions after word-game solves, and guide-style courses for Hunch, Morph, Crossword and Tiles.
- **Polish:**
  - Achievements and seasonal events.
  - Board themes: Paper, High contrast and Winter.
  - A colour-blind mode, visible keyboard focus, reduced motion and fuller screen-reader labels.
- **Platform:**
  - A PWA with an offline service worker and an install prompt.
  - Hindi UI.
  - Per-route search metadata, Open Graph images, a sitemap and robots.txt.
  - Privacy and terms pages, a cookie notice, and a Premium plan page (everything unlocked during beta).
- **Observability:** event and error endpoints, daily counters, an optional Application Insights forwarder, and admin metrics.

### Later
- **Bigger crosswords:** 13×13 needs a larger clue database (today's is 1,400 answers).
- **Payments:** Premium limits are wired behind one switch (`ENFORCE` in `src/lib/premium.ts`).
- **Fuller translation:** puzzles, rules and clues in Hindi.
- **Store wrappers:** packaging the PWA for the app stores.
- **Cloud sync of Classic progress** (dailies already sync) and move-log replay for stronger anti-cheat.
- **Practice:** a course per game ordered by technique tier. Each lesson has:
  - an explanation;
  - an animated demonstration, built by replaying the solver's own `Step` objects on a curated board (so every demo is exact and generated, not hand-animated);
  - 5 drill puzzles that *require* that technique (bank entries filtered by technique profile);
  - a mastery check.
- **New games:** Kakuro (sum-combination solver), Nonogram (line solver plus probing grader, curated pixel art).


