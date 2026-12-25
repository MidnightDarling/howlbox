// The picture of the disk image's window: a howl, drawn out from the app to the folder it is dragged to. It is
// written in the letters of the panel's name, whose bars are read off the typeface, so that an O can be held.

import { field } from '../../../panel/first/field.js';

/** The letters, and for how long each is held, in ems. */
const HOWL = [['H', 0], ['O', 0], ['O', .24], ['O', 1.02], ['W', 0], ['L', 0]];
/** The room between two letters, in ems, and between an icon's middle and the word, in px. */
const [GAP, CLEAR] = [.07, 94];
/** How bright the word is at its start, and how the light grows on the way to its end. */
const [DIM, GROWTH] = [.24, 1.6];
/** A letter is read off the typeface at this size, set in a square of SIDE px with its foot at FOOT. */
const [SIZE, SIDE, INSET, FOOT] = [700, 900, 60, 720];
/** A character of the field, in px. */
const CELL = [9, 18];
const INK = '242 241 238';

const part = (id) => document.getElementById(id);

/** The stretches of `length` places in which `on` holds, each as its first place and the one after its last. */
function runs(length, on) {
  const starts = Array.from({ length }, (_, at) => at).filter((at) => on(at) && (at === 0 || !on(at - 1)));
  return starts.map((start) => {
    let end = start;
    while (end < length && on(end)) end += 1;
    return [start, end];
  });
}

/** A letter's rows from top to bottom: where each lies, how thick it is, and its bars from left to right. In ems. */
function rows(letter) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [SIDE, SIDE];
  canvas.className = 'wm';
  canvas.style.fontVariationSettings = "'BLED' 0, 'SCAN' -24";
  document.body.append(canvas);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.font = `400 ${SIZE}px Workbench`;
  pen.fillText(letter, INSET, FOOT);
  const { data } = pen.getImageData(0, 0, SIDE, SIDE);
  canvas.remove();
  const inked = (x, y) => data[(y * SIDE + x) * 4 + 3] > 128;
  const lines = runs(SIDE, (y) => Array.from({ length: SIDE }, (_, x) => x).some((x) => inked(x, y)));
  return lines.map(([top, bottom]) => {
    const middle = (top + bottom) >> 1;
    const bars = runs(SIDE, (x) => inked(x, middle)).map((bar) => bar.map((x) => (x - INSET) / SIZE));
    return { y: (middle - FOOT) / SIZE, thick: (bottom - top) / SIZE, bars };
  });
}

/** A letter set at the left edge, and held: what lies right of its middle moves on, and a bar across the middle grows. */
function held(letter, hold) {
  const read = rows(letter);
  const left = Math.min(...read.flatMap(({ bars }) => bars.map(([from]) => from)));
  const wide = Math.max(...read.flatMap(({ bars }) => bars.map(([, to]) => to))) - left;
  const move = (x) => (x > wide / 2 ? x + hold : x);
  return { wide: wide + hold, lines: read.map((line) => ({ ...line, bars: line.bars.map((bar) => bar.map((x) => move(x - left))) })) };
}

function draw(plan) {
  const canvas = part('howl');
  const pen = canvas.getContext('2d');
  [canvas.width, canvas.height] = [plan.size[0], plan.size[1] + plan.spare].map((side) => side * devicePixelRatio);
  pen.scale(devicePixelRatio, devicePixelRatio);
  const [from, to] = [plan.app[0] + CLEAR, plan.applications[0] - CLEAR];
  const word = HOWL.map(([letter, hold]) => held(letter, hold));
  const em = (to - from) / (word.reduce((sum, { wide }) => sum + wide + GAP, -GAP));
  const heights = word[0].lines.map(({ y }) => y);
  const middle = (Math.min(...heights) + Math.max(...heights)) / 2;
  const light = (x) => `rgb(${INK} / ${DIM + (1 - DIM) * ((x - from) / (to - from)) ** GROWTH})`;
  word.reduce((start, { wide, lines }) => {
    for (const { y, thick, bars } of lines) {
      for (const [left, right] of bars.map((bar) => bar.map((x) => start + x * em))) {
        const shade = pen.createLinearGradient(left, 0, right, 0);
        shade.addColorStop(0, light(Math.max(left, from)));
        shade.addColorStop(1, light(right));
        pen.fillStyle = shade;
        pen.beginPath();
        pen.roundRect(left, plan.app[1] + (y - middle - thick / 2) * em, right - left, thick * em, thick * em / 2);
        pen.fill();
      }
    }
    return start + (wide + GAP) * em;
  }, from);
}

const plan = await (await fetch('window.json')).json();
// The title bar takes less of the window on some systems, so the picture goes on a little below the window's foot.
const [wide, tall] = [plan.size[0], plan.size[1] + plan.spare];
part('window').style.cssText = `width: ${wide}px; height: ${tall}px`;
for (const name of ['app', 'applications']) part(name).style.cssText = `left: ${plan[name][0]}px; top: ${plan[name][1]}px`;
part('field').textContent = field(Math.ceil(wide / CELL[0]) + 1, Math.ceil(tall / CELL[1]) + 1);
await document.fonts.load('100px Workbench');
draw(plan);
