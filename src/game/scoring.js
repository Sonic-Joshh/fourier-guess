/** Scoring rules. Pure functions. */

/**
 * Points for a correct guess at a stage. Stages past the end of the table score the last value.
 * @param {number} stageIndex 0-based
 * @param {number[]} table points per stage
 */
export function pointsForStage(stageIndex, table) {
  if (!Array.isArray(table) || table.length === 0) return 0;
  const i = Math.min(Math.max(0, Math.floor(stageIndex)), table.length - 1);
  const p = table[i];
  return Number.isFinite(p) && p > 0 ? Math.round(p) : 0;
}

/**
 * Check a points table: positive whole numbers that never increase with stage.
 * @returns {string[]} problems found (empty = valid)
 */
export function validatePointsTable(table) {
  const problems = [];
  if (!Array.isArray(table) || table.length === 0) return ['points table is empty'];
  table.forEach((p, i) => {
    if (!Number.isInteger(p) || p <= 0) problems.push(`stage ${i + 1}: points must be a positive whole number`);
    if (i > 0 && p > table[i - 1]) problems.push(`stage ${i + 1}: more points than the stage before`);
  });
  return problems;
}

/**
 * Players sorted by score (highest first) with competition ranks: ties share a rank (1, 1, 3).
 * Ties keep the order players were added.
 * @param {{id:string,name:string,score:number}[]} players
 */
export function standings(players) {
  const sorted = players.map((p, i) => ({ ...p, order: i })).sort((a, b) => b.score - a.score || a.order - b.order);
  let rank = 0;
  return sorted.map((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1].score) rank = i + 1;
    const { order: _order, ...rest } = p;
    return { ...rest, rank };
  });
}
