// Devvit Web server: HTTP routes for the game, the daily scheduler job, and the
// moderator menu. All game rules live in logic.ts (unit tested without Reddit).

import express from 'express';
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import type { CraftRequest, CraftResponse, ShareResponse, SubmitRequest } from '../shared/api';
import { isMove } from '../shared/cube';
import { checkCraft, dayNumber } from '../shared/daily';
import { addCraftLink, cleanShare, craftAllowed, dailyTitle, init, submit, type KV, type PostData } from './logic';

const kv: KV = {
  get: async (k) => (await redis.get(k)) ?? undefined,
  set: async (k, v) => {
    await redis.set(k, v);
  },
  incrBy: (k, by) => redis.incrBy(k, by),
  hIncrBy: (k, f, by) => redis.hIncrBy(k, f, by),
  hGetAll: async (k) => (await redis.hGetAll(k)) ?? {},
  zAdd: async (k, member, score) => {
    await redis.zAdd(k, { member, score });
  },
  zTop: async (k, n) => {
    const rows = await redis.zRange(k, 0, n - 1, { by: 'rank' });
    return rows.map((r) => ({ member: r.member, score: r.score }));
  },
  zRank: async (k, m) => (await redis.zRank(k, m)) ?? undefined,
};

const app = express();
app.use(express.json());

/** The post this request came from, and what it carries. */
async function postData(): Promise<PostData> {
  const { postId } = context;
  if (!postId) throw new Error('no post in context');
  const saved = await redis.get(`post:${postId}`);
  if (saved) return JSON.parse(saved) as PostData;
  const fromContext = context.postData as unknown as PostData | undefined;
  if (fromContext?.kind) return fromContext;
  // Fallback: a post we know nothing about shows today's daily.
  return { kind: 'daily', day: dayNumber() };
}

async function who(): Promise<{ uid: string | null; name: string | null }> {
  const uid = context.userId ?? null;
  if (!uid) return { uid: null, name: null };
  const name = (await reddit.getCurrentUsername()) ?? null;
  return { uid, name };
}

async function createPost(title: string, data: PostData): Promise<{ id: string; url: string }> {
  const subredditName = context.subredditName;
  if (!subredditName) throw new Error('no subreddit in context');
  const post = await reddit.submitCustomPost({
    subredditName,
    title,
    postData: data as unknown as Record<string, string | number | string[]>,
    textFallback: { text: `${title}\n\nOpen this post on the Reddit app or new Reddit to play.` },
  });
  await redis.set(`post:${post.id}`, JSON.stringify(data));
  // One pinned comment per post; players' scores go underneath it as replies.
  try {
    const c = await reddit.submitComment({
      id: post.id,
      text: data.kind === 'daily'
        ? `🧊 **Scores for ${title.split(' · ')[0]}**\n\nFinish the twist, then tap **Share in comments** to post your result here (no spoilers, only which faces you turned).`
        : `🧊 **Scores for this community twist**\n\nShare your result here. Can you match par?`,
    });
    await c.distinguish(true);
    await redis.set(`scores:${post.id}`, c.id);
  } catch (e) {
    console.error('pinned comment failed', e);
  }
  return { id: post.id, url: post.url };
}

async function createDaily(day = dayNumber()): Promise<{ id: string; url: string } | null> {
  const lock = await redis.get(`daily:${day}`);
  if (lock) return null;
  await redis.set(`daily:${day}`, 'pending');
  const post = await createPost(dailyTitle(day), { kind: 'daily', day });
  await redis.set(`daily:${day}`, post.id);
  return post;
}

// ------------------------------------------------------------------ game API
app.get('/api/init', async (_req, res) => {
  try {
    const { uid, name } = await who();
    res.json(await init(kv, await postData(), uid, name, context.postId ?? null));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e) });
  }
});

app.post('/api/submit', async (req, res) => {
  try {
    const { uid, name } = await who();
    res.json(await submit(kv, await postData(), uid, name, req.body as SubmitRequest));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e) });
  }
});

