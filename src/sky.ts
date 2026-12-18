// The sky at one moment, in words and as a small picture. Shared by the small components and the cards.
// Runs anywhere, also on a server.
import { moonAt, moonName } from "./luna.js";
import { DAY, HORIZON, clockTime, duration, lightAt, sunAltitude, sunDay, wallClock, type Place } from "./sun.js";
import { blend, fromHex, toHex, tones } from "./tone.js";

export type SkyPart = "day" | "dawn" | "dusk" | "night";

export type Sky = {
  /** The moment, in ms. */
  moment: number;
  /** The sun's height in degrees. */
  altitude: number;
  /** 0 at night, 1 in full day. */
  light: number;
  /** Day from six degrees up, night from six degrees down, and dawn or dusk between. */
  part: SkyPart;
  /** How far the moon is through its round, 0 new and 0.5 full, and its name. */
  moon: { age: number; lit: number; name: string };
  /** The time on the wall clock, such as "23:41". */
  time: string;
  /** About the light, such as "2 h 40 min after sunset". */
  text: string;
};

/** The sky at a moment and a place. */
export function skyAt(ms: number, place: Place): Sky {
  const altitude = sunAltitude(ms, place.lat, place.lon);
  const { day, minute } = wallClock(ms, place.timeZone);
  // Dawn while the sun climbs. By the clock it would be dawn from midnight, when at the midnight sun it still sinks.
  const part: SkyPart = altitude > 6 ? "day" : altitude < -6 ? "night" : sunAltitude(ms + 60_000, place.lat, place.lon) > altitude ? "dawn" : "dusk";
  const m = moonAt(ms);
  return { moment: ms, altitude, light: lightAt(altitude), part, moon: { age: m.age, lit: m.lit, name: moonName(m.age) }, time: clockTime(Math.floor(minute)), text: lightText(day, minute, place) };
}

/** Where a minute stands against that day's sunrise and sunset. */
function lightText(day: number, minute: number, place: Place): string {
  const sun = sunDay(day, place);
  if (sun.daylight === 0) return "polar night";
  if (sun.daylight >= 1439) return "midnight sun";
  const near = (m: number) => (Math.abs(m) < 1 ? "" : duration(Math.abs(m)));
  const { sunrise, sunset } = sun;
  if (sunrise !== null && minute < sunrise) {
    const before = sunrise - minute;
    // Long before sunrise is still the night after yesterday's sunset.
    const evening = sunDay(day - 1, place).sunset;
    if (evening !== null && before > minute + 1440 - evening) return `${near(minute + 1440 - evening)} after sunset`;
    return before < 1 ? "sunrise" : `${near(before)} before sunrise`;
  }
  if (sunset !== null && minute >= sunset) {
    const after = minute - sunset;
    const morning = sunDay(day + 1, place).sunrise;
    if (morning !== null && after > morning + 1440 - minute) return `${near(morning + 1440 - minute)} before sunrise`;
    return after < 1 ? "sunset" : `${near(after)} after sunset`;
  }
  // The sun is up. Say what is nearest: the morning, noon or the evening.
  const toSet = sunset === null ? Infinity : sunset - minute;
  const fromRise = sunrise === null ? Infinity : minute - sunrise;
  if (Math.min(toSet, fromRise) > 90) return sunset === null ? "sun up" : `sun up, sets ${clockTime(sunset)}`;
  return toSet < fromRise ? `${near(toSet)} before sunset` : `${near(fromRise)} after sunrise`;
}

/** The lit part of the moon as an SVG path in a circle of radius `r` around 0,0. North at the top:
 *  set `south` for a moon seen from south of the equator. */
export function moonPath(age: number, r: number, south = false): string {
  const t = r * Math.cos(2 * Math.PI * age);
  const right = age < 0.5 !== south; // the lit side
  const s = right ? 1 : 0;
  const f = (n: number) => +n.toFixed(2);
  // Along the lit edge from the top to the bottom, then back along the shadow's edge.
  return `M0 ${f(-r)}A${f(r)} ${f(r)} 0 0 ${s} 0 ${f(r)}A${f(Math.abs(t))} ${f(r)} 0 0 ${(t > 0) === right ? 0 : 1} 0 ${f(-r)}Z`;
}

/** The moon as SVG around 0,0: its seas, and its shadow with a breath of light from the Earth in it.
 *  One look for the moon, at any size. Below a radius of about 5 pixels the seas are left out. */
