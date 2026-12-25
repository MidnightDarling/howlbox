// The usage view: one card per app that has something to show.

import { arrange, el } from '../dom.js';
import { host } from '../host.js';
import { cards, outdated, withLeave, withoutLeave } from '../model/usage.js';
import { scrollBody } from './inbox.js';
import { localCard } from './local-card.js';
import { agentsCard, askCard, quotaCard } from './usage-card.js';

const INSIDES = { quota: quotaCard, local: localCard, agents: agentsCard, ask: askCard };

/** A card's outer part. Its inside is made again when the kind of card changes, as when an app is allowed. */
function cardPart(card, env) {
  const glass = el('div', { class: 'wc' });
  const node = el('div', { class: 'uitem fold-y' }, el('div', { class: 'uitem-in' }, glass));
  let kind = null;
  let inside = null;
  const update = (next) => {
    if (next.kind !== kind) {
      inside = INSIDES[next.kind](next.app.id, env);
      glass.replaceChildren(...inside.nodes);
      kind = next.kind;
    }
    node.classList.toggle('shut', !next.shown);
    node.classList.toggle('open', next.open === true);
    node.classList.toggle('hero', next.hero === true);
    node.inert = !next.shown;
    inside.update(next, env.text());
  };
  return { node, update };
}

const isShowing = (state) => state.ui.view === 'usage' && !state.ui.compact;

/** Whether somebody has just come to look at the view: from another one, by unfolding the panel, or because the panel is back in sight, when it is drawn again as it was. */
const cameToLook = (state, before) => Boolean(before) && isShowing(state) && (state === before || !isShowing(before));

/** Bring the usage view to life. Returns the function that redraws it for a state. */
export function mountUsage(root, store, now) {
  const { content } = scrollBody(root);
  content.before(el('div', { class: 'usage-top', 'aria-hidden': 'true' }));
  content.after(el('div', { class: 'usage-end', 'aria-hidden': 'true' }));
  root.append(el('div', { class: 'foot-gap', 'aria-hidden': 'true' }));
  let words = null;
  let parts = new Map();
  // The apps whose switch was pressed last without the window keeping it. Their card says so until the next press on it, or
  // until the view is left.
  let unkept = new Set();
  // The last request sent for each app. Each runs on a thread of its own in the window, so one press after another on the same
  // switch is sent only once the one before was answered: what the user said last has to stand.
  const sent = new Map();
  /** Show one app's leave as `change` makes it and `tell` the window. If the window could not take it, the switch comes back. */
  const turn = async (id, change, tell) => {
    const before = store.get();
    unkept = new Set([...unkept].filter((app) => app !== id));
    store.set((state) => change(state, id));
    const answer = (sent.get(id) ?? Promise.resolve()).then(() => tell(id));
    sent.set(id, answer);
    if ((await answer) !== false) return;
    unkept = new Set([...unkept, id]);
    store.set((state) => ({
      ...state,
      usageAllowed: { ...state.usageAllowed, [id]: before.usageAllowed[id] === true },
      usage: before.usage[id] ? { ...state.usage, [id]: before.usage[id] } : state.usage,
    }));
  };
  const env = {
    store,
    text: () => words,
    // The switch is the permission: the window is told, and from then on asks that app's vendor for its usage.
    allow: (id) => turn(id, withLeave, host.allow),
    // Pressed while it is on, it takes the permission back: the window is told, and asks that vendor no longer.
    takeBack: (id) => turn(id, withoutLeave, host.takeBack),
    unkept: (id) => unkept.has(id),
    // Ask the window to refresh from the vendor's tool; without a live window, update the made-up timestamp on the page.
    refresh: async (id) => {
      if ((await host.refresh(id)) === null) {
        store.set((state) => ({ ...state, usage: { ...state.usage, [id]: { ...state.usage[id], updatedAt: now() } } }));
      }
    },
  };
  return (state, text, before = null) => {
    words = text;
    if (!isShowing(state)) unkept = new Set();
    parts = arrange(content, parts, cards(state, now(), text), (card) => card.app.id, (card) => cardPart(card, env));
    // Without a live window there is nobody to ask, and the made-up figures stay as they are.
    if (cameToLook(state, before)) outdated(state, now()).forEach((id) => host.refresh(id));
  };
}
