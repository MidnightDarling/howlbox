// The panel's own two keys: Escape shuts the reply or the usage card that is open, and Command or Control with a comma goes to setup.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mountShortcuts } from '../scripts/rail.js';
import { withUi } from '../scripts/store.js';
import { stringsFor } from '../scripts/strings.js';
import { mountUsage } from '../scripts/views/usage.js';
import { NOW, state } from './helpers.js';
import { stage, talks } from './stage.js';

/** The real inbox and usage view on the stand-in page, with the panel's keys. `press` answers whether the key was taken. */
function panel(t, first, mac = true) {
  const made = stage(t, first);
  const heard = [];
  document.addEventListener = (type, act, how) => { assert.deepEqual([type, how], ['keydown', { capture: true }]); heard.push(act); };
  made.root.setAttribute('id', 'view-inbox');
  const usage = document.createElement('div');
  document.body.append(usage);
  const draw = mountUsage(usage, made.store, () => NOW);
  const update = (next, before) => draw(next, stringsFor('en'), before);
  made.store.subscribe(update);
  update(made.store.get(), null);
  mountShortcuts(document, made.store, mac);
  const press = (key, more = {}) => {
    let taken = false;
    for (const act of heard) act({ key, preventDefault: () => { taken = true; }, ...more });
    return taken;
  };
  return { ...made, usage, press, ui: () => made.store.get().ui };
}

const REPLIES = [...talks('claude', 2, { unread: 1 }), ...talks('gpt', 1)];
const open = (ui = {}) => state({ replies: REPLIES, ui: { openReply: 'claude-0-0', ...ui } });

test('Escape shuts the open reply, and then does nothing', (t) => {
  const { press, ui } = panel(t, open());
  assert.equal(press('Escape'), true);
  assert.equal(ui().openReply, null);
  const before = ui();
  assert.equal(press('Escape'), false);
  assert.equal(ui(), before);
});

test('the keyboard goes from the drawer that shuts to the line it belongs to', (t) => {
  const { press, root } = panel(t, open());
  const item = root.querySelector('.item.open');
  item.querySelector('.lk').children[0].focus();
  press('Escape');
  assert.equal(document.activeElement, item.querySelector('.row'));
});

test('Escape shuts the open usage card in the usage view, and leaves the reply that is open behind it', (t) => {
  const { press, ui, usage } = panel(t, open({ view: 'usage', openUsage: 'claude' }));
  assert.ok(usage.querySelector('.uitem.open'), 'a card is open');
  press('Escape');
  assert.deepEqual([ui().openUsage, ui().openReply], [null, 'claude-0-0']);
  assert.equal(usage.querySelector('.uitem.open'), null);
});

test('a card that does not fold, and a reply or a card that is not seen, are left alone', (t) => {
  const { press, ui, store } = panel(t, open({ view: 'usage', app: 'claude', openUsage: 'claude' }));
  for (const fields of [{}, { view: 'inbox', app: 'gpt' }, { view: 'setup', app: 'all' }, { view: 'inbox', compact: true }, { view: 'usage' }]) {
    store.set((now) => withUi(now, fields));
    assert.equal(press('Escape'), false, JSON.stringify(fields));
    assert.deepEqual([ui().openUsage, ui().openReply], ['claude', 'claude-0-0'], JSON.stringify(fields));
  }
});

test('what lies over the list goes first: the sheet about a newer version, or an open list of sounds', (t) => {
  const { press, ui, store } = panel(t, open());
  const sheet = document.createElement('div');
  sheet.className = 'news-sheet open';
  document.body.append(sheet);
  assert.equal(press('Escape'), false);
  sheet.classList.remove('open');
  store.set((now) => withUi(now, { openTone: 'claude' }));
  assert.equal(press('Escape'), false);
  assert.equal(ui().openReply, 'claude-0-0');
});

test('Command and a comma go to setup on a Mac, Control and a comma elsewhere, and the folded panel opens for it', (t) => {
  for (const [mac, mine, other] of [[true, 'metaKey', 'ctrlKey'], [false, 'ctrlKey', 'metaKey']]) {
    const { press, ui, store } = panel(t, open({ compact: true, keys: true }), mac);
    for (const held of [{}, { [other]: true }, { [mine]: true, shiftKey: true }, { [mine]: true, altKey: true }, { metaKey: true, ctrlKey: true }]) {
      assert.equal(press(',', held), false, JSON.stringify(held));
    }
    assert.equal(ui().view, 'inbox');
    assert.equal(press(',', { [mine]: true }), true);
    const { view, compact, keys } = ui();
    assert.deepEqual({ view, compact, keys }, { view: 'setup', compact: false, keys: false });
    const before = store.get();
    assert.equal(press(',', { [mine]: true }), true, 'in setup it is still the panel\'s');
    assert.equal(store.get(), before);
  }
});

test('a key held down, held with another or already answered is not taken', (t) => {
  const { press, ui } = panel(t, open());
  for (const more of [{ repeat: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }, { defaultPrevented: true }, { isComposing: true }]) {
    assert.equal(press('Escape', more), false, JSON.stringify(more));
  }
  assert.equal(ui().openReply, 'claude-0-0');
});

test('on the way to setup the sheet about a newer version is shut, as a press on the drum would', (t) => {
  const { press } = panel(t, open());
  const [sign, sheet] = ['news-key', 'news-sheet open'].map((name) => Object.assign(document.createElement('div'), { className: name }));
  document.body.append(sign, sheet);
  sign.addEventListener('click', () => sheet.classList.remove('open'));
  press(',', { metaKey: true });
  assert.equal(sheet.classList.contains('open'), false);
});
