import { describe, expect, it } from 'vitest';
import { applyAll, SOLVED } from '../src/shared/cube';
import { dailyPuzzle, dayNumber } from '../src/shared/daily';
import { shareText } from '../src/shared/score';
import { solve } from '../src/shared/solver';
import { cleanShare, craftAllowed, CRAFTS_PER_DAY, dailyTitle, infoFor, init, puzzleFor, submit, type KV, type PostData } from '../src/server/logic';

/** In-memory stand-in for Devvit Redis. */
function memKV(): KV {
  const s = new Map<string, string>();
  const h = new Map<string, Map<string, string>>();
  const z = new Map<string, Map<string, number>>();
  return {
    async get(k) { return s.get(k); },
    async set(k, v) { s.set(k, v); },
    async incrBy(k, by) { const n = Number(s.get(k) ?? 0) + by; s.set(k, String(n)); return n; },
    async hIncrBy(k, f, by) { const m = h.get(k) ?? new Map(); h.set(k, m); const n = Number(m.get(f) ?? 0) + by; m.set(f, String(n)); return n; },
    async hGetAll(k) { return Object.fromEntries(h.get(k) ?? []); },
    async zAdd(k, mem, score) { const m = z.get(k) ?? new Map(); z.set(k, m); m.set(mem, score); },
    async zTop(k, n) { return [...(z.get(k) ?? [])].sort((a, b) => a[1] - b[1]).slice(0, n).map(([member, score]) => ({ member, score })); },
    async zRank(k, mem) { const arr = [...(z.get(k) ?? [])].sort((a, b) => a[1] - b[1]); const i = arr.findIndex(([m]) => m === mem); return i < 0 ? undefined : i; },
  };
}

const today = dayNumber();
const daily: PostData = { kind: 'daily', day: today };
const best = () => solve(dailyPuzzle(today).state)!.solution;

describe('server: init', () => {
  it('returns the day’s puzzle and empty stats for a new player', async () => {
    const r = await init(memKV(), daily, 't2_a', 'alice');
    expect(r.puzzle.title).toBe(`Twist #${today}`);
    expect(r.puzzle.state).toBe(dailyPuzzle(today).state);
    expect(r.me).toMatchObject({ played: 0, streak: 0, result: null });
    expect(r.crowd.players).toBe(0);
  });
  it('works for logged-out viewers', async () => {
    const r = await init(memKV(), daily, null, null);
    expect(r.username).toBeNull();
    expect(r.me.played).toBe(0);
  });
  it('daily title names the par', () => {
    expect(dailyTitle(today)).toContain(`${dailyPuzzle(today).par} turns from solved`);
  });
});

describe('server: submit', () => {
  it('scores a perfect solve, ranks it, and starts a streak', async () => {
    const kv = memKV();
    const r = await submit(kv, daily, 't2_a', 'alice', { moves: best(), ms: 30_000, hints: 0 });
    expect(r).toMatchObject({ ok: true, stars: 3, rank: 1 });
    expect(r.me.streak).toBe(1);
    expect(r.crowd).toMatchObject({ players: 1, perfect: 1 });
    expect(r.top[0]).toMatchObject({ name: 'alice', moves: dailyPuzzle(today).par, ms: 30_000 });
  });
  it('rejects a fake solve', async () => {
    const r = await submit(memKV(), daily, 't2_a', 'alice', { moves: ['R'], ms: 1, hints: 0 });
    expect(r.ok).toBe(false);
    expect(r.crowd.players).toBe(0);
  });
  it('rejects junk input without crashing', async () => {
    for (const moves of [null, 'R U', [1, 2], Array(999).fill('R')]) {
      const r = await submit(memKV(), daily, 't2_a', 'alice', { moves: moves as never, ms: 1, hints: 0 });
      expect(r.ok).toBe(false);
    }
  });
  it('only the first finish counts for crowd stats and the leaderboard', async () => {
    const kv = memKV();
    const first = await submit(kv, daily, 't2_a', 'alice', { moves: ['R', "R'", ...best()], ms: 50_000, hints: 0 });
    expect(first.practice).toBe(false);
    expect(first.rank).toBe(1);
    const again = await submit(kv, daily, 't2_a', 'alice', { moves: best(), ms: 10_000, hints: 0 });
    expect(again.practice).toBe(true);
    expect(again.rank).toBeNull(); // a replay never shows the first finish's rank next to its own moves
    expect(again.crowd.players).toBe(1);
    expect(again.me.result!.moves).toBe(best().length + 2);
    expect(again.me.played).toBe(1);
  });
  it('hinted solves are counted in stats but kept off the leaderboard', async () => {
    const kv = memKV();
    const r = await submit(kv, daily, 't2_a', 'alice', { moves: best(), ms: 9_000, hints: 2 });
    expect(r).toMatchObject({ ok: true, stars: 2, rank: null });
    expect(r.top).toHaveLength(0);
    expect(r.crowd.players).toBe(1);
    expect(r.crowd.perfect).toBe(0);
  });
  it('ranks fewer moves above faster times', async () => {
    const kv = memKV();
    await submit(kv, daily, 't2_a', 'alice', { moves: ['R', "R'", ...best()], ms: 5_000, hints: 0 });
    await submit(kv, daily, 't2_b', 'bob', { moves: best(), ms: 90_000, hints: 0 });
    const r = await init(kv, daily, 't2_c', 'carol');
    expect(r.top.map((x) => x.name)).toEqual(['bob', 'alice']);
  });
  it('records first-face crowd stats', async () => {
    const kv = memKV();
    const r = await submit(kv, daily, 't2_a', 'alice', { moves: best(), ms: 1000, hints: 0 });
    expect(r.crowd.firstFaces[best()[0]![0]!]).toBe(1);
  });
  it('streak grows on consecutive days and resets after a gap', async () => {
    const kv = memKV();
    const solveDay = (d: number) => submit(kv, { kind: 'daily', day: d }, 't2_a', 'alice', { moves: solve(dailyPuzzle(d).state)!.solution, ms: 1000, hints: 0 });
    await solveDay(today - 2);
    await solveDay(today - 1);
    const r = await solveDay(today);
    expect(r.me.streak).toBe(3);
    expect(r.me.bestStreak).toBe(3);
    const kv2 = memKV();
    await submit(kv2, { kind: 'daily', day: today - 3 }, 't2_a', 'a', { moves: solve(dailyPuzzle(today - 3).state)!.solution, ms: 1, hints: 0 });
    const r2 = await submit(kv2, daily, 't2_a', 'a', { moves: best(), ms: 1, hints: 0 });
    expect(r2.me.streak).toBe(1);
    expect(r2.me.bestStreak).toBe(1);
  });
  it('logged-out solves are scored but not stored', async () => {
    const kv = memKV();
    const r = await submit(kv, daily, null, null, { moves: best(), ms: 1000, hints: 0 });
    expect(r).toMatchObject({ ok: true, stars: 3, rank: null });
    expect((await init(kv, daily, null, null)).crowd.players).toBe(0);
  });
  it('clamps silly timer values', async () => {
    const r = await submit(memKV(), daily, 't2_a', 'alice', { moves: best(), ms: -5 as never, hints: 0 });
    expect(r.top[0]!.ms).toBe(0);
  });
});

