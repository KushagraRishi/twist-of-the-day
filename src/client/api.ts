// Talks to the Devvit server. Outside Reddit (local preview) it falls back to a
// small in-browser stand-in so the game can be played and tested without a server.

import type {
  CraftRequest, CraftResponse, Crowd, InitResponse, MyRecord, ShareResponse, SubmitRequest, SubmitResponse,
} from '../shared/api';
import { applyAll } from '../shared/cube';
import { checkCraft, dailyPuzzle, dateOfDay, dayNumber, WEEKDAY_NAMES } from '../shared/daily';
import { rankScore, verify } from '../shared/score';

let preview = false;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as T;
}

export async function init(): Promise<InitResponse> {
  if (!new URLSearchParams(location.search).has('preview')) {
    try {
      return await call<InitResponse>('/api/init');
    } catch {
      /* not on Reddit: use the local preview */
    }
  }
  preview = true;
  return mock.init();
}

export const submit = (req: SubmitRequest) => (preview ? mock.submit(req) : call<SubmitResponse>('/api/submit', req));
export const share = (text: string) => (preview ? mock.share() : call<ShareResponse>('/api/share', { text }));
export const craft = (req: CraftRequest) => (preview ? mock.craft(req) : call<CraftResponse>('/api/craft', req));
export const isPreview = () => preview;

/** Open another Reddit post from inside the game (Devvit's navigateTo; the post runs in a sandbox). */
export function openUrl(url: string) {
  if (preview) return;
  void import('@devvit/web/client').then((d) => d.navigateTo(url)).catch(() => window.open(url, '_blank'));
}

// ---------------------------------------------------------------------------
// Local preview: same rules, stored in localStorage, crowd = this browser only.

const KEY = 'twist-preview-v1';
interface Store {
  me: MyRecord & { lastDay: number | null };
  crowd: Crowd;
  scores: { name: string; moves: number; ms: number }[];
}
const load = (): Store => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (s?.me) return s as Store;
  } catch { /* empty */ }
  return {
    me: { played: 0, streak: 0, bestStreak: 0, result: null, lastDay: null },
    crowd: { players: 0, perfect: 0, dist: {}, firstFaces: {} },
    scores: [],
  };
};
const save = (s: Store) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
};

const day = () => Number(new URLSearchParams(location.search).get('day')) || dayNumber();

const mock = {
  async init(): Promise<InitResponse> {
    const d = day();
    const p = dailyPuzzle(d);
    const st = load();
    if (st.me.lastDay !== d) st.me.result = null;
    return {
      username: 'you',
      preview: true,
      puzzle: {
        id: p.id, kind: 'daily', title: `Twist #${d}`,
        subtitle: `${WEEKDAY_NAMES[dateOfDay(d).getUTCDay()]} · par ${p.par}`,
        day: d, par: p.par, state: p.state, solutions: p.solutions, author: null,
      },
      me: st.me, crowd: st.crowd, top: st.scores.slice(0, 5),
      crafts: [],
    };
  },
  async submit(req: SubmitRequest): Promise<SubmitResponse> {
    const d = day();
    const p = dailyPuzzle(d);
    const v = verify(p.state, req.moves, p.par, req.hints);
    const st = load();
    if (!v.ok) return { ok: false, reason: v.reason, stars: 0, moves: 0, rank: null, me: st.me, crowd: st.crowd, top: [] };
    const first = st.me.lastDay !== d;
    if (first) {
      st.me.streak = st.me.lastDay === d - 1 ? st.me.streak + 1 : 1;
      st.me.bestStreak = Math.max(st.me.bestStreak, st.me.streak);
      st.me.played++;
      st.me.lastDay = d;
      st.crowd.players++;
      if (v.stars === 3) st.crowd.perfect++;
      st.crowd.dist[v.moves] = (st.crowd.dist[v.moves] ?? 0) + 1;
      const f = req.moves[0]![0]!;
      st.crowd.firstFaces[f] = (st.crowd.firstFaces[f] ?? 0) + 1;
    }
    let rank: number | null = null;
    if (first) {
      st.me.result = { moves: v.moves, ms: req.ms, stars: v.stars, hints: req.hints };
      if (!req.hints) {
        st.scores.push({ name: 'you', moves: v.moves, ms: req.ms });
        st.scores.sort((a, b) => rankScore(a.moves, a.ms) - rankScore(b.moves, b.ms));
        rank = st.scores.findIndex((s) => s.name === 'you') + 1;
      }
    }
    save(st);
    void applyAll;
    return { ok: true, stars: v.stars, moves: v.moves, rank, practice: !first, me: st.me, crowd: st.crowd, top: st.scores.slice(0, 5) };
  },
  async share(): Promise<ShareResponse> {
    return { ok: true };
  },
  async craft(req: CraftRequest): Promise<CraftResponse> {
    const c = checkCraft(req.moves);
    return c.ok ? { ok: true, par: c.puzzle!.par, solutions: c.puzzle!.solutions } : { ok: false, reason: c.reason };
  },
};
