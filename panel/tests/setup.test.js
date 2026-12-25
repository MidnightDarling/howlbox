// The setup view as a whole: what the user can switch there reaches the settings, and its foot is there.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CLEAREST } from '../scripts/data/adopt.js';
import { createStore, withUi } from '../scripts/store.js';
import { LANGUAGES, stringsFor } from '../scripts/strings.js';
import { mountSetup } from '../scripts/views/setup.js';
import { state } from './helpers.js';
import { page } from './standin.js';

const text = stringsFor('en');

/** The setup view for a state on a stand-in page, drawn again after every change, in the language of its settings: English unless a test says otherwise. */
function setup(t, overrides = {}) {
  globalThis.document = page();
  document.addEventListener = () => {};
  globalThis.ResizeObserver = class { observe() {} };
  t.after(() => { delete globalThis.document; delete globalThis.ResizeObserver; });
  const root = document.createElement('div');
  document.body.append(root);
  const store = createStore(state({ ...overrides, settings: { language: 'en', ...overrides.settings }, ui: { view: 'setup', ...overrides.ui } }));
  const update = mountSetup(root, store);
  const draw = (next) => update(next, stringsFor(next.settings.language));
  store.subscribe(draw);
  draw(store.get());
  return { root, store };
}

const lineOf = (root, name) => root.querySelectorAll('.line').find((node) => node.querySelector('.sw')?.getAttribute('aria-label') === name);

test('every on-off setting has its switch, and a press changes that setting alone', (t) => {
  for (const name of ['startup', 'sync', 'updates', 'wake', 'perch']) {
    const { root, store } = setup(t);
    const before = store.get().settings;
    const control = root.querySelectorAll('.sw').find((node) => node.getAttribute('aria-label') === text[name]);
    assert.ok(control, `${name} has a switch`);
    assert.equal(control.getAttribute('aria-checked'), 'true');
    control.click();
    assert.deepEqual(store.get().settings, { ...before, [name]: false });
    assert.equal(control.getAttribute('aria-checked'), 'false');
  }
});

test('only that GitHub is asked is said under the pointer', (t) => {
  const { root } = setup(t);
  const said = root.querySelectorAll('.tt').filter((tip) => !tip.hidden).map((tip) => tip.textContent);
  assert.deepEqual(said, [text.updatesTip]);
});

test('a switch the window has no use for yet is left out', (t) => {
  const { root } = setup(t, { settings: { startup: null } });
  assert.equal(lineOf(root, text.startup).hidden, true);
});

/** What the line of starting at login says under its switch: what is to be seen, and what a screen reader is told. */
function under(root, words = text) {
  const line = lineOf(root, words.startup);
  const seen = line.querySelector('.fold-y');
  return [seen.classList.contains('shut') ? null : seen.querySelector('.why').textContent, line.querySelector('.heard').textContent || null];
}

test('why starting at login could not be switched is said under its switch, in the language of the panel, also when that changes', (t) => {
  for (const why of Object.keys(text.startupRefused)) {
    const { root, store } = setup(t, { settings: { startup: false } });
    assert.deepEqual(under(root), [null, null], 'nothing is said before anything was asked');
    store.set((now) => withUi(now, { refused: { stays: false, why } }));
    assert.deepEqual(under(root), [text.startupRefused[why], text.startupRefused[why]]);
    for (const { code } of LANGUAGES) {
      store.set((now) => ({ ...now, settings: { ...now.settings, language: code } }));
      const words = stringsFor(code);
      assert.deepEqual(under(root, words), [words.startupRefused[why], words.startupRefused[why]], code);
    }
  }
});

test('a reason the panel has no words for is told as one that is not known', (t) => {
  for (const why of ['constructor', 'somethingNew']) {
    const { root } = setup(t, { settings: { startup: false }, ui: { refused: { stays: false, why } } });
    assert.deepEqual(under(root), [text.startupRefused.failed, text.startupRefused.failed]);
  }
});

