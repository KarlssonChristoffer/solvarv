import { SEATS } from "./trees.js";
import { dice } from "./air.js";

/** What lives in the trees of the day view: squirrels, small birds and a woodpecker by day, crows on the
 *  near point, and an owl at night. Each is worked out from the clock alone, so the same moment always
 *  has the same animals in the same places. They sit and climb on the trees that the scene draws, so
 *  where those stand is worked out here as it is there. */

const TAU = 2 * Math.PI;
const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
const ramp = (from: number, to: number, v: number) => clamp((v - from) / (to - from));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const fract = (v: number) => v - Math.floor(v);
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const step = (from: number, to: number, v: number) => ease((v - from) / (to - from));

// ---- The trees, as in the scene ----

/** The scene's `hash`, with the graphics card's shorter numbers. */
export function hash(x: number, y: number): number {
  const f = Math.fround;
  const cut = (v: number) => f(v - Math.floor(v));
  const a = cut(f(f(x) * f(123.34))), b = cut(f(f(y) * f(456.21)));
  const d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32))));
  return cut(f(f(a + d) * f(b + d)));
}
const one = (x: number) => { const i = Math.floor(x), f = ease(x - i); return mix(hash(i, 7), hash(i + 1, 7), f); };

/** Picture heights once round the horizon, how high in the picture the horizon is, and how far under it the point's waterline is. */
const ROUND = 6.4, SHORE = 0.36;
export const POINT_DEEP = 0.035;
/** How far a metre reaches in the picture, on the ground that far under the horizon. */
const metre = (deep: number) => deep / 1.7;
const CAMP_X = 0.3, CAMP_SPAN = 0.28, CAMP_DEEP = 0.105;
/** The way to the near point's foot, in turns. */
const CAPE = 0.336;

/** How high in the picture the headland reaches at a place along it, `u` turns from north and `X` picture heights. */
export function groundAt(u: number, X: number): number {
  const out = step(0.095, 0.21, u);
  return (SHORE + 0.004 + 0.004 * one(X * 5 + 2)) * (1 - out ** 1.5) - out * (1 - out) * 4 * (0.012 * one(X * 11) + 0.04 * one(X * 5.3 + 5) + 0.07 * one(X * 2.2 + 1)
    + 0.085 * (one(X * 11 + 3) - 0.5) + 0.03 * (one(X * 27) - 0.5) + 0.01 * (one(X * 71) - 0.5));
}

/** The scene's `noise`. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = ease(x - i), at = (a: number, b: number) => hash(a & 255, b & 255);
  return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), ease(y - j));
}
const HEARTH_X = 0.5, HEARTH_DEEP = 0.125;
/** If something that far under the horizon would stand out in the bay to the north, as in the scene. */
export const drowned = (at: number, deep: number) => Math.abs(at) < ROUND * (at < 0 ? mix(0.052, 0.036, step(0.1, 0.14, deep)) : mix(0.106, 0.034, step(0.04, 0.092, deep))) && deep < 0.185;
/** How high the plants of one row stand at a place, in picture heights, as `growth` in the scene has them. */
function rowAt(x: number, r: number): number {
  const near = 2 ** (r / 6), tall = 0.2 * near, wide = 1.6 * tall, cell = x / wide + 7.3 * hash(r, 201), i = Math.floor(cell), h = hash(i, r + 211);
  const fx = ((i + 0.5 - cell) * wide + x) * 1.7 / near, fy = 1.73 / near;
  const bare = noise(fx * 0.45 + 3, fy * 0.45 + 3) - 0.3 - 0.12 * h;
  if (bare < 0 || Math.hypot(fx - (HEARTH_X * 1.7) / HEARTH_DEEP, fy - 1.73 / HEARTH_DEEP) < 2.7) return 0;
  return tall * Math.max(0, (0.55 + 0.3 * h) * (1 - 4.2 * (cell - i - 0.5) ** 2) + 0.25 * ((h * 31) % 1));
}
/** How high what lives on the ground goes over it there, in picture heights: it follows the plants up and
 *  down, on their lower twigs, so that their tops hide its feet. On open ground and on snow that is 0. */
export function footing(x: number, deep: number, frost: number): number {
  if (frost > 0.5) return 0;
  const r = Math.log2(deep + 0.02) * 6, n = Math.floor(r), m = metre(deep);
  // It takes no notice of each leaf, only of how high they are round about.
  const round = (row: number) => [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].reduce((sum, off) => sum + rowAt(x + off * m, row), 0) / 7;
  return 0.55 * mix(round(n + 1), round(n + 2), r - n);
}

