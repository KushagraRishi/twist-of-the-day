import './style.css';
import type { Crowd, InitResponse, LeaderRow, MyRecord } from '../shared/api';
import { invertMove, isSolved, makeMove, simplify, SOLVED, type Face, type Move } from '../shared/cube';
import { CRAFT_MAX_MOVES, CRAFT_MIN_PAR } from '../shared/daily';
import { formatTime, shareText, stars as starCount } from '../shared/score';
import { distanceTable, solve } from '../shared/solver';
import * as api from './api';
import { COLOR, COLOR_NAME, CubeView, NetView } from './cubeView';

const app = document.getElementById('app')!;
const ORDER: Face[] = ['U', 'F', 'R', 'D', 'L', 'B'];

let data: InitResponse;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const starsHtml = (n: number) => `<span class="stars" aria-label="${n} of 3 stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(3 - n)}</span></span>`;

function toast(msg: string) {
  const t = h('div', 'toast', msg);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('div', 'confetti');
  const colors = Object.values(COLOR);
  for (let i = 0; i < 70; i++) {
    const b = h('b');
    b.style.left = `${Math.random() * 100}%`;
    b.style.background = colors[i % colors.length]!;
    b.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    b.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    b.style.animationDelay = `${Math.random() * 0.35}s`;
    box.append(b);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2400);
}

// Build the solver's distance table in the background so hints are instant later.
const warm = () => setTimeout(() => distanceTable(), 400);

function craftList(): HTMLElement | null {
  if (!data.crafts?.length) return null;
  const box = h('div', 'crafts');
  box.append(h('p', 'label', 'Community twists'));
  for (const c of data.crafts.slice(0, 3)) {
    const b = h('button', 'craftlink', `<span>u/${c.author}</span><b>par ${c.par}</b><em>${c.players} played</em>`);
    b.onclick = () => (api.isPreview() ? toast('On Reddit this opens the twist.') : api.openUrl(c.url));
    box.append(b);
  }
  return box;
}

// ---------------------------------------------------------------- start screen
function startScreen() {
  const p = data.puzzle;
  const me = data.me;
  app.innerHTML = '';
  const wrap = h('main', 'screen start');
  const cv = new CubeView(p.state);
  cv.el.classList.add('hero');
  wrap.append(
    h('div', 'brand', `<span class="logo" aria-hidden="true"></span>Twist of the Day`),
    h('h1', 'title', p.title),
    h('p', 'sub', p.subtitle),
    cv.el,
    h('p', 'pitch', p.kind === 'daily'
      ? `This cube is exactly <b>${p.par} turns</b> from solved. Find them.`
      : `<b>u/${p.author}</b> twisted this cube. It is exactly <b>${p.par} turns</b> from solved.`),
  );
  const row = h('div', 'actions');
  const play = h('button', 'btn primary', me.result ? 'Play again' : 'Play');
  play.onclick = () => playScreen();
  row.append(play);
  if (me.result) {
    const res = h('button', 'btn', 'My result');
    res.onclick = () => resultScreen(me.result!.moves, me.result!.ms, me.result!.stars, me.result!.hints, [], null, true);
    row.append(res);
  }
  wrap.append(row);
  const facts: string[] = [];
  if (me.streak) facts.push(`🔥 ${me.streak}-day streak`);
  facts.push(`${data.crowd.players} played`);
  if (data.crowd.players) facts.push(`${Math.round((100 * data.crowd.perfect) / data.crowd.players)}% perfect`);
  wrap.append(h('p', 'facts', facts.join(' · ')));
  if (data.preview) wrap.append(h('p', 'preview', 'Local preview: scores stay in this browser.'));
  app.append(wrap);
  warm();
}

