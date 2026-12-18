// What the weather and the sun say together, a few figures each. Shared by the small weather
// components. Runs anywhere, also on a server.
import { cloudAt, type Hour, type Weather } from "./live.js";
import { moonAt, moonHeight } from "./luna.js";
import { DAY, HORIZON, dayStart, solarDay, sunAltitude, wallClock, type Place } from "./sun.js";

const MIN = 60_000;
const STEP = 10 * MIN;
const RAD = Math.PI / 180;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** The next time the sun rises or sets after a moment, or only one of the two. Null when it does not
 *  for two days, as in polar night and under the midnight sun. It follows the sun itself, so a day
 *  with two sunsets, as near the midnight sun, has them both. */
export function nextSun(ms: number, place: Place, which?: "rise" | "set"): { at: number; rise: boolean } | null {
  const up = (at: number) => sunAltitude(at, place.lat, place.lon) > HORIZON;
  let was = up(ms);
  for (let at = ms + STEP; at <= ms + 2 * DAY; at += STEP) {
    const is = up(at);
    if (is !== was && (!which || (which === "rise") === is)) {
      let a = at - STEP, b = at;
      for (let i = 0; i < 16; i++) { const mid = (a + b) / 2; if (up(mid) === is) b = mid; else a = mid; }
      return { at: Math.round(b), rise: is };
    }
    was = is;
  }
  return null;
}

/** One figure of the hours ahead at a moment. Null where they do not have it. */
function aheadAt(w: Weather, ms: number, what: "low" | "mid" | "high" | "uv"): number | null {
  const hours = w.ahead;
  const of = (h: Hour | undefined) => h?.[what] ?? null;
  for (let i = 0; i < hours.length - 1; i++) {
    const a = hours[i]!, b = hours[i + 1]!;
    if (ms < a.at || ms > b.at) continue;
    const x = of(a), y = of(b);
    return x === null || y === null ? null : x + ((y - x) * (ms - a.at)) / (b.at - a.at || 1);
  }
  if (hours.length && ms > hours.at(-1)!.at) return of(hours.at(-1));
  // The hour that is, before the first whole one.
  return hours.length && hours[0]!.at - ms < 60 * MIN ? of(hours[0]) : null;
}

export type SunGap = {
  /** "out": the sun is up and through the clouds. "later": it will be, at `at`. "none": it is up within
   *  a day, but behind clouds. "down": it does not rise for a day. */
  sun: "out" | "later" | "none" | "down";
  /** When the sun is next through, in ms. Null when it is out already, and when it does not come. */
  at: number | null;
  /** With "later": true when it is there from the moment the sun rises. */
  rise: boolean;
  /** With "out": when that ends, in ms, and what ends it. Null when it lasts the day. */
  until: number | null;
  ends: "clouds" | "sunset" | null;
  /** How much of the sky is covered now, 0 to 1, to the twentieth. */
  cloud: number;
};

/** With half the sky or less covered, the sun counts as through. */
const OPEN = 0.5;

/** When the sun is next up and through the clouds, within a day. The hours ahead are known by the hour,
 *  so the times of the clouds are good to about that. */
export function sunGap(w: Weather, ms: number, place: Place): SunGap {
  const up = (at: number) => sunAltitude(at, place.lat, place.lon) > HORIZON;
  const open = (at: number) => cloudAt(w, at) <= OPEN;
  const cloud = Math.round(cloudAt(w, ms) * 20) / 20;
  const first = Math.ceil((ms + 1) / STEP) * STEP, end = ms + DAY;
  if (up(ms) && open(ms)) {
    for (let at = first; at <= end; at += STEP) {
      if (!up(at)) return { sun: "out", at: null, rise: false, until: nextSun(ms, place, "set")?.at ?? at, ends: "sunset", cloud };
      if (!open(at)) return { sun: "out", at: null, rise: false, until: at, ends: "clouds", cloud };
    }
    return { sun: "out", at: null, rise: false, until: null, ends: null, cloud };
  }
  let any = up(ms), was = up(ms);
  for (let at = first; at <= end; at += STEP) {
    const is = up(at);
    if (is && open(at)) {
      // Clear as the sun comes up: then it is there from sunrise, not from the nearest ten minutes.
      const rise = !was ? nextSun(at - STEP, place, "rise") : null;
      return { sun: "later", at: rise?.at ?? at, rise: !was, until: null, ends: null, cloud };
    }
    any ||= is;
    was = is;
  }
  return { sun: any ? "none" : "down", at: null, rise: false, until: null, ends: null, cloud };
}