/** A near pine on the headland: where along the horizon from north it stands, in picture heights, how
 *  far under the horizon its foot is, how tall it is in the picture, and its own two numbers. */
export interface Pine { which: number; at: number; deep: number; tall: number; h: number; g: number; camp: boolean }
export const PINES: Pine[] = Array.from({ length: 10 }, (_, i) => i - 5).flatMap((n) => {
  const camp = n === 1 || n === 2;
  const h = camp ? 0.42 + 0.2 * (n - 1) : hash(n, 61), g = camp ? 0.47 + 0.06 * (n - 1) : hash(n, 62);
  const at = camp ? CAMP_X + CAMP_SPAN * (n - 1) : (n + 0.5 + (h - 0.5) * 0.7) * 0.27, u = Math.abs(at) / ROUND;
  if (!camp && step(0.03, 0.05, u) * (1 - step(0.12, 0.2, u)) < 0.2 + 0.6 * hash(n, 63)) return [];
  const deep = camp ? CAMP_DEEP : SHORE - Math.min(groundAt(u, at) * (0.5 + 0.4 * g), SHORE - 0.045);
  return [{ which: n < 0 ? n + 4 : n + 2, at, deep, tall: deep * (3.9 + 2.6 * h), h, g, camp }];
});
/** Where the middle of a pine's stem is when no wind blows, and half how wide it is, `t` of its way up. */
const stemAt = (p: Pine, t: number) => p.at + p.tall * (p.g - 0.5) * (0.1 * Math.sin(t * 2.6 + p.h * 6) + 0.12 * t);
const stemHalf = (p: Pine, t: number) => p.tall * 0.017 * (1 - 0.5 * t) * (1 - 0.8 * step(0.64, 0.95, t)) * (1 + Math.exp(-t * 84) + 0.35 * Math.exp(-t * 42));

/** A place to sit: along the horizon and up in the picture, how far under the horizon the ground there
 *  is, and how the wind moves it: how far, by the gust where, and the tree's own number. */
export interface Perch { x: number; y: number; deep: number; sway: number; gust: number; own: number;
  /** How steep it is there, up to the right, and how much of it there is to hold on to, along it. */
  slope: number; room: number; on: "stub" | "limb" | "top" | "ground" }
/** How far from the middle of its stem a dead stub reaches, `m` for which of the two, and where on it a bird sits: about the middle of what
 *  comes out from behind the stem, before the broken end. */
export function stubOf(p: Pine, m: number) {
  const side = fract(p.h * 9 + m * 0.5) > 0.5 ? 1 : -1, t = 0.42 + 0.12 * m + 0.1 * fract(p.h * (5 + m)), long = p.tall * (0.018 + 0.022 * fract(p.g * 7 + m));
  const half = stemHalf(p, t), far = half + 0.5 * Math.max(0, 0.85 * long - half);
  return { side, t, long, far, up: 0.38 * far + 0.0027 * p.tall * (1 - 0.45 * Math.min(1, far / long)) };
}
/** Where a place on a grown pine is, to the side of its stem: the crown is as wide as the scene has it, and less so close to the stem. */
const widened = (p: Pine, x: number) => {
  let at = Math.abs(x);
  for (let i = 0; i < 6; i++) at = Math.abs(x) * mix(1, 0.92 + 0.2 * fract(p.h * 5), step(0.012, 0.06, at));
  return at * Math.sign(x);
};
/** How steep the boughs are at each of the SEATS in the camp's two pines, up to the right before the tree is mirrored. A bough bends, and
 *  a seat is only a place on it, so it is measured on the grown trees: if they are grown otherwise, measure again. */
