// The 3D cube, drawn with CSS transforms: 54 sticker tiles, a turning layer
// animated with the same rotation the engine applies (proven in view3d.test.ts).

import { apply, FACES, FRAMES, moveFace, STICKERS, type Face, type Move, type State } from '../shared/cube';
import { layerStickers, stickerTransform, toCss, turnRotation } from '../shared/view3d';

export const COLOR: Record<Face, string> = {
  U: '#f4f1e8', D: '#ffd83d', F: '#2ec27e', B: '#3a86ff', R: '#d8283c', L: '#ff8a1c',
};
export const COLOR_NAME: Record<Face, string> = {
  U: 'White', D: 'Yellow', F: 'Green', B: 'Blue', R: 'Red', L: 'Orange',
};
export const LETTER: Record<Face, string> = { U: 'W', D: 'Y', F: 'G', B: 'B', R: 'R', L: 'O' };
/** A small lock on every middle square: middles never move, they name their side. */
const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>';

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
  /** Called when a side is tapped (a press that did not drag). null means empty space. */
  onTap: ((face: Face | null, middle: boolean) => void) | null = null;
  /** Called whenever the camera moves, so a second view can follow. */
  onView: ((yaw: number, pitch: number, smooth: boolean) => void) | null = null;

  constructor(state: State, size = 54, orbit = true) {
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
      if (s.row === 1 && s.col === 1) t.classList.add('centre');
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

  /** The middle square of a side (for pointing at it). */
  centreTile(face: Face): HTMLElement {
    return this.tiles[FACES.indexOf(face) * 9 + 4]!;
  }

  /** Turn the camera so this side can be seen (front view: White, Green, Red; back view: the rest). */
  show(face: Face) {
    const back = face === 'D' || face === 'L' || face === 'B';
    if (back === this.yaw <= -120) return;
    this.yaw = back ? -38 - 180 : -38;
    this.pitch = back ? 26 : -26;
    this.orient(true);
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
    for (let i = 0; i < 54; i++) {
      const f = this.state[i] as Face;
      const t = this.tiles[i]!;
      t.style.setProperty('--c', COLOR[f]);
      t.dataset.f = f;
      if (t.classList.contains('centre')) t.firstElementChild!.innerHTML = `${LOCK}<b>${LETTER[f]}</b>`;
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
      // A black plate in the gap between the turning layer and the rest, so the
      // hollow inside of the cube never shows mid-turn.
      const n = FRAMES[moveFace(move)].n;
      const c = toCss(n).map((v) => (v * this.size) / 2);
      const rot = n[2] ? '' : n[0] ? 'rotateY(90deg)' : 'rotateX(90deg)';
      const plate = document.createElement('div');
      plate.className = 'plate';
      const w = this.size * 3 - 4;
      plate.style.width = plate.style.height = `${w}px`;
      plate.style.margin = `${-w / 2}px 0 0 ${-w / 2}px`;
      plate.style.transform = `translate3d(${c[0]}px, ${c[1]}px, ${c[2]}px) ${rot}`;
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
    let start: { x: number; y: number; yaw: number; pitch: number; face: Face | null; middle: boolean; moved: boolean } | null = null;
    this.el.addEventListener('pointerdown', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.tile');
      const face = tile ? STICKERS[Number(tile.dataset.i)]!.face : null;
      const middle = !!tile?.classList.contains('centre');
      start = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, face, middle, moved: false };
      this.el.setPointerCapture(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 8) return; // a small wobble is still a tap
      start.moved = true;
      this.yaw = start.yaw + dx * 0.5;
      this.pitch = Math.max(-80, Math.min(80, start.pitch - dy * 0.5));
      this.orient();
    });
    this.el.addEventListener('pointerup', () => {
      if (start && !start.moved) this.onTap?.(start.face, start.middle);
      start = null;
    });
    this.el.addEventListener('pointercancel', () => (start = null));
  }
}
