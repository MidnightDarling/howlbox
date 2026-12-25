// The system's setting for reduced motion, for the pages that are open for a while: it can be switched meanwhile.

import { still } from '../scripts/feel.js';

export { still };

/** Call `act` each time the system comes to ask for stillness. The system tells of it: nothing here looks again on a clock. */
export function onStill(act, { signal } = {}) {
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener('change', ({ matches }) => { if (matches) act(); }, { signal });
}

/**
 * Plays something to its end with `play(calm, signal)`. If the system comes to ask for stillness meanwhile, that is
 * called off, and it is played once more, calm: then it is there at once. `signal` stops it for good.
 */
export async function following(play, signal) {
  const calm = still();
  const [mine, done] = [new AbortController(), new AbortController()];
  let again = false;
  signal.addEventListener('abort', () => mine.abort(), { once: true, signal: done.signal });
  if (!calm) onStill(() => { again = true; mine.abort(); }, { signal: done.signal });
  await play(calm, mine.signal);
  done.abort();
  if (again && !signal.aborted) await play(true, signal);
}
