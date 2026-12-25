// Saying the poem on the page. Each line stands there first as its own shape in the field's characters, and
// becomes its words a character at a time; the page follows the line being said. Once the last line is said
// and the page has come to rest, nothing here draws any more.

import { el } from '../scripts/dom.js';
import { LETTERS, SIGNS, noise } from './field.js';
import { arrived, isApart, next, score, whole } from './pace.js';

/** Where on the page the line being said stands, from the top. */
const READ = .56;
/** How long the poem takes to leave the page, how far on the way what follows begins, and how long it takes to go dark when it is gone past, in ms. */
const GLIDE = 1150;
const HALFWAY = .3;
const DARK = 260;
/** How many characters ahead of the words are still turning, and how long each turn lasts, in ms. */
const HEAD = 3;
const TURN = 70;
/** How quickly the page catches up with the line, in ms; the longest step of time taken at once. */
const FOLLOW = 260;
const STEP = 64;

const TAGS = { title: 'h1', dedication: 'p', line: 'p', signature: 'p' };

/** The page's elements for the poem: one for each stanza, and in it one for each line. */
function build(root, parts) {
  const stanzas = [];
  const rows = parts.map((part, at) => {
    if (part.first) {
      if (at && part.kind !== parts[at - 1].kind && part.kind !== 'dedication') root.append(el('hr', { class: 'rule' }));
      stanzas.push(root.appendChild(el(TAGS[part.kind], { class: `st ${part.kind === 'line' ? '' : part.kind}`.trim() })));
    }
    const signs = part.kind === 'title' ? LETTERS : SIGNS;
    const shape = noise(part.text, 1000 + at, signs);
    const row = { said: el('span', { class: 'said' }), head: el('span', { class: 'head', 'aria-hidden': 'true' }), rest: el('span', { 'aria-hidden': 'true', text: shape }) };
    const node = stanzas.at(-1).appendChild(el('span', { class: 'ln' }, row.said, row.head, row.rest));
    return { ...row, node, signs, shape, shown: -1 };
  });
  return { stanzas, rows };
}

/** Show `count` characters of a line as said; the next few are still turning, the rest is its shape. */
function show(row, text, count, turn) {
  if (count === row.shown && (count === 0 || count >= text.length)) return row;
  const ahead = count > 0 && count < text.length ? Math.min(HEAD, text.length - count) : 0;
  row.said.textContent = text.slice(0, count);
  row.head.textContent = ahead ? noise(text.slice(count, count + ahead), turn, row.signs) : '';
  row.rest.textContent = count >= text.length ? '' : row.shape.slice(count + ahead);
  return { ...row, shown: count };
}

/**
 * The function that puts the light on a stanza: it is the one being said, those before it were said, and the
 * poem's closing stanza keeps its light.
 */
function lighter(root, stanzas, parts) {
  const closing = parts.findLast((part) => part.kind === 'line').stanza;
  let lit = -1;
  return (stanza) => {
    if (stanza === lit) return;
    for (let index = Math.max(0, lit); index <= stanza; index += 1) {
      stanzas[index].classList.toggle('now', index === stanza && stanza !== closing);
      stanzas[index].classList.toggle('kept', index === closing);
      stanzas[index].classList.toggle('past', index < stanza);
    }
    lit = stanza;
    root.classList.toggle('turn', stanza < closing && isApart(parts, stanza));
  };
}

/** How far a glide has come after `share` of its time: it sets out softly and comes to rest softly. */
export const eased = (share) => (1 - Math.cos(Math.PI * share)) / 2;

/**
 * What moves the page. `follow(node, passed)` brings it nearer to a line, `passed` ms after the last move (left out, it is
 * there at once), and answers whether there is still some way to go. `put(y)` has it there at once. `glide(y, halfway)` moves it there in one
 * go, on a clock of its own, or at once when `still()` comes to say so, calls `halfway` on the way, and resolves at rest. `titleGone` is called once, when the title has left the page at the top.
 */
