# Fourier Guess

**Guess the picture drawn by spinning circles.** A game for **Mathrix** ("Art in Maths"), Ruia College, Mumbai.

Chains of rotating circles (Fourier series epicycles) trace the outline of a hidden picture. Each round starts with only **2 circles**, so the shape is a vague blob. Nobody got it? Add more circles (2 → 4 → 8 → 16 → 32 → 64 → 128) and the picture sharpens. Shout the answer first with fewer circles to score more.

**Live:** https://sonic-joshh.github.io/fourier-guess/ (after GitHub Pages is switched on, see below)

<!-- Screenshots coming soon -->

## How to play (host mode)

1. Type each player's name and press Enter. Press **Start game** (10 rounds by default: three easy, three medium, two hard, two really hard).
2. Press **V** to open the **host screen**: a second window showing you the answer, the next answer and all the controls. On a projector set to *extend* the display, drag the game window to the projector and press **F**; keep the host screen on the laptop.
3. Press **Space** to add circles. Players shout guesses out loud.
4. First correct shout: press that player's **number key** (or click their name, here or on the host screen). They get the points for the current stage, the full picture is drawn and the answer pops up. Wrong guesses cost nothing.
5. With the **timer** on (T), each stage lasts as long as the pen takes to draw the shape and go round it twice more, plus 2.5 seconds (about 23 s at normal speed, less if you speed the drawing up). Then circles are added by themselves; after the last stage the answer is revealed with "Nobody got this one". The next round always waits for you: press **Enter**.

| Key | Action |
|---|---|
| Space / → | More circles (next stage) |
| 1 … 9, 0 | Award the round to player 1 … 10 |
| Enter | Next round (after the reveal) |
| R | Reveal the answer now |
| U (or Ctrl+Z) | Undo the last award |
| V | Host screen with the answers (second window) |
| hold A | Peek at the answer in the corner (the audience sees it on a mirrored projector) |
| P / D | Pause, redraw from the start |
| + / − | Faster / slower |
| T | Countdown timer on or off |
| M / F / H | Sound, fullscreen, "How it works" screen |
| Esc | Menu (new game, change players, erase saved data) |

Points per stage (fewer circles = more points): 100, 80, 60, 45, 30, 20, 10.

On screen the audience sees the maths live: the Fourier series with the current number of circles N, the first terms of this drawing, the pen's time t and the approximation error. While the pen draws, a soft tone rises and falls with its speed (M mutes all sound). After the first pass it carries on more softly while the shape is retraced.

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

Everything you might tweak on event day is in [`src/config.js`](src/config.js): rounds per game, the difficulty plan, circles per stage, points per stage, timer length, drawing speed, the drawing tone, event name and logo. Edit it, then `npm run build`.

## Add your own pictures

1. Put an SVG outline in `data/images/` (one closed shape works best).
2. Add an entry to `data/images.json`:
   ```json
   { "id": "gateway", "answer": "Gateway of India", "category": "Landmark", "difficulty": 2, "file": "gateway.svg" }
   ```
   `difficulty` 1 (easy) to 4 (really hard) decides which round a picture can appear in (`roundPlan` in `src/config.js`). Optional `"stages": [3, 6, 12, 24, 48]` overrides the circles per stage for that picture.
3. Run `npm run images`. It samples the outline into points. If your SVG has several separate strokes it joins them and **warns** you when the joins are long enough to show as stray lines.

The game ships with 141 pictures in over 20 categories (the extra ones were made by `scripts/dev/make-icons.mjs`; you don't need it for your own). Each new game prefers pictures not shown in recent games on that device, and avoids the same category twice in a row.

Supported SVG elements: `path`, `polygon`, `polyline`, `rect`, `circle`, `ellipse` (with their own `transform`).

## How it works (the maths)

The outline is sampled into N = 1024 points evenly spaced by arc length and treated as complex numbers z₀ … z_{N−1}. The Discrete Fourier Transform gives

c_k = (1/N) Σ z_n · e^(−2πi·k·n/N)

so that z(t) = Σ c_k · e^(2πi·k·t). Each term is a circle of radius |c_k| spinning k times per loop, starting at angle arg(c_k). Circles are sorted by radius, biggest first, so the first few give the best possible rough shape. Stage k draws only the top N_k circles. By Parseval's theorem the approximation error shown on screen is √(Σ|c_k|² of the circles left out / Σ|c_k|² of all circles). See [`src/fourier/dft.js`](src/fourier/dft.js); the tests check that a circle and a square give the expected coefficients and that all coefficients rebuild the original points.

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
- Country and state outlines: [Natural Earth](https://www.naturalearthdata.com/) (public domain). India uses Natural Earth's India-worldview boundaries, matching India's official map.
- Animal, object and vehicle outlines: icons from [Font Awesome Free](https://fontawesome.com/license/free) (CC BY 4.0), outer outline only.
- Maths symbol, Greek letter and number outlines: glyphs from [DejaVu Sans](https://dejavu-fonts.github.io/) (free licence).
- Equations typeset with [KaTeX](https://katex.org/) (MIT), bundled so it works offline.
- Curves, landmarks and objects: drawn for this project.
- Built for Mathrix, Ruia College, Mumbai.

## License

[MIT](LICENSE)
