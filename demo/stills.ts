// Ready-made pictures of the day view, to show while the live one is being made. `stillFor` picks the one that is nearest by the season,
// how high the sun stands and which way it is. It is small, so that a page can run it in its head, before the big script has come.
// `tools/stills.mjs` makes the pictures from this list, with the component itself, and puts them in `public/stills/`.
import { auroraAt } from "../src/oval";
import { moonAge, solarDay, wallClock, warmth, type DayNumber, type Place } from "../src/sun";

export type Still = { name: string; place: Place; day: DayNumber; minute: number; kp: number; /** Low clouds, 0 to 1. */ cloud: number };

const STOCKHOLM: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, SYDNEY: Place = { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" };
const at = (name: string, date: string, time: string, cloud = 0.15, kp = 0, place = STOCKHOLM): Still =>
  ({ name, place, day: Date.parse(date) / 864e5, minute: +time.slice(0, 2) * 60 + +time.slice(3), kp, cloud });

export const STILLS: Still[] = [
  // Snow on the ground and ice on the lake.
  at("winter-dawn", "2027-01-28", "07:40"), at("winter-sunrise", "2027-01-28", "08:35"), at("winter-noon", "2027-01-28", "12:00", 0.2),
  at("winter-sunset", "2027-01-28", "15:35"), at("winter-dusk", "2027-01-28", "16:45"),
  at("winter-morning", "2027-02-20", "09:15"), at("winter-afternoon", "2027-02-20", "15:10"),
  // Bare, before the leaves.
  at("spring-sunrise", "2027-04-20", "05:45"), at("spring-morning", "2027-04-20", "08:00", 0.25), at("spring-noon", "2027-04-20", "12:50", 0.25),
  at("spring-afternoon", "2027-04-20", "17:30"), at("spring-sunset", "2027-04-20", "20:00"),
  at("summer-dawn", "2027-07-01", "02:45"), at("summer-sunrise", "2027-07-01", "04:10"), at("summer-morning", "2027-07-01", "06:50", 0.25), at("summer-forenoon", "2027-07-01", "09:30", 0.3),
  at("summer-noon", "2027-07-01", "13:00", 0.3), at("summer-afternoon", "2027-07-01", "16:30", 0.25), at("summer-evening", "2027-07-01", "19:20"), at("summer-sunset", "2027-07-01", "21:35"),
  at("summer-dusk", "2027-07-01", "23:15"),
  at("autumn-dawn", "2026-10-08", "06:25"), at("autumn-sunrise", "2026-10-08", "07:25"), at("autumn-morning", "2026-10-08", "09:20", 0.25), at("autumn-noon", "2026-10-08", "12:35", 0.25),
  at("autumn-afternoon", "2026-10-08", "16:00"), at("autumn-sunset", "2026-10-08", "17:45"), at("autumn-dusk", "2026-10-08", "18:45"),
  // Bare, before the snow.
  at("november-sunrise", "2026-11-14", "08:00"), at("november-noon", "2026-11-14", "11:35", 0.3), at("november-sunset", "2026-11-14", "15:05"),
  // Where the sun stands in the north at noon.
  at("south-high", "2027-01-05", "13:00", 0.25, 0, SYDNEY), at("south-low", "2027-06-20", "12:00", 0.25, 0, SYDNEY),
  // Nights: one by the fire, one with the moon up, and one with northern lights.
  at("winter-night", "2027-01-08", "23:30"), at("winter-moon", "2027-01-22", "23:40"), at("winter-lights", "2027-01-08", "22:30", 0.03, 7),
  at("autumn-night", "2026-10-09", "23:40"), at("autumn-moon", "2026-10-26", "23:00"), at("autumn-lights", "2026-10-09", "22:40", 0.03, 7),
];

const RAD = Math.PI / 180;
const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
/** How high something stands, in degrees, and which way, as parts north and east. */
function stands(hour: number, declination: number, lat: number) {
  const up = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour));
  const north = Math.sin(declination) * Math.cos(lat) - Math.cos(declination) * Math.sin(lat) * Math.cos(hour), east = -Math.cos(declination) * Math.sin(hour);
  const far = Math.hypot(north, east) || 1;
  return { up: up / RAD, north: north / far, east: east / far };
}
/** What a picture looks like, as numbers that count about as much for a difference of 1. `lights`: if there are northern lights. */
export function looks(place: Place, day: DayNumber, minute: number, lights: boolean): number[] {
  const lat = place.lat * RAD, far = Math.abs(place.lat), pole = place.lat < 0 ? -90 : 90;
  const { declination, noon } = solarDay(day, place), hour = ((minute - noon) / 720) * Math.PI, sun = stands(hour, declination, lat);
  // The season as the picture has it: snow, the colours of autumn, and trees without leaves.
  const warm = warmth(day, pole), turn = warmth(day - 91.3, pole), mild = ramp(24, 40, far);
  const snow = Math.max(ramp(0.35, 0.8, -warm) * ramp(38, 46, far), ramp(74, 80, far)), bare = mild * (turn > 0 ? ramp(0.1, 0.45, -warm) : ramp(-0.3, 0.05, -warm));
  const dark = ramp(-7, -10, sun.up);
  // It is the moon that is looked at in the dark, when it is up. It stands where the sun will be in as many months as it is weeks past new.
  const age = moonAge(day * 864e5 + minute * 6e4), moon = stands(hour - age * 2 * Math.PI, solarDay(day + Math.round(age * 365.25), place).declination, lat);
  const shines = dark && !lights ? ramp(1, 6, moon.up) : 0;
  const way = shines > 0.5 ? moon : lights && dark ? { north: Math.sign(pole), east: 0 } : sun;
  // A degree counts for more the lower the sun is: the light changes most there.
  const height = 3 * Math.tanh(Math.max(-12, sun.up) / 14);
  return [2.4 * snow, 1.3 * mild * ramp(0.72, 0.95, turn), 0.9 * bare, 1.6 * height, 1.5 * way.north, 1.5 * way.east, 4 * dark, 3 * shines, 4 * (lights ? dark : 0)];
}

