// The picture of the disk image's window, and all there is in it: a howl, drawn out from the app to the folder it is
// dragged to. It is written in the letters of the panel's name, whose bars are read off the typeface, so that an O can
// be held. The sound of it passes through the ground behind (sound.js).

import { moving, pack } from './apng.js';
import { LASTS, loudness, sound } from './sound.js';

/**
 * Pixels to a point, frames a second, and for how many seconds the window is still before the sound.
 * It howls HOWLS times and is still from then on: a window left open costs nothing.
 */
const [FINE, RATE, STILL, HOWLS] = [2, 8, 2, 5];

/** The letters, and for how long each is held, in ems. */
const HOWL = [['H', 0], ['O', 0], ['O', .4], ['O', .86], ['W', 0], ['L', 0]];
/** The room between two letters, in ems, and between an icon's middle and the word, in px. */
const [GAP, CLEAR] = [.07, 94];
/** How bright the word is at its start, how the light grows on the way to its end, and what the passing sound adds. */
const [DIM, GROWTH, LIFT] = [.41, 1.6, .3];
/** A letter is read off the typeface at this size, set in a square of SIDE px with its foot at FOOT. */
const [SIZE, SIDE, INSET, FOOT] = [700, 900, 60, 720];
const INK = '242 241 238';
const GROUND = '8 8 10';
/**
 * Over a picture the Finder writes an icon's name in black, in the dark appearance too. So each name lies on a light bar,
 * little larger than the mark the Finder puts on the name of what is pressed. Lengths in px.
 */
const PLATE = { ink: '#9b9994', app: 60, applications: 82, tall: 18, round: 5, below: 74 };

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

/** The word's bars, each with its place and size, and the box they fill. */
function wordOf(plan) {
  const [from, to] = [plan.app[0] + CLEAR, plan.applications[0] - CLEAR];
  const word = HOWL.map(([letter, hold]) => held(letter, hold));
  const em = (to - from) / (word.reduce((sum, { wide }) => sum + wide + GAP, -GAP));
  const heights = word[0].lines.map(({ y }) => y);
  const middle = (Math.min(...heights) + Math.max(...heights)) / 2;
  const starts = word.map((_, index) => from + em * word.slice(0, index).reduce((sum, { wide }) => sum + wide + GAP, 0));
  const bars = word.flatMap(({ lines }, index) => lines.flatMap((line) => line.bars.map(([left, right]) => ({
    left: starts[index] + left * em, right: starts[index] + right * em, thick: line.thick * em,
    top: plan.app[1] + (line.y - middle - line.thick / 2) * em,
  }))));
  const [top, bottom] = [Math.min(...bars.map((bar) => bar.top)), Math.max(...bars.map((bar) => bar.top + bar.thick))];
  return { from, to, top, bottom, bars };
}

/** The word as it stands at `time`: each bar a little brighter while the sound passes over it. */
function say(pen, { from, to, bars }, time, [x, y]) {
  const light = (at, height) => {
    const rest = DIM + (1 - DIM) * Math.max(0, (at - from) / (to - from)) ** GROWTH;
    return `rgb(${INK} / ${rest + (1 - rest) * LIFT * loudness(Math.hypot(at - x, height - y), time)})`;
  };
  for (const { left, right, top, thick } of bars) {
    const shade = pen.createLinearGradient(left, 0, right, 0);
    for (const part of [0, .25, .5, .75, 1]) shade.addColorStop(part, light(left + (right - left) * part, top + thick / 2));
    pen.fillStyle = shade;
    pen.beginPath();
    pen.roundRect(left, top, right - left, thick, thick / 2);
    pen.fill();
  }
}

/** The bars the Finder writes the two names on. */
function plates(pen, plan) {
  pen.fillStyle = PLATE.ink;
  for (const name of ['app', 'applications']) {
    const [x, y] = plan[name];
    pen.beginPath();
    pen.roundRect(x - PLATE[name] / 2, y + PLATE.below, PLATE[name], PLATE.tall, PLATE.round);
    pen.fill();
  }
}

/** Where no character stands: on the word, on the icons, and on their names. */
function quietIn(plan, word) {
  const near = 6;
  return (x, y) => (x > word.from - near && x < word.to + near && y > word.top - near && y < word.bottom + near)
    || ['app', 'applications'].some((name) => {
      const [across, down] = [Math.abs(x - plan[name][0]), y - plan[name][1]];
      return (across < plan.icon / 2 + near && Math.abs(down) < plan.icon / 2 + near)
        || (across < PLATE[name] / 2 + near && down > 0 && down < PLATE.below + PLATE.tall + near);
    });
}

const plan = await (await fetch('window.json')).json();
// The title bar takes less of the window on some systems, so the picture goes on a little below the window's foot.
const size = [plan.size[0], plan.size[1] + plan.spare];
const canvas = document.getElementById('window');
const pen = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
[canvas.width, canvas.height] = size.map((side) => side * FINE);
canvas.style.cssText = `width: ${size[0]}px; height: ${size[1]}px`;
await Promise.all([document.fonts.load('100px Workbench'), document.fonts.load("15px 'JetBrains Mono'")]);
const word = wordOf(plan);
const quiet = quietIn(plan, word);

/** The window at `time` seconds after the figure opened its mouth; before that, at -1, it is still. */
function draw(time) {
  pen.setTransform(FINE, 0, 0, FINE, 0, 0);
  pen.fillStyle = `rgb(${GROUND})`;
  pen.fillRect(0, 0, ...size);
  if (time >= 0) sound(pen, time, { size, from: plan.app, ink: INK, quiet });
  say(pen, word, time, plan.app);
  plates(pen, plan);
}

/**
 * Every frame in turn. The first is still, for a system that does not play them, and so is the last, to rest on. The
 * Finder gives every frame the time of the first, so all have the same and the silence is made of many.
 */
async function photograph() {
  const silence = Array(Math.round(STILL * RATE)).fill(-1);
  const times = [...silence, ...Array.from({ length: Math.ceil(LASTS * RATE) }, (_, index) => index / RATE), -1];
  const ramp = [GROUND, INK].map((colour) => colour.split(' ').map(Number));
  const frames = [];
  for (const time of times) {
    draw(time);
    const packed = await pack(pen.getImageData(0, 0, canvas.width, canvas.height), ramp);
    frames.push(packed);
  }
  await fetch('/drawn', { method: 'PUT', body: moving(frames, { rate: RATE, times: HOWLS }, [canvas.width, canvas.height], ramp) });
}

function play(now) {
  const at = (now / 1000) % (LASTS + STILL) - STILL;
  draw(at < 0 ? -1 : Math.floor(at * RATE) / RATE);
  requestAnimationFrame(play);
}

if (location.search === '?photograph') photograph();
else requestAnimationFrame(play);
