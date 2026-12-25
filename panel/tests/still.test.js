// The system's setting for reduced motion is followed while a page is open, not only read when it starts.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { mountGate } from '../first/gate.js';
import { glassThat } from '../first/glass.js';
import { TEXTS } from '../first/strings.js';
import { arrange } from '../first/order.js';
import { mountWho } from '../first/who.js';
import { say } from '../hall/saying.js';
import { lines, read } from '../first/poem.js';
import { mountPoem } from '../first/recite.js';
import { following, onStill, still } from '../wake/still.js';
import { page } from './standin.js';

/** A system whose setting a test switches. `set(calm)` tells the page of it, as the system does. */
function system(t, calm = false) {
  const heard = new Set();
  const query = { matches: calm, addEventListener: (type, act) => { assert.equal(type, 'change'); heard.add(act); } };
  globalThis.matchMedia = (asked) => { assert.equal(asked, '(prefers-reduced-motion: reduce)'); return query; };
  t.after(() => { delete globalThis.matchMedia; });
  return {
    set(now) { query.matches = now; for (const act of heard) act(query); },
    /** The setting is there to be read already, and the page has not been told of it yet. */
    early(now) { query.matches = now; },
  };
}

/** A stand-in page whose frames the test turns by hand. */
function frames(t) {
  globalThis.document = page();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let [now, due] = [0, []];
  t.mock.method(performance, 'now', () => now);
  globalThis.requestAnimationFrame = (draw) => due.push(draw);
  t.after(() => { delete globalThis.document; delete globalThis.requestAnimationFrame; });
  return {
    idle: () => due.length === 0,
    async turn(ms = 16) {
      now += ms;
      t.mock.timers.tick(ms);
      const drawing = due;
      due = [];
      for (const draw of drawing) draw(now);
      await new Promise((done) => { setImmediate(done); });
    },
  };
}

test('the setting is read anew each time, and a page is told when the system asks for stillness, not when it stops asking', (t) => {
  const { set } = system(t);
  let told = 0;
  onStill(() => { told += 1; });
  assert.equal(still(), false);
  set(true);
  assert.deepEqual([still(), told], [true, 1]);
  set(false);
  assert.deepEqual([still(), told], [false, 1]);
});

