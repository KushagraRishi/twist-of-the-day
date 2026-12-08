import { describe, expect, it } from 'vitest';
import {
  apply, applyAll, canFollow, FACES, faceOf, invertMove, invertSeq, isMove, isPlausibleState, isSolved,
  makeMove, MOVE_PERM, MOVES, moveFace, moveTurns, normalize, simplify, SOLVE_MOVES, SOLVED, STICKERS, swipeFor, swipeMove,
  type SwipeDir,
} from '../src/shared/cube';
import { randomCanonical, rng } from '../src/shared/daily';

const rand = rng(12345);
const randomSeq = (n: number) => Array.from({ length: n }, () => MOVES[Math.floor(rand() * 18)]!);

describe('geometry', () => {
  it('has 24 stickers with unique positions and normals', () => {
    expect(STICKERS).toHaveLength(24);
    expect(new Set(STICKERS.map((s) => `${s.pos}|${s.normal}`)).size).toBe(24);
  });
  it('every sticker sits on a corner piece (no middles on a 2x2)', () => {
    for (const s of STICKERS) expect(s.pos.map(Math.abs)).toEqual([1, 1, 1]);
  });
  it('has 18 moves, 9 of them enough for searching', () => {
    expect(MOVES).toHaveLength(18);
    expect(SOLVE_MOVES).toHaveLength(9);
  });
});

describe('each move', () => {
  for (const m of MOVES) {
    it(`${m} is a permutation`, () => {
      expect(new Set(MOVE_PERM[m]).size).toBe(24);
    });
    it(`${m} moves exactly 12 stickers (one layer: 4 on its face, 8 around it)`, () => {
      const p = MOVE_PERM[m]!;
      let moved = 0;
      for (let i = 0; i < 24; i++) if (p[i] !== i) moved++;
      expect(moved).toBe(12);
    });
    it(`${m} leaves the opposite face untouched`, () => {
      const opp: Record<string, string> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
      const s = apply(SOLVED, m);
      expect(faceOf(s, opp[moveFace(m)] as never).join('')).toBe(opp[moveFace(m)]!.repeat(4));
    });
    it(`${m} keeps its own face a single colour on a solved cube`, () => {
      const f = moveFace(m);
      expect(faceOf(apply(SOLVED, m), f).join('')).toBe(f.repeat(4));
    });
    it(`${m} followed by its inverse is the identity`, () => {
      const s = applyAll(SOLVED, randomSeq(10));
      expect(apply(apply(s, m), invertMove(m))).toBe(s);
    });
    it(`${m} has the right order`, () => {
      const order = moveTurns(m) === 2 ? 2 : 4;
      let s = applyAll(SOLVED, randomSeq(8));
      const start = s;
      for (let i = 1; i < order; i++) {
        s = apply(s, m);
        expect(s).not.toBe(start);
      }
      expect(apply(s, m)).toBe(start);
    });
  }
});

describe('turn direction (checked against the standard notation)', () => {
  it('U moves the front top row to the left face', () => {
    // After U (clockwise from above), the F top row shows what was on R.
    const s = apply(SOLVED, 'U');
    expect(faceOf(s, 'F').slice(0, 2).join('')).toBe('RR');
    expect(faceOf(s, 'L').slice(0, 2).join('')).toBe('FF');
  });
  it('R moves the front right column up to the top', () => {
    const u = faceOf(apply(SOLVED, 'R'), 'U');
    expect([u[1], u[3]].join('')).toBe('FF');
  });
  it('F moves the top bottom-row onto the right face', () => {
    const r = faceOf(apply(SOLVED, 'F'), 'R');
    expect([r[0], r[2]].join('')).toBe('UU');
  });
  it('D moves the front bottom row to the right face', () => {
    expect(faceOf(apply(SOLVED, 'D'), 'R').slice(2).join('')).toBe('FF');
  });
  it('L moves the front left column down to the bottom', () => {
    const d = faceOf(apply(SOLVED, 'L'), 'D');
    expect([d[0], d[2]].join('')).toBe('FF');
  });
  it('B moves the top back row onto the left face', () => {
    const l = faceOf(apply(SOLVED, 'B'), 'L');
    expect([l[0], l[2]].join('')).toBe('UU');
  });
  it('the sexy move (R U R\' U\') has order 6', () => {
    const seq = ['R', 'U', "R'", "U'"];
    let s = SOLVED;
    for (let i = 0; i < 6; i++) s = applyAll(s, seq);
    expect(s).toBe(SOLVED);
    expect(applyAll(SOLVED, seq)).not.toBe(SOLVED);
  });
  it('the T-perm is its own inverse and only changes the top layer', () => {
    const t = "R U R' U' R' F R2 U' R' U' R U R' F'".split(' ');
    const once = applyAll(SOLVED, t);
    expect(once).not.toBe(SOLVED);
    expect(applyAll(once, t)).toBe(SOLVED);
    expect(faceOf(once, 'D').join('')).toBe('D'.repeat(4));
  });
});

