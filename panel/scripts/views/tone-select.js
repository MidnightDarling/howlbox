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
/** The room, in px, between a trigger and its list, as in tone-select.css, and between the list and the foot of what scrolls. */
const [GAP, EDGE] = [9, 8];
/** How high a row of the list is, in px, and the room above the first and below the last, as in tone-select.css. */
const [ROW, PAD] = [36, 6];
/** How far, in px, the pointer may be from where it pressed and still be on that spot. */
const NEAR = 4;

/**
 * How far, in px, a list `tall` px high is moved from under its trigger so that none of it is cut off, from the
 * boxes of the trigger and of the `port` that scrolls. It is moved up and never down, and its top stays in the port:
 * what leaves a scrolling page at its foot can be scrolled to, and what leaves it at its top cannot.
 */
export function lifted(port, trigger, tall) {
  const under = trigger.bottom + GAP;
  return Math.min(0, Math.max(port.bottom - EDGE - tall, port.top) - under);
}

/**
 * How tall, in px, a list of so many `rows` is in the `port` that scrolls: all of them where they fit. Where they do not, it
 * ends in the middle of a row, so that it is seen to go on, and scrolls by itself: the page behind it stays where it is.
 */
export function tallest(port, rows) {
  const [all, free] = [rows * ROW + 2 * PAD, port.bottom - port.top - 2 * EDGE];
  return all <= free ? all : PAD + (Math.max(1, Math.floor((free - PAD) / ROW - .5)) + .5) * ROW;
}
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
    click: (event) => pick(tone, event),
    mouseenter: () => {
      list.style.setProperty('--over', at);
      list.classList.toggle('hovering', !node.classList.contains('on'));
    },
  } }, name, signal(tone).node);
  plainToPointer(node);
  node.style.setProperty('--row', at);
  return { node, name, tone };
}

/** Make the sound chooser for one app. Returns the node and the function that redraws it for a state. */
export function toneSelect(app, store) {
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
  // Where the pointer pressed the trigger, for as long as it has not left that spot. The list can come to lie over
  // its trigger, and a second press on the spot, as the second half of a double click is, is still meant for the trigger.
  let pressed = null;
  const onSpot = (event) => pressed !== null && Math.abs(event.clientX - pressed.x) + Math.abs(event.clientY - pressed.y) <= NEAR;
  const trigger = el('button', { type: 'button', class: 'trig', tabindex: '0', 'aria-haspopup': 'listbox', on: {
    click: (event) => {
      event.stopPropagation();
      // A press from the keyboard has no count of presses, and no spot.
      pressed = event.detail > 0 ? { x: event.clientX, y: event.clientY } : null;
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
  const pick = (tone, event) => {
    clearTimeout(lingering);
    if (event.detail > 0 && onSpot(event)) return shut();
    store.set((state) => withSettings(state, { tones: { ...state.settings.tones, [app.id]: tone } }));
    lingering = setTimeout(shut, LINGER);
  };
  // Which sounds exist does not change while the panel runs.
  const tones = offered(store.get());
  const options = tones.map((tone, at) => option(tone, at, list, pick));
  // The row of a sound, or the first where it is not offered.
  const chosenRow = (tone) => Math.max(0, tones.indexOf(tone));
  list.append(...options.map((entry) => entry.node));
  // An edge fades only while more of the list lies beyond it.
  const edges = () => {
    roll.classList.toggle('past', roll.scrollTop > 1);
    roll.classList.toggle('more', roll.scrollHeight - roll.scrollTop - roll.clientHeight > 1);
  };
  const roll = el('div', { class: 'oroll', on: { scroll: edges } }, list);
  // Until it has been opened it rests over its trigger: what leaves a scrolling page at its top adds nothing to scroll to.
  const drawer = el('div', { class: 'drawer up', role: 'listbox', on: {
    click: (event) => event.stopPropagation(),
    mouseleave: () => list.classList.remove('hovering'),
    pointermove: (event) => { if (!onSpot(event)) pressed = null; },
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
  } }, roll);
  // The room under a trigger differs from line to line and with how far the page is scrolled, so it looks each time it opens.
  let lies = null;
  const settle = (row) => {
    const port = trigger.closest('.scroll')?.getBoundingClientRect();
    if (!port) return;
    const tall = tallest(port, options.length);
    roll.style.maxHeight = `${tall}px`;
    // The chosen sound is in sight, and the one after it.
    roll.scrollTop = Math.max(0, Math.min(row + 2, options.length) * ROW + PAD - tall);
    edges();
    const shift = `${lifted(port, trigger.getBoundingClientRect(), drawer.offsetHeight)}px`;
    // One that is opened again while it shuts turns round where it is.
    if (shift === lies) return;
    lies = shift;
    // It opens from where it will lie, not on its way there from where it lay.
    drawer.style.transition = 'none';
    drawer.classList.remove('up');
    drawer.style.setProperty('--shift', shift);
    void drawer.offsetHeight;
    drawer.style.transition = '';
  };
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
    const row = chosenRow(tone);
    if (open && !drawer.classList.contains('open')) settle(row);
    drawer.classList.toggle('open', open);
    // Focus must not be left on a row of a list that has shut.
    if (!open && drawer.contains(document.activeElement)) trigger.focus();
    drawer.inert = !open;
    mark(drawer, 'aria-label', label);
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
