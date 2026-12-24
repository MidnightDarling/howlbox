// The small figure that stands for each app beside a reply: Clawd for Claude, Jolly for Muse,
// the four-point star for Antigravity, the head or photo of the bot that spoke for Grok, the face the user gave their Muse, the face of
// the agent that spoke for Hermes, Clawd with the mark of its channel for Claude Duet, and the app's own mark for the rest.

import { inChannel } from './channels.js';
import { el, picture, shape } from './dom.js';
import { dim } from './feel.js';
import { headOf } from './model/heads.js';

const CLAWD = `
<svg class="clawd" width="18" height="12" viewBox="0 0 12 8" shape-rendering="crispEdges">
  <path class="cb" d="M2 0h8v2h2v2h-2v2H2V4H0V2h2z"/>
  <path class="ch" d="M2 0h8v1H2z"/>
  <path class="cl la" d="M2 6h1v2H2zM7 6h1v2H7z"/>
  <path class="cl lb" d="M4 6h1v2H4zM9 6h1v2H9z"/>
  <rect class="ce" x="3" y="1" width="1" height="1"/>
  <rect class="ce" x="8" y="1" width="1" height="1"/>
</svg>`;

// Jolly, whom every Muse is until its user gives it another look. Our own drawing: a coat of plush with a face looking out.
const JOLLY = `
<svg class="jolly" width="15" height="15" viewBox="0 0 24 24">
  <path class="jb" d="M12 .8C6.4.8 3.9 4.8 3.6 9.8 3.4 13.6.9 15.8.9 20c0 2.4 1.5 3.2 3.6 3.2h15c2.1 0 3.6-.8 3.6-3.2 0-4.2-2.5-6.4-2.7-10.2C20.1 4.8 17.6.8 12 .8z"/>
  <path class="ja" d="M5.3 15.4c-.9 1.7-1.3 3.5-1.2 5.6M18.7 15.4c.9 1.7 1.3 3.5 1.2 5.6"/>
  <rect class="jf" x="5.4" y="3.9" width="13.2" height="9.2" rx="4.6"/>
  <ellipse class="jc" cx="7.7" cy="10.2" rx="1.5" ry="1"/>
  <ellipse class="jc" cx="16.3" cy="10.2" rx="1.5" ry="1"/>
  <circle class="je" cx="8.8" cy="8.1" r="1.15"/>
  <circle class="je" cx="15.2" cy="8.1" r="1.15"/>
  <path class="js" d="M10.5 9.9q1.5 1.35 3 0"/>
</svg>`;

const OWN = {
  claude: () => picture(CLAWD),
  duet: () => picture(CLAWD),
  muse: () => picture(JOLLY),
  ag: () => el('span', { class: 'gem' }, el('i', { class: 'gw' }, el('b')), el('i', { class: 'gm' }, el('b')), el('b', { class: 'gs' })),
};

const glyph = (id) => el('span', { class: 'g3' }, el('span', { class: `mk m-${id}` }));

/** The head of one of Grok's bots: its outline in its color, and two eyes. */
function head(bot) {
  const look = headOf(bot);
  const node = shape('svg', { class: 'head', viewBox: '-1 -1 2 2', width: 17, height: 17 });
  node.style.setProperty('--tint', look.fill);
  node.append(...look.pieces.map((d) => shape('path', { class: 'hs', d })), ...look.eyes.map((eye) => shape('ellipse', { class: 'he', ...eye })));
  return node;
}

/**
 * The face of one of Hermes's agents, or of one of Grok's bots with a photo: the picture it was given there, or else a ball in its
 * color. The picture is our own circle around the user's image; the ball is our own drawing.
 */
function agentFace({ color, picture: image }) {
  if (image) {
    const node = el('span', { class: 'face' }, el('img', { src: image, alt: '', draggable: 'false' }));
    if (color) node.style.setProperty('--tint', color);
    return node;
  }
  const node = shape('svg', { class: 'head ball', viewBox: '-1 -1 2 2', width: 17, height: 17 });
  node.style.setProperty('--tint', color);
  node.append(shape('circle', { class: 'hs', r: 0.86 }), shape('ellipse', { class: 'hl', cx: -0.28, cy: -0.36, rx: 0.3, ry: 0.18 }));
  return node;
}

/**
 * An app's figure, the head of `bot` when the reply came from one of Grok's bots, or the face of
 * the agent that said it when Hermes gave that agent one. A conversation with Claude Duet has its `channel`. `light(on)` makes it bright or sinks it
 * into the panel; one that was bright lets go of its light slowly.
 */
export function figure(id, bot = null, face = null, channel = null) {
  const made = channel ? () => inChannel(picture(CLAWD), channel) : bot?.photo ? () => agentFace({ color: null, picture: bot.photo }) : bot && typeof bot === 'object' ? () => head(bot) : face?.picture || face?.color ? () => agentFace(face) : (OWN[id] ?? (() => glyph(id)));
  const node = made();
  node.setAttribute('aria-hidden', 'true');
  let bright = false;
  const light = (on) => {
    const sink = () => [node, ...node.querySelectorAll('.clawd')].forEach((part) => part.classList.toggle('off', !on));
    if (bright && !on) dim(node, sink);
    else sink();
    bright = on;
  };
  return { node, light };
}

/** An app's mark in one flat colour, taken from the text colour around it. */
export const flatMark = (id) => el('span', { class: `mark m-${id}`, 'aria-hidden': 'true' });
