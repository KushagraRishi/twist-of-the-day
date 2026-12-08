// Cube engine for the 2x2 pocket cube: 24 stickers, 18 layer moves, all built from
// 3D geometry (no hand-typed permutation tables, so there is nothing to mistype).
// A 2x2 has no fixed middles: every piece is a corner and every layer can turn.

export type Vec = readonly [number, number, number];
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACES)[number];

interface FaceFrame {
  n: Vec; // outward normal
  up: Vec; // screen up when looking at the face from outside
  right: Vec; // screen right when looking at the face from outside
}

export const FRAMES: Record<Face, FaceFrame> = {
  U: { n: [0, 1, 0], up: [0, 0, -1], right: [1, 0, 0] },
  R: { n: [1, 0, 0], up: [0, 1, 0], right: [0, 0, -1] },
  F: { n: [0, 0, 1], up: [0, 1, 0], right: [1, 0, 0] },
  D: { n: [0, -1, 0], up: [0, 0, 1], right: [1, 0, 0] },
  L: { n: [-1, 0, 0], up: [0, 1, 0], right: [0, 0, 1] },
  B: { n: [0, 0, -1], up: [0, 1, 0], right: [-1, 0, 0] },
};

export interface Sticker {
  index: number;
  face: Face;
  row: number;
  col: number;
  pos: Vec; // centre of the cubie this sticker sits on
  normal: Vec;
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const key = (p: Vec, n: Vec) => `${p.join(',')}|${n.join(',')}`;

export const STICKERS: readonly Sticker[] = (() => {
  const out: Sticker[] = [];
  FACES.forEach((face, f) => {
    const { n, up, right } = FRAMES[face];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        // Cubie centres sit at +-1 on every axis.
        const pos = add(add(n, scale(right, col * 2 - 1)), scale(up, 1 - row * 2));
        out.push({ index: f * 4 + row * 2 + col, face, row, col, pos, normal: n });
      }
    }
  });
  return out;
})();

/** Number of stickers. */
export const N = STICKERS.length;

const STICKER_BY_KEY = new Map(STICKERS.map((s) => [key(s.pos, s.normal), s.index]));

/** Rotate v by -90 degrees about axis a (clockwise when looking at the face a points out of). */
function rotateCW(v: Vec, a: Vec): Vec {
  // Rodrigues with angle -90deg: v' = v*cos + (a x v)*sin + a(a.v)(1-cos), cos=0, sin=-1
  const cross: Vec = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
  const d = dot(a, v);
  return [-cross[0] + a[0] * d, -cross[1] + a[1] * d, -cross[2] + a[2] * d];
}

export type Move = string; // e.g. "U", "U'", "U2"
/** Every turn a player can make: 6 layers, 3 amounts each. */
export const MOVES: readonly Move[] = FACES.flatMap((f) => [f, `${f}2`, `${f}'`]);
/**
 * On a 2x2, turning one layer is the same as turning the opposite layer the other
 * way and then turning the whole cube. So searches only need the U, R and F layers
 * (the back-bottom-left corner never moves): 9 moves instead of 18.
 */
export const SOLVE_MOVES: readonly Move[] = (['U', 'R', 'F'] as const).flatMap((f) => [f, `${f}2`, `${f}'`]);

/** src[i] = which old sticker lands on position i after the move. */
const QUARTER: Record<Face, Int8Array> = Object.fromEntries(
  FACES.map((face) => {
    const n = FRAMES[face].n;
    const src = new Int8Array(N);
    for (const s of STICKERS) src[s.index] = s.index;
    for (const s of STICKERS) {
      if (dot(s.pos, n) !== 1) continue;
      const to = STICKER_BY_KEY.get(key(rotateCW(s.pos, n), rotateCW(s.normal, n)));
      if (to === undefined) throw new Error('bad geometry');
      src[to] = s.index;
    }
    return [face, src];
  }),
) as Record<Face, Int8Array>;

function compose(a: Int8Array, b: Int8Array): Int8Array {
  // apply a, then b
  const out = new Int8Array(N);
  for (let i = 0; i < N; i++) out[i] = a[b[i]!]!;
  return out;
}

export const MOVE_PERM: Record<Move, Int8Array> = {};
for (const f of FACES) {
  const q = QUARTER[f];
  MOVE_PERM[f] = q;
  MOVE_PERM[`${f}2`] = compose(q, q);
  MOVE_PERM[`${f}'`] = compose(compose(q, q), q);
}

export const moveFace = (m: Move): Face => m[0] as Face;
export const moveTurns = (m: Move): 1 | 2 | 3 => (m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1);
export const makeMove = (f: Face, turns: number): Move => {
  const t = ((turns % 4) + 4) % 4;
  if (t === 0) throw new Error('identity is not a move');
  return t === 1 ? f : t === 2 ? `${f}2` : `${f}'`;
};
export const invertMove = (m: Move): Move => makeMove(moveFace(m), 4 - moveTurns(m));
export const isMove = (m: unknown): m is Move => typeof m === 'string' && m in MOVE_PERM;

/** Cube state: 24 sticker colours, written as the face letter of their home face. */
export type State = string;
export const SOLVED: State = FACES.map((f) => f.repeat(4)).join('');

export function apply(state: State, move: Move): State {
  const p = MOVE_PERM[move];
  if (!p) throw new Error(`unknown move ${move}`);
  let out = '';
  for (let i = 0; i < N; i++) out += state[p[i]!];
  return out;
}

