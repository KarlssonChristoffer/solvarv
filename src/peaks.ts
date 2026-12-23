/** The mountains round the lake: the wall in the north with its waterfall, and what lies far off to the south. They are
 *  real ground, worked out once: ridges with a height at every place, looked at from the camp. The eye never comes nearer
 *  to them, so what is seen of them is one picture for good, which way every slope leans, how deep every gully is and how
 *  far off it stands, and the shader has only the light to lay on it. */

import { DEGREE, ROUND } from "./stand.js";

/** A height so many picture heights up is as many parts of its distance high, by this. */
const FLAT = ROUND / (2 * Math.PI);

/** A corner of a ridge as it is seen: along the horizon from the middle of its strip, up from the horizon, both in picture heights,
 *  and how many kilometres off it stands. */
type Corner = readonly [x: number, up: number, away: number];
/** A ridge from corner to corner, and how steeply its sides fall: 1 is 45 degrees at the top. */
type Ridge = { steep: number; line: readonly Corner[] };
/** A strip of the horizon that is looked at: the way to its middle, 0 to 1 round, how far it reaches to each side and up in picture heights,
 *  how many rows it has, how near and how far off the ground in it lies, and how rough it is. */
interface Strip { turn: number; half: number; up: number; rows: number; near: number; far: number; rough: number; ridges: Ridge[];
  /** Where along the horizon a valley is open all the way through, if one is. */ valley?: number }

