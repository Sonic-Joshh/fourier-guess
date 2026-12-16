import { describe, it, expect } from 'vitest';
import { pointsForStage, validatePointsTable, standings } from '../src/game/scoring.js';
import { pickRounds, shuffle, rememberPlayed } from '../src/game/rounds.js';
import { addPlayer, renamePlayer, removePlayer } from '../src/game/players.js';
import { initialState, startGame, nextStage, reveal, award, undoAward, nextRound, backToGame, validateState } from '../src/game/state.js';
import { load, save, clear } from '../src/game/storage.js';
import { CONFIG } from '../src/config.js';

const TABLE = [100, 80, 60, 45, 30, 20, 10];
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('pointsForStage', () => {
  it('gives fewer points for later stages', () => {
    expect(TABLE.map((_, i) => pointsForStage(i, TABLE))).toEqual(TABLE);
  });
  it('clamps out-of-range stages', () => {
    expect(pointsForStage(99, TABLE)).toBe(10);
    expect(pointsForStage(-1, TABLE)).toBe(100);
  });
  it('rounds decimals and rejects negative or broken values', () => {
    expect(pointsForStage(0, [12.6])).toBe(13);
    expect(pointsForStage(0, [-5])).toBe(0);
    expect(pointsForStage(0, [NaN])).toBe(0);
    expect(pointsForStage(0, [])).toBe(0);
    expect(pointsForStage(0, null)).toBe(0);
  });
});

describe('validatePointsTable', () => {
  it('accepts the shipped config', () => {
    expect(validatePointsTable(CONFIG.points)).toEqual([]);
    expect(CONFIG.points.length).toBe(CONFIG.stages.length);
  });
  it('flags zero, negative, decimal and increasing values', () => {
    expect(validatePointsTable([10, 0])).toHaveLength(1);
    expect(validatePointsTable([10, -2])).toHaveLength(1);
    expect(validatePointsTable([10, 5.5])).toHaveLength(1);
    expect(validatePointsTable([10, 20])).toHaveLength(1);
    expect(validatePointsTable([])).toHaveLength(1);
  });
});

describe('standings', () => {
  it('sorts by score and shares ranks on ties', () => {
    const s = standings([
      { id: 'a', name: 'A', score: 50 },
      { id: 'b', name: 'B', score: 80 },
      { id: 'c', name: 'C', score: 50 },
      { id: 'd', name: 'D', score: 0 },
    ]);
    expect(s.map((p) => [p.id, p.rank])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
  });
});

describe('pickRounds variety', () => {
  const plan = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4];
  const lib = [];
  for (let d = 1; d <= 4; d++) {
    for (let i = 0; i < 12; i++) lib.push({ id: `d${d}-${i}`, difficulty: d, category: i < 6 ? 'Country' : `Cat${i}` });
  }
  it('avoids recently played pictures while unplayed ones of the same difficulty remain', () => {
    for (let seed = 1; seed < 20; seed++) {
      const first = pickRounds(lib, 10, { plan, rng: seeded(seed) });
      const second = pickRounds(lib, 10, { plan, rng: seeded(seed + 100), recent: first });
      expect(second.filter((id) => first.includes(id))).toEqual([]);
    }
  });
  it('still follows the difficulty plan when everything was played recently', () => {
    const all = lib.map((i) => i.id);
    const r = pickRounds(lib, 10, { plan, rng: seeded(5), recent: all });
    expect(r.map((id) => Number(id[1]))).toEqual(plan);
  });
  it('spreads categories: never the same category twice in a row when others exist', () => {
    for (let seed = 1; seed < 30; seed++) {
      const r = pickRounds(lib, 10, { plan, rng: seeded(seed) });
      const cats = r.map((id) => lib.find((i) => i.id === id).category);
      for (let k = 1; k < cats.length; k++) expect(cats[k]).not.toBe(cats[k - 1]);
      expect(cats.filter((c) => c === 'Country').length).toBeLessThanOrEqual(2);
    }
  });
});

