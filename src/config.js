/**
 * EVENT-DAY SETTINGS. Change values here, save, and rebuild (npm run build).
 * Every number the host might want to tweak lives in this one file.
 */
export const CONFIG = {
  /** Shown on the title screen and in the corner during play. */
  eventName: 'Mathrix',
  tagline: 'Art in Maths',
  /** Path or data: URL of the event logo. null shows a placeholder slot. */
  logo: null,

  /** Rounds in one game (capped by the number of images). */
  roundsPerGame: 10,
  /** Order rounds from easy to hard using each image's "difficulty" (1–4). */
  progressiveDifficulty: true,
  /**
   * Difficulty of each round, in order (1 easy … 4 very hard). Easy start, the last two really hard.
   * A game with fewer rounds stretches this plan, so it still ends on the hardest.
   */
  roundPlan: [1, 1, 1, 2, 2, 2, 3, 3, 4, 4],

  /** Circles shown at each stage, unless an image overrides "stages" in images.json. */
  stages: [2, 4, 8, 16, 32, 64, 128],
  /**
   * Points for a correct guess at each stage (same order as stages).
   * Fewer circles = more points. A guess after the last stage scores the last value.
   */
  points: [100, 80, 60, 45, 30, 20, 10],
  /** Circles used for the full-detail reveal. */
  revealCircles: 500,

  /** Seconds for one full trace of the outline at speed 1×. */
  loopSeconds: 7,
  /** Speed slider range and default. */
  speed: { min: 0.25, max: 4, default: 1 },

  /**
   * Optional countdown per stage (host toggles it with T). When it runs out the game adds circles
   * by itself; after the last stage it reveals the answer ("Nobody got this one").
   * It never starts the next round on its own.
   */
  timer: { enabledByDefault: false, secondsPerStage: 20 },

  /** A soft tone that rises and falls with the pen's speed while it draws. */
  drawingTone: true,
  /** Loudness of that tone (0–1) while the finished shape keeps being retraced. */
  retraceToneLevel: 0.35,

  /** Players per game. */
  minPlayers: 1,
  maxPlayers: 12,

  /** How many points each outline is resampled to before the DFT. */
  samplesPerImage: 1024,

  /** localStorage key. Bump the suffix to ignore old saved games after a big change. */
  storageKey: 'fourier-guess:v1',
};
