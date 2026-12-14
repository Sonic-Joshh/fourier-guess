import { describe, it, expect } from 'vitest';
import { resampleClosed, perimeter, dedupe, normalise, joinSubpaths } from '../src/fourier/resample.js';

const sq = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

describe('resampleClosed', () => {
  it('spaces points evenly along the perimeter', () => {
    const pts = resampleClosed(sq, 8);
    expect(pts).toHaveLength(8);
    for (let i = 0; i < 8; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 8];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(0.5, 10);
    }
  });

  it('ignores a repeated closing point and duplicates', () => {
    const pts = resampleClosed([...sq, { x: 0, y: 1 }, { x: 0, y: 0 }], 4);
    expect(pts.map((p) => [p.x, p.y])).toEqual([[0, 0], [1, 0], [1, 1], [0, 1]]);
  });

  it('rejects degenerate input', () => {
    expect(() => resampleClosed([{ x: 1, y: 1 }, { x: 1, y: 1 }], 10)).toThrow();
    expect(() => resampleClosed(sq, 0)).toThrow(RangeError);
    expect(() => resampleClosed(sq, 2.5)).toThrow(RangeError);
  });
});

describe('perimeter / dedupe / normalise', () => {
  it('perimeter of the unit square is 4', () => {
    expect(perimeter(sq)).toBeCloseTo(4);
  });
  it('dedupe removes consecutive duplicates', () => {
    expect(dedupe([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }])).toHaveLength(2);
  });
  it('normalise centres and fits [-1, 1]', () => {
    const n = normalise([{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 20 }]);
    expect(n[0]).toEqual({ x: -1, y: -0.5 });
    expect(n[1]).toEqual({ x: 1, y: -0.5 });
    expect(n[2]).toEqual({ x: 1, y: 0.5 });
  });
  it('normalise rejects a zero-size path', () => {
    expect(() => normalise([{ x: 1, y: 1 }, { x: 1, y: 1 }])).toThrow();
  });
});

describe('joinSubpaths', () => {
  it('joins two loops and reports the biggest jump relative to size', () => {
    const a = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const b = a.map((p) => ({ x: p.x + 3, y: p.y }));
    const { points, maxGap } = joinSubpaths([a, b]);
    expect(points.length).toBe(4 + 5);
    // biggest jump is closing the whole path: from b's start (3,1) back to (0,0) = √10, size 4
    expect(maxGap).toBeCloseTo(Math.sqrt(10) / 4);
  });
  it('a single loop has only its closing gap', () => {
    const { maxGap } = joinSubpaths([sq]);
    expect(maxGap).toBeCloseTo(1);
  });
  it('handles empty input', () => {
    expect(joinSubpaths([])).toEqual({ points: [], maxGap: 0 });
  });
});