describe('rememberPlayed', () => {
  it('puts the newest game first, drops duplicates and caps the list', () => {
    expect(rememberPlayed(['a', 'b', 'c'], ['c', 'd'], 4)).toEqual(['c', 'd', 'a', 'b']);
    expect(rememberPlayed(null, ['x'])).toEqual(['x']);
    expect(rememberPlayed(['a'], ['b'], 0)).toEqual([]);
  });
});

describe('pickRounds', () => {
  const imgs = [
    { id: 'hard1', difficulty: 3 }, { id: 'easy1', difficulty: 1 }, { id: 'mid1', difficulty: 2 },
    { id: 'easy2', difficulty: 1 }, { id: 'hard2', difficulty: 3 }, { id: 'easy1', difficulty: 1 },
  ];
  it('never repeats an image, even if the list has duplicates', () => {
    const r = pickRounds(imgs, 10, { rng: seeded(3) });
    expect(new Set(r).size).toBe(r.length);
    expect(r).toHaveLength(5);
  });
  it('orders easy → hard', () => {
    const r = pickRounds(imgs, 5, { rng: seeded(7) });
    const d = r.map((id) => imgs.find((i) => i.id === id).difficulty);
    expect([...d].sort()).toEqual(d);
  });
  it('handles zero or negative counts', () => {
    expect(pickRounds(imgs, 0)).toEqual([]);
    expect(pickRounds(imgs, -2)).toEqual([]);
  });
  it('follows a difficulty plan and never repeats', () => {
    const lib = [];
    for (let d = 1; d <= 4; d++) for (let i = 0; i < 4; i++) lib.push({ id: `d${d}-${i}`, difficulty: d });
    for (let seed = 1; seed < 30; seed++) {
      const r = pickRounds(lib, 10, { plan: [1, 1, 1, 2, 2, 2, 3, 3, 4, 4], rng: seeded(seed) });
      expect(r.map((id) => Number(id[1]))).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 4, 4]);
      expect(new Set(r).size).toBe(10);
    }
  });
  it('falls back to the nearest difficulty when a level runs out', () => {
    const lib = [{ id: 'a', difficulty: 1 }, { id: 'b', difficulty: 2 }, { id: 'c', difficulty: 2 }, { id: 'd', difficulty: 3 }];
    const r = pickRounds(lib, 4, { plan: [1, 1, 4, 4], rng: seeded(2) });
    expect(new Set(r).size).toBe(4);
    expect(r[0]).toBe('a');
    expect(['d']).toContain(r[2]);
  });
  it('a shorter game still ends on the hardest level', () => {
    const lib = [];
    for (let d = 1; d <= 4; d++) for (let i = 0; i < 3; i++) lib.push({ id: `d${d}-${i}`, difficulty: d });
    const r = pickRounds(lib, 5, { plan: [1, 1, 1, 2, 2, 2, 3, 3, 4, 4], rng: seeded(9) });
    expect(Number(r.at(-1)[1])).toBe(4);
    expect(Number(r[0][1])).toBe(1);
  });
  it('shuffle keeps every item', () => {
    expect(shuffle([1, 2, 3, 4], seeded(5)).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('players', () => {
  it('adds, trims, and refuses blanks and duplicates (case-insensitive)', () => {
    let p = addPlayer([], '  Riya  ', { id: 'a' });
    expect(p[0]).toEqual({ id: 'a', name: 'Riya', score: 0 });
    expect(() => addPlayer(p, '   ')).toThrow();
    expect(() => addPlayer(p, 'riya')).toThrow();
    p = addPlayer(p, 'Aman', { id: 'b' });
    expect(() => addPlayer(p, 'X', { max: 2 })).toThrow();
  });
  it('renames and removes', () => {
    let p = addPlayer(addPlayer([], 'A', { id: 'a' }), 'B', { id: 'b' });
    expect(() => renamePlayer(p, 'a', 'b')).toThrow();
    p = renamePlayer(p, 'a', 'Zed');
    expect(p[0].name).toBe('Zed');
    expect(removePlayer(p, 'a').map((x) => x.id)).toEqual(['b']);
  });
});

describe('game state', () => {
  const players = [{ id: 'a', name: 'A', score: 7 }, { id: 'b', name: 'B', score: 0 }];
  const start = () => startGame(initialState(), players, ['r1', 'r2']);

  it('starts with zeroed scores', () => {
    const s = start();
    expect(s.phase).toBe('playing');
    expect(s.players.every((p) => p.score === 0)).toBe(true);
  });
  it('refuses to start without players or images', () => {
    expect(() => startGame(initialState(), [], ['r1'])).toThrow();
    expect(() => startGame(initialState(), players, [])).toThrow();
  });
  it('advances stages and stops at the last one', () => {
    let s = start();
    for (let i = 0; i < 10; i++) s = nextStage(s, 3);
    expect(s.stageIndex).toBe(2);
  });
  it('awards stage points once per round and reveals', () => {
    let s = nextStage(start(), 7); // stage 2 → 80
    s = award(s, 'b', TABLE);
    expect(s.players.find((p) => p.id === 'b').score).toBe(80);
    expect(s.revealed).toBe(true);
    const again = award(s, 'a', TABLE);
    expect(again).toBe(s);
    expect(nextStage(s, 7)).toBe(s); // no more stages after reveal
  });
  it('ignores unknown players', () => {
    const s = start();
    expect(award(s, 'zzz', TABLE)).toBe(s);
  });
  it('undo reopens the round at the same stage', () => {
    let s = nextStage(nextStage(start(), 7), 7);
    s = undoAward(award(s, 'a', TABLE));
    expect(s.players.find((p) => p.id === 'a').score).toBe(0);
    expect(s.revealed).toBe(false);
    expect(s.roundWinner).toBe(null);
    expect(s.stageIndex).toBe(2);
    expect(undoAward(s)).toBe(s); // nothing left to undo
  });
  it('undo after moving on fixes the score but keeps the current round', () => {
    let s = award(start(), 'a', TABLE);
    s = nextRound(s);
    s = undoAward(s);
    expect(s.players.find((p) => p.id === 'a').score).toBe(0);
    expect(s.roundIndex).toBe(1);
  });
  it('a round nobody guesses scores nothing', () => {
    let s = reveal(start());
    s = nextRound(s);
    expect(s.players.every((p) => p.score === 0)).toBe(true);
    expect(s.roundIndex).toBe(1);
    expect(s.revealed).toBe(false);
  });
  it('goes to the final screen after the last round and can go back', () => {
    let s = nextRound(nextRound(start()));
    expect(s.phase).toBe('final');
    expect(nextRound(s)).toBe(s);
    expect(backToGame(s).phase).toBe('playing');
  });
  it('validateState rejects junk and accepts a real state', () => {
    expect(validateState(null)).toBe(null);
    expect(validateState({ phase: 'nope' })).toBe(null);
    expect(validateState({ ...start(), roundIndex: 9 })).toBe(null);
    expect(validateState(JSON.parse(JSON.stringify(start())))).toEqual(start());
  });
});

describe('storage', () => {
  const mem = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  };
  it('round-trips and survives corrupt data and throwing storage', () => {
    const st = mem();
    expect(save('k', { a: 1 }, st)).toBe(true);
    expect(load('k', st)).toEqual({ a: 1 });
    st.setItem('k', '{broken');
    expect(load('k', st)).toBe(null);
    clear('k', st);
    expect(load('k', st)).toBe(null);
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
    expect(load('k', bad)).toBe(null);
    expect(save('k', 1, bad)).toBe(false);
    expect(() => clear('k', bad)).not.toThrow();
  });
});
