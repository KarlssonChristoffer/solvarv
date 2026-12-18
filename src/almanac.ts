// What the sun and the moon say by themselves, a few figures each: no weather, nothing fetched.
// Shared by the small lines about them. Runs anywhere, also on a server.
import { moonAt, moonHeight, moonName, nextMoon } from "./luna.js";
import { sideOf } from "./outlook.js";
import { DAY, dayStart, solarDay, sunAltitude, sunAzimuth, sunDay, wallClock, type Place } from "./sun.js";

const MIN = 60_000;
const RAD = Math.PI / 180;

/** The moment between two where something turns from what it is at `a`. */
function turn(a: number, b: number, is: (at: number) => boolean): number {
  const first = is(a);
  for (let i = 0; i < 18; i++) { const mid = (a + b) / 2; if (is(mid) === first) a = mid; else b = mid; }
  return b;
}

export type MoonNow = {
  /** How far it is through its round, 0 new and 0.5 full, how much of it is lit, 0 to 1, and its name. */
  age: number;
  lit: number;
  name: string;
  /** If it is over the horizon, and when it next sets, or rises, in ms. Null when it does not within a day. */
  up: boolean;
  turns: number | null;
  /** The next full or new moon, whichever comes first. */
  next: { at: number; full: boolean };
};

/** The moon at a moment, seen from a place. */
export function moonNow(ms: number, place: Place): MoonNow {
  const m = moonAt(ms);
  const high = (at: number) => moonHeight(at, place.lat, place.lon) > 0;
  const up = high(ms);
  let turns: number | null = null;
  for (let at = ms + 10 * MIN; at <= ms + 25 * 60 * MIN && turns === null; at += 10 * MIN) if (high(at) !== up) turns = turn(at - 10 * MIN, at, high);
  const full = nextMoon(ms, 0.5), dark = nextMoon(ms, 0);
  const name = moonName(m.age);
  // On the day it is full, the next one to tell of is the new one, and the other way round.
  const next = name === "Full moon" ? false : name === "New moon" ? true : full < dark;
  return { age: m.age, lit: +m.lit.toFixed(2), name, up, turns, next: next ? { at: full, full: true } : { at: dark, full: false } };
}

export type Span = { from: number; to: number };
export type GoldenHour = {
  /** What the light is right now, when it is one of the two. */
  now: "golden" | "blue" | null;
  /** The golden hour that is or comes next, within a day and a half, in ms. It is cut short at the moment when it is on. */
  golden: Span | null;
  /** The blue hour next to it: after it in the evening, before it in the morning. */
  blue: Span | null;
  /** True when that golden hour ends the day, false when it starts it. */
  evening: boolean;
};

type Band = "day" | "golden" | "blue" | "night" | "dim";
/** Golden with the sun from 4 degrees under the horizon to 6 over it, blue from 6 under to 4 under. */
const bandOf = (altitude: number): Band => (altitude > 6 ? "day" : altitude >= -4 ? "golden" : altitude >= -6 ? "blue" : "night");

/** The golden hour, when the low sun makes the light warm and the shadows long, and the blue hour
 *  next to it, as photographers count them. */
export function goldenHour(ms: number, place: Place): GoldenHour {
  const band = (at: number) => bandOf(sunAltitude(at, place.lat, place.lon));
  const parts: (Span & { band: Band })[] = [];
  let from = ms, was = band(ms);
  for (let at = ms + 4 * MIN; at <= ms + 36 * 60 * MIN; at += 4 * MIN) {
    const is = band(at);
    if (is === was) continue;
    const edge = turn(at - 4 * MIN, at, (t) => band(t) === was);
    parts.push({ band: was, from, to: edge });
    [from, was] = [edge, is];
  }
  parts.push({ band: was, from, to: ms + 36 * 60 * MIN });
  // Without the sun over the horizon at some time in it there is no golden light, as at noon in the polar night.
  for (const part of parts) {
    if (part.band !== "golden") continue;
    let risen = false;
    for (let at = part.from; at <= part.to && !risen; at += 4 * MIN) risen = sunAltitude(at, place.lat, place.lon) > 0;
    // The one that is on began before now: the sun may have been up in it, and have set since.
    if (part.from === ms) for (let at = ms - 4 * MIN; at >= ms - 24 * 60 * MIN && !risen && band(at) === "golden"; at -= 4 * MIN) risen = sunAltitude(at, place.lat, place.lon) > 0;
    if (!risen && sunAltitude(part.to, place.lat, place.lon) <= 0) part.band = "dim";
  }
  const now = parts[0]!.band === "golden" || parts[0]!.band === "blue" ? parts[0]!.band : null;
  const span = ({ from, to }: Span) => ({ from, to });
  // In the blue hour the line is about that: it ends in the night, or in the morning's golden hour.
  if (now === "blue") return { now, golden: parts[1]?.band === "golden" ? span(parts[1]) : null, blue: span(parts[0]!), evening: parts[1]?.band !== "golden" };
  const i = parts.findIndex((p) => p.band === "golden");
  if (i < 0) return { now, golden: null, blue: null, evening: false };
  const after = parts[i + 1], before = parts[i - 1];
  const evening = after ? after.band !== "day" : before?.band === "day";
  const beside = evening ? after : before;
  return { now, golden: span(parts[i]!), blue: beside?.band === "blue" ? span(beside) : null, evening };
}

