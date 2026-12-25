// The one leave of Claude on the first run: Claude Code and Duet each have a line on it, and one key connects what is chosen.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mountLeave } from '../first/leave.js';
import { arrange, inFamily } from '../first/order.js';
import { TEXTS } from '../first/strings.js';
import { mountWho } from '../first/who.js';
import { page } from './standin.js';

const kept = (connected, asking = false, saved = true) => ({ connected, asking, saved });
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const CLAUDE = { id: 'claude', name: 'Claude Code', connected: false, usage: 'both', asking: false };
const DUET = { id: 'duet', name: 'Claude Duet', within: 'claude', connected: false, usage: null, asking: false };

/** The names and the leave on a stand-in page, joined as the first run joins them, with a window whose answers the test gives. */
function first(t, given, language = 'en') {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  const [names, root, within] = ['div', 'div', 'div'].map((tag) => document.createElement(tag));
  document.body.append(names, within);
  within.append(root);
  const asked = [];
  const ask = (action) => (...values) => new Promise((answer) => { asked.push({ call: [action, ...values], answer }); });
  const text = TEXTS[language];
  const who = mountWho(names, arrange(given), {
    text, still: () => true, changed: () => {}, host: { connect: ask('connect'), allow: ask('allow') },
    chose: (app, y, from, held) => (app ? leave.show(app, y, from, held) : leave.hide()),
  });
  const leave = mountLeave(root, within, { text, connect: who.connect, disconnect: who.disconnect, allow: who.allow, place: who.place, trying: who.trying });
  const rows = () => root.querySelectorAll('.leave-lines .line').filter((row) => !row.hidden);
  const check = (at) => rows()[at].querySelector('.ck');
  return {
    names, root, asked, who, leave, rows, check, open: () => who.choose('claude'), key: () => root.querySelector('.leave-foot button'),
    calls: () => asked.map((one) => one.call), on: (at) => check(at).getAttribute('aria-checked') === 'true',
    said: () => rows().map((row) => row.querySelectorAll('.leave-what span').map((part) => part.textContent).filter(Boolean)),
  };
}

test('Claude stands among the names once, however many of its apps are here', (t) => {
  assert.deepEqual(first(t, [CLAUDE, DUET, { id: 'gpt', name: 'GPT' }]).names.children.map((key) => key.getAttribute('aria-label')),
    ['Claude, not connected', 'GPT, not connected']);
  assert.deepEqual(first(t, [{ ...CLAUDE, connected: true }]).names.children.map((key) => key.getAttribute('aria-label')), ['Claude Code, connected']);
});

test('on its leave Claude Code is chosen and Duet is not, and one press connects what is chosen', async (t) => {
  const page = first(t, [CLAUDE, DUET]);
  page.open();
  assert.deepEqual([page.on(0), page.on(1)], [true, false]);
  page.key().click();
  assert.deepEqual(page.calls(), [['connect', 'claude', true, false]]);
  assert.equal(page.root.hidden, true);
  page.asked[0].answer(kept(true));
  await page.who.idle();
  assert.equal(page.names.children[0].getAttribute('aria-label'), 'Claude, connected');
});

test('with Duet chosen as well the same press connects both, and each keeps its own answer', async (t) => {
  const page = first(t, [CLAUDE, DUET]);
  page.open();
  page.check(1).click();
  assert.deepEqual(page.calls(), [], 'a choice before the press is asked of nobody');
  page.key().click();
  assert.deepEqual(page.calls(), [['connect', 'claude', true, false], ['connect', 'duet', true, false]]);
  page.asked[0].answer(kept(true));
  page.asked[1].answer(kept(false, false, false));
  await page.who.idle();
  assert.equal(page.root.hidden, false, 'one could not be kept: the leave opens again');
  assert.deepEqual([page.on(0), page.on(1)], [true, false]);
});

test('Duet can be connected alone, and the usage, which is that of Claude Code, goes with Claude Code', (t) => {
  const page = first(t, [CLAUDE, DUET]);
  page.open();
  assert.equal(page.rows().length, 4);
  page.check(1).click();
  page.check(3).click();
  page.check(0).click();
  assert.equal(page.rows().length, 2);
  page.key().click();
  assert.deepEqual(page.calls(), [['connect', 'duet', true, false]]);
});

test('with nothing chosen there is nothing to connect', (t) => {
  const page = first(t, [CLAUDE, DUET]);
  page.open();
  page.check(0).click();
  assert.equal(page.key().disabled, true);
  page.key().click();
  assert.deepEqual(page.calls(), []);
  page.check(0).click();
  assert.equal(page.key().disabled, false);
});

test('once Claude is connected a line switches its app at once, and the leave stays open', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, DUET]);
  page.open();
  assert.equal(page.key().hidden, true, 'there is no key: each check switches its own app');
  page.check(1).click();
  assert.deepEqual([page.calls(), page.root.hidden, page.on(1)], [[['connect', 'duet', true, false]], false, true]);
  page.asked[0].answer(kept(true));
  await page.who.idle();
  page.check(0).click();
  page.asked[1].answer(kept(false));
  await page.who.idle();
  assert.deepEqual(page.calls()[1], ['connect', 'claude', false, false]);
  assert.equal(page.names.children[0].getAttribute('aria-label'), 'Claude, connected', 'Duet still is');
});

test('a switch that could not be kept goes back', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, DUET]);
  page.open();
  page.check(1).click();
  page.asked[0].answer(false);
  await page.who.idle();
  assert.deepEqual([page.root.hidden, page.on(1)], [false, false]);
});

