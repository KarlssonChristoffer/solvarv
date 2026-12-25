import { gave, type Weather } from "./live.js";

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** A number from 0 to 1 that a day always has, sliding on to the next day's. */
export function dice(day: number, salt: number): number {
  const of = (n: number) => { const v = Math.sin((n % 9973) * 12.9898 + salt) * 43758.5453; return v - Math.floor(v); };
  const whole = Math.floor(day);
  return of(whole) + (of(whole + 1) - of(whole)) * (day - whole);
}

/** What the days have made up for them, at a moment in days where a whole number is the noon of that
 *  day. A day's own is at its noon. From there it goes over into the next day's, slowly first and last,
 *  and is halfway at midnight: nothing changes because the date does. */
export function between(moment: number, of: (day: number) => number): number {
  const from = Math.floor(moment), on = moment - from, t = on * on * (3 - 2 * on);
  return t === 0 ? of(from) : of(from) * (1 - t) + of(from + 1) * t;
}

/** What a picture draws of the weather. */
export interface Air {
  /** Rain, falling snow and wind, each 0 to 1, and which way the wind goes across, -1 to 1. */
  fall: number[];
  /** Low, middle and high clouds, 0 to 1. */
  deck: number[];
  /** What kind the clouds are, each 0 to 1: how much the heaps tower, a thunderhead, how much the
   *  middle clouds are small ones in rows, and fog. */
  kind: number[];
  /** Which way the wind goes, in turns from north through east. Where it is not known, east: the
   *  wind from the west that is most common far from the equator. */
  toward: number;
}

/** The weather made up for a moment, in days where a whole number is the noon of that day, as
 *  `between` has it. `cloud` is how much of the sky is covered on a day, `frost` how white the ground is. */
export function airAt(moment: number, cloud: (day: number) => number, south: boolean, frost: (day: number) => number): { cloud: number; air: Air } {
  const from = Math.floor(moment);
  const one = airOf(null, cloud(from), from, south, frost(from));
  if (moment === from) return { cloud: cloud(from), air: one };
  const two = airOf(null, cloud(from + 1), from + 1, south, frost(from + 1));
  const mix = (a: number[], b: number[]) => a.map((v, i) => between(moment, (day) => (day === from ? v : b[i]!)));
  const deck = mix(one.deck, two.deck), [rain, snow, wind, across] = mix(one.fall, two.fall);
  // It stops falling before the sky has cleared, and starts once it has clouded over: not out of a
  // half clear sky. At the noons nothing is taken away.
  const on = moment - from, wet = 1 - (1 - ramp(0.2, 0.6, deck[0]!)) * ramp(0, 0.15, on * (1 - on));
  return { cloud: between(moment, cloud), air: { fall: [rain! * wet, snow! * wet, wind!, across!], deck, kind: mix(one.kind, two.kind), toward: one.toward } };
}

/** What falls and blows, and the clouds by their height, for a sky `cloud` covered. Weather that
 *  says nothing of the heights gets them from how much is covered: a full cover is a low one.
 *  With no weather it is made up from the day: about one grey day in two has rain, or snow where
 *  `frost` says the ground is white, under a low cover. `south` is for a place below the equator,
 *  where the picture looks north.
 *
 *  The kind of cloud follows what makes it. Air that rises hard builds the heaps into towers, and
 *  thunder puts one great cloud with a flat top over them. Middle clouds that do not cover the sky
 *  are small ones in rows, the mackerel sky. Fog is a cloud on the ground. */
export function airOf(weather: Weather | null, cloud: number, day: number, south = false, frost = 0): Air {
  if (!weather) {
    const kind = dice(day, 3);
    const wet = ramp(0.6, 0.8, cloud) * ramp(0.3, 0.5, dice(day, 4));
    const falls = wet * (0.3 + 0.5 * dice(day, 5));
    const white = ramp(0.4, 0.6, frost);
    const low = cloud * cloud * (1 - kind);
    const thunder = wet * ramp(0.72, 0.8, dice(day, 11)) * (1 - white);
    return {
      kind: [
        Math.max(thunder, dice(day, 10) ** 2 * (1 - white) * ramp(0.15, 0.45, cloud)),
        thunder,
        ramp(0.5, 0.7, dice(day, 12)) * ramp(0.2, 0.4, cloud) * (1 - ramp(0.75, 0.95, cloud)) * (1 - wet),
        ramp(0.94, 0.98, dice(day, 13)),
      ],
      fall: [falls * (1 - white), falls * white, 0.15 + 0.4 * dice(day, 6) ** 2 + 0.2 * wet, -1],
      // Thunder comes from a broken sky of towers, not from under a full cover.
      deck: [(low + (Math.max(low, 0.92) - low) * Math.min(1, wet * 3)) * (1 - 0.3 * thunder), cloud * 0.5, cloud * (0.4 + 0.6 * kind)],
      toward: 0.25,
    };
  }
  const hour = weather.ahead.filter((h) => h.low !== undefined && h.mid !== undefined && h.high !== undefined)
    .sort((a, b) => Math.abs(a.at - weather.at) - Math.abs(b.at - weather.at))[0];
  const layered = !!hour && Math.abs(hour.at - weather.at) < 5_400_000;
  const deck = layered ? [hour.low!, hour.mid!, hour.high!] : [cloud * cloud, cloud * 0.6, cloud * 0.7];
  // The picture looks toward the sun at noon: south in the north, with east to the left.
  const across = Number.isFinite(weather.direction) ? Math.sin((weather.direction * Math.PI) / 180) * (south ? -1 : 1) : -1;
  const wind = gave(weather, "wind") ? ramp(0.5, 14, Math.max(weather.wind, (weather.gust || 0) * 0.6)) : 0.3;
  const { code } = weather;
  // Under a full low cover the thunderhead can not be seen.
  const thunder = code >= 95 ? 1 - ramp(0.7, 0.95, deck[0]!) : 0;
  const tower = Math.max(thunder, code >= 80 && code <= 86 ? 0.8 : 0, ramp(250, 1500, weather.cape || 0));
  const fog = Math.max(code === 45 || code === 48 ? 1 : 0, Number.isFinite(weather.visibility) ? ramp(4000, 400, weather.visibility) : 0);
  // Only middle clouds that are known to be there: a guess at the heights says nothing of their kind.
  const ripple = !layered ? 0 : ramp(0.25, 0.45, deck[1]!) * (1 - ramp(0.7, 0.95, deck[1]!)) * (1 - ramp(0.5, 0.9, deck[0]!)) * (1 - tower);
  // The weather says where the wind comes from.
  const toward = Number.isFinite(weather.direction) ? ((weather.direction / 360 + 0.5) % 1 + 1) % 1 : 0.25;
  return { fall: [Math.min(1, Math.sqrt(weather.rain / 5)), Math.min(1, Math.sqrt(weather.snowfall / 2)), wind, across], deck, kind: [tower, thunder, ripple, fog], toward };
}

/** How fast a wind of that strength, 0 to 1, carries the waves over the lake, in the measure of `waves` in scene-day.ts, a second. */
export const swims = (wind: number): number => 0.04 + 0.1 * wind;
/** How far the wind has carried the waves, kept to numbers the shader can be exact with. The waves are turned and scaled before they are read,
 *  so they do not come round here: each time it starts over they jump. It starts at 0, so that lies as far from there as it can, many hours off. */
export const swum = (at: number): number => ((((at + 2048) % 4096) + 4096) % 4096) - 2048;
