/** Where the horizon is in the picture, in parts of its height from below, and how many picture heights it is once round it. */
export const SHORE = 0.36, ROUND = 6.4;
/** How high a degree is in the picture. It is as high as it is wide, so what is in the sky stands as high over the
 *  shore as it does out of doors, and climbs as steeply. */
export const DEGREE = ROUND / 360;
/** How high in the picture a thing is that stands so many degrees over the horizon. */
export const upAt = (altitude: number) => SHORE + altitude * DEGREE;
/** The same for the sun. The shore is where it is said to set: with its middle 0.833 degrees under the horizon. */
export const sunUpAt = (altitude: number) => upAt(altitude + 0.833);

/** How far up there is something to see, in picture heights: a little past straight up. */
export const HIGHEST = 2.12;
/** How softly the camera sets off upward, in picture heights. */
const SOFT = 0.06;
/** How far up the lower edge of what is seen goes, for something `high` in the picture to be no higher than `ceiling` in what is seen. It is
 *  0 for what is low, with the water at the foot of the picture, and the shore goes out of it when the sun is about 45 degrees up. */
export function tiltFor(high: number, ceiling: number): number {
  const over = high - ceiling + SOFT;
  return over <= 0 ? 0 : over < 2 * SOFT ? (over * over) / (4 * SOFT) : high - ceiling;
}

/** How the camera tilts up and down. It goes with what it looks at, as that climbs and sinks. When it looks at something else, or that
 *  is suddenly in another place, it goes there softly. */
export class Tilt {
  /** Where the lower edge of what is seen is, in picture heights. */
  low = NaN;
  #key = "";
  #to = NaN;
  /** How far it still is from where it is to be, and how fast that changes. */
  #left = 0;
  #pace = 0;
  /** `passed` seconds go by while it looks at `key`, for which it has to be `to` up. True while there is more to come. */
  step(passed: number, key: string, to: number, quiet: boolean): boolean {
    if (quiet || Number.isNaN(this.low)) this.#left = this.#pace = 0;
    else {
      if (key !== this.#key || Math.abs(to - this.#to) > 0.12) this.#left = this.low - to;
      for (let t = Math.min(passed, 0.1); t > 1e-9; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240);
        this.#pace -= (CALM * CALM * this.#left + 2 * CALM * this.#pace) * h;
        this.#left += this.#pace * h;
      }
      if (Math.abs(this.#left) < 1e-4 && Math.abs(this.#pace) < 1e-3) this.#left = this.#pace = 0;
    }
    this.#key = key;
    this.#to = to;
    this.low = Math.max(0, to + this.#left);
    return this.#left !== 0;
  }
}
const CALM = 4;

/** For how long before and after a moment the way to something that goes by overhead is taken together, in turns of its day: 75 minutes. */
const LONG = 75 / 1440, PARTS = 720;
/** The way to look at something that goes by, in turns, at `hour`, which is its hour angle in turns. `way` is the way to it at an hour angle, and `peak` how high
 *  it gets, in degrees. High up in the tropics it goes from one side of the sky to the other in a few minutes. Whoever follows it
 *  turns round in good time, with it still high in front of them. Where it stays lower this is the way to it, and nothing else. */
export function around(way: (hour: number) => number, hour: number, peak: number): number {
  const here = way(hour), long = LONG * Math.min(1, Math.max(0, (peak - 60) / 20));
  if (long * PARTS < 1) return here;
  // The moments are the same whatever the hour, and count for less the further off they are: so one that comes in or goes out is not seen.
  let sum = 0, all = 0;
  for (const side of [-1, 1]) {
    let last = here, on = 0;
    for (let i = side < 0 ? Math.ceil(hour * PARTS) - 1 : Math.ceil(hour * PARTS); Math.abs(i / PARTS - hour) < long; i += side) {
      const now = way(i / PARTS), much = 1 - Math.abs(i / PARTS - hour) / long;
      on += now - last - Math.round(now - last);
      last = now;
      sum += on * much;
      all += much;
    }
  }
  return here + (all ? sum / all : 0);
}
