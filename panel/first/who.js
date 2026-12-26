// The apps to connect: their names, one under the other, in the name's own dot-matrix letters, said the way the poem's lines were. Pressing a name
// opens its leave; connecting there lights the name in its app's own colour. That is the leave to read it,
// and disconnecting dims it again.

import { el, flag, mark, replay, say } from '../scripts/dom.js';
import { SIGNS, noise } from './field.js';
import { anyConnected, inFamily, withApp } from './order.js';

/** When the first name is said once the poem is on its way out, the time between two names, and how long one takes, in ms. */
const FIRST = 0;
const BETWEEN = 115;
const SAYING = 280;

function key(app, index, press) {
  const node = el('button', { type: 'button', class: 'who-name unsaid', 'data-app': app.id, text: noise(app.label, 300 + index), on: { click: () => press(app.id) } });
  return node;
}

/** Say a name: its shape in the field's characters becomes its letters, from the left. While `still()` says so it is simply there. */
function speak(node, name, still) {
  const begun = performance.now();
  node.classList.add(still() ? 'there' : 'rising');
  const step = (now) => {
    const count = still() ? name.length : Math.floor((now - begun) / SAYING * name.length);
    if (count >= name.length) {
      node.classList.remove('unsaid');
      say(node, name);
      return;
    }
    say(node, name.slice(0, count) + noise(name.slice(count), Math.floor(now / 60), SIGNS));
    requestAnimationFrame(step);
  };
  step(begun);
}

/** The numbering of each app's decisions, and what the window was last known to keep for each app. */
function ledger(get) {
  const [turns, kept] = [new Map(), new Map()];
  return {
    /** Take the next number for an app. Answers the function that says whether it is still the newest. */
    begin(id) {
      // Before anything is shown as pressed, what the window was last known to keep is noted.
      if (!kept.has(id)) kept.set(id, { connected: get(id).connected, asking: get(id).asking });
      const mine = (turns.get(id) ?? 0) + 1;
      turns.set(id, mine);
      return () => turns.get(id) === mine;
    },
    /** Whether the window gave no answer, or answered that it could not save. */
    unkept: (answer) => answer === false || answer?.saved === false,
    /** Take in the window's answer. A window that gave none leaves the app as it was last known to be kept. */
    heard(id, answer) {
      if (answer !== null && typeof answer === 'object') kept.set(id, { connected: answer.connected === true, asking: answer.asking === true });
      return kept.get(id);
    },
  };
}

/** The requests still waiting for the window: `track(work)` follows one, `idle()` resolves when none is left. */
function waiting() {
  const open = new Set();
  return {
    track(work) {
      open.add(work);
      const closed = () => open.delete(work);
      work.then(closed, closed);
      return work;
    },
    async idle() {
      while (open.size) await Promise.allSettled([...open]);
    },
  };
}

/**
 * What the user can decide in an app's leave. Each decision is shown at once and then asked of the window
 * (`host`), which answers what it keeps now: `{ connected, asking }`. Every app's decisions are numbered: when
 * the window answers, the answer is shown only if no newer decision has been made for that app meanwhile, so an
 * old answer never writes over a newer choice. What is shown then is what the window keeps, not what was
 * pressed, and where the two differ `refused(id)` says so. The choice to ask a vendor goes in the same request
 * as the connection it was made for.
 */
