// The list of an app's sounds: where it opens, so that every sound in it can be pressed.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createStore } from '../scripts/store.js';
import { stringsFor } from '../scripts/strings.js';
import { lifted, tallest, toneSelect } from '../scripts/views/tone-select.js';
import { state } from './helpers.js';
import { page } from './standin.js';

/** The page of apps as the panel draws it: what scrolls, the tops of the six triggers, and how tall the list is. */
const PORT = { top: 92, bottom: 530 };
const TALL = 300;
const TOPS = [155, 235, 279, 323, 367, 411];
const trigger = (row) => ({ top: TOPS[row], bottom: TOPS[row] + 34 });

/** Where the list comes to lie for a trigger: under it by the 9px the style sheet leaves, and moved by what `lifted` answers. */
function lies(port, at, tall) {
  const top = at.bottom + 9 + lifted(port, at, tall);
  return { top, bottom: top + tall };
}

test('the list opens right under its trigger where all of it fits there', () => {
  assert.equal(lifted(PORT, trigger(0), TALL), 0);
  assert.deepEqual(lies(PORT, trigger(0), TALL), { top: 198, bottom: 498 });
});

test('where it would be cut off it is moved up until none of it is, and stays clear of the foot', () => {
  for (let row = 1; row < 6; row += 1) assert.deepEqual(lies(PORT, trigger(row), TALL), { top: 222, bottom: 522 }, `row ${row + 1}`);
});

test('in a room shorter than the list its top stays inside, so that the rest can be scrolled to', () => {
  const small = { top: 92, bottom: 292 };
  for (let row = 0; row < 3; row += 1) assert.equal(lies(small, trigger(row), TALL).top >= small.top, true, `row ${row + 1}`);
  assert.equal(lies(small, { top: 100, bottom: 134 }, TALL).top, small.top);
});

test('a list that fits is as tall as its rows, and one that does not ends in the middle of a row, so that it is seen to go on', () => {
  assert.equal(tallest(PORT, 8), 8 * 36 + 12);
  assert.equal(tallest(PORT, 11), 11 * 36 + 12);
  for (const height of [200, 300, 435, 438, 600]) {
    const port = { top: 92, bottom: 92 + height };
    for (const rows of [12, 14, 30]) {
      const tall = tallest(port, rows);
      if (tall === rows * 36 + 12) continue;
      assert.equal((tall - 6) % 36, 18, `${rows} rows in ${height}px`);
      for (const at of [trigger(0), { top: 300, bottom: 334 }]) {
        const { top, bottom } = lies(port, { top: Math.min(at.top, port.bottom - 34), bottom: Math.min(at.bottom, port.bottom) }, tall);
        assert.equal(top >= port.top && bottom <= port.bottom, true, `${rows} rows in ${height}px lie inside the page, which need not scroll`);
      }
    }
  }
});

test('it is never moved down, also under a trigger that has half left the top of the page', () => {
  assert.equal(lifted(PORT, { top: 70, bottom: 104 }, TALL), 0);
});

/** The chooser of the first app on a stand-in page, inside what scrolls, drawn again after every change. */
function chooser(t) {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  const store = createStore(state({ ui: { view: 'setup' } }));
  const app = store.get().apps[0];
  const made = toneSelect(app, store);
  const scroll = document.createElement('div');
  scroll.className = 'scroll';
  scroll.append(made.node);
  document.body.append(scroll);
  const draw = (next) => made.update(next, stringsFor('en'), true);
  store.subscribe(draw);
  draw(store.get());
  const [button, drawer] = [made.node.querySelector('.trig'), made.node.querySelector('.drawer')];
  scroll.box = { top: PORT.top, height: PORT.bottom - PORT.top };
  drawer.offsetHeight = TALL;
  return { store, app, button, drawer, rows: drawer.querySelectorAll('.opt') };
}

/** A press of the pointer on an element, at a place in the window. */
const press = (node, [x, y]) => node.listeners.get('click').forEach((heard) => heard({ target: node, detail: 1, clientX: x, clientY: y, stopPropagation() {} }));

test('the list finds its place each time it opens, from where its trigger is then', (t) => {
  const { button, drawer } = chooser(t);
  const opened = (row) => {
    button.box = { top: TOPS[row], height: 34 };
    button.click();
    const found = { open: drawer.classList.contains('open'), up: drawer.classList.contains('up'), shift: drawer.style.properties.get('--shift') };
    button.click();
    return found;
  };
  assert.equal(drawer.classList.contains('up'), true);
  assert.deepEqual(opened(0), { open: true, up: false, shift: '0px' });
  assert.deepEqual(opened(2), { open: true, up: false, shift: '-100px' });
  assert.deepEqual(opened(5), { open: true, up: false, shift: '-232px' });
  assert.deepEqual(opened(0), { open: true, up: false, shift: '0px' });
  assert.equal(drawer.classList.contains('open'), false);
});

