// The 3D cube, drawn with CSS transforms: 24 sticker tiles, a turning layer
// animated with the same rotation the engine applies (proven in view3d.test.ts).
// The cube is the control: push a sticker and its row or column turns.

import { apply, FRAMES, moveFace, STICKERS, swipeMove, type Face, type Move, type State, type SwipeDir } from '../shared/cube';
import { layerStickers, stickerTransform, turnRotation } from '../shared/view3d';

export const COLOR: Record<Face, string> = {
  U: '#f4f1e8', D: '#ffd83d', F: '#2ec27e', B: '#3a86ff', R: '#d8283c', L: '#ff8a1c',
};
/** Sides are named by where they are, because on a 2x2 no colour is fixed to a side. */
export const SIDE_NAME: Record<Face, string> = { U: 'top', D: 'bottom', F: 'front', B: 'back', R: 'right', L: 'left' };

const TURN_MS = 190;

export class CubeView {
  readonly el: HTMLElement;
  private cube: HTMLElement;
  private tiles: HTMLElement[] = [];
  private base: string[] = [];
  private state: State;
  private queue: Promise<void> = Promise.resolve();
  private yaw = -38;
  private pitch = -26;
  private size: number;
  /** Called when a finger pushes a sticker: the turn that follows the finger. */
  onSwipe: ((move: Move) => void) | null = null;
  /** Called whenever the camera moves, so a second view can follow. */
  onView: ((yaw: number, pitch: number, smooth: boolean) => void) | null = null;

  constructor(state: State, size = 78, orbit = true) {
    this.state = state;
    this.size = size;
    this.el = document.createElement('div');
    this.el.className = 'scene';
    const zoom = document.createElement('div');
    zoom.className = 'zoom';
    this.cube = document.createElement('div');
    this.cube.className = 'cube';
    zoom.appendChild(this.cube);
    this.el.appendChild(zoom);
    for (const s of STICKERS) {
      const t = document.createElement('div');
      t.className = 'tile';
      t.dataset.i = String(s.index);
      t.style.width = t.style.height = `${size}px`;
      t.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
      const b = stickerTransform(s, size);
      this.base.push(b);
      t.style.transform = b;
      const face = document.createElement('i');
      t.appendChild(face);
      this.cube.appendChild(t);
      this.tiles.push(t);
    }
    this.paint();
    this.orient();
    if (orbit) this.enableOrbit();
  }

