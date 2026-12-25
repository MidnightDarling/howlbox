// The setup view, the panel's third view: language, motion, start-up, sounds, which apps are
// shown and what each one plays, and at the very bottom the way out of the program.

import { arrange, el, flag, mark, picture, say } from '../dom.js';
import { flatMark } from '../figures.js';
import { CLEAREST } from '../data/adopt.js';
import { host } from '../host.js';
import { RANGES, setHidden } from '../model/inbox.js';
import { tonesChanged } from '../model/tones.js';
import { withSettings, withUi } from '../store.js';
import { LANGUAGES } from '../strings.js';
import { explained, level, segment, toggle } from './controls.js';
import { familyLine } from './family-line.js';
import { foot } from './foot.js';
import { scrollBody } from './inbox.js';
import { toneSelect } from './tone-select.js';
import { unsaved } from './unsaved.js';

const CHECK = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 14 14"><path d="M3 7.4l2.7 2.7L11 4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MOTIONS = ['calm', 'rich'];
const LANGUAGE_NAMES = Object.fromEntries(LANGUAGES.map((language) => [language.code, language.name]));

const line = (...children) => el('div', { class: 'line' }, ...children);
const section = (head, ...lines) => el('div', { class: 'sect' }, head, ...lines);
const set = (store, fields) => store.set((state) => withSettings(state, fields));

/**
 * The way into the hall: HOWL, the word the hall is for and the name that stands over it, in the letters of the panel's
 * name. Each letter is an element of its own, so the word can flicker through from its first to its last
 * (styles/setup.css). The whole line can be pressed.
 */
function doorway() {
  const letters = [...'HOWL'].map((letter) => el('i', { text: letter }));
  const node = el('button', { type: 'button', class: 'doorway', on: { click: () => host.hall() } }, ...letters);
  // A reader of the screen is told the word that is seen, then where it leads.
  return { node, update: (name, does) => mark(node, 'aria-label', `HOWL, ${name}, ${does}`) };
}

/**
 * Why the system did not switch starting at login, said under its line until the switch changes or the setup view is left.
 * A reader of the screen hears it from beside the line.
 */
function startupRefusal(row) {
  const words = el('p', { class: 'why', 'aria-hidden': 'true' });
  const fold = el('div', { class: 'fold-y shut' }, el('div', {}, words));
  const heard = el('span', { class: 'heard', role: 'status' });
  row.classList.add('told');
  row.append(fold, heard);
  let shown = null;
  let over = null;
  return ({ settings, ui: { view, refused } }, { startupRefused: reasons }) => {
    const fits = view === 'setup' && refused?.stays === settings.startup;
    if (refused === shown && !fits) over = refused;
    const stands = fits && refused !== over;
    if (stands) shown = refused;
    const said = stands ? reasons[Object.hasOwn(reasons, refused.why) ? refused.why : 'failed'] : '';
    fold.classList.toggle('shut', !said);
    // On their way out of sight the words stay as they are.
    if (said) say(words, said);
    say(heard, said);
  };
}

function general(store) {
  const cap = el('p', { class: 'cap sect-head' });
  const languageLabel = el('span', { class: 'line-label' });
  const language = segment(LANGUAGES.map((entry) => entry.code), (code) => set(store, { language: code }));
  // Four names: each has a little less room than the two or three words of other lines.
  language.node.classList.add('names');
  const motionLabel = el('span', { class: 'line-label' });
  const motion = segment(MOTIONS, (value) => set(store, { motion: value }));
  const clearLabel = el('span', { class: 'line-label' });
  const clear = level((value) => set(store, { clear: value }), [0, CLEAREST]);
  const clearFigure = el('span', { class: 'num vol' });
  const recentLabel = el('span', { class: 'line-label' });
  const recent = segment(Object.keys(RANGES), (value) => set(store, { recent: value }));
  // Five short words: each needs less room than the two or three of the lines above.
  recent.node.classList.add('many');
  const switches = ['startup', 'sync', 'updates', 'wake', 'perch'].map((name) => {
    const label = explained();
    const control = toggle(() => store.set((state) => withSettings(state, { [name]: !state.settings[name] })));
    return { name, label, control, node: line(label.node, control.node) };
  });
  const refusal = startupRefusal(switches.find(({ name }) => name === 'startup').node);
  const hallLabel = el('span', { class: 'line-label' });
  const hall = doorway();
  const node = section(cap, line(languageLabel, language.node), line(motionLabel, motion.node), line(clearLabel, clear.node, clearFigure), line(recentLabel, recent.node), ...switches.map((entry) => entry.node), line(hallLabel, hall.node));
  const update = (state, text) => {
    const { settings } = state;
    say(cap, text.general);
    say(languageLabel, text.language);
    language.update(settings.language, LANGUAGE_NAMES, text.language);
    say(motionLabel, text.motion);
    motion.update(settings.motion, text.motions, text.motion);
    say(clearLabel, text.clear);
    clear.update(settings.clear, true, text.clear);
    say(clearFigure, `${settings.clear}%`);
    say(recentLabel, text.recent);
    recent.update(settings.recent, text.ranges, text.recent);
    say(hallLabel, text.hall);
    hall.update(text.hall, text.hallGo);
    switches.forEach(({ name, label, control, node: row }) => {
      // null means the window cannot do this yet, so the line is left out.
      row.hidden = settings[name] === null;
      label.update(text[name], text[`${name}Tip`]);
      control.update(settings[name] === true, text[name]);
    });
    refusal(state, text);
  };
  return { node, update };
}

