# Word list credits

- **ENABLE** (Enhanced North American Benchmark Lexicon), public domain. Used to accept valid words.
- **12dicts** by Alan Beale, public domain: `2of12.txt` and `3esl.txt`. Used to choose common answer and puzzle words. With thanks to Alan Beale.

- **WordNet 3.0**, © 2006 Princeton University, used for the short definitions shown after word-game solves (`public/words/defs.json`, built by `scripts/build-defs.ts`). Its license, which must accompany the data, is in `WORDNET-LICENSE.txt` and is served at `/words/WORDNET-LICENSE.txt`.
- **Crossword clues** in `data/clues/` are original to Classicade.

Offensive words are excluded from every answer, puzzle word and computer move (`src/engine/words/blocklist.ts`).