describe('server: crafted posts', () => {
  const craft: PostData = { kind: 'craft', moves: ['R', 'U', 'F', 'L'], author: 'dana', day: today };
  it('rebuilds the crafted cube from its moves', () => {
    const p = puzzleFor(craft);
    expect(p.state).toBe(applyAll(SOLVED, ['R', 'U', 'F', 'L']));
    expect(infoFor(craft, p)).toMatchObject({ kind: 'craft', author: 'dana', par: 4 });
  });
  it('crafted puzzles keep their own leaderboard', async () => {
    const kv = memKV();
    const p = puzzleFor(craft);
    const r = await submit(kv, craft, 't2_a', 'alice', { moves: solve(p.state)!.solution, ms: 1000, hints: 0 });
    expect(r).toMatchObject({ ok: true, stars: 3, rank: 1 });
    expect((await init(kv, daily, 't2_a', 'alice')).crowd.players).toBe(0);
  });
  it('crafted solves do not change the daily streak', async () => {
    const kv = memKV();
    const p = puzzleFor(craft);
    const r = await submit(kv, craft, 't2_a', 'alice', { moves: solve(p.state)!.solution, ms: 1000, hints: 0 });
    expect(r.me.streak).toBe(0);
  });
  it('refuses a bad craft', () => {
    expect(() => puzzleFor({ kind: 'craft', moves: ['R', "R'"], author: 'x', day: today })).toThrow();
  });
  it('limits crafts per player per day', async () => {
    const kv = memKV();
    for (let i = 0; i < CRAFTS_PER_DAY; i++) expect(await craftAllowed(kv, 't2_a')).toBe(true);
    expect(await craftAllowed(kv, 't2_a')).toBe(false);
    expect(await craftAllowed(kv, 't2_b')).toBe(true);
  });
});

describe('server: share text filter', () => {
  it('accepts the game’s own share text', () => {
    const t = shareText({ title: 'Twist #8', moves: ['R', 'U2', "F'"], par: 3, ms: 41_000, stars: 3, hints: 0 });
    expect(cleanShare(t)).toBe(t);
  });
  it('accepts hinted and long shares', () => {
    const t = shareText({ title: 'Twist #12', moves: Array(14).fill('R'), par: 5, ms: 125_000, stars: 1, hints: 2 });
    expect(cleanShare(t)).toBe(t);
  });
  it('accepts crafted-twist shares', () => {
    const t = shareText({ title: 'u/dana’s twist', moves: ['R'], par: 4, ms: 1000, stars: 1, hints: 1 });
    expect(cleanShare(t)).toBe(t);
  });
  it('rejects anything else', () => {
    for (const bad of ['hello', '', null, 42, 'Twist #8 ★★★\nbuy my stuff', 'x'.repeat(500)]) expect(cleanShare(bad)).toBeNull();
  });
});

describe('server: community twist links', () => {
  it('lists newest twists first, skips the current post, and counts players', async () => {
    const { addCraftLink, craftLinks } = await import('../src/server/logic');
    const kv = memKV();
    await addCraftLink(kv, { postId: 'a', url: 'u/a', author: 'ann', par: 4, puzzleId: 'craft-a' }, 1000);
    await addCraftLink(kv, { postId: 'b', url: 'u/b', author: 'ben', par: 5, puzzleId: 'craft-b' }, 2000);
    await kv.hIncrBy('crowd:craft-a', 'players', 3);
    const all = await craftLinks(kv, null);
    expect(all.map((l) => l.author)).toEqual(['ben', 'ann']);
    expect(all[1]!.players).toBe(3);
    expect((await craftLinks(kv, 'b')).map((l) => l.author)).toEqual(['ann']);
  });
  it('init includes the links', async () => {
    const { addCraftLink } = await import('../src/server/logic');
    const kv = memKV();
    await addCraftLink(kv, { postId: 'a', url: 'u/a', author: 'ann', par: 4, puzzleId: 'craft-a' });
    expect((await init(kv, daily, null, null, 'x')).crafts).toHaveLength(1);
  });
});
