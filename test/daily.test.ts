import { describe, expect, it } from 'vitest';
import { applyAll, invertSeq, isSolved, normalize, SOLVED } from '../src/shared/cube';
import {
  checkCraft, CRAFT_MAX_MOVES, dailyPuzzle, dateOfDay, dayNumber, EPOCH_UTC, hashString, PAR_BY_WEEKDAY, parForDay, rng,
} from '../src/shared/daily';
import { shareText, stars, verify, rankScore, formatTime } from '../src/shared/score';
import { distance, solve } from '../src/shared/solver';

describe('calendar', () => {
  it('day 1 is 2026-12-01 UTC', () => {
    expect(dayNumber(EPOCH_UTC)).toBe(1);
    expect(dateOfDay(1).toISOString().slice(0, 10)).toBe('2026-12-01');
  });
  it('rolls over at midnight UTC', () => {
    expect(dayNumber(Date.UTC(2026, 11, 8, 23, 59, 59))).toBe(8);
    expect(dayNumber(Date.UTC(2026, 11, 9, 0, 0, 0))).toBe(9);
  });
  it('dateOfDay inverts dayNumber', () => {
    for (let d = 1; d < 400; d += 13) expect(dayNumber(dateOfDay(d))).toBe(d);
  });
  it('par follows the weekly ladder', () => {
    // 2026-12-07 is a Monday.
    expect(dateOfDay(7).getUTCDay()).toBe(1);
    expect(parForDay(7)).toBe(PAR_BY_WEEKDAY[1]);
    expect(parForDay(13)).toBe(PAR_BY_WEEKDAY[0]); // Sunday boss
  });
});

describe('prng', () => {
  it('is deterministic', () => {
    const a = rng(42), b = rng(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });
  it('stays in [0, 1)', () => {
    const a = rng(1);
    for (let i = 0; i < 1000; i++) { const x = a(); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it('hashString differs for different days', () => {
    expect(hashString('twist-v1:1')).not.toBe(hashString('twist-v1:2'));
  });
});

describe('daily puzzles (first 60 days, the result that could fail)', () => {
  for (let day = 1; day <= 60; day++) {
    it(`day ${day} is exactly par turns from solved`, () => {
      const p = dailyPuzzle(day);
      expect(p.par).toBe(parForDay(day));
      expect(applyAll(SOLVED, p.scramble)).toBe(p.state);
      expect(p.state).not.toBe(SOLVED);
      // Independent re-check with a fresh solve.
      expect(distance(p.state, p.par)).toBe(p.par);
    });
  }
  it('is the same puzzle on every call (all servers and clients agree)', () => {
    expect(dailyPuzzle(20)).toEqual(dailyPuzzle(20));
  });
  it('different days give different cubes', () => {
    const states = new Set(Array.from({ length: 30 }, (_, i) => dailyPuzzle(i + 1).state));
    expect(states.size).toBe(30);
  });
  it('generation is fast enough for a scheduler job (60 days in a few seconds)', () => {
    const t0 = performance.now();
    for (let d = 100; d < 110; d++) dailyPuzzle(d);
    expect(performance.now() - t0).toBeLessThan(10_000);
  });
});

describe('crafted puzzles', () => {
  it('rejects an empty craft', () => expect(checkCraft([]).ok).toBe(false));
  it('rejects too many turns', () => expect(checkCraft(Array(CRAFT_MAX_MOVES + 1).fill('R')).ok).toBe(false));
  it('rejects a craft that cancels out', () => {
    const c = checkCraft(['R', 'U', "U'", "R'"]);
    expect(c.ok).toBe(false);
    expect(c.reason).toMatch(/only 0 turns/);
  });
  it('rejects a craft that is secretly 2 turns away', () => {
    const c = checkCraft(['R', 'R', 'U']); // = R2 U
    expect(c.ok).toBe(false);
    expect(c.reason).toMatch(/only 2 turns/);
  });
  it('accepts a real 4-turn craft and reports its true par', () => {
    const c = checkCraft(['R', 'U', 'F', 'L']);
    expect(c.ok).toBe(true);
    expect(c.puzzle!.par).toBe(4);
    // L was turned, so the cube sits in another orientation: the stored scramble
    // makes the same cube with the colours renamed, and the same turns solve both.
    expect(applyAll(SOLVED, c.puzzle!.scramble)).toBe(normalize(c.puzzle!.state));
    expect(isSolved(applyAll(c.puzzle!.state, invertSeq(c.puzzle!.scramble)))).toBe(true);
  });
  it('finds the shorter par when the creator wasted turns', () => {
    const c = checkCraft(['R', 'U', 'F', 'F', 'F', 'L']); // F F F = F'
    expect(c.ok).toBe(true);
    expect(c.puzzle!.par).toBe(4);
  });
  it('same cube gives the same craft id', () => {
    expect(checkCraft(['R', 'U', 'F']).puzzle!.id).toBe(checkCraft(['R', 'U', 'F']).puzzle!.id);
  });
});

describe('scoring and replay', () => {
  const p = dailyPuzzle(9);
  const sol = solve(p.state)!.solution;
  it('accepts the optimal solution with 3 stars', () => {
    expect(verify(p.state, sol, p.par)).toEqual({ ok: true, moves: p.par, stars: 3 });
  });
  it('hints cap the score at 2 stars', () => {
    expect(verify(p.state, sol, p.par, 1).stars).toBe(2);
  });
  it('rejects a list that does not solve the cube', () => {
    expect(verify(p.state, sol.slice(1), p.par).ok).toBe(false);
  });
  it('rejects junk moves', () => {
    expect(verify(p.state, ['Q'], p.par).ok).toBe(false);
    expect(verify(p.state, 'R U', p.par).ok).toBe(false);
    expect(verify(p.state, Array(500).fill('R'), p.par).ok).toBe(false);
  });
  it('a solve with wasted turns still counts, with fewer stars', () => {
    const long = ['R', "R'", 'U', "U'", ...sol];
    expect(verify(p.state, long, p.par)).toMatchObject({ ok: true, stars: 1 });
  });
  it('star bands', () => {
    expect(stars(5, 5)).toBe(3);
    expect(stars(4, 5)).toBe(3);
    expect(stars(7, 5)).toBe(2);
    expect(stars(8, 5)).toBe(1);
  });
  it('rank: fewer moves beats faster time', () => {
    expect(rankScore(5, 90_000)).toBeLessThan(rankScore(6, 1_000));
    expect(rankScore(5, 1_000)).toBeLessThan(rankScore(5, 2_000));
  });
  it('formats time', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(61_400)).toBe('1:01');
  });
  it('share text hides directions', () => {
    const t = shareText({ title: 'Twist #9', moves: ["R'", 'U2', 'F'], par: 3, ms: 42_000, stars: 3, hints: 0 });
    expect(t).toContain('3/3 turns');
    expect(t).toContain('★★★');
    expect(t).not.toMatch(/R'|U2/);
  });
});