/** The waterfall: along the horizon from north, where it leaves its valley and where it lands, up from the horizon. */
export const FALLS = { x: 0.152, top: 0.102, foot: 0.028 };
const NORTH: Strip = { turn: 0, half: 0.66, up: 0.31, rows: 376, near: 2.9, far: 11, rough: 1, ridges: [
  // The great one, to the right of due north. It rises step by step behind the camp, a shoulder with the waterfall's valley, a first top, a
  // saw of teeth, and the summit where the sky is clear between the crowns of the camp's two pines. Behind it falls off steeply.
  { steep: 1.75, line: [[0.05, 0.01, 4.4], [0.09, 0.036, 4.7], [0.13, 0.098, 5], [0.162, 0.172, 5.2], [0.2, 0.182, 5.25], [0.236, 0.21, 5.3], [0.268, 0.172, 5.3], [0.305, 0.188, 5.35], [0.335, 0.186, 5.4], [0.366, 0.235, 5.45], [0.395, 0.294, 5.5], [0.416, 0.336, 5.5], [0.44, 0.292, 5.5], [0.466, 0.235, 5.5], [0.5, 0.145, 5.5], [0.535, 0.07, 5.4], [0.575, 0.015, 5.2]] },
  // Its spurs, which come down toward the lake with a cirque between each two.
  { steep: 1.35, line: [[0.416, 0.336, 5.5], [0.408, 0.21, 4.8], [0.385, 0.1, 4.2], [0.37, 0.03, 3.5]] },
  { steep: 1.3, line: [[0.236, 0.21, 5.3], [0.232, 0.12, 4.7], [0.212, 0.04, 3.9]] },
  { steep: 1.3, line: [[0.305, 0.188, 5.35], [0.318, 0.1, 4.7], [0.31, 0.04, 4]] },
  { steep: 1.3, line: [[0.466, 0.215, 5.5], [0.478, 0.11, 4.8], [0.47, 0.03, 4]] },
  // Wooded foothills before it, so that it does not stand on the water.
  { steep: 0.55, line: [[0.05, 0.01, 3.9], [0.085, 0.024, 4], [0.12, 0.03, 4], [0.18, 0.024, 3.9], [0.25, 0.036, 3.9], [0.33, 0.028, 3.9], [0.42, 0.038, 3.9], [0.5, 0.03, 4], [0.57, 0.02, 4.1]] },
  // And behind it, further off, the range goes on.
  { steep: 1.2, line: [[0.4, 0.05, 9.4], [0.47, 0.085, 9.6], [0.505, 0.07, 9.6], [0.548, 0.1, 9.8], [0.575, 0.078, 9.8], [0.61, 0.05, 9.6], [0.65, 0.02, 9.2]] },
  // To the left, further off and lower: a broken range that is not its mirror image.
  { steep: 1.2, line: [[-0.53, 0.012, 9], [-0.47, 0.05, 9.4], [-0.43, 0.082, 9.6], [-0.39, 0.064, 9.6], [-0.335, 0.112, 9.8], [-0.31, 0.098, 9.8], [-0.27, 0.06, 9.6], [-0.225, 0.071, 9.4], [-0.17, 0.03, 9], [-0.12, 0.01, 8.6]] },
  { steep: 1, line: [[-0.335, 0.112, 9.8], [-0.32, 0.06, 8.8], [-0.3, 0.02, 7.8]] },
  { steep: 1, line: [[-0.43, 0.082, 9.6], [-0.44, 0.04, 8.8], [-0.43, 0.014, 8]] },
] };
/** Between these, along the horizon, the wall goes over in the range to the right of it. */
export const GOES_ON = [0.5, 0.56] as const;
/** So high up in the south the low land reaches. What stands over it is the one mountain there. */
export const LOW = 0.016;
// Where the lake goes on: a tongue of land from the left, one from the right, and so on, each further off than the one before it.
const SOUTH: Strip = { turn: 0.519, half: 0.36, up: 0.108, rows: 152, near: 4, far: 24, rough: 0.45, ridges: [
  { steep: 0.5, line: [[-0.36, 0.013, 4.7], [-0.27, 0.0135, 4.8], [-0.2, 0.011, 4.8], [-0.15, 0.008, 4.7], [-0.115, 0.003, 4.6]] },
  { steep: 0.5, line: [[0.36, 0.013, 7.4], [0.16, 0.0145, 7.6], [0.06, 0.014, 7.6], [-0.02, 0.0125, 7.5], [-0.08, 0.0095, 7.4], [-0.125, 0.003, 7.2]] },
  { steep: 0.5, line: [[-0.36, 0.017, 11.5], [-0.25, 0.018, 11.5], [-0.17, 0.0165, 11.5], [-0.1, 0.0145, 11.4], [-0.035, 0.0105, 11.2], [0.01, 0.004, 11]] },
  { steep: 0.45, line: [[0.3, 0.016, 16], [0.05, 0.0175, 16], [-0.03, 0.017, 16], [-0.09, 0.0163, 16], [-0.15, 0.018, 16.2], [-0.23, 0.0165, 16], [-0.36, 0.0185, 16]] },
  // It leans: a face toward the open water, and a long back away from it.
  { steep: 2.4, line: [[-0.027, 0.011, 19.6], [-0.012, 0.024, 19.8], [0.009, 0.054, 20], [0.025, 0.092, 20], [0.033, 0.099, 20], [0.053, 0.089, 20], [0.075, 0.082, 20], [0.105, 0.058, 20], [0.127, 0.071, 20], [0.153, 0.05, 20], [0.183, 0.032, 19.8], [0.283, 0.018, 19.6], [0.333, 0.012, 19.4]] },
  { steep: 1.5, line: [[0.033, 0.099, 20], [0.043, 0.06, 19], [0.033, 0.025, 17.8]] },
  { steep: 1.5, line: [[0.127, 0.071, 20], [0.121, 0.045, 19], [0.103, 0.02, 17.8]] },
] };
// The fjäll in the east, in the far north only. From the left: a long slope up to a saw of teeth and the great summit, which falls off
// to a valley due east that is open down to the water, so that the sun comes up in it when day and night are as long. On the other
// side of it, further off, a lower range with two heads, and then low hills.
const EAST: Strip = { turn: 0.215, half: 0.7, up: 0.36, rows: 376, near: 3.1, far: 12.5, rough: 0.85, valley: 0.243, ridges: [
  { steep: 1.5, line: [[-0.52, 0.012, 6], [-0.42, 0.035, 6.2], [-0.33, 0.092, 6.4], [-0.26, 0.17, 6.5], [-0.205, 0.235, 6.5], [-0.18, 0.272, 6.6], [-0.155, 0.236, 6.6], [-0.105, 0.284, 6.6], [-0.062, 0.322, 6.6], [-0.035, 0.3, 6.6], [0.0, 0.338, 6.6], [0.026, 0.29, 6.6], [0.05, 0.235, 6.5], [0.09, 0.16, 6.4], [0.135, 0.09, 6.2], [0.18, 0.035, 5.9]] },
  // Its spurs, with a cirque between each two.
  { steep: 1.25, line: [[-0.18, 0.272, 6.6], [-0.2, 0.16, 5.7], [-0.215, 0.05, 4.7]] },
  { steep: 1.25, line: [[-0.062, 0.322, 6.6], [-0.085, 0.18, 5.7], [-0.075, 0.05, 4.6]] },
  { steep: 1.25, line: [[0.0, 0.338, 6.6], [0.03, 0.19, 5.7], [0.055, 0.05, 4.7]] },
  { steep: 1.1, line: [[-0.33, 0.092, 6.4], [-0.35, 0.03, 5.2]] },
  // The range on the other side of the valley.
  { steep: 1.7, line: [[0.262, 0.03, 9.8], [0.29, 0.1, 10], [0.318, 0.158, 10.2], [0.345, 0.146, 10.2], [0.38, 0.182, 10.2], [0.402, 0.142, 10.2], [0.43, 0.118, 10.1], [0.462, 0.132, 10.1], [0.49, 0.1, 10], [0.53, 0.068, 9.8], [0.565, 0.074, 9.7], [0.61, 0.035, 9.4], [0.66, 0.015, 9]] },
  { steep: 1.1, line: [[0.318, 0.158, 10.2], [0.315, 0.08, 9], [0.31, 0.03, 7.8]] },
  { steep: 1.1, line: [[0.38, 0.182, 10.2], [0.4, 0.09, 9], [0.41, 0.03, 7.8]] },
  // And one that looks over the great one's shoulder, far behind.
  { steep: 1.1, line: [[0.08, 0.1, 11.2], [0.125, 0.135, 11.4], [0.155, 0.105, 11.4], [0.185, 0.06, 11.2], [0.205, 0.025, 11]] },
  // Wooded foothills, which leave the valley's mouth free.
  { steep: 0.55, line: [[-0.6, 0.014, 4.2], [-0.46, 0.022, 4.3], [-0.3, 0.034, 4.3], [-0.12, 0.028, 4.2], [0.02, 0.034, 4.2], [0.12, 0.02, 4.2], [0.18, 0.008, 4.2]] },
  { steep: 0.5, line: [[0.27, 0.008, 4.8], [0.36, 0.024, 4.9], [0.47, 0.03, 4.9], [0.58, 0.018, 4.8], [0.66, 0.01, 4.7]] },
] };
export const STRIPS = [NORTH, SOUTH, EAST];
/** How many columns every strip has. */
export const COLUMNS = 1408;
/** How many rows they have together, one strip over the other. */
export const ROWS = STRIPS.reduce((n, s) => n + s.rows, 0);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const GRID = (() => {
  // Numbers that are the same every time, one to a corner of a grid that comes again after 256 steps.
  const all = new Float32Array(65536);
  let seed = 20261222;
  for (let i = 0; i < all.length; i++) {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
    all[i] = ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  }
  return all;
})();
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const p = (i & 255) | ((j & 255) << 8), q = (i & 255) | (((j + 1) & 255) << 8), p1 = ((i + 1) & 255) | (p & 65280), q1 = ((i + 1) & 255) | (q & 65280);
  const low = GRID[p]! + (GRID[p1]! - GRID[p]!) * u, high = GRID[q]! + (GRID[q1]! - GRID[q]!) * u;
  return low + (high - low) * v;
}

