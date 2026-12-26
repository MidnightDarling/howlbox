// The small controls of the setup view: a choice among a few, an on-off switch, a level.

import { leadsTo, plainToPointer } from '../arrows.js';
import { el, flag, mark, say } from '../dom.js';

const WAYS = { back: ['ArrowLeft', 'ArrowUp'], on: ['ArrowRight', 'ArrowDown'], round: true };

/**
 * A choice among a few: a fine line slides to the chosen one and closes round it. `values` are the choices in
 * order and `onPick(value)` is called with the one picked.
 */
export function segment(values, onPick) {
  const key = el('span', { class: 'seg-key', 'aria-hidden': 'true' });
  const options = values.map((value) => el('button', { type: 'button', class: 'seg-opt', role: 'radio', on: { click: () => onPick(value) } }));
  options.forEach(plainToPointer);
  const node = el('div', { class: 'seg', role: 'radiogroup' }, key, ...options);
  node.style.setProperty('--n', values.length);
  let place = null;
  // As among the radio buttons of any window, a key that leads to a choice makes it.
  node.addEventListener('keydown', (event) => {
    const next = leadsTo(event, options.indexOf(event.target), options.length, WAYS);
    if (next === null) return;
    event.preventDefault();
    if (next !== place) onPick(values[next]);
    options[next].focus();
  });
  /** `names` maps each value to the word shown for it. */
  const update = (chosen, names, label) => {
    const at = Math.max(0, values.indexOf(chosen));
    if (place !== null && place !== at) {
      node.classList.toggle('to-r', at > place);
      node.classList.toggle('to-l', at < place);
    }
    place = at;
    node.style.setProperty('--at', at);
    mark(node, 'aria-label', label);
    options.forEach((option, index) => {
      option.classList.toggle('on', index === at);
      flag(option, 'aria-checked', index === at);
      // The group is one stop of Tab, at the chosen one.
      mark(option, 'tabindex', index === at ? '0' : '-1');
      say(option, names[values[index]]);
    });
  };
  return { node, update };
}

/** An on-off switch. `onFlip()` is called when it is pressed. */
export function toggle(onFlip) {
  const node = el('button', { type: 'button', class: 'sw', role: 'switch', on: { click: onFlip } }, el('span', { class: 'knob' }));
  const update = (on, label) => {
    node.classList.toggle('on', on);
    flag(node, 'aria-checked', on);
    mark(node, 'aria-label', label);
  };
  return { node, update };
}

/** A level from `lowest` to `highest`, in percent, set by dragging or with the arrow keys, Page Up and Page Down, Home and End. `onSet(level)` is called as it moves. */
export function level(onSet, [lowest, highest] = [1, 100]) {
  const node = el('div', { class: 'track', role: 'slider', tabindex: '0', 'aria-valuemin': lowest, 'aria-valuemax': highest },
    el('span', { class: 'track-well' }), el('span', { class: 'track-fill' }), el('span', { class: 'track-knob' }));
  // An arrow key moves it by a twentieth of the way, Page Up and Page Down by a fifth.
  const [nudge, stride] = [20, 5].map((part) => Math.max(1, Math.round((highest - lowest) / part)));
  let current = lowest;
  const clamp = (value) => Math.min(highest, Math.max(lowest, Math.round(value)));
  const fromPointer = (event) => {
    const box = node.getBoundingClientRect();
    onSet(clamp(((event.clientX - box.left) / box.width) * highest));
  };
  node.addEventListener('pointerdown', (event) => {
    node.setPointerCapture(event.pointerId);
    fromPointer(event);
  });
  node.addEventListener('pointermove', (event) => {
    if (node.hasPointerCapture(event.pointerId)) fromPointer(event);
  });
  node.addEventListener('keydown', (event) => {
    const step = { ArrowRight: nudge, ArrowUp: nudge, ArrowLeft: -nudge, ArrowDown: -nudge, PageUp: stride, PageDown: -stride, Home: -Infinity, End: Infinity }[event.key];
    if (!step) return;
    event.preventDefault();
    onSet(clamp(current + step));
  });
  const update = (value, enabled, label) => {
    current = clamp(value);
    node.style.setProperty('--v', current / highest);
    node.classList.toggle('muted', !enabled);
    mark(node, 'tabindex', enabled ? '0' : '-1');
    mark(node, 'aria-valuenow', current);
    mark(node, 'aria-label', label);
  };
  return { node, update };
}

/** A label that explains itself under the pointer, where there is something to explain. */
export function explained() {
  const label = el('span');
  // These lines sit near the top of the view, so their explanations open downward.
  const tip = el('span', { class: 'tt under' });
  const node = el('span', { class: 'tip line-label' }, label, tip);
  return { node, update: (text, explanation = '') => { say(label, text); say(tip, explanation); tip.hidden = !explanation; } };
}
