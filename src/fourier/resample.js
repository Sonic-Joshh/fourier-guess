/**
 * Path geometry helpers. Pure functions.
 * @typedef {{x:number, y:number}} Point
 */

/** Perimeter of a closed polyline (includes the closing segment). */
export function perimeter(points) {
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/**
 * Resample a closed polyline into `n` points evenly spaced by arc length.
 * Even spacing matters: the DFT assumes the pen moves at constant speed.
 * @param {Point[]} points at least 2 distinct points
 * @param {number} n
 * @returns {Point[]}
 */
export function resampleClosed(points, n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  const pts = dedupe(points);
  if (pts.length < 2) throw new Error('path needs at least 2 distinct points');
  const total = perimeter(pts);
  const step = total / n;
  const out = [];
  let seg = 0;
  let segStart = 0; // arc length at start of current segment
  for (let i = 0; i < n; i++) {
    const target = i * step;
    let a = pts[seg];
    let b = pts[(seg + 1) % pts.length];
    let len = Math.hypot(b.x - a.x, b.y - a.y);
    while (segStart + len < target && seg < pts.length - 1) {
      segStart += len;
      seg++;
      a = pts[seg];
      b = pts[(seg + 1) % pts.length];
      len = Math.hypot(b.x - a.x, b.y - a.y);
    }
    const u = len === 0 ? 0 : (target - segStart) / len;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

/** Remove consecutive duplicate points (and a duplicated closing point). */
export function dedupe(points, eps = 1e-12) {
  const out = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > eps) out.push({ x: p.x, y: p.y });
  }
  if (out.length > 1) {
    const f = out[0];
    const l = out[out.length - 1];
    if (Math.hypot(f.x - l.x, f.y - l.y) <= eps) out.pop();
  }
  return out;
}

/**
 * Centre a path on the origin and scale it so its larger bounding-box side is 2 (fits [-1,1]).
 * Flips nothing: callers deal with SVG's y-down axis.
 */
export function normalise(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const size = Math.max(maxX - minX, maxY - minY);
  if (!(size > 0)) throw new Error('path has zero size');
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const s = 2 / size;
  return points.map((p) => ({ x: (p.x - cx) * s, y: (p.y - cy) * s }));
}

/**
 * Join several sub-paths into one closed path. Each next sub-path starts at its point nearest
 * to where the previous ended (rotating closed loops), so the connecting jumps are as short as possible.
 * Returns the joined points and the largest jump, relative to the overall size, so callers can warn.
 * @param {Point[][]} subpaths
 */
export function joinSubpaths(subpaths) {
  const parts = subpaths.filter((p) => p.length > 0);
  if (parts.length === 0) return { points: [], maxGap: 0 };
  const remaining = parts.slice(1);
  const out = [...parts[0]];
  let maxGap = 0;
  while (remaining.length) {
    const end = out[out.length - 1];
    let best = 0, bestIdx = 0, bestDist = Infinity;
    remaining.forEach((part, pi) => {
      part.forEach((p, i) => {
        const d = Math.hypot(p.x - end.x, p.y - end.y);
        if (d < bestDist) { bestDist = d; best = pi; bestIdx = i; }
      });
    });
    const [part] = remaining.splice(best, 1);
    // rotate the loop so it starts nearest the current end, and come back to that start
    const rotated = [...part.slice(bestIdx), ...part.slice(0, bestIdx + 1)];
    maxGap = Math.max(maxGap, bestDist);
    out.push(...rotated);
  }
  const closing = Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y);
  maxGap = Math.max(maxGap, closing);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of out) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const size = Math.max(maxX - minX, maxY - minY) || 1;
  return { points: out, maxGap: maxGap / size };
}
