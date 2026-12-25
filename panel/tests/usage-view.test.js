// The usage view as a whole: every kind of card gets its own inside, another one when its kind changes, and its switch
// gives the leave to ask and takes it back.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createStore } from '../scripts/store.js';
import { stringsFor } from '../scripts/strings.js';
import { mountUsage } from '../scripts/views/usage.js';
import { NOW, state } from './helpers.js';
import { page } from './standin.js';

const zh = stringsFor('zh-CN');
const windows = [{ kind: 'five_hour', used: 27, span: 18000, resetsAt: NOW + 3600 }];
const days = [{ date: '2027-01-14', tokens: 0 }, { date: '2027-01-15', tokens: 5e6 }];
const ledger = { steps: 9, in: 20e6, cached: 16e6, out: 1e6, parts: null, models: [{ name: 'gemini-4-neon-xhigh', steps: 9, in: 20e6, cached: 16e6, out: 1e6 }] };
/** What the window hands over of Antigravity, by the card it makes. */
const ENTRIES = {
  ask: { windows: [], askable: true },
  local: { windows: [], days, ledger, askable: true },
  quota: { windows, days, ledger, onRequest: true, updatedAt: NOW },
};
/** What only the inside of each kind of card has. */
const INSIDE = { ask: '.uask .gslot', local: '.sky', quota: '.rf' };

/** The view on a stand-in page with Antigravity chosen. `allow` is how the window answers the switch, `refresh` how it is asked for new figures. */
function mounted(t, entry, allow = async () => true, { refresh = async () => true, takeBack = async () => true, ui = {}, app = { id: 'ag', name: 'Antigravity' } } = {}) {
  const made = page();
  const { createElement } = made;
  // What a part put before or after another needs besides what the stand-in has.
  made.createElement = (tag) => {
    const node = createElement(tag);
    const beside = (nodes, step) => nodes.forEach((other) => node.parent.insertBefore(other, node.parent.children[node.parent.children.indexOf(node) + step] ?? null));
    return Object.assign(node, { before: (...nodes) => beside(nodes, 0), after: (...nodes) => beside(nodes, 1) });
  };
  globalThis.document = made;
  globalThis.ResizeObserver = class { observe() {} };
  globalThis.window = { pywebview: { api: { allow, refresh, take_back: takeBack } } };
  t.after(() => { delete globalThis.document; delete globalThis.ResizeObserver; delete globalThis.window; });
  const root = made.createElement('div');
  const store = createStore(state({ apps: [app], usage: { [app.id]: entry }, usageAllowed: entry.windows.length || entry.onRequest ? { [app.id]: true } : {}, ui: { view: 'usage', app: app.id, ...ui } }));
  const draw = mountUsage(root, store, () => NOW);
  store.subscribe((next, before) => draw(next, zh, before));
  draw(store.get(), zh, null);
  const has = () => Object.keys(INSIDE).filter((kind) => root.querySelector(INSIDE[kind]));
  /** What the panel does when it comes back into sight: it is drawn again as it is. */
  const again = () => draw(store.get(), zh, store.get());
  return { root, store, has, again, give: (next, allowed) => store.set((now) => ({ ...now, usage: { [app.id]: next }, usageAllowed: allowed ? { [app.id]: true } : {} })) };
}

test('every kind of card is drawn, and takes the place of the one before it', (t) => {
  const { has, give } = mounted(t, ENTRIES.ask);
  assert.deepEqual(has(), ['ask']);
  for (const kind of ['local', 'quota', 'local', 'ask', 'quota']) {
    give(ENTRIES[kind], kind === 'quota');
    assert.deepEqual(has(), [kind]);
  }
});

const line = (root) => { const node = root.querySelector('.uask-live'); return [node.children[0].textContent, node.querySelector('.usw').hidden]; };