test('with both checks taken away nothing of Claude is connected', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, { ...DUET, connected: true }]);
  page.open();
  page.check(0).click();
  page.check(1).click();
  assert.deepEqual(page.calls(), [['connect', 'claude', false, false], ['connect', 'duet', false, false]]);
  page.asked.forEach((one) => one.answer(kept(false)));
  await page.who.idle();
  assert.equal(page.names.children[0].getAttribute('aria-label'), 'Claude, not connected');
});

test('switched off one by one, Claude is not connected any more, and the key connects again', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, DUET]);
  page.open();
  page.check(0).click();
  page.asked[0].answer(kept(false));
  await page.who.idle();
  await settled();
  assert.deepEqual([page.key().textContent, page.key().disabled], [TEXTS.en.connect, true]);
});

test('an app that is not here has its line, says what it needs, and cannot be chosen', (t) => {
  const page = first(t, [CLAUDE, { ...DUET, missing: true }]);
  page.open();
  assert.deepEqual([page.check(1).disabled, page.on(1)], [true, false]);
  page.check(1).click();
  page.key().click();
  assert.deepEqual(page.calls(), [['connect', 'claude', true, false]]);
  assert.deepEqual(page.said()[1], [TEXTS.en.places.duet, TEXTS.en.places.needs]);
  const alone = first(t, [{ ...CLAUDE, missing: true }, DUET]);
  alone.open();
  assert.deepEqual([alone.on(0), alone.on(1), alone.rows().length], [false, false, 2], 'Duet is never chosen for the user');
  assert.deepEqual([alone.key().disabled, document.activeElement], [true, alone.check(1)], 'the one thing that can be pressed has the focus');
  assert.deepEqual(alone.said()[0], [TEXTS.en.places.claude, TEXTS.en.places.none]);
});

test('what could not be connected is still chosen when the leave comes back, and forgotten when it is opened from the name', async (t) => {
  const page = first(t, [CLAUDE, DUET]);
  page.open();
  page.check(1).click();
  page.check(0).click();
  page.key().click();
  page.asked[0].answer(kept(false, false, false));
  await page.who.idle();
  assert.deepEqual([page.root.hidden, page.on(0), page.on(1)], [false, false, true]);
  page.names.children[0].click();
  page.names.children[0].click();
  assert.deepEqual([page.root.hidden, page.on(0), page.on(1)], [false, true, false]);
});

test('what the user takes away before trying again stays away, however often it could not be kept', async (t) => {
  const page = first(t, [CLAUDE, DUET]);
  const refuse = async () => {
    page.asked.forEach((one) => one.answer(kept(false, false, false)));
    await page.who.idle();
  };
  page.open();
  page.check(1).click();
  page.key().click();
  await refuse();
  assert.deepEqual([page.on(0), page.on(1)], [true, true]);
  page.check(1).click();
  page.key().click();
  await refuse();
  assert.deepEqual([page.root.hidden, page.on(0), page.on(1)], [false, true, false]);
});

test('one that is not here can be switched off where it is connected, and then not on again', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, { ...DUET, connected: true, missing: true }]);
  page.open();
  page.check(1).focus();
  page.check(1).click();
  assert.deepEqual([page.check(1).disabled, page.rows()[1].classList.contains('away'), document.activeElement === page.check(0)], [true, true, true]);
  page.check(1).click();
  assert.deepEqual(page.calls(), [['connect', 'duet', false, false]]);
});

test('after a switch that could not be kept the focus is on that switch', async (t) => {
  const page = first(t, [{ ...CLAUDE, connected: true }, DUET]);
  page.open();
  page.check(1).focus();
  page.check(1).click();
  page.asked[0].answer(false);
  await page.who.idle();
  assert.equal(document.activeElement, page.check(1));
});

test('the leave is kept inside its part of the page when lines come and go', (t) => {
  const page = first(t, [CLAUDE, { ...DUET, connected: true }]);
  page.names.children[0].offsetTop = 0;
  page.open();
  const top = () => page.root.style.properties.get('--top');
  const before = top();
  page.root.offsetHeight = 90;
  page.check(0).click();
  assert.notEqual(top(), before);
});

test('the lines say in a few words what is read, in every language, and a reader of the screen hears of which app', (t) => {
  for (const language of Object.keys(TEXTS)) {
    const page = first(t, [CLAUDE, DUET], language);
    page.open();
    const [code, duet] = page.said();
    assert.deepEqual([code, duet], [[TEXTS[language].places.claude], [TEXTS[language].places.duet]]);
    assert.match(duet[0], /Duet.*Proje[ck]t/);
    assert.deepEqual([0, 1].map((at) => page.check(at).getAttribute('aria-label').split(', ')[0]), ['Claude Code', 'Duet']);
    for (const words of Object.values(TEXTS[language].places)) assert.ok(words.length <= 28 && !/[.。!！]/.test(words), `${language}: ${words}`);
  }
});

test('what belongs to a family is told by the window, and checked', () => {
  const apps = arrange([CLAUDE, { ...DUET, missing: 'yes' }, { id: 'gpt', name: 'GPT', within: 'claude' }]);
  assert.deepEqual(apps.map((app) => [app.id, app.within, app.missing]), [['claude', null, false], ['duet', 'claude', false], ['gpt', null, false]]);
  assert.deepEqual(inFamily(apps, 'claude').map((app) => app.id), ['claude', 'duet']);
  assert.deepEqual(arrange([DUET]).map((app) => app.id), [], 'without Claude there is no name it could stand under');
});
