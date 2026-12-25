// A moving PNG, written by hand: a canvas gives still ones only. Everything in the window lies between the ground and the
// ink, so a pixel is one step on a ramp from the one to the other, which makes the file a tenth as large.

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
/** 144 pixels to the inch, told to the metre: two pixels to a point. */
const FINE = 5669;
const STEPS = 256;

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});
const crc = (bytes) => (bytes.reduce((sum, byte) => TABLE[(sum ^ byte) & 255] ^ (sum >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const long = (value) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const short = (value) => [(value >>> 8) & 255, value & 255];

function chunk(name, held) {
  const whole = new Uint8Array(4 + held.length);
  whole.set(new TextEncoder().encode(name));
  whole.set(held, 4);
  return [Uint8Array.from(long(held.length)), whole, Uint8Array.from(long(crc(whole)))];
}

/** One frame packed: each row's steps on the ramp, after the byte that says that nothing was done to them. */
export async function pack({ data, width, height }, ramp) {
  const [ground, ink] = ramp.map(([, green]) => green);
  const steps = new Uint8Array((width + 1) * height);
  for (let at = 0; at < width * height; at += 1) {
    const step = Math.round((STEPS - 1) * (data[at * 4 + 1] - ground) / (ink - ground));
    steps[at + Math.floor(at / width) + 1] = Math.max(0, Math.min(STEPS - 1, step));
  }
  return new Uint8Array(await new Response(new Blob([steps]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

/**
 * One moving PNG of `frames`, each packed, `rate` of them a second. `ramp` is the ground and the ink. It goes round
 * `times` times and rests on its last frame.
 */
export function moving(frames, { rate, times }, [width, height], ramp) {
  const [ground, ink] = ramp;
  const palette = Array.from({ length: STEPS }, (_, step) => ground.map((from, part) => Math.round(from + (ink[part] - from) * step / (STEPS - 1)))).flat();
  let order = 0;
  const next = () => { order += 1; return long(order - 1); };
  const pictures = frames.flatMap((packed, index) => [
    ...chunk('fcTL', [...next(), ...long(width), ...long(height), ...long(0), ...long(0), ...short(1), ...short(rate), 0, 0]),
    ...(index ? chunk('fdAT', [...next(), ...packed]) : chunk('IDAT', packed)),
  ]);
  return new Blob([Uint8Array.from(SIGNATURE), ...chunk('IHDR', [...long(width), ...long(height), 8, 3, 0, 0, 0]),
    ...chunk('pHYs', [...long(FINE), ...long(FINE), 1]), ...chunk('acTL', [...long(frames.length), ...long(times)]),
    ...chunk('PLTE', palette), ...pictures, ...chunk('IEND', [])], { type: 'image/png' });
}