export type SunsetLook = {
  /** The next sunset, in ms. Null when the sun does not set for a day. */
  at: number | null;
  /** "vivid": high clouds to catch the light, and an open horizon. "fine": some of both. "pale": little
   *  colour. "clear": no clouds to colour. "grey": behind low clouds. "none": no sunset. */
  look: "vivid" | "fine" | "pale" | "clear" | "grey" | "none";
  /** How much colour to hope for, 0 to 1. */
  score: number;
  /** The clouds at sunset, 0 to 1: those that catch the light, and the low ones that hide it. */
  high: number;
  low: number;
  /** True when the weather told the low, middle and high clouds apart. Without that it is more of a guess. */
  layers: boolean;
};

/** How the next sunset will look, by a rule of thumb: the light needs middle and high clouds to land
 *  on, about half a sky of them, and a horizon free of low clouds to come in under them. Where the
 *  weather has no layers, all its clouds count as one, and a thick cover as low. */
export function sunsetLook(w: Weather, ms: number, place: Place): SunsetLook {
  const set = nextSun(ms, place, "set");
  if (!set) return { at: null, look: "none", score: 0, high: 0, low: 0, layers: false };
  const all = cloudAt(w, set.at);
  const [l, m, h] = [aheadAt(w, set.at, "low"), aheadAt(w, set.at, "mid"), aheadAt(w, set.at, "high")];
  const layers = l !== null && m !== null && h !== null;
  const low = layers ? l : all > 0.85 ? all : all * 0.3;
  const high = layers ? Math.max(h, m * 0.8) : all;
  const colour = clamp(1 - ((high - 0.5) / 0.5) ** 2);
  // Clouds of an unknown height may be the wrong ones, so they promise less.
  const score = +(colour * (1 - low) ** 1.5 * (layers ? 1 : 0.75)).toFixed(2);
  const look = low >= 0.75 ? "grey" : high < 0.12 && low < 0.3 ? "clear" : score >= 0.65 ? "vivid" : score >= 0.25 ? "fine" : "pale";
  return { at: set.at, look, score, high: +high.toFixed(2), low: +low.toFixed(2), layers };
}

export type StarNight = {
  /** "many": dark, clear and no bright moon. "some": between clouds, or only the bright ones next to the moon. "none". */
  stars: "many" | "some" | "none";
  /** "now": it is dark. "later": it gets dark at `dark`. "never": it does not get dark enough tonight. */
  when: "now" | "later" | "never";
  /** With "later": when the stars can be seen, in ms, to the minute: as it gets dark, or as the clouds part after that. */
  dark: number | null;
  /** How much of the sky clouds cover then, 0 to 1, to the twentieth. Null when the weather is not known. */
  cloud: number | null;
  /** How much of the moon is lit, 0 to 1, when it is up in the dark. 0 when it is down. */
  moon: number;
};

/** The sun this far down, in degrees, and the sky is dark enough for more than the brightest stars. */
const DARK = -12;
/** With this much of the sky covered, there are no stars to speak of. */
const COVER = 0.7;

/** If tonight is a night for stars: how dark it gets, the clouds then, and the moon. Without weather
 *  it answers for a clear sky, and `cloud` is null. */
export function starNight(w: Weather | null, ms: number, place: Place): StarNight {
  const dark = (at: number) => sunAltitude(at, place.lat, place.lon) < DARK;
  // The darkest minute of the night that is, or of the one that comes.
  const { day } = wallClock(ms, place.timeZone);
  const darkest = (night: number) => dayStart(night, place.timeZone) + (solarDay(night, place).noon - 720) * MIN;
  const deepest = darkest(day) > ms ? darkest(day) : darkest(day + 1);
  let at = ms, when: StarNight["when"] = dark(ms) ? "now" : "never";
  if (when === "never" && dark(deepest)) {
    let a = ms, b = deepest;
    for (let i = 0; i < 20; i++) { const mid = (a + b) / 2; if (dark(mid)) b = mid; else a = mid; }
    at = b;
    when = "later";
  }
  // Under clouds as it gets dark, the night may still clear: the first half hour that does is the one told of.
  if (w && when !== "never" && cloudAt(w, at) >= COVER) {
    const last = w.ahead.at(-1)?.at ?? 0;
    for (let then = Math.ceil((at + 1) / (3 * STEP)) * 3 * STEP; then <= last && dark(then); then += 3 * STEP) {
      if (cloudAt(w, then) >= COVER) continue;
      [at, when] = [then, "later"];
      break;
    }
  }
  at = when === "later" ? Math.round(at / MIN) * MIN : at;
  const cloud = w ? Math.round(cloudAt(w, at) * 20) / 20 : null;
  const moon = moonHeight(at, place.lat, place.lon) > 0 ? +moonAt(at).lit.toFixed(2) : 0;
  const stars = when === "never" || (cloud ?? 0) >= COVER ? "none" : (cloud ?? 0) >= 0.3 || moon > 0.6 ? "some" : "many";
  return { stars, when, dark: when === "later" ? at : null, cloud, moon };
}

