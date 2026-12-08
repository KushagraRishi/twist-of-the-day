// Hand-drawn line icons in one ink style (24px grid, round caps).

const wrap = (body: string, cls = '') =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICON = {
  // Turn keys: a curved arrow around a little face, so it reads as "spin this whole side".
  cw: wrap('<path d="M19.5 12.5a7.5 7.5 0 1 1-2.5-5.6"/><path d="M18 3.2l.2 4.1-4 .4"/><g fill="currentColor" stroke="none" opacity=".9"><rect x="9.6" y="10.1" width="1.9" height="1.9" rx=".5"/><rect x="12.5" y="10.1" width="1.9" height="1.9" rx=".5"/><rect x="9.6" y="13" width="1.9" height="1.9" rx=".5"/><rect x="12.5" y="13" width="1.9" height="1.9" rx=".5"/></g>'),
  ccw: wrap('<path d="M4.5 12.5a7.5 7.5 0 1 0 2.5-5.6"/><path d="M6 3.2l-.2 4.1 4 .4"/><g fill="currentColor" stroke="none" opacity=".9"><rect x="9.6" y="10.1" width="1.9" height="1.9" rx=".5"/><rect x="12.5" y="10.1" width="1.9" height="1.9" rx=".5"/><rect x="9.6" y="13" width="1.9" height="1.9" rx=".5"/><rect x="12.5" y="13" width="1.9" height="1.9" rx=".5"/></g>'),
  tap: wrap('<path d="M10 11V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M13 10.5a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v3.5a6 6 0 0 1-6 6h-.8a5.5 5.5 0 0 1-4.3-2.1L5.4 16a1.5 1.5 0 0 1 2.3-1.9L10 16"/>'),
  lock: wrap('<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  undo: wrap('<path d="M9 7L4.5 11 9 15"/><path d="M5 11h9.5a4.5 4.5 0 0 1 0 9H12"/>'),
  reset: wrap('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5V8h3.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
  flip: wrap('<path d="M7 7.5c2.6-2.4 7.4-2.4 10 0"/><path d="M16.4 4.6l.9 3.1-3.1.6"/><path d="M17 16.5c-2.6 2.4-7.4 2.4-10 0"/><path d="M7.6 19.4l-.9-3.1 3.1-.6"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2"/>'),
  bulb: wrap('<path d="M9.2 17h5.6"/><path d="M10 20.2h4"/><path d="M12 3.5a5.6 5.6 0 0 0-3.4 10c.6.5.9 1.2.9 2V16h5v-.5c0-.8.3-1.5.9-2A5.6 5.6 0 0 0 12 3.5z"/><path d="M12 7v3" stroke-width="1.8"/>'),
  flame: wrap('<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5 3.4-8.4 2 1.2 2.6 3 2.6 4.2 1-1 1.5-2.4 1.4-4C16 9 18 11.6 18 15.4 18 18.6 15.6 21 12 21z" fill="#ffb238"/><path d="M12 21c-1.6 0-2.6-1-2.6-2.4 0-1.6 1.2-2.4 1.6-3.8 1.6 1 3.6 2.2 3.6 3.8 0 1.4-1 2.4-2.6 2.4z" fill="#ef3e36"/>'),
  share: wrap('<path d="M5 6.5h14v9H11l-4 3.5v-3.5H5z"/><path d="M9 11h6"/>'),
  pencil: wrap('<path d="M14.5 5.5l4 4L9 19l-4.6.6L5 15z"/><path d="M12.5 7.5l4 4"/>'),
  soundOn: wrap('<path d="M4 9.5h3l4.5-4v13L7 14.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.6 7.6 0 0 1 0 11"/>'),
  soundOff: wrap('<path d="M4 9.5h3l4.5-4v13L7 14.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  back: wrap('<path d="M14.5 6L8.5 12l6 6"/>'),
  play: wrap('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  people: wrap('<circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="8.5" r="2.4"/><path d="M15.5 13.7A4.6 4.6 0 0 1 21 18"/>'),
  trophy: wrap('<path d="M8 4.5h8v4.5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v3.5M8.5 20h7l-1-3.5h-5z"/>'),
};

/** A chunky inked star. `on` fills it yellow. */
export const star = (on: boolean) =>
  `<svg class="star ${on ? 'on' : 'off'}" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3.5c1.1 0 1.9.7 2.4 1.7l3.4 7.1 7.7 1.1c2.3.3 3.2 3.1 1.5 4.7l-5.6 5.4 1.4 7.6c.4 2.3-2 4-4 2.9L20 30.4 13.2 34c-2 1.1-4.4-.6-4-2.9l1.4-7.6L5 18.1c-1.7-1.6-.8-4.4 1.5-4.7l7.7-1.1 3.4-7.1c.5-1 1.3-1.7 2.4-1.7z" stroke-linejoin="round"/><path class="glint" d="M14.5 15.5l2-4" stroke-linecap="round"/></svg>`;

export const stars = (n: number) =>
  `<span class="stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => star(i < n)).join('')}</span>`;

/** Hand-drawn arrow for little notes ("that's you"). */
export const scribbleArrow = `<svg class="scribble" viewBox="0 0 60 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8c14 0 30 4 40 22"/><path d="M36 27l8 4 1-9"/></svg>`;

/** The app mark: a tilted cube with a twist arrow. */
export const logo = `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true">
  <path d="M8 13 L20 6 L32 13 L32 27 L20 34 L8 27 Z" fill="#1f1b2d" stroke="#1f1b2d" stroke-width="3" stroke-linejoin="round"/>
  <path d="M11 14 L20 9 L29 14 L20 19 Z" fill="#f7f3ea"/>
  <path d="M10.5 16.5 L18.5 21 L18.5 30.5 L10.5 26 Z" fill="#2ec27e"/>
  <path d="M29.5 16.5 L21.5 21 L21.5 30.5 L29.5 26 Z" fill="#ef3e36"/>
  <path d="M33.5 8.5 a6 6 0 0 1 2 6.5" fill="none" stroke="#1f1b2d" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M36.8 12.6 l-1.3 2.6 -2.7 -1" fill="none" stroke="#1f1b2d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
