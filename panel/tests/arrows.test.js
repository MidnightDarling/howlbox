// The keyboard on the controls that are made of several parts: each group is one stop of Tab, the arrow keys, Home and End
// lead about in it, and what is chosen is said to a screen reader.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { leadsTo } from '../scripts/arrows.js';
import { offered } from '../scripts/model/tones.js';
import { mountNav } from '../scripts/nav.js';
import { createStore, withSettings } from '../scripts/store.js';
import { stringsFor } from '../scripts/strings.js';
import { level, segment } from '../scripts/views/controls.js';
import { toneSelect } from '../scripts/views/tone-select.js';
import { state } from './helpers.js';
import { page } from './standin.js';

const text = stringsFor('en');

/** A stand-in page where, as on the page, nothing that is inert or stands in something inert takes the focus. */
function stand(t) {
  globalThis.document = page();
  const make = document.createElement;
  document.createElement = (tag) => {
    const node = make(tag);
    const focus = node.focus.bind(node);
    node.focus = () => {
      for (let at = node; at; at = at.parent) if (at.inert) return;
      focus();
    };
    return node;
  };
  t.after(() => { delete globalThis.document; });
}

/** Let `node` and everything it is in hear of something, as the page would. Answers whether the page's own way of taking it was called off. */
function tell(node, type, about = {}) {
  let [kept, on] = [false, true];
  const event = { type, target: node, ...about, preventDefault: () => { kept = true; }, stopPropagation: () => { on = false; } };
  for (let at = node; at && on; at = at.parent) for (const heard of at.listeners.get(type) ?? []) heard(event);
  return kept;
}

/** Press a key where the focus is. */
const press = (key, about) => tell(document.activeElement, 'keydown', { key, ...about });
/** The places in a group that Tab stops at, and those that are said to be chosen by `name`. */
const stops = (nodes) => nodes.flatMap((node, at) => (node.getAttribute('tabindex') === '0' ? [at] : []));
const chosen = (nodes, name) => {
  assert.ok(nodes.every((node) => ['true', 'false'].includes(node.getAttribute(name))), 'each says whether it is chosen');
  return nodes.flatMap((node, at) => (node.getAttribute(name) === 'true' ? [at] : []));
};
const focused = (nodes) => nodes.indexOf(document.activeElement);

test('a key leads to a place in the group or, where it is none of its keys or belongs to the system, nowhere', () => {
  const ways = { back: ['ArrowUp'], on: ['ArrowDown'] };
  const from = (at, key, about = {}) => leadsTo({ key, ...about }, at, 4, { ...ways, ...about.ways });
  assert.deepEqual([from(1, 'ArrowDown'), from(1, 'ArrowUp'), from(1, 'Home'), from(1, 'End')], [2, 0, 0, 3]);
  assert.deepEqual([from(3, 'ArrowDown'), from(0, 'ArrowUp')], [3, 0], 'it ends at the ends');
  const round = { ways: { round: true } };
  assert.deepEqual([from(3, 'ArrowDown', round), from(0, 'ArrowUp', round)], [0, 3], 'or goes round');
  assert.deepEqual([from(1, 'ArrowRight'), from(1, 'a'), from(1, 'Tab')], [null, null, null]);
  for (const held of ['metaKey', 'ctrlKey', 'altKey']) assert.equal(from(1, 'ArrowDown', { [held]: true }), null, held);
});

test('to a press of the pointer each part is a button like any other, and a stop of Tab again right after it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const parts = [() => bar(t).tabs(), () => few(t).options, () => sounds(t).options];
  for (const make of parts) {
    const nodes = make();
    const before = nodes.map((node) => node.getAttribute('tabindex'));
    for (const node of nodes) {
      tell(node, 'mousedown');
      assert.equal(node.getAttribute('tabindex'), null);
    }
    t.mock.timers.tick(0);
    assert.deepEqual(nodes.map((node) => node.getAttribute('tabindex')), before);
  }
});

test('a choice drawn anew during a press stands', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { options } = few(t);
  tell(options[2], 'mousedown');
  tell(options[2], 'click');
  t.mock.timers.tick(0);
  assert.deepEqual(stops(options), [2]);
});

/** The app bar for a state, drawn again after every change. */
function bar(t, first = state()) {
  stand(t);
  const nav = document.createElement('nav');
  document.body.append(nav);
  const store = createStore(first);
  const update = mountNav(nav, store);
  store.subscribe((next) => update(next, text));
  update(first, text);
  return { store, tabs: () => nav.querySelectorAll('.ntab') };
}

