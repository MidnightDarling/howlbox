// The line in setup of apps that stand under one name, such as Claude Code and Duet under Claude: the mark, the name and
// the one sound, and under them a check for each.

import { el, flag, mark, picture, say } from '../dom.js';
import { flatMark } from '../figures.js';
import { setHidden, sharing } from '../model/inbox.js';
import { toneSelect } from './tone-select.js';

function place(id, sign, store) {
  let away = false;
  const press = () => { if (!away) store.set((state) => setHidden(state, id, !state.settings.hidden[id])); };
  const check = el('button', { type: 'button', class: 'ck', role: 'checkbox', on: { click: press } }, picture(sign));
  const [name, note] = [el('span'), el('small')];
  const node = el('span', { class: 'place-of' }, check, name, note);
  const update = (app, state, text) => {
    const shown = !state.settings.hidden[id];
    // One whose app is not here can be switched off where it is still on, and never on. It keeps the focus it may have.
    away = app.missing === true && !shown;
    check.classList.toggle('on', shown);
    flag(check, 'aria-checked', shown);
    flag(check, 'aria-disabled', away);
    mark(check, 'aria-label', away ? `${text.showApp(app.name)}, ${text.needsApp}` : text.showApp(app.name));
    node.classList.toggle('away', away);
    say(name, app.label ?? app.name);
    say(note, away ? text.needsApp : '');
    note.hidden = !away;
  };
  return { node, update };
}

/** Make the line of `app` and those `within` it. `up` opens its list of sounds upward, and `sign` is what a check shows when it is on. */
export function familyLine(app, up, sign, store) {
  const members = store.get().apps.filter((one) => (one.within ?? one.id) === app.id);
  const places = members.map((one) => place(one.id, sign, store));
  const badge = el('span', { class: 'app-mark' }, flatMark(app.id));
  const tone = toneSelect({ ...app, name: app.family }, up, store);
  const node = el('div', { class: 'well line family' }, el('span', { class: 'app-id' }, badge, el('span', { text: app.family })), tone.node, el('div', { class: 'places' }, ...places.map((one) => one.node)));
  const update = (state, text) => {
    const shown = sharing(state, app.id).length > 0;
    badge.classList.toggle('muted', !shown);
    node.classList.toggle('live', state.ui.openTone === app.id);
    tone.update(state, text, shown && state.settings.sound);
    places.forEach((one, at) => one.update(state.apps.find((given) => given.id === members[at].id) ?? members[at], state, text));
  };
  return { node, update };
}