export const STEEP: Record<number, number[]> = { 3: [0.03, 0.58, -0.11, 0.51, 0.41], 4: [-0.39, 0.09, -0.2, 0.02, -0.81, -1.08] };
export const PERCHES: Perch[] = PINES.flatMap((p) => {
  const foot = SHORE - p.deep, out: Perch[] = [];
  // The dead stubs of the boughs it has shed.
  for (const m of [0, 1]) {
    const { side, t, long, far, up } = stubOf(p, m);
    // Of some there is only the end to see, and nobody could sit on that.
    const room = 0.85 * long - stemHalf(p, t);
    if (room > 0.0035 * p.tall) out.push({ x: stemAt(p, t) + side * far, y: foot + t * p.tall + up, deep: p.deep, sway: 0.034 * p.tall * t * t, gust: p.at, own: p.h, slope: 0.38 * side, room, on: "stub" });
  }
  // In the crowns of the camp's two pines the lower limbs are bare near the stem, and free to sit on.
  if (p.camp) for (const [i, seat] of SEATS[p.which]!.entries()) {
    const x = widened(p, seat.x * (p.g < 0.5 ? -1 : 1)), y = foot + seat.y * p.tall, at = stemAt(p, seat.y) + x * p.tall;
    // Not right by another place, or two birds would sit in each other.
    if (out.some((other) => Math.hypot(other.x - at, other.y - y) < metre(p.deep) * 0.4)) continue;
    out.push({ x: at, y, deep: p.deep, sway: 0.034 * p.tall * seat.y ** 2, gust: p.at, own: p.h, slope: STEEP[p.which]![i]! * (p.g < 0.5 ? -1 : 1), room: 0.05 * p.tall, on: "limb" });
  }
  // And on the ground at its foot.
  for (const side of [-1, 1]) {
    const x = p.at + side * metre(p.deep) * (0.9 + 0.5 * p.g);
    // Some stand so near the shore that there is water on the one side.
    // And between the camp's two the fire burns.
    if (Math.abs(x - HEARTH_X) < 0.09 && Math.abs(p.deep - HEARTH_DEEP) < 0.05) continue;
    if (foot + 0.015 < groundAt(Math.abs(x) / ROUND, x) && !drowned(x, p.deep + 0.004)) out.push({ x, y: foot - 0.004, deep: p.deep + 0.004, sway: 0, gust: 0, own: 0, slope: 0, room: 1, on: "ground" });
  }
  return out;
});
/** The tops of the near spruces at the forest's edge. */
for (let n = -5; n < 5; n++) {
  const h = hash(n, 55), g = hash(n, 56), at = (n + 0.5 + (h - 0.5) * 0.6) * 0.21, u = Math.abs(at) / ROUND;
  if (step(0.045, 0.07, u) * (1 - step(0.1, 0.16, u)) < 0.25 + 0.6 * hash(n, 57)) continue;
  const deep = 0.03 + 0.055 * h, tall = (0.42 + 0.4 * g) * (at < 0 ? 0.8 : 1);
  if (drowned(at, deep)) continue;
  PERCHES.push({ x: at, y: SHORE - deep + tall * 0.985, deep, sway: 0.035 * tall * (0.6 + 0.8 * h), gust: at, own: fract(55 * 0.37), slope: 0, room: 0, on: "top" });
}
/** The tops of the spruces on the near point that stand clear of the others: across and up from its foot, in its own size. */
const TOPS = Array.from({ length: 12 }, (_, n) => {
  const h = hash(n, 5), at = n < 5 ? n * 0.052 + 0.026 * h : (n - 5) * 0.04 - 0.012 + 0.016 * h;
  const tall = n < 5 ? 0.13 + 0.09 * h : (0.09 + 0.18 * hash(n, 9)) * (1 - 0.07 * (n - 5));
  return { x: at + tall * 0.05 * (hash(n, 21) - 0.5) * Math.sin(2.4 + h * 6), y: 0.006 + 0.012 * Math.exp(-(((at - 0.06) / 0.2) ** 2)) + tall, sway: tall * 0.05, at, own: h };
}).filter((top, i, all) => all.every((other, j) => i === j || other.y < top.y || Math.abs(other.x - top.x) > 0.01 + 0.25 * (other.y - top.y)));

// ---- What lives there ----

export const SQUIRREL = 1, SONGBIRD = 0, OWL = 2, PECKER = 3;
/** The coats of the small birds. */
export const TIT = 0, BULLFINCH = 1, CHAFFINCH = 2, CROW = 3;

/** One animal, as seen from the shore. */
export interface Creature {
  kind: number;
  /** Along the horizon from north, up in the picture, both in picture heights, and how far under the horizon the ground it is over is. */
  x: number; y: number; deep: number;
  /** How long its body is, in picture heights. */
  size: number;
  /** The way its nose points, in radians up from the right, and which side of that its back is, 1 or -1. */
  turn: number; back: number;
  /** Its limbs: where the legs are in their stride or the wings in their beat, -1 to 1. */
  limb: number;
  /** How much it flies, or for a squirrel sits up, 0 to 1. */
  mood: number;
  /** What it does with its head or its tail, -1 to 1. */
  look: number;
  coat: number;
  sway: number; gust: number; own: number;
  /** While it goes round behind a stem: how far to the right of it the stem's middle is, and half how wide that is.
   *  With 0 for the latter it is behind nothing, and the former is how steep that is which it sits on, up to the right. */
  hidden: { aside: number; half: number } | null;
  /** If it is down among the plants, and those nearer than it hide some of it. */
  among: boolean;
  show: number;
}

