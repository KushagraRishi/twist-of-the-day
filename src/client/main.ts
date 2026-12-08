import './style.css';
import type { Crowd, InitResponse, LeaderRow, MyRecord, PuzzleInfo } from '../shared/api';
import { invertMove, isSolved, makeMove, simplify, SOLVED, swipeFor, type Face, type Move } from '../shared/cube';
import { CRAFT_MAX_MOVES, CRAFT_MIN_PAR } from '../shared/daily';
import { formatTime, shareText, stars as starCount } from '../shared/score';
import { distanceTable, solve } from '../shared/solver';
import * as api from './api';
import { COLOR, CubeView, SIDE_NAME } from './cubeView';
import { ICON, logo, scribbleArrow, stars as starsSvg } from './icons';
import { Kip, type Mood } from './kip';
import { blip, chime, isMuted, setMuted, tock } from './sound';

const app = document.getElementById('app')!;
const KEY_FACE: Record<string, Face> = { u: 'U', f: 'F', r: 'R', d: 'D', l: 'L', b: 'B' };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let data: InitResponse;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const key = (cls: string, html: string, label?: string) => {
  const b = h('button', `key ${cls}`.trim(), html);
  if (label) b.setAttribute('aria-label', label);
  return b;
};

// One keyboard handler at a time; each screen sets its own.
let onKey: ((e: KeyboardEvent) => void) | null = null;
document.addEventListener('keydown', (e) => onKey?.(e));

