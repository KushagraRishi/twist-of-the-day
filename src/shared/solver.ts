// Optimal solver for the 2x2 cube.
// 1. A table of every position within 5 turns of solved, with its exact distance
//    (12,224 positions, half-turn metric), built once by breadth-first search.
// 2. IDA* search that uses the table as its heuristic: a position in the table has
//    its exact distance; a position not in it is at least 6 turns away.
// Searches turn only the U, R and F layers (see SOLVE_MOVES), which is enough to
// reach every position. No 2x2 position is more than 11 turns from solved, so the
// solver can always answer.

import { apply, moveFace, normalize, SOLVE_MOVES, SOLVED, type Move, type State } from './cube';

export const TABLE_DEPTH = 5;
export const MAX_DISTANCE = 11; // "God's number" for the 2x2 in the half-turn metric

let table: Map<State, number> | null = null;

export function distanceTable(): Map<State, number> {
  if (table) return table;
  const t = new Map<State, number>([[SOLVED, 0]]);
  let frontier: State[] = [SOLVED];
  for (let d = 1; d <= TABLE_DEPTH; d++) {
    const next: State[] = [];
    for (const s of frontier) {
      for (const m of SOLVE_MOVES) {
        const n = apply(s, m);
        if (!t.has(n)) {
          t.set(n, d);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  table = t;
  return t;
}

/** Lower bound on the distance to solved (exact when within TABLE_DEPTH). */
export function heuristic(s: State): number {
  return distanceTable().get(normalize(s)) ?? TABLE_DEPTH + 1;
}

export interface SolveResult {
  distance: number; // optimal number of turns (half-turn metric)
  solution: Move[]; // one optimal solution
  solutions: number; // number of optimal canonical solutions (capped at countCap)
  firstMoves: Move[]; // every move that starts some optimal solution
  nodes: number; // positions visited (for tests and logging)
}

export interface SolveOptions {
  maxDepth?: number;
  countCap?: number;
}

/**
 * Find the optimal distance and all optimal canonical solutions.
 * Returns null if the position is further than maxDepth.
 */
export function solve(startRaw: State, opts: SolveOptions = {}): SolveResult | null {
  const start = normalize(startRaw); // same turns solve it; see normalize()
  const maxDepth = opts.maxDepth ?? MAX_DISTANCE;
  const countCap = opts.countCap ?? 10_000;
  const t = distanceTable();
  let nodes = 0;

  for (let bound = heuristic(start); bound <= maxDepth; bound++) {
    const path: Move[] = [];
    const found: Move[][] = [];
    const first = new Set<Move>();

    const dfs = (s: State, g: number, prev: Move | null): void => {
      nodes++;
      const h = t.get(s) ?? TABLE_DEPTH + 1;
      if (g + h > bound) return;
      if (h === 0) {
        if (g === bound) {
          if (found.length < countCap) found.push([...path]);
          first.add(path[0]!);
        }
        return;
      }
      for (const m of SOLVE_MOVES) {
        if (prev !== null && moveFace(prev) === moveFace(m)) continue;
        path.push(m);
        dfs(apply(s, m), g + 1, m);
        path.pop();
        if (found.length >= countCap) return;
      }
    };

    if (bound === 0) {
      if (start === SOLVED) return { distance: 0, solution: [], solutions: 1, firstMoves: [], nodes: 1 };
      continue;
    }
    dfs(start, 0, null);
    if (found.length > 0) {
      return {
        distance: bound,
        solution: found[0]!,
        solutions: found.length,
        firstMoves: SOLVE_MOVES.filter((m) => first.has(m)),
        nodes,
      };
    }
  }
  return null;
}

/** Optimal distance only (cheaper: stops at the first solution). */
export function distance(start: State, maxDepth = MAX_DISTANCE): number | null {
  const r = solve(start, { maxDepth, countCap: 1 });
  return r ? r.distance : null;
}

/** One move that keeps the player on an optimal path (for hints), or null if solved / too far. */
export function hint(s: State, maxDepth = MAX_DISTANCE): Move | null {
  const r = solve(s, { maxDepth, countCap: 1 });
  return r && r.solution.length ? r.solution[0]! : null;
}