export interface Wilds {
  /** How high the sun stands, in degrees. */
  sun: number;
  /** Rain or falling snow, wind, fog and thunder, each 0 to 1. */
  falling: number; wind: number; fog: number; thunder: number;
  /** How white the ground is, 0 to 1. */
  frost: number;
  /** How tall trees grow there, 0 to 1: none do where it is always cold, and others where it is always warm. */
  trees: number;
  /** How large the near point is drawn. */
  point: number;
}

/** How long a squirrel's round is: down one tree, over the ground and up the next. */
const ROUNDS = 52;
const at0 = { sway: 0, gust: 0, own: 0, hidden: null, among: false, coat: 0, look: 0, limb: 0, mood: 0 };

/** Bursts and stops, as a squirrel climbs: how far it is through its climb, 0 to 1, which burst it is in, and how far through that. */
function bursts(k: number, many: number) {
  const at = clamp(k, 0, 0.99999) * many, n = Math.floor(at), part = clamp((at - n) / 0.5);
  return { gone: (n + ease(part)) / many, n, part, moving: part < 1 ? Math.sin(part * Math.PI) : 0 };
}

/** A squirrel in a row of trees that it goes up and down along, one tree on each round. */
function squirrel(seconds: number, own: number, row: Pine[], sky: Wilds, show: number, out: Creature[], halt = 0.5) {
  if (row.length < 2 || show <= 0) return;
  const n = Math.floor(seconds / ROUNDS), t = seconds - n * ROUNDS;
  const lap = 2 * (row.length - 1), place = (k: number) => { const i = ((k % lap) + lap) % lap; return row[i < row.length ? i : lap - i]!; };
  const from = place(n), to = place(n + 1);
  const size = (deep: number) => metre(deep) * 0.36;
  const twitch = Math.sin(seconds * 5.3 + own) * Math.max(0, Math.sin(seconds * 0.9 + own * 2)) ** 3;
  const HIGH = 0.56, LOW = 0.035;
  /** On the stem, `k` of the way through a climb that starts or ends behind it, out of sight. */
  const climb = (p: Pine, k: number, down: boolean, salt: number, seen: number) => {
    // Going down is going up played backward, but head first.
    const b = bursts(down ? 1 - k : k, 6), up = mix(LOW, HIGH, b.gone);
    const side = (i: number) => (i <= 0 ? (from.at < to.at === down ? 1 : -1) : dice(n * 13 + i + salt, 61 + own) < 0.5 ? -1 : 1);
    const a = side(b.n), z = b.n === 5 ? -a : side(b.n + 1);
    // To the other side it goes round behind the stem. On the last burst it goes there and stays there.
    const last = b.n === 5, round = a === z ? 0 : ease(b.part) * (last ? 0.5 : 1), across = a === z ? a : a * Math.cos(round * Math.PI);
    const behind = a !== z && b.part > 0 && b.part < 1 || (last && b.part >= 1);
    const half = stemHalf(p, up), s = across < 0 ? -1 : 1, way = down ? -1 : 1;
    out.push({ ...at0, kind: SQUIRREL, x: stemAt(p, up) + across * half * 0.96, y: SHORE - p.deep + up * p.tall, deep: p.deep, size: size(p.deep), turn: (way * Math.PI) / 2, back: -s * way,
      limb: b.moving * Math.sin(b.part * TAU * 2.5), look: twitch, sway: 0.034 * p.tall * up * up, gust: p.at, own: p.h, hidden: behind ? { aside: -across * half * 0.96, half } : null, show: show * seen });
  };
  if (t < 3 || t > 47) return;
  // While it sits behind the stem it comes and goes: the end of its tail might show.
  if (t < 17) return climb(from, (t - 3) / 14, true, 0, ramp(3, 4, t));
  if (t >= 33) return climb(to, (t - 33) / 14, false, 50, 1 - ramp(46, 47, t));
  // On the ground: a look round, over to the next tree in hops with a stop to eat on the way, and a look round there.
  const way = to.at < from.at ? -1 : 1, k = halt * ease(ramp(18.5, 22.5, t)) + (1 - halt) * ease(ramp(27, 31.5, t));
  const start = stemAt(from, LOW) + way * stemHalf(from, LOW) * 0.96, end = stemAt(to, LOW) - way * stemHalf(to, LOW) * 0.96;
  // Between the camp's two it goes round in front of the fire.
  const deep = mix(from.deep, to.deep, k) + (from.camp && to.camp ? 0.068 * Math.sqrt(Math.sin(k * Math.PI)) : 0), far = Math.abs(end - start) / metre((from.deep + to.deep) / 2);
  const hops = Math.max(4, Math.round(far / 0.5)) * k, moving = (t > 18.5 && t < 22.5) || (t > 27 && t < 31.5);
  // It comes down onto the ground from the stem, and goes up from it.
  const off = 1 - ease(ramp(17, 17.6, t)), on = ease(ramp(32.4, 33, t)), tip = off - on;
  const height = mix(LOW * from.tall, LOW * to.tall, k > 0.5 ? 1 : 0) * Math.max(off, on);
  const x = mix(start, end, k), over = footing(x, deep, sky.frost) * (1 - Math.max(off, on));
  out.push({ ...at0, among: true, kind: SQUIRREL, x, y: SHORE - deep + over + height + (moving ? Math.abs(Math.sin(hops * Math.PI)) * 0.13 * metre(deep) : 0), deep, size: size(deep),
    turn: way > 0 ? (-tip * Math.PI) / 2 : Math.PI + (tip * Math.PI) / 2, back: way, limb: moving ? Math.cos(hops * TAU) : 0, look: twitch,
    mood: Math.max(step(17.7, 18, t) * (1 - step(18.2, 18.5, t)), step(22.5, 22.9, t) * (1 - step(26.6, 27, t)), step(31.5, 31.8, t) * (1 - step(32, 32.3, t))), show });
}