function toast(msg: string) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', 'toast', msg);
  t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function confetti() {
  if (reduced()) return;
  const box = h('div', 'confetti');
  const colors = Object.values(COLOR);
  for (let i = 0; i < 46; i++) {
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

/** A little second cube that always shows the far side of the big one. Tap it to flip. */
function peek(cv: CubeView) {
  const mini = new CubeView(cv.getState(), 31, false);
  mini.el.classList.add('mini');
  const btn = h('button', 'peek');
  btn.setAttribute('aria-label', 'Flip the big cube to see the other side');
  btn.append(mini.el, h('span', 'peek-label', 'other side'));
  btn.onclick = () => cv.flip();
  cv.onView = (yaw, pitch, smooth) => mini.setView(yaw + 180, -pitch, smooth);
  cv.setView(-38, -26);
  return { el: btn, set: (st: Parameters<CubeView['set']>[0]) => void mini.set(st), turn: (m: Move) => void mini.turn(m) };
}

const TAUGHT = 'twist-taught';
const firstTime = () => {
  try {
    return localStorage.getItem(TAUGHT) !== '1';
  } catch {
    return false;
  }
};
const markTaught = () => {
  try {
    localStorage.setItem(TAUGHT, '1');
  } catch {
    /* ignore */
  }
};

/** Kip says something, then goes quiet so he never hides the cube for long. */
function talker(kip: Kip) {
  let t = 0;
  return (html: string, ms = 3800, mood?: Mood) => {
    clearTimeout(t);
    if (mood) kip.mood(mood);
    kip.say(html);
    if (ms > 0) t = window.setTimeout(() => kip.say(''), ms);
  };
}

function soundKey(): HTMLButtonElement {
  const b = key('small icon-only', isMuted() ? ICON.soundOff : ICON.soundOn);
  const paint = () => {
    b.innerHTML = isMuted() ? ICON.soundOff : ICON.soundOn;
    b.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off');
    b.setAttribute('aria-pressed', String(!isMuted()));
  };
  paint();
  b.onclick = () => {
    setMuted(!isMuted());
    paint();
    blip();
  };
  return b;
}

function weekdayOf(p: PuzzleInfo) {
  return p.subtitle.split(' · ')[0] ?? '';
}

function masthead(p: PuzzleInfo): HTMLElement {
  const m = h('header', 'masthead');
  const left = p.kind === 'daily' ? `No. <b>${p.day ?? ''}</b>` : '<b>Community</b>';
  const mid = p.kind === 'daily' ? weekdayOf(p) : `by u/${p.author}`;
  m.append(
    h('div', 'rule'),
    h('h1', '', `${logo}<span>Twist of the Day</span>`),
    h('div', 'rule'),
    h('div', 'dateline', `<span>${left}</span><span>${mid}</span><span>Par <b>${p.par}</b></span>`),
  );
  return m;
}

const FLAVOR: Record<number, string> = {
  3: 'a gentle one, good for coffee',
  4: 'a fair little knot',
  5: 'tricky. think before you twist',
  6: 'the Sunday boss',
};

function craftList(): HTMLElement | null {
  if (!data.crafts?.length) return null;
  const box = h('div', 'crafts');
  box.append(h('p', 'section-label', 'Twists from the community'));
  for (const c of data.crafts.slice(0, 3)) {
    const b = h('button', 'craftlink', `${logo}<span>u/${c.author}</span><b>par ${c.par}</b><em>${c.players} played</em>`);
    b.onclick = () => (api.isPreview() ? toast('On Reddit this opens the twist.') : api.openUrl(c.url));
    box.append(b);
  }
  return box;
}

// ---------------------------------------------------------------- start screen
function startScreen() {
  const p = data.puzzle;
  const me = data.me;
  onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      playScreen();
    }
  };
  app.innerHTML = '';
  const wrap = h('main', 'screen start');
  const cv = new CubeView(p.state);
  cv.el.classList.add('hero');
  const kip = new Kip(me.result ? 'happy' : 'dizzy', 'md');

  const stage = h('div', 'stage');
  const cubeBox = h('div', 'cubebox');
  cubeBox.append(cv.el, kip.el);
  stage.append(cubeBox);

  const lede = h(
    'p',
    'lede',
    me.result
      ? `Done! <em>Next cube</em> in ${untilNext()}.`
      : p.kind === 'daily'
        ? `Fix it in <em>${p.par} turns</em>.`
        : `u/${p.author} twisted it. Fix it in <em>${p.par} turns</em>.`,
  );

  const playrow = h('div', 'playrow');
  const play = key('primary', `${ICON.play}<span>${me.result ? 'Practice' : 'Play'}</span>`);
  play.onclick = () => playScreen();
  const row = h('div', 'actions');
  row.append(play);
  if (me.result) {
    const res = key('', `${ICON.trophy}<span>My result</span>`);
    res.onclick = () => resultScreen(me.result!.moves, me.result!.ms, me.result!.stars, me.result!.hints, [], null, true);
    row.append(res);
  }
  playrow.append(row);
  if (!me.result) playrow.append(h('span', 'note', FLAVOR[Math.min(6, Math.max(3, p.par))] ?? ''));

  const facts = h('p', 'facts');
  const bits: string[] = [];
  if (me.streak) bits.push(`<span>${ICON.flame}${me.streak}-day streak</span>`);
  bits.push(data.crowd.players ? `<span>${ICON.people}${data.crowd.players} played</span>` : `<span>${ICON.people}Be the first today</span>`);
  if (data.crowd.players) bits.push(`<span>${ICON.trophy}${Math.round((100 * data.crowd.perfect) / data.crowd.players)}% perfect</span>`);
  facts.innerHTML = bits.join('');

  wrap.append(masthead(p), lede, stage, playrow, facts);
  if (data.preview) wrap.append(h('p', 'preview-tag', 'Local preview · scores stay in this browser'));
  app.append(wrap);

  warm();
}

/** Time until the next daily cube (midnight UTC), in the shortest form: "5 h" or "14 min". */
function untilNext(): string {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const min = Math.max(1, Math.round((next - now.getTime()) / 60_000));
  return min >= 90 ? `${Math.round(min / 60)} h` : `${min} min`;
}

// ---------------------------------------------------------------- shared controls
// The cube is the control: push a sticker and its row or column turns. There are
// no turn buttons. A ghost finger shows a push when the game needs to teach or hint.
function ghostFinger(wrap: HTMLElement, cv: CubeView) {
  const el = h('div', 'finger', ICON.tap);
  wrap.append(el);
  let timer = 0;
  const place = (m: Move) => {
    const sw = swipeFor(m);
    if (!sw) return;
    const w = wrap.getBoundingClientRect();
    const a = cv.tilePoint(sw.from);
    const b = cv.tilePoint(sw.to);
    el.style.left = `${a.x - w.left}px`;
    el.style.top = `${a.y - w.top}px`;
    el.style.setProperty('--dx', `${(b.x - a.x) * 1.2}px`);
    el.style.setProperty('--dy', `${(b.y - a.y) * 1.2}px`);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  };
  return {
    /** Show the push for this turn, looping, from the home camera. */
    show(m: Move) {
      clearTimeout(timer);
      if (cv.isHome()) place(m);
      else {
        el.classList.remove('show');
        cv.resetView();
        timer = window.setTimeout(() => place(m), 470);
      }
    },
    hide() {
      clearTimeout(timer);
      el.classList.remove('show');
    },
  };
}

