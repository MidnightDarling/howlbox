// The sound of a howl: rings of characters that go out over the whole screen from wherever it was made.

import { clamp, hash } from './ink.js';

/** A character's cell, half the depth of a ring, and how far a character may answer early or late. In px. */
const [CELL_WIDE, CELL_TALL, DEPTH, STRAY] = [10, 18, 58, 34];

export function ringsOver() {
  let rings = [];
  const loud = (ring, away, now) => {
    const age = now - ring.at;
    const depth = ring.first + age * ring.speed - away;
    if (age < 0 || depth < 0 || depth > DEPTH * 2) return 0;
    return ring.loud * Math.min(1, depth / 10) * (1 - depth / (DEPTH * 2)) ** 1.7 * clamp(1 - away / ring.reach) ** .6;
  };
  const passes = (ring, x, y, now) => {
    const front = ring.first + (now - ring.at) * ring.speed;
    const away = (x - ring.x) ** 2 + (y - ring.y) ** 2;
    return now >= ring.at && away < (front + STRAY) ** 2 && (front < DEPTH * 2 + STRAY || away > (front - DEPTH * 2 - STRAY) ** 2);
  };
  return {
    /** A howl from (x, y): two rings, the second fainter. */
    howl(x, y, now, { loud: strength = 1, speed = 520, reach = 900, first = 50 } = {}) {
      rings.push({ x, y, at: now, loud: strength, speed, reach, first }, { x, y, at: now + .3, loud: strength * .5, speed, reach, first });
    },
    /** How loud it is at a place, 0 to 1. */
    at(x, y, now) {
      let most = 0;
      for (const ring of rings) most = Math.max(most, loud(ring, Math.hypot(x - ring.x, y - ring.y), now));
      return most;
    },
    draw(ink, now) {
      rings = rings.filter((ring) => (now - ring.at) * ring.speed < ring.reach + DEPTH * 2);
      if (!rings.length) return;
      for (let row = 0; row * CELL_TALL < innerHeight; row += 1) {
        for (let column = 0; column * CELL_WIDE < innerWidth; column += 1) {
          const [x, y] = [(column + .5) * CELL_WIDE, (row + .5) * CELL_TALL];
          // Most of the screen is still. Only where a ring passes is a character looked for.
          if (!rings.some((ring) => passes(ring, x, y, now))) continue;
          const stray = STRAY * (hash(column, row) - .5);
          let light = 0;
          for (const ring of rings) light = Math.max(light, loud(ring, Math.sqrt((x - ring.x) ** 2 + (y - ring.y) ** 2) + stray, now));
          light *= .35 + .65 * hash(column, row, 1);
          if (light < .04) continue;
          const turn = Math.floor(now * 7 + hash(column, row, 2));
          ink.put(x, y, Math.floor(clamp(light * .8 + .6 * hash(column, row, turn), 0, .99) * 14), light, { lift: light, shade: .8 });
        }
      }
    },
  };
}
