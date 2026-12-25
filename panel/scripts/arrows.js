// The keys that lead about in a control made of several parts, such as the app bar: the whole of it is one stop of Tab, and
// from the part that has the focus the arrow keys, Home and End lead to the others. For the pointer nothing is different.

/**
 * The place a key leads to from the place `at` among `count` parts, or null where it is not one of theirs. `back` and `on` are
 * the arrow keys that go a step back and a step on; past the ends they go `round`, or else stay there.
 */
export function leadsTo(event, at, count, { back, on, round = false }) {
  // Held with one of these a key belongs to the system or to the window.
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  if (event.key === 'Home') return 0;
  if (event.key === 'End') return count - 1;
  const step = Number(on.includes(event.key)) - Number(back.includes(event.key));
  if (step === 0) return null;
  return round ? (at + step + count) % count : Math.min(count - 1, Math.max(0, at + step));
}

/**
 * Let a press of the pointer find `node`, a button with a `tabindex`, as it finds any other button. WebKit gives the focus at a
 * press only to a button with a `tabindex`, and a line in setup stays lit for as long as the focus is in it. So for the moment
 * of the press there is none, and each engine does with the focus what it does with every button.
 */
export function plainToPointer(node) {
  node.addEventListener('mousedown', () => {
    const stop = node.getAttribute('tabindex');
    node.removeAttribute('tabindex');
    // The focus is given in the same turn as the press. What was drawn anew meanwhile stands.
    setTimeout(() => { if (node.getAttribute('tabindex') === null) node.setAttribute('tabindex', stop); });
  });
}