function mover(scroller, title, titleGone, still) {
  let [at, gone] = [0, false];
  const put = (y) => {
    at = y;
    scroller.scrollTop = y;
    if (gone || at <= title.offsetTop + title.offsetHeight) return;
    gone = true;
    titleGone();
  };
  return {
    put,
    follow(node, passed = Infinity) {
      const most = scroller.scrollHeight - scroller.clientHeight;
      const target = Math.max(0, Math.min(most, node.offsetTop + node.offsetHeight / 2 - scroller.clientHeight * READ));
      put(at + (target - at) * (1 - Math.exp(-passed / FOLLOW)));
      return Math.abs(target - at) > .5;
    },
    glide: (y, halfway) => new Promise((resolve) => {
      const [way, begun] = [y - at, performance.now()];
      let called = false;
      const step = (now) => {
        const share = still() ? 1 : Math.min(1, Math.max(0, now - begun) / GLIDE);
        if (share >= HALFWAY && !called) {
          called = true;
          halfway();
        }
        if (share < 1 && Math.abs(way) >= 1) {
          // Moved as one sheet of paper, and as a picture: scrolling goes by whole points in some web engines, and would tremble.
          for (const leaf of scroller.children) leaf.style.transform = `translateY(${-way * eased(share)}px)`;
          requestAnimationFrame(step);
          return;
        }
        for (const leaf of scroller.children) leaf.style.transform = '';
        put(y);
        resolve();
      };
      step(begun);
    }),
  };
}

/** The function that draws every line as far as it has been said at `clock`, and answers the line being said. */
function painter(built, parts, times, light) {
  let rows = built.rows;
  let first = 0;
  return (clock, now) => {
    const turn = Math.floor(now / TURN);
    let started = -1;
    rows = rows.map((row, index) => {
      if (index < first || times[index].at > clock) return row;
      started = index;
      return show(row, parts[index].text, arrived(parts[index].text, times[index], clock), turn);
    });
    while (first < rows.length && rows[first].shown >= parts[first].text.length) first += 1;
    if (started >= 0) light(parts[started].stanza);
    return rows[Math.max(started, first - 1, 0)].node;
  };
}

/**
 * Bring the poem to the page. `scroller` is the part of the page it moves in, `root` holds its lines.
 * `titleGone` is called once, when the poem's title has left the page at the top; `after()` is where what comes after
 * the poem begins, in px down the page; `still()` whether nothing is to move.
 */
export function mountPoem(scroller, root, parts, { titleGone, after, still = () => false }) {
  const built = build(root, parts);
  const times = score(parts);
  const end = whole(times);
  const paint = painter(built, parts, times, lighter(root, built.stanzas, parts));
  const page = mover(scroller, built.stanzas[0], titleGone, still);
  // `placed` once the page no longer goes by the line being said, `laid` once the poem is there to be read and not said.
  let [clock, last, running, passing, placed, laid, said] = [0, 0, false, false, false, false, null];
  const rested = new Promise((resolve) => { said = resolve; });

  function frame(now) {
    if (laid) {
      running = false;
      return;
    }
    const passed = Math.min(STEP, now - (last || now));
    last = now;
    clock = Math.min(end, clock + passed);
    const node = paint(clock, now);
    const moving = !placed && page.follow(node, passed);
    if (clock >= end) said();
    if (clock < end || moving) requestAnimationFrame(frame);
    else running = false;
  }
  function run() {
    if (running) return;
    [running, last] = [true, 0];
    requestAnimationFrame(frame);
  }
  return {
    rested,
    /** Start saying the poem. */
    recite: run,
    /** The whole poem at once, to be read at leisure: for when nothing is to move. It is there from its top or, where it was
     * being said, from the line it had come to. It has been read when the reader has scrolled past it, or gone past it with
     * `finish`. Answers false, and changes nothing, once all of it was said or it was gone past. */
    lay() {
      if (passing || clock >= end) return false;
      paint(end, 0);
      [clock, placed, laid] = [end, true, true];
      if (!running) page.put(0);
      const past = () => { if (scroller.scrollTop > after() - scroller.clientHeight / 2) said(); };
      scroller.addEventListener('scroll', past, { passive: true });
      this.finish = said;
      return true;
    },
    /** Whether the poem is there to be read and not said. */
    laid: () => laid,
    /** Whether everything has been said. */
    over: () => clock >= end,
    /** Finish the stanza being said and start the next one. */
    advance() { clock = Math.max(clock, next(parts, times, clock)); },
    /** Go past the poem: it goes dark, and comes back with everything said, at its signature. None of it rushes by. */
    finish() {
      if (passing || clock >= end) return;
      passing = true;
      root.classList.add('passing');
      setTimeout(() => {
        [clock, placed] = [end, true];
        page.follow(built.rows.at(-1).node);
        root.classList.remove('passing');
        run();
      }, DARK);
    },
    /** The poem leaves the page at the top and what comes after it follows on; `halfway` is called on the way. Resolves when nothing moves any more. */
    leave(halfway) {
      placed = true;
      root.classList.add('done');
      return page.glide(after(), halfway);
    },
    /** The same at once, for when nothing is to move. */
    gone() {
      placed = true;
      page.put(after());
    },
  };
}
