import { describe, it, expect } from 'vitest';
import { dft, sortByAmplitude, topCircles, evaluate, reconstruct, epicycleChain, signedFrequency, approximationError } from '../src/fourier/dft.js';
import { resampleClosed } from '../src/fourier/resample.js';

const circle = (n, r = 1, cx = 0, cy = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });

const square = [
  { x: 1, y: 1 }, { x: -1, y: 1 }, { x: -1, y: -1 }, { x: 1, y: -1 },
];

describe('signedFrequency', () => {
  it('maps bins to (-N/2, N/2]', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((k) => signedFrequency(k, 8))).toEqual([0, 1, 2, 3, 4, -3, -2, -1]);
    expect([0, 1, 2, 3, 4].map((k) => signedFrequency(k, 5))).toEqual([0, 1, 2, -2, -1]);
  });
});

describe('dft', () => {
  it('returns [] for an empty path', () => {
    expect(dft([])).toEqual([]);
  });

  it('a single point is just the centre term', () => {
    const [c] = dft([{ x: 3, y: -2 }]);
    expect(c.freq).toBe(0);
    expect(c.re).toBeCloseTo(3);
    expect(c.im).toBeCloseTo(-2);
  });

  it('a counter-clockwise circle has one coefficient at freq 1 with amplitude r', () => {
    const coeffs = dft(circle(64, 2.5));
    for (const c of coeffs) {
      if (c.freq === 1) expect(c.amp).toBeCloseTo(2.5, 10);
      else expect(c.amp).toBeLessThan(1e-12);
    }
  });

  it('a clockwise circle lands on freq -1', () => {
    const cw = circle(32, 1).map((p) => ({ x: p.x, y: -p.y }));
    const big = dft(cw).filter((c) => c.amp > 1e-9);
    expect(big).toHaveLength(1);
    expect(big[0].freq).toBe(-1);
  });

  it('an offset circle puts the offset in the freq 0 term', () => {
    const coeffs = dft(circle(32, 1, 5, -3));
    const c0 = coeffs.find((c) => c.freq === 0);
    expect(c0.re).toBeCloseTo(5, 10);
    expect(c0.im).toBeCloseTo(-3, 10);
  });

  it('a square only has frequencies ≡ 1 (mod 4), decaying like 1/k²', () => {
    const pts = resampleClosed(square, 256);
    const coeffs = dft(pts);
    for (const c of coeffs) {
      const onFamily = (((c.freq - 1) % 4) + 4) % 4 === 0;
      if (!onFamily) expect(c.amp).toBeLessThan(1e-9);
    }
    const amp = (f) => coeffs.find((c) => c.freq === f).amp;
    // ratio of the k=-3 and k=5 terms to k=1 follows 1/k² for a square
    expect(amp(-3) / amp(1)).toBeCloseTo(1 / 9, 2);
    expect(amp(5) / amp(1)).toBeCloseTo(1 / 25, 2);
  });

  it('with all coefficients, reconstruction matches the original points', () => {
    const pts = resampleClosed([{ x: 0, y: 0 }, { x: 3, y: 1 }, { x: 2, y: 4 }, { x: -1, y: 2.5 }], 100);
    const back = reconstruct(dft(pts), pts.length);
    back.forEach((p, i) => {
      expect(p.x).toBeCloseTo(pts[i].x, 9);
      expect(p.y).toBeCloseTo(pts[i].y, 9);
    });
  });

  it('works with negative coordinates and decimals', () => {
    const pts = [{ x: -1.25, y: -0.5 }, { x: -0.1, y: 2.75 }, { x: 3.333, y: -4.2 }];
    const back = reconstruct(dft(pts), 3);
    back.forEach((p, i) => {
      expect(p.x).toBeCloseTo(pts[i].x, 9);
      expect(p.y).toBeCloseTo(pts[i].y, 9);
    });
  });
});

describe('sortByAmplitude / topCircles', () => {
  const coeffs = dft(resampleClosed(square, 128));
  const sorted = sortByAmplitude(coeffs);

  it('keeps the centre term first, then non-increasing amplitude', () => {
    expect(sorted[0].freq).toBe(0);
    for (let i = 2; i < sorted.length; i++) expect(sorted[i].amp).toBeLessThanOrEqual(sorted[i - 1].amp);
  });

  it('does not mutate its input', () => {
    expect(coeffs[0].freq).toBe(0);
    expect(coeffs[1].freq).toBe(1);
  });

  it('is deterministic on ties', () => {
    expect(sortByAmplitude(coeffs).map((c) => c.freq)).toEqual(sorted.map((c) => c.freq));
  });

  it('topCircles gives k circles plus the centre and clamps', () => {
    expect(topCircles(sorted, 4)).toHaveLength(5);
    expect(topCircles(sorted, 0)).toHaveLength(1);
    expect(topCircles(sorted, 10_000)).toHaveLength(sorted.length);
    expect(topCircles(sorted, -3)).toHaveLength(1);
  });

  it('more circles never makes the approximation worse', () => {
    const pts = resampleClosed(square, 128);
    const err = (k) => {
      const c = topCircles(sorted, k);
      return pts.reduce((s, p, i) => {
        const q = evaluate(c, i / pts.length);
        return s + (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      }, 0);
    };
    const errs = [1, 2, 4, 8, 16, 32, 64].map(err);
    for (let i = 1; i < errs.length; i++) expect(errs[i]).toBeLessThanOrEqual(errs[i - 1] + 1e-12);
  });
});

describe('epicycleChain', () => {
  it('ends at the same point as evaluate', () => {
    const c = sortByAmplitude(dft(resampleClosed(square, 64))).slice(0, 10);
    const chain = epicycleChain(c, 0.37);
    const tip = evaluate(c, 0.37);
    expect(chain).toHaveLength(11);
    expect(chain.at(-1).x).toBeCloseTo(tip.x, 12);
    expect(chain.at(-1).y).toBeCloseTo(tip.y, 12);
  });
});

describe('approximationError', () => {
  const pts = resampleClosed([{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 3, y: 5 }, { x: -1, y: 3 }], 128);
  const sorted = sortByAmplitude(dft(pts));
  const centre = sorted[0];
  const direct = (k) => {
    const approx = reconstruct(topCircles(sorted, k), pts.length);
    let err = 0;
    let norm = 0;
    pts.forEach((p, i) => {
      err += (p.x - approx[i].x) ** 2 + (p.y - approx[i].y) ** 2;
      norm += (p.x - centre.re) ** 2 + (p.y - centre.im) ** 2;
    });
    return Math.sqrt(err / norm);
  };

  it('matches the error measured point by point (Parseval)', () => {
    for (const k of [1, 2, 5, 16, 50]) expect(approximationError(sorted, k)).toBeCloseTo(direct(k), 9);
  });
  it('is 0 with every circle and never increases with more circles', () => {
    expect(approximationError(sorted, 1000)).toBeCloseTo(0, 12);
    let prev = 1;
    for (const k of [0, 1, 2, 4, 8, 16, 32, 64, 127]) {
      const e = approximationError(sorted, k);
      expect(e).toBeLessThanOrEqual(prev + 1e-12);
      prev = e;
    }
    expect(approximationError(sorted, 0)).toBeCloseTo(1, 12);
  });
  it('a pure circle is exact with one circle, and a single point has no error', () => {
    const c = sortByAmplitude(dft(Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i * Math.PI / 8), y: Math.sin(i * Math.PI / 8) }))));
    expect(approximationError(c, 1)).toBeCloseTo(0, 12);
    expect(approximationError(sortByAmplitude(dft([{ x: 1, y: 1 }])), 3)).toBe(0);
  });
});