/** Keyboard (desktop): U R F D L B turn that layer clockwise, with Shift the other way. */
function padKeys(onTurn: (m: Move) => void, extra: (e: KeyboardEvent) => void) {
  return (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const f = KEY_FACE[e.key.toLowerCase()];
    if (f) {
      onTurn(makeMove(f, e.shiftKey ? 3 : 1));
      return;
    }
    extra(e);
  };
}

// ---------------------------------------------------------------- play screen
function playScreen() {
  const p = data.puzzle;
  app.innerHTML = '';
  const wrap = h('main', 'screen play');
  const cv = new CubeView(p.state);
  const net = peek(cv);
  const kip = new Kip('dizzy', 'sm');
  const talk = talker(kip);
  let moves: Move[] = [];
  let hints = 0;
  let t0 = 0;
  let timer = 0;
  let finished = false;
  let warnedOver = false;
  let teaching = false; // first game: the ghost finger shows the first turn
  let dist = p.par; // turns still needed; Kip cheers when it drops
  let idle = 0;

  const head = h('header', 'bar');
  const tally = h('div', 'tally');
  const clock = h('span', 'clock', '0:00');
  const right = h('div', 'right');
  right.append(clock, soundKey());
  head.append(
    h('div', 'issue', p.kind === 'daily' ? `<strong>No. ${p.day}</strong><small>${weekdayOf(p)}</small>` : `<strong>Twist</strong><small>by u/${p.author}</small>`),
    tally,
    right,
  );
  const paint = () => {
    const n = moves.length;
    tally.innerHTML = `<span class="n">${n}<span> / ${p.par}</span></span><small>turns</small>`;
    tally.classList.toggle('over', n > p.par);
    tally.setAttribute('aria-label', `${n} of ${p.par} turns`);
  };
  paint();

  const stage = h('div', 'stage');
  stage.append(cv.el, net.el, kip.el);

  const nudgeLater = () => {
    clearTimeout(idle);
    hintBtn.classList.remove('nudge');
    idle = window.setTimeout(() => !finished && hintBtn.classList.add('nudge'), 12_000);
  };

  const turn = async (m: Move) => {
    if (finished) return;
    ghost.hide();
    tip.classList.add('gone');
    nudgeLater();
    if (!t0) {
      t0 = performance.now();
      timer = window.setInterval(() => (clock.textContent = formatTime(performance.now() - t0)), 250);
      kip.say('');
    }
    moves = simplify([...moves, m]); // R then R counts as one half turn; R then R' cancels
    paint();
    tally.classList.remove('bump');
    void tally.offsetWidth;
    tally.classList.add('bump');
    net.turn(m);
    await cv.turn(m);
    net.set(cv.getState());
    // Kip is the feedback: he perks up when the cube got closer, and worries when it got further.
    const now = solve(cv.getState(), { countCap: 1 });
    const d = now?.distance ?? dist;
    tock(d < dist ? 1.25 : d > dist ? 0.75 : 1);
    kip.bump();
    if (d && d !== dist) kip.mood(d < dist ? 'happy' : 'worried');
    dist = d;
    if (moves.length > p.par && !warnedOver && d) {
      warnedOver = true;
      talk('<b>Undo</b> is free!', 2600, 'worried');
    }
    if (teaching && d) {
      // Keep showing the way until the first real step is done (a half turn takes two pushes).
      if (d < p.par || moves.length >= 3) {
        teaching = false;
        markTaught();
      } else if (now?.solution.length) ghost.show(now.solution[0]!);
    }
    if (isSolved(cv.getState()) && !finished) {
      finished = true;
      clearInterval(timer);
      clearTimeout(idle);
      onKey = null;
      cv.celebrate();
      confetti();
      chime();
      kip.mood('joy');
      kip.jump();
      talk(moves.length <= p.par && !hints ? 'PERFECT!!' : 'Fixed!', 0);
      const ms = performance.now() - t0;
      const res = await api.submit({ moves, ms, hints }).catch(() => null);
      if (res && !res.ok) toast(res.reason ?? 'Could not save');
      if (res?.ok) {
        data.me = res.me;
        data.crowd = res.crowd;
        data.top = res.top;
      }
      setTimeout(
        () => resultScreen(moves.length, ms, res?.stars ?? starCount(moves.length, p.par, hints), hints, moves, res?.rank ?? null, false, res?.practice ?? false),
        reduced() ? 400 : 1300,
      );
    }
  };

  cv.onSwipe = (m) => void turn(m);
  const ghost = ghostFinger(wrap, cv);
  const tip = h('p', 'swipe-tip', `${ICON.tap}<span>Swipe the cube</span>`);

  const tools = h('div', 'tools');
  const undo = key('small', `${ICON.undo}<span>Undo</span>`);
  const doUndo = async () => {
    if (finished || !moves.length) return;
    ghost.hide();
    const m = moves.pop()!;
    paint();
    tock(0.8);
    net.turn(invertMove(m));
    await cv.turn(invertMove(m));
    net.set(cv.getState());
    dist = solve(cv.getState(), { countCap: 1 })?.distance ?? dist;
    kip.mood('dizzy');
  };
  undo.onclick = doUndo;
  const reset = key('small', `${ICON.reset}<span>Reset</span>`);
  reset.onclick = async () => {
    if (finished || !moves.length) return;
    ghost.hide();
    moves = [];
    dist = p.par;
    paint();
    kip.mood('dizzy');
    await cv.set(p.state);
    net.set(p.state);
  };
  const hintBtn = key('small hint', `${ICON.bulb}<span>Hint</span>`);
  hintBtn.onclick = () => {
    if (finished) return;
    const r = solve(cv.getState(), { countCap: 1 });
    if (!r || !r.solution.length) return;
    hints++;
    nudgeLater();
    // No words needed: the ghost finger makes the push.
    const m = r.solution[0]!;
    ghost.show(m);
    const twice = m.endsWith('2') ? 'Do it <b>twice</b>.<br>' : '';
    if (twice || hints === 1) talk(`${twice}${hints === 1 ? '<small>With a hint: 2★ at most</small>' : ''}`, 3200, 'think');
    window.setTimeout(() => ghost.hide(), 4400);
  };
  tools.append(undo, reset, hintBtn);

  onKey = padKeys((m) => void turn(m), (e) => {
    if (e.key === 'Backspace' || (e.key === 'z' && !e.shiftKey)) void doUndo();
    if (e.key === '?' || e.key === 'h') hintBtn.click();
  });

  wrap.append(head, stage, tip, tools);
  app.append(wrap);
  nudgeLater();
  if (firstTime()) {
    // First time only: no reading. A ghost finger makes the first push of the real answer.
    const r = solve(p.state, { countCap: 1 });
    if (r?.solution.length) {
      teaching = true;
      const first = r.solution[0]!;
      window.setTimeout(() => teaching && !moves.length && ghost.show(first), 500);
    }
  }
}