describe('a 2x2 has no fixed middles', () => {
  it('turning one layer and the opposite layer the same way turns the whole cube', () => {
    for (const [a, b] of [['R', "L'"], ['U', "D'"], ['F', "B'"]] as const) {
      const s = applyAll(SOLVED, [a, b]);
      expect(s).not.toBe(SOLVED); // the colours moved to other sides
      expect(isSolved(s)).toBe(true); // but every side is still one colour
      expect(normalize(s)).toBe(SOLVED);
    }
  });
  it('three half turns of the whole cube bring every sticker home', () => {
    expect(applyAll(SOLVED, 'R2 L2 U2 D2 F2 B2'.split(' '))).toBe(SOLVED);
  });
  it('normalize leaves U, R, F scrambles alone', () => {
    for (let i = 0; i < 20; i++) {
      const s = applyAll(SOLVED, Array.from({ length: 12 }, () => SOLVE_MOVES[Math.floor(rand() * 9)]!));
      expect(normalize(s)).toBe(s);
    }
  });
  for (let i = 0; i < 30; i++) {
    it(`normalize ${i}: a renamed cube needs the same turns`, () => {
      const seq = randomSeq(1 + (i % 14));
      const s = applyAll(SOLVED, seq);
      const n = normalize(s);
      expect(isPlausibleState(n)).toBe(true);
      // Undoing the scramble solves both.
      expect(isSolved(applyAll(n, invertSeq(seq)))).toBe(true);
      // The back-bottom-left corner is home, so only U, R, F turns are needed from here.
      expect([n[14], n[23], n[18]].join('')).toBe('DBL');
    });
  }
});

describe('swiping a sticker turns the layer that holds it', () => {
  const dirs: SwipeDir[] = ['left', 'right', 'up', 'down'];
  for (const st of STICKERS) {
    for (const dir of dirs) {
      it(`sticker ${st.index} (${st.face}) pushed ${dir}`, () => {
        const m = swipeMove(st.index, dir);
        expect(isMove(m)).toBe(true);
        const src = MOVE_PERM[m]!;
        // The pushed sticker is in the layer that turns...
        const to = [...src].indexOf(st.index);
        expect(to).not.toBe(st.index);
        // ...and it travels the way the finger went: it leaves its face for the next face over.
        const fr = { left: [-1, 'right'], right: [1, 'right'], up: [1, 'up'], down: [-1, 'up'] } as const;
        const [sign, axis] = fr[dir];
        const target = STICKERS[to]!;
        expect(target.face).not.toBe(st.face);
        // Its new face normal is the push direction.
        const frames = { U: { up: [0, 0, -1], right: [1, 0, 0] }, R: { up: [0, 1, 0], right: [0, 0, -1] }, F: { up: [0, 1, 0], right: [1, 0, 0] }, D: { up: [0, 0, 1], right: [1, 0, 0] }, L: { up: [0, 1, 0], right: [0, 0, 1] }, B: { up: [0, 1, 0], right: [-1, 0, 0] } } as const;
        const d = frames[st.face][axis].map((x) => x * sign + 0); // + 0 turns -0 into 0
        expect([...target.normal]).toEqual(d);
      });
    }
  }
  it('every turn can be shown as a push on the three sides the camera shows', () => {
    for (const m of MOVES) {
      const sw = swipeFor(m)!;
      expect(sw).not.toBeNull();
      expect(['F', 'R', 'U']).toContain(STICKERS[sw.from]!.face);
      expect(STICKERS[sw.to]!.face).toBe(STICKERS[sw.from]!.face); // the path stays on one side
      const quarter = m.endsWith('2') ? m[0]! : m;
      expect(swipeMove(sw.from, sw.dir)).toBe(quarter);
    }
  });
  it('opposite pushes are inverse turns', () => {
    for (const st of STICKERS) {
      expect(swipeMove(st.index, 'left')).toBe(invertMove(swipeMove(st.index, 'right')));
      expect(swipeMove(st.index, 'up')).toBe(invertMove(swipeMove(st.index, 'down')));
    }
  });
});