export function moonArt(age: number, r: number, c: { moon: string; sea: string; shade: string }, south = false, seas = true): string {
  const f = (n: number) => +(n * r).toFixed(2);
  const marks: [number, number, number][] = [[-0.34, -0.3, 0.27], [0.04, -0.34, 0.2], [0.3, -0.16, 0.22], [0.42, 0.1, 0.15], [-0.5, 0.04, 0.25], [-0.2, 0.34, 0.17]];
  const turn = south ? -1 : 1;
  return `<circle r="${f(1)}" fill="${c.moon}"/>${seas ? `<g fill="${c.sea}" opacity=".75">${marks.map(([x, y, s]) => `<circle cx="${f(x * turn)}" cy="${f(y * turn)}" r="${f(s)}"/>`).join("")}</g>` : ""}<path d="${moonPath((age + 0.5) % 1, r * 1.02, south)}" fill="${c.shade}" opacity=".93"/>`;
}

/** Colours as "#rrggbb". `surface` is what the picture stands on, white when left out: dark pages get deeper skies. */
export type GlyphInks = { night: string; dusk: string; day: string; moon: string; sun: string; surface?: string };

/** How light the sky is straight up and down at the horizon, 0 to 1 as `Tones.sky` takes it. The
 *  horizon stays light long after the sun is gone: that is the afterglow. */
export function skyEnds(altitude: number): [top: number, low: number] {
  const low = altitude > 0 ? 0.78 + Math.min(1, altitude / 10) * 0.22 : altitude > -6 ? 0.78 + altitude * 0.04 : 0.2 + Math.max(0, 1 + (altitude + 6) / 8) * 0.34;
  return [lightAt(altitude) * 0.72, low];
}

/** The sky as a small round picture: the sun on its way over a sea when it is up, the afterglow when
 *  it has just gone or is about to come, the moon as it is lit at night. `size` is the width in the
 *  viewBox. Give the width in pixels, as a larger picture has more in it. */
export function skyGlyph(sky: Sky, inks: GlyphInks, south = false, size = 16): string {
  const t = tones({ night: fromHex(inks.night), dusk: fromHex(inks.dusk), day: fromHex(inks.day), surface: fromHex(inks.surface ?? "#ffffff") });
  const f = (n: number) => +(n * size).toFixed(2);
  const { altitude } = sky;
  const [top, low] = skyEnds(altitude);
  const night = altitude < -6;
  const shore = night ? 1 : 0.69;
  /** The piece of a circle over a level line, so that nothing has to be clipped and no edge shows twice. */
  const over = (x: number, y: number, r: number, level: number) => {
    const d = level - y, half = Math.sqrt(r * r - d * d);
    return `M${f(x - half)} ${f(level)}A${f(r)} ${f(r)} 0 ${d > 0 ? 1 : 0} 1 ${f(x + half)} ${f(level)}Z`;
  };
  const air = night ? `<circle cx="${f(0.5)}" cy="${f(0.5)}" r="${f(0.5)}" ` : `<path d="${over(0.5, 0.5, 0.5, shore + 0.02)}" `;
  const big = size >= 28;
  const stops = [0, 0.3, 0.6, 0.8, 1].map((s) => `<stop offset="${s}" stop-color="${toHex(t.sky(top + (low - top) * s ** 1.5))}"/>`).join("");
  let defs = `<linearGradient id="@s" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${f(shore)}">${stops}</linearGradient>`;
  let inside = `${air}fill="url(#@s)"/>`;
  if (night) {
    // Three stars round the moon. Where they are comes from the hour, so a moment always has the same.
    const seed = Math.floor(sky.moment / 3_600_000);
    for (let i = 0; i < 3; i++) {
      const turn = (seed * 0.618 + i / 3 + (((seed * (i + 3)) % 7) - 3) * 0.02) * 2 * Math.PI;
      inside += `<circle cx="${f(0.5 + Math.cos(turn) * 0.4)}" cy="${f(0.5 + Math.sin(turn) * 0.4)}" r="${f(0.026 - i * 0.004)}" fill="${toHex(t.star)}" opacity="${0.85 - i * 0.15}"/>`;
    }
    inside += `<g transform="translate(${f(0.5)} ${f(0.5)})">${moonArt(sky.moon.age, size * 0.29, { moon: inks.moon, sea: toHex(t.sea), shade: toHex(blend(t.shade, t.sky(low / 2), 0.4)) }, south, big)}</g>`;
  } else {
    const r = 0.17;
    // It comes up on one side and goes down on the other, and is in the middle when it is high.
    const side = sky.part === "dawn" !== south ? -1 : 1;
    const x = 0.5 + (Math.abs(altitude) > 6 ? 0 : side * 0.14 * (6 - altitude) / 12);
    const up = altitude < 6 ? (altitude - HORIZON) / (6 - HORIZON) : 1;
    const y = shore + r - up * r * 2.2 - Math.min(1, Math.max(0, altitude - 6) / 44) ** 0.7 * 0.14;
    defs += `<radialGradient id="@g" gradientUnits="userSpaceOnUse" cx="${f(x)}" cy="${f(Math.min(y, shore))}" r="${f(0.46)}">${[0.95, 0.8, 0.45, 0.14, 0].map((o, i) => `<stop offset="${i / 4}" stop-color="${toHex(t.glow)}" stop-opacity="${o}"/>`).join("")}</radialGradient>`;
    inside += `${air}fill="url(#@g)"/>`;
    if (y - r < shore) inside += y + r <= shore ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${inks.sun}"/>` : `<path d="${over(x, y, r, shore)}" fill="${inks.sun}"/>`;
    // The sea lies in front of the sun, with a strip of its light on it.
    const half = Math.sqrt(0.25 - (shore - 0.5) ** 2);
    const sea = blend(t.night, t.sky(low), 0.12);
    inside += `<path d="M${f(0.5 - half)} ${f(shore)}A${f(0.5)} ${f(0.5)} 0 0 0 ${f(0.5 + half)} ${f(shore)}Z" fill="${toHex(sea)}"/>`;
    const lights: [down: number, half: number, thick: number][] = big ? [[0.045, 0.14, 0.022], [0.1, 0.09, 0.02], [0.155, 0.045, 0.018]] : [[0.1, 0.13, 0.055]];
    for (const [down, wide, thick] of lights) inside += `<path d="M${f(x - wide)} ${f(shore + down)}H${f(x + wide)}" stroke="${toHex(t.glow)}" stroke-width="${f(thick)}" stroke-linecap="round" opacity="${big ? 0.6 : 0.75}"/>`;
  }
  // The ids come from the picture itself: the same input gives the same text, and two different
  // pictures in one document never share a gradient.
  const body = `<defs>${defs}</defs>${inside}`;
  let mark = 5381;
  for (let i = 0; i < body.length; i++) mark = (Math.imul(mark, 33) ^ body.charCodeAt(i)) >>> 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" overflow="visible">${body.replaceAll("@", `sv${mark.toString(36)}`)}</svg>`;
}

