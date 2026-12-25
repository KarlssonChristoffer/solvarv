// The small components on the landing page, all in plain HTML and SVG, the names on the Earth, and last the clock, the one live WebGL picture.
import { dayCard } from "../src/card";
import { SolvarvAuroraChip } from "../src/chip";
import { SolvarvDaylight } from "../src/daylight";
import { define } from "../src/element";
import { dot, face, toward } from "../src/globe";
import { SolvarvGolden, SolvarvMoonChip, SolvarvZoneChip } from "../src/lines";
import { moonAt, moonName } from "../src/luna";
import { SolvarvMonth } from "../src/month";
import { skyAt, skyGlyph } from "../src/sky";
import { DAY, clockTime, isoDay, wallClock } from "../src/sun";
import { SolvarvTeam } from "../src/team";
import { pageTones, wear } from "../src/theme";
import { fromHex } from "../src/tone";
import { SolvarvGap, SolvarvStarsChip, SolvarvSunsetChip, SolvarvUv, SolvarvWeatherChip, SolvarvWind } from "../src/weather";
import { SolvarvWhen, glyphInks } from "../src/when";
import { $, all, still } from "./base";
import type { Shown } from "./home";
import { earthSide } from "./home-pictures";
import { AROUND, PLACES } from "./places";

for (const [tag, element] of Object.entries({
  when: SolvarvWhen, team: SolvarvTeam, daylight: SolvarvDaylight, month: SolvarvMonth, "aurora-chip": SolvarvAuroraChip,
  "weather-chip": SolvarvWeatherChip, gap: SolvarvGap, "sunset-chip": SolvarvSunsetChip, "stars-chip": SolvarvStarsChip, uv: SolvarvUv, wind: SolvarvWind,
  "moon-chip": SolvarvMoonChip, golden: SolvarvGolden, "zone-chip": SolvarvZoneChip,
})) define(`solvarv-${tag}`, element);

const INKS = { night: fromHex("#7d83ee"), dusk: fromHex("#f0976c"), day: fromHex("#f5d391") };
/** The lines, in the order they stand, and where on the page of the lines each is. */
const CHIPS: [tag: string, at: string][] = [
  ["weather-chip", "weathers"], ["sunset-chip", "weathers"], ["aurora-chip", "chips"], ["golden", "lines"], ["wind", "weathers"], ["moon-chip", "lines"],
  ["gap", "weathers"], ["uv", "weathers"], ["stars-chip", "weathers"], ["zone-chip", "lines"],
];
const NAMES: Record<string, string> = {
  "weather-chip": "The weather", gap: "The next sun", "sunset-chip": "The sunset", "stars-chip": "The stars", uv: "UV index", wind: "The wind", "aurora-chip": "Northern lights tonight",
  "moon-chip": "The moon", golden: "Golden hour", "zone-chip": "The time somewhere else", when: "A time with its sky",
};
const FAR = PLACES[6]!;

function lines() {
  const list = $("chips"), at = new Date(Date.now() - 7.2 * 3_600_000);
  list.innerHTML = CHIPS.map(([tag, to]) => `<li><a href="./lines/#${to}" title="${NAMES[tag]}"><solvarv-${tag}${tag === "zone-chip" ? ` timezone="${FAR.zone}" lat="${FAR.lat}" lon="${FAR.lon}"` : /golden|moon/.test(tag) ? " data-here" : " live data-here"}></solvarv-${tag}></a></li>`).join("")
    + `<li class="log"><a href="./lines/#log" title="${NAMES.when}"><solvarv-when data-here time="${at.toISOString()}"><time datetime="${at.toISOString()}"></time></solvarv-when> Label days of polar night</a></li>`;
}

// ---- The names on the picture of the Earth ----

/** How much of the picture the globe takes, as in src/earth.ts. */
const GLOBE = 0.86;
function awake({ spot, place, ms }: Shown) {
  const side = earthSide(place), axes = face(side), taken: [number, number][] = [];
  const here = { name: spot.name === "My location" ? "You" : spot.name, lat: spot.lat, lon: spot.lon, zone: spot.zone };
  const people = [here, ...[...PLACES, ...AROUND, { name: "Tokyo", lat: 35.68, lon: 139.69, zone: "Asia/Tokyo" }, { name: "Nairobi", lat: -1.29, lon: 36.82, zone: "Africa/Nairobi" }]];
  const rows = people.flatMap((p, i) => {
    const v = toward(p), [x, y, z] = axes.map((a) => dot(v, a)) as [number, number, number];
    if (z < 0.25 || taken.length > 3 || taken.some(([a, b]) => Math.abs(a - x) < 0.55 && Math.abs(b - y) < 0.32)) return [];
    taken.push([x, y]);
    const { minute } = wallClock(ms, p.zone), up = minute >= 420 && minute < 1380, li = document.createElement("li");
    li.className = `${up ? "up" : ""}${x > 0.35 ? " left" : ""}${i ? "" : " here"}`;
    li.style.cssText = `left:${(50 + x * 50 * GLOBE).toFixed(1)}%;top:${(50 - y * 50 * GLOBE).toFixed(1)}%`;
    const name = document.createElement("b"), said = document.createElement("i");
    name.textContent = p.name;
    said.textContent = clockTime(Math.floor(minute));
    li.ariaLabel = `${p.name}, ${said.textContent}, ${up ? "probably awake" : "probably asleep"}`;
    li.append(name, said);
    return [li];
  });
  $("awake").replaceChildren(...rows);
}

