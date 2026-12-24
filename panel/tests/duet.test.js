// Claude Duet on the page: it shares Claude's tab, stands under Clawd with a small mark for its channel, and tells of news in a Project.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawing, tint } from '../scripts/channels.js';
import { records } from '../scripts/data/adopt.js';
import { ALL, groups, setHidden, shownApps, tabs, tally } from '../scripts/model/inbox.js';
import { cards, hasUsage, outdated } from '../scripts/model/usage.js';
import { tonesChanged } from '../scripts/model/tones.js';
import { LANGUAGES, stringsFor } from '../scripts/strings.js';
import { NOW, state } from './helpers.js';

const APPS = [{ id: 'claude', name: 'Claude Code', family: 'Claude' }, { id: 'duet', name: 'Claude Duet', label: 'Duet', within: 'claude', missing: true }, { id: 'gpt', name: 'GPT' }];
const said = (id, app, ago, more = {}) => ({ id, app, thread: `t-${id}`, at: NOW - ago, unread: false, title: id, body: id, full: null, agent: null, ...more });
const REPLIES = [said('c1', 'claude', 10), said('c2', 'claude', 20), said('c3', 'claude', 30), said('d1', 'duet', 40, { unread: true }), said('d2', 'duet', 50), said('g1', 'gpt', 60)];
const both = (overrides = {}) => state({ apps: APPS, replies: REPLIES, ...overrides });
const heads = (group) => group.rows.filter((row) => row.kind === 'head').map((row) => row.title);
const tab = (from, id) => tabs(from, () => true).find((entry) => entry.id === id);

test('duet has no tab of its own: what it said is in the tab of Claude, and counted there', () => {
  assert.deepEqual(tabs(both(), () => true).map((entry) => [entry.id, entry.name, entry.count]), [[ALL, null, 1], ['claude', 'Claude', 1], ['gpt', 'GPT', 0]]);
  assert.deepEqual(tally(both()).map((entry) => [entry.id, entry.count]), [['claude', 1], ['gpt', 0]]);
});

test('with every app on screen both have a place, however much the other said', () => {
  assert.deepEqual(heads(groups(both(), NOW)[0]), ['c1', 'd1']);
  const busy = both({ replies: [said('d1', 'duet', 1), said('d2', 'duet', 2), said('d3', 'duet', 3), said('c1', 'claude', 400)] });
  assert.deepEqual(heads(groups(busy, NOW)[0]), ['d1', 'c1']);
});

test('where only one of them spoke it has both places', () => {
  assert.deepEqual(heads(groups(both({ replies: REPLIES.filter((reply) => reply.app !== 'duet') }), NOW)[0]), ['c1', 'c2']);
});

test('the chosen tab shows the conversations of both, the one that spoke last first', () => {
  assert.deepEqual(heads(groups(both({ ui: { app: 'claude' } }), NOW)[0]), ['c1', 'c2', 'c3', 'd1', 'd2']);
});

test('either of them can be switched off, and the tab stands as long as one is on', () => {
  const alone = setHidden(both({ ui: { app: 'claude' } }), 'duet', true);
  assert.deepEqual([tab(alone, 'claude').name, tab(alone, 'claude').count, alone.ui.app], ['Claude Code', 0, 'claude']);
  assert.deepEqual(heads(groups(alone, NOW)[0]), ['c1', 'c2', 'c3']);
  const duet = setHidden(both({ ui: { app: 'claude' } }), 'claude', true);
  assert.deepEqual([tab(duet, 'claude').name, duet.ui.app], ['Claude', 'claude']);
  assert.deepEqual(heads(groups(duet, NOW)[0]), ['d1', 'd2']);
  const none = setHidden(duet, 'duet', true);
  assert.deepEqual([shownApps(none).map((app) => app.id), none.ui.app], [['gpt'], ALL]);
});

test('with Claude Code switched off its usage is not shown for Duet', () => {
  const words = stringsFor('en');
  assert.ok(cards(both({ ui: { view: 'usage' } }), NOW, words).some((card) => card.app.id === 'claude'));
  const off = setHidden(both({ ui: { view: 'usage' } }), 'claude', true);
  assert.ok(!cards(off, NOW, words).some((card) => card.app.id === 'claude'));
  assert.equal(hasUsage(off, 'claude'), false);
  assert.ok(!outdated(off, NOW + 1e6).includes('claude'));
});

test('the sound of Claude is that of Duet, so only the apps with a tab can have one of their own', () => {
  const changed = both({ settings: { tones: { duet: 'drum' } }, defaults: { tones: { claude: 'strings', duet: 'strings', gpt: 'wood' } } });
  assert.equal(tonesChanged(changed), false);
  assert.equal(tonesChanged(both({ settings: { tones: { claude: 'drum' } }, defaults: { tones: { claude: 'strings', gpt: 'wood' } } })), true);
});

test('a conversation with no title is named after the app it was in', () => {
  assert.deepEqual(groups(both(), NOW)[0].rows.filter((row) => row.kind === 'head').map((row) => row.appName), ['Claude Code', 'Claude Duet']);
});

test('what the window tells of a channel is taken over only where it makes sense', () => {
  const raw = (more) => ({ id: 'd1', app: 'duet', at: NOW, ...more });
  const [good, bad, none, news] = records({ apps: [{ id: 'duet', name: 'Claude Duet', within: 'claude' }, { id: 'claude', name: 'Claude Code', family: 'Claude', within: 3 }], replies: [
    raw({ channel: { icon: 'globe', color: 'rose', folder: 'Outside', more: 1 }, news: false }),
    raw({ channel: { icon: 4, color: {}, folder: [], project: 'yes' }, news: 'yes' }), raw({}), raw({ channel: { project: true }, news: true }),
  ] }).replies;
  assert.deepEqual([good.channel, good.news], [{ icon: 'globe', color: 'rose', folder: 'Outside', project: false }, false]);
  assert.deepEqual([bad.channel, bad.news], [{ icon: '', color: '', folder: '', project: false }, false]);
  assert.deepEqual([none.channel, none.news], [null, false]);
  assert.deepEqual([news.channel.project, news.news], [true, true]);
  assert.deepEqual(records({ apps: APPS }).apps, APPS);
  assert.deepEqual(records({ apps: [{ id: 'x', name: 'X', within: 3, family: {}, label: 1, missing: 'no' }] }).apps, [{ id: 'x', name: 'X' }]);
});

test('an icon or a color that is not known is a plain dot in grey, and never what a name of the language leads to', () => {
  const plain = { icon: '', color: '' };
  for (const name of ['', 'unheardOf', 'constructor', 'toString', undefined]) {
    assert.equal(drawing({ icon: name }), drawing(plain));
    assert.equal(tint({ color: name }), tint(plain));
  }
  assert.notEqual(drawing({ icon: 'globe' }), drawing(plain));
  assert.equal(drawing({ icon: 'recording' }), drawing({ icon: 'movieCamera' }));
  assert.match(tint({ color: 'clay' }), /^#[0-9a-f]{6}$/);
});

test('every language has the words for a Project with news and for an app that is not here', () => {
  for (const { code } of LANGUAGES) for (const name of ['news', 'project', 'needsApp']) assert.ok(stringsFor(code)[name]?.length, `${code} ${name}`);
});
