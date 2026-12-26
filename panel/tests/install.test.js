// The installer's words, and what its characters are reckoned from. Nothing is drawn here.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { figureAt } from '../install/figure.js';
import { letGo } from '../install/end.js';
import { hash, TONES } from '../install/ink.js';
import { ringsOver } from '../install/rings.js';
import { reason, TEXTS } from '../install/strings.js';
import { thingsIn } from '../install/things.js';
import { LANGUAGES } from '../scripts/strings.js';

const root = new URL('../', import.meta.url);
[globalThis.innerWidth, globalThis.innerHeight] = [1440, 900];
const kinds = (table) => Object.entries(table).map(([key, value]) => `${key}:${typeof value}`).sort();

test('the installer speaks every language of the panel, with the same words in each', () => {
  assert.deepEqual(Object.keys(TEXTS).sort(), LANGUAGES.map(({ code }) => code).sort());
  for (const [code, text] of Object.entries(TEXTS)) assert.deepEqual(kinds(text), kinds(TEXTS.en), code);
});

test('every reason panel_place.py can give has a line in every language', () => {
  const [, given] = /^NEWER, OTHER, RUNNING, KEPT, STUCK = (.+)$/m.exec(readFileSync(new URL('panel_place.py', root), 'utf8'));
  const reasons = given.split(', ').map((word) => JSON.parse(word));
  for (const text of Object.values(TEXTS)) {
    const lines = reasons.map((why) => reason(text, { why, version: '9.8.7' }));
    assert.equal(new Set(lines).size, 5);
    assert.ok(lines[reasons.indexOf('newer')].includes('9.8.7'));
  }
});

test('a reason nobody knows is told as not written', () => {
  assert.equal(reason(TEXTS.en, { why: 'install' }), TEXTS.en.kept);
  assert.equal(reason(TEXTS.en, {}), TEXTS.en.kept);
});

test('the page itself holds no words', () => {
  const body = readFileSync(new URL('install/index.html', root), 'utf8').split('<body>')[1];
  assert.equal(body.replace(/<[^>]*>/g, '').trim(), '');
});

test('the figure is whole, stands where it is put, and has two dark eyes', () => {
  const cells = figureAt({ x: 720, y: 420, side: 60 });
  assert.equal(new Set(cells.map(({ column, row }) => `${column},${row}`)).size, cells.length);
  const across = cells.map(({ x }) => x);
  assert.ok(Math.min(...across) >= 720 - 60 * 5.6 && Math.max(...across) <= 720 + 60 * 5.6);
  const dark = cells.filter(({ bright }) => bright === 0);
  assert.ok(dark.some(({ x }) => x < 720) && dark.some(({ x }) => x > 720));
  assert.equal(figureAt({ x: 720, y: 420, side: 60, shut: true }).filter(({ bright }) => bright === 0).length, 0);
});

test('the figure has no holes, however it is turned', () => {
  for (const turn of [{ yaw: .4, pitch: .2 }, { yaw: -.8, pitch: -.4, roll: .1 }, { yaw: 2.6, roll: .1 }]) {
    const cells = figureAt({ x: 720, y: 420, side: 60, ...turn });
    const taken = new Set(cells.map(({ column, row }) => `${column},${row}`));
    const hole = cells.find(({ column, row }) => !taken.has(`${column + 1},${row}`) && taken.has(`${column + 2},${row}`)
      && taken.has(`${column + 1},${row - 1}`) && taken.has(`${column + 1},${row + 1}`));
    assert.equal(hole, undefined, JSON.stringify(turn));
  }
});

test('a figure that has leapt off the screen costs nothing', () => {
  assert.deepEqual(figureAt({ x: 9000, y: 420, side: 60 }), []);
});

test('a howl is heard where its ring passes, and it is still before and after', () => {
  const rings = ringsOver();
  rings.howl(100, 100, 0, { speed: 500, reach: 900, first: 50 });
  assert.equal(rings.at(600, 100, .5), 0);
  assert.ok(rings.at(600, 100, .95) > .2);
  assert.equal(rings.at(600, 100, 2.2), 0);
});

test('the characters of a ring are put only on the ring, and once it is over there are none', () => {
  const rings = ringsOver();
  const seen = [];
  const ink = { put: (x, y, sign, bright) => seen.push({ x, y, sign, bright }) };
  rings.howl(720, 450, 0, { speed: 500, reach: 500, first: 50 });
  rings.draw(ink, .5);
  assert.ok(seen.length > 50);
  for (const { x, y, sign } of seen) {
    assert.ok(Math.hypot(x - 720, y - 450) < 330);
    assert.ok(sign >= 0 && sign < TONES.length);
  }
  seen.length = 0;
  rings.draw(ink, 4);
  assert.deepEqual(seen, []);
});