// ---------------------------------------------------------------- result screen
function stampSvg(word: string, ring: string) {
  return `<div class="stamp" aria-hidden="true"><svg viewBox="0 0 100 100">
  <defs>
    <path id="stampRing" d="M50 50 m-31 0 a31 31 0 1 1 62 0 a31 31 0 1 1 -62 0"/>
    <filter id="stampRough"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="2.4"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 1 1 1 0.85 1"/></feComponentTransfer></filter>
  </defs>
  <g filter="url(#stampRough)">
    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="3.4"/>
    <circle cx="50" cy="50" r="40.5" fill="none" stroke="currentColor" stroke-width="1.3"/>
    <text font-family="Manrope, sans-serif" font-weight="800" font-size="8.4" fill="currentColor"><textPath href="#stampRing" textLength="192" lengthAdjust="spacing">${ring}</textPath></text>
    <text x="50" y="${word.length > 4 ? 55 : 57}" text-anchor="middle" font-family="Newsreader, serif" font-style="italic" font-weight="800" font-size="${word.length > 4 ? 15 : 20}" fill="currentColor">${word}</text>
  </g></svg></div>`;
}

function crowdChart(c: Crowd, mine: number | null, par: number): HTMLElement {
  const box = h('div', 'crowd');
  box.append(h('p', 'section-label', 'How everyone did'));
  const keys = Object.keys(c.dist).map(Number).sort((a, b) => a - b);
  if (!keys.length) {
    box.append(h('p', 'fact', 'You are the first one here. Everyone after you gets compared to <b>you</b>.'));
    return box;
  }
  const lo = Math.min(par, ...keys);
  const hi = Math.min(Math.max(...keys, mine ?? 0), lo + 7);
  const max = Math.max(...Object.values(c.dist));
  const bars = h('div', 'bars');
  bars.style.height = '76px';
  const axis = h('div', 'axis');
  for (let m = lo; m <= hi; m++) {
    const n = c.dist[m] ?? 0;
    const b = h('div', `b${m === mine ? ' me' : ''}${m === par ? ' par' : ''}`);
    const px = n ? Math.max(6, Math.round((46 * n) / max)) : 0;
    b.innerHTML = px ? `<i style="height:${px}px"></i>` : '';
    b.title = `${n} player${n === 1 ? '' : 's'} solved in ${m}`;
    if (m === mine) {
      const you = h('span', 'you', `you${scribbleArrow}`);
      const idx = m - lo;
      you.style.bottom = `${px + 2}px`;
      if (idx < 2) {
        you.style.left = '50%';
        you.style.flexDirection = 'row-reverse';
        you.querySelector('svg')!.style.transform = 'scaleX(-1)';
      } else {
        you.style.right = '50%';
      }
      b.append(you);
    }
    bars.append(b);
    axis.append(h('span', m === par ? 'par' : '', m === par ? `${m}★` : String(m)));
  }
  box.append(bars, axis);
  const notes: string[] = [];
  if (c.players) notes.push(`<b>${c.perfect}</b> of ${c.players} hit par.`);
  const faces = Object.entries(c.firstFaces).sort((a, b) => b[1] - a[1]);
  if (faces.length) {
    const [f, n] = faces[0]!;
    notes.push(`${Math.round((100 * n) / c.players)}% started with the ${SIDE_NAME[f as Face]} layer.`);
  }
  if (notes.length) box.append(h('p', 'fact', notes.join(' ')));
  return box;
}