test('a list that opens is no taller than the page, shows the chosen sound, and fades where it goes on', (t) => {
  const { button, drawer, store, app } = chooser(t);
  const roll = drawer.querySelector('.oroll');
  const rows = drawer.querySelectorAll('.opt');
  Object.assign(roll, { clientHeight: 420, scrollHeight: rows.length * 36 + 12, scrollTop: 0 });
  button.box = { top: TOPS[0], height: 34 };
  const edges = () => ['past', 'more'].map((name) => roll.classList.contains(name));
  button.click();
  assert.equal(roll.style.maxHeight, `${tallest(PORT, rows.length)}px`);
  assert.deepEqual([roll.scrollTop, edges()], [0, [false, true]], 'the third sound is seen from the top');
  button.click();
  store.set((now) => ({ ...now, settings: { ...now.settings, tones: { [app.id]: 'off' } } }));
  button.click();
  assert.equal(roll.scrollTop >= rows.length * 36 + 6 - 420, true, 'the last one is all in sight');
  roll.scrollTop = roll.scrollHeight - roll.clientHeight;
  roll.listeners.get('scroll').forEach((heard) => heard({}));
  assert.deepEqual(edges(), [true, false]);
});

test('a list that is opened again where it lay turns round as it is: only one that lies elsewhere is put there at once', (t) => {
  const { button, drawer } = chooser(t);
  button.box = { top: TOPS[2], height: 34 };
  button.click();
  drawer.style.transition = 'as it was';
  button.click();
  button.click();
  assert.equal(drawer.style.transition, 'as it was');
  button.click();
  button.box = { top: TOPS[0], height: 34 };
  button.click();
  assert.deepEqual([drawer.style.transition, drawer.style.properties.get('--shift')], ['', '0px']);
});

test('a second press on the spot that opened the list shuts it, though a sound lies there now: no sound is chosen by a double click', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { store, app, button, drawer, rows } = chooser(t);
  const [spot, other] = [[300, 340], [300, 420]];
  const chosen = () => store.get().settings.tones[app.id];
  const before = chosen();
  const [row, next] = rows.filter((one) => !one.classList.contains('on'));
  press(button, spot);
  assert.equal(drawer.classList.contains('open'), true);
  press(row, [spot[0] + 2, spot[1] - 1]);
  assert.deepEqual([chosen(), drawer.classList.contains('open')], [before, false], 'the press was for the trigger');
  press(button, spot);
  drawer.listeners.get('pointermove').forEach((heard) => heard({ clientX: spot[0] + 1, clientY: spot[1] }));
  press(row, spot);
  assert.deepEqual([chosen(), drawer.classList.contains('open')], [before, false], 'a pointer that trembles has not left');
  // Once the pointer has been elsewhere, a press on that spot is a choice like any other: the list stays for a moment, then shuts.
  press(button, spot);
  drawer.listeners.get('pointermove').forEach((heard) => heard({ clientX: other[0], clientY: other[1] }));
  press(row, spot);
  assert.notEqual(chosen(), before);
  assert.deepEqual([row.classList.contains('on'), drawer.classList.contains('open')], [true, true]);
  t.mock.timers.tick(620);
  assert.equal(drawer.classList.contains('open'), false);
  // So is a press anywhere else, and one from the keyboard, which has no place.
  press(button, spot);
  press(next, other);
  assert.equal(next.classList.contains('on'), true);
  t.mock.timers.tick(620);
  press(button, spot);
  row.listeners.get('click').forEach((heard) => heard({ target: row, detail: 0, clientX: 0, clientY: 0, stopPropagation() {} }));
  assert.equal(row.classList.contains('on'), true);
  t.mock.timers.tick(620);
  assert.equal(drawer.classList.contains('open'), false);
});

test('the style sheet puts the list where the script reckons it: 9px under its trigger, and moved by --shift when it is open', () => {
  const css = readFileSync(new URL('../styles/tone-select.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
  assert.match(css, /\.drawer \{ position: absolute; right: -14px; top: calc\(100% \+ 9px\);/);
  // And as tall as the script reckons it: rows of 36px, with 6px above the first and below the last.
  assert.match(css, /\.opt \{[^}]* height: 36px;/);
  assert.match(css, /\.oroll \{ box-sizing: border-box; padding: 6px;[^}]* overflow-y: auto; overscroll-behavior: contain;/);
  assert.match(css, /\.drawer\.open \{ opacity: 1; transform: translateY\(var\(--shift, 0px\)\) scale\(1\);/);
});