function sounds(store) {
  const cap = el('p', { class: 'cap sect-head' });
  const label = el('span', { class: 'line-label clip' });
  const volume = level((value) => set(store, { volume: value }));
  const figure = el('span', { class: 'num vol' });
  const sound = toggle(() => store.set((state) => withSettings(state, { sound: !state.settings.sound })));
  const node = section(cap, line(label, volume.node, figure, sound.node));
  const update = ({ settings }, text) => {
    say(cap, text.sounds);
    say(label, text.replySound);
    volume.update(settings.volume, settings.sound, text.volume);
    say(figure, `${settings.volume}%`);
    figure.classList.toggle('muted', !settings.sound);
    sound.update(settings.sound, text.replySound);
  };
  return { node, update };
}

function appLine(app, row, store) {
  const check = el('button', { type: 'button', class: 'ck', role: 'checkbox', on: {
    click: () => store.set((state) => setHidden(state, app.id, !state.settings.hidden[app.id])),
  } }, picture(CHECK));
  const badge = el('span', { class: 'app-mark' }, flatMark(app.id));
  // The first app's list opens downward; the others open upward, into the lines above them.
  const tone = toneSelect(app, row > 0, store);
  const node = line(el('span', { class: 'app-id' }, check, badge), tone.node);
  const update = (state, text) => {
    const shown = !state.settings.hidden[app.id];
    check.classList.toggle('on', shown);
    flag(check, 'aria-checked', shown);
    mark(check, 'aria-label', text.showApp(app.name));
    badge.classList.toggle('muted', !shown);
    node.classList.toggle('live', state.ui.openTone === app.id);
    tone.update(state, text, shown && state.settings.sound);
  };
  return { node, update };
}

/** The apps that have a line of their own: those that stand under the name of no other. */
const named = (state) => state.apps.filter((app) => !app.within);
const isShared = (state, app) => state.apps.some((one) => one.within === app.id);

function apps(store) {
  const cap = el('p', { class: 'cap' });
  const restore = el('button', { type: 'button', class: 'tl', on: { click: () => set(store, { tones: {} }) } });
  const node = section(el('div', { class: 'sect-head' }, cap, restore));
  let lines = new Map();
  let current = null;
  let words = null;
  // The list of apps can arrive after the view was made, when the first look at the records failed.
  const make = (app) => {
    const [row, shared] = [named(current).indexOf(app), isShared(current, app)];
    const line = shared ? familyLine(app, row > 0, CHECK, store) : appLine(app, row, store);
    return { node: line.node, update: () => line.update(current, words) };
  };
  const update = (state, text) => {
    const changed = tonesChanged(state);
    [current, words] = [state, text];
    say(cap, text.apps);
    say(restore, text.resetSounds);
    restore.classList.toggle('gone', !changed);
    restore.disabled = !changed;
    // A line is made anew when another app comes to stand under its name, or leaves it.
    lines = arrange(node, lines, named(state), (app) => `${app.id}${isShared(state, app) ? '+' : ''}`, make, 1);
  };
  return { node, update };
}

/** Bring the setup view to life. Returns the function that redraws it for a state. */
export function mountSetup(root, store) {
  const { content } = scrollBody(root);
  const parts = [general(store), sounds(store), apps(store), foot(store), unsaved()];
  content.className = 'sbody';
  content.append(...parts.map((part) => part.node));
  // A press anywhere else, or Escape, shuts an open list of sounds.
  const shut = () => store.set((state) => (state.ui.openTone ? withUi(state, { openTone: null }) : state));
  document.addEventListener('click', shut);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') shut(); });
  return (state, text) => parts.forEach((part) => part.update(state, text));
}
