# Classicade

Classic logic puzzles, from Beginner to World-Class, with a coach that teaches the technique instead of handing over the answer.

Sudoku, Crowns and Minesweeper are playable in Classic mode (five graded levels), the Daily (one global set, resetting at midnight India time, with leaderboards), the Daily calendar (replay any past day as practice) and Duels (race a friend by link, watching their progress live). Playing needs a free account: an email code or Microsoft. Browsing doesn't.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000  (server + app in one process, hot reload)
npm test           # engine + API tests
npm run build      # client -> dist/, server -> build/server.mjs
npm start          # run the production build
npm run bank       # regenerate the curated puzzle banks (public/bank/*.json)
```

No setup is needed locally. Accounts and leaderboards are kept in memory, and **sign-in codes are printed in the server console**. See `.env.example` to test against real Azure services.

## Layout

| Path | What |
|---|---|
| `src/engine/` | Pure TypeScript game logic: generators, uniqueness solvers and human-technique solvers (grading and hints). `validate.ts` is shared with the server to check solves and build duel "ghosts". |
| `scripts/build-bank.ts` | Generates, proves unique, grades and curates the puzzle banks (seeded and reproducible). |
| `src/games/*` | Board UIs. `src/components/play.tsx` holds the shared shell: timer, saving on every move, hint ladder, results and duel bridge. |
| `src/pages/` | Home, game hubs, Daily (with calendar), Duel, Leaderboards and Profile. |
| `server/` | Express + Socket.IO: auth (`auth/`), daily submissions and leaderboards (`daily.ts`), duel rooms (`duel.ts`) and storage (`store.ts`, Cosmos DB or memory). |
| `infra/`, `.github/workflows/` | Azure resources (Bicep) and the deploy pipeline. |

Deployment: [docs/deploy.md](docs/deploy.md). Product plan: [docs/ROADMAP.md](docs/ROADMAP.md).