// ---------------------------------------------------------------- shared controls
interface PadHandlers {
  onTurn: (m: Move) => void;
  onHover: (f: Face | null) => void;
}
function controlPad({ onTurn, onHover }: PadHandlers): HTMLElement {
  const pad = h('div', 'pad');
  for (const f of ORDER) {
    const col = h('div', 'padcol');
    col.style.setProperty('--c', COLOR[f]);
    const cw = h('button', 'turn cw', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 13a7 7 0 1 1-2.1-5"/><path d="M20 4v4.5h-4.5"/></svg>');
    const ccw = h('button', 'turn ccw', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13a7 7 0 1 0 2.1-5"/><path d="M4 4v4.5h4.5"/></svg>');
    cw.setAttribute('aria-label', `Turn ${COLOR_NAME[f]} face clockwise`);
    ccw.setAttribute('aria-label', `Turn ${COLOR_NAME[f]} face counterclockwise`);
    cw.onclick = () => onTurn(makeMove(f, 1));
    ccw.onclick = () => onTurn(makeMove(f, 3));
    const dot = h('span', 'dot', COLOR_NAME[f]);
    for (const b of [cw, ccw, dot]) {
      b.addEventListener('pointerenter', () => onHover(f));
      b.addEventListener('pointerleave', () => onHover(null));
    }
    col.append(cw, dot, ccw);
    pad.append(col);
  }
  return pad;
}

// ---------------------------------------------------------------- play screen
function playScreen() {
  const p = data.puzzle;
  app.innerHTML = '';
  const wrap = h('main', 'screen play');
  const cv = new CubeView(p.state);
  const net = new NetView();
  net.set(p.state);
  let moves: Move[] = [];
  let hints = 0;
  let t0 = 0;
  let timer = 0;
  let finished = false;

  const head = h('header', 'bar');
  const count = h('div', 'count');
  const clock = h('div', 'clock', '0:00');
  head.append(h('div', 'name', `${p.title}<small>${p.kind === 'craft' ? `by u/${p.author}` : 'daily'}</small>`), count, clock);
  const paint = () => {
    const n = moves.length;
    count.innerHTML = `<b>${n}</b> / ${p.par} turns`;
    count.classList.toggle('over', n > p.par);
  };
  paint();

  const stage = h('div', 'stage');
  stage.append(cv.el, net.el);
  const coach = h('p', 'coach', 'Tap an arrow to turn that colour’s face. Drag the cube to look around.');

  const turn = async (m: Move) => {
    if (finished) return;
    if (!t0) {
      t0 = performance.now();
      timer = window.setInterval(() => (clock.textContent = formatTime(performance.now() - t0)), 250);
    }
    moves = simplify([...moves, m]); // R then R counts as one half turn; R then R' cancels
    paint();
    coach.textContent = '';
    await cv.turn(m);
    net.set(cv.getState());
    if (isSolved(cv.getState()) && !finished) {
      finished = true;
      clearInterval(timer);
      cv.celebrate();
      confetti();
      const ms = performance.now() - t0;
      const res = await api.submit({ moves, ms, hints }).catch(() => null);
      if (res && !res.ok) {
        toast(res.reason ?? 'Could not save');
      }
      if (res?.ok) {
        data.me = res.me;
        data.crowd = res.crowd;
        data.top = res.top;
      }
      setTimeout(() => resultScreen(moves.length, ms, res?.stars ?? starCount(moves.length, p.par, hints), hints, moves, res?.rank ?? null), 1100);
    }
  };

  const pad = controlPad({ onTurn: turn, onHover: (f) => cv.highlight(f) });

  const tools = h('div', 'tools');
  const undo = h('button', 'chip', '↶ Undo');
  undo.onclick = async () => {
    if (finished || !moves.length) return;
    const m = moves.pop()!;
    paint();
    await cv.turn(invertMove(m));
    net.set(cv.getState());
  };
  const reset = h('button', 'chip', 'Reset');
  reset.onclick = async () => {
    if (finished) return;
    moves = [];
    paint();
    await cv.set(p.state);
    net.set(p.state);
  };
  const flip = h('button', 'chip', 'See back');
  flip.onclick = () => cv.flip();
  const hintBtn = h('button', 'chip hint', '💡 Hint');
  hintBtn.onclick = () => {
    if (finished) return;
    const r = solve(cv.getState(), { maxDepth: 8, countCap: 1 });
    if (!r || !r.solution.length) {
      toast('Too tangled for a hint. Try Undo or Reset.');
      return;
    }
    hints++;
    const m = r.solution[0]!;
    const f = m[0] as Face;
    const dir = m.endsWith("'") ? 'counterclockwise' : m.endsWith('2') ? 'twice' : 'clockwise';
    coach.innerHTML = `Hint: turn <b style="color:${COLOR[f]}">${COLOR_NAME[f]}</b> ${dir}. <span class="muted">(${r.distance} to go · hints cap you at 2 stars)</span>`;
    cv.highlight(f);
    setTimeout(() => cv.highlight(null), 1400);
  };
  tools.append(undo, reset, flip, hintBtn);

  wrap.append(head, stage, coach, pad, tools);
  app.append(wrap);
}

// ---------------------------------------------------------------- result screen
function crowdChart(c: Crowd, mine: number | null, par: number): HTMLElement {
  const box = h('div', 'crowd');
  const keys = Object.keys(c.dist).map(Number).sort((a, b) => a - b);
  if (!keys.length) {
    box.append(h('p', 'muted', 'You are the first to finish this one.'));
    return box;
  }
  const lo = Math.min(par, ...keys);
  const hi = Math.max(...keys);
  const max = Math.max(...Object.values(c.dist));
  const bars = h('div', 'bars');
  for (let m = lo; m <= Math.min(hi, lo + 8); m++) {
    const n = c.dist[m] ?? 0;
    const b = h('div', `b${m === mine ? ' me' : ''}${m === par ? ' par' : ''}`);
    b.innerHTML = `<i style="height:${Math.max(4, (56 * n) / max)}px"></i><span>${m}</span>`;
    b.title = `${n} players solved in ${m}`;
    bars.append(b);
  }
  box.append(bars);
  const faces = Object.entries(c.firstFaces).sort((a, b) => b[1] - a[1]);
  if (faces.length) {
    const [f, n] = faces[0]!;
    box.append(h('p', 'muted', `${Math.round((100 * n) / c.players)}% of players started with <b style="color:${COLOR[f as Face]}">${COLOR_NAME[f as Face]}</b>.`));
  }
  return box;
}

function leaderboard(rows: LeaderRow[]): HTMLElement {
  const ol = h('ol', 'leaders');
  rows.slice(0, 5).forEach((r) => ol.append(h('li', '', `<span>u/${r.name}</span><b>${r.moves}</b><em>${formatTime(r.ms)}</em>`)));
  return ol;
}

function resultScreen(n: number, ms: number, stars: number, hints: number, moves: Move[], rank: number | null, revisit = false) {
  const p = data.puzzle;
  const me: MyRecord = data.me;
  app.innerHTML = '';
  const wrap = h('main', 'screen result');
  const verdict = n <= p.par && !hints ? 'Perfect twist!' : hints ? 'Solved with hints' : stars >= 2 ? 'So close!' : 'Solved!';
  wrap.append(
    h('div', 'brand small', `<span class="logo" aria-hidden="true"></span>${p.title}`),
    h('h1', 'title', verdict),
    h('div', 'big', starsHtml(stars)),
    h('p', 'line', `<b>${n}</b>/${p.par} turns · ${formatTime(ms)}${hints ? ` · ${hints} hint${hints > 1 ? 's' : ''}` : ''}${rank ? ` · #${rank} today` : ''}`),
  );
  if (n <= p.par && p.solutions > 1) wrap.append(h('p', 'muted', `You found one of ${p.solutions} perfect solutions.`));
  if (me.streak) wrap.append(h('p', 'streak', `🔥 ${me.streak}-day streak${me.bestStreak > me.streak ? ` · best ${me.bestStreak}` : ''}`));
  wrap.append(crowdChart(data.crowd, n, p.par));
  if (data.top.length) wrap.append(leaderboard(data.top));

  const row = h('div', 'actions');
  if (!revisit && moves.length) {
    const share = h('button', 'btn primary', 'Share in comments');
    share.onclick = async () => {
      share.setAttribute('disabled', '');
      const text = shareText({ title: p.title, moves: simplify(moves), par: p.par, ms, stars, hints });
      const r = await api.share(text).catch(() => ({ ok: false, reason: 'Network error' }));
      toast(r.ok ? 'Posted under the scores thread.' : r.reason ?? 'Could not post');
      share.textContent = r.ok ? 'Shared ✓' : 'Share in comments';
      if (!r.ok) share.removeAttribute('disabled');
    };
    row.append(share);
  }
  const craftBtn = h('button', 'btn', 'Craft a twist');
  craftBtn.onclick = () => craftScreen();
  row.append(craftBtn);
  wrap.append(row);
  const again = h('button', 'link', 'Play it again (practice)');
  again.onclick = () => playScreen();
  wrap.append(again);
  const list = craftList();
  if (list) wrap.append(list);
  app.append(wrap);
}

// ---------------------------------------------------------------- craft screen
function craftScreen() {
  app.innerHTML = '';
  const wrap = h('main', 'screen play craft');
  const cv = new CubeView(SOLVED);
  const net = new NetView();
  net.set(SOLVED);
  let moves: Move[] = [];
  let par = 0;
  let check = 0;

  const head = h('header', 'bar');
  const count = h('div', 'count');
  head.append(h('div', 'name', 'Craft a twist<small>for the community</small>'), count);
  const coach = h('p', 'coach', `Scramble a solved cube in up to ${CRAFT_MAX_MOVES} turns. We check the true distance, so wasted turns don’t count.`);
  const post = h('button', 'btn primary', 'Post my twist');
  post.setAttribute('disabled', '');

  const measure = () => {
    const id = ++check;
    count.innerHTML = `${moves.length}/${CRAFT_MAX_MOVES} turns`;
    post.setAttribute('disabled', '');
    setTimeout(() => {
      if (id !== check) return;
      const r = solve(cv.getState(), { maxDepth: CRAFT_MAX_MOVES, countCap: 64 });
      par = r?.distance ?? 0;
      const ok = par >= CRAFT_MIN_PAR;
      coach.innerHTML = moves.length
        ? `True distance: <b>${par}</b> turn${par === 1 ? '' : 's'}${r && r.solutions > 1 ? ` · ${r.solutions} perfect solutions` : r ? ' · only one perfect solution' : ''}${ok ? '' : ` · needs at least ${CRAFT_MIN_PAR}`}`
        : coach.innerHTML;
      if (ok) post.removeAttribute('disabled');
    }, 30);
  };
  measure();

  const turn = async (m: Move) => {
    if (moves.length >= CRAFT_MAX_MOVES && moves[moves.length - 1]![0] !== m[0]) return toast(`That’s the ${CRAFT_MAX_MOVES}-turn limit.`);
    moves = simplify([...moves, m]);
    await cv.turn(m);
    net.set(cv.getState());
    measure();
  };
  const pad = controlPad({ onTurn: turn, onHover: (f) => cv.highlight(f) });
  const tools = h('div', 'tools');
  const undo = h('button', 'chip', '↶ Undo');
  undo.onclick = async () => {
    if (!moves.length) return;
    await cv.turn(invertMove(moves.pop()!));
    net.set(cv.getState());
    measure();
  };
  const back = h('button', 'chip', '← Back');
  back.onclick = () => startScreen();
  tools.append(back, undo);

  post.onclick = async () => {
    post.setAttribute('disabled', '');
    const r = await api.craft({ moves }).catch(() => ({ ok: false, reason: 'Network error' }) as const);
    if (!r.ok) {
      toast(r.reason ?? 'Could not post');
      post.removeAttribute('disabled');
      return;
    }
    coach.innerHTML = api.isPreview()
      ? `Checked: par <b>${r.par}</b>. On Reddit this posts your twist for everyone.`
      : `Posted! Your twist is live with par <b>${r.par}</b>.`;
    if ('postUrl' in r && r.postUrl) {
      const a = h('a', 'btn', 'Open my twist');
      a.setAttribute('href', r.postUrl);
      a.setAttribute('target', '_top');
      tools.append(a);
    }
  };

  const stage = h('div', 'stage');
  stage.append(cv.el, net.el);
  wrap.append(head, stage, coach, pad, tools, post);
  app.append(wrap);
}

// ---------------------------------------------------------------- boot
api
  .init()
  .then((d) => {
    data = d;
    startScreen();
  })
  .catch((e) => {
    app.innerHTML = `<main class="screen"><p>Could not load today’s twist.</p><p class="muted">${String(e)}</p></main>`;
  });
