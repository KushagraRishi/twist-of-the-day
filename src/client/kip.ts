// Kip: a single corner piece of the cube who gets dizzy when his cube is scrambled.
// Hand-built SVG. Moods swap eye and mouth groups through a data attribute.

export type Mood = 'happy' | 'dizzy' | 'think' | 'worried' | 'joy' | 'sly';

const INK = '#1f1b2d';

const svg = `
<svg class="kip-svg" viewBox="0 0 132 140" aria-hidden="true">
  <defs>
    <linearGradient id="kipShine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".55"/>
      <stop offset=".5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <ellipse class="kip-shadow" cx="62" cy="131" rx="38" ry="6" fill="${INK}" opacity=".16"/>

  <g class="kip-body">
    <!-- arms (two poses) -->
    <g class="arms-down" stroke="${INK}" stroke-width="5" stroke-linecap="round" fill="none">
      <path d="M26 82 q-10 6 -12 18"/>
      <path d="M98 80 q10 6 12 18"/>
      <circle cx="14" cy="101" r="4.5" fill="${INK}"/>
      <circle cx="110" cy="99" r="4.5" fill="${INK}"/>
    </g>
    <g class="arms-up" stroke="${INK}" stroke-width="5" stroke-linecap="round" fill="none">
      <path d="M26 76 q-14 -8 -16 -26"/>
      <path d="M98 74 q14 -8 16 -26"/>
      <circle cx="10" cy="48" r="4.5" fill="${INK}"/>
      <circle cx="114" cy="46" r="4.5" fill="${INK}"/>
    </g>

    <!-- feet -->
    <rect x="34" y="112" width="18" height="11" rx="5.5" fill="${INK}"/>
    <rect x="70" y="112" width="18" height="11" rx="5.5" fill="${INK}"/>

    <!-- the cubie: black plastic body -->
    <path d="M26 44 L46 26 L108 26 L108 90 L90 114 L26 114 Z" fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
    <!-- top sticker (white) -->
    <path d="M34 40 L49 31 L101 31 L86 40 Z" fill="#f7f3ea" stroke="#f7f3ea" stroke-width="3" stroke-linejoin="round"/>
    <!-- side sticker (red) -->
    <path d="M95 46 L103 36 L103 88 L95 101 Z" fill="#ef3e36" stroke="#ef3e36" stroke-width="3" stroke-linejoin="round"/>
    <!-- front sticker (green): the face -->
    <rect x="31" y="47" width="58" height="62" rx="9" fill="#2ec27e"/>
    <rect x="31" y="47" width="58" height="62" rx="9" fill="url(#kipShine)"/>

    <!-- cheeks -->
    <ellipse cx="40" cy="88" rx="6" ry="3.6" fill="#ff8fa3" opacity=".75"/>
    <ellipse cx="80" cy="88" rx="6" ry="3.6" fill="#ff8fa3" opacity=".75"/>

    <!-- eyes and mouths per mood -->
    <g class="face f-happy">
      <g class="eyes">
        <ellipse cx="48" cy="73" rx="5" ry="7" fill="${INK}"/><circle cx="49.6" cy="70.4" r="1.9" fill="#fff"/>
        <ellipse cx="72" cy="73" rx="5" ry="7" fill="${INK}"/><circle cx="73.6" cy="70.4" r="1.9" fill="#fff"/>
      </g>
      <path d="M53 90 q7 7 14 0" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
    </g>

    <g class="face f-dizzy" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round">
      <path d="M48 73 m-1 0 a1 1 0 1 1 2 0 a2.5 2.5 0 1 1 -5 0 a4 4 0 1 1 8 0 a5.5 5.5 0 1 1 -11 0"/>
      <path d="M72 73 m1 0 a1 1 0 1 0 -2 0 a2.5 2.5 0 1 0 5 0 a4 4 0 1 0 -8 0 a5.5 5.5 0 1 0 11 0"/>
      <path d="M49 92 q3.5 -4 7 0 t7 0 t7 0"/>
    </g>

    <g class="face f-think">
      <ellipse cx="48" cy="72" rx="5" ry="7" fill="${INK}"/><circle cx="51" cy="68" r="2" fill="#fff"/>
      <ellipse cx="72" cy="72" rx="5" ry="7" fill="${INK}"/><circle cx="75" cy="68" r="2" fill="#fff"/>
      <path d="M42 61 l10 -3 M66 58 l10 3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="66" cy="92" r="3.6" fill="${INK}"/>
    </g>

    <g class="face f-worried">
      <ellipse cx="48" cy="74" rx="4.6" ry="6" fill="${INK}"/><circle cx="49.4" cy="72" r="1.7" fill="#fff"/>
      <ellipse cx="72" cy="74" rx="4.6" ry="6" fill="${INK}"/><circle cx="73.4" cy="72" r="1.7" fill="#fff"/>
      <path d="M41 63 l11 3 M79 63 l-11 3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M52 94 q4 -4 8 0 t8 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <path class="sweat" d="M86 56 q4 6 0 9 q-4 -3 0 -9z" fill="#7cc6ff" stroke="${INK}" stroke-width="1.6"/>
    </g>

    <g class="face f-joy" stroke="${INK}" stroke-linecap="round" fill="none">
      <path d="M42 74 q6 -9 12 0" stroke-width="3.8"/>
      <path d="M66 74 q6 -9 12 0" stroke-width="3.8"/>
      <path d="M50 86 h20 q0 12 -10 12 q-10 0 -10 -12z" fill="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M55 95 q5 -4 10 0 q-5 3 -10 0z" fill="#ff6b81" stroke="none"/>
    </g>

    <g class="face f-sly">
      <path d="M43 72 q5 -4 10 0" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
      <ellipse cx="72" cy="72" rx="5" ry="6.5" fill="${INK}"/><circle cx="73.6" cy="69.8" r="1.8" fill="#fff"/>
      <path d="M64 61 l12 -2" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M50 89 q10 6 20 -3" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
    </g>

    <!-- dizzy stars orbiting -->
    <g class="orbit">
      <path d="M0 -6 l1.8 3.8 4.2 .6 -3 2.9 .7 4.2 -3.7 -2 -3.7 2 .7 -4.2 -3 -2.9 4.2 -.6z" fill="#ffd23f" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" transform="translate(40 18)"/>
      <path d="M0 -5 l1.5 3.2 3.5 .5 -2.5 2.4 .6 3.5 -3.1 -1.7 -3.1 1.7 .6 -3.5 -2.5 -2.4 3.5 -.5z" fill="#3a86ff" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" transform="translate(92 14)"/>
    </g>
  </g>
</svg>`;

