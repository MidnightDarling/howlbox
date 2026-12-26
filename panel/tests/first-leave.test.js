// The leave of one app, mounted on a stand-in page and joined to the decisions as the first run joins them:
// what its vendor line shows, and what its key sends, when the window answers late.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { mountLeave } from '../first/leave.js';
import { TEXTS } from '../first/strings.js';
import { deciding } from '../first/who.js';
import { page } from './standin.js';

const kept = (connected, asking, saved = true) => ({ connected, asking, saved });
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/** Antigravity's leave on the page, or that of another `app`, with a window whose answers the test gives one by one. */
function sheetOf(t, app, language = 'en') {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  const [root, within] = [document.createElement('div'), document.createElement('div')];
  document.body.append(within);
  within.append(root);
  const asked = [];
  const ask = (action) => (...values) => new Promise((answer) => { asked.push({ action, values, answer }); });
  const state = { app: { id: 'ag', label: 'Antigravity', usage: 'asks', ...app } };
  const open = () => leave.show(state.app, 0, null);
  const acts = deciding({
    host: { connect: ask('connect'), allow: ask('allow') },
    get: () => state.app,
    set: (id, fields) => { state.app = { ...state.app, ...fields }; },
    choose: (id) => (id === null ? leave.hide() : open()),
    struck: () => {},
    refused: open,
  });
  const leave = mountLeave(root, within, { text: TEXTS[language], connect: acts.connect, disconnect: acts.disconnect, allow: acts.allow });
  // The vendor's line is the last one that can be switched; on a connected app the first is what disconnects it.
  const switches = () => root.querySelectorAll('.ck[role=switch]');
  const line = () => switches().at(-1);
  const shows = () => [line().getAttribute('aria-checked'), line().disabled];
  return { root, asked, acts, leave, open, line, shows, first: () => switches()[0], key: () => root.querySelector('.leave-foot button') };
}

test('a vendor line switched on shows it at once, and stays on when the window kept it', async (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  sheet.open();
  assert.deepEqual(sheet.shows(), ['false', false]);
  sheet.line().click();
  assert.deepEqual(sheet.shows(), ['true', true]);
  sheet.asked[0].answer(kept(true, true));
  await sheet.acts.idle();
  assert.deepEqual(sheet.shows(), ['true', true]);
});

test('a sheet put away and opened again while its switch is being saved shows what was kept', async (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  sheet.open();
  sheet.line().click();
  sheet.leave.hide();
  sheet.open();
  assert.deepEqual(sheet.shows(), ['false', false], 'not yet kept, the line is as the page last knew it');
  sheet.asked[0].answer(kept(true, true));
  await sheet.acts.idle();
  assert.deepEqual(sheet.shows(), ['true', true], 'the same connection, and the leave still stands');
});

test('leave given to a connection that was ended since is not shown on the sheet for the next one, nor sent with it', async (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  sheet.open();
  sheet.line().click();
  assert.equal(sheet.key().hidden, true, 'a connected app has no key');
  sheet.first().click();
  assert.equal(sheet.root.hidden, true, 'its first check taken away, it is disconnected');
  sheet.open();
  assert.deepEqual([sheet.key().hidden, sheet.key().textContent], [false, TEXTS.en.connect]);
  sheet.asked[0].answer(kept(true, true));
  await settled();
  sheet.asked[1].answer(kept(false, false));
  await sheet.acts.idle();
  assert.deepEqual(sheet.shows(), ['false', false], 'the line is off and can still be switched');
  sheet.key().click();
  assert.deepEqual(sheet.asked.map((call) => [call.action, ...call.values]),
    [['allow', 'ag'], ['connect', 'ag', false, false], ['connect', 'ag', true, false]], 'connecting again asks for no leave that was not chosen for it');
});

test('a switch pressed again on the sheet opened anew is the one whose answer counts', async (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  sheet.open();
  sheet.line().click();
  sheet.leave.hide();
  sheet.open();
  sheet.line().click();
  sheet.asked[0].answer(kept(true, true));
  await settled();
  assert.deepEqual(sheet.shows(), ['true', true]);
  sheet.asked[1].answer(kept(true, false, false));
  await sheet.acts.idle();
  assert.deepEqual(sheet.shows(), ['false', false], 'the newer answer says it was not kept');
});

test('a switch the window could not keep goes off again on the sheet it was pressed in', async (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  sheet.open();
  sheet.line().click();
  sheet.asked[0].answer(false);
  await sheet.acts.idle();
  assert.deepEqual(sheet.shows(), ['false', false]);
});

test('a sheet that is put away gives the focus it held back to the name it was opened from, and takes none that it did not hold', (t) => {
  const sheet = sheetOf(t, { connected: true, asking: false });
  const [name, elsewhere] = [document.createElement('button'), document.createElement('button')];
  document.body.append(name, elsewhere);
  sheet.leave.show({ id: 'ag', label: 'Antigravity', usage: 'asks', connected: true, asking: false }, 0, name);
  assert.equal(document.activeElement, sheet.first(), 'opened, its first check has the focus');
  sheet.leave.hide();
  assert.equal(document.activeElement, name);
  sheet.leave.show({ id: 'ag', label: 'Antigravity', usage: 'asks', connected: true, asking: false }, 0, name);
  elsewhere.focus();
  sheet.leave.hide();
  assert.equal(document.activeElement, elsewhere, 'a press somewhere else keeps the focus where it went');
});

