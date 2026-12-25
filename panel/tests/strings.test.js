import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TONES } from '../scripts/model/tones.js';
import { DEFAULT_LANGUAGE, LANGUAGES, stringsFor } from '../scripts/strings.js';

/** The entries of a table with the kind of each, nested tables included. */
const shape = (table) => Object.entries(table).map(([key, value]) => {
  if (Array.isArray(value)) return `${key}[${value.length}]`;
  if (typeof value === 'object') return `${key}{${Object.keys(value).sort().join(',')}}`;
  return `${key}:${typeof value}/${typeof value === 'function' ? value.length : 0}`;
}).sort();

test('every language holds the same entries of the same kind', () => {
  const reference = shape(stringsFor(DEFAULT_LANGUAGE));
  for (const { code } of LANGUAGES) assert.deepEqual(shape(stringsFor(code)), reference, code);
});

test('every language names every sound', () => {
  for (const { code } of LANGUAGES) assert.deepEqual(Object.keys(stringsFor(code).tones).sort(), [...TONES].sort(), code);
});

test('an unknown language falls back to the default one', () => {
  assert.equal(stringsFor('xx'), stringsFor(DEFAULT_LANGUAGE));
});

test('the cross at the top right ends the program, and says so in the words of the key at the foot of setup', () => {
  // The window has nothing that could bring a panel back that was put away, so `put_away` quits (app.py).
  for (const { code } of LANGUAGES) {
    const text = stringsFor(code);
    assert.equal(text.putAway, text.quit, code);
    assert.ok(text.quit.toLowerCase().includes(text.putAwayTip.toLowerCase()), `${code}: ${text.putAwayTip}`);
  }
});
