// One name in the style sheets means one kind of value: a colour, or the three numbers a colour is made of.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const PANEL = new URL('../', import.meta.url);
const PAGES = ['index.html', 'first/index.html', 'hall/index.html', 'wake/index.html'];
const TRIPLE = /^\d+ \d+ \d+$/;
/** Where three numbers may stand: inside a colour that is made of them. */
const MADE = /rgba?\(\s*var\((--[\w-]+)\)/g;

/** Every sheet a page links, in the order it links them, without comments. */
function sheets(name) {
  const page = new URL(name, PANEL);
  return [...readFileSync(page, 'utf8').matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]
    .map(([, href]) => ({ href, css: readFileSync(new URL(href, page), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
}

/** What the names of a page are given, each with the kinds of value it is given anywhere on it. */
function kinds(linked) {
  const found = new Map();
  for (const { css } of linked) {
    for (const [, name, value] of css.matchAll(/(--[\w-]+):\s*([^;}]+)/g)) {
      found.set(name, new Set([...(found.get(name) ?? []), TRIPLE.test(value.trim()) ? 'numbers' : 'value']));
    }
  }
  return found;
}

for (const name of PAGES) {
  test(`${name}: no name is a colour in one sheet and three numbers in another, and each is used as what it is`, () => {
    const linked = sheets(name);
    assert.ok(linked.length > 2, 'the page was read');
    const known = kinds(linked);
    assert.deepEqual([...known].filter(([, held]) => held.size > 1).map(([one]) => one), []);
    const numbers = (one) => known.get(one)?.has('numbers') === true;
    for (const { href, css } of linked) {
      for (const [, one] of css.matchAll(MADE)) assert.ok(!known.has(one) || numbers(one), `${href}: ${one} is a colour already`);
      for (const [, one] of css.replace(MADE, '').matchAll(/var\((--[\w-]+)/g)) assert.ok(!numbers(one), `${href}: ${one} is three numbers and no colour`);
    }
  });
}

test('a piece is drawn in the ink of its palette, by the one name the palettes give it', () => {
  const read = (path) => readFileSync(new URL(path, PANEL), 'utf8');
  const palettes = read('wake/palettes.css');
  const inks = new Set([...palettes.matchAll(/(--[\w-]+): \d+ \d+ \d+;/g)].map(([, one]) => one));
  assert.equal(inks.size, 1);
  const [ink] = inks;
  for (const palette of ['obsidian', 'phosphor', 'amber']) assert.match(palettes, new RegExp(`\\[data-palette='${palette}'\\] \\{[^}]*${ink}: `));
  for (const path of ['hall/wall.js', 'hall/close.js', 'hall/place.js', 'wake/main.js']) {
    assert.deepEqual([...read(path).matchAll(/getPropertyValue\('([^']+)'\)/g)].map(([, one]) => one), [ink], path);
  }
});