test('the switch on the card of what was done here gives the leave, and the card says so until the answer comes', async (t) => {
  const asked = [];
  const { root, store, has, give } = mounted(t, ENTRIES.local, async (id) => asked.push(id) > 0);
  assert.deepEqual(line(root), ['通过 agy 联网查询用量', false]);
  root.querySelector('.uask-live .usw').click();
  assert.deepEqual([line(root), root.querySelector('.uask-live .usw').getAttribute('aria-checked')], [[zh.noLimit, false], 'true'], 'at once, and the switch stays, on');
  await new Promise((done) => { setTimeout(done); });
  assert.deepEqual([asked, store.get().usageAllowed.ag, line(root)[1]], [['ag'], true, false]);
  give(ENTRIES.quota, true);
  assert.deepEqual(has(), ['quota']);
});

test('the switch on the card of Hermes says whose usage is asked for, for Hermes has none of its own', (t) => {
  const { root, give } = mounted(t, ENTRIES.ask, undefined, { app: { id: 'hermes', name: 'Hermes' } });
  const card = () => { const node = root.querySelector('.uask'); return [node.children[1].textContent, node.querySelector('.usw').getAttribute('aria-label')]; };
  assert.deepEqual(card(), ['通过 hermes 联网查询 Kimi 的用量', '通过 hermes 联网查询 Kimi 的用量']);
  give({ windows: [], onRequest: true }, true);
  assert.equal(card()[0], zh.noLimit);
});

test('figures by day that had to be shared out say so where they are asked for, and exact ones do not', (t) => {
  const { root, give } = mounted(t, ENTRIES.quota);
  const tips = () => [root.querySelector('.days .wt'), root.querySelector('.ledger .wt')].map((node) => node.getAttribute('title'));
  assert.deepEqual(tips(), [null, null]);
  give({ ...ENTRIES.quota, ledger: { ...ledger, spread: true } }, true);
  assert.deepEqual(tips(), [zh.estimated, zh.estimated]);
  give({ ...ENTRIES.local, ledger: { ...ledger, spread: true } });
  assert.equal(root.querySelector('.ledger .wt').getAttribute('title'), zh.estimated);
});

test('where the window could not keep the leave the switch comes back, and the line says that it was not saved', async (t) => {
  const { root, store } = mounted(t, ENTRIES.local, async () => false);
  root.querySelector('.uask-live .usw').click();
  await new Promise((done) => { setTimeout(done); });
  assert.deepEqual([line(root), root.querySelector('.uask-live .usw').getAttribute('aria-checked'), store.get().usageAllowed.ag], [[zh.notSaved, false], 'false', false]);
});

/** Whoever comes to look, and which vendors are asked at each step. */
function visits(t, entry, ui) {
  const asked = [];
  const made = mounted(t, entry, undefined, { refresh: async (id) => asked.push(id) > 0, ui });
  const go = (fields) => made.store.set((state) => ({ ...state, ui: { ...state.ui, ...fields } }));
  // The window is asked a moment later, so that is waited for.
  return { ...made, go, asked: async () => { await new Promise((done) => { setTimeout(done); }); return asked.splice(0); } };
}

const told = (age) => ({ ...ENTRIES.quota, updatedAt: NOW - age });

test('who comes to look at the usage is shown a new figure, unless the last one is less than a minute old', async (t) => {
  const { go, give, asked } = visits(t, told(61), { view: 'inbox' });
  assert.deepEqual(await asked(), [], 'nobody is looking yet');
  go({ view: 'usage' });
  assert.deepEqual(await asked(), ['ag']);
  give(told(400), true);
  assert.deepEqual(await asked(), [], 'who stays gets the usual rhythm');
  go({ view: 'inbox' });
  give(told(59), true);
  go({ view: 'usage' });
  assert.deepEqual(await asked(), [], 'it says it was updated just now');
});

test('so is who unfolds the panel on it, or gets it back into sight', async (t) => {
  const { go, again, asked } = visits(t, told(300), { compact: true });
  again();
  assert.deepEqual(await asked(), [], 'the folded panel does not show it');
  go({ compact: false });
  assert.deepEqual(await asked(), ['ag']);
  again();
  assert.deepEqual(await asked(), ['ag']);
});

