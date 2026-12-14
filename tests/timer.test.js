import { describe, it, expect } from 'vitest';
import { stageTimer } from '../src/game/timer.js';

const base = { passes: 3, secondsPerPass: 7, buffer: 2.5, bufferElapsed: 0 };

describe('stageTimer', () => {
  it('starts with draw + 2 retraces + buffer', () => {
    const t = stageTimer({ ...base, progress: 0 });
    expect(t.total).toBeCloseTo(23.5);
    expect(t.left).toBeCloseTo(23.5);
    expect(t.done).toBe(false);
  });
  it('counts down with the pen', () => {
    expect(stageTimer({ ...base, progress: 1.5 }).left).toBeCloseTo(1.5 * 7 + 2.5);
  });
  it('after the last pass only the buffer is left, then it is done', () => {
    expect(stageTimer({ ...base, progress: 3.2, bufferElapsed: 1 }).left).toBeCloseTo(1.5);
    expect(stageTimer({ ...base, progress: 3.2, bufferElapsed: 2.5 }).done).toBe(true);
    expect(stageTimer({ ...base, progress: 9, bufferElapsed: 10 }).left).toBe(0);
  });
  it('a faster pen means a shorter stage', () => {
    expect(stageTimer({ ...base, secondsPerPass: 3.5, progress: 0 }).total).toBeCloseTo(13);
  });
  it('guards silly settings', () => {
    expect(stageTimer({ passes: 0, secondsPerPass: -1, buffer: -2, bufferElapsed: 0, progress: -1 }).total).toBe(0);
    expect(stageTimer({ passes: 0, secondsPerPass: 5, buffer: 0, bufferElapsed: 0, progress: 0 }).total).toBe(5);
  });
});