test('the app bar is one stop of Tab, at the app that is chosen, and each tab says whether it is', (t) => {
  const { store, tabs } = bar(t);
  assert.deepEqual([stops(tabs()), chosen(tabs(), 'aria-selected')], [[0], [0]]);
  tell(tabs()[2], 'click');
  assert.equal(store.get().ui.app, 'gpt');
  assert.deepEqual([stops(tabs()), chosen(tabs(), 'aria-selected')], [[2], [2]]);
});

test('on the app bar the arrow keys, Home and End choose the app they lead to, round its ends', (t) => {
  const { store, tabs } = bar(t);
  tabs()[0].focus();
  for (const [key, at, app] of [['ArrowRight', 1, 'claude'], ['ArrowLeft', 0, 'all'], ['ArrowLeft', 3, 'hermes'], ['ArrowRight', 0, 'all'], ['End', 3, 'hermes'], ['Home', 0, 'all']]) {
    assert.equal(press(key), true, key);
    assert.deepEqual([focused(tabs()), store.get().ui.app], [at, app], key);
    assert.deepEqual([stops(tabs()), chosen(tabs(), 'aria-selected')], [[at], [at]], key);
  }
});

test('the app bar leaves alone the keys that are not its own', (t) => {
  const { store, tabs } = bar(t);
  tabs()[1].focus();
  for (const [key, about] of [['ArrowDown'], ['ArrowUp'], ['Tab'], ['ArrowRight', { metaKey: true }]]) assert.equal(press(key, about), false, key);
  assert.deepEqual([focused(tabs()), store.get().ui.app], [1, 'all']);
});

/** A choice among three, drawn again with whatever is picked. */
function few(t) {
  stand(t);
  const picked = [];
  const values = ['a', 'b', 'c'];
  const control = segment(values, (value) => { picked.push(value); draw(value); });
  const draw = (value) => control.update(value, { a: 'A', b: 'B', c: 'C' }, 'letters');
  document.body.append(control.node);
  draw('b');
  return { picked, options: control.node.querySelectorAll('.seg-opt') };
}

test('a choice among a few is one stop of Tab, at the one that is chosen', (t) => {
  const { options } = few(t);
  assert.deepEqual([stops(options), chosen(options, 'aria-checked')], [[1], [1]]);
  tell(options[2], 'click');
  assert.deepEqual([stops(options), chosen(options, 'aria-checked')], [[2], [2]]);
});

test('among a few the arrow keys, Home and End choose the one they lead to, round the ends', (t) => {
  const { options } = few(t);
  options[1].focus();
  for (const [key, at] of [['ArrowRight', 2], ['ArrowLeft', 1], ['ArrowDown', 2], ['ArrowUp', 1], ['Home', 0], ['ArrowLeft', 2], ['ArrowRight', 0], ['ArrowUp', 2], ['ArrowDown', 0], ['End', 2]]) {
    assert.equal(press(key), true, key);
    assert.deepEqual([focused(options), stops(options), chosen(options, 'aria-checked')], [at, [at], [at]], key);
  }
});

test('a key that leads to the one already chosen does not choose it again, and other keys are left alone', (t) => {
  const { options, picked } = few(t);
  options[1].focus();
  press('End');
  assert.equal(press('End'), true);
  assert.deepEqual(picked, ['c']);
  for (const [key, about] of [['Tab'], [' '], ['ArrowLeft', { altKey: true }]]) assert.equal(press(key, about), false, key);
  assert.deepEqual(picked, ['c']);
});

/** A level between two ends, drawn again with whatever is set. */
function slider(t, first, ends) {
  stand(t);
  const control = level((value) => control.update(value, true, 'level'), ends);
  document.body.append(control.node);
  control.update(first, true, 'level');
  control.node.focus();
  return () => Number(control.node.getAttribute('aria-valuenow'));
}

test('on a level the arrow keys go a small way, Page Up and Page Down a longer one, and Home and End to its ends', (t) => {
  for (const [ends, first, expected] of [
    [undefined, 50, { ArrowRight: 55, ArrowUp: 55, ArrowLeft: 45, ArrowDown: 45, PageUp: 70, PageDown: 30, Home: 1, End: 100 }],
    [[0, 10], 5, { ArrowRight: 6, ArrowUp: 6, ArrowLeft: 4, ArrowDown: 4, PageUp: 7, PageDown: 3, Home: 0, End: 10 }],
  ]) {
    for (const [key, value] of Object.entries(expected)) {
      const now = slider(t, first, ends);
      assert.equal(press(key), true, key);
      assert.equal(now(), value, key);
      assert.equal(press('a'), false);
    }
  }
});

test('a level goes no further than its ends', (t) => {
  const now = slider(t, 95);
  press('PageUp');
  assert.equal(now(), 100);
  press('Home');
  press('PageDown');
  assert.equal(now(), 1);
});

