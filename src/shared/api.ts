// Shapes of the messages between the game (client) and the Devvit server.

import type { Move, State } from './cube';

export interface PuzzleInfo {
  id: string;
  kind: 'daily' | 'craft';
  title: string; // "Twist #7"
  subtitle: string; // "Monday · par 3" or "by u/name · par 5"
  day: number | null;
  par: number;
  state: State;
  solutions: number;
  author: string | null;
}

export interface Crowd {
  players: number;
  perfect: number; // players who matched par without hints
  dist: Record<string, number>; // moves -> players
  firstFaces: Record<string, number>; // face letter of first turn -> players
}

export interface MyRecord {
  played: number;
  streak: number;
  bestStreak: number;
  result: { moves: number; ms: number; stars: number; hints: number } | null; // today's result on this puzzle
}

export interface LeaderRow {
  name: string;
  moves: number;
  ms: number;
}

export interface CraftLink {
  postId: string;
  url: string;
  author: string;
  par: number;
  players: number;
}

export interface InitResponse {
  username: string | null;
  puzzle: PuzzleInfo;
  me: MyRecord;
  crowd: Crowd;
  top: LeaderRow[];
  crafts: CraftLink[]; // newest community twists (not this post)
  preview?: boolean; // true when running outside Reddit (local preview)
}

export interface SubmitRequest {
  moves: Move[];
  ms: number;
  hints: number;
}

export interface SubmitResponse {
  ok: boolean;
  reason?: string;
  stars: number;
  moves: number;
  rank: number | null; // 1-based place among players of this puzzle (first, hint-free finish only)
  practice?: boolean; // true when this was a replay: only the first finish counts
  me: MyRecord;
  crowd: Crowd;
  top: LeaderRow[];
}

export interface ShareRequest {
  text: string;
}
export interface ShareResponse {
  ok: boolean;
  reason?: string;
}

export interface CraftRequest {
  moves: Move[];
}
export interface CraftResponse {
  ok: boolean;
  reason?: string;
  par?: number;
  solutions?: number;
  postUrl?: string;
}
