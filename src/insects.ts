import { dice } from "./air.js";
import { drowned, groundAt, type Creature } from "./wildlife.js";

/** The insects of the day view: butterflies and bumblebees among the bushes on the headland, dragonflies
 *  over the shore and the reeds, moths round the camp fire, and glow-worms in the grass of a midsummer
 *  night. As the other animals, each is worked out from the clock alone. */

const TAU = 2 * Math.PI;
const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
const ramp = (from: number, to: number, v: number) => clamp((v - from) / (to - from));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };

const ROUND = 6.4, SHORE = 0.36;
const metre = (deep: number) => deep / 1.7;
/** Where the camp fire burns, and where the reeds stand. */
const HEARTH_X = 0.5, HEARTH_DEEP = 0.125, BED = 0.664 * ROUND;

export const BUTTERFLY = 4, DRAGONFLY = 5, BEE = 6, GLOW = 7;
/** The coats of the butterflies: a yellow brimstone, a small tortoiseshell, a common blue, and a moth of the night. */
export const MOTH = 3;

export interface Season {
  /** How high the sun stands, in degrees. */
  sun: number;
  /** Rain or falling snow, wind, fog and thunder, each 0 to 1. */
  falling: number; wind: number; fog: number; thunder: number;
  /** How white the ground is, 0 to 1. */
  frost: number;
  /** How tall trees grow there, 0 to 1. */
  trees: number;
  /** Where in the year it is: 1 in July and -1 in January. */
  warm: number;
}

interface Spot { x: number; y: number; deep: number }
/** Places in the bushes to sit on, on land and on either side of north. */
const SPOTS: Spot[] = [];
for (let n = 0; n < 200; n++) {
  const x = -1.5 + (3 * (n + dice(n, 201))) / 200, deep = 0.14 + 0.11 * dice(n, 202);
  // Not in the fire, nor where one walks round it.
  if (SHORE - deep + 0.02 > groundAt(Math.abs(x) / ROUND, x) || drowned(x, deep) || Math.hypot((x - HEARTH_X) / 0.2, (deep - HEARTH_DEEP) / 0.05) < 1) continue;
  SPOTS.push({ x, deep, y: SHORE - deep + metre(deep) * (0.2 + 0.2 * dice(n, 203)) });
}
const at0 = { turn: 0, back: 1, limb: 0, mood: 0, look: 0, coat: 0, sway: 0, gust: 0, own: 0, hidden: null, among: false };

const BUTTERFLIES = 8, BEES = 2;
/** Which spot it goes to next: it wanders over the ground and does not cross it at once. Each has
 *  spots of its own, so that no two sit on one leaf. */
const spot = (k: number, own: number) => {
  const wander = 0.5 + 0.5 * Math.sin(k * 0.37 + own * 2.1), all = Math.floor(SPOTS.length / (BUTTERFLIES + BEES));
  return SPOTS[Math.min(all - 1, Math.floor(wander * (all - 2) + 2 * dice(k, 210 + own))) * (BUTTERFLIES + BEES) + own]!;
};

/** A butterfly sits a while and opens and shuts its wings in the sun, and then flutters on to another plant, never straight. */
function butterfly(seconds: number, i: number, show: number, out: Creature[]) {
  const long = 9 + i * 0.7, n = Math.floor(seconds / long + i * 0.37), t = (seconds / long + i * 0.37 - n) * long;
  const a = spot(n - 1, i), b = spot(n, i), far = Math.hypot(b.x - a.x, b.y - a.y), time = clamp(far / 0.075, 1.5, long - 2.5);
  const k = t / time, deep = mix(a.deep, b.deep, ease(k)), size = metre(deep) * 0.15;
  const base = { ...at0, kind: BUTTERFLY, coat: i % 3, deep, size, show };
  if (k < 1) {
    // Off the ground at first and down at last it is at the plants themselves.
    const loose = Math.sin(k * Math.PI), e = ease(k);
    out.push({ ...base, x: mix(a.x, b.x, e) + loose * 0.022 * (Math.sin(seconds * 2.3 + i) + 0.6 * Math.sin(seconds * 4.1 + i * 5)),
      y: mix(a.y, b.y, e) + loose * (0.05 + 0.018 * Math.sin(seconds * 3.1 + i * 2) + 0.008 * Math.sin(seconds * 7.3 + i)),
      turn: 0.5 * Math.sin(seconds * 2.3 + i) - (b.x > a.x ? 0.35 : -0.35), limb: 0.5 + 0.5 * Math.cos(seconds * TAU * 5.5 + i), mood: 1 });
    return;
  }
  out.push({ ...base, x: b.x, y: b.y, turn: 0.3 * (dice(n, 220 + i) - 0.5), limb: 0.55 + 0.45 * Math.cos((t - time) * 1.9) });
}

/** A bumblebee goes from flower to flower, hangs at each a moment, and does not sit still. */
function bee(seconds: number, i: number, show: number, out: Creature[]) {
  const long = 3.4, n = Math.floor(seconds / long + i * 0.5), t = (seconds / long + i * 0.5 - n) * long;
  // It keeps to one patch of flowers for a while: a few places round the same spot.
  const place = (k: number) => {
    const patch = spot(Math.floor(k / 7), BUTTERFLIES + i);
    return { deep: patch.deep, x: patch.x + (dice(k, 230 + i) - 0.5) * 0.16, y: patch.y + (dice(k, 232 + i) - 0.3) * 0.03 };
  };
  const a = place(n - 1), b = place(n), e = ease(t / 1.7), left = b.x < a.x, deep = mix(a.deep, b.deep, e), hang = Math.sin(Math.PI * clamp(t / 1.7));
  out.push({ ...at0, kind: BEE, deep, size: metre(deep) * 0.07, show, x: mix(a.x, b.x, e) + 0.0015 * Math.sin(seconds * 6.1), y: mix(a.y, b.y, e) + 0.02 * hang + 0.0015 * Math.sin(seconds * 8.3 + i),
    turn: left ? Math.PI : 0, back: left ? -1 : 1, limb: Math.sin(seconds * TAU * 13), mood: 1 });
}