/** The ridges of a strip as pieces on the map, in kilometres: from where to where, and how high at both ends. */
const pieces = (s: Strip) => s.ridges.flatMap(({ steep, line }) => line.slice(1).map((to, i) => {
  const [a, b] = [line[i]!, to].map(([x, up, away]) => [away * Math.tan(x / FLAT), away, (up * away) / FLAT]) as [number[], number[]];
  // Further off than this there is nothing left of it.
  const most = Math.max(a[2]!, b[2]!), reach = ((most + 0.12) / steep) * Math.log(most / 0.02);
  return { x: a[0]!, z: a[1]!, h: a[2]!, dx: b[0]! - a[0]!, dz: b[1]! - a[1]!, dh: b[2]! - a[2]!, long: (b[0]! - a[0]!) ** 2 + (b[1]! - a[1]!) ** 2, steep,
    left: Math.min(a[0]!, b[0]!) - reach, right: Math.max(a[0]!, b[0]!) + reach, near: Math.min(a[1]!, b[1]!) - reach, far: Math.max(a[1]!, b[1]!) + reach };
}));
type Piece = ReturnType<typeof pieces>[number];

/** The valley the waterfall comes out of: its floor hangs high over the lake, and ends at a cliff. */
const HANGS = (() => { const z = 4.62; return { z, x: z * Math.tan(FALLS.x / FLAT), h: (FALLS.top * z) / FLAT }; })();

