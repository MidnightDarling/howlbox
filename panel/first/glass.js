// The glass of an app's leave, and the light on it. A drop of glass comes out of the name that was pressed, with three
// bars such as the name's letters are made of; it opens into the sheet, and the bars stretch into the hairlines between
// its lines. Then the light goes down the lines once, as it does in the poem: it is on what is being said. From there it
// follows the pointer. When an app is connected the sheet gathers into the drop again and carries its light, in the
// app's own colour, back into the name. Nothing is drawn once everything has come to rest. The behaviour follows a
// reference design, "Glass Menu"; the drop, the bars and where the light goes are our own.

import { el } from '../scripts/dom.js';

/** Seconds the sheet takes to open and to gather again. */
const [OPENS, SHUTS] = [.9, .62];
/** Over which part of that the glass grows; when the first line rises, the step from line to line, and how long one takes. */
const GROWN = .7;
const [RISES, STAGGER, RISING] = [.46, .06, .3];
/** The part after which the light is there, and how long the light stays on a line as it goes down them, in seconds. */
const COMES = .8;
const DWELL = .4;
/** The drop, in px: its width, its height, and how far beside the name it begins; and its bars: how long, thick and far apart. */
const DROP = { wide: 38, tall: 30, beside: 10 };
const BAR = { long: 18, thick: 2.6, apart: 7 };
/** The sheet's corner; how near a line the light has to be to light it. */
const CORNER = 24;
const NEAR = 40;
/** The longest step taken at once, in seconds: a page that was away does not jump. */
const STEP = .05;

const clamp = (value) => Math.max(0, Math.min(1, value));
const lerp = (from, to, share) => from + (to - from) * share;
/** Sets out softly and comes to rest softly. */
export const soft = (share) => (share < .5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2);

/** One step of a damped spring from `{ x, v }` towards `target`. */
export function pull({ x, v }, target, dt, k = 150, c = 23) {
  const speed = v + (k * (target - x) - c * v) * dt;
  return { x: x + speed * dt, v: speed };
}

/** How far the line in place `index` has risen when the sheet is `opened`; with the key under them, every one is there at the end. */
export const risen = (opened, index) => soft(clamp((opened - Math.min(RISES + index * STAGGER, 1 - RISING)) / RISING));

/** Where the glass is when the sheet is `opened`: between the drop beside the name and the whole sheet. `from` is the drop's left edge and its middle. */
export function shape(opened, from, whole) {
  const share = soft(clamp(opened / GROWN));
  return {
    share,
    x: lerp(from.x, 0, share),
    y: lerp(from.y - DROP.tall / 2, 0, share),
    wide: lerp(DROP.wide, whole.wide, share),
    tall: lerp(DROP.tall, whole.tall, share),
    round: lerp(DROP.tall / 2, CORNER, share),
  };
}

/** Which line the light is on, `since` seconds after it came: down all of them, one after another, and back to the first. */
export const reading = (since, count) => (since < count * DWELL ? Math.floor(since / DWELL) : 0);

/** The parts of the glass, all under the lines: the halo, the body, its bars, and the thread of light at its edge. */
function parts(root) {
  const made = (name) => el('span', { class: `glass-${name}`, 'aria-hidden': 'true' });
  const [halo, body, filament] = ['halo', 'body', 'filament'].map(made);
  const bars = [made('bar'), made('bar'), made('bar')];
  root.prepend(halo, body, ...bars, filament);
  return { halo, body, bars, filament };
}

/** Write a style only where it has changed. */
function writer() {
  const last = new Map();
  return (node, name, value) => {
    const mine = last.get(node) ?? new Map();
    if (mine.get(name) === value) return;
    last.set(node, mine.set(name, value));
    node.style.setProperty(name, value);
  };
}
const px = (value) => `${value.toFixed(2)}px`;

/** Draw the glass and its bars. `rows` are the lines on it, as `measure` found them. */
function drawGlass(put, { halo, body, bars }, { state, from, whole, rows }) {
  const at = shape(state.opened, from, whole);
  const there = clamp(state.opened / .12);
  put(body, 'transform', `translate(${px(at.x)}, ${px(at.y)})`);
  put(body, 'width', px(at.wide));
  put(body, 'height', px(at.tall));
  put(body, 'border-radius', px(at.round));
  put(body, 'opacity', there.toFixed(3));
  put(body, '--px', px(state.spot.x.x - at.x));
  put(body, '--py', px(state.spot.y.x - at.y));
  put(halo, 'transform', `translate(${px(at.x + at.wide / 2)}, ${px(at.y + at.tall / 2)}) scale(${lerp(.3, 1, at.share).toFixed(3)})`);
  put(halo, 'opacity', (state.glow * there).toFixed(3));
  bars.forEach((bar, index) => {
    const seam = rows[index + 1];
    // A bar with no two lines to part goes out as the sheet opens.
    const y = lerp(from.y + (index - 1) * BAR.apart, seam ? seam.top : whole.tall - 18, at.share);
    const long = lerp(BAR.long, whole.wide - 40, at.share);
    put(bar, 'transform', `translate(${px(at.x + (at.wide - long) / 2)}, ${px(y)})`);
    put(bar, 'width', px(long));
    put(bar, 'height', px(lerp(BAR.thick, 1, at.share)));
    put(bar, 'opacity', (there * (seam ? lerp(.9, .12, at.share) : .9 * (1 - at.share) ** 4)).toFixed(3));
  });
}