test('nobody is asked without leave, nor for an app that is not shown', async (t) => {
  const { store, go, give, asked } = visits(t, { ...told(300), onRequest: false, askable: true }, { view: 'inbox' });
  go({ view: 'usage' });
  assert.deepEqual(await asked(), []);
  go({ view: 'inbox' });
  give(told(300), true);
  store.set((state) => ({ ...state, settings: { ...state.settings, hidden: { ag: true } } }));
  go({ view: 'usage' });
  assert.deepEqual(await asked(), []);
});

test('a tool that nobody signed in to says what to do, beside the switch', (t) => {
  const { root, has, give } = mounted(t, { windows: [], onRequest: true, signedOut: true }, undefined, { app: { id: 'claude', name: 'Claude Code' } });
  assert.deepEqual(has(), ['ask']);
  const said = () => { const node = root.querySelector('.uask'); return [node.querySelector('.usw').hidden, node.children.some((part) => part.textContent.endsWith('claude auth login'))]; };
  assert.deepEqual(said(), [false, true]);
  give({ ...told(300), signedOut: true }, true);
  assert.deepEqual([has(), said()], [['quota'], [false, true]], 'and under the figures there are');
  give(told(0), true);
  assert.deepEqual(line(root), ['通过 claude 联网查询用量', false], 'signed in, the line names its switch again');
});

test('so does one that is too old, on each kind of card', (t) => {
  const { root, give } = mounted(t, { windows: [], onRequest: true, tooOld: true }, undefined, { app: { id: 'grok', name: 'Grok' } });
  const said = () => { const node = root.querySelector('.uask'); return [node.querySelector('.usw').hidden, node.children.some((part) => part.textContent.endsWith('grok update'))]; };
  assert.deepEqual(said(), [false, true]);
  for (const entry of [told(300), { ...ENTRIES.local, askable: false, onRequest: true }]) {
    give({ ...entry, tooOld: true }, true);
    assert.deepEqual(said(), [false, true]);
  }
});

test('for Muse the card says that nobody signed in, or that somebody is signing in, and the switch is on all the while: muse.ai is asked', (t) => {
  const muse = { app: { id: 'muse', name: 'Muse' } };
  const { root, give } = mounted(t, { windows: [], onRequest: true, signedOut: true }, undefined, muse);
  const line = () => root.querySelector('.uask');
  const words = () => line().children.map((part) => part.textContent).join('');
  assert.deepEqual([line().querySelector('.usw').hidden, line().querySelector('.usw').getAttribute('aria-checked')], [false, 'true']);
  assert.ok(words().includes('Muse') && !words().includes('undefined'));
  const before = words();
  give({ windows: [], onRequest: true, signedOut: true, signingIn: true }, true);
  assert.deepEqual([line().querySelector('.usw').hidden, line().querySelector('.usw').getAttribute('aria-checked')], [false, 'true'], 'it is on while the window is open');
  assert.notEqual(words(), before);
  give({ ...told(300), signedOut: true }, true);
  assert.deepEqual([line().hidden, line().querySelector('.usw').hidden, line().querySelector('.usw').getAttribute('aria-checked')], [false, false, 'true']);
  give(told(300), true);
  assert.deepEqual([line().hidden, line().querySelector('.usw').getAttribute('aria-checked')], [false, 'true'], 'signed in, the switch is on');
});

test('without any figures the switch leaves a word that an answer is awaited, and who comes back to look asks again', async (t) => {
  const { root, has, go, give, asked } = visits(t, ENTRIES.ask);
  root.querySelector('.usw').click();
  const said = () => [has(), root.querySelector('.uask').children[1].textContent, root.querySelector('.usw').hidden];
  assert.deepEqual(said(), [['ask'], zh.noLimit, false], 'at once');
  for (const entry of [{ windows: [], onRequest: true }, { windows: [], onRequest: true, signedOut: true }]) {
    give(entry, true);
    go({ view: 'inbox' });
    await asked();
    go({ view: 'usage' });
    assert.deepEqual(await asked(), ['ag']);
  }
});