test('the sheet is named after the app it is about, for a reader of the screen', (t) => {
  const { root, leave } = sheetOf(t, {});
  assert.equal(root.querySelectorAll(`[id=${root.getAttribute('aria-labelledby')}]`).length, 1, 'its name is on it');
  for (const label of ['Antigravity', 'ChatGPT']) {
    leave.show({ id: 'ag', label, usage: 'asks', connected: false, asking: false }, 0, null);
    assert.equal(root.querySelector(`[id=${root.getAttribute('aria-labelledby')}]`).textContent, label);
  }
});

test('an app with both local records and a vendor tool shows both lines and lets the vendor line be switched', async (t) => {
  const sheet = sheetOf(t, { id: 'gpt', label: 'ChatGPT', usage: 'both', connected: false, asking: false });
  sheet.open();
  assert.equal(document.body.querySelector('.leave-lines').children.length, 3);
  assert.deepEqual(sheet.shows(), ['false', false]);
  sheet.line().click();
  assert.deepEqual(sheet.shows(), ['true', false]);
});

test('a leave says in a few words that replies are read and usage is shown; that the steps of Claude are read as well stands on the privacy page', (t) => {
  for (const [language, text] of Object.entries(TEXTS)) {
    const sheet = sheetOf(t, { id: 'claude', label: 'claude', usage: 'here', connected: false, asking: false }, language);
    sheet.open();
    assert.deepEqual(sheet.root.querySelectorAll('.leave-what').map((line) => line.children[1].textContent), [text.replies, text.usageHere]);
  }
  const privacy = readFileSync(new URL('../../PRIVACY.md', import.meta.url), 'utf8');
  assert.match(privacy, /Of Claude Code, the web panel also reads the steps between what you wrote and the answer\./);
});

test('the leave for Grok names Grok Bot, whose records are read, and does not promise what was said in a terminal', (t) => {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  for (const text of Object.values(TEXTS)) {
    const says = (id) => {
      const [root, within] = [document.createElement('div'), document.createElement('div')];
      document.body.append(within);
      within.append(root);
      mountLeave(root, within, { text, connect: () => {}, disconnect: () => {}, allow: () => {} }).show({ id, label: id, usage: 'both', connected: false, asking: false }, 0, null);
      return root.querySelector('.leave-lines').children.map((row) => row.querySelector('.leave-what').children[1].textContent);
    };
    assert.deepEqual(says('gpt'), [text.replies, text.usageHere, text.usageAsks]);
    const [replies, here, asks] = says('grok');
    assert.deepEqual([replies, here].map((what) => what.includes('Grok Bot')), [true, true]);
    assert.equal(asks, text.usageAsks);
    assert.equal(says('muse')[0], text.read.muse.replies);
    assert.equal(says('muse').at(-1), text.usagePlans.muse.line);
    assert.ok(text.usagePlans.muse.tip.includes('muse.ai'), 'it says where the sign-in is');
    assert.notEqual(text.read.muse.replies, text.replies, 'of Muse it is the main chat alone, with its name and picture');
  }
});

test('the line on the sheet of Hermes names the plan that is asked for, and every line that goes online says so', (t) => {
  const { root, leave } = sheetOf(t, { id: 'hermes', label: 'Hermes' });
  leave.show({ id: 'hermes', label: 'Hermes', usage: 'asks', connected: false, asking: false }, 0, null);
  // A stand-in tells its own text only, so the words of all its parts are put together.
  const words = (node) => [node.textContent, ...node.children.map(words)].join(' ');
  const said = () => words(root.querySelector('.leave-lines'));
  assert.match(said(), /Show Kimi usage, online/);
  assert.doesNotMatch(said(), /live usage/);
  leave.show({ id: 'ag', label: 'Antigravity', usage: 'asks', connected: false, asking: false }, 0, null);
  assert.match(said(), /Show live usage, online/);
  for (const text of Object.values(TEXTS)) {
    assert.match(text.usagePlans.hermes.line, /Kimi/);
    for (const line of [text.usageAsks, text.usagePlans.hermes.line, text.usagePlans.muse.tip]) assert.match(line, /联网|連網|online/i);
  }
  assert.equal(root.querySelectorAll('.tt').length, 0, 'a line that says it all has nothing under the pointer');
  leave.show({ id: 'muse', label: 'Muse', usage: 'asks', connected: false, asking: false }, 0, null);
  assert.deepEqual(root.querySelectorAll('.tt').map((tip) => tip.textContent), [TEXTS.en.usagePlans.muse.tip], 'and that of Muse says there that it goes online');
});