  /** Point the camera somewhere (used by the little back-view cube). */
  setView(yaw: number, pitch: number, smooth = false) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.orient(smooth);
  }

  getState() {
    return this.state;
  }

  /** Jump to a state without animation (and finish any pending turns first). */
  async set(state: State) {
    await this.queue;
    this.state = state;
    this.paint();
  }

  /** Animate one turn. Turns queue up, so fast taps play in order. */
  turn(move: Move): Promise<void> {
    this.queue = this.queue.then(() => this.animate(move));
    return this.queue;
  }

  highlight(face: Face | null) {
    const on = new Set(face ? layerStickers(face) : []);
    this.tiles.forEach((t, i) => t.classList.toggle('lit', on.has(i)));
    this.cube.classList.toggle('focus', on.size > 0);
  }

  resetView() {
    this.yaw = -38;
    this.pitch = -26;
    this.orient(true);
  }

  /** Where a sticker is on screen right now (centre point, in viewport pixels). */
  tilePoint(i: number): { x: number; y: number } {
    const r = this.tiles[i]!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /** True when the camera is in its home pose (top, front and right sides showing). */
  isHome() {
    return this.yaw === -38 && this.pitch === -26;
  }

  /**
   * Which way along its face a drag pushes a sticker. The face's own "right" and
   * "up" are measured on screen from its neighbouring stickers, so this is right
   * for any camera angle and with perspective.
   */
  private dragDir(i: number, dx: number, dy: number): SwipeDir | null {
    const s = STICKERS[i]!;
    const base = i - s.row * 2 - s.col;
    const at = (row: number, col: number) => this.tilePoint(base + row * 2 + col);
    const r0 = at(s.row, 0), r1 = at(s.row, 1), u0 = at(1, s.col), u1 = at(0, s.col);
    const rx = r1.x - r0.x, ry = r1.y - r0.y, ux = u1.x - u0.x, uy = u1.y - u0.y;
    const det = rx * uy - ry * ux;
    if (Math.abs(det) < 1e-6) return null; // face seen edge-on
    const a = (dx * uy - dy * ux) / det; // how far along "right"
    const b = (rx * dy - ry * dx) / det; // how far along "up"
    return Math.abs(a) >= Math.abs(b) ? (a > 0 ? 'right' : 'left') : b > 0 ? 'up' : 'down';
  }

  /** Spin the camera to show the back faces, or back again. */
  flip() {
    this.yaw = this.yaw > -120 ? -38 - 180 : -38;
    this.pitch = -this.pitch;
    this.orient(true);
  }

  /** A happy spin when the cube is solved. */
  celebrate() {
    this.el.classList.add('win');
    this.highlight(null);
    this.yaw -= 360;
    this.orient(true);
    this.cube.style.transition = 'transform 900ms cubic-bezier(.2,.8,.2,1)';
  }

  private paint() {
    for (let i = 0; i < this.tiles.length; i++) {
      const f = this.state[i] as Face;
      const t = this.tiles[i]!;
      t.style.setProperty('--c', COLOR[f]);
      t.dataset.f = f;
    }
  }

  private orient(smooth = false) {
    this.cube.style.transition = smooth ? 'transform 420ms cubic-bezier(.2,.8,.2,1)' : 'none';
    this.cube.style.transform = `rotateX(${this.pitch}deg) rotateY(${this.yaw}deg)`;
    this.onView?.(this.yaw, this.pitch, smooth);
  }

  private animate(move: Move): Promise<void> {
    return new Promise((done) => {
      const { axis, deg } = turnRotation(move);
      const layer = layerStickers(moveFace(move));
      const ms = Math.abs(deg) === 180 ? TURN_MS * 1.5 : TURN_MS;
      // A black plate in the cut between the turning layer and the other half, so
      // the hollow inside of the cube never shows mid-turn. On a 2x2 the cut runs
      // through the middle of the cube.
      const n = FRAMES[moveFace(move)].n;
      const rot = n[2] ? '' : n[0] ? 'rotateY(90deg)' : 'rotateX(90deg)';
      const plate = document.createElement('div');
      plate.className = 'plate';
      const w = this.size * 2 - 4;
      plate.style.width = plate.style.height = `${w}px`;
      plate.style.margin = `${-w / 2}px 0 0 ${-w / 2}px`;
      plate.style.transform = rot || 'none';
      this.cube.appendChild(plate);
      for (const i of layer) {
        const t = this.tiles[i]!;
        t.style.transition = `transform ${ms}ms cubic-bezier(.3,.7,.3,1)`;
        t.style.transform = `rotate3d(${axis.join(',')},${deg}deg) ${this.base[i]}`;
      }
      setTimeout(() => {
        this.state = apply(this.state, move);
        for (const i of layer) {
          const t = this.tiles[i]!;
          t.style.transition = 'none';
          t.style.transform = this.base[i]!;
        }
        plate.remove();
        this.paint();
        void this.cube.offsetWidth; // commit before the next turn starts
        done();
      }, ms + 10);
    });
  }

  private enableOrbit() {
    let start: { x: number; y: number; yaw: number; pitch: number; tile: number | null } | null = null;
    this.el.addEventListener('pointerdown', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.tile');
      start = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, tile: tile ? Number(tile.dataset.i) : null };
      this.el.setPointerCapture(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (start.tile !== null) {
        // Finger on a sticker: once it has clearly moved, turn that row or column.
        if (Math.hypot(dx, dy) < 14) return;
        const dir = this.dragDir(start.tile, dx, dy);
        const tile = start.tile;
        start = null;
        if (dir) this.onSwipe?.(swipeMove(tile, dir));
        return;
      }
      // Finger beside the cube: look around.
      this.yaw = start.yaw + dx * 0.5;
      this.pitch = Math.max(-80, Math.min(80, start.pitch - dy * 0.5));
      this.orient();
    });
    const end = () => (start = null);
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
  }
}