test('none of the three pages keeps the setting it started with', () => {
  for (const name of ['first', 'hall', 'wake']) {
    const source = readFileSync(new URL(`../${name}/main.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /matchMedia/, name);
    assert.match(source, /import \{[^}]*\bstill\b[^}]*\} from '[^']*\/still\.js';/, name);
    // Named without being called it may be handed on, never asked.
    assert.doesNotMatch(source, /(?<!\.)\bstill (\?|\|\||&&)|!still\b(?!\()|if \(still\)/, name);
  }
});

test('a piece that is waking when the system asks for stillness is there at once, and is played no second time otherwise', async (t) => {
  const { set } = system(t);
  const played = [];
  const play = (calm, signal) => {
    played.push(calm);
    return calm ? Promise.resolve() : new Promise((done) => { signal.addEventListener('abort', done); });
  };
  const over = new AbortController();
  const shown = following(play, over.signal);
  assert.deepEqual(played, [false]);
  set(true);
  await shown;
  assert.deepEqual(played, [false, true]);
  set(false);
  set(true);
  assert.deepEqual(played, [false, true], 'at rest nothing is played again');
});

test('a piece that is clicked away stops, and is not played again however the setting changes', async (t) => {
  const { set } = system(t);
  const played = [];
  const over = new AbortController();
  const shown = following((calm, signal) => { played.push(calm); return new Promise((done) => { signal.addEventListener('abort', done); }); }, over.signal);
  over.abort();
  await shown;
  set(true);
  assert.deepEqual(played, [false]);
});

const parts = lines(read(readFileSync(new URL('../../HOWL.md', import.meta.url), 'utf8')));

function poem(t, still) {
  const drawn = frames(t);
  const [scroller, root] = [document.createElement('section'), document.createElement('article')];
  const after = 5000;
  scroller.append(root);
  const made = mountPoem(scroller, root, parts, { titleGone: () => {}, after: () => after, still });
  root.querySelectorAll('.ln').forEach((row, at) => Object.assign(row, { offsetTop: 200 + at * 26, offsetHeight: 26 }));
  Object.assign(root.children[0], { offsetTop: 200, offsetHeight: 26 });
  Object.assign(scroller, { clientHeight: 700, scrollHeight: after + 700, scrollTop: 0 });
  let over = false;
  made.rested.then(() => { over = true; });
  return { ...drawn, poem: made, root, scroller, after, over: () => over };
}

test('the poem stops being said where it is, is there whole, and waits to be read', async (t) => {
  const { poem: made, root, scroller, after, turn, idle, over } = poem(t);
  made.recite();
  for (let at = 0; at < 2000 && scroller.scrollTop < 100; at += 1) await turn(50);
  const [stood, said] = [scroller.scrollTop, root.querySelectorAll('.said').map((row) => row.textContent)];
  assert.ok(stood > 0 && said.at(-1) === '', 'it is in the middle of being said');
  assert.equal(made.lay(), true);
  await turn();
  await turn();
  assert.deepEqual(root.querySelectorAll('.said').map((row) => row.textContent), parts.map((part) => part.text));
  assert.equal(scroller.scrollTop, stood, 'the reader is left at the line they were at');
  assert.ok(idle(), 'nothing is drawn any more');
  assert.equal(over(), false, 'it is not taken to have been read');
  scroller.scrollTop = after;
  for (const heard of scroller.listeners.get('scroll')) heard();
  await turn();
  assert.equal(over(), true);
});

test('a poem that was gone past, or said to its end, is not laid out to be read again', async (t) => {
  const { poem: made, turn, over } = poem(t);
  made.recite();
  await turn(50);
  made.finish();
  assert.equal(made.lay(), false);
  for (let at = 0; at < 30; at += 1) await turn(16);
  assert.equal(over(), true);
  assert.equal(made.lay(), false);
});

test('the key that leads in enters at once as soon as the system asks for stillness', (t) => {
  const drawn = frames(t);
  const nothing = new Proxy({}, { get: () => () => nothing, set: () => true });
  globalThis.window = { devicePixelRatio: 1 };
  t.after(() => { delete globalThis.window; });
  const make = document.createElement;
  document.createElement = (tag) => Object.assign(make(tag), { getContext: () => nothing });
  const { set } = system(t);
  let entered = 0;
  const button = document.createElement('button');
  mountGate(button, { word: 'HOWLBOX', enter: () => { entered += 1; }, still, rich: true })(true);
  button.listeners.get('pointermove')[0]({ clientX: 1, clientY: 1 });
  assert.equal(drawn.idle(), false, 'it rains under the pointer');
  set(true);
  return (async () => {
    for (let at = 0; at < 120 && !drawn.idle(); at += 1) await drawn.turn();
    assert.ok(drawn.idle(), 'the rain has stopped under the resting pointer');
    button.click();
    assert.equal(entered, 1);
    set(false);
    const other = document.createElement('button');
    mountGate(other, { word: 'HOWLBOX', enter: () => { entered += 1; }, still, rich: false })(true);
    other.click();
    await drawn.turn();
    assert.equal(entered, 1, 'the word is being decoded');
    set(true);
    await drawn.turn();
    assert.deepEqual([entered, drawn.idle()], [2, true], 'and is cut short');
  })();
});

test('a sheet of glass that is open becomes the plain sheet, and the next one is glass again once motion is back', (t) => {
  frames(t);
  const { set } = system(t);
  const calls = [];
  const kind = (name) => (root) => ({ open: () => calls.push(`${name} opens`), moved: () => calls.push(`${name} moves`), shut: () => { calls.push(`${name} shuts`); root.hidden = true; }, off: () => calls.push(`${name} off`) });
  const root = document.createElement('div');
  const sheet = glassThat(still, onStill, { glass: kind('glass'), plain: kind('plain') })(root);
  sheet.open();
  set(true);
  sheet.moved();
  sheet.shut(false);
  sheet.open();
  set(false);
  sheet.moved();
  sheet.shut(false);
  sheet.open();
  assert.deepEqual(calls, ['glass opens', 'glass off', 'plain moves', 'plain shuts', 'plain opens', 'plain moves', 'plain shuts', 'glass opens']);
});

test('a sheet opened after the setting changed and before the page was told of it is the plain one, and can be used', (t) => {
  const { turn } = frames(t);
  const { early, set } = system(t);
  const root = document.createElement('div');
  const lines = document.createElement('div');
  lines.className = 'leave-lines';
  const foot = document.createElement('div');
  foot.className = 'leave-foot';
  root.append(lines, foot);
  root.style.getPropertyValue = () => '0px';
  Object.assign(root, { toggleAttribute: () => {} });
  const sheet = glassThat(still, onStill)(root);
  sheet.open();
  assert.ok(root.classList.contains('live'));
  sheet.shut(false);
  assert.equal(root.inert, true);
  early(true);
  root.hidden = false;
  sheet.open();
  const stands = () => [root.inert, root.hidden, root.classList.contains('live'), root.children.filter((part) => part.className.startsWith('glass-') && !part.hidden).length];
  assert.deepEqual(stands(), [false, false, false, 0]);
  set(true);
  return turn().then(() => assert.deepEqual(stands(), [false, false, false, 0]));
});

test('a letter of the name that has rolled into place stays that letter where nothing is to move', () => {
  const css = readFileSync(new URL('../first/first.css', import.meta.url), 'utf8');
  const landed = /@keyframes mark-roll \{[\s\S]*?to \{\s*transform: ([^;]+);/.exec(css)[1];
  assert.equal(/\n\.ws \{[^}]*?\btransform: ([^;]+);/.exec(css)?.[1], landed);
});

test('a page that is gliding to the apps is there at once', async (t) => {
  const { set } = system(t);
  const { poem: made, scroller, after, turn, idle } = poem(t, still);
  let left = false;
  made.leave(() => {}).then(() => { left = true; });
  await turn(100);
  assert.equal(left, false);
  set(true);
  await turn();
  assert.deepEqual([left, idle(), scroller.scrollTop], [true, true, after]);
  assert.deepEqual(scroller.children.map((leaf) => leaf.style.transform), ['']);
});

test('names that are being said are there at once', async (t) => {
  const { turn, idle } = frames(t);
  const { set } = system(t);
  const names = document.createElement('div');
  const apps = arrange(['claude', 'gpt'].map((id) => ({ id, name: id, connected: false })));
  mountWho(names, apps, { text: TEXTS.en, still, changed: () => {}, host: {}, chose: () => {} }).arrive();
  await turn(200);
  assert.ok(names.children.some((node) => node.classList.contains('unsaid')));
  set(true);
  await turn();
  assert.ok(idle() && names.children.every((node) => !node.classList.contains('unsaid')));
});

test('the line at the door goes, and the pieces come, as soon as the system asks for stillness', async (t) => {
  frames(t);
  const { set } = system(t);
  Object.assign(document, { addEventListener: () => {}, removeEventListener: () => {} });
  const room = document.createElement('main');
  let come = 0;
  const said = say(room, still(), onStill).then(() => { come += 1; });
  set(true);
  t.mock.timers.tick(0);
  await said;
  set(true);
  t.mock.timers.tick(5000);
  assert.deepEqual([come, room.children.length], [1, 0]);
});
