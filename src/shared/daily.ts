// The daily puzzle: the date picks a seed, the seed picks a scramble, and the
// solver proves the scramble is exactly `par` turns from solved before it is used.

import { apply, canFollow, invertSeq, SOLVE_MOVES, SOLVED, type Move, type State } from './cube';
import { solve } from './solver';

export const EPOCH_UTC = Date.UTC(2026, 11, 1); // puzzle #1 = 2026-12-01
const DAY_MS = 86_400_000;

/** Puzzle number for a moment in time (UTC days since the epoch, starting at 1). */
export function dayNumber(at: Date | number = Date.now()): number {
  const t = typeof at === 'number' ? at : at.getTime();
  return Math.floor((t - EPOCH_UTC) / DAY_MS) + 1;
}

export function dateOfDay(day: number): Date {
  return new Date(EPOCH_UTC + (day - 1) * DAY_MS);
}

/** Difficulty ladder through the week: easy Monday, boss Sunday. Index = UTC weekday (0 = Sunday). */
export const PAR_BY_WEEKDAY = [6, 3, 3, 4, 4, 5, 5] as const;
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function parForDay(day: number): number {
  return PAR_BY_WEEKDAY[dateOfDay(day).getUTCDay()]!;
}

/** mulberry32: small, fast, deterministic PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function randomCanonical(len: number, next: () => number): Move[] {
  const out: Move[] = [];
  let prev: Move | null = null;
  while (out.length < len) {
    const m = SOLVE_MOVES[Math.floor(next() * SOLVE_MOVES.length)]!;
    if (!canFollow(prev, m)) continue;
    out.push(m);
    prev = m;
  }
  return out;
}

export interface Puzzle {
  id: string; // "daily-12" or "craft-<hash>"
  day: number | null;
  par: number; // proven optimal distance
  scramble: Move[]; // turns that make this puzzle from a solved cube (for a craft: an equally hard recolouring of it)
  state: State;
  solutions: number; // number of optimal canonical solutions
  attempts: number; // scrambles tried before one was exactly `par` turns away
}

/**
 * Build the puzzle for a day. Deterministic: every server and every client gets the
 * same cube. Retries until the solver confirms the optimal distance equals par, so a
 * "solve in 5" puzzle cannot secretly be solvable in 3. Among candidates it prefers
 * ones with few optimal solutions on harder days (a cleaner "aha").
 */
export function dailyPuzzle(day: number, salt = 'twist-2x2'): Puzzle {
  const par = parForDay(day);
  const next = rng(hashString(`${salt}:${day}`));
  let attempts = 0;
  for (;;) {
    attempts++;
    const scramble = randomCanonical(par, next);
    const state = scramble.reduce(apply, SOLVED);
    const r = solve(state, { maxDepth: par, countCap: 64 });
    if (!r || r.distance !== par) continue;
    // Prefer puzzles that are not trivially solvable many ways; accept after a few tries.
    if (par >= 4 && r.solutions > 8 && attempts < 12) continue;
    return { id: `daily-${day}`, day, par, scramble, state, solutions: r.solutions, attempts };
  }
}

/** Validate a player-crafted twist: the moves they made from solved. */
export interface CraftCheck {
  ok: boolean;
  reason?: string;
  puzzle?: Puzzle;
}

export const CRAFT_MIN_PAR = 3;
export const CRAFT_MAX_MOVES = 9;

export function checkCraft(moves: readonly Move[]): CraftCheck {
  if (moves.length === 0) return { ok: false, reason: 'Make a few turns first.' };
  if (moves.length > CRAFT_MAX_MOVES) return { ok: false, reason: `Use at most ${CRAFT_MAX_MOVES} turns.` };
  const state = moves.reduce(apply, SOLVED);
  const r = solve(state, { countCap: 64 });
  if (!r) return { ok: false, reason: 'Too far from solved to check.' };
  if (r.distance < CRAFT_MIN_PAR) {
    return { ok: false, reason: `That cube is only ${r.distance} turn${r.distance === 1 ? '' : 's'} from solved. Make it at least ${CRAFT_MIN_PAR}.` };
  }
  const scramble = invertSeq(r.solution);
  return {
    ok: true,
    puzzle: {
      id: `craft-${hashString(state).toString(36)}`,
      day: null,
      par: r.distance,
      scramble,
      state,
      solutions: r.solutions,
      attempts: 1,
    },
  };
}