test('the oldest figure on a card decides whether to ask again', async (t) => {
  const mixed = { ...told(5), windows: [windows[0], { ...windows[0], kind: 'seven_day', updatedAt: NOW - 200 }] };
  const { go, asked } = visits(t, mixed, { view: 'inbox' });
  go({ view: 'usage' });
  assert.deepEqual(await asked(), ['ag']);
});

/** The switch of the card on screen: what stands beside it, whether it is there, and whether it is on. */
const flip = (root) => { const node = root.querySelector('.uask'); const key = node.querySelector('.usw'); return [node.children.find((part) => part.tagName === 'span' && !part.classes.has('gslot')).textContent, !node.hidden && !key.hidden, key.getAttribute('aria-checked')]; };
const moment = () => new Promise((done) => { setTimeout(done); });

test('a card whose vendor is asked keeps its switch, on; pressed, the leave is taken back, nobody is asked any more and the card stays', async (t) => {
  const [asked, taken] = [[], []];
  const { root, store, has, go } = (() => {
    const made = mounted(t, { ...ENTRIES.quota, updatedAt: NOW - 400 }, undefined, { refresh: async (id) => asked.push(id) > 0, takeBack: async (id) => taken.push(id) > 0 });
    return { ...made, go: (fields) => made.store.set((state) => ({ ...state, ui: { ...state.ui, ...fields } })) };
  })();
  assert.deepEqual(flip(root), ['通过 agy 联网查询用量', true, 'true']);
  assert.equal(root.querySelector('.urf').hidden, false);
  root.querySelector('.uask-live .usw').click();
  assert.deepEqual([flip(root), root.querySelector('.urf').hidden, has()], [['通过 agy 联网查询用量', true, 'false'], true, ['quota']], 'at once');
  await moment();
  assert.deepEqual([taken, store.get().usage.ag.onRequest, store.get().usage.ag.askable], [['ag'], false, true]);
  go({ view: 'inbox' });
  go({ view: 'usage' });
  await moment();
  assert.deepEqual(asked, [], 'who comes to look asks nobody');
  root.querySelector('.uask-live .usw').click();
  assert.deepEqual(flip(root), ['通过 agy 联网查询用量', true, 'true'], 'and it can be given again');
});

test('where the window could not take the leave back the switch stays on, and the vendor goes on being asked', async (t) => {
  const { root, store } = mounted(t, ENTRIES.quota, undefined, { takeBack: async () => false });
  root.querySelector('.uask-live .usw').click();
  await moment();
  assert.deepEqual([flip(root), store.get().usage.ag, store.get().usageAllowed.ag, root.querySelector('.urf').hidden], [[zh.notSaved, true, 'true'], ENTRIES.quota, true, false]);
});

test('the leave can be taken back before there is an answer, on the bare card and under what was done here', async (t) => {
  for (const [entry, kind] of [[{ windows: [], onRequest: true }, 'ask'], [{ ...ENTRIES.local, askable: false, onRequest: true }, 'local']]) {
    const taken = [];
    const { root, store, has } = mounted(t, entry, undefined, { takeBack: async (id) => taken.push(id) > 0 });
    assert.deepEqual([has(), flip(root)], [[kind], [zh.noLimit, true, 'true']]);
    assert.equal(root.querySelector('.usw').getAttribute('title'), '通过 agy 联网查询 Antigravity 的用量', 'under the pointer the switch says what it is, where the words beside it say something else');
    root.querySelector('.usw').click();
    await moment();
    assert.deepEqual([has(), flip(root), taken, store.get().usageAllowed], [[kind], ['通过 agy 联网查询用量', true, 'false'], ['ag'], {}]);
    assert.equal(root.querySelector('.usw').getAttribute('title'), null);
  }
});

test('so it can where the tool needs something first: beside the command to run the switch is on', async (t) => {
  const taken = [];
  const { root } = mounted(t, { ...told(300), tooOld: true }, undefined, { takeBack: async (id) => taken.push(id) > 0, app: { id: 'grok', name: 'Grok' } });
  assert.deepEqual(flip(root), [zh.tooOld('grok update'), true, 'true']);
  root.querySelector('.uask-live .usw').click();
  await moment();
  assert.deepEqual([flip(root), taken], [['通过 grok 联网查询用量', true, 'false'], ['grok']]);
});

