import { beforeAll, describe, expect, it } from 'vitest';
import { apply, applyAll, isSolved, MOVES, SOLVE_MOVES, SOLVED, type State } from '../src/shared/cube';
import { randomCanonical, rng } from '../src/shared/daily';
import { distance, distanceTable, hint, solve } from '../src/shared/solver';

// Ground truth: a plain breadth-first search out to depth 7 (about 290,000 positions),
// written independently of the solver's table and search.
let truth: Map<State, number>;
beforeAll(() => {
  truth = new Map([[SOLVED, 0]]);
  let frontier = [SOLVED];
  for (let d = 1; d <= 7; d++) {
    const next: State[] = [];
    for (const s of frontier) for (const m of SOLVE_MOVES) {
      const n = apply(s, m);
      if (!truth.has(n)) { truth.set(n, d); next.push(n); }
    }
    frontier = next;
  }
}, 60_000);

describe('distance table', () => {
  // Known counts for the 2x2 in the half-turn metric: 1, 9, 54, 321, 1847, 9992, 50136, 227536, ...
  it('has the known position counts by depth (1, 9, 54, 321, 1847, 9992)', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    for (const d of distanceTable().values()) counts[d]!++;
    expect(counts).toEqual([1, 9, 54, 321, 1847, 9992]);
  });
  it('ground truth matches the known counts at depth 6 (50136) and 7 (227536)', () => {
    let six = 0, seven = 0;
    for (const d of truth.values()) { if (d === 6) six++; if (d === 7) seven++; }
    expect(six).toBe(50136);
    expect(seven).toBe(227536);
  });
});

describe('solver is optimal (checked against breadth-first ground truth)', () => {
  const next = rng(777);
  for (let i = 0; i < 120; i++) {
    const len = 1 + (i % 9); // scrambles of 1 to 9 turns
    it(`case ${i}: ${len}-turn scramble`, () => {
      const scr = randomCanonical(len, next);
      const s = applyAll(SOLVED, scr);
      const r = solve(s)!;
      expect(r).not.toBeNull();
      // The solution really solves it.
      expect(applyAll(s, r.solution)).toBe(SOLVED);
      expect(r.solution).toHaveLength(r.distance);
      // Never longer than the scramble that made it.
      expect(r.distance).toBeLessThanOrEqual(len);
      // Exactly optimal wherever the ground truth reaches.
      const t = truth.get(s);
      if (t !== undefined) expect(r.distance).toBe(t);
      else expect(r.distance).toBeGreaterThanOrEqual(8);
    });
  }
});

describe('solver details', () => {
  it('solved cube has distance 0', () => {
    expect(solve(SOLVED)).toMatchObject({ distance: 0, solution: [] });
  });
  it('returns null beyond maxDepth', () => {
    const far = [...truth].find(([, d]) => d === 6)![0];
    expect(solve(far, { maxDepth: 3 })).toBeNull();
    expect(solve(far)!.distance).toBe(6);
  });
  it('a single quarter turn has exactly one optimal solution', () => {
    const r = solve(apply(SOLVED, 'R'))!;
    expect(r).toMatchObject({ distance: 1, solution: ["R'"], solutions: 1, firstMoves: ["R'"] });
  });
  it('U then D\' only turns the whole cube, so it is 0 turns from solved', () => {
    expect(solve(applyAll(SOLVED, ['U', "D'"]))).toMatchObject({ distance: 0, solution: [] });
  });
  it('turns of the back, left and bottom layers are solved just as well', () => {
    const next = rng(58);
    for (let i = 0; i < 40; i++) {
      const seq = Array.from({ length: 1 + (i % 9) }, () => MOVES[Math.floor(next() * 18)]!);
      const s = applyAll(SOLVED, seq);
      const r = solve(s)!;
      expect(isSolved(applyAll(s, r.solution))).toBe(true);
      expect(r.distance).toBeLessThanOrEqual(seq.length);
    }
  });
  it('never needs more than 11 turns', () => {
    const next = rng(59);
    for (let i = 0; i < 25; i++) {
      const s = applyAll(SOLVED, Array.from({ length: 40 }, () => MOVES[Math.floor(next() * 18)]!));
      const r = solve(s, { countCap: 1 })!;
      expect(r.distance).toBeLessThanOrEqual(11);
      expect(isSolved(applyAll(s, r.solution))).toBe(true);
    }
  });
  it('every reported first move really starts an optimal solution', () => {
    const next = rng(55);
    for (let i = 0; i < 10; i++) {
      const s = applyAll(SOLVED, randomCanonical(4, next));
      const r = solve(s)!;
      for (const m of r.firstMoves) expect(distance(apply(s, m))).toBe(r.distance - 1);
    }
  });
  it('no other first move starts an optimal solution', () => {
    const next = rng(56);
    for (let i = 0; i < 5; i++) {
      const s = applyAll(SOLVED, randomCanonical(4, next));
      const r = solve(s)!;
      for (const m of SOLVE_MOVES) {
        if (r.firstMoves.includes(m)) continue;
        expect(distance(apply(s, m))).toBeGreaterThanOrEqual(r.distance);
      }
    }
  });
  it('hint returns a move that brings the cube one closer', () => {
    const next = rng(57);
    for (let i = 0; i < 10; i++) {
      const s = applyAll(SOLVED, randomCanonical(5, next));
      const d = distance(s)!;
      const m = hint(s)!;
      expect(distance(apply(s, m))).toBe(d - 1);
    }
  });
  it('hint on a solved cube is null', () => expect(hint(SOLVED)).toBeNull());
  it('solves a 7-turn scramble in under 2 seconds', () => {
    const s = applyAll(SOLVED, ['R', 'U', 'F2', "L'", 'D', 'B2', "R'"]);
    const t0 = performance.now();
    const r = solve(s)!;
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(isSolved(applyAll(s, r.solution))).toBe(true);
  });
});