test('the characters let go fly away from the folder, those near it first', () => {
  const cells = [{ x: 0, y: 0, column: 0, row: 0, bright: 1 }, { x: 900, y: 550, column: 5, row: 1, bright: 1 }];
  const [far, near] = letGo(cells, { x: 1000, y: 600 }, () => 7);
  assert.ok(far.vx < 0 && far.vy < 0);
  assert.ok(near.late < far.late);
  assert.equal(far.sign, 7);
});

test('chance is the same every time', () => {
  assert.equal(hash(3, 4, 5), hash(3, 4, 5));
  for (let at = 0; at < 500; at += 1) assert.ok(hash(at) >= 0 && hash(at) < 1);
});

/** An app and a folder to pull it onto, on a page whose time a test turns on by hand. */
function pulling(t) {
  const node = () => Object.assign(new EventTarget(), { style: {}, classList: { add() {}, remove() {} }, setPointerCapture() {}, focus() {}, disabled: false });
  const waiting = [];
  const before = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (act) => waiting.push(act);
  t.after(() => { globalThis.requestAnimationFrame = before; });
  const [app, folder, told] = [node(), node(), []];
  const things = thingsIn(app, folder, () => ({ app: { x: 100, y: 500 }, folder: { x: 700, y: 500 } }),
    { calm: true, taken: () => told.push('taken'), dropped: () => told.push('dropped') });
  things.rise(0);
  const send = (type, more = {}) => app.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), more));
  /** Let `ms` go by, a frame at a time. */
  let now = performance.now();
  const pass = (ms) => { for (const until = now + ms; now < until;) { now += 16; things.step(now / 1000, .016, 0); waiting.splice(0).forEach((act) => act(now)); } };
  return { app, things, told, send, pass };
}

test('the app is installed when it is let go over the folder, and goes back when it is not', (t) => {
  const { things, told, send, pass } = pulling(t);
  send('pointerdown', { pointerId: 1, clientX: 100, clientY: 500 });
  send('pointermove', { clientX: 400, clientY: 450 });
  pass(200);
  send('pointerup');
  pass(2000);
  assert.deepEqual([told, Math.round(things.app().x)], [['taken'], 100]);
  send('pointerdown', { pointerId: 1, clientX: 100, clientY: 500 });
  send('pointermove', { clientX: 690, clientY: 505 });
  pass(300);
  send('pointerup');
  assert.deepEqual(told, ['taken', 'taken', 'dropped']);
});

test('a key, or a press by somebody who has the page read out, brings the app over', (t) => {
  for (const [type, more] of [['keydown', { key: 'Enter' }], ['click', { detail: 0 }]]) {
    const { told, send, pass } = pulling(t);
    send(type, more);
    pass(1500);
    assert.deepEqual(told, ['taken', 'dropped'], type);
  }
});

test('the click that ends a pull is not taken for such a press', (t) => {
  const { told, send, pass } = pulling(t);
  send('click', { detail: 1 });
  pass(1500);
  assert.deepEqual(told, []);
});

test('once the page is over nothing arrives any more, by key or by hand', (t) => {
  const byKey = pulling(t);
  byKey.send('keydown', { key: 'Enter' });
  byKey.pass(300);
  byKey.things.stop();
  byKey.pass(1500);
  assert.deepEqual(byKey.told, ['taken']);
  const byHand = pulling(t);
  byHand.send('pointerdown', { pointerId: 1, clientX: 100, clientY: 500 });
  byHand.send('pointermove', { clientX: 700, clientY: 500 });
  byHand.pass(300);
  byHand.things.stop();
  byHand.send('pointerup');
  assert.deepEqual(byHand.told, ['taken']);
});

test('an app that was refused can be pulled over again', (t) => {
  const { app, things, told, send, pass } = pulling(t);
  send('keydown', { key: 'Enter' });
  pass(1500);
  assert.equal(app.disabled, true);
  things.refuse();
  pass(2000);
  assert.deepEqual([app.disabled, Math.round(things.app().x)], [false, 100]);
  send('keydown', { key: 'Enter' });
  pass(1500);
  assert.deepEqual(told, ['taken', 'dropped', 'taken', 'dropped']);
});
