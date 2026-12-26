// The way into the hall, on its own page of setup: a piece from the gallery that plays once when the page comes, and
// again under the pointer. A press on it goes in.

import { el, say } from '../dom.js';
import { host } from '../host.js';
import { DOOR_PIECE } from './door-piece.js';

/** When each frame of `frames` comes, in ms from the first. */
export const starts = (frames) => frames.map((frame, index) => frames.slice(0, index).reduce((sum, [hold]) => sum + hold, 0));

/**
 * The key that leads into the hall. Every frame of the piece lies in it, one over the other, and the style sheet shows
 * each for its time (styles/setup-tabs.css): no timer runs here. At rest, and where nothing is to move, the last frame
 * is the one that is seen. `play()` starts the piece from its first frame.
 */
export function door() {
  const at = starts(DOOR_PIECE);
  const frames = DOOR_PIECE.map(([hold, art], index) => {
    const frame = el('pre', { class: 'frame', 'aria-hidden': 'true', text: art });
    frame.style.setProperty('--at', `${at[index]}ms`);
    frame.style.setProperty('--hold', `${hold}ms`);
    return frame;
  });
  const words = el('span', { class: 'door-go' });
  const node = el('button', { type: 'button', class: 'door', on: { click: () => host.hall() } }, el('span', { class: 'frames' }, ...frames), words);
  const play = () => {
    node.classList.remove('play');
    // Reading its size lets the page forget the run before, so that the mark starts a new one.
    void node.offsetWidth;
    node.classList.add('play');
  };
  node.addEventListener('pointerenter', play);
  return { node, play, update: (text) => say(words, text.hallGo) };
}
