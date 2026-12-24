// The figure of a conversation with Claude Duet: Clawd, as for all of Claude, with a small mark at its lower right for the
// channel it was in. Which icon and which color a channel has the user chose in Duet; the drawings are our own. They are
// made for this size, where a drawing that is only scaled down would blur.

import { el, picture } from './dom.js';

/** Each icon in a square of 10, drawn in lines. Two that look alike at this size share one. */
const PEOPLE = '<circle cx="5" cy="3.1" r="1.7"/><path d="M1.8 8.6c.3-2 1.5-2.9 3.2-2.9s2.9.9 3.2 2.9"/>';
const ICONS = {
  bag: '<path d="M2 3.8h6l.6 4.8H1.4zM3.5 3.6c0-2.8 3-2.8 3 0"/>',
  bolt: '<path d="M5.8 1.2L2.6 5.6h4.6L4.2 9"/>',
  book: '<path d="M5 2.6C3.8 1.8 2.6 1.7 1.2 1.9v6c1.4-.2 2.6-.1 3.8.7 1.2-.8 2.4-.9 3.8-.7v-6C7.4 1.7 6.2 1.8 5 2.6zv5.8"/>',
  box: '<path d="M1.5 3.2L5 1.5l3.5 1.7v3.7L5 8.6 1.5 6.9zM1.5 3.2L5 4.9l3.5-1.7"/>',
  briefcase: '<path d="M1.3 3.5h7.4v5H1.3zM3.5 3.3V1.7h3v1.6"/>',
  calendar: '<path d="M1.5 2.3h7v6.3h-7zM1.5 4.6h7M3.4 1.2v1.2M6.6 1.2v1.2"/>',
  car: '<path d="M1.2 6.8V5l1.5-2.5h4.6L8.8 5v1.8zM2.8 7v1.3M7.2 7v1.3"/>',
  chart: '<path d="M2 8.2V6M5 8.2V4M8 8.2V1.8"/>',
  checklist: '<path d="M1.5 5.3l2.5 2.5L8.6 2.4"/>',
  codeWindow: '<path d="M3.5 2.5L1.2 5l2.3 2.5M6.5 2.5L8.8 5 6.5 7.5"/>',
  dollarSign: '<path d="M7.2 3C6.5 1.5 2.9 1.7 2.9 3.5 2.9 5.5 7.3 4.5 7.3 6.5 7.3 8.4 3.4 8.5 2.7 6.9M5 1v8"/>',
  edit: '<path d="M1.5 8.5l.6-2.3L6.8 1.5l1.7 1.7-4.7 4.7z"/>',
  email: '<path d="M1.2 2.3h7.6v5.5H1.2zM1.2 2.7L5 5.6l3.8-2.9"/>',
  folder: '<path d="M1.2 8V2.2h2.7l1 1.3h3.9V8z"/>',
  food: '<path d="M3 1.2v7.6M1.6 1.2v2.6h2.8V1.2M7.3 8.8V1.2C5.9 2.2 5.9 4.8 7.3 5.4"/>',
  gift: '<path d="M1.5 4h7v4.6h-7zM5 4v4.6M5 3.8C2.2 3.6 3 .9 5 3.6 7 .9 7.8 3.6 5 3.8"/>',
  globe: '<circle cx="5" cy="5" r="3.7"/><path d="M1.3 5h7.4M5 1.3c-2 2.3-2 5.1 0 7.4M5 1.3c2 2.3 2 5.1 0 7.4"/>',
  heart: '<path d="M5 8.5C-1.2 4.5 2.6.2 5 3 7.4.2 11.2 4.5 5 8.5z"/>',
  home: '<path d="M1.2 5L5 1.5 8.8 5M2.3 4.4v4.1h5.4V4.4"/>',
  mapPin: '<path d="M5 9C.8 5 1.8 1.2 5 1.2S9.2 5 5 9z"/>',
  megaphone: '<path d="M1.3 4v2.2h1.9L8 8.3V1.7L3.2 4z"/>',
  movieCamera: '<path d="M1.2 2.8h5v4.6h-5zM6.2 4.7l2.6-1.6v4L6.2 5.5"/>',
  music: '<path d="M3.6 7.6V1.9l4.6-.8v5.7"/><circle cx="2.5" cy="7.6" r="1.1"/><circle cx="7.1" cy="6.9" r="1.1"/>',
  palette: '<path d="M5 1.3a3.7 3.7 0 1 0 0 7.4c1.3 0 .5-1.5 1.2-2.1.7-.6 2.5.2 2.5-1.6C8.7 2.8 7 1.3 5 1.3z"/>',
  people: PEOPLE,
  mascot: PEOPLE,
  plane: '<path d="M1.2 4.7L8.8 1.3 5.7 8.7 4.4 5.7z"/>',
  scales: '<path d="M5 1.3v7.4M2 2.6h6M2 2.8L.9 5.9h2.2zM8 2.8L6.9 5.9h2.2z"/>',
  search: '<circle cx="4.2" cy="4.2" r="2.9"/><path d="M6.4 6.4l2.4 2.4"/>',
  slides: '<path d="M1.2 1.8h7.6v5H1.2zM5 6.8v2"/>',
  sprout: '<path d="M5 8.9V5.2M5 5.3C5 3 3.5 2 1.3 2c0 2.2 1.4 3.3 3.7 3.3zM5 4.6C5 2.8 6.3 1.6 8.7 1.6c0 2.1-1.5 3-3.7 3"/>',
  stethoscope: '<path d="M2 1.3v2.5c0 2.7 4 2.7 4 0V1.3M4 5.9c0 3.9 4 3.3 4 .4"/><circle cx="8" cy="5.3" r=".9"/>',
};
// What a Project calls the same picture.
const SAME = { recording: 'movieCamera', code: 'codeWindow', mail: 'email', chat: 'people' };
/** An icon that is not known, or none: a plain dot. */
const DOT = '<circle class="dot" cx="5" cy="5" r="2.1"/>';

const COLORS = {
  clay: '#e38f63', coral: '#ea7d73', rose: '#df85ab', ochre: '#d99f38', mineral: '#61c3a6', heather: '#a69bea', plum: '#bd78c6', cactus: '#7fb069', olive: '#aeab55',
  orange: '#f08a3c', magenta: '#e4589f', red: '#ea5d57', yellow: '#dfb63f', green: '#54b46e', teal: '#3db3ad', cyan: '#45b4cf', blue: '#6a9bf0', purple: '#a27af0', pink: '#e67db4',
};
const PLAIN = '#aaa69e';

const known = (table, name) => (typeof name === 'string' && Object.hasOwn(table, name) ? table[name] : null);

/** The color of a channel. One that is not known, or none, is a plain grey. */
export const tint = (channel) => known(COLORS, channel?.color) ?? PLAIN;

/** The drawing of a channel's icon. */
export const drawing = (channel) => known(ICONS, known(SAME, channel?.icon) ?? channel?.icon) ?? DOT;

/** `clawd` with the mark of a channel at its lower right. */
export function inChannel(clawd, channel) {
  const mark = el('span', { class: 'chan' }, picture(`<svg width="10" height="10" viewBox="0 0 10 10">${drawing(channel)}</svg>`));
  const node = el('span', { class: 'duo' }, clawd, mark);
  node.style.setProperty('--tint', tint(channel));
  return node;
}
