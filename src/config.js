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
  roundsPerGame: 8,
  /** Order rounds from easy to hard using each image's "difficulty" (1–3). */
  progressiveDifficulty: true,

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

  /** Optional countdown per stage (host toggles it with T). It never auto-advances. */
  timer: { enabledByDefault: false, secondsPerStage: 20 },

  /** Players per game. */
  minPlayers: 1,
  maxPlayers: 12,

  /** How many points each outline is resampled to before the DFT. */
  samplesPerImage: 1024,

  /** localStorage key. Bump the suffix to ignore old saved games after a big change. */
  storageKey: 'fourier-guess:v1',
};
