/** Choosing which images make up a game. Pure functions (randomness is injected). */

/** Fisher–Yates shuffle with an injectable rng, returns a new array. */
export function shuffle(items, rng = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick `count` distinct images. With progressive difficulty, easy ones come first
 * (random order within a difficulty level). Images are deduplicated by id.
 * @param {{id:string, difficulty?:number}[]} images
 * @param {number} count
 * @param {{progressive?: boolean, rng?: () => number}} [opts]
 * @returns {string[]} image ids
 */
export function pickRounds(images, count, { progressive = true, rng = Math.random } = {}) {
  const unique = [...new Map(images.map((img) => [img.id, img])).values()];
  const n = Math.max(0, Math.min(Math.floor(count), unique.length));
  // Choose a random subset first, so every game is different, then order it.
  const chosen = shuffle(unique, rng).slice(0, n);
  if (progressive) {
    chosen.sort((a, b) => (a.difficulty ?? 2) - (b.difficulty ?? 2));
  }
  return chosen.map((img) => img.id);
}
