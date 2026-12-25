// One reply's row: the press that opens its conversation in its own app.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { host } from '../scripts/host.js';
import { groups, toggleReply } from '../scripts/model/inbox.js';
import { createStore } from '../scripts/store.js';
import { stringsFor } from '../scripts/strings.js';
import { replyPart } from '../scripts/views/reply.js';
import { NOW, state } from './helpers.js';
import { page } from './standin.js';

const ID = 'c3';

/**
 * The part for one reply, open, on a stand-in page, drawn again after every change. `answer(key)`
 * is what the window says when it is asked to open the reply's conversation.
 */
function opened(t, answer) {
  globalThis.document = page();
  t.after(() => { delete globalThis.document; });
  const store = createStore(state({ ui: { app: 'claude', openReply: ID } }));
  const asked = [];
  t.mock.method(host, 'open', (key) => { asked.push(key); return answer(key); });
  const line = () => groups(store.get()).flatMap((group) => group.rows).find((row) => row.id === ID);
  const part = replyPart(line(), { store, now: () => NOW, text: () => stringsFor('en'), strip: '' });
  const draw = () => { if (line()) part.update(line()); };
  store.subscribe(draw);
  draw();
  const settle = async () => { for (let turn = 0; turn < 5; turn++) await Promise.resolve(); };
  const key = part.node.querySelector('.lk button');
  const said = () => [key.children[0].textContent, part.node.querySelector('.lk [role=status]')?.textContent];
  return { store, asked, settle, press: async () => { key.click(); await settle(); }, key, said, open: () => store.get().ui.openReply };
}

test('the press asks the window for the conversation of this very reply, and its row shuts once that is on its way', async (t) => {
  const made = opened(t, async () => true);
  assert.equal(made.key.children[0].textContent, 'Open conversation');
  await made.press();
  assert.deepEqual([made.asked, made.open()], [[ID], null]);
});

test('where the window could not open it the reply stays open, to be read on and tried again', async (t) => {
  const answers = [false, true];
  const made = opened(t, async () => answers.shift());
  await made.press();
  assert.deepEqual([made.asked, made.open()], [[ID], ID], 'not shut: nothing was opened');
  assert.equal(made.store.get().replies.some((reply) => reply.id === ID), true);
  await made.press();
  assert.deepEqual([made.asked, made.open()], [[ID, ID], null], 'tried again, it went');
});

test('on a page with no window to ask the row shuts as it always did', async (t) => {
  const made = opened(t, async () => null);
  await made.press();
  assert.equal(made.open(), null);
});

test('a second press while the first is still on its way asks nothing more', async (t) => {
  let say;
  const made = opened(t, () => new Promise((resolve) => { say = resolve; }));
  await made.press();
  await made.press();
  assert.deepEqual([made.asked, made.open()], [[ID], ID]);
  say(true);
  await made.settle();
  assert.equal(made.open(), null);
});

test('where the window could not open it the key says so, to the eye and to a reader of the screen', async (t) => {
  const made = opened(t, async () => false);
  const en = stringsFor('en');
  assert.deepEqual(made.said(), [en.openConversation, '']);
  await made.press();
  assert.deepEqual(made.said(), [en.conversationNotOpened, en.conversationNotOpened]);
  assert.equal(made.open(), ID, 'and the reply is still open');
});

test('that goes with the next press, which tries again, and with the row when it is shut', async (t) => {
  let arrive;
  const answers = [false, new Promise((done) => { arrive = done; }), false];
  const made = opened(t, () => answers.shift());
  const en = stringsFor('en');
  await made.press();
  made.key.click();
  await made.settle();
  assert.deepEqual(made.said(), [en.openConversation, ''], 'on its way again, the key says what it does');
  arrive(false);
  await made.settle();
  assert.deepEqual(made.said(), [en.conversationNotOpened, en.conversationNotOpened], 'and it did not open this time either');
  made.store.set((state) => toggleReply(state, ID));
  made.store.set((state) => toggleReply(state, ID));
  assert.deepEqual([made.said(), made.open()], [[en.openConversation, ''], ID], 'shut and opened again, the key is as it was');
});

test('a reply shut while its conversation was on the way says nothing of it when it is opened again', async (t) => {
  let arrive;
  const made = opened(t, () => new Promise((done) => { arrive = done; }));
  const en = stringsFor('en');
  made.key.click();
  await made.settle();
  made.store.set((state) => toggleReply(state, ID));
  arrive(false);
  await made.settle();
  made.store.set((state) => toggleReply(state, ID));
  assert.deepEqual(made.said(), [en.openConversation, '']);
});

test('the words for it are there in every language, and are not those of the key', () => {
  for (const code of ['zh-CN', 'en', 'de']) {
    const text = stringsFor(code);
    assert.ok(text.conversationNotOpened && text.conversationNotOpened !== text.openConversation, code);
  }
});
