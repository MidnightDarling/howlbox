// The characters, and how they float: each has a shadow of its own on the desktop below, and the higher it hangs the
// further off and the softer that shadow is. So where many characters stand it is dark beneath them, and nowhere else.

/** The characters, from the faintest to the fullest. */
export const TONES = '.:-~=+*/\\|01%#@';
/** Those the word is made of: full enough for its bars to hold together. */
export const FULL = [6, 7, 8, 10, 11, 12, 13, 13, 14, 14];
/** A character's size in px, and its cell: its width and its line. */
export const [TYPE, WIDE, LINE] = [12.5, 7.5, 13];

/** The side of a character's picture in px, and the pictures in a row. */
const [ROOM, ROW] = [28, 16];
const [INK, NIGHT] = ['#f7f6f2', '#09090b'];
/** The rows of the sheet, in the order they are drawn: far shadows, near shadows, plain faces, characters. */
const [FAR, NEAR, PLAIN, LIGHT] = [0, 1, 2, 3];
/** The plain faces: a dark one, a light one, and a round soft shadow. */
const [DARK, PALE, SOFT] = [0, 1, 2];
/** What is told of each picture that is drawn: its middle, its width and height, its column and row on the sheet, how much of it is there. */
const PARTS = 7;

/** A number in [0, 1) that is always the same for the same three whole numbers. */
export function hash(a, b = 0, c = 0) {
  let mixed = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 2 ** 32;
}

export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a, b, share) => a + (b - a) * share;
/** Comes to rest softly; begins and ends softly; goes a little too far and comes back. */
export const out = (x) => 1 - (1 - clamp(x)) ** 3;
export const both = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const over = (x) => { const t = clamp(x) - 1; return 1 + 2.4 * t ** 3 + 1.4 * t ** 2; };

/** Every picture there is, on one sheet. */
function sheet(fine) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [ROOM * fine * ROW, ROOM * fine * 4];
  const pen = canvas.getContext('2d');
  pen.scale(fine, fine);
  pen.font = `700 ${TYPE}px 'JetBrains Mono'`;
  [pen.textAlign, pen.textBaseline] = ['center', 'middle'];
  const write = (row, blur, colour) => Array.from(TONES).forEach((sign, at) => {
    pen.save();
    pen.beginPath();
    pen.rect(ROOM * at, ROOM * row, ROOM, ROOM);
    pen.clip();
    pen.fillStyle = colour;
    // A shadow is cast from far off the sheet, so that only the shadow lands on it.
    if (blur) [pen.shadowColor, pen.shadowBlur, pen.shadowOffsetX] = ['#000', blur * fine, 9999 * fine];
    pen.fillText(sign, ROOM * (at + .5) - (blur ? 9999 : 0), ROOM * (row + .5));
    pen.restore();
  });
  write(FAR, 9, '#000');
  write(NEAR, 2, '#000');
  write(LIGHT, 0, INK);
  [[DARK, NIGHT], [PALE, INK]].forEach(([at, colour]) => {
    pen.fillStyle = colour;
    pen.fillRect(ROOM * at, ROOM * PLAIN, ROOM, ROOM);
  });
  const [x, y] = [ROOM * (SOFT + .5), ROOM * (PLAIN + .5)];
  const shade = pen.createRadialGradient(x, y, 0, x, y, ROOM / 2);
  for (let at = 0; at <= 8; at += 1) shade.addColorStop(at / 8, `rgb(0 0 0 / ${(1 - at / 8) ** 2})`);
  pen.fillStyle = shade;
  pen.fillRect(ROOM * SOFT, ROOM * PLAIN, ROOM, ROOM);
  return canvas;
}

const PLACE = `#version 300 es
in vec2 corner; in vec4 box; in vec3 what;
uniform vec2 room; out vec2 at; out float there;
void main() {
  vec2 spot = (box.xy + (corner - .5) * box.zw) / room * 2. - 1.;
  gl_Position = vec4(spot.x, -spot.y, 0., 1.);
  // A plain face is read from its middle, so that nothing beside it on the sheet shows at its edge.
  vec2 inside = what.y == ${PLAIN}. && what.x < ${SOFT}. ? vec2(.5) : corner;
  at = (what.xy + inside) / vec2(${ROW}., 4.);
  there = what.z;
}`;
const PAINT = `#version 300 es
precision mediump float;
in vec2 at; in float there; uniform sampler2D sheet; out vec4 paint;
void main() { paint = texture(sheet, at) * there; }`;

function program(gl) {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, PLACE], [gl.FRAGMENT_SHADER, PAINT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || 'The characters cannot be drawn here.');
  return made;
}

/** Pictures of one kind, waiting to be drawn. */
function pile() {
  let [held, count] = [new Float32Array(4096 * PARTS), 0];
  return {
    add(x, y, wide, tall, column, row, there) {
      if ((count + 1) * PARTS > held.length) {
        const more = new Float32Array(held.length * 2);
        more.set(held);
        held = more;
      }
      const at = count * PARTS;
      held[at] = x; held[at + 1] = y; held[at + 2] = wide; held[at + 3] = tall;
      held[at + 4] = column; held[at + 5] = row; held[at + 6] = there;
      count += 1;
    },
    get count() { return count; },
    all: () => held.subarray(0, count * PARTS),
    empty() { count = 0; },
  };
}

/** What the characters are drawn with, on `canvas`. Whatever is put waits for `flush`, which draws all of it at once. */
export function inkOn(canvas) {
  const fine = Math.min(2, window.devicePixelRatio || 1);
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) throw new Error('The characters cannot be drawn here.');
  const made = program(gl);
  gl.useProgram(made);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet(fine));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(made, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const places = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, places);
  for (const [name, size, from] of [['box', 4, 0], ['what', 3, 4]]) {
    const at = gl.getAttribLocation(made, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, PARTS * 4, from * 4);
    gl.vertexAttribDivisor(at, 1);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const size = () => {
    [canvas.width, canvas.height] = [Math.round(innerWidth * fine), Math.round(innerHeight * fine)];
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(made, 'room'), innerWidth, innerHeight);
  };
  size();
  window.addEventListener('resize', size);
  const piles = [FAR, NEAR, PLAIN, LIGHT].map(pile);
  return {
    /** A character. `lift` is how high it hangs, 0 to 1 and a little beyond; `shade` how dark its shadow is. */
    put(x, y, sign, bright, { lift = 1, scale = 1, shade = 1 } = {}) {
      if (bright < .02) return;
      const [side, there] = [ROOM * scale, Math.min(1, bright)];
      if (shade) {
        piles[FAR].add(x, y + 5 + lift * 17, side, side, sign, FAR, Math.min(1, there * shade * .5));
        piles[NEAR].add(x, y + .8, side, side, sign, NEAR, Math.min(1, there * shade * 1.3));
      }
      piles[LIGHT].add(x, y, side, side, sign, LIGHT, there);
    },
    /** A dark or a `pale` face under the characters, and a soft shadow `wide` px across under everything. */
    face: (x, y, wide, tall, there, pale = false) => piles[PLAIN].add(x, y, wide, tall, pale ? PALE : DARK, PLAIN, there),
    soft: (x, y, wide, there) => piles[FAR].add(x, y, wide, wide, SOFT, PLAIN, there),
    flush() {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const one of piles) {
        if (one.count) {
          gl.bufferData(gl.ARRAY_BUFFER, one.all(), gl.STREAM_DRAW);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, one.count);
        }
        one.empty();
      }
    },
  };
}