function leaderboard(rows: LeaderRow[]): HTMLElement {
  const ol = h('ol', 'leaders');
  ol.setAttribute('aria-label', 'Top solvers today');
  rows.slice(0, 5).forEach((r) => {
    const li = h('li', r.name === data.username ? 'me' : '', `<span>u/${r.name}</span><b>${r.moves}</b><em>${formatTime(r.ms)}</em>`);
    ol.append(li);
  });
  return ol;
}

/** Crowd chart, top 5 and community twists share one spot, as tabs, so all fit in a feed post. */
function board(n: number, par: number): HTMLElement {
  const panes: [string, HTMLElement][] = [['Everyone', crowdChart(data.crowd, n, par)]];
  if (data.top.length) panes.push(['Top 5', leaderboard(data.top)]);
  const list = craftList();
  if (list) panes.push(['Community twists', list]);
  const box = h('section', 'board');
  if (panes.length === 1) {
    box.append(panes[0]![1]);
    return box;
  }
  box.classList.add('tabbed');
  const bar = h('div', 'tabs');
  bar.setAttribute('role', 'tablist');
  const tabs = panes.map(([label, pane], i) => {
    const t = h('button', '', label);
    t.setAttribute('role', 'tab');
    t.id = `tab-${i}`;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', t.id);
    t.onclick = () => show(i);
    bar.append(t);
    return t;
  });
  const show = (k: number) => {
    tabs.forEach((t, i) => {
      t.setAttribute('aria-selected', String(i === k));
      t.tabIndex = i === k ? 0 : -1;
      panes[i]![1].hidden = i !== k;
    });
  };
  bar.addEventListener('keydown', (e) => {
    const cur = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const next = e.key === 'ArrowRight' ? cur + 1 : e.key === 'ArrowLeft' ? cur - 1 : -9;
    if (next === -9) return;
    const k = (next + tabs.length) % tabs.length;
    show(k);
    tabs[k]!.focus();
  });
  box.append(bar, ...panes.map((x) => x[1]));
  show(0);
  return box;
}