test('it stands for as long as the switch stays as it was, whichever way that is', (t) => {
  for (const stays of [false, true]) {
    const { root, store } = setup(t, { settings: { startup: stays }, ui: { refused: { stays, why: 'denied' } } });
    assert.equal(under(root)[1], text.startupRefused.denied);
    // Pressed again, or allowed meanwhile in the system's own settings.
    store.set((now) => ({ ...now, settings: { ...now.settings, startup: !stays } }));
    assert.deepEqual(under(root), [null, null]);
  }
});

test('once the switch has moved it is over, and does not come back with the next press', (t) => {
  const { root, store } = setup(t, { settings: { startup: false }, ui: { refused: { stays: false, why: 'switchedOff' } } });
  const move = (startup) => store.set((now) => ({ ...now, settings: { ...now.settings, startup } }));
  move(true);
  move(false);
  assert.deepEqual(under(root), [null, null], 'allowed in System Settings meanwhile, and then switched off here');
});

test('an answer that comes while the user looks elsewhere is told when they are back', (t) => {
  const { root, store } = setup(t, { settings: { startup: false }, ui: { view: 'inbox' } });
  store.set((now) => withUi(now, { refused: { stays: false, why: 'denied' } }));
  store.set((now) => withUi(now, { view: 'setup' }));
  assert.equal(under(root)[1], text.startupRefused.denied);
});

test('it is forgotten once the setup view is left, and said again when it happens again', (t) => {
  const { root, store } = setup(t, { settings: { startup: false }, ui: { refused: { stays: false, why: 'denied' } } });
  store.set((now) => withUi(now, { view: 'inbox' }));
  store.set((now) => withUi(now, { view: 'setup' }));
  assert.deepEqual(under(root), [null, null]);
  store.set((now) => withUi(now, { refused: { stays: false, why: 'denied' } }));
  assert.equal(under(root)[1], text.startupRefused.denied);
});

test('no other line has words under it', (t) => {
  const { root } = setup(t, { settings: { startup: false }, ui: { refused: { stays: false, why: 'denied' } } });
  assert.equal(root.querySelectorAll('.why').length, 1);
});

test('the foot says which version this is and lets the user look for a newer one', (t) => {
  const { root } = setup(t, { version: '1.0.0' });
  const foot = root.querySelector('.sfoot');
  assert.equal(foot.querySelector('.ver').textContent, 'v1.0.0');
  assert.deepEqual(foot.querySelectorAll('button').map((key) => key.textContent), [text.lookNow, text.quit]);
});

const FAMILY = [{ id: 'claude', name: 'Claude Code', family: 'Claude' }, { id: 'duet', name: 'Claude Duet', label: 'Duet', within: 'claude' }, { id: 'gpt', name: 'GPT' }];
const boxes = (root) => root.querySelectorAll('.ck').map((box) => [box.getAttribute('aria-label'), box.getAttribute('aria-checked'), box.getAttribute('aria-disabled') === 'true']);

test('Claude has one line in setup, with a check for each of its apps and one sound for both', (t) => {
  const { root, store } = setup(t, { apps: FAMILY, settings: { hidden: { claude: false, duet: true, gpt: false } } });
  assert.deepEqual(boxes(root), [[text.showApp('Claude Code'), 'true', false], [text.showApp('Claude Duet'), 'false', false], [text.showApp('GPT'), 'true', false]]);
  assert.equal(root.querySelectorAll('.trig').length, 2);
  root.querySelectorAll('.ck')[1].click();
  assert.deepEqual(store.get().settings.hidden, { claude: false, duet: false, gpt: false });
  root.querySelectorAll('.ck')[0].click();
  assert.deepEqual(store.get().settings.hidden, { claude: true, duet: false, gpt: false });
  assert.equal(root.querySelectorAll('.trig')[0].classList.contains('muted'), false, 'the sound is still that of Duet');
});

