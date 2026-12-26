// The two things that are really there: the app, which can be taken hold of, and the folder it goes into.

import { clamp, mix, out, over } from './ink.js';

/** How a thing follows, how near the folder a hand has to let go, and how long the app takes to go in, in s. */
const [PULL, DRAG, NEAR, GOING] = [190, 17, 130, .42];

const spring = (state, goal, step) => {
  const push = (goal - state.at) * PULL - state.speed * DRAG;
  state.speed += push * step;
  state.at += state.speed * step;
};

/** `places()` says where the two stand. `dropped` is called once when the app has been let go over the folder. */
export function thingsIn(app, folder, places, { calm, taken, dropped }) {
  const [x, y, tilt, wide] = [0, 0, 0, 1].map((at) => ({ at, speed: 0 }));
  let [held, going, rising, back, last, near, stopped] = [null, null, null, null, 0, false, false];

  const goal = () => (held ? { x: held.x, y: held.y } : places().app);
  const overFolder = () => Math.hypot(x.at - places().folder.x, y.at - places().folder.y) < NEAR;

  const go = () => {
    if (going !== null || stopped) return;
    [held, going] = [null, { at: last, x: x.at, y: y.at }];
    app.classList.remove('held');
    app.disabled = true;
    dropped();
  };
  app.addEventListener('pointerdown', (event) => {
    if (going || rising === null || stopped) return;
    app.setPointerCapture(event.pointerId);
    held = { dx: x.at - event.clientX, dy: y.at - event.clientY, x: x.at, y: y.at };
    app.classList.add('held');
    taken();
  });
  app.addEventListener('pointermove', (event) => {
    if (held) held = { ...held, x: event.clientX + held.dx, y: event.clientY + held.dy };
  });
  const letGo = () => {
    if (!held) return;
    if (overFolder()) go();
    held = null;
    app.classList.remove('held');
  };
  app.addEventListener('pointerup', letGo);
  app.addEventListener('pointercancel', letGo);
  /** Without a pointer the app goes over by itself. */
  const walkOver = () => {
    if (going || held || rising === null || stopped) return;
    taken();
    const [from, to, began] = [places().app, places().folder, performance.now()];
    const walk = (now) => {
      if (stopped) return;
      const share = clamp((now - began) / 900);
      held = { x: mix(from.x, to.x, share), y: mix(from.y, to.y, share) - Math.sin(share * Math.PI) * 60 };
      if (share < 1) requestAnimationFrame(walk);
      else go();
    };
    requestAnimationFrame(walk);
  };
  app.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    walkOver();
  });
  // A press by somebody who has the page read out comes as a click without a pointer before it.
  app.addEventListener('click', (event) => { if (event.detail === 0) walkOver(); });

  return {
    rise(now) {
      rising = now;
      [x.at, y.at] = [places().app.x, places().app.y];
      app.focus({ preventScroll: true });
    },
    /** The page is over: nothing that is on its way may arrive any more. */
    stop() { [stopped, held] = [true, null]; },
    /** The folder has not taken the app: it comes out again and goes back to its place. */
    refuse() {
      [going, back] = [null, last];
      [x.at, y.at, x.speed, y.speed] = [places().folder.x, places().folder.y, 0, 0];
      app.disabled = false;
      app.focus({ preventScroll: true });
    },
    /** How far the app has been brought towards the folder, 0 to 1. */
    pull() {
      const [from, to] = [places().app, places().folder];
      const way = to.x - from.x;
      return rising === null ? 0 : going ? 1 : clamp((x.at - from.x) / (way * .86));
    },
    get held() { return held !== null; },
    app: () => ({ x: x.at, y: y.at }),
    /** `gone` is how far the folder has gone away again, 0 to 1. */
    step(now, length, gone) {
      last = now;
      if (rising === null) return;
      const parts = Math.max(1, Math.round(length / .004));
      for (let at = 0; at < parts; at += 1) {
        const step = length / parts;
        if (held) [x.speed, y.speed, x.at, y.at] = [(held.x - x.at) / .03, (held.y - y.at) / .03, mix(x.at, held.x, .3), mix(y.at, held.y, .3)];
        else if (!going) { spring(x, goal().x, step); spring(y, goal().y, step); }
        spring(tilt, held ? clamp(x.speed / 110, -9, 9) : 0, step);
        near = Boolean(held) && overFolder();
        spring(wide, near || (going && now - going.at < .3) ? 1.13 : 1, step);
      }
      const [age, late] = [now - rising, now - rising - .16];
      const drift = (at) => (calm ? 0 : Math.sin(now * 1.3 + at) * 3);
      const up = (since) => (calm ? 0 : mix(70, 0, out(since / .7)));
      const grown = (since) => (calm ? 1 : mix(.72, 1, over(since / .6)));
      const share = going ? out((now - going.at) / GOING) : 0;
      const at = going ? { x: mix(going.x, places().folder.x, share), y: mix(going.y, places().folder.y + 6, share) } : { x: x.at, y: y.at };
      const size = grown(age) * (held ? 1.06 : 1) * mix(1, .22, share) * (back === null ? 1 : mix(.22, 1, over((now - back) / .45)));
      app.style.opacity = clamp(age / .3) * (1 - clamp((share - .72) / .28));
      app.style.transform = `translate(${at.x}px, ${at.y + up(age) + (held || going ? 0 : drift(0))}px) rotate(${tilt.at}deg) scale(${size})`;
      const stands = places().folder;
      folder.style.opacity = clamp(late / .3) * (1 - gone);
      folder.style.transform = `translate(${stands.x}px, ${stands.y + up(late) + drift(1.4) * (1 - gone)}px) scale(${grown(late) * wide.at * mix(1, .8, gone)})`;
    },
  };
}
