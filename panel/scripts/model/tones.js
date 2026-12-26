// The sounds an app can be given, each with the shape it is drawn as: fourteen bars.
// The names are those of the existing panel (alerts.py), which plays the sounds; tones.py beside it makes them.

export const SHAPES = {
  wood: [2, 14, 6, 2, 2, 14, 6, 2, 2, 2, 2, 2, 2, 2],
  water: [2, 3, 4, 5, 7, 9, 11, 13, 15, 17, 12, 6, 3, 2],
  strings: [12, 7, 4, 2, 12, 7, 4, 2, 12, 7, 4, 2, 2, 2],
  drum: [18, 16, 13, 10, 8, 6, 5, 4, 3, 2, 2, 2, 2, 2],
  glass: [6, 2, 11, 3, 15, 2, 8, 2, 13, 4, 9, 2, 5, 2],
  flute: [9, 9, 9, 9, 9, 2, 14, 14, 14, 14, 14, 10, 6, 2],
  pulse: [16, 9, 4, 2, 11, 6, 3, 2, 7, 4, 2, 2, 2, 2],
  porch: [18, 7, 17, 7, 3, 5, 7, 7, 6, 5, 4, 3, 2, 2],
  hammer: [15, 9, 12, 9, 7, 5, 4, 3, 3, 2, 2, 2, 2, 2],
  cup: [5, 12, 11, 7, 17, 15, 11, 9, 7, 5, 4, 3, 2, 2],
  moth: [4, 7, 9, 12, 17, 14, 10, 8, 5, 4, 3, 2, 2, 2],
  toes: [12, 11, 3, 17, 13, 9, 7, 4, 3, 2, 2, 2, 2, 2],
  pipes: [12, 14, 16, 13, 16, 12, 11, 6, 4, 3, 2, 2, 2, 2],
  off: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
};

/** The sounds in the order the list shows them. */
export const TONES = Object.keys(SHAPES);

/** The sounds to offer: those the window can play, or all of them when it did not say. */
export const offered = (state) => (state.sounds ? TONES.filter((tone) => state.sounds.includes(tone)) : TONES);

/** The heights of a sound's bars, in px. */
export const bars = (tone) => (SHAPES[tone] ?? SHAPES.off).map((height) => Math.max(2, Math.round(height * 0.78)));

/** The sound an app plays: the user's choice, or the app's own default. */
export const toneOf = (state, id) => state.settings.tones[id] ?? state.defaults.tones[id] ?? 'off';

/** Whether any app plays something other than its default. One that stands under the name of another has the sound of that one. */
export const tonesChanged = (state) => state.apps.some((app) => !app.within && toneOf(state, app.id) !== (state.defaults.tones[app.id] ?? 'off'));