test('a Muse that nobody signed in to is still asked, so its switch is on and a press takes the leave back; given again, the window opens it', async (t) => {
  const [allowed, taken] = [[], []];
  const { root, give } = mounted(t, { windows: [], onRequest: true, signedOut: true }, async (id) => allowed.push(id) > 0, { takeBack: async (id) => taken.push(id) > 0, app: { id: 'muse', name: 'Muse' } });
  assert.deepEqual(flip(root), [zh.signInHere('Muse'), true, 'true']);
  root.querySelector('.usw').click();
  await moment();
  assert.deepEqual([allowed, taken, flip(root)], [[], ['muse'], ['通过 muse.ai 联网查询用量', true, 'false']]);
  // Leave that is newly given is what opens the window to sign in (`Service.change`).
  root.querySelector('.usw').click();
  await moment();
  assert.deepEqual([allowed, taken], [['muse'], ['muse']]);
  give({ windows: [], onRequest: true, signedOut: true, signingIn: true }, true);
  assert.deepEqual(flip(root), [zh.signingIn('Muse'), true, 'true']);
  root.querySelector('.usw').click();
  await moment();
  assert.deepEqual([allowed, taken], [['muse'], ['muse', 'muse']], 'while the window is open, too');
});

/** The key to sign in on the card on screen: whether it is there, what it reads and what a reader of the screen is told. */
const signIn = (root) => { const key = root.querySelector('.uask .tl'); return [!key.hidden, key.textContent, key.getAttribute('aria-label')]; };

test('where nobody is signed in to Muse a key beside the switch opens the window to sign in, with one press, and the switch stays on', async (t) => {
  const [allowed, taken] = [[], []];
  const { root, store, give } = mounted(t, { windows: [], onRequest: true, signedOut: true }, async (id) => allowed.push(id) > 0, { takeBack: async (id) => taken.push(id) > 0, app: { id: 'muse', name: 'Muse' } });
  assert.deepEqual([signIn(root), flip(root)], [[true, zh.signInKey, zh.signInTo('Muse')], [zh.signInHere('Muse'), true, 'true']]);
  const node = root.querySelector('.uask');
  assert.deepEqual(node.children.filter((part) => part.tagName === 'button').map((part) => part.className), ['tl out', 'usw'], 'the key comes before the switch, as it is read');
  root.querySelector('.uask .tl').click();
  await moment();
  assert.deepEqual([allowed, taken, flip(root), store.get().usageAllowed.muse], [['muse'], [], [zh.signInHere('Muse'), true, 'true'], true]);
  give({ windows: [], onRequest: true, signedOut: true, signingIn: true }, true);
  assert.deepEqual([signIn(root)[0], flip(root)[0]], [true, zh.signingIn('Muse')], 'while the window is open the key is still there');
  root.querySelector('.uask .tl').click();
  await moment();
  assert.deepEqual([allowed, taken], [['muse', 'muse'], []], 'and a press brings that window to the front');
  give({ ...told(300), signedOut: true }, true);
  assert.deepEqual([signIn(root)[0], flip(root)[2]], [true, 'true'], 'under figures that have gone old, too');
  give(told(0), true);
  assert.equal(signIn(root)[0], false, 'signed in, there is no such key');
});

test('the key is only where the user signs in in a window of ours, and only while the vendor may be asked', async (t) => {
  for (const [entry, app] of [[{ windows: [], onRequest: true, signedOut: true }, { id: 'claude', name: 'Claude Code' }], [{ windows: [], askable: true }, { id: 'muse', name: 'Muse' }], [{ windows: [], onRequest: true }, { id: 'muse', name: 'Muse' }], [{ windows: [], onRequest: true, tooOld: true }, { id: 'grok', name: 'Grok' }]]) {
    const { root } = mounted(t, entry, undefined, { app });
    assert.equal(signIn(root)[0], false, `${app.id}: ${JSON.stringify(entry)}`);
  }
  const { root } = mounted(t, { windows: [], onRequest: true, signedOut: true }, undefined, { app: { id: 'muse', name: 'Muse' } });
  root.querySelector('.uask .usw').click();
  await moment();
  assert.deepEqual([signIn(root)[0], flip(root)[2]], [false, 'false'], 'the leave taken back, the key goes with it');
});

