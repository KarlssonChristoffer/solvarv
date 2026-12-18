// Where the moon is and how it is lit. The main terms of Meeus, "Astronomical Algorithms",
// chapters 25, 47, 48 and 53: good to a few hundredths of a degree.
import { DAY } from "./sun.js";

export type Moon = {
  /** How far through its round: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  age: number;
  /** How much of the disc is lit, 0 to 1. */
  lit: number;
  /** Km from the middle of the Earth to the middle of the moon. */
  distance: number;
  /** Radians. The angle at the moon between the sun and us: 0 full, pi new. */
  phase: number;
  /** Radians, counted from north toward east: the middle of the lit edge, and the moon's own north. */
  limb: number;
  axis: number;
  /** Radians. The place on the moon that faces us. It rocks by up to 8 degrees. */
  facing: { lat: number; lon: number };
  /** Degrees. The place on the Earth that has the moon straight overhead. */
  over: { lat: number; lon: number };
};

const MONTH = 29.530588853;
const rad = Math.PI / 180;
const { sin, cos, tan, atan2, asin, acos } = Math;
const part = (x: number) => x - Math.floor(x);

export function moonAt(ms: number): Moon {
  const t = (ms / DAY + 2440587.5 - 2451545) / 36525;
  const mean = 218.3164477 + 481267.88123421 * t;
  const d = (297.8501921 + 445267.1114034 * t) * rad;
  const m = (357.5291092 + 35999.0502909 * t) * rad;
  const n = (134.9633964 + 477198.8675055 * t) * rad;
  const f = (93.272095 + 483202.0175233 * t) * rad;
  const node = (125.0445479 - 1934.1362891 * t) * rad;
  const tilt = (23.4392911 - 0.0130042 * t) * rad;

  const lon = (mean + 6.288774 * sin(n) + 1.274027 * sin(2 * d - n) + 0.658314 * sin(2 * d) + 0.213618 * sin(2 * n)
    - 0.185116 * sin(m) - 0.114332 * sin(2 * f) + 0.058793 * sin(2 * d - 2 * n) + 0.057066 * sin(2 * d - m - n)
    + 0.053322 * sin(2 * d + n) + 0.045758 * sin(2 * d - m) - 0.040923 * sin(m - n) - 0.03472 * sin(d) - 0.030383 * sin(m + n)) * rad;
  const lat = (5.128122 * sin(f) + 0.280602 * sin(n + f) + 0.277693 * sin(n - f) + 0.173237 * sin(2 * d - f)
    + 0.055413 * sin(2 * d - n + f) + 0.046271 * sin(2 * d - n - f) + 0.032573 * sin(2 * d + f)) * rad;
  const distance = 385000.56 - 20905.355 * cos(n) - 3699.111 * cos(2 * d - n) - 2955.968 * cos(2 * d) - 569.925 * cos(2 * n);
  const sun = (280.46646 + 36000.76983 * t + 1.914602 * sin(m) + 0.019993 * sin(2 * m)) * rad;

  const apart = acos(cos(lat) * cos(lon - sun));
  const phase = atan2(149597870 * sin(apart), distance - 149597870 * cos(apart));

  const ra = atan2(sin(lon) * cos(tilt) - tan(lat) * sin(tilt), cos(lon));
  const dec = asin(sin(lat) * cos(tilt) + cos(lat) * sin(tilt) * sin(lon));
  const sunRa = atan2(sin(sun) * cos(tilt), cos(sun));
  const sunDec = asin(sin(tilt) * sin(sun));
  const limb = atan2(cos(sunDec) * sin(sunRa - ra), sin(sunDec) * cos(dec) - cos(sunDec) * sin(dec) * cos(sunRa - ra));

  const lean = 1.54242 * rad; // the moon's equator against the Earth's path
  const w = lon - node;
  const a = atan2(sin(w) * cos(lat) * cos(lean) - sin(lat) * sin(lean), cos(w) * cos(lat));
  const facing = {
    lat: asin(-sin(w) * cos(lat) * sin(lean) - sin(lat) * cos(lean)),
    lon: atan2(sin(a - f), cos(a - f)),
  };
  const x = sin(lean) * sin(node);
  const y = sin(lean) * cos(node) * cos(tilt) - cos(lean) * sin(tilt);
  const axis = asin((Math.hypot(x, y) * cos(ra - atan2(x, y))) / cos(facing.lat));

  // The stars have turned this far past Greenwich.
  const turned = 280.46061837 + 360.98564736629 * (t * 36525);
  const over = { lat: dec / rad, lon: part((ra / rad - turned + 180) / 360) * 360 - 180 };

  return { age: part((lon - sun) / (2 * Math.PI)), lit: (1 + cos(phase)) / 2, distance, phase, limb, axis, facing, over };
}

/** The moon's height over the horizon, in degrees, as from the middle of the Earth: at the horizon it
 *  stands up to a degree lower for someone on the ground. */
export function moonHeight(ms: number, lat: number, lon: number): number {
  const { over } = moonAt(ms);
  return asin(sin(lat * rad) * sin(over.lat * rad) + cos(lat * rad) * cos(over.lat * rad) * cos((lon - over.lon) * rad)) / rad;
}

/** The next time after `ms` the moon is at an age: 0 for new, 0.5 for full. */
export function nextMoon(ms: number, age: number): number {
  let at = ms + part(age - moonAt(ms).age) * MONTH * DAY;
  for (let i = 0; i < 6; i++) at += (part(age - moonAt(at).age + 0.5) - 0.5) * MONTH * DAY;
  return at > ms ? at : nextMoon(ms + 2 * DAY, age);
}

const NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
/** The four turning points have a name for the day around them, the times between for the rest. */
export function moonName(age: number): string {
  const quarter = Math.round(age * 4);
  if (Math.abs(age * 4 - quarter) / 4 < 0.58 / MONTH) return NAMES[(quarter % 4) * 2]!;
  return NAMES[Math.floor(age * 4) * 2 + 1]!;
}

/** How to draw the moon lit: the way to the sun, and how the near side is turned, for a picture where
 *  x is right, y is up and z is toward us. `over` turns it all, in radians: 0 has north up. */
export function moonLight({ phase, limb, axis, facing }: Pick<Moon, "phase" | "limb" | "axis" | "facing">, over = 0): { sun: [number, number, number]; turn: Float32Array } {
  const north = axis + over;
  const e = [cos(north), sin(north), 0], n = [-sin(north), cos(north), 0];
  const [sa, ca, so, co] = [sin(facing.lat), cos(facing.lat), sin(facing.lon), cos(facing.lon)];
  // From what is seen to the moon's own north, east and middle.
  const turn = new Float32Array(9);
  for (let i = 0; i < 3; i++) {
    const x = e[i]!, y = n[i]!, z = i === 2 ? 1 : 0;
    const out = z * ca - y * sa;
    turn.set([x * co + out * so, y * ca + z * sa, out * co - x * so], i * 3);
  }
  return { sun: [-sin(limb + over) * sin(phase), cos(limb + over) * sin(phase), cos(phase)], turn };
}
