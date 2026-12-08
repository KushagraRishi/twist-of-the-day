import { describe, expect, it } from 'vitest';
import {
  apply, applyAll, canFollow, FACES, faceOf, invertMove, invertSeq, isMove, isPlausibleState, isSolved,
  makeMove, MOVE_PERM, MOVES, moveFace, moveTurns, simplify, SOLVED, STICKERS,
} from '../src/shared/cube';
import { randomCanonical, rng } from '../src/shared/daily';

const rand = rng(12345);
const randomSeq = (n: number) => Array.from({ length: n }, () => MOVES[Math.floor(rand() * 18)]!);

describe('geometry', () => {
  it('has 54 stickers with unique positions and normals', () => {
    expect(STICKERS).toHaveLength(54);
    expect(new Set(STICKERS.map((s) => `${s.pos}|${s.normal}`)).size).toBe(54);
  });
  it('centre stickers sit on face centres', () => {
    for (const s of STICKERS.filter((x) => x.row === 1 && x.col === 1)) expect(s.pos).toEqual(s.normal);
  });
  it('has 18 moves', () => expect(MOVES).toHaveLength(18));
});

describe('each move', () => {
  for (const m of MOVES) {
    it(`${m} is a permutation`, () => {
      expect(new Set(MOVE_PERM[m]).size).toBe(54);
    });
    it(`${m} keeps all centres fixed`, () => {
      const s = apply(SOLVED, m);
      for (const f of FACES) expect(faceOf(s, f)[4]).toBe(f);
    });
    it(`${m} moves exactly 20 stickers (quarter/half turn of one layer)`, () => {
      const p = MOVE_PERM[m]!;
      let moved = 0;
      for (let i = 0; i < 54; i++) if (p[i] !== i) moved++;
      expect(moved).toBe(20);
    });
    it(`${m} leaves the opposite face untouched`, () => {
      const opp: Record<string, string> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
      const s = apply(SOLVED, m);
      expect(faceOf(s, opp[moveFace(m)] as never).join('')).toBe(opp[moveFace(m)]!.repeat(9));
    });
    it(`${m} keeps its own face a single colour on a solved cube`, () => {
      const f = moveFace(m);
      expect(faceOf(apply(SOLVED, m), f).join('')).toBe(f.repeat(9));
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
    expect(faceOf(s, 'F').slice(0, 3).join('')).toBe('RRR');
    expect(faceOf(s, 'L').slice(0, 3).join('')).toBe('FFF');
  });
  it('R moves the front right column up to the top', () => {
    const s = apply(SOLVED, 'R');
    const u = faceOf(s, 'U');
    expect([u[2], u[5], u[8]].join('')).toBe('FFF');
  });
  it('F moves the top bottom-row onto the right face', () => {
    const s = apply(SOLVED, 'F');
    const r = faceOf(s, 'R');
    expect([r[0], r[3], r[6]].join('')).toBe('UUU');
  });
  it('D moves the front bottom row to the right face', () => {
    const s = apply(SOLVED, 'D');
    expect(faceOf(s, 'R').slice(6).join('')).toBe('FFF');
  });
  it('L moves the front left column down to the bottom', () => {
    const s = apply(SOLVED, 'L');
    const d = faceOf(s, 'D');
    expect([d[0], d[3], d[6]].join('')).toBe('FFF');
  });
  it('B moves the top back row onto the left face', () => {
    const s = apply(SOLVED, 'B');
    const l = faceOf(s, 'L');
    expect([l[0], l[3], l[6]].join('')).toBe('UUU');
  });
  it('the sexy move (R U R\' U\') has order 6', () => {
    const seq = ['R', 'U', "R'", "U'"];
    let s = SOLVED;
    for (let i = 0; i < 6; i++) s = applyAll(s, seq);
    expect(s).toBe(SOLVED);
    expect(applyAll(SOLVED, seq)).not.toBe(SOLVED);
  });
  it('the T-perm is its own inverse and swaps two corners and two edges', () => {
    const t = "R U R' U' R' F R2 U' R' U' R U R' F'".split(' ');
    const once = applyAll(SOLVED, t);
    expect(once).not.toBe(SOLVED);
    expect(applyAll(once, t)).toBe(SOLVED);
    // Only the top layer changes.
    expect(faceOf(once, 'D').join('')).toBe('D'.repeat(9));
  });
  it('the superflip-style checkerboard (R2 L2 U2 D2 F2 B2) has order 2', () => {
    const c = 'R2 L2 U2 D2 F2 B2'.split(' ');
    const s = applyAll(SOLVED, c);
    expect(faceOf(s, 'U').join('')).toBe('UDUDUDUDU');
    expect(applyAll(s, c)).toBe(SOLVED);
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
    expect(isPlausibleState('U'.repeat(54))).toBe(false);
    expect(isPlausibleState(SOLVED.slice(1))).toBe(false);
    expect(isPlausibleState(null)).toBe(false);
  });
  it('isSolved', () => {
    expect(isSolved(SOLVED)).toBe(true);
    expect(isSolved(apply(SOLVED, 'F'))).toBe(false);
  });
});
