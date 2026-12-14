# Fourier Guess

**Guess the picture drawn by spinning circles.** A game for **Mathrix** ("Art in Maths"), Ruia College, Mumbai.

Chains of rotating circles (Fourier series epicycles) trace the outline of a hidden picture. Each round starts with only **2 circles**, so the shape is a vague blob. Nobody got it? Add more circles (2 → 4 → 8 → 16 → 32 → 64 → 128) and the picture sharpens. Shout the answer first with fewer circles to score more.

**Live:** https://sonic-joshh.github.io/fourier-guess/ (after GitHub Pages is switched on, see below)

<!-- Screenshots coming soon -->

## How to play (host mode)

1. Type each player's name and press Enter. Pick the number of rounds and press **Start game**.
2. Press **Space** to add circles. Players shout guesses out loud.
3. First correct shout: press that player's **number key** (or click their name). They get the points for the current stage and the answer is revealed. Wrong guesses cost nothing.
4. Nobody got it at the last stage? Press **R** to reveal. Press **Enter** for the next round.
5. After the last round the winner screen appears.

| Key | Action |
|---|---|
| Space / → | More circles (next stage) |
| R | Reveal the answer |
| 1 … 9, 0 | Award the round to player 1 … 10 |
| U (or Ctrl+Z) | Undo the last award |
| Enter | Next round |
| P / D / C | Pause, redraw, show or hide circles |
| + / − | Faster / slower |
| T | Countdown timer on or off |
| M / F / H | Mute, fullscreen, "How it works" screen |
| Esc | Menu (new game, change players, erase saved data) |

Points per stage (fewer circles = more points): 100, 80, 60, 45, 30, 20, 10.

The game saves itself after every action, so a refresh or crash never loses the scores.

## Run it

**On event day (no internet):** download `index.html` from the latest [Pages build](https://sonic-joshh.github.io/fourier-guess/) (or run `npm run build` and copy `dist/index.html`) and double-click it. It is one self-contained file, it works from a USB stick in Chrome.

**For development:**

```bash
npm install
npm run dev        # local server with hot reload
npm test           # unit tests
npm run lint
npm run build      # → dist/index.html, single file
npm run check      # everything CI runs
```

Needs Node.js 20 or newer.

## Change the settings

Everything you might tweak on event day is in [`src/config.js`](src/config.js): rounds per game, circles per stage, points per stage, timer length, drawing speed, event name and logo. Edit it, then `npm run build`.

## Add your own pictures

1. Put an SVG outline in `data/images/` (one closed shape works best).
2. Add an entry to `data/images.json`:
   ```json
   { "id": "gateway", "answer": "Gateway of India", "category": "Landmark", "difficulty": 2, "file": "gateway.svg" }
   ```
   `difficulty` 1 to 3 orders the rounds from easy to hard. Optional `"stages": [3, 6, 12, 24, 48]` overrides the circles per stage for that picture.
3. Run `npm run images`. It samples the outline into points. If your SVG has several separate strokes it joins them and **warns** you when the joins are long enough to show as stray lines.

Supported SVG elements: `path`, `polygon`, `polyline`, `rect`, `circle`, `ellipse` (with their own `transform`).

## How it works (the maths)

The outline is sampled into N = 1024 points evenly spaced by arc length and treated as complex numbers z₀ … z_{N−1}. The Discrete Fourier Transform gives

c_k = (1/N) Σ z_n · e^(−2πi·k·n/N)

so that z(t) = Σ c_k · e^(2πi·k·t). Each term is a circle of radius |c_k| spinning k times per loop, starting at angle arg(c_k). Circles are sorted by radius, biggest first, so the first few give the best possible rough shape. Stage k draws only the top N_k circles. See [`src/fourier/dft.js`](src/fourier/dft.js); the tests check that a circle and a square give the expected coefficients and that all coefficients rebuild the original points.

## Project layout

```
src/config.js        event-day settings
src/fourier/         DFT, resampling (pure, tested)
src/game/            game state, scoring, rounds, players, storage (pure, tested)
src/render/          canvas epicycle renderer
src/ui/              screens, controls, keyboard
src/audio/           synthesised sound effects
data/images/         SVG outlines
data/images.json     answers, categories, difficulty
scripts/             SVG → points converter
tests/               Vitest unit tests
```

## Credits

- Idea inspired by the Fourier series visualisations popularised by 3Blue1Brown.
- Country outlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- Maths symbol outlines: glyphs from [DejaVu Sans](https://dejavu-fonts.github.io/) (free licence).
- Curves, landmarks and objects: drawn for this project.
- Built for Mathrix, Ruia College, Mumbai.

## License

[MIT](LICENSE)
