// Cube engine: 54 stickers, 18 face moves, all built from 3D geometry
// (no hand-typed permutation tables, so there is nothing to mistype).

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
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const pos = add(add(n, scale(right, col - 1)), scale(up, 1 - row));
        out.push({ index: f * 9 + row * 3 + col, face, row, col, pos, normal: n });
      }
    }
  });
  return out;
})();

const STICKER_BY_KEY = new Map(STICKERS.map((s) => [key(s.pos, s.normal), s.index]));

/** Rotate v by -90 degrees about axis a (clockwise when looking at the face a points out of). */
function rotateCW(v: Vec, a: Vec): Vec {
  // Rodrigues with angle -90deg: v' = v*cos + (a x v)*sin + a(a.v)(1-cos), cos=0, sin=-1
  const cross: Vec = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
  const d = dot(a, v);
  return [-cross[0] + a[0] * d, -cross[1] + a[1] * d, -cross[2] + a[2] * d];
}

export type Move = string; // e.g. "U", "U'", "U2"
export const MOVES: readonly Move[] = FACES.flatMap((f) => [f, `${f}2`, `${f}'`]);

/** src[i] = which old sticker lands on position i after the move. */
const QUARTER: Record<Face, Int8Array> = Object.fromEntries(
  FACES.map((face) => {
    const n = FRAMES[face].n;
    const src = new Int8Array(54);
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
  const out = new Int8Array(54);
  for (let i = 0; i < 54; i++) out[i] = a[b[i]!]!;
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

/** Cube state: 54 sticker colours, written as the face letter of their home face. */
export type State = string;
export const SOLVED: State = FACES.map((f) => f.repeat(9)).join('');

export function apply(state: State, move: Move): State {
  const p = MOVE_PERM[move];
  if (!p) throw new Error(`unknown move ${move}`);
  let out = '';
  for (let i = 0; i < 54; i++) out += state[p[i]!];
  return out;
}

export const applyAll = (state: State, moves: readonly Move[]): State => moves.reduce(apply, state);
export const invertSeq = (moves: readonly Move[]): Move[] => [...moves].reverse().map(invertMove);
export const isSolved = (s: State) => s === SOLVED;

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

/** Sticker colours of one face as a 3x3 grid (row-major). */
export const faceOf = (s: State, f: Face): string[] => {
  const i = FACES.indexOf(f) * 9;
  return s.slice(i, i + 9).split('');
};

/** Sanity check for untrusted states: right counts of each colour, centres fixed. */
export function isPlausibleState(s: unknown): s is State {
  if (typeof s !== 'string' || s.length !== 54) return false;
  for (const f of FACES) {
    if (s.split(f).length - 1 !== 9) return false;
    if (s[FACES.indexOf(f) * 9 + 4] !== f) return false;
  }
  return true;
}