/** How high the ground is at a place on the map, in kilometres. */
function ground(x: number, z: number, all: Piece[], rough: number, near: number, ends: number, falls: boolean, seen: number, valley: number): number {
  // Where it comes to nothing at the ends and due north there is nothing to work out.
  const wide = Math.abs((x / z) * FLAT);
  if (wide > ends || z < near * 1.02) return 0;
  // The ridges wind, and so do the gullies down their sides.
  const wx = x + 0.2 * (noise(x * 1.7 + 9, z * 1.7) - 0.5) + 0.07 * (noise(x * 5.1, z * 5.1 + 40) - 0.5), wz = z + 0.34 * (noise(x * 1.5 + 70, z * 1.5 + 3) - 0.5) + 0.1 * (noise(x * 4.7 + 20, z * 4.7) - 0.5);
  let h = 0;
  for (const p of all) {
    if (wx < p.left || wx > p.right || wz < p.near || wz > p.far) continue;
    const ox = wx - p.x, oz = wz - p.z, t = clamp((ox * p.dx + oz * p.dz) / p.long), ex = ox - p.dx * t, ez = oz - p.dz * t, top = p.h + p.dh * t;
    if (top <= h) continue;
    // Steep at the top, and less so toward the foot, where what has come down lies.
    const here = top * Math.exp((-p.steep * Math.sqrt(ex * ex + ez * ez)) / (top + 0.12)) - 0.02;
    if (here > h) h = here;
  }
  if (h <= 0) return 0;
  // What stands well behind nearer and higher ground is not seen, and needs no gullies.
  if (h < seen && !(falls && Math.abs(x / z - HANGS.x / HANGS.z) < 0.12)) return h * 0.8;
  // Gullies with sharp ribs between them, coarse and fine, cut into it. They only take away.
  let cut = 0, much = 0.5, f = 2.3;
  for (let i = 0; i < 6; i++) {
    const n = Math.abs(2 * noise(x * f + i * 37, z * f * 0.8 + i * 17) - 1);
    cut += much * (i < 3 ? n : n * (0.5 + cut));
    much *= 0.52; f *= 2.13;
  }
  // Less so at the very top, which is one great head and not a bundle of needles.
  h *= 1 - rough * (0.36 - 0.2 * step(1.1, 1.6, h)) * (1 - Math.min(1, cut * 1.25));
  if (falls) {
    const k = Math.abs(x - HANGS.x - 0.1 * (z - HANGS.z)) / 0.13, back = z - HANGS.z;
    if (k < 2.4 && back > -1.1) {
      // Round in the bottom, as the ice left it, and before it a wall that drops straight down.
      const wild = 0.05 * (cut - 0.5), low = (FALLS.foot * (z - 0.25)) / FLAT, floor = back > 0 ? HANGS.h + 0.12 * back + 0.09 * k * k : mix(HANGS.h, low, step(0, 0.3, -back)) + wild * Math.min(1, -back * 9) + 0.12 * k * k * low;
      h = back > 0 ? Math.min(h, mix(floor, h, Math.max(step(1.1, 2.2, k), step(0.12, 0.42, back)))) : mix(floor, h, Math.max(step(0.45, 1.5, k + 0.8 * (cut - 0.5)), step(0.55, 1.1, -back)));
    }
  }
  if (!Number.isNaN(valley)) {
    // The ice went out this way: a wide trough with a flat floor, and walls that get steeper as they rise.
    const w = Math.max(0, Math.abs((x / z) * FLAT - valley - 0.03 * (noise(z * 0.7, 5) - 0.5)) - 0.026 + 0.03 * (cut - 0.5)), floor = (z / FLAT) * (0.006 + 0.9 * w + 9 * w * w);
    const k = clamp(0.5 + (h - floor) / 0.24);
    h = mix(h, floor, k) - 0.06 * k * (1 - k);
  }
  // It begins at the water's edge.
  // The valley due north is open all the way down to the water, for the midnight sun.
  const from = wide + 0.05 * (noise(x * 3.1, z * 3.1 + 8) - 0.5) + 0.024 * (cut - 0.5);
  // And it comes down before the strip ends, or it would be cut off there.
  return h * step(near * 1.02, near * 1.24, z) * step(ends - 0.04, ends - 0.1, from) * (falls ? step(0.045, 0.14, from) : 1);
}

