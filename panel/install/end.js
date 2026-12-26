// What becomes of the howl once the app is installed: its characters are thrown over the screen, come together as the
// figure, and the figure waits for a press and is off. Where the system asks for stillness the figure is simply there.

import { drawFigure, figureAt, tone } from './figure.js';
import { both, clamp, hash, mix } from './ink.js';

/** After the howl breaks out, in s: when the characters begin to gather, how long each takes, how long the figure's leap is. */
const [GATHER, TAKES, LEAP] = [.75, .8, 1.15];
/** When the figure is whole, and when it is where nothing moves. How long its leaving takes, and that where nothing moves. */
const [WHOLE, THERE, LEAVING, FADING] = [2.05, .5, 1.65, .4];

/** Each character of the word with the way it is thrown from `folder`. */
export function letGo(cells, folder, signOf) {
  return cells.map((cell, at) => {
    const [dx, dy] = [cell.x - folder.x, cell.y - folder.y];
    const away = Math.hypot(dx, dy) || 1;
    const wild = hash(cell.column, cell.row, 4);
    return {
      ...cell, at, wild, late: away / 1500, sign: signOf(cell),
      vx: dx / away * (170 + 330 * wild) + (wild - .5) * 160, vy: dy / away * (150 + 260 * wild) - 60 * hash(at, 5),
    };
  });
}

/** The end, from the moment the howl breaks out. `flying` are the characters let go. */
export function endOf({ flying, places, pointer, calm }) {
  let turned = { yaw: 0, pitch: 0 };
  const whole = calm ? THERE : WHOLE;

  /** How the figure stands `age` s after the howl broke out, and `gone` s after it was pressed, or null. */
  function stance(clock, age, gone) {
    const { folder, figure } = places();
    const side = Math.min(innerWidth / 24, innerHeight / 13);
    if (calm) return { ...figure, side, yaw: .35, pitch: -.12, roll: .1 };
    const jump = both((age - GATHER) / LEAP);
    const [x, y] = [mix(folder.x, figure.x, jump), mix(folder.y, figure.y, jump) - Math.sin(jump * Math.PI) * innerHeight * .16];
    const land = age - GATHER - LEAP;
    const wants = {
      yaw: pointer.there ? clamp((pointer.x - x) / innerWidth * 1.7, -.85, .85) : .32 * Math.sin(clock * .6),
      pitch: pointer.there ? clamp((pointer.y - y) / innerHeight * 1.1, -.45, .45) : .08,
    };
    turned = { yaw: mix(turned.yaw, wants.yaw, .09), pitch: mix(turned.pitch, wants.pitch, .09) };
    const base = {
      x, y: y + Math.sin(clock * 1.7) * 5, side: side * mix(.35, 1, jump), yaw: -turned.yaw - (1 - jump) * Math.PI * 1.5, pitch: -turned.pitch,
      roll: .1 + Math.sin(clock * .9) * .03, squash: land > 0 ? Math.exp(-land * 5) * Math.cos(land * 16) * .5 : 0, shut: (clock * .37) % 1 < .035,
    };
    if (gone === null) return base;
    // It crouches, howls with its head thrown back, and is off over the right edge.
    const off = both((gone - .5) / .65) ** 1.4;
    return {
      ...base, squash: gone < .5 ? Math.sin(gone / .5 * Math.PI) * .7 : 0, pitch: base.pitch - .4 * both(gone / .25) * (1 - off), shut: gone < .5,
      x: mix(base.x, innerWidth + side * 2, off), y: base.y - Math.sin(off * Math.PI) * innerHeight * .2, side: base.side * mix(1, .4, off), yaw: base.yaw - off * 2.6,
    };
  }

  /** The characters on their way: thrown out by the howl, then drawn together into the figure. */
  function flight(ink, age, cells) {
    const lit = cells.filter(({ bright }) => bright);
    if (!lit.length) return;
    for (const one of flying) {
      const since = age - one.late;
      const thrown = since > 0 ? 1 - Math.exp(-2.1 * since) : 0;
      const swirl = Math.max(0, since) * 1.7 + one.wild * 6.3;
      const [x, y] = [one.x + one.vx * thrown + Math.cos(swirl) * 26 * thrown, one.y + one.vy * thrown + Math.sin(swirl) * 26 * thrown];
      const home = lit[Math.floor(hash(one.at, 8) * lit.length)];
      const pull = both((age - GATHER - one.wild * .4) / TAKES);
      const bright = mix(one.bright, home.bright, pull) * mix(1, .75, thrown) * (1 - both((age - WHOLE + .35) / .35));
      ink.put(mix(x, home.x, pull), mix(y, home.y, pull), pull > .8 ? tone(home.bright, home.column, home.row) : one.sign, bright,
        { lift: 1 + thrown * (1 - pull), scale: mix(1 + thrown * .35 * one.wild, .8, pull), shade: 1 - pull });
    }
  }

  return {
    whole,
    /** Draw it, and answer where the figure is. `loud` is the sound at a place. */
    draw(ink, clock, age, gone, loud) {
      const stands = stance(clock, age, gone);
      const cells = figureAt(stands);
      const there = calm ? both(age / whole) * (gone === null ? 1 : 1 - both(gone / FADING)) : both((age - GATHER - .55) / .7);
      if (there > 0) drawFigure(ink, cells, loud, there);
      if (!calm && age < WHOLE + .1) flight(ink, age, cells);
      return stands;
    },
    /** Whether it has left, `gone` s after it was pressed. */
    left: (gone) => gone > (calm ? FADING : LEAVING),
  };
}
