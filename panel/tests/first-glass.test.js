// The glass of an app's leave on the first run: where it comes from and goes to, where its light is, and that it rests.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { START, reading, resting, risen, shape, step } from '../first/glass.js';

const from = { x: -200, y: 32 };
const whole = { wide: 296, tall: 200 };
const rows = [29, 75, 121].map((middle) => ({ middle }));
const about = (changes = {}) => ({ open: true, whole, rows, from, aim: { line: null, at: null, carries: false }, ...changes });
const fresh = { ...START, tall: { x: whole.tall, v: 0 }, head: { x: 29, v: 0 } };

/** The glass after `seconds`, in frames of a sixtieth, and what `see` made of every one of them. */
function run(state, seconds, given, see = () => {}) {
  let now = state;
  for (let at = 0; at < seconds * 60; at += 1) {
    now = step(now, 1 / 60, given);
    see(now);
  }
  return now;
}

test('the glass comes out of the name as a drop and opens into the sheet, without ever turning back', () => {
  const drop = shape(0, from, whole);
  assert.equal(drop.x, from.x);
  assert.equal(drop.y + drop.tall / 2, from.y);
  assert.equal(drop.round, drop.tall / 2, 'a drop is round');
  const sheet = shape(1, from, whole);
  assert.deepEqual([sheet.x, sheet.y, sheet.wide, sheet.tall], [0, 0, whole.wide, whole.tall]);
  const widths = Array.from({ length: 51 }, (_, at) => shape(at / 50, from, whole).wide);
  widths.forEach((wide, at) => { if (at) assert.ok(wide >= widths[at - 1]); });
});

test('the lines rise one after another, and all of them and the key are there at the end', () => {
  assert.ok(risen(.6, 0) > risen(.6, 1) && risen(.6, 1) > risen(.6, 2));
  for (let index = 0; index < 6; index += 1) assert.deepEqual([risen(0, index), risen(1, index)], [0, 1]);
});

test('the light goes down the lines once, one after another, and back to the first', () => {
  const seen = [];
  const end = run(fresh, 6, about(), (state) => { if (state.beam.x > .9) seen.push(rows.findIndex((row) => Math.abs(row.middle - state.head.x) < 6)); });
  const order = seen.filter((line, at) => line >= 0 && line !== seen.slice(0, at).findLast((one) => one >= 0));
  assert.deepEqual(order, [0, 1, 2, 1, 0], 'down, and up again past the one between');
  assert.ok(Math.abs(end.head.x - rows[0].middle) < .1);
  assert.equal(reading(1000, 3), 0);
});

test('it comes to rest, and is moved again by the pointer until the light is on the line pointed at', () => {
  const calm = run(fresh, 7, about());
  assert.equal(resting(calm, about()), true);
  const pointed = about({ aim: { line: 1, at: { x: 90, y: 75 }, carries: false } });
  assert.equal(resting(step(calm, 0, pointed), pointed), false, 'a first frame in which no time has passed is no rest');
  const there = run(calm, 3, pointed);
  assert.ok(Math.abs(there.head.x - rows[1].middle) < .1);
  assert.equal(resting(there, pointed), true);
});

test('shut, it goes back into the name within a second, and keeps its light on the way only where an app was connected', () => {
  const calm = run(fresh, 7, about());
  const half = (carries) => run(calm, .4, about({ open: false, aim: { line: null, at: null, carries } }));
  assert.ok(half(true).glow > .85 && half(false).glow < .2);
  const gone = about({ open: false });
  assert.equal(resting(run(calm, 1, gone), gone), true);
});