export function deciding({ host, get, set, choose, struck, refused }) {
  const { begin, heard, unkept } = ledger(get);
  const { track, idle } = waiting();
  const connect = async (id, asking) => {
    const newest = begin(id);
    choose(null);
    // Shown at once as it was chosen, the vendor line too; what the window did not keep is taken back below.
    set(id, { connected: true, asking });
    struck(id);
    const answer = await host.connect(id, true, asking);
    const now = heard(id, answer);
    if (!newest()) return;
    set(id, now);
    // Not saved, or not kept as it was chosen, the connection or the vendor line: the app's leave opens again and shows what is.
    if (unkept(answer) || !now.connected || now.asking !== asking) refused(id);
  };
  const disconnect = async (id) => {
    const newest = begin(id);
    choose(null);
    set(id, { connected: false, asking: false });
    const answer = await host.connect(id, false, false);
    const now = heard(id, answer);
    if (!newest()) return;
    set(id, now);
    if (unkept(answer) || now.connected) refused(id);
  };
  const place = async (id, on, asking) => {
    const newest = begin(id);
    set(id, { connected: on, asking });
    if (on) struck(id);
    const now = heard(id, await host.connect(id, on, asking));
    if (!newest()) return;
    set(id, now);
    if (now.connected !== on || now.asking !== asking) refused(id, true);
  };
  const allow = async (id) => {
    const newest = begin(id);
    const now = heard(id, await host.allow(id));
    // Overtaken by a newer decision, such as a disconnect: this answer is about a leave that is no longer the question.
    if (!newest()) return null;
    // The line is drawn by the leave it stands in. Only an app that turned out not to be connected is shown anew.
    const moved = get(id).connected !== now.connected;
    set(id, now);
    if (moved) refused(id);
    return now.asking;
  };
  return {
    /** Connect an app, and let it ask its vendor too when `asking` was switched on. */
    connect: (id, asking) => track(connect(id, asking)),
    disconnect: (id) => track(disconnect(id)),
    /** Switch one of the apps that stand under a connected name, while their leave stays open. */
    place: (id, on, asking) => track(place(id, on, asking)),
    /** Let a connected app ask its vendor. Answers whether the window kept it, or null when a newer decision overtook the question. */
    allow: (id) => track(allow(id)),
    /** Resolves once every decision, and whatever followed from it, has been answered. */
    idle,
  };
}

/**
 * Bring the names to the page. `host` asks the window: `connect(id, on, asking)` and `allow(id)` answer what it
 * keeps now, or false when it gave no answer. `changed()` is called after every change, and `chose(app, y, name)`
 * when a name was pressed (it stands `y` px down the list, and `name` is its key, with the app whose switch has the
 * focus if one has) or, with null, when none is chosen. Apps that stand under one name have one key: `app` then has
 * them all in `places`, and is connected as soon as one of them is. `still()` says whether nothing is to move.
 */
export function mountWho(root, given, { text, host, changed, chose, still }) {
  let [apps, chosen] = [given, null];
  // The apps under one name that were last asked to be connected, for a leave that comes back because one could not be.
  let tried = [];
  const press = (id) => {
    tried = [];
    choose(chosen === id ? null : id);
  };
  const named = () => apps.filter((app) => !app.within);
  const keys = new Map(named().map((app, index) => [app.id, key(app, index, press)]));
  const at = (id) => apps.findIndex((app) => app.id === id);
  const home = (id) => apps[at(id)].within ?? id;
  const draw = () => named().forEach((app) => {
    const [mine, family] = [keys.get(app.id), inFamily(apps, app.id)];
    const on = anyConnected(family);
    mine.classList.toggle('on', on);
    mine.classList.toggle('chosen', app.id === chosen);
    flag(mine, 'aria-expanded', app.id === chosen);
    mark(mine, 'aria-label', text.state(family.length > 1 ? app.label : app.name, on));
  });
  const set = (id, fields) => {
    apps = withApp(apps, id, fields);
    draw();
    changed();
  };
  function choose(id, held = null, quiet = false) {
    chosen = id;
    draw();
    if (id === null) return chose(null);
    const family = inFamily(apps, id);
    return chose(family.length > 1 ? { ...apps[at(id)], places: family.map((app) => ({ ...app, tried: tried.includes(app.id) })) } : apps[at(id)], keys.get(id).offsetTop, keys.get(id), held, quiet);
  }
  const struck = (id) => replay(keys.get(home(id)), 'struck');
  mark(root, 'aria-label', text.apps);
  root.append(...keys.values());
  draw();
  const acts = deciding({ host, set, choose, struck, get: (id) => apps[at(id)], refused: (id, held) => choose(home(id), held ? id : null) });
  return {
    ...acts,
    /** Which apps under one name are asked to be connected now: these alone are chosen if their leave comes back. */
    trying: (ids) => { tried = ids; },
    /** The names are said, one after another. Resolves when it is the turn of what stands under them. */
    arrive: () => new Promise((resolve) => {
      const turn = (index) => (still() ? 0 : FIRST + index * BETWEEN);
      named().forEach((app, index) => setTimeout(() => speak(keys.get(app.id), app.label, still), turn(index)));
      setTimeout(resolve, turn(named().length));
    }),
    any: () => anyConnected(apps),
    choose,
    /** Where nothing is connected yet the first app's leave opens by itself. It takes no focus: nobody connects by a key meant for the poem. */
    suggest: () => { if (chosen === null && named().length && !anyConnected(apps)) choose(named()[0].id, null, true); },
    holds: (node) => root.contains(node),
  };
}
