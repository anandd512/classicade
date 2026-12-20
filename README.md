# Classicade

Classic logic puzzles, from Beginner to World-Class, with a coach that teaches the technique instead of handing over the answer.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests
npm run build      # production build -> dist/
npm run bank       # regenerate curated puzzle banks (public/bank/*.json)
npm run bank -- crowns --count 50   # one game, custom size
```

## Layout

| Path | What |
|---|---|
| `src/engine/` | Pure TypeScript game logic: generators, brute-force uniqueness solvers, human-technique solvers (grading and hints). No DOM, so it can be shared with the future server. |
| `scripts/build-bank.ts` | Generates, proves unique, grades and curates the puzzle banks. Seeded, so the output is reproducible. |
| `public/bank/` | Curated banks: 750 Sudoku, 750 Crowns, 500 Minesweeper. |
| `src/games/*` | Board UIs per game. |
| `src/components/play.tsx` | Shared play shell: timer/auto-pause, save/resume, hint ladder, result modal. |
| `src/lib/` | Local-first store, daily scheduling, registry, technique glossary. |

See [docs/ROADMAP.md](docs/ROADMAP.md) for the product plan and phases.
