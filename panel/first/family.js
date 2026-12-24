// The leave of apps that stand under one name, such as Claude Code and Duet under Claude: a line for each, with a check of
// its own, and one key for all that is chosen. Before anything is connected a check is a choice; then it switches its app.

import { el, flag, picture, say } from '../scripts/dom.js';
import { PLACES } from './order.js';

/** One app's line: its check, its name, and in a few words what is read or what is missing. `sign` is what a check shows when it is on. */
function placeLine(place, text, sign, flip) {
  const note = !place.missing ? text.places[place.id] : place.within ? text.places.needs : text.places.none;
  const label = PLACES[place.id];
  const check = el('button', { type: 'button', class: 'ck', role: 'switch', 'aria-label': `${label}, ${note}`, on: { click: () => flip(place) } }, picture(sign));
  const row = el('div', { class: 'well line' }, el('span', { class: 'leave-what' }, check, el('span', { class: 'leave-place', text: label }), el('span', { class: 'leave-note', text: note })));
  const draw = () => {
    check.classList.toggle('on', place.on);
    flag(check, 'aria-checked', place.on);
    // One that is not here can be switched off where it is still connected, and never on.
    check.disabled = place.missing && !place.on;
    row.classList.toggle('away', check.disabled);
  };
  return { id: place.id, row, check, draw };
}

/**
 * What the leave of `app` holds, whose `places` are the apps under its name: the `rows`, the `key`, and `settle` for its
 * usage. The usage is that of the app the name belongs to, and has its lines (`usage`) only while that one is chosen.
 * `connect(id, asking)`, `disconnect(id)` and `place(id, on, asking)` carry out what is decided. `trying(ids)` says first which
 * are asked to be connected, and `moved()` is called when lines came or went. `begin(id)` answers what the focus belongs on: the check of `id`, or else the first that can be pressed.
 */
export function familyLeave(app, usage, sign, { text, connect, disconnect, place: turn, moved, trying = () => {} }) {
  const places = app.places.map((place) => ({ ...place, on: place.connected }));
  const live = () => places.some((place) => place.connected);
  // The app the name belongs to is chosen, where it is here. Any other is for the user to choose. A leave that comes back
  // because something could not be kept has what was chosen on it.
  const tried = places.some((place) => place.tried);
  if (!live()) places.forEach((place) => { place.on = !place.missing && (tried ? place.tried === true : place.id === app.id); });
  const asking = (place) => place.id === app.id && usage.asking();
  const key = el('button', { type: 'button', on: { click: () => {
    if (live()) {
      places.filter((place) => place.connected).forEach((place) => disconnect(place.id));
      return;
    }
    const wanted = places.filter((place) => place.on);
    trying(wanted.map((place) => place.id));
    wanted.forEach((place) => connect(place.id, asking(place)));
  } } });
  const flip = (place) => {
    const joined = live();
    place.on = !place.on;
    if (joined) {
      place.connected = place.on;
      turn(place.id, place.on, place.on && asking(place));
    }
    // The leave to ask ends with its connection, and one that was only being chosen is not kept for later.
    if (!place.on && place.id === app.id) usage.settle(false);
    if (place.id === app.id) usage.joined(place.connected);
    draw();
    moved();
  };
  const lines = places.map((place) => placeLine(place, text, sign, flip));
  function draw() {
    const held = document.activeElement;
    lines.forEach((line) => line.draw());
    usage.rows.forEach((row) => { row.hidden = !places.some((place) => place.on && place.id === app.id); });
    key.className = live() ? 'tl' : 'leave-go';
    key.disabled = !places.some((place) => place.on);
    say(key, live() ? text.disconnect : text.connect);
    // A check that can no longer be pressed must not keep the focus.
    if (lines.some((line) => line.check === held && line.check.disabled)) begin().focus();
  }
  const open = (id) => lines.find((line) => (id ? line.id === id : true) && !line.check.disabled)?.check;
  function begin(id) {
    return (id && open(id)) || (key.disabled ? open() : key) || key;
  }
  draw();
  return { rows: [...lines.map((line) => line.row), ...usage.rows], key, settle: usage.settle, begin };
}