/** The sounds of GPT, whose own is `wood`, between two other controls, drawn again after every change. */
function sounds(t, overrides) {
  stand(t);
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = createStore(state(overrides));
  const control = toneSelect({ id: 'gpt', name: 'GPT' }, false, store);
  document.body.append(control.node);
  const draw = (next) => control.update(next, text, true);
  store.subscribe(draw);
  draw(store.get());
  const trigger = control.node.querySelector('.trig');
  const options = control.node.querySelectorAll('.opt');
  return { store, trigger, options, tones: offered(store.get()), open: () => store.get().ui.openTone === 'gpt', tone: () => store.get().settings.tones.gpt ?? null };
}
/** Return or Space on a button: the page makes a click of it that has no `detail`. */
const enter = () => tell(document.activeElement, 'click', { detail: 0 });

test('the list of sounds is one stop of Tab, at the chosen sound, and each says whether it is chosen', (t) => {
  const { store, options, tones } = sounds(t);
  const wood = tones.indexOf('wood');
  assert.deepEqual([stops(options), chosen(options, 'aria-selected')], [[wood], [wood]]);
  store.set((now) => withSettings(now, { tones: { gpt: 'glass' } }));
  const glass = tones.indexOf('glass');
  assert.deepEqual([stops(options), chosen(options, 'aria-selected')], [[glass], [glass]]);
});

test('the way into the list of sounds is a stop of Tab of its own, also where the system passes over plain buttons', (t) => {
  const { trigger } = sounds(t);
  assert.equal(trigger.getAttribute('tabindex'), '0');
  tell(trigger, 'mousedown');
  assert.equal(trigger.getAttribute('tabindex'), null, 'and to the pointer it is a button like any other');
  t.mock.timers.tick(0);
  assert.equal(trigger.getAttribute('tabindex'), '0');
});

test('opened from the keyboard, the list of sounds has the focus on the chosen one', (t) => {
  for (const way of [enter, () => press('ArrowDown'), () => press('ArrowUp')]) {
    const { trigger, options, tones, open } = sounds(t, { settings: { tones: { gpt: 'drum' } } });
    trigger.focus();
    way();
    assert.deepEqual([open(), focused(options)], [true, tones.indexOf('drum')]);
  }
});

test('opened with the pointer, the list of sounds takes no focus', (t) => {
  const { trigger, open } = sounds(t);
  trigger.focus();
  tell(trigger, 'click', { detail: 1 });
  assert.deepEqual([open(), document.activeElement === trigger], [true, true]);
  // From there the arrow keys lead into it, and it stays open.
  press('ArrowDown');
  assert.deepEqual([open(), document.activeElement.classList.contains('opt')], [true, true]);
});

test('in the list of sounds the arrow keys, Home and End move the focus, end at its ends, and choose nothing', (t) => {
  const { trigger, options, tones, tone, open } = sounds(t);
  const last = tones.length - 1;
  trigger.focus();
  enter();
  for (const [key, at] of [['Home', 0], ['ArrowUp', 0], ['ArrowDown', 1], ['ArrowDown', 2], ['ArrowUp', 1], ['End', last], ['ArrowDown', last]]) {
    assert.equal(press(key), true, key);
    assert.equal(focused(options), at, key);
  }
  assert.deepEqual([tone(), chosen(options, 'aria-selected'), open()], [null, [tones.indexOf('wood')], true]);
  assert.equal(press('ArrowRight'), false);
});

test('Return chooses the sound that has the focus, and the focus goes back as the list shuts', (t) => {
  const { trigger, tones, tone, open } = sounds(t);
  trigger.focus();
  enter();
  press('End');
  enter();
  assert.deepEqual([tone(), open()], [tones.at(-1), true]);
  t.mock.timers.tick(620);
  assert.deepEqual([open(), document.activeElement === trigger], [false, true]);
});

test('Return held down opens the list of sounds and chooses nothing', (t) => {
  const { trigger } = sounds(t);
  trigger.focus();
  enter();
  assert.equal(press('Enter', { repeat: true }), true, 'the page makes no click of it');
  assert.equal(press('Enter'), false);
});

test('Tab leaves the list of sounds from where it was opened, and shuts it', (t) => {
  const { trigger, tone, open } = sounds(t);
  trigger.focus();
  enter();
  press('ArrowDown');
  assert.equal(press('Tab'), false, 'the page goes on to the next control by itself');
  assert.deepEqual([open(), document.activeElement === trigger, tone()], [false, true, null]);
});

test('a list opened anew with an arrow key is not shut by the choice made before', (t) => {
  const { trigger, open } = sounds(t);
  trigger.focus();
  enter();
  enter();
  press('Tab');
  press('ArrowDown');
  t.mock.timers.tick(620);
  assert.equal(open(), true);
});