/** How far something that flies has come, `k` of the time through: it gathers speed in the first tenth and brakes in the last quarter. */
const off = (k: number) => {
  const at = clamp(k), a = 0.1, b = 0.25, top = 1 / (1 - (a + b) / 2);
  return at < a ? (top * at * at) / (2 * a) : at > 1 - b ? 1 - (top * (1 - at) ** 2) / (2 * b) : top * (at - a / 2);
};
/** From one perch to another: where it is, `k` of the way, how far up the way goes over the straight line, and which way it goes. */
function between(a: Perch, b: Perch, k: number, arc: number) {
  // It is up to speed at once, and slows down only as it gets there.
  const e = off(k), hang = Math.max(0, 1 - k * 5), take = Math.max(0, k * 5 - 4);
  return { x: mix(a.x, b.x, e), y: mix(a.y, b.y, e) + arc * 4 * e * (1 - e), deep: mix(a.deep, b.deep, e),
    sway: a.sway * hang + b.sway * take, gust: k < 0.5 ? a.gust : b.gust, own: k < 0.5 ? a.own : b.own };
}
/** Something that turns its head now and then and then holds it still, -1 to 1. */
function glance(seconds: number, own: number, every: number) {
  const n = Math.floor(seconds / every), k = ease((seconds / every - n) * every * 3);
  return mix(dice(n - 1, own), dice(n, own), k) * 2 - 1;
}

/** As many small birds go about in the headland's trees together. */
const SMALL = 6;
/** A small bird sits a while, flits to another place, and sits there. They keep more or less together,
 *  half of them on the one side of the inlet and half on the other. */
