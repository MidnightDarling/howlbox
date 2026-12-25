// Choosing an app's sound: a glass trigger that shows the sound's shape and name, and a
// drawer of all the sounds where the chosen row is a raised card with a white check key.

import { leadsTo, plainToPointer } from '../arrows.js';
import { el, flag, mark, picture, replay, say } from '../dom.js';
import { bars, offered, toneOf } from '../model/tones.js';
import { withSettings, withUi } from '../store.js';

const CHEVRON = '<svg aria-hidden="true" class="chev" width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK = '<svg width="13" height="13" viewBox="0 0 14 14"><path d="M3 7.4l2.7 2.7L11 4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** How long, in ms, the drawer stays open after a choice, so the card can be seen landing. */
const LINGER = 620;
const WAYS = { back: ['ArrowUp'], on: ['ArrowDown'] };

function signal(tone) {
  const node = el('span', { class: 'sig', 'aria-hidden': 'true' });
  const draw = (next) => node.replaceChildren(...bars(next).map((height, at) => {
    const bar = el('span', { class: 'bar' });
    bar.style.height = `${height}px`;
    bar.style.animationDelay = `${(at * 0.022).toFixed(3)}s`;
    return bar;
  }));
  draw(tone);
  return { node, draw };
}

function option(tone, at, list, pick) {
  const name = el('span');
  const node = el('button', { type: 'button', class: 'opt', role: 'option', on: {
    click: () => pick(tone),
    mouseenter: () => {
      list.style.setProperty('--over', at);
      list.classList.toggle('hovering', !node.classList.contains('on'));
    },
  } }, name, signal(tone).node);
  plainToPointer(node);
  node.style.setProperty('--row', at);
  return { node, name, tone };
}

/**
 * Make the sound chooser for one app. `up` opens the drawer over the trigger instead of
 * under it. Returns the node and the function that redraws it for a state.
 */
export function toneSelect(app, up, store) {
  const shape = signal('off');
  const name = el('span', { class: 'trig-name' });
  const shut = () => store.set((state) => (state.ui.openTone === app.id ? withUi(state, { openTone: null }) : state));
  let lingering = 0;
  const turn = (open) => {
    clearTimeout(lingering);
    store.set((state) => withUi(state, { openTone: open ? app.id : null }));
  };
  // Opened from the keyboard, the list takes the focus to its chosen row. The pointer needs none there.
  const enter = () => {
    turn(true);
    options[chosenRow(toneOf(store.get(), app.id))]?.node.focus();
  };
  // By itself WebKit passes over a button without a `tabindex`; in our own windows `panel_keys.py` sees to it that it does not.
  const trigger = el('button', { type: 'button', class: 'trig', tabindex: '0', 'aria-haspopup': 'listbox', on: {
    click: (event) => {
      event.stopPropagation();
      const opens = store.get().ui.openTone !== app.id;
      // Return and Space make a click that has no count of presses.
      if (opens && event.detail === 0) enter();
      else turn(opens);
    },
    keydown: (event) => {
      if (!['ArrowDown', 'ArrowUp'].includes(event.key) || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      enter();
    },
  } }, shape.node, name, picture(CHEVRON));
  plainToPointer(trigger);
  const tick = el('span', { class: 'tick' }, picture(CHECK));
  const list = el('div', { class: 'olist' }, el('span', { class: 'ohov', 'aria-hidden': 'true' }), el('span', { class: 'ocard', 'aria-hidden': 'true' }, tick));
  const pick = (tone) => {
    store.set((state) => withSettings(state, { tones: { ...state.settings.tones, [app.id]: tone } }));
    clearTimeout(lingering);
    lingering = setTimeout(shut, LINGER);
  };
  // Which sounds exist does not change while the panel runs.
  const tones = offered(store.get());
  const options = tones.map((tone, at) => option(tone, at, list, pick));
  // The row of a sound, or the first where it is not offered.
  const chosenRow = (tone) => Math.max(0, tones.indexOf(tone));
  list.append(...options.map((entry) => entry.node));
  const drawer = el('div', { class: up ? 'drawer up' : 'drawer', role: 'listbox', on: {
    click: (event) => event.stopPropagation(),
    mouseleave: () => list.classList.remove('hovering'),
    // Moving does not choose here: every choice is kept and shuts the list. Return and Space choose.
    keydown: (event) => {
      // Shutting gives the focus back to the trigger, and Tab goes on from there.
      if (event.key === 'Tab') shut();
      // Return that opened the list and is still held down does not choose.
      if (event.key === 'Enter' && event.repeat) event.preventDefault();
      const next = leadsTo(event, options.findIndex((entry) => entry.node === event.target), options.length, WAYS);
      if (next === null) return;
      event.preventDefault();
      options[next].node.focus();
    },
  } }, list);
  let shown = null;
  const update = (state, text, enabled) => {
    const tone = toneOf(state, app.id);
    const open = state.ui.openTone === app.id;
    const label = text.toneOf(app.name, text.tones[tone]);
    if (shown !== null && shown !== tone) {
      shape.draw(tone);
      replay(shape.node, 'play');
      replay(tick, 'land');
    } else if (shown === null) shape.draw(tone);
    shown = tone;
    say(name, text.tones[tone]);
    trigger.classList.toggle('open', open);
    trigger.classList.toggle('muted', !enabled);
    flag(trigger, 'aria-expanded', open);
    mark(trigger, 'aria-label', label);
    drawer.classList.toggle('open', open);
    // Focus must not be left on a row of a list that has shut.
    if (!open && drawer.contains(document.activeElement)) trigger.focus();
    drawer.inert = !open;
    mark(drawer, 'aria-label', label);
    const row = chosenRow(tone);
    list.style.setProperty('--at', row);
    options.forEach((entry, at) => {
      entry.node.classList.toggle('on', entry.tone === tone);
      flag(entry.node, 'aria-selected', entry.tone === tone);
      mark(entry.node, 'tabindex', at === row ? '0' : '-1');
      say(entry.name, text.tones[entry.tone]);
    });
  };
  return { node: el('span', { class: 'sel' }, trigger, drawer), update };
}
