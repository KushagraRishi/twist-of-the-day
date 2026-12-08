// Server game logic, written against a tiny storage interface so it can be unit
// tested without Reddit. index.ts plugs in Devvit's Redis and Reddit clients.

import type { CraftLink, Crowd, InitResponse, LeaderRow, MyRecord, PuzzleInfo, SubmitRequest, SubmitResponse } from '../shared/api';
import { isMove, moveFace, type Move } from '../shared/cube';
import { checkCraft, dailyPuzzle, dateOfDay, dayNumber, WEEKDAY_NAMES, type Puzzle } from '../shared/daily';
import { rankScore, verify } from '../shared/score';

export interface KV {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  incrBy(key: string, by: number): Promise<number>;
  hIncrBy(key: string, field: string, by: number): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  zAdd(key: string, member: string, score: number): Promise<void>;
  zTop(key: string, n: number): Promise<{ member: string; score: number }[]>;
  zRank(key: string, member: string): Promise<number | undefined>;
}

/** What a post carries (Devvit postData). */
export type PostData =
  | { kind: 'daily'; day: number }
  | { kind: 'craft'; moves: Move[]; author: string; day: number };

export function puzzleFor(data: PostData): Puzzle {
  if (data.kind === 'daily') return dailyPuzzle(data.day);
  const c = checkCraft(data.moves);
  if (!c.ok || !c.puzzle) throw new Error(`bad craft: ${c.reason}`);
  return c.puzzle;
}

export function infoFor(data: PostData, p: Puzzle): PuzzleInfo {
  if (data.kind === 'daily') {
    return {
      id: p.id, kind: 'daily', title: `Twist #${data.day}`,
      subtitle: `${WEEKDAY_NAMES[dateOfDay(data.day).getUTCDay()]} · par ${p.par}`,
      day: data.day, par: p.par, state: p.state, solutions: p.solutions, author: null,
    };
  }
  return {
    id: p.id, kind: 'craft', title: `u/${data.author}’s twist`, subtitle: `community twist · par ${p.par}`,
    day: null, par: p.par, state: p.state, solutions: p.solutions, author: data.author,
  };
}

export function dailyTitle(day: number): string {
  const p = dailyPuzzle(day);
  return `Twist #${day} · ${WEEKDAY_NAMES[dateOfDay(day).getUTCDay()]} · ${p.par} turns from solved. Can you find them?`;
}

const K = {
  done: (pid: string, uid: string) => `done:${pid}:${uid}`,
  lb: (pid: string) => `lb:${pid}`,
  crowd: (pid: string) => `crowd:${pid}`,
  user: (uid: string) => `user:${uid}`,
};

export async function crowdOf(kv: KV, pid: string): Promise<Crowd> {
  const raw = await kv.hGetAll(K.crowd(pid));
  const c: Crowd = { players: Number(raw.players ?? 0), perfect: Number(raw.perfect ?? 0), dist: {}, firstFaces: {} };
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith('d:')) c.dist[k.slice(2)] = Number(v);
    if (k.startsWith('f:')) c.firstFaces[k.slice(2)] = Number(v);
  }
  return c;
}

export async function topOf(kv: KV, pid: string): Promise<LeaderRow[]> {
  const rows = await kv.zTop(K.lb(pid), 5);
  return rows.map((r) => ({ name: r.member, moves: Math.floor(r.score / 10_000_000), ms: r.score % 10_000_000 }));
}

export async function meOf(kv: KV, uid: string | null, pid: string): Promise<MyRecord> {
  if (!uid) return { played: 0, streak: 0, bestStreak: 0, result: null };
  const u = await kv.hGetAll(K.user(uid));
  const done = await kv.get(K.done(pid, uid));
  const today = dayNumber();
  const last = Number(u.lastDay ?? 0);
  // A streak survives until the end of the day after the last daily solve.
  const streak = last >= today - 1 ? Number(u.streak ?? 0) : 0;
  return {
    played: Number(u.played ?? 0), streak, bestStreak: Number(u.bestStreak ?? 0),
    result: done ? JSON.parse(done) : null,
  };
}

/** Remember a new community twist so other posts can link to it. */
export async function addCraftLink(kv: KV, link: Omit<CraftLink, 'players'> & { puzzleId: string }, now = Date.now()) {
  await kv.zAdd('crafts', JSON.stringify(link), -now); // newest first
}

export async function craftLinks(kv: KV, exceptPostId: string | null, n = 4): Promise<CraftLink[]> {
  const rows = await kv.zTop('crafts', n + 1);
  const out: CraftLink[] = [];
  for (const r of rows) {
    const l = JSON.parse(r.member) as Omit<CraftLink, 'players'> & { puzzleId: string };
    if (l.postId === exceptPostId) continue;
    const c = await kv.hGetAll(K.crowd(l.puzzleId));
    out.push({ postId: l.postId, url: l.url, author: l.author, par: l.par, players: Number(c.players ?? 0) });
    if (out.length >= n) break;
  }
  return out;
}