export class Kip {
  readonly el: HTMLElement;
  private bubble: HTMLElement;
  private moodTimer = 0;

  constructor(mood: Mood = 'happy', size: 'sm' | 'md' | 'lg' = 'md') {
    this.el = document.createElement('div');
    this.el.className = `kip kip-${size}`;
    this.el.innerHTML = svg;
    this.bubble = document.createElement('div');
    this.bubble.className = 'bubble';
    this.bubble.setAttribute('role', 'status');
    this.bubble.setAttribute('aria-live', 'polite');
    this.el.appendChild(this.bubble);
    this.mood(mood);
  }

  mood(m: Mood) {
    this.el.dataset.mood = m;
    return this;
  }

  /** Change mood for a moment, then go back. */
  flash(m: Mood, ms = 1200) {
    const back = this.el.dataset.mood as Mood;
    this.mood(m);
    clearTimeout(this.moodTimer);
    this.moodTimer = window.setTimeout(() => this.mood(back === m ? 'happy' : back), ms);
  }

  say(html: string) {
    this.bubble.innerHTML = html;
    this.bubble.classList.toggle('show', html.length > 0);
    // restart the pop animation
    this.bubble.classList.remove('pop');
    void this.bubble.offsetWidth;
    this.bubble.classList.add('pop');
    return this;
  }

  /** Little squash when a face turns. */
  bump() {
    this.el.classList.remove('bump');
    void this.el.offsetWidth;
    this.el.classList.add('bump');
  }

  jump() {
    this.el.classList.remove('jump');
    void this.el.offsetWidth;
    this.el.classList.add('jump');
  }
}