/** Two colours written "#rrggbb", mixed. */
export function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join("")}`;
}

// Where a time zone's city is. Used to guess where a visitor is from the time zone of their browser,
// which needs no permission and is good to a few hundred kilometres for most people.
const CITIES: Record<string, [number, number]> = {
  "Europe/Stockholm": [59.33, 18.07], "Europe/Oslo": [59.91, 10.75], "Europe/Copenhagen": [55.68, 12.57], "Europe/Helsinki": [60.17, 24.94],
  "Atlantic/Reykjavik": [64.15, -21.94], "Europe/London": [51.51, -0.13], "Europe/Dublin": [53.35, -6.26], "Europe/Lisbon": [38.72, -9.14],
  "Europe/Madrid": [40.42, -3.7], "Europe/Paris": [48.86, 2.35], "Europe/Brussels": [50.85, 4.35], "Europe/Amsterdam": [52.37, 4.9],
  "Europe/Berlin": [52.52, 13.4], "Europe/Zurich": [47.38, 8.54], "Europe/Vienna": [48.21, 16.37], "Europe/Rome": [41.9, 12.5],
  "Europe/Prague": [50.08, 14.44], "Europe/Warsaw": [52.23, 21.01], "Europe/Budapest": [47.5, 19.04], "Europe/Athens": [37.98, 23.73],
  "Europe/Bucharest": [44.43, 26.1], "Europe/Kiev": [50.45, 30.52], "Europe/Kyiv": [50.45, 30.52], "Europe/Riga": [56.95, 24.11],
  "Europe/Tallinn": [59.44, 24.75], "Europe/Vilnius": [54.69, 25.28], "Europe/Istanbul": [41.01, 28.98], "Europe/Moscow": [55.76, 37.62],
  "Arctic/Longyearbyen": [78.22, 15.64], "Europe/Belgrade": [44.79, 20.45], "Europe/Sofia": [42.7, 23.32], "Europe/Zagreb": [45.81, 15.98],
  "Africa/Cairo": [30.04, 31.24], "Africa/Lagos": [6.52, 3.38], "Africa/Nairobi": [-1.29, 36.82], "Africa/Johannesburg": [-26.2, 28.05],
  "Africa/Casablanca": [33.57, -7.59], "Africa/Accra": [5.6, -0.19], "Africa/Addis_Ababa": [9.03, 38.74],
  "Asia/Dubai": [25.2, 55.27], "Asia/Tehran": [35.69, 51.39], "Asia/Karachi": [24.86, 67.01], "Asia/Kolkata": [22.57, 88.36],
  "Asia/Calcutta": [22.57, 88.36], "Asia/Dhaka": [23.81, 90.41], "Asia/Bangkok": [13.76, 100.5], "Asia/Jakarta": [-6.21, 106.85],
  "Asia/Singapore": [1.35, 103.82], "Asia/Kuala_Lumpur": [3.14, 101.69], "Asia/Ho_Chi_Minh": [10.82, 106.63], "Asia/Manila": [14.6, 120.98],
  "Asia/Shanghai": [31.23, 121.47], "Asia/Hong_Kong": [22.32, 114.17], "Asia/Taipei": [25.03, 121.57], "Asia/Seoul": [37.57, 126.98],
  "Asia/Tokyo": [35.68, 139.69], "Asia/Jerusalem": [31.77, 35.21], "Asia/Riyadh": [24.71, 46.68], "Asia/Kathmandu": [27.72, 85.32],
  "Asia/Almaty": [43.24, 76.89], "Asia/Tashkent": [41.3, 69.24], "Asia/Yekaterinburg": [56.84, 60.6], "Asia/Novosibirsk": [55.01, 82.93],
  "Asia/Vladivostok": [43.12, 131.89],
  "Australia/Sydney": [-33.87, 151.21], "Australia/Melbourne": [-37.81, 144.96], "Australia/Brisbane": [-27.47, 153.03],
  "Australia/Perth": [-31.95, 115.86], "Australia/Adelaide": [-34.93, 138.6], "Australia/Hobart": [-42.88, 147.33], "Australia/Darwin": [-12.46, 130.84],
  "Pacific/Auckland": [-36.85, 174.76], "Pacific/Honolulu": [21.31, -157.86], "Pacific/Fiji": [-18.14, 178.44],
  "America/New_York": [40.71, -74.01], "America/Toronto": [43.65, -79.38], "America/Chicago": [41.88, -87.63], "America/Denver": [39.74, -104.99],
  "America/Phoenix": [33.45, -112.07], "America/Los_Angeles": [34.05, -118.24], "America/Vancouver": [49.28, -123.12], "America/Anchorage": [61.22, -149.9],
  "America/Halifax": [44.65, -63.58], "America/St_Johns": [47.56, -52.71], "America/Winnipeg": [49.9, -97.14], "America/Edmonton": [53.55, -113.49],
  "America/Detroit": [42.33, -83.05], "America/Mexico_City": [19.43, -99.13], "America/Bogota": [4.71, -74.07], "America/Lima": [-12.05, -77.04],
  "America/Guayaquil": [-2.19, -79.89], "America/Caracas": [10.48, -66.9], "America/Santiago": [-33.45, -70.67], "America/Sao_Paulo": [-23.55, -46.63],
  "America/Argentina/Buenos_Aires": [-34.6, -58.38], "America/Buenos_Aires": [-34.6, -58.38], "America/Montevideo": [-34.9, -56.16],
  "America/Havana": [23.11, -82.37], "America/Panama": [8.98, -79.52], "America/Puerto_Rico": [18.47, -66.11],
};

/** True when the list has a place for a time zone, so that `zonePlace` does not guess. */
export const zoneKnown = (timeZone: string) => timeZone in CITIES;

/** About where someone in a time zone is. A zone not in the list gets the longitude of its clock and
 *  a middling latitude, on the side of the equator its name suggests. */
export function zonePlace(timeZone: string): Place {
  const known = CITIES[timeZone];
  if (known) return { lat: known[0], lon: known[1], timeZone };
  let offset = 0;
  try {
    // The winter clock, so that summer time does not move the guess an hour east.
    const at = (m: number) => new Date(Date.UTC(2026, m, 1)).toLocaleString("en-US", { timeZone, timeZoneName: "longOffset" });
    offset = Math.min(...[0, 6].map((m) => {
      const [, sign, h, min] = /GMT(?:([+-])(\d\d):(\d\d))?/.exec(at(m)) ?? [];
      return sign ? (sign === "-" ? -1 : 1) * (Number(h) * 60 + Number(min)) : 0;
    }));
  } catch {
    return { lat: 57.78, lon: 14.16, timeZone: "Europe/Stockholm" };
  }
  const south = /^(Australia|Antarctica|America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Lima|La_Paz|Asuncion)|Pacific\/(Auckland|Fiji|Tongatapu|Chatham)|Indian\/(Mauritius|Reunion)|Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone))/.test(timeZone);
  return { lat: south ? -30 : 40, lon: Math.max(-180, Math.min(180, offset / 4)), timeZone };
}

/** The time zone of this browser, and about where that is. */
export function visitorPlace(): Place {
  return zonePlace(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
}

/** The minute a day's light is at its least or most, for counting to the solstice. */
export function nextSolstice(ms: number, lat: number): { at: number; longest: boolean } {
  // The solstices fall within a day of 21 June and 21 December every year this century.
  const year = new Date(ms).getUTCFullYear();
  const dates = [Date.UTC(year, 5, 21), Date.UTC(year, 11, 21), Date.UTC(year + 1, 5, 21)];
  const at = dates.find((d) => d + DAY > ms)!;
  const june = new Date(at).getUTCMonth() === 5;
  return { at, longest: june === lat >= 0 };
}
