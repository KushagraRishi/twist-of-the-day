import { beforeAll, describe, expect, it } from 'vitest';
import { apply, applyAll, MOVES, SOLVED, type State } from '../src/shared/cube';
import { randomCanonical, rng } from '../src/shared/daily';
import { distance, distanceTable, hint, solve } from '../src/shared/solver';

// Ground truth: a plain breadth-first search out to depth 5 (about 620,000 positions),
// written independently of the solver's table and search.
let truth: Map<State, number>;
beforeAll(() => {
  truth = new Map([[SOLVED, 0]]);
  let frontier = [SOLVED];
  for (let d = 1; d <= 5; d++) {
    const next: State[] = [];
    for (const s of frontier) for (const m of MOVES) {
      const n = apply(s, m);
      if (!truth.has(n)) { truth.set(n, d); next.push(n); }
    }
    frontier = next;
  }
}, 60_000);

describe('distance table', () => {
  it('has the known position counts by depth (half-turn metric: 1, 18, 243, 3240, 43239)', () => {
    const counts = [0, 0, 0, 0, 0];
    for (const d of distanceTable().values()) counts[d]!++;
    expect(counts).toEqual([1, 18, 243, 3240, 43239]);
  });
  it('depth 5 ground truth matches the known count 574908', () => {
    let n = 0;
    for (const d of truth.values()) if (d === 5) n++;
    expect(n).toBe(574908);
  });
});

describe('solver is optimal (checked against breadth-first ground truth)', () => {
  const next = rng(777);
  for (let i = 0; i < 120; i++) {
    const len = 1 + (i % 7); // scrambles of 1 to 7 turns
    it(`case ${i}: ${len}-turn scramble`, () => {
      const scr = randomCanonical(len, next);
      const s = applyAll(SOLVED, scr);
      const r = solve(s, { maxDepth: 9 })!;
      expect(r).not.toBeNull();
      // The solution really solves it.
      expect(applyAll(s, r.solution)).toBe(SOLVED);
      expect(r.solution).toHaveLength(r.distance);
      // Never longer than the scramble that made it.
      expect(r.distance).toBeLessThanOrEqual(len);
      // Exactly optimal wherever the ground truth reaches.
      const t = truth.get(s);
      if (t !== undefined) expect(r.distance).toBe(t);
      else expect(r.distance).toBeGreaterThanOrEqual(6);
    });
  }
});

describe('solver details', () => {
  it('solved cube has distance 0', () => {
    expect(solve(SOLVED)).toMatchObject({ distance: 0, solution: [] });
  });
  it('returns null beyond maxDepth', () => {
    const s = applyAll(SOLVED, ['R', 'U', 'F', 'L', 'D', 'B']);
    expect(solve(s, { maxDepth: 3 })).toBeNull();
  });
  it('a single quarter turn has exactly one optimal solution', () => {
    const r = solve(apply(SOLVED, 'R'))!;
    expect(r).toMatchObject({ distance: 1, solution: ["R'"], solutions: 1, firstMoves: ["R'"] });
  });
  it('commuting turns give two optimal orderings collapsed by canonical order', () => {
    // U D' can be undone as D U' or U' D; canonical order keeps U-before-D only.
    const r = solve(applyAll(SOLVED, ['U', "D'"]))!;
    expect(r.distance).toBe(2);
    expect(r.solutions).toBe(1);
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
      for (const m of MOVES) {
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
    const r = solve(s, { maxDepth: 8 })!;
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(applyAll(s, r.solution)).toBe(SOLVED);
  });
});