test('Duet cannot be switched on where its app is not, but one that is on can be switched off', (t) => {
  const apps = FAMILY.map((app) => (app.id === 'duet' ? { ...app, missing: true } : app));
  const { root, store } = setup(t, { apps, settings: { hidden: { claude: false, duet: true } } });
  assert.deepEqual(boxes(root)[1], [`${text.showApp('Claude Duet')}, ${text.needsApp}`, 'false', true]);
  root.querySelectorAll('.ck')[1].click();
  assert.equal(store.get().settings.hidden.duet, true);
  assert.ok(root.querySelectorAll('small').some((node) => node.textContent === text.needsApp && !node.hidden));
  const on = setup(t, { apps, settings: { hidden: { claude: false, duet: false } } });
  assert.deepEqual(boxes(on.root)[1], [text.showApp('Claude Duet'), 'true', false]);
});

test('where Claude Code is the only one, its line is like any other', (t) => {
  const { root } = setup(t, { apps: [{ id: 'claude', name: 'Claude Code', family: 'Claude' }, { id: 'gpt', name: 'GPT' }] });
  assert.equal(root.querySelectorAll('.family').length, 0);
});

test('the line of Claude follows which apps there are', (t) => {
  const { root, store } = setup(t, { apps: FAMILY.filter((app) => app.id !== 'duet') });
  assert.equal(root.querySelectorAll('.family').length, 0);
  store.set((now) => ({ ...now, apps: FAMILY }));
  assert.deepEqual(boxes(root).map(([label]) => label), [text.showApp('Claude Code'), text.showApp('Claude Duet'), text.showApp('GPT')]);
  store.set((now) => ({ ...now, apps: FAMILY.filter((app) => app.id !== 'duet') }));
  assert.equal(root.querySelectorAll('.family').length, 0);
});

test('the view fades at an edge only where it goes on beyond it: there is no line under the header to cut it off', (t) => {
  const { root } = setup(t);
  const scroll = root.querySelector('.scroll');
  const at = (scrollTop) => {
    Object.assign(scroll, { scrollHeight: 900, clientHeight: 600, scrollTop });
    scroll.listeners.get('scroll').forEach((heard) => heard());
    return ['past', 'more'].map((name) => scroll.classList.contains(name));
  };
  assert.deepEqual([at(0), at(120), at(300)], [[false, true], [true, true], [true, false]]);
});

test('the way into the hall is the word HOWL, a letter at a time, and a reader of the screen hears where it leads', async (t) => {
  const { root } = setup(t);
  const door = root.querySelector('.doorway');
  assert.deepEqual(door.querySelectorAll('i').map((letter) => letter.textContent), [...'HOWL']);
  assert.equal(door.getAttribute('aria-label'), `HOWL, ${text.hall}, ${text.hallGo}`);
  let asked = 0;
  globalThis.window = { pywebview: { api: { hall: async () => { asked += 1; } } } };
  t.after(() => { delete globalThis.window; });
  door.click();
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(asked, 1);
});

test('how far the panel can be seen through is set from not at all to as far as its words can still be read', (t) => {
  const { root, store } = setup(t);
  const line = root.querySelectorAll('.line').find((node) => node.querySelector('.line-label')?.textContent === text.clear);
  const track = line.querySelector('.track');
  const press = (key) => track.listeners.get('keydown').forEach((heard) => heard({ key, preventDefault: () => {} }));
  assert.deepEqual(['aria-valuemin', 'aria-valuemax', 'aria-valuenow'].map((name) => track.getAttribute(name)), ['0', '10', '0']);
  press('ArrowLeft');
  assert.equal(store.get().settings.clear, 0);
  for (let at = 0; at < 14; at += 1) press('ArrowRight');
  assert.deepEqual([store.get().settings.clear, line.querySelector('.num').textContent], [10, '10%']);
  assert.equal(CLEAREST, Number(/^CLEAREST = (\d+)$/m.exec(readFileSync(new URL('../panel_prefs.py', import.meta.url), 'utf8'))[1]), 'the page and the program agree on how far');
});
