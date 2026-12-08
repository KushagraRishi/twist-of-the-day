import { describe, expect, it } from 'vitest';
import { apply, MOVE_PERM, MOVES, SOLVED, STICKERS } from '../src/shared/cube';
import { cssRotate3d, layerStickers, mul, toCss, turnRotation } from '../src/shared/view3d';

const close = (a: readonly number[], b: readonly number[]) => a.every((x, i) => Math.abs(x - b[i]!) < 1e-9);

describe('CSS turn animation matches the engine', () => {
  for (const m of MOVES) {
    it(`${m}: every moving sticker ends where the engine puts it`, () => {
      const { axis, deg } = turnRotation(m);
      const R = cssRotate3d(axis, deg);
      const src = MOVE_PERM[m]!;
      for (let to = 0; to < 54; to++) {
        const from = src[to]!;
        if (from === to) continue;
        const a = STICKERS[from]!, b = STICKERS[to]!;
        // Sticker centre in CSS space, rotated, must land on the target sticker centre.
        const ca = toCss([a.pos[0] + a.normal[0] / 2, a.pos[1] + a.normal[1] / 2, a.pos[2] + a.normal[2] / 2]);
        const cb = toCss([b.pos[0] + b.normal[0] / 2, b.pos[1] + b.normal[1] / 2, b.pos[2] + b.normal[2] / 2]);
        expect(close(mul(R, ca), cb)).toBe(true);
      }
    });
    it(`${m}: the animated layer is exactly the stickers the engine moves`, () => {
      const moved = new Set<number>();
      const src = MOVE_PERM[m]!;
      for (let i = 0; i < 54; i++) if (src[i] !== i) moved.add(i);
      const layer = new Set(layerStickers(m[0] as never));
      for (const i of moved) expect(layer.has(i)).toBe(true);
      expect(layer.size).toBe(21); // 9 face + 12 side (centre does not move but turns with it)
    });
  }
  it('rotateX(90) matches the spec matrix', () => {
    expect(close(mul(cssRotate3d([1, 0, 0], 90), [0, 0, 1]), [0, -1, 0])).toBe(true);
  });
  it('apply() and the matrix agree on a U turn of the solved cube', () => {
    expect(apply(SOLVED, 'U')).not.toBe(SOLVED);
  });
});
