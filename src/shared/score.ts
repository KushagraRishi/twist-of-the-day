// Scoring and replay checks. The server never trusts the client's move count:
// it replays the submitted turns on the puzzle and scores what actually happened.

import { applyAll, isMove, isSolved, moveFace, type Move, type State } from './cube';

export const MAX_SUBMIT_MOVES = 400;

export interface Verdict {
  ok: boolean;
  reason?: string;
  moves: number;
  stars: 0 | 1 | 2 | 3;
}

/** 3 stars: par. 2 stars: within 2 of par. 1 star: solved. Hints cap the score at 2 stars. */
export function stars(moves: number, par: number, hintsUsed = 0): 1 | 2 | 3 {
  const raw = moves <= par ? 3 : moves <= par + 2 ? 2 : 1;
  return (hintsUsed > 0 ? Math.min(raw, 2) : raw) as 1 | 2 | 3;
}

export function verify(start: State, moves: unknown, par: number, hintsUsed = 0): Verdict {
  if (!Array.isArray(moves)) return { ok: false, reason: 'moves must be a list', moves: 0, stars: 0 };
  if (moves.length > MAX_SUBMIT_MOVES) return { ok: false, reason: 'too many moves', moves: 0, stars: 0 };
  if (!moves.every(isMove)) return { ok: false, reason: 'unknown move', moves: 0, stars: 0 };
  const end = applyAll(start, moves as Move[]);
  if (!isSolved(end)) return { ok: false, reason: 'cube is not solved', moves: moves.length, stars: 0 };
  return { ok: true, moves: moves.length, stars: stars(moves.length, par, hintsUsed) };
}

/** Leaderboard score: fewer moves first, then faster. Lower is better. */
export function rankScore(moves: number, ms: number): number {
  return moves * 10_000_000 + Math.min(Math.max(0, Math.round(ms)), 9_999_999);
}

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const FACE_EMOJI: Record<string, string> = { U: '⬜', D: '🟨', F: '🟩', B: '🟦', R: '🟥', L: '🟧' };

/** Spoiler-free share line: shows which faces were turned, never which way. */
export function shareText(opts: { title: string; moves: Move[]; par: number; ms: number; stars: number; hints: number }): string {
  const trail = opts.moves.slice(0, 12).map((m) => FACE_EMOJI[moveFace(m)]).join('') + (opts.moves.length > 12 ? '…' : '');
  const starLine = '★'.repeat(opts.stars) + '☆'.repeat(3 - opts.stars);
  const hint = opts.hints ? ` · ${opts.hints} hint${opts.hints > 1 ? 's' : ''}` : '';
  return `${opts.title} ${starLine}\n${opts.moves.length}/${opts.par} turns · ${formatTime(opts.ms)}${hint}\n${trail}`;
}
