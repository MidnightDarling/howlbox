// HOWL, in lines of characters. The bars are read off the typeface of the name, so that an O can be drawn out: the hand
// that pulls the app towards the folder pulls the howl longer.

import { clamp, FULL, hash, LINE, WIDE } from './ink.js';

/** A letter is read off the typeface at this size, set in a square of SIDE px with its foot at FOOT. */
const [SIZE, SIDE, INSET, FOOT] = [700, 900, 60, 720];
/** The room between two letters, how far the last O can be held, and how far it runs when the howl breaks out, in ems. */
const [GAP, HOLD, OUT] = [.15, .5, 7];
/** The lines of characters in one bar, from its light upper edge down. The room under the last is the scan of the typeface. */
const BAR = [1, .82, .5];
/** How many Os there are when the howl is drawn out to its end. */
const MOST = 4;

function runs(length, on) {
  const starts = Array.from({ length }, (_, at) => at).filter((at) => on(at) && (at === 0 || !on(at - 1)));
  return starts.map((start) => {
    let end = start;
    while (end < length && on(end)) end += 1;
    return [start, end];
  });
}

/** A letter's bars, line by line from the top, counted in ems from its left edge, and its width. */
function read(letter) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [SIDE, SIDE];
  canvas.style.cssText = "position: fixed; left: -9999px; font-variation-settings: 'BLED' 0, 'SCAN' -24";
  document.body.append(canvas);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.font = `400 ${SIZE}px Workbench`;
  pen.fillText(letter, INSET, FOOT);
  const { data } = pen.getImageData(0, 0, SIDE, SIDE);
  canvas.remove();
  const inked = (x, y) => data[(y * SIDE + x) * 4 + 3] > 128;
  const lines = runs(SIDE, (y) => Array.from({ length: SIDE }, (_, x) => x).some((x) => inked(x, y)))
    .map(([top, bottom]) => runs(SIDE, (x) => inked(x, (top + bottom) >> 1)).map((bar) => bar.map((x) => x / SIZE)));
  const left = Math.min(...lines.flat().map(([from]) => from));
  const wide = Math.max(...lines.flat().map(([, to]) => to)) - left;
  return { wide, lines: lines.map((line) => line.map((bar) => bar.map((x) => x - left))) };
}

/** Each letter of the word when it is drawn out to `pull`, 0 to 1: how much of its width is there, and how long it is held. */
function drawn(pull, burst) {
  const os = Array.from({ length: MOST }, (_, at) => {
    const there = at === 0 ? 1 : clamp(pull * (MOST - 1) - (at - 1));
    return { letter: 'O', there, hold: at === MOST - 1 ? HOLD * there * pull + OUT * burst : HOLD * .3 * at * there * pull };
  });
  return [{ letter: 'H', there: 1, hold: 0 }, ...os.filter(({ there }) => there > .02), { letter: 'W', there: 1, hold: 0 }, { letter: 'L', there: 1, hold: 0 }];
}

/** The word, once its typeface is there. `cells(where, pull, burst)` are the characters it is made of. */
export function wordIn(room) {
  const letters = Object.fromEntries([...'HOWL'].map((letter) => [letter, read(letter)]));
  const count = letters.H.lines.length;
  const widthOf = (parts) => parts.reduce((sum, { letter, there, hold }) => sum + letters[letter].wide * there + hold + GAP * there, -GAP);
  const longest = widthOf(drawn(1, 0));
  const pitch = Math.max(BAR.length * LINE + 3, Math.round(room.tall / count));
  const em = room.wide / longest;
  return {
    count, pitch, tall: pitch * count,
    cells({ x, y }, pull, burst = 0) {
      const parts = drawn(pull, burst);
      const wide = widthOf(parts) * em;
      const [found, edge] = [[], innerWidth + 20];
      let from = x - wide / 2;
      for (const { letter, there, hold } of parts) {
        const { lines, wide: own } = letters[letter];
        const place = (at) => from + (at * there + (at > own / 2 ? hold : 0)) * em;
        lines.forEach((line, row) => line.forEach(([left, right]) => {
          const [start, end] = [Math.max(-20, place(left)), Math.min(edge, place(right))];
          for (let column = Math.ceil(start / WIDE); (column + .3) * WIDE < end; column += 1) {
            BAR.forEach((bright, line) => found.push({
              x: (column + .5) * WIDE, y: y - (pitch * count) / 2 + row * pitch + (line + .5) * LINE,
              column, row: row * BAR.length + line, bright,
            }));
          }
        }));
        from += (own * there + hold + GAP * there) * em;
      }
      return found;
    },
  };
}

/** The character that stands in a cell at `time`. Now and then one turns into another. */
export function signAt(column, row, time, haste = .35) {
  const turn = Math.floor(time * haste + hash(column, row, 7) * 9);
  return FULL[Math.floor(hash(column, row, turn) * FULL.length)];
}