export type UvLevel = "low" | "moderate" | "high" | "very high" | "extreme";
export type UvDay = {
  /** The UV index now. */
  uv: number;
  level: UvLevel;
  /** The highest it gets in what is left of the day, and when, in ms. `peakAt` is null when that is now. */
  peak: number;
  peakAt: number | null;
  /** When it is under 3 again, in ms, where it is 3 or more now and gets there before midnight. */
  until: number | null;
  /** True when it is worked out from the sun's height, not handed in or measured. */
  guess: boolean;
};

/** The words the World Health Organization has for the index. */
export const uvLevel = (uv: number): UvLevel => (uv < 2.5 ? "low" : uv < 5.5 ? "moderate" : uv < 7.5 ? "high" : uv < 10.5 ? "very high" : "extreme");

/** The UV index under a clear sky from the sun's height in degrees: a rule of thumb, at sea level. The
 *  ozone layer is counted as thin at the equator and thicker toward the poles, as it is on the whole,
 *  so give the latitude. Snow, height and a thin day give more. */
export function clearUv(altitude: number, lat = 45): number {
  if (altitude <= 0) return 0;
  const ozone = 265 + 85 * Math.min(1, Math.abs(lat) / 60);
  // 0.93 is for the haze of an ordinary clear day.
  return 12.5 * Math.sin(altitude * RAD) ** 2.42 * (ozone / 300) ** -1.23 * 0.93;
}

/** The UV index at a moment: from the hours ahead where they have it, else from the sun's height,
 *  with the clouds taken off when they are known. */
export function uvOn(w: Weather | null, at: number, place: Place): number {
  const known = w ? aheadAt(w, at, "uv") : null;
  if (known !== null) return known;
  const clear = (then: number) => clearUv(sunAltitude(then, place.lat, place.lon), place.lat);
  // An index given for now says how far under the clear sky the day is, and the rest of the day follows it.
  const now = w && Number.isFinite(w.uv) ? clear(w.at) : 0;
  if (w && now > 0.5) return clear(at) * Math.min(1.5, w.uv / now);
  return clear(at) * (w ? 1 - 0.6 * cloudAt(w, at) ** 3 : 1);
}

/** The UV index now and for the rest of the day at a place. */
export function uvDay(w: Weather | null, ms: number, place: Place): UvDay {
  const measured = !!w && Number.isFinite(w.uv) && Math.abs(w.at - ms) < 60 * MIN;
  const uv = measured ? w.uv : uvOn(w, ms, place);
  const end = dayStart(wallClock(ms, place.timeZone).day + 1, place.timeZone);
  let peak = uv, peakAt: number | null = null, until: number | null = null;
  for (let at = Math.ceil((ms + 1) / STEP) * STEP; at <= end; at += STEP) {
    const then = uvOn(w, at, place);
    if (then > peak + 0.25) [peak, peakAt] = [then, at];
    if (uv >= 3 && until === null && then < 3) until = at;
  }
  return { uv: +uv.toFixed(1), level: uvLevel(uv), peak: +peak.toFixed(1), peakAt, until, guess: !measured && (!w || aheadAt(w, ms, "uv") === null) };
}

export type Wind = {
  /** Metres a second. */
  speed: number;
  /** The strongest gusts, in metres a second. Null when not known. */
  gust: number | null;
  /** Where it comes from, in degrees, 0 north and 90 east, and in a word. Null when not known, or when it is calm. */
  from: number | null;
  side: string | null;
  /** On Beaufort's scale, 0 to 12, and the name of that step. */
  force: number;
  name: string;
};

const STEPS = [0.5, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
const NAMES = ["Calm", "Light air", "Light breeze", "Gentle breeze", "Moderate breeze", "Fresh breeze", "Strong breeze", "Near gale", "Gale", "Strong gale", "Storm", "Violent storm", "Hurricane"];
const SIDES = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];

/** A side of the compass in a word, from degrees: 0 north, 90 east. */
export const sideOf = (degrees: number) => SIDES[Math.round((((degrees % 360) + 360) % 360) / 45) % 8]!;

/** The wind of some weather, with its step on Beaufort's scale and the side it comes from. */
export function windOf(w: Weather): Wind {
  const force = STEPS.filter((least) => w.wind >= least).length;
  const from = force && Number.isFinite(w.direction) ? w.direction : null;
  return {
    speed: w.wind,
    gust: Number.isFinite(w.gust) && w.gust > w.wind ? w.gust : null,
    from,
    side: from === null ? null : sideOf(from),
    force,
    name: NAMES[force]!,
  };
}