describe('sequences', () => {
  for (let i = 0; i < 40; i++) {
    it(`random sequence ${i} undone by its inverse`, () => {
      const seq = randomSeq(1 + (i % 25));
      expect(applyAll(applyAll(SOLVED, seq), invertSeq(seq))).toBe(SOLVED);
    });
  }
  for (let i = 0; i < 30; i++) {
    it(`simplify ${i} keeps the same effect and never repeats a face`, () => {
      const seq = randomSeq(30);
      const s = simplify(seq);
      expect(applyAll(SOLVED, s)).toBe(applyAll(SOLVED, seq));
      for (let k = 1; k < s.length; k++) expect(moveFace(s[k]!)).not.toBe(moveFace(s[k - 1]!));
      expect(s.length).toBeLessThanOrEqual(seq.length);
    });
  }
  it('simplify cancels R R\'', () => expect(simplify(['R', "R'"])).toEqual([]));
  it('simplify merges R R into R2', () => expect(simplify(['R', 'R'])).toEqual(['R2']));
  it('simplify merges R2 R into R\'', () => expect(simplify(['R2', 'R'])).toEqual(["R'"]));
  it('simplify cascades', () => expect(simplify(['U', 'R', "R'", "U'"])).toEqual([]));
});

describe('helpers', () => {
  it('makeMove wraps turns', () => {
    expect(makeMove('U', 5)).toBe('U');
    expect(makeMove('U', -1)).toBe("U'");
    expect(() => makeMove('U', 4)).toThrow();
  });
  it('isMove rejects junk', () => {
    expect(isMove('U')).toBe(true);
    expect(isMove('X')).toBe(false);
    expect(isMove(3)).toBe(false);
    expect(isMove("u'")).toBe(false);
  });
  it('canFollow blocks same face and wrong opposite order', () => {
    expect(canFollow('U', 'U2')).toBe(false);
    expect(canFollow('U', 'D')).toBe(true);
    expect(canFollow('D', 'U')).toBe(false);
    expect(canFollow(null, 'B')).toBe(true);
  });
  it('random canonical sequences obey canFollow', () => {
    const next = rng(9);
    for (let i = 0; i < 50; i++) {
      const s = randomCanonical(12, next);
      for (let k = 1; k < s.length; k++) expect(canFollow(s[k - 1]!, s[k]!)).toBe(true);
    }
  });
  it('isPlausibleState accepts scrambles and rejects junk', () => {
    expect(isPlausibleState(SOLVED)).toBe(true);
    expect(isPlausibleState(applyAll(SOLVED, randomSeq(20)))).toBe(true);
    expect(isPlausibleState('U'.repeat(24))).toBe(false);
    expect(isPlausibleState(SOLVED.slice(1))).toBe(false);
    expect(isPlausibleState(null)).toBe(false);
  });
  it('isSolved', () => {
    expect(isSolved(SOLVED)).toBe(true);
    expect(isSolved(apply(SOLVED, 'F'))).toBe(false);
    expect(isSolved('x')).toBe(false);
  });
});
