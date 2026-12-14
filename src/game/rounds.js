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
 * Pick one distinct image per round, following a difficulty plan such as [1,1,1,2,2,2,3,3,4,4].
 * Each round takes a random unused image of its planned difficulty; if none is left it takes the
 * unused image with the closest difficulty (harder preferred), so a game never repeats a picture.
 * Without a plan (or progressive = false) it picks `count` random distinct images, easy first.
 * @param {{id:string, difficulty?:number}[]} images
 * @param {number} count number of rounds
 * @param {{plan?: number[], progressive?: boolean, rng?: () => number}} [opts]
 * @returns {string[]} image ids
 */
export function pickRounds(images, count, { plan, progressive = true, rng = Math.random } = {}) {
  const unique = [...new Map(images.map((img) => [img.id, img])).values()];
  const n = Math.max(0, Math.min(Math.floor(count), unique.length));
  const diff = (img) => img.difficulty ?? 2;
  if (!progressive || !plan?.length) {
    const chosen = shuffle(unique, rng).slice(0, n);
    if (progressive) chosen.sort((a, b) => diff(a) - diff(b));
    return chosen.map((img) => img.id);
  }
  const pool = shuffle(unique, rng);
  const out = [];
  for (let r = 0; r < n; r++) {
    // stretch the plan over the number of rounds, so a shorter game still ends on the hardest
    const target = plan[Math.min(plan.length - 1, Math.floor((r * plan.length) / n))];
    let best = -1;
    let bestScore = Infinity;
    pool.forEach((img, i) => {
      const d = diff(img) - target;
      const score = Math.abs(d) * 2 + (d < 0 ? 1 : 0); // exact match, then one harder, then one easier…
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    out.push(pool.splice(best, 1)[0].id);
  }
  return out;
}