/** Draw the light: the thread at the glass's edge, and every line as bright as the light is near. */
function drawLight(put, { filament }, { state, rows, foot }) {
  const { beam, head, glow } = state;
  const there = clamp(beam.x);
  put(filament, 'transform', `translateY(${px(head.x)}) scaleY(${(1 + Math.min(.5, Math.abs(head.v) * .001)).toFixed(3)})`);
  put(filament, 'opacity', (glow * there).toFixed(3));
  rows.forEach((row, index) => {
    const up = risen(state.opened, index);
    put(row.node, '--in', up.toFixed(3));
    put(row.node, '--near', (clamp(1 - Math.abs(head.x - row.middle) / NEAR) * there).toFixed(3));
    row.node.toggleAttribute('data-in', up > .99);
  });
  put(foot, '--in', risen(state.opened, rows.length).toFixed(3));
  put(foot, '--glow', glow.toFixed(3));
}

/** Where everything on the glass is on its way to: the middle of the line the light goes to, the sheet's height, and the spot where the rim shines. */
function goals(state, { open, whole, rows, aim, from }) {
  const line = rows[aim.line ?? reading(state.since, rows.length)] ?? rows[0];
  const head = line?.middle ?? 0;
  return { head, tall: whole.tall, spot: aim.at ?? (open ? { x: 0, y: head } : from) };
}

/** The state of the glass `dt` seconds on. `aim` says which line the light goes to, where the pointer is, if it is on the sheet, and whether the light is carried. */
export function step(state, dt, about) {
  const { open, aim } = about;
  const opened = clamp(state.opened + (open ? dt / OPENS : -dt / SHUTS));
  const lit = open && opened > COMES;
  const since = lit ? state.since + dt : 0;
  const goal = goals({ since }, about);
  const beam = lit ? pull(state.beam, 1, dt, 90, 18) : { x: Math.min(state.beam.x, soft(clamp((opened - .72) / .24))), v: 0 };
  // The light is not seen to come from anywhere: it goes on at the first line.
  const head = beam.x < .02 ? { x: goal.head, v: 0 } : pull(state.head, goal.head, dt);
  const glow = state.glow + ((open ? 1 : aim.carries ? .9 : 0) - state.glow) * Math.min(1, dt * (open ? 2.6 : 7));
  return {
    opened, since, beam, head, glow,
    tall: pull(state.tall, goal.tall, dt),
    spot: { x: pull(state.spot.x, goal.spot.x, dt, 110, 20), y: pull(state.spot.y, goal.spot.y, dt, 110, 20) },
  };
}

/** Whether nothing moves any more: all is where it was going, and slow. */
export function resting(state, about) {
  if (!about.open) return state.opened === 0;
  const goal = goals(state, about);
  const there = ({ x, v }, target, near) => Math.abs(x - target) < near && Math.abs(v) < 1;
  const read = about.aim.line !== null || state.since > about.rows.length * DWELL;
  return state.opened === 1 && read && state.glow > .995 && there(state.beam, 1, .005) && there(state.head, goal.head, .1)
    && there(state.tall, goal.tall, .1) && there(state.spot.x, goal.spot.x, .5) && there(state.spot.y, goal.spot.y, .5);
}

/** The glass before it has come out of a name. */
export const START = { opened: 0, since: 0, glow: 0, beam: { x: 0, v: 0 }, head: { x: 0, v: 0 }, tall: { x: 0, v: 0 }, spot: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } } };

/** The lines that are on the sheet now, and where. */
const measure = (root) => [...root.querySelectorAll('.leave-lines .line')].filter((node) => !node.hidden).map((node) => {
  // Measured on the sheet, not within the list of lines.
  const top = node.offsetTop + (node.offsetParent === root ? 0 : node.offsetParent?.offsetTop ?? 0);
  return { node, top, middle: top + node.offsetHeight / 2 };
});

/**
 * Give the sheet `root` its glass. `open(name)` has it come out of the name's end; `moved()` is called when lines came or
 * went; `shut(carries)` gathers it into the name again, with its light if it `carries` it there, and then hides it. `off()`
 * takes the glass away at once and leaves the plain sheet, open or hidden as it was; `open` brings the glass back.
 */
