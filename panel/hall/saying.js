// What is said as the hall is entered, before the pieces are seen.

import { el } from '../scripts/dom.js';

/** The line, a word at a time. It is the same in every language, as the name over the hall is. */
export const SAYING = ['who,', 'despite', 'everything,', 'kept', 'talking.'];
/** When each word comes, in ms from the first: three breaths, as the line is said aloud. */
export const BREATHS = [0, 440, 660, 1240, 1460];
/** How long the line is there before it leaves, and how long leaving takes. The pieces come when it is half gone. */
export const STAY = 3600;
export const LEAVE = 640;

/**
 * Say the line in the middle of `room`, then give way to the pieces. Resolves when they may come: when the line is half
 * gone, or at once if the visitor presses a key (alone, without Command, Control or Option) or the pointer or turns the wheel. Where nothing is to move, nothing is
 * said, and `onStill(act)` calls `act` if the system comes to ask for that meanwhile: then the line goes at once, too.
 * While the line is there the room bears `data-saying`.
 */
export function say(room, still, onStill = () => {}) {
  if (still) return Promise.resolve();
  const words = SAYING.map((word, at) => {
    const node = el('span', { text: word });
    node.style.setProperty('--at', `${BREATHS[at]}ms`);
    return node;
  });
  const line = el('p', { class: 'saying' }, ...words.flatMap((word, at) => (at ? [document.createTextNode(' '), word] : [word])));
  room.append(line);
  room.setAttribute('data-saying', '');
  return new Promise((resolve) => {
    const signs = ['keydown', 'pointerdown', 'wheel'];
    let waiting = null;
    const heard = new AbortController();
    const leave = (halfway) => {
      heard.abort();
      clearTimeout(waiting);
      for (const sign of signs) document.removeEventListener(sign, hurry);
      line.classList.add('gone');
      setTimeout(() => {
        room.removeAttribute('data-saying');
        resolve();
      }, halfway);
      setTimeout(() => line.remove(), LEAVE);
    };
    // The signs are no longer listened for once the line leaves, so it leaves only once. A key that brings the pieces
    // does nothing else: the hall does not act on it meanwhile (`asked` in model.js), and neither does the window.
    function hurry(event) {
      if (event?.type === 'keydown') {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key !== 'Tab') event.preventDefault();
      }
      leave(0);
    }
    waiting = setTimeout(() => leave(LEAVE / 2), STAY);
    onStill(() => leave(0), { signal: heard.signal });
    for (const sign of signs) document.addEventListener(sign, hurry, { passive: sign !== 'keydown' });
  });
}
