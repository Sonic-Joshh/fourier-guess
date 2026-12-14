/**
 * Fourier maths for epicycle drawing. All functions are pure.
 *
 * A closed path is a list of complex samples z_n = x_n + i·y_n, n = 0..N-1.
 * The DFT gives coefficients c_k = (1/N) Σ z_n · e^(-2πi·k·n/N), so that
 *   z(t) = Σ_k c_k · e^(2πi·k·t),  t ∈ [0, 1)
 * Each term is one circle: radius |c_k|, spinning k turns per loop, starting at angle arg(c_k).
 */

/**
 * @typedef {{x:number, y:number}} Point
 * @typedef {{freq:number, re:number, im:number, amp:number, phase:number}} Coefficient
 */

/**
 * Map a DFT bin index to a signed frequency in (-N/2, N/2], so circles spin both ways
 * and the lowest-frequency (smoothest) terms are used.
 */
export function signedFrequency(k, n) {
  return k <= n / 2 ? k : k - n;
}

/**
 * Discrete Fourier Transform of a closed path.
 * @param {Point[]} points
 * @returns {Coefficient[]} one coefficient per point, in bin order
 */
export function dft(points) {
  const n = points.length;
  if (n === 0) return [];
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    const freq = signedFrequency(k, n);
    let re = 0;
    let im = 0;
    for (let j = 0; j < n; j++) {
      const angle = (-2 * Math.PI * freq * j) / n;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const { x, y } = points[j];
      // (x + iy)(c + is) = (xc - ys) + i(xs + yc)
      re += x * c - y * s;
      im += x * s + y * c;
    }
    re /= n;
    im /= n;
    out[k] = { freq, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) };
  }
  return out;
}

/**
 * Sort circles biggest first, so the top-k always gives the best rough shape for k circles.
 * Ties are broken by |freq| then freq, so the order is deterministic.
 * The constant term (freq 0, the centre offset) is kept first: it is not a visible circle.
 * @param {Coefficient[]} coeffs
 */
export function sortByAmplitude(coeffs) {
  return [...coeffs].sort((a, b) => {
    if (a.freq === 0) return -1;
    if (b.freq === 0) return 1;
    return b.amp - a.amp || Math.abs(a.freq) - Math.abs(b.freq) || a.freq - b.freq;
  });
}

/**
 * The coefficients for a stage with `circles` visible circles (plus the centre term).
 * @param {Coefficient[]} sorted output of sortByAmplitude
 * @param {number} circles
 */
export function topCircles(sorted, circles) {
  const k = Math.max(0, Math.floor(circles));
  const hasCentre = sorted.length > 0 && sorted[0].freq === 0;
  return sorted.slice(0, Math.min(sorted.length, k + (hasCentre ? 1 : 0)));
}

/**
 * Evaluate the Fourier sum at time t ∈ [0,1).
 * @param {Coefficient[]} coeffs
 * @param {number} t
 * @returns {Point}
 */
export function evaluate(coeffs, t) {
  let x = 0;
  let y = 0;
  for (const c of coeffs) {
    const a = 2 * Math.PI * c.freq * t + c.phase;
    x += c.amp * Math.cos(a);
    y += c.amp * Math.sin(a);
  }
  return { x, y };
}

/**
 * Positions of every circle centre in the chain at time t, ending with the pen tip.
 * @param {Coefficient[]} coeffs in drawing order (biggest first)
 * @param {number} t
 * @returns {Point[]} length coeffs.length + 1
 */
export function epicycleChain(coeffs, t) {
  const chain = [{ x: 0, y: 0 }];
  let x = 0;
  let y = 0;
  for (const c of coeffs) {
    const a = 2 * Math.PI * c.freq * t + c.phase;
    x += c.amp * Math.cos(a);
    y += c.amp * Math.sin(a);
    chain.push({ x, y });
  }
  return chain;
}

/**
 * Sample the reconstructed outline at `samples` evenly spaced times.
 * @param {Coefficient[]} coeffs
 * @param {number} samples
 * @returns {Point[]}
 */
export function reconstruct(coeffs, samples) {
  const pts = new Array(samples);
  for (let i = 0; i < samples; i++) pts[i] = evaluate(coeffs, i / samples);
  return pts;
}

/**
 * Relative approximation error of using only the top `circles` circles, as a fraction (0..1).
 * By Parseval's theorem the mean squared error equals the sum of |c_k|² over the circles left out,
 * so  error = sqrt( Σ_left-out |c_k|² / Σ_{k≠0} |c_k|² ).  The centre term is not counted.
 * @param {Coefficient[]} sorted output of sortByAmplitude
 * @param {number} circles
 */
export function approximationError(sorted, circles) {
  const used = topCircles(sorted, circles);
  let total = 0;
  let kept = 0;
  for (const c of sorted) if (c.freq !== 0) total += c.amp * c.amp;
  for (const c of used) if (c.freq !== 0) kept += c.amp * c.amp;
  if (total === 0) return 0;
  return Math.sqrt(Math.max(0, total - kept) / total);
}