export function mountGlass(root) {
  const made = parts(root);
  const put = writer();
  let [state, open, running, last, aim, there] = [START, false, false, 0, { line: null, at: null, carries: false }, false];
  let [from, whole, rows] = [{ x: 0, y: 0 }, { wide: 0, tall: 0 }, []];
  const stand = (on) => {
    there = on;
    root.classList.toggle('live', on);
    for (const part of [made.halo, made.body, ...made.bars, made.filament]) part.hidden = !on;
  };
  stand(true);

  function frame(now) {
    if (!there) {
      running = false;
      return;
    }
    const dt = Math.min(STEP, (now - (last || now)) / 1000);
    last = now;
    const about = { open, whole, rows, aim, from };
    state = step(state, dt, about);
    drawGlass(put, made, { state, from, whole: { wide: whole.wide, tall: state.tall.x }, rows });
    drawLight(put, made, { state, rows, foot: root.querySelector('.leave-foot') });
    running = !resting(state, about);
    if (running) requestAnimationFrame(frame);
    else if (!open) root.hidden = true;
  }
  const wake = () => {
    if (running) return;
    [running, last] = [true, 0];
    requestAnimationFrame(frame);
  };
  const look = () => {
    rows = measure(root);
    whole = { wide: root.offsetWidth, tall: root.offsetHeight };
    // A light that was put on a line that is gone goes down the lines again.
    if (aim.line !== null && !rows[aim.line]) aim = { ...aim, line: null };
  };
  /** The light goes to the line `node` is in; anywhere else on the sheet it stays where it is. */
  const point = (node, at) => {
    if (!open || !there) return;
    const line = rows.findIndex((row) => row.node.contains(node));
    aim = { ...aim, at, line: line < 0 ? aim.line : line };
    wake();
  };
  root.addEventListener('pointermove', (event) => {
    const box = root.getBoundingClientRect();
    point(event.target, { x: event.clientX - box.left, y: event.clientY - box.top });
  });
  root.addEventListener('pointerleave', () => { aim = { ...aim, at: null }; if (there) wake(); });
  root.addEventListener('focusin', (event) => point(event.target, aim.at));
  return {
    open(name) {
      if (!there) stand(true);
      const fresh = state.opened === 0;
      [open, root.inert, aim] = [true, false, { line: null, at: null, carries: false }];
      // From one name to the next the glass glides; the first time it is where it comes out. Said before anything is
      // measured, or the page would already have put it there.
      root.classList.toggle('glides', !fresh);
      look();
      // Gliding, it is not yet where it is going to be: that is what its style says.
      if (name) from = { x: name.offsetWidth - root.offsetLeft + DROP.beside, y: name.offsetTop + name.offsetHeight / 2 - parseFloat(root.style.getPropertyValue('--top')) };
      if (fresh) state = { ...START, tall: { x: whole.tall, v: 0 }, head: { x: rows[0]?.middle ?? 0, v: 0 }, spot: { x: { x: from.x, v: 0 }, y: { x: from.y, v: 0 } } };
      else state = { ...state, opened: Math.min(state.opened, RISES), since: 0 };
      wake();
    },
    moved() {
      look();
      if (open) wake();
    },
    shut(carries) {
      [open, root.inert, aim] = [false, true, { line: null, at: null, carries }];
      if (state.opened === 0) root.hidden = true;
      else wake();
    },
    off() {
      stand(false);
      root.classList.remove('glides');
      if (!open) root.hidden = true;
      [state, open, root.inert] = [START, false, false];
    },
  };
}

/** The same sheet where nothing is to move: it is there, and then it is not. */
export const plainGlass = (root) => ({ open: () => {}, moved: () => {}, shut: () => { root.hidden = true; } });

/**
 * The sheet as the system's setting has it: glass, or the plain sheet while `still()` says that nothing is to move. An open
 * sheet of glass becomes the plain one as soon as `onStill` tells of it; a plain one stays as it is until the next is opened.
 */
export const glassThat = (still, onStill, { glass = mountGlass, plain = plainGlass } = {}) => (root) => {
  const simple = plain(root);
  let made = still() ? null : glass(root);
  let now = made ?? simple;
  const calm = () => {
    if (now === simple) return;
    made.off();
    now = simple;
  };
  onStill(calm);
  return {
    open(name) {
      // The setting can be read a moment before the page is told of it. The sheet is about to be seen, so it stays shown.
      if (still()) {
        calm();
        root.hidden = false;
      } else now = made ??= glass(root);
      now.open(name);
    },
    moved: () => now.moved(),
    shut: (carries) => now.shut(carries),
  };
};