/** The stretches of shore that dragonflies hunt along: the middle, half how wide, and between which heights. */
const HUNTS = [
  { x: BED - 0.25, half: 0.5, low: 0.12, high: 0.3 }, { x: BED - 0.75, half: 0.45, low: 0.1, high: 0.27 }, { x: BED + 0.25, half: 0.45, low: 0.14, high: 0.32 },
  { x: -1.3, half: 0.3, low: 0.14, high: 0.3 }, { x: 1.3, half: 0.3, low: 0.14, high: 0.3 },
];
/** A dragonfly hangs still in the air and then darts to another place, and turns on the spot. */
function dragonfly(seconds: number, i: number, show: number, out: Creature[]) {
  const long = 1.9, n = Math.floor(seconds / long + i * 0.31), t = (seconds / long + i * 0.31 - n) * long, hunt = HUNTS[i]!;
  // Some hangs last over several darts that were not made.
  const place = (k: number): { x: number; y: number } => (dice(k, 240 + i) < 0.35 ? place(k - 1) : { x: hunt.x + hunt.half * (2 * dice(k, 250 + i) - 1), y: mix(hunt.low, hunt.high, dice(k, 260 + i)) });
  const a = place(n - 1), b = place(n), e = ease(t / 0.6), left = b.x === a.x ? dice(n, 270 + i) < 0.5 : b.x < a.x, way = left ? -1 : 1;
  const fast = Math.sin(Math.PI * clamp(t / 0.6)) * Math.min(1, Math.abs(b.x - a.x) * 6);
  out.push({ ...at0, kind: DRAGONFLY, coat: i % 2, deep: 0.24, size: 0.021, show, x: mix(a.x, b.x, e) + 0.0012 * Math.sin(seconds * 3.7 + i), y: mix(a.y, b.y, e) + 0.002 * Math.sin(seconds * 2.9 + i * 2),
    turn: (left ? Math.PI : 0) - way * 0.18 * fast, back: way, limb: Math.sin(seconds * TAU * 9 + i), mood: 1 });
}

/** A moth goes round the fire, now near and now far, as if on a string. */
function moth(seconds: number, i: number, show: number, out: Creature[]) {
  const s = seconds * (0.8 + 0.13 * i) + i * 9, far = 0.05 + 0.018 * Math.sin(s * 0.71) + 0.008 * i;
  out.push({ ...at0, kind: BUTTERFLY, coat: MOTH, deep: HEARTH_DEEP, size: metre(HEARTH_DEEP) * (0.09 + 0.012 * i), show,
    x: HEARTH_X + far * Math.sin(s * 2.1) + 0.012 * Math.sin(s * 5.3), y: SHORE - HEARTH_DEEP + 0.075 + 0.8 * far * Math.sin(s * 2.7 + 1) + 0.008 * Math.sin(s * 7.7),
    turn: 0.9 * Math.sin(s * 2.1 + 0.8), limb: 0.5 + 0.5 * Math.cos(seconds * TAU * 7 + i), mood: 1 });
}

/** A glow-worm sits in the grass away from the fire, and shines green and steady. */
const NOOKS = SPOTS.filter((s) => Math.abs(s.x - HEARTH_X) > 0.24 && s.deep > 0.15).filter((_, n, all) => n % Math.floor(all.length / 6) === 1).slice(0, 6);
function glow(seconds: number, i: number, show: number, out: Creature[]) {
  const nook = NOOKS[i]!;
  out.push({ ...at0, kind: GLOW, x: nook.x, y: nook.y - metre(nook.deep) * 0.12, deep: nook.deep, size: metre(nook.deep) * 0.16, limb: 0.82 + 0.18 * Math.sin(seconds * 0.45 + i * 2.4), show });
}

/** The insects that are out at a moment, `seconds` on a clock that runs on. None in the cold half of
 *  the year, in rain, in wind or in fog, and none where the headland's trees do not grow. */
export function insectsAt(seconds: number, sky: Season): Creature[] {
  const out: Creature[] = [];
  if (sky.trees < 0.95) return out;
  const fair = (1 - ramp(0.05, 0.25, sky.falling)) * (1 - ramp(0.45, 0.7, sky.wind)) * (1 - ramp(0.2, 0.5, sky.fog)) * (1 - sky.thunder) * (1 - ramp(0.02, 0.1, sky.frost));
  const light = ramp(4, 9, sky.sun) * fair, night = (1 - ramp(-4, -1, sky.sun)) * fair;
  const wings = light * ramp(-0.05, 0.3, sky.warm), hunt = light * ramp(0.35, 0.6, sky.warm);
  if (wings > 0) {
    for (let i = 0; i < BUTTERFLIES; i++) butterfly(seconds, i, wings, out);
    for (let i = 0; i < BEES; i++) bee(seconds, i, wings, out);
  }
  if (hunt > 0) for (let i = 0; i < HUNTS.length; i++) dragonfly(seconds, i, hunt, out);
  const moths = night * ramp(0.15, 0.45, sky.warm), glows = night * ramp(0.72, 0.88, sky.warm);
  if (moths > 0) for (let i = 0; i < 4; i++) moth(seconds, i, moths, out);
  if (glows > 0) for (let i = 0; i < NOOKS.length; i++) glow(seconds, i, glows, out);
  return out.filter((one) => one.show > 0.004);
}
