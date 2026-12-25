// A setting that could not be kept is taken back on the page. This says so, at the lower edge of the setup view wherever
// that is scrolled to, until the next change is sent or the view is left. It needs nothing of the view but the state, and
// to be a child of what is scrolled there (styles/setup.css).

import { el, say } from '../dom.js';

/** The part that says it. Returns its node and the function that redraws it for a state. */
export function unsaved() {
  const word = el('p', { 'aria-hidden': 'true' });
  // The word comes and goes with its element. A reader of the screen hears it from one that is always there.
  const heard = el('span', { class: 'heard', role: 'status' });
  const node = el('div', { class: 'unsaved' }, word, heard);
  // What was last said here, and what had been said when the view was left: that is not said again when the view is back.
  // A save that fails after the view was left has not been said yet.
  let shown = null;
  let over = null;
  const update = ({ ui: { view, unsaved: lost = null } }, text) => {
    if (view !== 'setup') over = shown;
    const stands = view === 'setup' && lost !== null && lost !== over;
    if (stands) shown = lost;
    const said = stands ? text.notSaved : '';
    word.hidden = !said;
    say(word, said);
    say(heard, said);
  };
  return { node, update };
}
