import { gave, type Weather } from "./live.js";

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** A number from 0 to 1 that a day always has, sliding on to the next day's. */
export function dice(day: number, salt: number): number {
  const of = (n: number) => { const v = Math.sin((n % 9973) * 12.9898 + salt) * 43758.5453; return v - Math.floor(v); };
  const whole = Math.floor(day);
  return of(whole) + (of(whole + 1) - of(whole)) * (day - whole);
}

/** What a picture draws of the weather. */
export interface Air {
  /** Rain, falling snow and wind, each 0 to 1, and which way the wind goes across, -1 to 1. */
  fall: number[];
  /** Low, middle and high clouds, 0 to 1. */
  deck: number[];
}

/** What falls and blows, and the clouds by their height, for a sky `cloud` covered. Weather that
 *  says nothing of the heights gets them from how much is covered: a full cover is a low one.
 *  With no weather it is made up from the day: about one grey day in two has rain, or snow where
 *  `frost` says the ground is white, under a low cover. `south` is for a place below the equator,
 *  where the picture looks north. */
export function airOf(weather: Weather | null, cloud: number, day: number, south = false, frost = 0): Air {
  if (!weather) {
    const kind = dice(day, 3);
    const wet = ramp(0.6, 0.8, cloud) * ramp(0.3, 0.5, dice(day, 4));
    const falls = wet * (0.3 + 0.5 * dice(day, 5));
    const white = ramp(0.4, 0.6, frost);
    const low = cloud * cloud * (1 - kind);
    return {
      fall: [falls * (1 - white), falls * white, 0.15 + 0.4 * dice(day, 6) ** 2 + 0.2 * wet, -1],
      deck: [low + (Math.max(low, 0.92) - low) * Math.min(1, wet * 3), cloud * 0.5, cloud * (0.4 + 0.6 * kind)],
    };
  }
  const hour = weather.ahead.filter((h) => h.low !== undefined && h.mid !== undefined && h.high !== undefined)
    .sort((a, b) => Math.abs(a.at - weather.at) - Math.abs(b.at - weather.at))[0];
  const deck = hour && Math.abs(hour.at - weather.at) < 5_400_000 ? [hour.low!, hour.mid!, hour.high!] : [cloud * cloud, cloud * 0.6, cloud * 0.7];
  // The picture looks toward the sun at noon: south in the north, with east to the left.
  const across = Number.isFinite(weather.direction) ? Math.sin((weather.direction * Math.PI) / 180) * (south ? -1 : 1) : -1;
  const wind = gave(weather, "wind") ? ramp(0.5, 14, Math.max(weather.wind, (weather.gust || 0) * 0.6)) : 0.3;
  return { fall: [Math.min(1, Math.sqrt(weather.rain / 5)), Math.min(1, Math.sqrt(weather.snowfall / 2)), wind, across], deck };
}
