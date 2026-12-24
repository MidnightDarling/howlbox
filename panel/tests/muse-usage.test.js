// How muse.ai is asked for the week, against a made-up muse.ai. The script is the body of a function, as the web engine runs it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const SOURCE = readFileSync(new URL('../muse_usage.js', import.meta.url), 'utf8');
const run = new (Object.getPrototypeOf(async () => {}).constructor)('known', 'fetch', 'location', 'AbortSignal', SOURCE);
const HOME = { origin: 'https://muse.ai' };
const [NOW_ID, OLD_ID] = ['a1'.repeat(21), 'b2'.repeat(21)];
const TOLD = { success: true, subscription: { tier: { name: 'secret tier' }, usage: { state: 'METERED', percentUsed: 4, resetsAt: 1798000000 }, agreement: { id: 'secret agreement' } } };
const flight = (row) => `0:{"a":"$@1","f":"","i":false}\n1:${JSON.stringify(row)}\n`;
const answer = (status, text = '', more = {}) => ({ status, ok: status >= 200 && status < 300, type: 'basic', text: async () => text, ...more });
const AWAY = { status: 0, ok: false, type: 'opaqueredirect', text: async () => '' };
const names = (id) => `x=createServerReference("${id}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction")`;

/** A made-up muse.ai: its page, its scripts by path, and what it answers to the action called by its present id. */
function site({ page = answer(200, 'static/chunks/one.js static/chunks/two.js'), scripts = { 'one.js': 'nothing', 'two.js': names(NOW_ID) }, told = answer(200, flight(TOLD)) } = {}) {
  const asked = [];
  const fetch = async (path, options = {}) => {
    asked.push({ path, ...options });
    // Followed, a redirect leads to a page of another site, which answers well. Without the sign-in everybody is signed out.
    const led = (made) => (made === AWAY && options.redirect !== 'manual' ? answer(200, 'a sign-in page') : made);
    if ((options.method === 'POST' || path === '/') && options.credentials !== 'same-origin') return answer(401);
    if (options.method === 'POST') return options.headers['next-action'] === NOW_ID || told === AWAY ? led(told) : answer(404, 'Server action not found.');
    if (path === '/') return led(page);
    const text = scripts[path.split('/').pop()];
    return text === undefined ? answer(404) : answer(200, text);
  };
  return { asked, ask: (known, place = HOME, signals = AbortSignal) => run(known, fetch, place, signals) };
}

test('the week is told in figures, and nothing else of the answer is handed on', async () => {
  const { ask } = site();
  assert.deepEqual(await ask(null), { id: NOW_ID, state: 'METERED', used: 4, resetsAt: 1798000000 });
});

test('with the id known from before it takes one request', async () => {
  const { ask, asked } = site();
  assert.equal((await ask(NOW_ID)).used, 4);
  assert.deepEqual(asked.map(({ method, path }) => [method, path]), [['POST', '/']]);
});

test('an id from before a release of the page is looked up anew, once', async () => {
  const { ask, asked } = site();
  assert.equal((await ask(OLD_ID)).id, NOW_ID);
  assert.equal(asked.filter(({ method }) => method === 'POST').length, 2);
});

test('the action is found in a script that the page loads only for its settings', async () => {
  const scripts = { 'one.js': 'preloadHatchSettingsData static/immutable/chunks/late.js', 'two.js': '', 'late.js': names(NOW_ID) };
  assert.equal((await site({ scripts }).ask(null)).used, 4);
});

test('the scripts are fetched without the sign-in', async () => {
  const { ask, asked } = site();
  await ask(null);
  const scripts = asked.filter(({ path }) => path.endsWith('.js'));
  assert.ok(scripts.length > 0 && scripts.every(({ credentials }) => credentials === 'omit'));
});

test('nobody signed in is told apart from a question that failed', async () => {
  const landing = answer(200, '\\"prelude\\":{\\"user\\":{\\"kind\\":\\"loggedOut\\"}}');
  for (const [made, known] of [[{ page: AWAY }, null], [{ page: answer(403) }, null], [{ page: landing }, null], [{ told: AWAY }, NOW_ID], [{ told: answer(401) }, NOW_ID], [{ told: answer(403) }, null]]) {
    assert.deepEqual(await site(made).ask(known), { signedOut: true });
  }
  for (const made of [{ page: answer(500) }, { scripts: {} }, { told: answer(500) }, { told: answer(200, '1:{"success":false}') }, { told: answer(200, 'no rows') }]) {
    const said = await site(made).ask(null);
    assert.equal(typeof said.failed, 'string');
    assert.equal(said.signedOut, undefined);
  }
});

test('on any other site nothing is asked', async () => {
  for (const origin of ['https://auth.muse.ai', 'http://muse.ai', 'https://muse.ai.example', 'null']) {
    const { ask, asked } = site();
    assert.deepEqual([await ask(NOW_ID, { origin }), asked.length], [{ failed: 'led elsewhere' }, 0]);
  }
});

test('every request has a limit of time, the same for all', async () => {
  const limits = [];
  const signals = { timeout: (ms) => { limits.push(ms); return { aborted: false }; } };
  const { ask, asked } = site();
  await ask(null, HOME, signals);
  assert.equal(limits.length, 1);
  assert.ok(limits[0] <= 25000 && asked.every(({ signal }) => signal === asked[0].signal && signal));
});
