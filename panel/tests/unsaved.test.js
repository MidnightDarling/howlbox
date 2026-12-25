// The word that a setting was not kept: it stands in the setup view until the next setting is kept or the view is left.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createStore, initialUi, withUi } from '../scripts/store.js';
import { LANGUAGES, stringsFor } from '../scripts/strings.js';
import { mountSetup } from '../scripts/views/setup.js';
import { unsaved } from '../scripts/views/unsaved.js';
import { state } from './helpers.js';
import { page } from './standin.js';

/** The part on a stand-in page, in the setup view, drawn again after every change. */
function made(t, code = 'zh-CN') {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  const store = createStore(state({ ui: { view: 'setup', unsaved: null } }));
  const part = unsaved();
  const text = stringsFor(code);
  store.subscribe((next) => part.update(next, text));
  part.update(store.get(), text);
  const [word, heard] = part.node.children;
  const ui = (fields) => store.set((before) => withUi(before, fields));
  return { ui, text, said: () => [word.hidden, word.textContent, heard.textContent], word, heard };
}

test('nothing is said, and nothing takes up room, until a setting could not be kept', (t) => {
  const { ui, text, said } = made(t);
  assert.deepEqual(said(), [true, '', '']);
  ui({ unsaved: 1 });
  assert.deepEqual(said(), [false, text.notSaved, text.notSaved], 'then it is said to the eye and to a reader of the screen');
});

test('it goes when the next setting is kept, and comes again for the next one that is not', (t) => {
  const { ui, text, said } = made(t);
  ui({ unsaved: 1 });
  ui({ unsaved: null });
  assert.deepEqual(said(), [true, '', '']);
  ui({ unsaved: 2 });
  assert.deepEqual(said(), [false, text.notSaved, text.notSaved]);
});

test('it goes when the setup view is left, and is not back with the view', (t) => {
  const { ui, text, said } = made(t);
  ui({ unsaved: 1 });
  ui({ view: 'inbox' });
  assert.deepEqual(said(), [true, '', '']);
  ui({ view: 'setup' });
  assert.deepEqual(said(), [true, '', ''], 'what was said once is not said again');
  ui({ unsaved: 2 });
  assert.deepEqual(said(), [false, text.notSaved, text.notSaved], 'the next one is');
});

test('a save that fails after the view was left is said when the view is back: it was never on screen', (t) => {
  const { ui, text, said } = made(t);
  ui({ view: 'inbox' });
  ui({ unsaved: 1 });
  assert.deepEqual(said(), [true, '', '']);
  ui({ view: 'setup' });
  assert.deepEqual(said(), [false, text.notSaved, text.notSaved]);
  ui({ view: 'usage' });
  ui({ view: 'setup' });
  assert.deepEqual(said(), [true, '', ''], 'and then it has been said');
});

test('the eye and a reader of the screen are each told once: the word that is seen is not read out as well', (t) => {
  const { word, heard } = made(t);
  assert.deepEqual([word.getAttribute('aria-hidden'), heard.getAttribute('role'), heard.classes.has('heard')], ['true', 'status', true]);
});

test('every language has the word, and a panel starts with nothing to say', () => {
  for (const { code } of LANGUAGES) assert.ok(stringsFor(code).notSaved, code);
  assert.equal(initialUi().unsaved, null);
});

test('the word stays at the lower edge of the view wherever it is scrolled to, in the colours of the tip under the refresh key', () => {
  const rules = (name) => readFileSync(new URL(`../styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((part) => part.split('{'));
  const rule = (name, selector) => rules(name).filter(([names]) => names.split(',').some((one) => one.trim() === selector)).map(([, body]) => body).join('');
  const value = (body, property) => new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`).exec(body)?.[1].trim();
  const [word, tip] = [rule('setup.css', '.unsaved > p'), rule('usage-detail.css', '.uft')];
  assert.equal(value(word, 'position'), 'sticky');
  assert.equal(value(word, 'pointer-events'), 'none', 'it lies over the settings, and a press meant for one of them goes through it');
  for (const property of ['background', 'box-shadow', 'color']) assert.equal(value(word, property), value(tip, property), property);
  assert.equal(value(rule('setup.css', '.unsaved'), 'display'), 'contents', 'so that the word is laid out as a part of the view itself');
});

test('the setup view holds the word, as its last part and as a part of the scrolled view itself', (t) => {
  globalThis.document = page();
  document.addEventListener = () => {};
  globalThis.ResizeObserver = class { observe() {} };
  t.after(() => { delete globalThis.document; delete globalThis.ResizeObserver; });
  const root = document.createElement('div');
  document.body.append(root);
  const store = createStore(state({ ui: { view: 'setup', unsaved: null } }));
  const update = mountSetup(root, store);
  const text = stringsFor('zh-CN');
  store.subscribe((next) => update(next, text));
  update(store.get(), text);
  const body = root.querySelector('.sbody');
  const part = body.children.at(-1);
  assert.equal(part.classes.has('unsaved'), true);
  assert.equal(body.children.at(-2).classes.has('sfoot'), true, 'after the foot, so that at the end of the view it stands under it');
  const [word, heard] = part.children;
  assert.deepEqual([word.hidden, heard.textContent], [true, '']);
  store.set((before) => withUi(before, { unsaved: 1 }));
  assert.deepEqual([word.hidden, word.textContent, heard.textContent], [false, text.notSaved, text.notSaved]);
});

test('the word is put in the middle by its own margins, whatever lays out the part of the view it is in', () => {
  const css = readFileSync(new URL('../styles/setup.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = css.split('}').map((part) => part.split('{')).find(([names]) => names.trim() === '.unsaved > p')[1];
  assert.match(body, /width:\s*fit-content;/);
  assert.match(body, /margin:\s*0 auto;/);
  assert.doesNotMatch(body, /align-self/);
});
