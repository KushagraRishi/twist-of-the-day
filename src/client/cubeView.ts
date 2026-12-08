// The 3D cube, drawn with CSS transforms: 24 sticker tiles, a turning layer
// animated with the same rotation the engine applies (proven in view3d.test.ts).
// The cube is the control: push a sticker and its row or column turns.

import { apply, FRAMES, moveFace, STICKERS, swipeMove, type Face, type Move, type State, type SwipeDir } from '../shared/cube';
import type { Vec } from '../shared/cube';
import { layerStickers, stickerTransform, turnRotation } from '../shared/view3d';

/** A layer held part-way through a turn by a finger. */
type Drag = { move: Move; layer: number[]; axis: Vec; deg: number; plate: HTMLElement; angle: number; vx: number; vy: number; len2: number };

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
  private busy = 0; // turns still playing
  private drag: Drag | null = null; // a layer the finger is holding right now
  private pre: Drag | null = null; // a released layer, waiting for turn() to finish it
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
    this.busy++;
    this.queue = this.queue.then(() => this.animate(move)).then(() => void this.busy--);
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
  private dragDir(i: number, dx: number, dy: number): { dir: SwipeDir; vx: number; vy: number } | null {
    const s = STICKERS[i]!;
    const base = i - s.row * 2 - s.col;
    const at = (row: number, col: number) => this.tilePoint(base + row * 2 + col);
    const r0 = at(s.row, 0), r1 = at(s.row, 1), u0 = at(1, s.col), u1 = at(0, s.col);
    const rx = r1.x - r0.x, ry = r1.y - r0.y, ux = u1.x - u0.x, uy = u1.y - u0.y;
    const det = rx * uy - ry * ux;
    if (Math.abs(det) < 1e-6) return null; // face seen edge-on
    const a = (dx * uy - dy * ux) / det; // how far along "right"
    const b = (rx * dy - ry * dx) / det; // how far along "up"
    // The step vector is how far one sticker reaches on screen in that direction.
    if (Math.abs(a) >= Math.abs(b)) return a > 0 ? { dir: 'right', vx: rx, vy: ry } : { dir: 'left', vx: -rx, vy: -ry };
    return b > 0 ? { dir: 'up', vx: ux, vy: uy } : { dir: 'down', vx: -ux, vy: -uy };
  }

  /** A black plate in the cut, so the hollow inside of the cube never shows mid-turn. */
  private addPlate(face: Face): HTMLElement {
    const n = FRAMES[face].n;
    const rot = n[2] ? '' : n[0] ? 'rotateY(90deg)' : 'rotateX(90deg)';
    const plate = document.createElement('div');
    plate.className = 'plate';
    const w = this.size * 2 - 4;
    plate.style.width = plate.style.height = `${w}px`;
    plate.style.margin = `${-w / 2}px 0 0 ${-w / 2}px`;
    plate.style.transform = rot || 'none';
    this.cube.appendChild(plate);
    return plate;
  }

  /** Hold a layer at an angle (ms 0), or glide it there. */
  private setLayer(layer: number[], axis: Vec, deg: number, ms: number) {
    for (const i of layer) {
      const t = this.tiles[i]!;
      t.style.transition = ms ? `transform ${ms}ms cubic-bezier(.3,.7,.3,1)` : 'none';
      t.style.transform = `rotate3d(${axis.join(',')},${deg}deg) ${this.base[i]}`;
    }
  }

  private restLayer(layer: number[]) {
    for (const i of layer) {
      const t = this.tiles[i]!;
      t.style.transition = 'none';
      t.style.transform = this.base[i]!;
    }
  }

  /** Let go of a held layer without turning: it glides back. */
  private dropDrag(g: Drag) {
    this.busy++;
    this.setLayer(g.layer, g.axis, 0, 140);
    setTimeout(() => {
      this.restLayer(g.layer);
      g.plate.remove();
      this.busy--;
    }, 150);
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
      let ms = Math.abs(deg) === 180 ? TURN_MS * 1.5 : TURN_MS;
      let plate: HTMLElement;
      const pre = this.pre;
      this.pre = null;
      if (pre && pre.move === move) {
        // The finger already carried this layer part of the way: finish from there.
        plate = pre.plate;
        ms = Math.max(70, Math.round(TURN_MS * (1 - Math.abs(pre.angle / deg))));
      } else {
        if (pre) {
          this.restLayer(pre.layer);
          pre.plate.remove();
        }
        plate = this.addPlate(moveFace(move));
      }
      this.setLayer(layer, axis, deg, ms);
      setTimeout(() => {
        this.state = apply(this.state, move);
        this.restLayer(layer);
        plate.remove();
        this.paint();
        void this.cube.offsetWidth; // commit before the next turn starts
        done();
      }, ms + 10);
    });
  }

  private enableOrbit() {
    let start: { x: number; y: number; t: number; yaw: number; pitch: number; tile: number | null } | null = null;
    this.el.addEventListener('pointerdown', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.tile');
      start = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: this.yaw, pitch: this.pitch, tile: tile ? Number(tile.dataset.i) : null };
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        /* a pointer that is already gone: the drag still works inside the cube */
      }
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (start.tile !== null) {
        // Finger on a sticker: once it has clearly moved, its row or column follows the finger.
        if (!this.drag) {
          if (Math.hypot(dx, dy) < 14) return;
          const d = this.dragDir(start.tile, dx, dy);
          if (!d) return void (start = null);
          const move = swipeMove(start.tile, d.dir);
          if (this.busy || this.pre) {
            // A turn is still playing: queue this one as a plain swipe.
            start = null;
            this.onSwipe?.(move);
            return;
          }
          const { axis, deg } = turnRotation(move);
          this.drag = {
            move, axis, deg, angle: 0, vx: d.vx, vy: d.vy, len2: d.vx * d.vx + d.vy * d.vy || 1,
            layer: layerStickers(moveFace(move)), plate: this.addPlate(moveFace(move)),
          };
        }
        const g = this.drag;
        // Pushing a sticker one and a half stickers far is a full quarter turn.
        const p = Math.max(0, Math.min(1, (dx * g.vx + dy * g.vy) / g.len2 / 1.5));
        g.angle = p * g.deg;
        this.setLayer(g.layer, g.axis, g.angle, 0);
        return;
      }
      // Finger beside the cube: look around.
      this.yaw = start.yaw + dx * 0.5;
      this.pitch = Math.max(-80, Math.min(80, start.pitch - dy * 0.5));
      this.orient();
    });
    const end = (cancelled: boolean) => {
      const g = this.drag;
      this.drag = null;
      if (g && start) {
        const quick = performance.now() - start.t < 350; // a flick counts even if it was short
        if (!cancelled && (Math.abs(g.angle / g.deg) >= 0.3 || quick)) {
          this.pre = g;
          this.onSwipe?.(g.move);
          // If nobody took the turn (the game is over, say), put the layer back.
          setTimeout(() => {
            if (this.pre !== g) return;
            this.pre = null;
            this.dropDrag(g);
          }, 80);
        } else this.dropDrag(g);
      }
      start = null;
    };
    this.el.addEventListener('pointerup', () => end(false));
    this.el.addEventListener('pointercancel', () => end(true));
  }
}
