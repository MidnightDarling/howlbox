// The sound of the howl, in the characters of the panel's field. It leaves the figure as rings, and a character is there
// only while a ring passes over it: before and after, the ground is black.

import { SIGNS } from '../../../panel/first/field.js';

/** A character of the field, in px: its width and its line. */
const CELL = [9, 18];
/** The rings: how far each is behind the first, in seconds, and how strong it is. */
const RINGS = [[0, 1], [.6, .55]];
/** How fast a ring grows, in px a second, how large it is at first, how deep it is, and how far it is heard. */
const [SPEED, FIRST, DEPTH, REACH] = [260, 62, 42, 760];
/** The brightest a character gets, and how many times a second it turns into another. */
const [FAINT, TURNS] = [.3, 6];
/** How long the sound is on its way, in seconds. */
export const LASTS = (REACH - FIRST) / SPEED + RINGS.at(-1)[0];

/** A fixed number in [0, 1) for three whole numbers, so that the sound is the same every time. */
function hash(a, b, c) {
  let mixed = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 2 ** 32;
}

/** How loud it is at a place `away` px from the figure, from 0 to 1. A ring has a sharp front and a long back. */
export function loudness(away, time) {
  return RINGS.reduce((loudest, [behind, strength]) => {
    const front = FIRST + (time - behind) * SPEED;
    const depth = front - away;
    if (time < behind || depth < 0 || depth > DEPTH * 2) return loudest;
    const shape = Math.min(1, depth / 9) * (1 - depth / (DEPTH * 2)) ** 1.6;
    return Math.max(loudest, strength * shape * Math.max(0, 1 - away / REACH) ** .5);
  }, 0);
}

/** Draw the characters that sound at `time`, from the middle of `from`, and none where `quiet` says that something stands. */
export function sound(pen, time, { size: [wide, tall], from: [x, y], ink, quiet }) {
  pen.font = "15px 'JetBrains Mono'";
  pen.textBaseline = 'middle';
  for (let row = 0; row * CELL[1] < tall; row += 1) {
    for (let column = 0; column * CELL[0] < wide; column += 1) {
      const [left, middle] = [column * CELL[0], (row + .5) * CELL[1]];
      const away = Math.hypot(left + CELL[0] / 2 - x, middle - y);
      // Not every character answers alike: that is what keeps a ring from looking drawn with a compass.
      const light = loudness(away + 26 * (hash(column, row, 0) - .5), time) * (.45 + .55 * hash(column, row, 1));
      if (light < .03 || quiet(left + CELL[0] / 2, middle)) continue;
      const turn = Math.floor(time * TURNS + hash(column, row, 2));
      pen.fillStyle = `rgb(${ink} / ${(light * FAINT).toFixed(3)})`;
      pen.fillText(SIGNS[Math.floor(hash(column, row, turn + 3) * SIGNS.length)], left, middle);
    }
  }
}