function songbird(seconds: number, i: number, sky: Wilds, show: number, out: Creature[]) {
  const long = 7.5, shifted = seconds + i * 2.3, n = Math.floor(shifted / long), t = shifted - n * long;
  const where = (k: number) => {
    // They are two flocks, one on each side, which change places now and then.
    // Each keeps to places of its own, so that no two sit on one twig.
    const east = dice(Math.floor(k / 6), 71) < 0.5 === (i % 2 === 0), all = PERCHES.filter((p) => p.x > 0 === east).filter((_, n) => n % (SMALL / 2) === i >> 1);
    return all[Math.floor(dice(k * 7 + i * 131, 72) * all.length) % all.length]!;
  };
  const a = where(n - 1), b = where(n), far = Math.hypot(b.x - a.x, b.y - a.y), time = clamp(far / 0.32, 0.7, 4);
  const coat = sky.frost > 0.5 ? (i % 2 ? BULLFINCH : TIT) : i % 3 ? CHAFFINCH : TIT;
  if (t < time && far > 0) {
    const k = t / time, p = between(a, b, k, 0.02 + 0.07 * far);
    // It beats its wings a few times and then shuts them, so its way goes in waves.
    const wave = Math.sin(seconds * 9 + i), flap = ramp(-0.3, 0.2, wave), next = between(a, b, Math.min(1, k + 0.02), 0.02 + 0.07 * far);
    // Its nose points the way it goes.
    const nose = 0.7 * Math.atan2(next.y - p.y, Math.abs(next.x - p.x) + 0.002);
    out.push({ ...at0, ...p, kind: SONGBIRD, y: p.y + 0.0035 * Math.sin(k * Math.PI) * Math.cos(seconds * 9 + i), size: metre(p.deep) * 0.25, turn: b.x < a.x ? Math.PI - nose : nose, back: b.x < a.x ? -1 : 1, limb: flap * Math.sin(seconds * TAU * 8), mood: 1, coat, show });
    return;
  }
  const flip = dice(Math.floor(seconds / 1.7) + i * 17, 73) < 0.5 ? -1 : 1;
  // On the ground it picks up seeds, and hops between.
  const peck = b.on === "ground" ? Math.max(0, Math.sin(seconds * 6.5 + i)) ** 4 : 0, hop = b.on === "ground" ? Math.max(0, Math.sin(seconds * 2.1 + i * 3)) ** 12 * 0.05 * metre(b.deep) : 0;
  const ground = b.on === "ground";
  out.push({ ...at0, ...b, among: ground, kind: SONGBIRD, y: b.y + hop + (ground ? footing(b.x, b.deep, sky.frost) : 0), size: metre(b.deep) * 0.25, turn: (flip < 0 ? Math.PI : 0) - flip * peck * 0.75, back: flip, look: glance(seconds, 74 + i, 1.1), coat, hidden: b.slope ? { aside: b.slope, half: 0 } : null, show });
}

/** A woodpecker, which goes up a stem in small jumps and stops to drum. */
function pecker(seconds: number, show: number, out: Creature[]) {
  const long = 46, n = Math.floor(seconds / long), t = seconds - n * long;
  // It has one stem at a time, and is somewhere else between.
  if (!PINES.length) return;
  const p = PINES[Math.floor(dice(n, 81) * PINES.length) % PINES.length]!, side = dice(n, 82) < 0.5 ? -1 : 1;
  const jumps = Math.floor(clamp(t - 5, 0, 30) / 2.4), up = 0.2 + 0.014 * (jumps + ease(((clamp(t - 5, 0, 30) / 2.4) % 1) * 6));
  const x = stemAt(p, up) + side * stemHalf(p, up), y = SHORE - p.deep + up * p.tall, size = metre(p.deep) * 0.34;
  // It comes from out over the lake and goes off again.
  const away = t < 5 ? 1 - ease(t / 5) : ease((t - 37) / 6);
  if (away >= 1) return;
  if (away > 0.004) {
    const inward = t < 5, wave = Math.sin(seconds * 5.5), way = inward ? -side : side;
    out.push({ ...at0, kind: PECKER, x: x + side * away * 0.9, y: y + away * 0.16 + 0.012 * Math.min(1, away * 5) * Math.cos(seconds * 5.5), deep: p.deep, size, turn: way < 0 ? Math.PI : 0, back: way, limb: ramp(-0.4, 0.1, wave) * Math.sin(seconds * TAU * 6), mood: 1, show: show * (1 - ramp(0.75, 1, away)) });
    return;
  }
  // A drum roll takes under a second.
  const roll = fract(t / 4.8) < 0.17 ? Math.sin(seconds * TAU * 11) : 0;
  out.push({ ...at0, kind: PECKER, x, y, deep: p.deep, size, turn: Math.PI / 2, back: -side, look: roll, sway: 0.034 * p.tall * up * up, gust: p.at, own: p.h, show });
}

/** As many crows live on the near point. */
const CROWS = 5;
/** Crows in the tops of the point's spruces. Now and then something starts them: they go up, round over the trees, and settle again.
 *  They fly in a ring that one sees from the side: nearer and larger on this side of it, further off and smaller on the other. */
