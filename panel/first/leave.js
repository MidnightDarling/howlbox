// The leave to read one app: a sheet beside the name that was pressed. Every thing connecting would read is on
// a line of its own, and one key connects. What uses the network is a line that is off until the user
// switches it on.

import { el, flag, picture, say } from '../scripts/dom.js';
import { familyLeave } from './family.js';
import { asksLine, pressed } from './order.js';

const CHECK = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 14 14"><path d="M3 7.4l2.7 2.7L11 4.6" fill="none" stroke="#0b0b0b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** How far above the pressed name the sheet begins, in px. */
const ABOVE = 16;

/** One line: a check, what is read, and, where there is a `tip`, a few words under the pointer. `flip` makes the check a switch. */
function line(what, tip, on, flip) {
  const check = flip
    ? el('button', { type: 'button', class: 'ck', role: 'switch', 'aria-label': what, on: { click: () => flip(check) } }, picture(CHECK))
    : el('span', { class: 'ck', 'aria-hidden': 'true' }, picture(CHECK));
  check.classList.toggle('on', on);
  if (flip) flag(check, 'aria-checked', on);
  return el('div', { class: 'well line' }, el('span', { class: 'tip leave-what' }, check, el('span', { text: what }), ...(tip ? [el('span', { class: 'tt', text: tip })] : [])));
}

/** Show a check as its line stands: on or off, and no longer a switch once it is settled. */
function paint(check, state) {
  check.classList.toggle('on', state.on);
  flag(check, 'aria-checked', state.on);
  check.disabled = state.settled;
}

/**
 * The lines for an app's usage, where it has any. Answers the lines (`rows`), whether asking is chosen, `joined(on)`, which
 * says that the app was connected or disconnected meanwhile, and `settle(on)`, which shows the vendor line as the window keeps it. `answered(id, kept)` is called when the
 * window answered a switch whose sheet is no longer the one on the page. `allow(id)` answers null when a newer
 * decision for the app overtook the switch: such an answer changes nothing here, on this sheet or on a later one.
 */
function usageLines(app, text, allow, answered) {
  let [state, connected] = [asksLine(app), app.connected];
  const joined = (on) => { connected = on; };
  // What is read where the usual words do not say it: of Grok, the records of Grok Bot, and nothing said in a terminal; of
  // Claude, the steps on the way to a reply as well; of Muse, the main chat, which is all its app keeps here.
  const read = { ...text, ...text.read[app.id] };
  const rows = [];
  if (app.usage === 'here' || app.usage === 'both') rows.push(line(read.usageHere, null, true, null));
  if (app.usage === 'asks' || app.usage === 'both') {
    // On a connected app a press allows at once, and what was allowed stays shown as allowed: that leave ends
    // only when the app is disconnected. If the window could not keep it, the line is off again.
    const flip = async (check) => {
      const next = pressed(state, connected);
      if (next === state) return;
      state = next;
      paint(check, state);
      if (!state.settled) return;
      const kept = await allow(app.id);
      // Leave given to a connection that has ended since must not show, or be sent, with the next one.
      if (kept === null) return;
      if (!kept) {
        state = { on: false, settled: false };
        paint(check, state);
      }
      // The sheet was put away and opened again meanwhile: the line that stands there now shows what was kept.
      if (!check.isConnected) answered(app.id, kept);
    };
    // Hermes has no usage of its own. Its line says whose is asked for; that of Muse, that the user signs in for it.
    const asks = text.usagePlans[app.id] ?? { line: text.usageAsks };
    const row = line(asks.line, asks.tip, state.on, flip);
    const check = row.querySelector('.ck');
    paint(check, state);
    rows.push(row);
    return { rows, joined, asking: () => state.on, settle: (on) => { state = { on, settled: on }; paint(check, state); } };
  }
  return { rows, joined, asking: () => false, settle: () => {} };
}

/** What the leave of one app holds: its lines, its `key`, and `settle` for its vendor line. */
function leaveOf(app, usage, { text, connect, disconnect }) {
  const read = { ...text, ...text.read[app.id] };
  const key = app.connected
    ? el('button', { type: 'button', class: 'tl', text: text.disconnect, on: { click: () => disconnect(app.id) } })
    : el('button', { type: 'button', class: 'leave-go', text: text.connect, on: { click: () => connect(app.id, usage.asking()) } });
  return { rows: [line(read.replies, null, true, null), ...usage.rows], key, settle: usage.settle, begin: () => key };
}

/**
 * Bring the leave to the page. `connect(id, asking)`, `disconnect(id)`, `allow(id)` and, for one of several apps under a
 * name, `place(id, on, asking)` carry out what the user decides there; `allow` answers whether the window kept it, or null for a switch that was overtaken. `show(app, y, from)` opens it beside a name that stands `y` px down the list, and keeps it
 * inside `within`, the part of the page the list stands in; `hide()` puts it away, and the focus it held goes
 * back to `from`, the name it was opened from. `held` is the app whose switch the focus goes to instead of the key.
 */
export function mountLeave(root, within, { text, connect, disconnect, allow, place, trying }) {
  const name = el('p', { class: 'leave-name' });
  const body = el('div', { class: 'leave-lines' });
  const foot = el('div', { class: 'leave-foot' });
  root.append(name, body, foot);
  let [opener, open] = [null, null];
  return {
    show(app, y, from, held = null) {
      opener = from ?? null;
      const usage = usageLines(app, text, allow, (id, kept) => { if (open?.id === id) open.settle(kept); });
      // Beside the name, and never below the plate's lower edge: a tall sheet reaches up over the poem.
      const moved = () => root.style.setProperty('--top', `${Math.min(y - ABOVE, within.clientHeight - root.offsetHeight)}px`);
      const acts = { text, connect, disconnect, place, moved, trying };
      const { rows, key, settle, begin } = app.places ? familyLeave(app, usage, CHECK, acts) : leaveOf(app, usage, acts);
      open = { id: app.id, settle };
      say(name, app.label);
      body.replaceChildren(...rows);
      foot.replaceChildren(key);
      root.hidden = false;
      moved();
      begin(held).focus({ preventScroll: true });
    },
    hide() {
      const held = root.contains(document.activeElement);
      open = null;
      root.hidden = true;
      if (held) opener?.focus({ preventScroll: true });
    },
    holds: (node) => root.contains(node),
  };
}
