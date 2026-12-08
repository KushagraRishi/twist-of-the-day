// Maths for drawing the cube with CSS 3D transforms.
// World space: x right, y up, z towards the viewer. CSS space: y points down.

import { FRAMES, moveFace, moveTurns, STICKERS, type Face, type Move, type Sticker, type Vec } from './cube';

export type Mat3 = [number, number, number, number, number, number, number, number, number];

/** The rotation matrix CSS uses for rotate3d(x, y, z, angle) (CSS Transforms 2 spec). */
export function cssRotate3d(axis: Vec, deg: number): Mat3 {
  const len = Math.hypot(...axis);
  const [x, y, z] = [axis[0] / len, axis[1] / len, axis[2] / len];
  const a = (deg * Math.PI) / 180;
  const s = Math.sin(a / 2);
  const c = Math.cos(a / 2);
  const sc = s * c;
  const s2 = s * s;
  return [
    1 - 2 * (y * y + z * z) * s2, 2 * (x * y * s2 - z * sc), 2 * (x * z * s2 + y * sc),
    2 * (x * y * s2 + z * sc), 1 - 2 * (x * x + z * z) * s2, 2 * (y * z * s2 - x * sc),
    2 * (x * z * s2 - y * sc), 2 * (y * z * s2 + x * sc), 1 - 2 * (x * x + y * y) * s2,
  ];
}

export const mul = (m: Mat3, v: Vec): Vec => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

export const toCss = (v: Vec): Vec => [v[0], -v[1], v[2]];

/**
 * The CSS rotate3d() that animates a face turn the same way the engine turns it.
 * World clockwise (seen from outside) is -90deg about the face normal; flipping y
 * flips handedness, so in CSS it is +90deg about the y-flipped normal.
 */
export function turnRotation(move: Move): { axis: Vec; deg: number } {
  const n = FRAMES[moveFace(move)].n;
  const t = moveTurns(move);
  const deg = t === 3 ? -90 : t * 90;
  return { axis: toCss(n), deg };
}

/** Base CSS transform that puts one sticker on the cube surface. */
export function stickerTransform(s: Sticker, size: number): string {
  const [x, y, z] = toCss(s.pos);
  const [nx, ny, nz] = toCss(s.normal);
  // Cubie centres are at +-1, half a sticker from the middle; the face is one sticker out.
  const tx = ((x + nx) * size) / 2;
  const ty = ((y + ny) * size) / 2;
  const tz = ((z + nz) * size) / 2;
  const n = s.normal;
  const rot =
    n[2] === 1 ? '' :
    n[2] === -1 ? 'rotateY(180deg)' :
    n[0] === 1 ? 'rotateY(90deg)' :
    n[0] === -1 ? 'rotateY(-90deg)' :
    n[1] === 1 ? 'rotateX(90deg)' : 'rotateX(-90deg)';
  return `translate3d(${tx}px, ${ty}px, ${tz}px) ${rot}`;
}

/** Stickers that move when this layer turns (its 4 plus the 8 around it). */
export function layerStickers(face: Face): number[] {
  const n = FRAMES[face].n;
  return STICKERS.filter((s) => s.pos[0] * n[0] + s.pos[1] * n[1] + s.pos[2] * n[2] === 1).map((s) => s.index);
}
