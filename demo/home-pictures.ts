// The ready-made pictures on the landing page: the ring, the Earth, the moon and the whole way round the lake, each drawn by its own component.
// Each function picks the one nearest to a place and a moment. `tools/home-stills.mjs` makes them from these lists and puts them in `public/home/`.
import { DAY, wallClock, type Place } from "../src/sun";
import { moonAt } from "../src/luna";
import { auroraAt } from "../src/oval";
import { looks, nearest, STILLS } from "./stills";

/** The ring at some latitudes, with the year ending in each season. */
export const RING_LATS = [-34, 0, 34, 47, 59, 68, 78];
export const RING_ENDS = ["2027-01-10", "2027-04-10", "2027-07-10", "2027-10-10"];
/** The Earth from five sides, every third hour, at the solstices and an equinox. */
export const EARTH_SIDES = [
  { name: "america", lat: 26, lon: -92 }, { name: "south", lat: -14, lon: -58 }, { name: "europe", lat: 32, lon: 16 }, { name: "asia", lat: 24, lon: 84 }, { name: "pacific", lat: -8, lon: 142 },
];
export const EARTH_DATES = ["2027-03-20", "2027-06-21", "2027-12-21"];
export const EARTH_HOURS = [0, 3, 6, 9, 12, 15, 18, 21];
export const MOONS = 24;
/** The moments the whole way round is there for, by their names in stills.ts. */
export const ROUND_NAMES = ["winter-noon", "winter-dusk", "winter-lights", "spring-noon", "summer-noon", "summer-sunset", "summer-dusk", "autumn-afternoon", "autumn-dusk", "autumn-lights", "november-noon", "south-high"];

/** From this file in `demo/`, and from the script that is built of it in `assets/`, it is the same way. */
const folder = "../home/";
const at = (name: string) => new URL(`${folder}${name}.webp`, import.meta.url).href;
const nearestOf = <T>(all: readonly T[], far: (one: T) => number) => all.reduce((a, b) => (far(b) < far(a) ? b : a));
/** How far apart two numbers are on a round of `round`. */
const apart = (a: number, b: number, round: number) => Math.abs(((((a - b) % round) + round * 1.5) % round) - round / 2);

export function ringName(place: Place, ms: number): string {
  const lat = nearestOf(RING_LATS, (l) => Math.abs(l - place.lat)), day = ms / DAY;
  const end = nearestOf([0, 1, 2, 3], (i) => apart(Date.parse(RING_ENDS[i]!) / DAY, day, 365.25));
  return `ring-${lat}-${end}`;
}

export const earthSide = (place: Place) => nearestOf(EARTH_SIDES, (s) => {
  const rad = Math.PI / 180;
  return -(Math.sin(s.lat * rad) * Math.sin(place.lat * rad) + Math.cos(s.lat * rad) * Math.cos(place.lat * rad) * Math.cos((s.lon - place.lon) * rad));
});
export function earthName(place: Place, ms: number): string {
  // The sun is as far north in spring as in autumn.
  const north = Math.cos(((ms / DAY - Date.parse("2027-06-21") / DAY) / 365.25) * 2 * Math.PI), date = north > 0.5 ? 1 : north < -0.5 ? 2 : 0;
  const hour = Math.round((((ms % DAY) + DAY) % DAY) / DAY * 8) % 8;
  return `earth-${earthSide(place).name}-${date}-${EARTH_HOURS[hour]}`;
}
export const moonNumber = (ms: number) => Math.round(moonAt(ms).age * MOONS) % MOONS;

let known: { name: string; is: number[] }[] | undefined;
export function roundName(place: Place, ms: number): string {
  const { day, minute } = wallClock(ms, place.timeZone), wanted = looks(place, day, minute, auroraAt(place.lat, place.lon, 0).needs < 2.5);
  known ??= STILLS.filter((s) => ROUND_NAMES.includes(s.name)).map((s) => ({ name: s.name, is: looks(s.place, s.day, s.minute, s.kp > 0) }));
  // The way the sun is does not count, as all ways are in it.
  return `round-${nearestOf(known, ({ is }) => is.reduce((sum, v, i) => sum + (i === 4 || i === 5 || i === 7 ? 0 : (v - wanted[i]!) ** 2), 0)).name}`;
}

/** The day over the lake. Where the sun is so high that a picture of it has no lake, one with the sun a little lower. */
const LOWER: Record<string, string> = { "summer-noon": "summer-forenoon", "south-high": "south-low" };
export function lakeName(place: Place, ms: number): string {
  const { day, minute } = wallClock(ms, place.timeZone), name = nearest(place, day, minute).name;
  return LOWER[name] ?? name;
}
export const lakeFor = (place: Place, ms: number) => new URL(`${folder}../stills/${lakeName(place, ms)}-wide.webp`, import.meta.url).href;

export const ringFor = (place: Place, ms: number) => at(ringName(place, ms));
export const earthFor = (place: Place, ms: number) => at(earthName(place, ms));
export const moonFor = (ms: number) => at(`moon-${moonNumber(ms)}`);
export const roundFor = (place: Place, ms: number) => at(roundName(place, ms));