function resultScreen(n: number, ms: number, stars: number, hints: number, moves: Move[], rank: number | null, revisit = false, practice = false) {
  const p = data.puzzle;
  const me: MyRecord = data.me;
  onKey = null;
  app.innerHTML = '';
  const wrap = h('main', 'screen result');
  const perfect = n <= p.par && !hints;
  const verdict = perfect ? 'Perfect twist.' : hints ? 'Solved, with help.' : stars >= 2 ? 'So close!' : 'Solved!';
  const tag = p.kind === 'daily' ? `TWIST #${p.day}` : `BY U/${(p.author ?? '').toUpperCase()}`;

  const ticket = h('section', 'ticket');
  ticket.setAttribute('aria-label', 'Your result');
  ticket.append(h('div', 'top', `<span>${p.kind === 'daily' ? `No. ${p.day} · ${weekdayOf(p)}` : `Twist by u/${p.author}`}</span><span>${practice ? 'Practice · ' : ''}Par ${p.par}</span>`));
  const body = h('div', 'tbody');
  const kip = new Kip(perfect ? 'joy' : hints ? 'sly' : 'happy', 'sm');
  const text = h('div', 'ttext');
  text.append(
    h('h2', '', verdict),
    h('div', '', starsSvg(stars)),
    h(
      'p',
      'line',
      `<b>${n}</b> turn${n === 1 ? '' : 's'} · ${formatTime(ms)}${hints ? ` · ${hints} hint${hints > 1 ? 's' : ''}` : ''}${rank ? ` · <b>#${rank}</b> today` : ''}`,
    ),
  );
  if (practice) {
    /* the practice note below says enough */
  } else if (perfect && p.solutions > 1) text.append(h('p', 'small', `One of ${p.solutions} perfect paths.`));
  else if (perfect) text.append(h('p', 'small', 'The only perfect path. Nice.'));
  if (practice) text.append(h('p', 'small', 'Practice round. Your first solve is the one that counts.'));
  else if (me.streak) text.append(h('span', 'streak', `${ICON.flame}${me.streak}-day streak${me.bestStreak > me.streak ? ` · best ${me.bestStreak}` : ''}`));
  body.append(kip.el, text);
  ticket.append(body);
  ticket.insertAdjacentHTML('beforeend', perfect ? stampSvg('PAR!', `★ ${tag} ★ PERFECT `) : stampSvg('Solved', `★ ${tag} ★ ${n} TURNS `));

  wrap.append(masthead(p), ticket, board(n, p.par));

  const row = h('div', 'actions');
  if (!revisit && !practice && moves.length) {
    const share = key('primary', `${ICON.share}<span>Share</span>`, 'Share your result in the comments');
    share.onclick = async () => {
      share.setAttribute('disabled', '');
      const text = shareText({ title: p.title, moves: simplify(moves), par: p.par, ms, stars, hints });
      const r = await api.share(text).catch(() => ({ ok: false, reason: 'Network error' }));
      toast(r.ok ? 'Posted under the scores thread.' : r.reason ?? 'Could not post');
      share.innerHTML = r.ok ? `${ICON.share}<span>Shared</span>` : `${ICON.share}<span>Share</span>`;
      if (!r.ok) share.removeAttribute('disabled');
    };
    row.append(share);
  }
  const craftBtn = key('yellow', `${ICON.pencil}<span>Craft a twist</span>`);
  craftBtn.onclick = () => craftScreen();
  row.append(craftBtn);
  wrap.append(row);
  const again = h('button', 'textlink', 'play it again (just practice)');
  again.onclick = () => playScreen();
  wrap.append(again);
  app.append(wrap);
}

