import { dice } from "./air.js";

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
const bell = (off: number, wide: number) => Math.exp(-((off / wide) ** 2));
const TAU = 2 * Math.PI;
const YEAR = 365.2425;
/** 1 January 2026, as a day number. */
const NEW_YEAR = 20454;

/** What birds a place has at a time of the year, each 0 to 1. */
export interface BirdYear {
  /** Skeins on their way toward the pole, in spring. */
  poleward: number;
  /** Skeins on their way toward the equator, in autumn. */
  equatorward: number;
  /** Swifts and swallows over the water. */
  swifts: number;
}

/** The birds of the year at a latitude. Geese and cranes pass in spring and in autumn, later in
 *  spring and earlier in autumn the farther from the equator: about the middle of April and the
 *  start of October at 59 degrees. Between the tropics and near the poles none pass. Swifts come a
 *  month after the spring passage and leave six weeks before the autumn one, and where it is warm all
 *  year they never leave. Below the equator the year is turned half round. */
export function birdYear(day: number, lat: number): BirdYear {
  const north = Math.abs(lat);
  const at = ((((day - NEW_YEAR + (lat < 0 ? YEAR / 2 : 0)) % YEAR) + YEAR) % YEAR);
  const far = Math.min(72, Math.max(30, north)) - 59;
  const spring = 105 + 2 * far;
  const autumn = 275 - 2 * far;
  const reach = ramp(28, 40, north) * (1 - ramp(74, 82, north));
  const summer = ramp(spring + 22, spring + 36, at) * (1 - ramp(autumn - 55, autumn - 40, at)) * (1 - ramp(70, 76, north));
  return {
    poleward: bell(at - spring, 18) * reach,
    equatorward: bell(at - autumn, 20) * reach,
    swifts: Math.max(1 - ramp(33, 38, north), summer),
  };
}

/** What the birds fly in. */
export interface BirdSky {
  /** The day, which may be between two. */
  day: number;
  lat: number;
  /** How high the sun stands, in degrees. */
  sun: number;
  /** Rain or falling snow, wind, fog and thunder, each 0 to 1. */
  falling: number;
  wind: number;
  fog: number;
  thunder: number;
  /** How white the ground is, 0 to 1. */
  frost: number;
}

/** A goose or a crane in a skein, a swift, or a bird alone: a gull, or a raven in winter. */
export const GOOSE = 0, SWIFT = 1, LONE = 2;

/** One bird in the air, as seen from the shore. */
export interface Bird {
  kind: number;
  /** The way to it, 0 to 1 round from north through east. */
  turn: number;
  /** How high over the horizon it is, in degrees. */
  up: number;
  /** How wide its wings look: their span over how far off it is. */
  span: number;
  /** Where its wings are in their beat, -1 down to 1 up. */
  lift: number;
  /** How far it banks, in radians. */
  lean: number;
  /** How pale it is, 0 for black to 1 for a white gull. */
  pale: number;
  /** How much of it shows, 0 to 1: it fades with distance. */
  show: number;
}

/** How long a skein has the sky to itself, and a lone bird, in seconds. */
const SKEIN = 200;
const ALONE = 140;
/** As many swifts hunt round the lake when there are most. */
const SWIFTS = 9;

/** Seen from the shore, something `east` and `north` of it and `high` over it, in metres. */
function seen(east: number, north: number, high: number) {
  const flat = Math.hypot(east, north);
  return { turn: ((Math.atan2(east, north) / TAU) % 1 + 1) % 1, up: (Math.atan2(high, flat) * 360) / TAU, far: Math.hypot(flat, high) };
}

/** A skein in the time it has to itself: a V of geese, one arm longer than the other, that flies
 *  straight past at some distance. It comes out of the haze, is nearest halfway, and goes into
 *  the haze again. In spring it flies toward the pole, in autumn away from it. */
function skein(seconds: number, sky: BirdSky, year: BirdYear, out: Bird[]) {
  const light = ramp(-5, 0, sky.sun) * (1 - ramp(0.4, 0.8, sky.falling)) * (1 - sky.thunder) * (1 - sky.fog);
  const n = Math.floor(seconds / SKEIN);
  const show = ramp(0, 0.12, 0.75 * Math.max(year.poleward, year.equatorward) * light - dice(n, 21));
  if (show <= 0) return;
  const t = seconds - (n + 0.5) * SKEIN;
  const north = (year.poleward >= year.equatorward) === (sky.lat >= 0);
  const way = ((north ? 0 : 0.5) + (dice(n, 22) - 0.5) * 0.14) * TAU;
  const ahead = [Math.sin(way), Math.cos(way)] as const;
  const right = [Math.cos(way), -Math.sin(way)] as const;
  const aside = (dice(n, 23) < 0.5 ? -1 : 1) * (60 + 90 * dice(n, 24));
  const high = 45 + 55 * dice(n, 25);
  const speed = 13 + 3 * dice(n, 26);
  // Some skeins are cranes: larger, with slower wings.
  const large = dice(n, 29);
  const wing = 1.5 + 0.6 * large;
  const many = 5 + Math.floor(dice(n, 27) * 7);
  const arms = [0, 0];
  for (let i = 0; i < many; i++) {
    // The one in front leads, and the rest fall in behind on one arm or the other.
    const arm = i === 0 ? 0 : dice(n + i, 30) < 0.62 ? 1 : -1;
    const place = arm === 0 ? 0 : ++arms[arm > 0 ? 0 : 1]!;
    const back = place * 2.7 * wing + 0.5 * Math.sin(seconds * 0.31 + i * 2.1);
    const out_ = arm * place * 1.9 * wing + 0.4 * Math.sin(seconds * 0.23 + i * 1.3);
    const along = speed * t - back;
    const { turn, up, far } = seen(ahead[0] * along + right[0] * (aside + out_), ahead[1] * along + right[1] * (aside + out_), high + 0.5 * Math.sin(seconds * 0.4 + i));
    out.push({
      kind: GOOSE, turn, up, span: wing / far,
      lift: Math.sin(TAU * (3.3 - 0.9 * large) * seconds + i * 1.7 + dice(n + i, 28) * TAU),
      lean: 0, pale: 0, show: show * (1 - ramp(450, 700, far)),
    });
  }
}

