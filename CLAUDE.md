# CLAUDE.md

Fourier epicycle guessing game for the Mathrix "Art in Maths" event (Ruia College, Mumbai). Deadline: end of January 2027.

## Game rules (decided with the owner)
- Solo play: a small group (about 4, max 12) per game, host runs it on a Windows 11 laptop in Chrome on a projector.
- Only the first correct shout scores; wrong guesses lose nothing. Points depend on the stage (fewer circles = more).
- Rounds go from easy to hard (`difficulty` in data/images.json); no picture repeats in a game.
- Mathrix logo is not final yet: `CONFIG.logo` is null and shows a placeholder slot.
- Phase 2 (phones, Kahoot-style) is a stretch goal, only after Phase 1 is done and deployed.

## Stack and why
- Vanilla JS + Canvas 2D, Vite + vite-plugin-singlefile: the build is ONE `dist/index.html` that must work from `file://` with no network. Never add runtime fetches, CDNs, web fonts or separate asset files.
- Vitest for unit tests, ESLint (flat config).

## Commands
- `npm run dev` / `npm run build` / `npm test` / `npm run lint`
- `npm run images` regenerates `src/data/images.generated.json` from `data/images.json` + `data/images/*.svg` (commit the generated file).
- `npm run check` = what CI runs.
- `scripts/dev/make-samples.mjs` regenerated the bundled sample SVGs (needs a Natural Earth geojson path); not needed day to day.

## Conventions
- Game logic is pure functions in `src/fourier` and `src/game`, each with tests in `tests/`. UI code in `src/ui` only calls them.
- All tweakable numbers go in `src/config.js`.
- State is saved to localStorage after every action (`CONFIG.storageKey`); bump the key suffix if the state shape changes incompatibly.
- Conventional Commits (feat:, fix:, docs:, test:, refactor:, chore:, ci:), small commits.
- `main` always works. Work on `feat/<name>` branches, merge by PR once CI is green.
- Issues per feature, grouped by Milestone per phase.
