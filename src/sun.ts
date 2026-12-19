// Where the sun is, for any place and date. No weather, no network, no dependencies.
// The position is the low-precision formula from the Astronomical Almanac, good to a minute or
// so for sunrise and sunset. Runs anywhere, also on a server.

export type Place = {
  /** Degrees north, negative in the south. */
  lat: number;
  /** Degrees east, negative in the west. */
  lon: number;
  /** IANA time zone, such as "Europe/Stockholm". All hours are shown in this clock. */
  timeZone: string;
  /** Count the hours in winter time all year, so that the light runs on smoothly when the clocks change. */
  steady?: boolean;
};

/** A calendar day, counted in days since 1970-01-01. Has no time zone of its own. */
export type DayNumber = number;

const RAD = Math.PI / 180;
export const DAY = 86_400_000;
const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;

/** The sun's upper edge is on the horizon here, with the bend of the air counted in. */
export const HORIZON = -0.833;

/** The sun's height over the horizon, in degrees. */
export function sunAltitude(ms: number, lat: number, lon: number): number {
  const { declination, hourAngle } = sunPosition(ms, lon);
  const phi = lat * RAD;
  return (
    Math.asin(Math.min(1, 
      Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
    )) / RAD
  );
}

/** The side the sun is on, in degrees from north toward east: 90 east, 180 south. */
export function sunAzimuth(ms: number, lat: number, lon: number): number {
  const { declination, hourAngle } = sunPosition(ms, lon);
  const phi = lat * RAD;
  const fromSouth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi));
  return (((fromSouth / RAD + 180) % 360) + 360) % 360;
}

/** Where the sun stands that day, in radians, and the minute it is highest. From these two the
 *  whole day can be drawn without asking for the sun again. */
export function solarDay(day: DayNumber, place: Place): { declination: number; noon: number } {
  const { declination, hourAngle } = sunPosition(startOf(day, place) + DAY / 2, place.lon);
  const turn = hourAngle / (2 * Math.PI);
  return { declination, noon: 720 - (turn - Math.round(turn)) * 1440 };
}

function sunPosition(ms: number, lon: number) {
  const n = ms / DAY - 10957.5; // days since J2000
  const g = (357.528 + 0.9856003 * n) * RAD;
  const ecliptic = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = 23.439 * RAD;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const sidereal = ((18.697374558 + 24.06570982441908 * n) % 24) * 15 + lon;
  return { declination, hourAngle: sidereal * RAD - ascension };
}

/** How light it is: 0 from six degrees under the horizon and down, 1 from six over and up. */
export const lightAt = (altitude: number) => Math.min(1, Math.max(0, (altitude + 6) / 12));

/** The last moment that is counted with, before and after 1970. The last 800 days a date can hold are
 *  left out, as they leave no room to count on from them. */
export const FARTHEST = 8.64e15 - 800 * 86_400_000;

type Zone = { format: Intl.DateTimeFormat; offsets: Map<number, number> };
const zones = new Map<string, Zone>();
/** A table that has grown this large starts again, so that a page that is open for weeks keeps its size. */
const MOST = 20_000;

/** How far the zone's clock is ahead of UTC, in ms. Kept per half hour, as asking Intl is slow. */
export function zoneOffset(ms: number, timeZone: string): number {
  let zone = zones.get(timeZone);
  // A moment no date can hold has no clock. The zone is still asked for, as one that is none throws.
  if (!(Math.abs(ms) <= 8.64e15)) ms = 0;
  if (!zone) {
    const format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    // The same zone can be written in any letter case, so there is no end to its names.
    if (zones.size >= 600) zones.clear();
    zones.set(timeZone, (zone = { format, offsets: new Map() }));
  }
  const slot = Math.floor(ms / HALF_HOUR);
  let offset = zone.offsets.get(slot);
  if (offset === undefined) {
    const at = slot * HALF_HOUR;
    const p: Record<string, number> = {};
    for (const { type, value } of zone.format.formatToParts(at)) p[type] = Number(value);
    const utc = new Date(at);
    // Zones are less than a day off, so a larger step between the dates is the end of a month.
    const days = p.day! - utc.getUTCDate();
    offset = ((Math.abs(days) > 1 ? -Math.sign(days) : days) * 1440 + p.hour! * 60 + p.minute!) * MINUTE + p.second! * 1000 - (at - Math.floor(at / DAY) * DAY);
    if (zone.offsets.size >= MOST) zone.offsets.clear();
    zone.offsets.set(slot, offset);
  }
  return offset;
}

/** The day and the minute on the wall clock at a moment. */
export function wallClock(ms: number, timeZone: string): { day: DayNumber; minute: number } {
  const local = ms + zoneOffset(ms, timeZone);
  const day = Math.floor(local / DAY);
  return { day, minute: (local - day * DAY) / MINUTE };
}

