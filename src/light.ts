import type { Inks, RGB } from "./element.js";
import { sunUpAt } from "./tilt.js";

/** What the light of the hour goes by. `year`, `air`, `land`, `oval`, `fall` and `deck` are the uniforms of those names, `up` how high the
 *  sun stands in degrees, `moon` how bright the moon is and `against` how much of the sun's light comes from behind something tall. */
export type Hour = {
  inks: Inks; up: number; moon: number; against: number;
  year: readonly number[]; air: readonly number[]; land: readonly number[]; oval: readonly number[]; fall: readonly number[]; deck: readonly number[];
};
/** The names of the values that `lightOf` gives, as the scenes have them: colours first and then numbers. */
export type Lit = { uHigh: Three; uLow: Three; uKey: Three; uAmb: Three; uLeaf: Three; uHour: [a: number, day: number, dark: number, lights: number]; uVeil: [veil: number, shadow: number] };
type Three = [number, number, number];

const step = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
const each = (f: (i: number) => number): Three => [f(0), f(1), f(2)];
const mix = (a: readonly number[], b: readonly number[], t: number) => each((i) => a[i]! + (b[i]! - a[i]!) * t);
const times = (a: readonly number[], b: readonly number[] | number) => each((i) => a[i]! * (typeof b === "number" ? b : b[i]!));
const plus = (a: readonly number[], b: readonly number[] | number) => each((i) => a[i]! + (typeof b === "number" ? b : b[i]!));
const grey = (a: readonly number[]) => 0.34 * (a[0]! + a[1]! + a[2]!);
const part = (c: RGB): Three => each((i) => c[i]! / 255);

/** The light of the hour, which every part of the day's picture is drawn in. It is the same all over the picture, so it is worked out here
 *  once and not in the shaders: there it was written out in each of them, and each was slower to build for it.
 *  What the hills hide of the sun comes on top of it there. */
export function lightOf({ inks, up: a, moon, against, year, air, land, oval, fall, deck }: Hour): Lit {
  const night = part(inks.night), dusk = part(inks.dusk), noon = part(inks.day);
  const day = step(-7, 4, a), dark = 1 - step(-17, -7, a), lights = (1 - step(-12, -5, a)) * land[2]!;
  // The colour of the sky straight up and at the horizon, as `zenith` and `rim` in gl.ts have them for the other pictures.
  let top = mix(plus(times(night, 0.035), [0.004, 0.006, 0.02]), times(night, 0.1), step(-20, -10, a));
  top = mix(top, times(mix(night, dusk, 0.1), 0.42), step(-15, -1, a));
  top = mix(top, plus(times(night, 0.72), [0.02, 0.06, 0.04]), step(-1, 9, a));
  top = mix(top, times(mix(night, [0.36, 0.72, 1], 0.6), 0.86), step(8, 40, a));
  let low = mix(times(night, 0.12), times(night, 0.34), step(-18, -9, a));
  low = mix(low, times(mix(night, dusk, 0.62), 0.92), step(-13, -4, a));
  low = mix(low, times(dusk, [1.12, 0.98, 0.86]), step(-5, 0, a));
  low = mix(low, times(mix(dusk, noon, 0.75), 1.04), step(0, 8, a));
  low = mix(low, mix(noon, [0.86, 0.95, 1], 0.62), step(8, 34, a));
  // The lights colour the land under them: green, and redder in a storm.
  const green = times(mix([0.05, 0.34, 0.2], [0.24, 0.14, 0.22], oval[2]! * 0.35), oval[2]! * oval[3]! * lights);
  top = mix(plus(top, times(night, times([0.03, 0.045, 0.085], dark))), [0.42, 0.52, 0.72], air[0]! * air[0]! * 0.45 * day);
  low = plus(plus(low, times([-0.02, 0, 0.05], year[0]! * day)), times(night, 0.09 * dark));
  let key = times(mix(times(dusk, [1.15, 0.8, 0.62]), [1, 0.97, 0.88], step(0, 22, a)), step(-3, 12, a) * (1 - 0.45 * air[0]!));
  let amb = plus(times(mix(top, low, 0.4), 0.72), times(plus(times(night, 0.07 + 0.24 * moon), times(green, 0.5)), dark));
  // Under a low cover the light comes from everywhere and has little colour.
  const veil = step(0.6, 1, deck[0]!);
  const lead = times(mix(times([0.9, 0.98, 1.14], grey(mix(top, low, 0.5))), times([0.5, 0.58, 0.7], 0.12 + 0.88 * day), 0.5), 1 - 0.18 * Math.max(fall[0]!, fall[1]!));
  top = mix(top, times(lead, 0.92), veil * 0.85);
  low = mix(low, times(lead, 1.1), veil * 0.75);
  key = times(key, 1 - 0.65 * veil);
  amb = mix(amb, plus(times(lead, 0.72), times(night, 0.07 * dark)), veil * 0.8);
  const leaf = mix(mix(mix([0.15, 0.27, 0.09], [0.34, 0.46, 0.12], year[3]!), [0.86, 0.4, 0.07], year[1]!), [0.22, 0.17, 0.15], year[2]!);
  return { uHigh: top, uLow: low, uKey: key, uAmb: amb, uLeaf: leaf, uHour: [a, day, dark, lights], uVeil: [veil, against * step(-3, 0.5, a) * (1 - step(12, 30, a)) * (1 - veil)] };
}
/** How high in the picture the sun is drawn. The hills are low, and it is drawn larger than it is, so its upper edge would stand over them a
 *  while after the time that is given for its setting. The last degrees down it sinks a little faster, and is gone when it says. */
export const sunHigh = (up: number) => sunUpAt(up) - 0.014 * (1 - step(-0.833, 1, up));
