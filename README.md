# Classicade

Classic logic puzzles, from Beginner to World-Class, with a coach that teaches the technique instead of handing over the answer.

Logic: Sudoku, Crowns, Minesweeper, Kakuro and Nonogram. Words: Crossword (original clues, 5×5 minis to 11×11), Hunch (find the hidden word), Morph (one letter at a time) and Tiles (reach a target score with seven tiles). All are playable in Classic mode (five graded levels), the Daily (one global set, resetting at midnight India time, with leaderboards), the Daily calendar (replay any past day as practice) and Duels (race a friend by link, watching their progress live). **Practice** has a course for every game: logic lessons explain a technique, demonstrate it step by step on a real position and drill it; word-game lessons pair a worked example with a quiz. Anyone can play the Daily and the first Classic levels as a guest; a free account (email code or Microsoft) unlocks every level, leaderboards, friends and duels, and keeps progress on every device.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000  (server + app in one process, hot reload)
npm test           # engine + API tests
npm run build      # client -> dist/, server -> build/server.mjs
npm start          # run the production build
npm run bank       # regenerate the curated puzzle banks (public/bank/*.json)
npm run lessons    # re-harvest Practice demonstrations and drills from the banks
npm run words      # rebuild public/words from the word lists in data/words
```

No setup is needed locally. Accounts and leaderboards are kept in memory, and no email is sent: **the sign-in code appears on the sign-in screen** (and in the server console). See `.env.example` to test against real Azure services.

## Layout

| Path | What |
|---|---|
| `src/engine/` | Pure TypeScript game logic: generators, uniqueness solvers and human-technique solvers (grading and hints). `validate.ts` is shared with the server to check solves and build duel "ghosts". |
| `scripts/build-bank.ts` | Generates, proves unique, grades and curates the puzzle banks (seeded and reproducible). |
| `src/games/*` | Board UIs. `src/components/play.tsx` holds the shared shell: timer, saving on every move, hint ladder, results and duel bridge. |
| `src/pages/` | Home, game hubs, Daily (with calendar), Duel, Learn (Practice courses), Leaderboards and Profile. |
| `src/lib/course.ts`, `src/learn/` | Course content (one lesson per solver technique), the demonstration player and drills. Positions come from `scripts/build-lessons.ts`. |
| `server/` | Express + Socket.IO: auth (`auth/`), daily submissions and leaderboards (`daily.ts`), duel rooms (`duel.ts`) and storage (`store.ts`, Cosmos DB or memory). |
| `infra/`, `.github/workflows/` | Azure resources (Bicep) and the deploy pipeline. |

Word lists: ENABLE and 12dicts (both public domain), see [data/words/CREDITS.md](data/words/CREDITS.md).

Infrastructure is in `infra/main.bicep`, and every push to `main` deploys to the Azure Web App through `.github/workflows/deploy.yml`.

## Server settings

| Setting | Needed for | Notes |
|---|---|---|
| `AUTH_SIGNING_KEY` | any sign-in | 32+ random bytes, base64 |
| `COSMOS_CONNECTION_STRING` | any sign-in, leaderboards | |
| `COSMOS_DATABASE` | | defaults to `classicade` |
| `ACS_CONNECTION_STRING`, `ACS_SENDER_ADDRESS` | email codes | |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Microsoft | |
| `PUBLIC_BASE_URL` | Microsoft, search previews | origin for the OAuth redirect, canonical URLs and the sitemap; set it when adding a custom domain |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | optional | forwards product events, client errors and server exceptions to Application Insights |
| `ADMIN_EMAILS` | optional | comma-separated emails that may read `/api/admin/metrics` (daily event counts) |
| `VITE_CONTACT_EMAIL` | before launch | build-time: the support address shown in the footer, privacy policy and terms |
| `VITE_OPERATOR_NAME` | before launch | build-time: who runs the service, as named in the legal pages |