export const applyAll = (state: State, moves: readonly Move[]): State => moves.reduce(apply, state);
export const invertSeq = (moves: readonly Move[]): Move[] => [...moves].reverse().map(invertMove);
/** Solved means every side is one colour. Which colour is on top does not matter. */
export const isSolved = (s: State) => {
  if (s.length !== N) return false;
  for (let f = 0; f < 6; f++) {
    const c = s[f * 4];
    if (s[f * 4 + 1] !== c || s[f * 4 + 2] !== c || s[f * 4 + 3] !== c) return false;
  }
  return true;
};

const OPPOSITE: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
const AXIS_ORDER: Record<Face, number> = { U: 0, D: 1, R: 0, L: 1, F: 0, B: 1 };

/**
 * Canonical sequences never turn the same face twice in a row, and turn opposite
 * faces in one fixed order (U before D, R before L, F before B). Every position
 * has an optimal canonical solution, so searches only need these.
 */
export function canFollow(prev: Move | null, next: Move): boolean {
  if (prev === null) return true;
  const a = moveFace(prev);
  const b = moveFace(next);
  if (a === b) return false;
  if (OPPOSITE[a] === b && AXIS_ORDER[a] > AXIS_ORDER[b]) return false;
  return true;
}

/** Merge adjacent turns of the same face (R R -> R2, R R' -> nothing). */
export function simplify(moves: readonly Move[]): Move[] {
  const out: Move[] = [];
  for (const m of moves) {
    const last = out[out.length - 1];
    if (last && moveFace(last) === moveFace(m)) {
      out.pop();
      const t = (moveTurns(last) + moveTurns(m)) % 4;
      if (t) out.push(makeMove(moveFace(m), t));
    } else out.push(m);
  }
  return out;
}

/** Sticker colours of one face as a 2x2 grid (row-major). */
export const faceOf = (s: State, f: Face): string[] => {
  const i = FACES.indexOf(f) * 4;
  return s.slice(i, i + 4).split('');
};

const DBL = (['D', 'B', 'L'] as const).map((f) => STICKERS.find((s) => s.face === f && s.pos.every((x) => x === -1))!.index);

/**
 * Rename the colours so the back-bottom-left corner reads as "home". The result
 * needs exactly the same turns to solve, and is reachable with U, R and F turns
 * alone, which is what the solver searches. A cube that only ever had U, R and F
 * turned is returned unchanged.
 */
export function normalize(s: State): State {
  const [d, b, l] = DBL.map((i) => s[i] as Face);
  if (d === 'D' && b === 'B' && l === 'L') return s;
  const map: Record<string, string> = {};
  const pairs: [Face | undefined, Face][] = [[d, 'D'], [b, 'B'], [l, 'L']];
  for (const [from, to] of pairs) {
    if (!from || !(from in OPPOSITE)) return s;
    map[from] = to;
    map[OPPOSITE[from]] = OPPOSITE[to];
  }
  if (Object.keys(map).length !== 6) return s;
  let out = '';
  for (let i = 0; i < N; i++) out += map[s[i]!] ?? s[i];
  return out;
}

/** Sanity check for untrusted states: the right length and four of each colour. */
export function isPlausibleState(s: unknown): s is State {
  if (typeof s !== 'string' || s.length !== N) return false;
  for (const f of FACES) if (s.split(f).length - 1 !== 4) return false;
  return true;
}

export type SwipeDir = 'left' | 'right' | 'up' | 'down';

/**
 * The turn a finger makes when it pushes one sticker along its face. The sticker's
 * own row or column follows the finger; the layer that turns is the one holding it.
 * Directions are as seen looking straight at that face from outside.
 */
export function swipeMove(sticker: number, dir: SwipeDir): Move {
  const s = STICKERS[sticker]!;
  const fr = FRAMES[s.face];
  const d: Vec = dir === 'right' ? fr.right : dir === 'left' ? scale(fr.right, -1) : dir === 'up' ? fr.up : scale(fr.up, -1);
  const n = s.normal;
  // Turning about w = n x d carries the face normal towards d (right-hand rule).
  const w: Vec = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
  const side = dot(s.pos, w); // +1: the layer on the w side, -1: the opposite layer
  const normal: Vec = side > 0 ? w : scale(w, -1);
  const face = FACES.find((f) => FRAMES[f].n.every((x, i) => x === normal[i]))!;
  // Right-handed about w is counterclockwise seen from the w side, clockwise from the other.
  return side > 0 ? `${face}'` : face;
}

const DIRS: readonly SwipeDir[] = ['right', 'left', 'up', 'down'];

/**
 * A finger path that makes this turn: push sticker `from` towards its neighbour
 * `to` on the same face. Looks on the given faces in order (by default the three
 * the home camera shows). A half turn returns the quarter-turn push, to do twice.
 */
export function swipeFor(m: Move, faces: readonly Face[] = ['F', 'R', 'U']): { from: number; to: number; dir: SwipeDir } | null {
  const quarter = moveTurns(m) === 2 ? moveFace(m) : m;
  for (const face of faces) {
    for (const s of STICKERS) {
      if (s.face !== face) continue;
      for (const dir of DIRS) {
        // The neighbour the sticker is pushed towards must be on this face.
        const ok = dir === 'right' ? s.col === 0 : dir === 'left' ? s.col === 1 : dir === 'up' ? s.row === 1 : s.row === 0;
        if (!ok || swipeMove(s.index, dir) !== quarter) continue;
        const to = dir === 'right' ? s.index + 1 : dir === 'left' ? s.index - 1 : dir === 'up' ? s.index - 2 : s.index + 2;
        return { from: s.index, to, dir };
      }
    }
  }
  return null;
}