function crow(seconds: number, i: number, sky: Wilds, show: number, out: Creature[]) {
  const long = 38, n = Math.floor(seconds / long), t = seconds - n * long - i * 0.35;
  const seat = (k: number) => TOPS[(Math.floor(dice(k, 91) * TOPS.length) + i) % TOPS.length]!;
  const a = seat(n - 1), b = seat(n), K = sky.point, size = 0.0092 * K, END = 14.5;
  const base = { ...at0, kind: SONGBIRD, coat: CROW, deep: POINT_DEEP, show };
  /** How much it is in the ring and not at a tree: it throws itself off, and brakes as it comes in. */
  const ring = (T: number) => { const on = 1 - (1 - clamp(T / 2.8)) ** 2, w = clamp((END - T) / 3.8); return Math.min(on, w ** 1.5 * (2.5 - 1.5 * w)); };
  const wide = 0.15 + 0.02 * i, high = 0.27 + 0.013 * i;
  const place = (T: number) => {
    const up = ring(T), k = ease(T / 13), round = T * (1 - 0.03 * i) + 0.12 * Math.sin(T * 0.9 + i * 2) + i * 0.5 - 0.6;
    const near = up * wide * Math.cos(round), scale = 1 / (1 - near);
    // In this measure the point is 1 away. What is over the horizon goes up in the picture as it comes nearer.
    const x = mix(mix(a.x, b.x, k), 0.1 + wide * Math.sin(round), up), y = mix(mix(a.y, b.y, k), high + 0.02 * Math.sin(T * 0.8 + i), up);
    return { x: 0.1 + (x - 0.1) * scale, y: POINT_DEEP + (y - POINT_DEEP) * scale, near, scale };
  };
  if (t > 0 && t < END) {
    const p = place(t), q = place(Math.min(END, t + 0.06)), r = place(Math.max(0, t - 0.06));
    const over = q.x - r.x, rise = q.y - r.y, comes = q.near - r.near, flat = Math.hypot(over, comes) + 1e-6, left = over < 0;
    // It leans into the ring. From behind that is a wing down on the side it turns to, and from before on the other.
    const lean = -0.45 * (comes / flat) * ring(t), nose = 0.8 * Math.atan2(rise, flat);
    // It works hard on its way up and to brake, and in the ring it rows a while and then sails a moment.
    const work = Math.max(1 - ramp(2.2, 3.4, t), ramp(END - 2.6, END - 1.8, t), ramp(-0.55, -0.2, Math.sin(t * 1.25 + i * 1.9))), beat = TAU * (3.7 + 0.14 * i) * seconds + i * 2;
    // The wings go down harder than they come up, and each stroke lifts it.
    const limb = mix(0.2, Math.sin(beat + 0.4 * Math.sin(beat)), work);
    out.push({ ...base, size: size * p.scale, x: CAPE * ROUND + p.x * K, y: SHORE - POINT_DEEP + p.y * K - 0.09 * size * work * Math.sin(beat), turn: (left ? Math.PI - nose : nose) + lean, back: left ? -1 : 1, limb, look: Math.abs(comes) / flat, mood: 1 });
    return;
  }
  const s = t >= END ? b : a, way = dice(Math.floor(seconds / 6) + i * 19, 92) < 0.5 ? -1 : 1;
  out.push({ ...base, size, x: CAPE * ROUND + s.x * K, y: SHORE - POINT_DEEP + s.y * K - 0.05 * size, turn: way < 0 ? Math.PI : 0, back: way, look: glance(seconds, 93 + i, 2.3), sway: s.sway * K, gust: CAPE * ROUND + s.at * K, own: s.own });
}

/** The owl sits long on one bough and looks about, and then glides to another without a sound. Most
 *  nights it keeps to the pines by the camp, where the fire draws mice. */
function owl(seconds: number, show: number, out: Creature[]) {
  const long = 48, n = Math.floor(seconds / long), t = seconds - n * long;
  // It is heavy, and sits where a bough is level enough and long enough for both its feet.
  const camp = PERCHES.filter((p) => p.on === "limb" && Math.abs(p.slope) < 0.45), wide = PERCHES.filter((p) => p.on === "stub" && p.room > metre(p.deep) * 0.12);
  const where = (k: number) => { const all = dice(k, 101) < 0.8 ? camp : wide; return all[Math.floor(dice(k, 102) * all.length) % all.length]!; };
  const a = where(n - 1), b = where(n), far = Math.hypot(b.x - a.x, b.y - a.y), time = clamp(far / 0.16, 1.6, 7);
  if (far > 0 && t < time) {
    const k = t / time, p = between(a, b, k, -0.05 - 0.05 * far), left = b.x < a.x;
    // It drops from the bough, beats slowly, and sails up to the next.
    const beat = Math.sin(seconds * TAU * 1.5) * (1 - step(0.55, 0.75, k));
    out.push({ ...at0, ...p, kind: OWL, size: metre(p.deep) * 0.6, turn: left ? Math.PI : 0, back: left ? -1 : 1, limb: 0.25 + 0.75 * beat, mood: 1, show });
    return;
  }
  const blink = Math.max(1 - Math.abs(((seconds + 1.3 * n) % 5.7) - 0.12) / 0.12, 0);
  out.push({ ...at0, ...b, kind: OWL, size: metre(b.deep) * 0.6, turn: 0, back: 1, limb: blink, look: glance(seconds, 103, 3.4), hidden: b.slope ? { aside: b.slope, half: 0 } : null, show });
}