test('where the window could not carry the sign-in key out, the line says that it was not saved', async (t) => {
  const { root } = mounted(t, { windows: [], onRequest: true, signedOut: true }, async () => false, { app: { id: 'muse', name: 'Muse' } });
  root.querySelector('.uask .tl').click();
  await moment();
  assert.deepEqual([flip(root), signIn(root)[0]], [[zh.notSaved, true, 'true'], true]);
});

test('every language has the key\'s word and says whom it signs in to', () => {
  for (const code of ['zh-CN', 'en', 'de']) {
    const text = stringsFor(code);
    assert.ok(text.signInKey && text.signInTo('Muse').includes('Muse') && text.signInTo('Muse') !== text.signInKey, code);
  }
});

test('a press that follows another on the same switch reaches the window only once the first was answered', async (t) => {
  const sent = [];
  let answer;
  const { root } = mounted(t, ENTRIES.local, (id) => { sent.push(`on ${id}`); return new Promise((done) => { answer = done; }); }, { takeBack: async (id) => sent.push(`off ${id}`) > 0 });
  root.querySelector('.uask-live .usw').click();
  root.querySelector('.uask-live .usw').click();
  await moment();
  assert.deepEqual([sent, flip(root)[2]], [['on ag'], 'false'], 'the page shows the last press, and the window has not been told of it yet');
  answer(true);
  await moment();
  assert.deepEqual([sent, flip(root)[2]], [['on ag', 'off ag'], 'false'], 'in the order they were pressed: what the user said last stands');
});

test('where the window could not keep a press on the switch, the line says so, to a reader of the screen as well, until the next press or until the view is left', async (t) => {
  const answers = [false, true];
  const { root, store } = mounted(t, ENTRIES.quota, async () => false, { takeBack: async () => answers.shift() });
  const heard = () => root.querySelector('.uask-live [role=status]').textContent;
  root.querySelector('.uask-live .usw').click();
  await moment();
  assert.deepEqual([flip(root), heard()], [[zh.notSaved, true, 'true'], zh.notSaved]);
  root.querySelector('.uask-live .usw').click();
  assert.deepEqual([flip(root), heard()], [['通过 agy 联网查询用量', true, 'false'], ''], 'pressed again, the word is gone at once');
  await moment();
  assert.deepEqual(flip(root), ['通过 agy 联网查询用量', true, 'false']);
  root.querySelector('.uask-live .usw').click();
  await moment();
  assert.deepEqual(flip(root), [zh.notSaved, true, 'false'], 'giving it can fail as well');
  store.set((state) => ({ ...state, ui: { ...state.ui, view: 'inbox' } }));
  store.set((state) => ({ ...state, ui: { ...state.ui, view: 'usage' } }));
  assert.deepEqual([flip(root)[0], heard()], ['通过 agy 联网查询用量', '']);
});

test('the key that asks again tells a reader of the screen how old the figures are, which the eye sees only under the pointer', (t) => {
  const { root, give } = mounted(t, ENTRIES.quota);
  const key = () => root.querySelector('.urf');
  assert.equal(key().getAttribute('aria-label'), `${zh.refresh('Antigravity')}, ${zh.updatedNow}`);
  give(told(7200), true);
  assert.equal(key().getAttribute('aria-label'), `${zh.refresh('Antigravity')}, ${zh.updatedAgo(zh.hours(2))}`);
  assert.equal(key().querySelector('.uft').textContent, zh.updatedAgo(zh.hours(2)), 'what is seen is as it was');
});

test('the panel tells its parts what was on screen before, or nobody could be seen coming', () => {
  assert.match(readFileSync(new URL('../scripts/main.js', import.meta.url), 'utf8'), /for \(const update of parts\) update\(state, text, before\);/);
});