// ---- What follows the place and the moment ----

let key = "", minuteKey = "", tab = "";
const paced = (every: number) => { let last = -Infinity; return (moving: boolean) => { const now = performance.now(); if (moving && now - last < every) return false; last = now; return true; }; };
const chipPace = paced(140), cardPace = paced(300);

function show(now: Shown) {
  const { spot, place, ms, held, moving } = now, { day, minute } = wallClock(ms, place.timeZone), sky = skyAt(ms, place), date = isoDay(day);
  const where = `${place.lat},${place.lon},${place.timeZone},${date}`;
  if (where !== key) {
    key = where;
    const first = new Date(day * DAY);
    for (const el of all("[data-here], solvarv-daylight, solvarv-month, solvarv-favicon")) for (const [k, v] of [["lat", place.lat], ["lon", place.lon], ["timezone", place.timeZone]] as const) if (el.getAttribute(k) !== String(v)) el.setAttribute(k, String(v));
    document.querySelector("solvarv-daylight")!.setAttribute("date", date);
    const month = document.querySelector("solvarv-month")!;
    month.setAttribute("month", `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, "0")}`);
    month.setAttribute("selected", date);
    const team = document.querySelector<SolvarvTeam>("solvarv-team")!;
    team.setAttribute("timezone", place.timeZone);
    team.setAttribute("date", date);
  }
  const minuted = `${where},${Math.floor(minute)},${held},${moving}`;
  if (minuted === minuteKey) return;
  minuteKey = minuted;
  awake(now);
  const moon = moonAt(ms);
  $("moon-say").textContent = `${moonName(moon.age)}, ${Math.round(moon.lit * 100)}% lit`;
  // The small page, in the colours of the hour, and the icon of its tab.
  wear($("site-page"), pageTones(sky.altitude, INKS), moving || still.matches ? 0 : 400);
  $("site-words").textContent = `${sky.time}, ${sky.text}`;
  document.querySelector<SolvarvTeam>("solvarv-team")!.point(ms);
  if (!chipPace(moving)) return;
  const iso = new Date(ms).toISOString();
  for (const el of all("#chips [data-here]:not(solvarv-when), #chips solvarv-zone-chip, solvarv-favicon")) {
    if (held) el.setAttribute("time", iso);
    else if (el.hasAttribute("time")) el.removeAttribute("time");
  }
  const icon = skyGlyph(sky, glyphInks({ ...INKS, surface: [255, 255, 255] }), place.lat < 0);
  if (icon !== tab) $("tab-icon").innerHTML = tab = icon;
  const log = document.querySelector<HTMLElement>("#chips solvarv-when")!, then = ms - 7.2 * 3_600_000;
  log.setAttribute("time", new Date(then).toISOString());
  log.querySelector("time")!.textContent = new Date(then).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: place.timeZone });
  if (cardPace(moving)) $("card").innerHTML = dayCard({ time: ms, title: "Turn the clock the short way round", where: spot.name === "My location" ? undefined : spot.name, lat: place.lat, lon: place.lon, timeZone: place.timeZone, font: "'Familjen Grotesk Variable', system-ui, sans-serif" });
}

export function start(follow: (show: (now: Shown) => void) => void) {
  lines();
  document.querySelector<SolvarvTeam>("solvarv-team")!.people = [
    { name: "Ada", lat: 59.33, lon: 18.07, timezone: "Europe/Stockholm" }, { name: "Kenji", lat: 35.68, lon: 139.69, timezone: "Asia/Tokyo" },
    { name: "Priya", lat: 12.97, lon: 77.59, timezone: "Asia/Kolkata" },
  ];
  follow(show);

  // The clock: when it is in sight, and nothing has moved for a while. Making it holds up the page for a moment.
  let busy = performance.now();
  for (const type of ["scroll", "pointerdown", "keydown", "wheel", "touchmove"]) addEventListener(type, () => { busy = performance.now(); }, { passive: true, capture: true });
  const rest = () => {
    if (document.visibilityState === "hidden" || performance.now() - busy < 900) return setTimeout(rest, 300);
    ("requestIdleCallback" in window ? requestIdleCallback : setTimeout)(() => void import("./home-clock").then(({ wind }) => wind(follow)));
    return;
  };
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    near.disconnect();
    busy = Math.max(busy, performance.now() - 200);
    rest();
  });
  near.observe($("dial"));
}
