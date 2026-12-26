// The figure of the icon, block for block as in icon/model.py, turned in space and drawn in characters. It is solid: a
// dark body with its light side in characters, so that it stands before a bright desktop as well as a dark one.

import { clamp, hash } from './ink.js';

const BODY = [[5, 0], ...[1, 2, 3].flatMap((y) => [2, 3, 4, 5, 6, 7, 8].map((x) => [x, y]))];
const LIMBS = [[1, 1], [0, 0], [9, 2], [10, 3], [3, 4], [3, 5], [6, 4], [7, 5]];
const EYES = new Set(['3,2', '7,2']);
const LAYERS = [-1, 0, 1];
/** The middle of the figure on its grid, and a character's cell in px and its scale. */
const [MIDDLE, CELL, SCALE] = [[5, 2.4], [6, 10], .8];
/** Where the light comes from: the upper left, before it. */
const SUN = [-.3, .66, -.69];

const blocks = [...BODY, ...LIMBS].flatMap(([x, y]) => LAYERS.map((z) => [x, y, z]));
const taken = new Set(blocks.map(String));
/** Each outer face: the middle of its block, the way it looks, the two ways it stretches, and whether it is an eye. */
const FACES = blocks.flatMap(([x, y, z]) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  .filter(([a, b, c]) => !taken.has(String([x + a, y - b, z + c])))
  .map((way) => ({
    from: [x - MIDDLE[0], MIDDLE[1] - y, z], way,
    along: way[0] ? [0, 0, 1] : [1, 0, 0], up: way[1] ? [0, 0, 1] : [0, 1, 0],
    eye: way[2] === -1 && EYES.has(`${x},${y}`),
  })));

/**
 * The characters of the figure, standing around (x, y) with blocks of `side` px. `yaw`, `pitch` and `roll` turn it,
 * `squash` makes it lower and wider, `shut` closes its eyes. A cell is its place, its tone, and its light; an eye's is 0.
 */
export function figureAt({ x, y, side, yaw = 0, pitch = 0, roll = 0, squash = 0, shut = false }) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const turn = ([a, b, c]) => {
    const [a1, c1] = [a * cy + c * sy, c * cy - a * sy];
    const [b2, c2] = [b * cp - c1 * sp, b * sp + c1 * cp];
    return [a1 * cr - b2 * sr, a1 * sr + b2 * cr, c2];
  };
  const [columns, rows] = [Math.ceil(innerWidth / CELL[0]) + 1, Math.ceil(innerHeight / CELL[1]) + 1];
  // How near what stands in a cell is, and how bright: looked up often, so kept in plain rows of numbers.
  const [near, light] = [new Float32Array(columns * rows).fill(Infinity), new Float32Array(columns * rows)];
  const [wide, tall] = [side * (1 + squash * .3) / CELL[0], side * (1 - squash * .4) / CELL[1]];
  const [left, top] = [x / CELL[0], y / CELL[1]];
  // A face is looked at finely enough that no cell of it is passed over.
  const steps = Math.ceil(side / 4.6);
  const reached = [];
  for (const { from, way, along, up, eye } of FACES) {
    const looks = turn(way);
    if (looks[2] > -.03) continue;
    const middle = turn(from.map((at, axis) => at + way[axis] / 2));
    const [right, high] = [turn(along), turn(up)];
    const bright = eye && !shut ? 0 : clamp(.36 + .86 * Math.max(0, looks[0] * SUN[0] + looks[1] * SUN[1] + looks[2] * SUN[2]));
    for (let i = 0; i < steps; i += 1) {
      const u = (i + .5) / steps - .5;
      for (let j = 0; j < steps; j += 1) {
        const v = (j + .5) / steps - .5;
        const column = Math.floor(left + (middle[0] + right[0] * u + high[0] * v) * wide);
        const row = Math.floor(top - (middle[1] + right[1] * u + high[1] * v) * tall);
        if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
        const [cell, deep] = [row * columns + column, middle[2] + right[2] * u + high[2] * v];
        if (near[cell] <= deep) continue;
        if (near[cell] === Infinity) reached.push(cell);
        near[cell] = deep;
        // The seams between the blocks are a little darker.
        light[cell] = Math.abs(u) > .4 || Math.abs(v) > .4 ? bright * .6 : bright;
      }
    }
  }
  return reached.map((cell) => {
    const [column, row] = [cell % columns, Math.floor(cell / columns)];
    return { x: (column + .5) * CELL[0], y: (row + .5) * CELL[1], column, row, bright: light[cell] };
  });
}

/** Draw the figure's cells, with the sound that passes over it (`loud`, by place). While it comes, `there` of them are there. */
export function drawFigure(ink, all, loud = () => 0, there = 1) {
  const cells = there < 1 ? all.filter(({ column, row }) => hash(column, row, 9) < there) : all;
  for (const { x, y, column, row, bright } of cells) {
    if ((column + row * 3) % 7 === 0) ink.soft(x, y + 58, 150, .055);
    ink.face(x, y, CELL[0] + 1, CELL[1] + 1, .92);
    // Between the characters the lit side is not black: it is the light of the characters on it.
    if (bright) ink.face(x, y, CELL[0], CELL[1], bright ** 1.8 * .62, true);
  }
  for (const { x, y, column, row, bright } of cells) {
    if (!bright) continue;
    const light = clamp(bright + .5 * loud(x, y));
    ink.put(x, y, tone(light, column, row), (.4 + .6 * light), { scale: SCALE, shade: 0 });
  }
}

/** The character for a brightness, with a little of the hand in it. */
export function tone(light, column, row) {
  return Math.floor(clamp(light * .92 + .12 * (hash(column, row, 3) - .5), 0, .999) * 15);
}