/** Another owl has the near point, which is what one sees when the camera follows the moon. It sits in the top of
 *  a spruce, and now and then drops from it, goes low out over the lake and up into another. */
function owlOut(seconds: number, sky: Wilds, show: number, out: Creature[]) {
  const long = 41, n = Math.floor(seconds / long), t = seconds - n * long, K = sky.point;
  const seat = (k: number) => TOPS[Math.floor(dice(k, 121) * TOPS.length) % TOPS.length]!;
  const a = seat(n - 1), b = seat(n), wide = 0.2 + 0.25 * dice(n, 122);
  const base = { ...at0, kind: OWL, deep: POINT_DEEP, size: 0.021 * K, show };
  const place = (k: number) => { const e = ease(k), round = Math.sin(e * Math.PI) ** 2; return { x: mix(a.x, b.x, e) + wide * round, y: mix(a.y, b.y, e) * (1 - round) + 0.055 * round }; };
  if (t < 11) {
    const k = t / 11, p = place(k), left = place(k + 0.004).x < p.x;
    out.push({ ...base, x: CAPE * ROUND + p.x * K, y: SHORE - POINT_DEEP + p.y * K, turn: left ? Math.PI : 0, back: left ? -1 : 1, limb: 0.2 + 0.8 * Math.sin(seconds * TAU * 1.4) * (1 - step(0.8, 0.9, k)), mood: 1 });
    return;
  }
  out.push({ ...base, x: CAPE * ROUND + b.x * K, y: SHORE - POINT_DEEP + b.y * K - 0.09 * base.size, turn: 0, back: 1, limb: Math.max(1 - Math.abs((seconds % 6.3) - 0.12) / 0.12, 0), look: glance(seconds, 123, 3.9), sway: b.sway * K, gust: CAPE * ROUND + b.at * K, own: b.own });
}

/** The animals that are out at a moment, `seconds` on a clock that runs on. By day two squirrels, one on
 *  each side of the inlet and at times another at the heels of the first, a flock of small birds, a
 *  woodpecker, and crows on the near point. At night two owls, one by the camp and one on the point. None are out in a storm, few in rain,
 *  and none where no such trees grow. */
export function wildlifeAt(seconds: number, sky: Wilds): Creature[] {
  const out: Creature[] = [];
  if (sky.trees < 0.95) return out;
  const calm = (1 - sky.thunder) * (1 - ramp(0.5, 0.9, sky.fog)) * (1 - ramp(0.75, 1, sky.wind));
  // They come and go in a moment as it gets dark: one that stood there half seen for long would be a ghost.
  const seen = (v: number) => ramp(0.5, 0.51, v);
  const day = seen(ramp(-5, -1, sky.sun) * calm * (1 - ramp(0.35, 0.7, sky.falling)));
  const night = seen((1 - ramp(-7.5, -5, sky.sun)) * calm * (1 - ramp(0.5, 0.8, sky.falling)));
  if (night > 0) {
    owl(seconds, night, out);
    owlOut(seconds, sky, night, out);
  }
  if (day > 0) {
    const west = PINES.filter((p) => p.at < 0), east = PINES.filter((p) => p.at > 0);
    squirrel(seconds, 1, west, sky, day, out);
    squirrel(seconds + ROUNDS / 2, 2, east, sky, day, out);
    // It stops short of the other when that stops.
    if (dice(Math.floor((seconds - 2.4) / ROUNDS), 111) < 0.45) squirrel(seconds - 2.4, 1, west, sky, day, out, 0.3);
    pecker(seconds, day, out);
    for (let i = 0; i < SMALL; i++) songbird(seconds, i, sky, day, out);
    for (let i = 0; i < CROWS; i++) crow(seconds, i, sky, day, out);
  }
  return out.filter((one) => one.show > 0.004);
}