/** Works the picture out a few columns at a time, so that nothing has to wait for it. Its rows go from the bottom up. Each
 *  point says how much a slope leans to the right and how much up, 128 for not at all, how deep in a gully it is, 128 for neither
 *  that nor on a rib, and last how near it stands: 0 is sky, 128 the farthest and 255 the nearest. */
export class Peaks {
  readonly pixels = new Uint8Array(COLUMNS * ROWS * 4);
  #strip = 0;
  #column = 0;
  #from = 0;
  #all: Piece[] = [];
  #lines: Float32Array[] = [];
  get done() { return this.#strip >= STRIPS.length; }
  /** Goes on for about so many milliseconds. True when all of it is there. */
  advance(ms = Infinity): boolean {
    const until = performance.now() + ms;
    while (!this.done) {
      this.#next();
      if (performance.now() > until) break;
    }
    return this.done;
  }
  static readonly DEEP = 280;
  #next() {
    const s = STRIPS[this.#strip]!, n = Peaks.DEEP, AHEAD = 5;
    if (!this.#all.length) this.#all = pieces(s);
    // The ground along one way out, near to far, in steps that grow with the distance.
    const at = this.#lines.length, X = ((at + 0.5) / COLUMNS * 2 - 1) * s.half, slope = Math.tan(X / FLAT), line = new Float32Array(n), all = this.#all;
    if (at < COLUMNS) {
      let top = 0;
      for (let i = 0; i < n; i++) {
        const z = s.near * (s.far / s.near) ** (i / (n - 1));
        line[i] = ground(z * slope, z, all, s.rough, s.near, s.half, s === NORTH, 0.85 * top * z, s.valley ?? NaN);
        top = Math.max(top, line[i]! / z);
      }
      this.#lines.push(line);
    }
    const c = this.#column;
    if (this.#lines.length > Math.min(COLUMNS - 1, c + AHEAD)) {
      this.#paint(s, c);
      this.#column++;
    }
    if (this.#column < COLUMNS) return;
    this.#from += s.rows; this.#strip++; this.#column = 0; this.#lines = []; this.#all = [];
  }
  #paint(s: Strip, c: number) {
    const n = Peaks.DEEP, line = this.#lines[c]!, side = (k: number) => this.#lines[Math.min(COLUMNS - 1, Math.max(0, c + k))]!, l = side(-1), r = side(1), l5 = side(-5), r5 = side(5), grow = (s.far / s.near) ** (1 / (n - 1));
    const wide = (2 * s.half) / COLUMNS / FLAT, put = (row: number, v: number[], on: number) => {
      const k = ((this.#from + row) * COLUMNS + c) * 4;
      this.pixels[k] = v[0]!; this.pixels[k + 1] = v[1]!; this.pixels[k + 2] = v[2]!; this.pixels[k + 3] = v[3]! * on;
    };
    let top = 0, z = s.near, last = [128, 200, 128, 255], row = 0, seen = s.near, base = -99;
    for (let i = 1; i < n - 1; i++) {
      z *= grow;
      const up = (line[i]! / z) * FLAT / s.up * s.rows;
      if (up <= top || line[i]! <= 0) continue;
      // Which way the ground leans, and how it lies to what is round it.
      const across = ((r[i]! - l[i]!) / (2 * wide * z)) * (s === SOUTH ? 1.8 : 1), out = (line[i + 1]! - line[i - 1]!) / (z * (grow - 1 / grow)), long = 1 / Math.sqrt(1 + across * across + out * out);
      const round = (l5[i]! + r5[i]! + line[Math.max(0, i - 6)]! + line[Math.min(n - 1, i + 6)]!) / 4 - line[i]!;
      // In the south mist lies in the valley behind each ridge, so its crest stands out against the pale foot of the next. The
      // air is clear round the mountain's head, and its two sides lean more than they do, or the light on them would not be told apart.
      if (s === SOUTH) { if (z > seen * 1.1) base = top; seen = z; }
      const south = s === SOUTH, high = south ? step(0.036, 0.08, (line[i]! / z) * FLAT) : 0, mist = south ? 0.4 * Math.exp(-(top - base) / 5) - 0.3 * high : 0;
      const off = (Math.log(z / s.near) / Math.log(s.far / s.near)) ** (south ? 1.35 : 1);
      const now = [clamp(128 - 127 * across * long, 0, 255), clamp(128 + 127 * long, 0, 255), clamp(128 + (900 * round) / z * 5 + 92 * high, 0, 255), 128 + 127 * clamp(1 - off - mist)];
      const from = top;
      for (; row < s.rows && row + 0.5 <= up; row++) { const k = clamp((row + 0.5 - from) / Math.max(up - from, 0.5)); put(row, [0, 1, 2, 3].map((j) => mix(last[j]!, now[j]!, up - from > 3 && z > s.near * 1.02 && from > 0 && k < 1 ? 0.5 + 0.5 * k : 1)), 1); }
      last = now; top = up;
    }
    // Over the top the colours go on, so that nothing dark is mixed in at the edge, with only as much of the last row covered as there is.
    for (let i = 0; row + i < s.rows && i < 6; i++) put(row + i, last, i ? 0 : clamp(top - row + 0.5 - 0.5));
  }
}

const rad = Math.PI / 180;
/** How high the lowest sun of the year stands at its lowest that way, in degrees: from north, 0 to 180. Below -0.833 it never gets there. */
export function lowestSun(lat: number, from: number): number {
  const f = lat * rad, c = Math.cos(f) * Math.cos(from * rad), R = Math.hypot(Math.sin(f), c), dec = Math.sin(23.44 * rad) * (from < 90 ? 1 : -1);
  return (Math.asin(clamp(dec / R, -1, 1)) - Math.atan2(c, Math.sin(f))) / rad;
}
/** How much room there is under the sun for what stands there, up from the horizon, when it is `a` degrees up. It is never more than how high
 *  the sun is seen, and in most places less: the mountains keep the size they were given and leave some sky over them. */
const roomUnder = (a: number, lat: number) => (a + 0.833) * Math.min(DEGREE, 0.57 / (90 - Math.max(0, Math.abs(lat) - 23.44)));
/** How tall the mountains stand at a latitude, as a part of what they are drawn: the wall to the right of north, what is to the left of
 *  it, and the mountain in the south, as far as it stands over `LOW`, and last where the range
 *  goes on to the right of the wall, which the summer sunrise reaches first. After them the fjäll in the east, which stands in the far north
 *  only: further south the sunrise is there on every day of the year, and is left open. Where the noon sun stands in the north they stay under its path. In the far north the summer sun comes
 *  down over the left ones, so those are not there; the wall is, and the sun goes behind it for a while after midnight. */
export function peaksAt(lat: number): [wall: number, left: number, south: number, right: number, east: number] {
  const north = Math.abs(lat) < 50 || lat < 0 ? clamp((roomUnder(lowestSun(lat, 14), lat) - 0.06) / 0.262) : 1;
  // Where it is warm all year they are hills with a forest on them.
  const warm = 1 - 0.6 * (1 - step(35, 37, Math.abs(lat))), left = lat > 0 ? 1 - step(61, 61.8, lat) : 1;
  // What is in the south stands right under the path of the lowest noon sun.
  const south = lat > -60 ? clamp((roomUnder(lowestSun(lat, 170), lat) - 0.0288 - LOW) / 0.082, 0.03, 1) : 0.03;
  return [Math.min(north, warm), Math.min(north, warm) * left, lat < 0 ? Math.min(1, south) : south, Math.min(north, warm) * (lat > 0 ? 1 - step(59.8, 60.8, lat) : 1), step(61.5, 66.5, lat)];
}

/** How high the mountains stand in every column of each strip, as they are worked out, in picture heights up from the horizon. */
export const crests = (pixels: Uint8Array): Float32Array[] => STRIPS.map((s, i) => {
  const from = STRIPS.slice(0, i).reduce((n, k) => n + k.rows, 0);
  return Float32Array.from({ length: COLUMNS }, (_, c) => {
    const near = (row: number) => (row < 0 ? 0 : pixels[((from + row) * COLUMNS + c) * 4 + 3]!);
    let row = s.rows - 1;
    while (row >= 0 && !near(row)) row--;
    // The last row is only as strong as it is covered.
    return row < 0 ? 0 : ((row + Math.min(1, near(row) / Math.max(1, near(row - 1)))) / s.rows) * s.up;
  });
});
/** How high they stand at a latitude that way, 0 to 1 round from north: what the shader's `rocksAt` shows. */
export function standing(lines: readonly Float32Array[], tall: ReturnType<typeof peaksAt>, turn: number): number {
  for (const [i, s] of STRIPS.entries()) {
    const x = ((((turn - s.turn + 0.5) % 1) + 1) % 1 - 0.5) * ROUND;
    if (Math.abs(x) >= s.half) continue;
    const at = clamp((x / s.half + 1) / 2 * COLUMNS - 0.5, 0, COLUMNS - 1), c = Math.floor(at), line = lines[i]!, h = mix(line[c]!, line[Math.min(COLUMNS - 1, c + 1)]!, at - c);
    if (s === EAST) return h * tall[4];
    return i ? Math.min(h, LOW) + Math.max(0, h - LOW) * tall[2] : h * (x > 0 ? mix(tall[0], tall[3], step(GOES_ON[0], GOES_ON[1], x)) : tall[1]);
  }
  return 0;
}
/** 1 where land may stand that way, and down to 0 before its strip ends: the land is gone 0.93 of the way out, and what it does to the light may not stop at once. */
const within = (turn: number): number => Math.max(...STRIPS.map((s) => 1 - step(0.75, 0.92, Math.abs(((((turn - s.turn + 0.5) % 1) + 1) % 1 - 0.5) * ROUND) / s.half)));
/** What the mountains do to a lamp in the sky, the sun or the moon, that stands that way and so high, `wide` and `high` from its middle to
 *  its edges: how much of its light they take, 0 to 1, which is as much as they cover of its disc, how far from its middle the middle of what is left of it is, and how much its light
 *  comes from behind something tall. Low land far off is no mountain: nothing is seen against the light there.
 *  The horizon itself is not theirs. */
export function cover(lines: readonly Float32Array[], tall: ReturnType<typeof peaksAt>, turn: number, up: number, wide: number, high: number): { part: number; x: number; y: number; behind: number } {
  let all = 0, left = 0, x = 0, y = 0, top = 0;
  for (let i = 0; i < 48; i++) {
    const u = (i + 0.5) / 24 - 1, half = high * Math.sqrt(1 - u * u), crest = standing(lines, tall, turn + (u * wide) / ROUND), foot = crest > 0 ? clamp(crest - up, -half, half) : -half;
    all += 2 * half; left += half - foot;
    x += (half - foot) * u * wide; y += (half - foot) * (half + foot) / 2;
    top = Math.max(top, crest);
  }
  const open = left / all;
  // With the last of it the place goes back to its middle, so that nothing jumps when it is gone.
  const much = step(0.022, 0.045, top), k = left > 0 ? much * step(0, 0.02, open) / left : 0;
  // Low land takes the light when the middle of the lamp goes down behind it, a little at a time, as the shore's own hills do.
  const here = standing(lines, tall, turn), low = here > 0 ? within(turn) * step(0.06, 1, 0.5 + (here - up) / 0.0226) : 0;
  return { part: mix(low, 1 - open, much), x: x * k, y: y * k, behind: (1 - open) * much };
}