/** The moment of midnight, by the clock the day has at noon. On the two days a year the clocks
 *  change, the few hours before the change are therefore an hour off. */
export function dayStart(day: DayNumber, timeZone: string): number {
  const noon = day * DAY + DAY / 2;
  return day * DAY - zoneOffset(noon - zoneOffset(noon, timeZone), timeZone);
}

const winters = new Map<string, number>();
/** How far the zone's winter time is ahead of UTC in the year of a day, in ms. */
function winter(day: DayNumber, timeZone: string): number {
  const year = new Date(day * DAY).getUTCFullYear();
  const key = `${year},${timeZone}`;
  let offset = winters.get(key);
  if (offset === undefined) {
    offset = Math.min(zoneOffset(Date.UTC(year, 0, 1), timeZone), zoneOffset(Date.UTC(year, 6, 1), timeZone));
    if (winters.size >= MOST) winters.clear();
    winters.set(key, offset);
  }
  return offset;
}

/** How many minutes the clocks are ahead of winter time that day: 60 in most summers, else 0. */
export const summerTime = (day: DayNumber, timeZone: string) =>
  (day * DAY - dayStart(day, timeZone) - winter(day, timeZone)) / MINUTE;

/** The day and the minute at a moment, by a clock that stays on winter time. */
export function steadyClock(ms: number, timeZone: string): { day: DayNumber; minute: number } {
  const local = ms + winter(Math.floor(ms / DAY), timeZone);
  const day = Math.floor(local / DAY);
  return { day, minute: (local - day * DAY) / MINUTE };
}

const startOf = (day: DayNumber, place: Place) =>
  place.steady ? day * DAY - winter(day, place.timeZone) : dayStart(day, place.timeZone);

/** The sun's height through a day at even steps. `steps` + 1 values, both midnights included. */
export function altitudes(day: DayNumber, place: Place, steps = 144): Float32Array {
  const start = startOf(day, place);
  return Float32Array.from({ length: steps + 1 }, (_, i) => sunAltitude(start + (i * DAY) / steps, place.lat, place.lon));
}

export type SunDay = {
  /** Minutes after midnight. Null when the sun does not cross the horizon that way that day. */
  sunrise: number | null;
  sunset: number | null;
  /** Minutes with the sun up: 0 in polar night, 1440 in midnight sun. */
  daylight: number;
};

/** Sunrise, sunset and the length of the day. A sunset after midnight counts on the day it happens. */
export function sunDay(day: DayNumber, place: Place, curve = altitudes(day, place)): SunDay {
  const step = 1440 / (curve.length - 1);
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let daylight = 0;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]! - HORIZON;
    const b = curve[i]! - HORIZON;
    if (a > 0 && b > 0) daylight += step;
    else if (a > 0 !== b > 0) {
      const crossing = a / (a - b);
      const minute = (i - 1 + crossing) * step;
      if (b > 0) {
        sunrise = minute;
        daylight += (1 - crossing) * step;
      } else {
        sunset = minute;
        daylight += crossing * step;
      }
    }
  }
  return { sunrise, sunset, daylight };
}

/** "2026-12-14" as a day number. NaN when it cannot be read. Years past 9999 are written "+012026". */
export const parseDay = (iso: string): DayNumber => {
  const day = Math.floor(Date.parse(`${/^([+-]\d{6}|\d{4})-\d\d-\d\d/.exec(iso)?.[0]}T00:00:00Z`) / DAY);
  // The last days a date can hold are no days to show: there is nothing to count on to from them.
  return Math.abs(day) * DAY <= FARTHEST ? day : NaN;
};

/** A day number as "2026-12-14". */
export const isoDay = (day: DayNumber): string => new Date(day * DAY).toISOString().split("T")[0]!;

/** The Monday of the week a day is in. */
export const monday = (day: DayNumber): DayNumber => day - ((((day + 3) % 7) + 7) % 7);

/** 523 as "08:43". */
export function clockTime(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** 392 as "6 h 32 min". */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

/** How far the moon is through its round: 0 new, 0.5 full. Good to about a day. */
export function moonAge(ms: number): number {
  const round = (ms - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588853;
  return round - Math.floor(round);
}

/** The season: -1 in the coldest weeks, 1 in the warmest, and weaker toward the equator.
 *  The warmest weeks come about a month after the longest day. */
export function warmth(day: DayNumber, lat: number): number {
  const turn = ((day - parseDay("2026-07-21")) / 365.2425) * 2 * Math.PI;
  return Math.cos(turn) * Math.max(-1, Math.min(1, lat / 45));
}
