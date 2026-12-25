// The small components on the landing page, all in plain HTML and SVG, the names on the Earth, and last the clock, the one live WebGL picture.
import { dayCard } from "../src/card";
import { SolvarvAuroraChip } from "../src/chip";
import { SolvarvDaylight } from "../src/daylight";
import { define } from "../src/element";
import { dot, face, toward } from "../src/globe";
import { SolvarvGolden, SolvarvMoonChip, SolvarvZoneChip } from "../src/lines";
import { moonAt } from "../src/luna";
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
/** The lines, with long and short ones by turns so that two go beside each other, and where on the page of the lines each is. */
const CHIPS: [tag: string, at: string][] = [
  ["weather-chip", "weathers"], ["aurora-chip", "chips"], ["sunset-chip", "weathers"], ["gap", "weathers"], ["uv", "weathers"], ["golden", "lines"],
  ["wind", "weathers"], ["stars-chip", "weathers"], ["zone-chip", "lines"], ["moon-chip", "lines"],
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

/** On a computer the lines have a room of a fixed height, and how long they are goes with the weather: they are made a little smaller until
 *  they fit. And what cannot be known, as the weather in half a year, is said once and not by each of them. */
function fit() {
  const list = $("chips"), said = new Set<string>();
  for (const line of list.children as Iterable<HTMLElement> & HTMLCollection) {
    const words = line.firstElementChild!.firstElementChild!.shadowRoot?.textContent?.trim() ?? "";
    line.hidden = !!words && said.has(words);
    said.add(words);
  }
  list.style.removeProperty("--fit");
  if (!matchMedia("(min-width: 1260px)").matches) return;
  const room = list.parentElement!.clientHeight - list.offsetTop;
  for (let size = 0.97; size > 0.84 && list.offsetHeight > room; size -= 0.03) list.style.setProperty("--fit", size.toFixed(2));
}

// ---- The names on the picture of the Earth ----

const PEOPLE = [...PLACES, ...AROUND, { name: "Tokyo", lat: 35.68, lon: 139.69, zone: "Asia/Tokyo" }, { name: "Nairobi", lat: -1.29, lon: 36.82, zone: "Africa/Nairobi" }]
  .filter((p, i, all) => all.findIndex((q) => q.name === p.name) === i);
/** How much of the picture the globe takes, as in src/earth.ts. */
const GLOBE = 0.86;
type Box = [left: number, top: number, right: number, bottom: number];
function awake({ spot, place, ms }: Shown) {
  const list = $("awake"), size = list.offsetWidth, side = earthSide(place), axes = face(side), taken: Box[] = [];
  const here = { name: spot.name === "My location" ? "You" : spot.name, lat: spot.lat, lon: spot.lon, zone: spot.zone };
  const line = parseFloat(getComputedStyle(list).fontSize) * 0.72;
  list.replaceChildren(...[here, ...PEOPLE].flatMap((p) => {
    const v = toward(p), [x, y, z] = axes.map((a) => dot(v, a)) as [number, number, number];
    const px = (0.5 + (x * GLOBE) / 2) * size, py = (0.5 - (y * GLOBE) / 2) * size, wide = 14 + Math.max(5, p.name.length) * line * 0.62;
    // The name goes to the side with room, and is left out where it would meet another.
    const left = px + wide > size, box: Box = [left ? px - wide : px - 6, py - line * 1.1, left ? px + 6 : px + wide, py + line * 1.1];
    if (z < 0.2 || taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return [];
    taken.push(box);
    const { minute } = wallClock(ms, p.zone), up = minute >= 420 && minute < 1380, li = document.createElement("li"), said = document.createElement("span");
    li.className = `${up ? "up" : ""}${left ? " left" : ""}`;
    li.style.cssText = `left:${px.toFixed(1)}px;top:${py.toFixed(1)}px`;
    const name = document.createElement("b"), time = document.createElement("i"), state = Object.assign(document.createElement("span"), { className: "sr", textContent: up ? ", probably awake" : ", probably asleep" });
    name.textContent = p.name;
    time.textContent = clockTime(Math.floor(minute));
    said.append(name, time);
    li.append(said, state);
    return [li];
  }));
}

// ---- What follows the place and the moment ----

let last: Shown | undefined, key = "", minuteKey = "", tab = "";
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
  last = now;
  awake(now);
  const moon = moonAt(ms);
  $("moon-say").textContent = `${Math.round(moon.lit * 100)}% lit`;
  // The small page, in the colours of the hour, and the icon of its tab.
  wear($("mini"), pageTones(sky.altitude, INKS), moving || still.matches ? 0 : 400);
  $("mini-words").textContent = sky.text;
  document.querySelector<SolvarvTeam>("solvarv-team")!.point(ms);
  if (!chipPace(moving)) return;
  const far = document.querySelector("#chips solvarv-zone-chip")!, other = place.timeZone === FAR.zone ? PLACES[0]! : FAR;
  if (far.getAttribute("timezone") !== other.zone) for (const [k, v] of [["lat", other.lat], ["lon", other.lon], ["timezone", other.zone]] as const) far.setAttribute(k, String(v));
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
  // The month has room for lower days here than it makes by itself.
  const low = new CSSStyleSheet(), month = document.querySelector("solvarv-month")!.shadowRoot!;
  low.replaceSync(".cal { --sky: 1.95em !important; --moon: 1.35em !important; --gap: 6px !important; } header { margin-bottom: 4px !important; }");
  month.adoptedStyleSheets = [...month.adoptedStyleSheets, low];
  follow(show);
  new ResizeObserver(() => { if (last) awake(last); }).observe($("awake"));
  // Each of them writes its words when it has its weather, also one that is hidden.
  let asked = 0;
  const later = () => { asked ||= requestAnimationFrame(() => { asked = 0; fit(); }); }, words = new MutationObserver(later);
  for (const line of $("chips").children) words.observe(line.firstElementChild!.firstElementChild!.shadowRoot!, { childList: true, characterData: true, subtree: true });
  new ResizeObserver(later).observe($("chips").parentElement!);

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
