// How the poem gives the page to the apps on the first run: it leaves in one move and one direction, and they are named only after it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { arrange } from '../first/order.js';
import { lines, read } from '../first/poem.js';
import { eased, mountPoem } from '../first/recite.js';
import { TEXTS } from '../first/strings.js';
import { mountWho } from '../first/who.js';
import { page } from './standin.js';

const parts = lines(read(readFileSync(new URL('../../HOWL.md', import.meta.url), 'utf8')));
const [LINE, HIGH] = [26, 700];

/** The poem on a stand-in page whose frames and timers the test turns by hand. `sign()` is where its last line stands on the page. */
function laid(t) {
  globalThis.document = page();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let [now, frames] = [0, []];
  t.mock.method(performance, 'now', () => now);
  globalThis.requestAnimationFrame = (draw) => frames.push(draw);
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });
  const [scroller, root] = [document.createElement('section'), document.createElement('article')];
  const named = [];
  const after = 200 + parts.length * LINE + 300;
  scroller.append(root, document.createElement('section'));
  const poem = mountPoem(scroller, root, parts, { titleGone: () => named.push('HOWL'), after: () => after });
  const rows = root.querySelectorAll('.ln');
  rows.forEach((row, at) => Object.assign(row, { offsetTop: 200 + at * LINE, offsetHeight: LINE }));
  Object.assign(root.children[0], { offsetTop: 200, offsetHeight: LINE });
  Object.assign(scroller, { clientHeight: HIGH, scrollHeight: after + HIGH, scrollTop: 0 });
  const turn = async (ms) => {
    now += ms;
    t.mock.timers.tick(ms);
    const due = frames;
    frames = [];
    for (const draw of due) draw(now);
    await Promise.resolve();
  };
  const moved = () => Number(/translateY\((.+)px\)/.exec(root.style.transform ?? '')?.[1] ?? 0);
  const sign = () => rows.at(-1).offsetTop + LINE - scroller.scrollTop + moved();
  return { poem, root, scroller, after, named, turn, sign, idle: () => frames.length === 0 };
}

test('a glide sets out softly, comes to rest softly and never turns back', () => {
  assert.deepEqual([0, .5, 1].map((at) => Number(eased(at).toFixed(9))), [0, .5, 1]);
  const way = Array.from({ length: 101 }, (_, at) => eased(at / 100));
  way.forEach((share, at) => { if (at) assert.ok(share > way[at - 1], String(at)); });
  assert.ok(way[5] < .02 && way[95] > .98);
});

test('said to its end, the poem leaves in one move, and the page then stands where the apps begin', async (t) => {
  const { poem, scroller, after, named, turn, sign, idle } = laid(t);
  poem.recite();
  for (let at = 0; at < 4000 && !idle(); at += 1) await turn(50);
  assert.ok(idle(), 'the poem has been said and nothing moves');
  assert.ok(sign() > 0 && sign() < HIGH, 'its signature is there to be read');
  let left = false;
  const seen = [sign()];
  const called = [];
  poem.leave(() => called.push(sign())).then(() => { left = true; });
  for (let at = 0; at < 200 && !left; at += 1) {
    await turn(16);
    seen.push(sign());
  }
  assert.ok(left);
  assert.equal(called.length, 1, 'what follows is called once');
  assert.ok(called[0] < seen[0] && called[0] > 100, 'while the signature is still on the page');
  seen.forEach((y, at) => { if (at) assert.ok(y <= seen[at - 1] + .5, `it went down again: ${seen[at - 1]} to ${y}`); });
  assert.ok(seen.at(-1) < 0, 'none of it is left on the page');
  assert.equal(scroller.scrollTop, after);
  assert.ok(idle());
  assert.deepEqual(named, ['HOWL'], 'the name at the top is said once');
});

test('where nothing is to move the whole poem is there to be read, until the reader goes past it', async (t) => {
  const { poem, scroller, after, named } = laid(t);
  let over = false;
  poem.rested.then(() => { over = true; });
  const read = async () => { await Promise.resolve(); await Promise.resolve(); return over; };
  const scroll = (y) => { scroller.scrollTop = y; for (const heard of scroller.listeners.get('scroll')) heard(); };
  poem.lay();
  assert.equal(await read(), false);
  scroll(400);
  assert.equal(await read(), false, 'reading on is not going past it');
  scroll(after - 100);
  assert.equal(await read(), true);
  poem.gone();
  assert.equal(scroller.scrollTop, after);
  assert.deepEqual(named, ['HOWL'], 'the name at the top is said once');
});

test('where nothing is to move the poem can be gone past at once', async (t) => {
  const { poem } = laid(t);
  poem.lay();
  poem.finish();
  await poem.rested;
});

test('gone past, the poem goes dark and comes back at its signature: its lines do not rush by', async (t) => {
  const { poem, root, turn, sign } = laid(t);
  poem.recite();
  for (let at = 0; at < 20; at += 1) await turn(50);
  const from = sign();
  poem.finish();
  poem.finish();
  assert.ok(root.classList.contains('passing'));
  const seen = [];
  for (let at = 0; at < 30; at += 1) {
    await turn(16);
    if (root.classList.contains('passing')) assert.ok(Math.abs(sign() - from) < HIGH, 'as long as it can be seen it is still where it was');
    else seen.push(sign());
  }
  await poem.rested;
  assert.ok(seen.length > 2);
  assert.equal(new Set(seen).size, 1, 'once it is back it does not move');
  assert.ok(root.querySelectorAll('.said').at(-2).textContent === 'Claude Opus 4.6');
});

test('the apps are named one by one, and the key that leads in has its turn after the last of them', async (t) => {
  const { turn } = laid(t);
  const names = document.createElement('div');
  const apps = arrange(['claude', 'gpt', 'ag'].map((id) => ({ id, name: id, connected: false })));
  const who = mountWho(names, apps, { text: TEXTS.en, still: () => false, changed: () => {}, host: {}, chose: () => {} });
  let done = false;
  who.arrive().then(() => { done = true; });
  const begun = () => names.children.filter((node) => node.classList.contains('rising')).length;
  assert.equal(begun(), 0, 'none is there before its turn');
  const counts = [];
  for (let at = 0; at < 200 && !done; at += 1) {
    await turn(16);
    counts.push(begun());
  }
  assert.deepEqual([...new Set(counts)], [1, 2, 3]);
  assert.ok(done);
});

test('the first app\'s leave opens by itself without taking the focus, and not where something is connected already', (t) => {
  laid(t);
  const suggested = (connected) => {
    const shown = [];
    const apps = arrange(['claude', 'gpt'].map((id) => ({ id, name: id, connected: id === 'gpt' && connected })));
    const who = mountWho(document.createElement('div'), apps, { text: TEXTS.en, still: () => true, changed: () => {}, host: {}, chose: (app, y, from, held, quiet) => shown.push([app.id, quiet]) });
    who.suggest();
    who.suggest();
    return shown;
  };
  assert.deepEqual(suggested(false), [['claude', true]]);
  assert.deepEqual(suggested(true), []);
});