/** A bird alone that crosses the sky: a gull that beats its wings a few times and glides, or where
 *  the ground is white a raven, which never glides for long. */
function lone(seconds: number, sky: BirdSky, out: Bird[]) {
  const light = ramp(-4, 1, sky.sun) * (1 - ramp(0.5, 0.9, sky.falling)) * (1 - ramp(0.7, 1, sky.wind)) * (1 - sky.thunder) * (1 - sky.fog);
  const raven = ramp(0.4, 0.6, sky.frost);
  const n = Math.floor(seconds / ALONE);
  const show = ramp(0, 0.1, (0.5 - 0.2 * raven) * light * (1 - ramp(80, 87, Math.abs(sky.lat))) - dice(n, 41));
  if (show <= 0) return;
  const t = seconds - (n + 0.5) * ALONE;
  const way = dice(n, 42) * TAU;
  const aside = (dice(n, 43) < 0.5 ? -1 : 1) * (25 + 50 * dice(n, 44));
  const along = (10 + 3 * dice(n, 46)) * t;
  const { turn, up, far } = seen(Math.sin(way) * along + Math.cos(way) * aside, Math.cos(way) * along - Math.sin(way) * aside, 10 + 22 * dice(n, 45) + 1.2 * Math.sin(seconds * 0.5));
  const beats = Math.sin(TAU * (2.7 + 0.8 * raven) * seconds);
  const glide = (1 - raven * 0.85) * ramp(-0.1, 0.5, Math.sin(seconds * 0.9 + n));
  out.push({ kind: LONE, turn, up, span: 1.25 / far, lift: beats * (1 - glide) + 0.3 * glide, lean: 0, pale: 0.9 * (1 - raven), show: show * (1 - ramp(260, 420, far)) });
}

/** Swifts hunt over the water in fast, wide turns that never repeat, each round its own part of the
 *  shore. They flicker their wings, glide, and bank into every turn. */
function swifts(seconds: number, sky: BirdSky, year: BirdYear, out: Bird[]) {
  // Most of them in the low sun of morning and evening. At midday they are high up, out of sight.
  const light = ramp(-3, 1, sky.sun) * (1 - 0.75 * ramp(20, 34, sky.sun));
  const strength = year.swifts * light * (1 - ramp(0.1, 0.4, sky.falling)) * (1 - ramp(0.6, 0.9, sky.wind)) * (1 - sky.thunder) * (1 - sky.fog);
  for (let i = 0; i < SWIFTS; i++) {
    const show = ramp((i / SWIFTS) * 0.8, (i / SWIFTS) * 0.8 + 0.2, strength);
    if (show <= 0) continue;
    const own = (salt: number) => dice(i * 7 + 3, salt) * TAU;
    const waves = [[0.085, 0.36 + 0.02 * i, own(51)], [0.05, 1.03 + 0.05 * i, own(52)], [0.02, 2.3 + 0.1 * i, own(53)]] as const;
    let turn = (i + 0.5) / SWIFTS + 0.05 * Math.sin(seconds * 0.013 + i);
    let swing = 0;
    for (const [wide, pace, from] of waves) {
      turn += wide * Math.sin(seconds * pace + from);
      swing += wide * pace * Math.cos(seconds * pace + from);
    }
    const away = Math.max(10, 30 + 17 * Math.sin(seconds * 0.27 + own(54)) + 6 * Math.sin(seconds * 0.83 + own(55)));
    const high = Math.max(1.5, 9 + 7 * Math.sin(seconds * 0.41 + own(56)) + 3 * Math.sin(seconds * 1.37 + own(57)));
    const flicker = ramp(0.1, 0.5, Math.sin(seconds * 1.9 + own(58)));
    out.push({
      kind: SWIFT, turn: ((turn % 1) + 1) % 1, up: (Math.atan2(high, away) * 360) / TAU, span: 0.42 / Math.hypot(away, high),
      lift: flicker * 0.8 * Math.sin(TAU * 9 * seconds + i) - 0.15 * (1 - flicker),
      lean: Math.max(-1.1, Math.min(1.1, swing * 9)), pale: 0, show,
    });
  }
}

/** The birds in the air at a moment, `seconds` on a clock that runs on, round a shore under `sky`.
 *  In spring and autumn skeins of geese and cranes pass, one every few minutes on the best days. On
 *  summer evenings swifts hunt over the water. And all year, by day, a gull or a raven crosses now and then.
 *  None fly at night, in thunder or in fog, and few in rain. The same moment always has the same birds. */
export function birdsAt(seconds: number, sky: BirdSky): Bird[] {
  const out: Bird[] = [];
  if (sky.sun < -5) return out;
  const year = birdYear(sky.day, sky.lat);
  skein(seconds, sky, year, out);
  swifts(seconds, sky, year, out);
  lone(seconds, sky, out);
  return out.filter((bird) => bird.show > 0.004);
}