let known: number[][] | undefined;
/** The still that is nearest to a day and a minute on the wall at a place. Without a minute, to what the clock shows there now. */
export function nearest(place: Place, day: DayNumber, minute: number | null): Still {
  // Where they are there most nights, northern lights are counted on.
  const wanted = looks(place, day, minute ?? wallClock(Date.now(), place.timeZone).minute, auroraAt(place.lat, place.lon, 0).needs < 2.5);
  known ??= STILLS.map((s) => looks(s.place, s.day, s.minute, s.kp > 0));
  const far = known.map((is) => is.reduce((sum, v, i) => sum + (v - wanted[i]!) ** 2, 0));
  return STILLS[far.indexOf(Math.min(...far))]!;
}
/** The address of the nearest ready-made picture of a day, for `<img slot="still">`. `tall` is for a picture that is higher than wide. */
export function stillFor(place: Place, day: DayNumber, minute: number | null, tall: boolean): string {
  // The same way from this file in `demo/` and from the script that is built of it in `assets/`.
  const folder = "../stills/";
  return new URL(`${folder}${nearest(place, day, minute).name}-${tall ? "tall" : "wide"}.webp`, import.meta.url).href;
}
/** The address of the picture of the northern lights over the lake, with snow or without by the season at the place. */
export function lightsFor(place: Place, day: DayNumber, tall: boolean): string {
  const cold = Math.cos(((day - 15) / 365.25) * 2 * Math.PI) * (place.lat < 0 ? -1 : 1) > 0.1;
  const folder = "../stills/";
  return new URL(`${folder}${cold ? "winter" : "autumn"}-lights-${tall ? "tall" : "wide"}.webp`, import.meta.url).href;
}