app.post('/api/share', async (req, res) => {
  const out = (r: ShareResponse) => res.json(r);
  try {
    const { uid, name } = await who();
    if (!uid || !name) return out({ ok: false, reason: 'Log in to share your result.' });
    const text = cleanShare((req.body as { text?: unknown })?.text);
    if (!text) return out({ ok: false, reason: 'Nothing to share.' });
    const postId = context.postId!;
    if (await redis.get(`shared:${postId}:${uid}`)) return out({ ok: false, reason: 'You already shared this one.' });
    const parent = ((await redis.get(`scores:${postId}`)) ?? postId) as `t1_${string}` | `t3_${string}`;
    const body = text.split('\n').join('  \n');
    try {
      await reddit.submitComment({ id: parent, text: body, runAs: 'USER' });
    } catch {
      // If posting as the player is not allowed, post as the app and credit them.
      await reddit.submitComment({ id: parent, text: `u/${name}  \n${body}` });
    }
    await redis.set(`shared:${postId}:${uid}`, '1');
    out({ ok: true });
  } catch (e) {
    console.error(e);
    out({ ok: false, reason: 'Could not post right now.' });
  }
});

app.post('/api/craft', async (req, res) => {
  const out = (r: CraftResponse) => res.json(r);
  try {
    const { uid, name } = await who();
    if (!uid || !name) return out({ ok: false, reason: 'Log in to post a twist.' });
    const moves = (req.body as CraftRequest)?.moves;
    if (!Array.isArray(moves) || !moves.every(isMove)) return out({ ok: false, reason: 'Bad moves.' });
    const c = checkCraft(moves);
    if (!c.ok || !c.puzzle) return out({ ok: false, reason: c.reason });
    if (!(await craftAllowed(kv, uid))) return out({ ok: false, reason: 'You can post 3 twists a day.' });
    const post = await createPost(`u/${name}’s twist · ${c.puzzle.par} turns from solved`, {
      kind: 'craft', moves, author: name, day: dayNumber(),
    });
    await addCraftLink(kv, { postId: post.id, url: post.url, author: name, par: c.puzzle.par, puzzleId: c.puzzle.id });
    out({ ok: true, par: c.puzzle.par, solutions: c.puzzle.solutions, postUrl: post.url });
  } catch (e) {
    console.error(e);
    out({ ok: false, reason: 'Could not post right now.' });
  }
});

// ------------------------------------------------------------------ internal
app.post('/internal/scheduler/daily-post', async (_req, res) => {
  try {
    const post = await createDaily();
    console.log('daily post', post?.id ?? 'already exists');
    res.json({ status: 'ok' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ status: 'error' });
  }
});

app.post('/internal/on-app-install', async (_req, res) => {
  try {
    await createDaily();
    res.json({ status: 'ok' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ status: 'error' });
  }
});

// After an upgrade: make sure today's post exists and log where it is.
app.post('/internal/on-app-upgrade', async (_req, res) => {
  try {
    const day = dayNumber();
    await createDaily(day);
    console.log('daily post', day, await redis.get(`daily:${day}`), 'in', context.subredditName);
    res.json({ status: 'ok' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ status: 'error' });
  }
});

app.post('/internal/menu/post-create', async (_req, res) => {
  try {
    const day = dayNumber();
    const existing = await redis.get(`daily:${day}`);
    if (existing && existing !== 'pending') {
      return res.json({ showToast: `Today’s twist is already posted.` });
    }
    const post = await createDaily(day);
    res.json({ navigateTo: post?.url ?? `https://reddit.com/r/${context.subredditName}` });
  } catch (e) {
    console.error(e);
    res.json({ showToast: 'Could not create the post.' });
  }
});

const server = createServer(app);
server.on('error', (err) => console.error(`server error: ${err.stack}`));
server.listen(getServerPort());