export async function init(
  kv: KV, data: PostData, uid: string | null, username: string | null, postId: string | null = null,
): Promise<InitResponse> {
  const p = puzzleFor(data);
  const [me, crowd, top, crafts] = await Promise.all([
    meOf(kv, uid, p.id), crowdOf(kv, p.id), topOf(kv, p.id), craftLinks(kv, postId),
  ]);
  return { username, puzzle: infoFor(data, p), me, crowd, top, crafts };
}

/**
 * Score a finished game. The server replays the moves on its own copy of the cube,
 * so a client cannot claim a solve or a move count it did not make. Only the first
 * finish on a puzzle counts for the crowd stats, leaderboard and streak.
 */
export async function submit(
  kv: KV, data: PostData, uid: string | null, username: string | null, req: SubmitRequest,
): Promise<SubmitResponse> {
  const p = puzzleFor(data);
  const hints = Math.max(0, Math.min(99, Math.floor(Number(req.hints) || 0)));
  const ms = Math.max(0, Math.min(86_400_000, Math.floor(Number(req.ms) || 0)));
  const v = verify(p.state, req.moves, p.par, hints);
  const empty = async (reason: string): Promise<SubmitResponse> => ({
    ok: false, reason, stars: 0, moves: 0, rank: null,
    me: await meOf(kv, uid, p.id), crowd: await crowdOf(kv, p.id), top: await topOf(kv, p.id),
  });
  if (!v.ok) return empty(v.reason ?? 'not solved');
  if (!uid || !username) {
    return { ok: true, stars: v.stars, moves: v.moves, rank: null, me: await meOf(kv, null, p.id), crowd: await crowdOf(kv, p.id), top: await topOf(kv, p.id) };
  }

  const first = !(await kv.get(K.done(p.id, uid)));
  if (first) {
    await kv.set(K.done(p.id, uid), JSON.stringify({ moves: v.moves, ms, stars: v.stars, hints }));
    await kv.hIncrBy(K.crowd(p.id), 'players', 1);
    if (v.stars === 3) await kv.hIncrBy(K.crowd(p.id), 'perfect', 1);
    await kv.hIncrBy(K.crowd(p.id), `d:${v.moves}`, 1);
    const firstMove = (req.moves as Move[])[0];
    if (firstMove && isMove(firstMove)) await kv.hIncrBy(K.crowd(p.id), `f:${moveFace(firstMove)}`, 1);
    if (!hints) await kv.zAdd(K.lb(p.id), username, rankScore(v.moves, ms));

    await kv.hIncrBy(K.user(uid), 'played', 1);
    if (data.kind === 'daily') {
      const u = await kv.hGetAll(K.user(uid));
      const last = Number(u.lastDay ?? 0);
      if (data.day > last) {
        const streak = last === data.day - 1 ? Number(u.streak ?? 0) + 1 : 1;
        await kv.hIncrBy(K.user(uid), 'streak', streak - Number(u.streak ?? 0));
        await kv.hIncrBy(K.user(uid), 'lastDay', data.day - last);
        if (streak > Number(u.bestStreak ?? 0)) await kv.hIncrBy(K.user(uid), 'bestStreak', streak - Number(u.bestStreak ?? 0));
      }
    }
  }
  // A replay is practice: it never shows a rank, because the rank belongs to the first finish.
  const rank = hints || !first ? null : await kv.zRank(K.lb(p.id), username);
  return {
    ok: true, stars: v.stars, moves: v.moves, rank: rank === undefined || rank === null ? null : rank + 1, practice: !first,
    me: await meOf(kv, uid, p.id), crowd: await crowdOf(kv, p.id), top: await topOf(kv, p.id),
  };
}

export const CRAFTS_PER_DAY = 3;

export async function craftAllowed(kv: KV, uid: string): Promise<boolean> {
  const n = await kv.incrBy(`crafts:${uid}:${dayNumber()}`, 1);
  return n <= CRAFTS_PER_DAY;
}

/** Keep shared text short and on-topic: only our own share format is accepted. */
export function cleanShare(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  if (t.length === 0 || t.length > 200) return null;
  if (!/^(Twist #\d+|u\/[\w-]+’s twist) [★☆]{3}\n\d+\/\d+ turns · \d+:\d{2}( · \d+ hints?)?\n[⬜🟨🟩🟦🟥🟧…]*$/u.test(t)) return null;
  return t;
}