export type Shadow = {
  /** The sun's height in degrees. */
  altitude: number;
  /** How long a shadow is, in times the height of what casts it. Null when the sun is down. */
  length: number | null;
  /** The way it falls, in degrees from north toward east, and in a word. Null when the sun is down. */
  toward: number | null;
  side: string | null;
};

/** The shadow of something upright on flat ground. */
export function shadowAt(ms: number, place: Place): Shadow {
  const altitude = sunAltitude(ms, place.lat, place.lon);
  if (altitude <= 0) return { altitude, length: null, toward: null, side: null };
  const toward = (sunAzimuth(ms, place.lat, place.lon) + 180) % 360;
  return { altitude, length: 1 / Math.tan(altitude * RAD), toward: +toward.toFixed(1), side: sideOf(toward) };
}

export type SolsticeAhead = {
  /** The day of the next solstice, as "2026-12-21" is day 20808, and if it is the longest day of the year there. */
  day: number;
  longest: boolean;
  /** Days until then. 0 on the day. */
  days: number;
  /** Minutes of daylight that day. */
  daylight: number;
  /** How many minutes the longest day of the year is longer than the shortest. Near 0 by the equator. */
  swing: number;
};

/** The next longest or shortest day at a place, counted in the days of the place. */
export function solsticeAhead(ms: number, place: Place): SolsticeAhead {
  const today = wallClock(ms, place.timeZone).day;
  // The solstices fall within a day of 21 June and 21 December every year this century.
  const year = new Date(today * DAY).getUTCFullYear();
  const turns = [[year, 5], [year, 11], [year + 1, 5]].map(([y, month]) => ({ day: Math.floor(new Date(0).setUTCFullYear(y!, month, 21) / DAY), june: month === 5 }));
  const next = turns.find((turn) => turn.day >= today)!;
  const daylight = Math.round(sunDay(next.day, place).daylight);
  return { day: next.day, longest: next.june === place.lat >= 0, days: next.day - today, daylight, swing: Math.abs(daylight - Math.round(sunDay(next.day + 183, place).daylight)) };
}

export type LightSince = {
  /** True when the moment is still to come. */
  ahead: boolean;
  /** Sunsets and sunrises between the two moments. Null over more than two months, which is not counted. */
  sunsets: number | null;
  sunrises: number | null;
  /** Full moons between them. Null over more than three years. */
  moons: number | null;
  /** Shortest days of the year between them. */
  winters: number;
  /** Whole days between them, and all of it in minutes. */
  days: number;
  minutes: number;
  /** True when the sun is up at both moments. */
  light: boolean;
};

/** How long it is between two moments, counted in what the sky did. */
export function lightSince(moment: number, now: number, place: Place): LightSince {
  const a = Math.min(moment, now), b = Math.max(moment, now), days = Math.floor((b - a) / DAY);
  let sunsets: number | null = null, sunrises: number | null = null, moons: number | null = null, winters = 0;
  if (days <= 62) {
    sunsets = sunrises = 0;
    for (let d = wallClock(a, place.timeZone).day; d <= wallClock(b, place.timeZone).day; d++) {
      const sun = sunDay(d, place), start = dayStart(d, place.timeZone);
      const between = (minute: number | null) => minute !== null && start + minute * MIN > a && start + minute * MIN <= b;
      if (between(sun.sunset)) sunsets++;
      if (between(sun.sunrise)) sunrises++;
    }
  }
  if (days <= 1100) {
    moons = 0;
    for (let at = nextMoon(a, 0.5); at <= b; at = nextMoon(at + DAY, 0.5)) moons++;
  }
  for (let year = new Date(a).getUTCFullYear(); year <= new Date(b).getUTCFullYear(); year++) {
    const shortest = Date.UTC(year, place.lat >= 0 ? 11 : 5, 21);
    if (shortest > a && shortest <= b) winters++;
  }
  const up = (at: number) => sunAltitude(at, place.lat, place.lon) > 0;
  return { ahead: moment > now, sunsets, sunrises, moons, winters, days, minutes: Math.round((b - a) / MIN), light: up(a) && up(b) };
}

export type SolarNoon = {
  /** When the sun is highest that day, in ms, and as minutes after midnight on the clock. */
  at: number;
  minute: number;
  /** How many minutes after twelve on the clock that is. Negative when it is before. */
  late: number;
  /** How high the sun stands then, in degrees. */
  altitude: number;
};

/** The middle of the day by the sun, on the day of a moment. */
export function solarNoon(ms: number, place: Place): SolarNoon {
  const day = wallClock(ms, place.timeZone).day;
  const at = dayStart(day, place.timeZone) + solarDay(day, place).noon * MIN;
  const minute = wallClock(at, place.timeZone).minute;
  return { at, minute, late: Math.round(minute - 720), altitude: +sunAltitude(at, place.lat, place.lon).toFixed(1) };
}