// ---------------------------------------------------------------- craft screen
function craftScreen() {
  app.innerHTML = '';
  const wrap = h('main', 'screen play craft');
  const cv = new CubeView(SOLVED);
  const net = peek(cv);
  const kip = new Kip('sly', 'sm');
  const talk = talker(kip);
  let moves: Move[] = [];
  let par = 0;
  let check = 0;

  const head = h('header', 'bar');
  const tally = h('div', 'tally');
  const right = h('div', 'right');
  right.append(soundKey());
  head.append(h('div', 'issue', '<strong>Craft</strong><small>for everyone</small>'), tally, right);
  const post = key('primary', `${ICON.pencil}<span>Post my twist</span>`);
  post.setAttribute('disabled', '');
  const postLabel = post.querySelector('span')!;
  const tip = h('p', 'swipe-tip', `${ICON.tap}<span>Swipe to mix it up</span>`);

  const measure = () => {
    const id = ++check;
    tally.innerHTML = `<span class="n">${par || '–'}</span><small>turns to fix</small>`;
    post.setAttribute('disabled', '');
    setTimeout(() => {
      if (id !== check) return;
      const r = solve(cv.getState(), { countCap: 64 });
      par = r?.distance ?? 0;
      tally.innerHTML = `<span class="n">${par}</span><small>turns to fix</small>`;
      const ok = par >= CRAFT_MIN_PAR;
      // The button says what to do next, so nobody has to guess why it is off.
      postLabel.textContent = ok ? 'Post my twist' : 'Mix it up first';
      tip.classList.toggle('gone', ok);
      if (moves.length) {
        const paths = r && r.solutions > 1 ? `${r.solutions} perfect paths.` : r ? 'Only <b>one</b> perfect path. Evil!' : '';
        talk(
          ok ? `Others must fix it in <b>${par}</b>. ${paths}`
            : par ? `Too easy: <b>${par}</b> to fix. Mix more!`
              : 'That is solved. Mix it up!',
          4200, ok ? 'sly' : 'think',
        );
      }
      if (ok) post.removeAttribute('disabled');
    }, 30);
  };
  measure();

  const turn = async (m: Move) => {
    if (moves.length >= CRAFT_MAX_MOVES && moves[moves.length - 1]![0] !== m[0]) {
      talk(`That's the ${CRAFT_MAX_MOVES}-turn limit!`, 2800, 'worried');
      return;
    }
    moves = simplify([...moves, m]);
    tock(1);
    kip.bump();
    net.turn(m);
    await cv.turn(m);
    net.set(cv.getState());
    measure();
  };
  cv.onSwipe = (m) => void turn(m);
  const tools = h('div', 'tools');
  const undo = key('small', `${ICON.undo}<span>Undo</span>`);
  undo.onclick = async () => {
    if (!moves.length) return;
    tock(0.8);
    const m = invertMove(moves.pop()!);
    net.turn(m);
    await cv.turn(m);
    net.set(cv.getState());
    measure();
  };
  const back = key('small', `${ICON.back}<span>Back</span>`);
  back.onclick = () => startScreen();
  tools.append(back, undo, post);
  onKey = padKeys((m) => void turn(m), (e) => {
    if (e.key === 'Backspace') undo.click();
  });

  post.onclick = async () => {
    post.setAttribute('disabled', '');
    const r = await api.craft({ moves }).catch(() => ({ ok: false, reason: 'Network error' }) as const);
    if (!r.ok) {
      toast(r.reason ?? 'Could not post');
      post.removeAttribute('disabled');
      return;
    }
    kip.mood('joy');
    kip.jump();
    chime();
    talk(
      api.isPreview() ? `Checked: par <b>${r.par}</b>. On Reddit this posts it for everyone.` : `Posted! Par <b>${r.par}</b>. Let's see who cracks it.`,
      0,
    );
    if ('postUrl' in r && r.postUrl) {
      const a = h('button', 'key small', `${ICON.play}<span>Open my twist</span>`);
      const url = r.postUrl;
      a.onclick = () => api.openUrl(url);
      tools.append(a);
    }
  };

  const stage = h('div', 'stage');
  stage.append(cv.el, net.el, kip.el);
  wrap.append(head, stage, tip, tools);
  app.append(wrap);
  setTimeout(() => talk('Mix it up, then post it. <b>Others fix it.</b>', 5200), 350);
}

// ---------------------------------------------------------------- boot
app.innerHTML = `<main class="screen loading"><p class="note">shuffling today's cube…</p></main>`;
api
  .init()
  .then((d) => {
    data = d;
    startScreen();
  })
  .catch((e) => {
    app.innerHTML = `<main class="screen loading"><p class="lede">Couldn't load today's twist.</p><p class="small">${String(e)}</p></main>`;
  });
