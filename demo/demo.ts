import "@fontsource-variable/familjen-grotesk";
import {
  altitudes, clockTime, duration, isoDay, lightAt, parseDay, solarDay, summerTime, sunDay, wallClock, zoneOffset,
  type AuroraSight, type DayNumber, type DayTime, type Place, type Selection, type SolvarvDay, type SolvarvEarth, type SolvarvMoon, type SolvarvYear, type SunDay,
} from "../src/index";
import { weatherWord, type Weather } from "../src/index";
import { codeBlock, codeSheets, refreshCode, rule } from "./code";
import { fly } from "./flight";
import { disturbs } from "../src/gl";
import { paintSwatches, pickers } from "./picker";
import { AROUND, PLACES } from "./places";
import { sample as made } from "./sample";
import { holdSun } from "./sun";
import { turner } from "./turn";

const INKS = {
  dark: { night: "#7d83ee", dusk: "#f0976c", noon: "#f5d391" },
  light: { night: "#5157bd", dusk: "#bf5a2c", noon: "#8f6508" },
};
type Ink = keyof typeof INKS.dark;
const INK_NAMES: Record<Ink, string> = { night: "--solvarv-night", dusk: "--solvarv-dusk", noon: "--solvarv-day" };
const TITLES: Record<SolvarvYear["view"], string> = {
  orbit: "Noon faces the sun. Midnight faces out.",
  sky: "Cut it open and lay it flat",
  cells: "Or count it by the hour",
};
const SETS: Record<string, [string, string][]> = {
  kelp: [
    ["color-scheme", "dark"],
    ["--solvarv-night", "#2fb89a"],
    ["--solvarv-dusk", "#d8e04a"],
    ["--solvarv-day", "#f6f7d8"],
    ["--solvarv-surface", "#03110e"],
  ],
  print: [
    ["color-scheme", "light"],
    ["--solvarv-night", "#1f3fc4"],
    ["--solvarv-dusk", "#e2331f"],
    ["--solvarv-day", "#e08a00"],
    ["--solvarv-surface", "#e9eef2"],
  ],
};

// The same sample is asked for again and again, so it is made once for each day and place.
const samples = new Map<string, number[]>();
const sample = (last: DayNumber, zone: string) => {
  const key = `${last},${zone}`;
  if (!samples.has(key)) samples.set(key, made(last, zone));
  return samples.get(key)!;
};

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const all = (query: string) => [...document.querySelectorAll<HTMLElement>(query)];
const year = $<SolvarvYear>("year");
const part = $<HTMLElement>("year-part");
const lake = () => document.querySelector<SolvarvDay>("#day");
const moon = () => document.querySelector<SolvarvMoon>("#moon");
const still = matchMedia("(prefers-reduced-motion: reduce)");

let place = PLACES[0]!;
let own: string[] | null = null;
let look: SolvarvYear["view"] = "orbit"; // what the visitor chose, while the text before it has its own
let step = 0;
let litSoon: ReturnType<typeof setTimeout>;

const lat = () => Number($("lat").value);
const here = (): Place => ({ lat: lat(), lon: place.lon, timeZone: place.zone });
const today = () => wallClock(Date.now(), place.zone).day;
const theme = () => ($("light").checked ? "light" : "dark");
const changedInks = () => (Object.keys(INK_NAMES) as Ink[]).filter((k) => $(k).value !== INKS[theme()][k]);
const degrees = () => `${Math.abs(lat()).toFixed(1)}° ${lat() < 0 ? "S" : "N"}`;
const sunText = (sun: SunDay) =>
  sun.daylight === 0 ? "The sun does not rise" : sun.daylight >= 1439 ? "The sun does not set" : `${duration(sun.daylight)} of sun`;

// ---- The year ----

/** Everything in the year follows from the controls. */
function show() {
  for (const el of [year, lake(), moon()]) {
    if (!el) continue;
    el.lat = lat();
    el.lon = place.lon;
    el.timezone = place.zone;
  }
  year.setAttribute("field", $("field").value);
  year.setAttribute("dot", $("dot").value);
  $("lat-out").textContent = degrees();
  $("field-out").textContent = `${Math.round(Number($("field").value) * 100)}%`;
  $("dot-out").textContent = `${$("dot").value} px`;

  part.classList.toggle("light", theme() === "light");
  const inks = changedInks();
  for (const k of Object.keys(INK_NAMES) as Ink[]) {
    if (inks.includes(k)) year.style.setProperty(INK_NAMES[k], $(k).value);
    else year.style.removeProperty(INK_NAMES[k]);
  }
  year.refresh();

  const { total, sunDown } = year.summary;
  $("share").textContent = total ? ` ${Math.round((sunDown / total) * 100)}% of these sparks fall after dark.` : "";
  $("source").textContent = own ? total === 1 ? "This is one of your own." : `These are ${total.toLocaleString("en")} of your own.` : `The sample is ${total.toLocaleString("en")} made-up commits.`;
  $("band").textContent = band();
  $("flipped").textContent = lat() < 0 ? " Seen from the south, it is the other way up." : "";

  for (const b of all("[data-look]")) b.ariaPressed = String(b.dataset.look === look);
  for (const d of all("[data-about]")) d.hidden = d.dataset.about !== look;
  $("view-title").textContent = TITLES[look];
  clearTimeout(litSoon);
  litSoon = setTimeout(drawLit, 120);
  writeDay();
  refreshCode();
  table();
}

/** What the light in the flat view says about the place. */
function band(): string {
  const now = new Date().getFullYear();
  const [june, december] = ["06-21", "12-21"].map((d) => sunDay(parseDay(`${now}-${d}`), here()).daylight) as [number, number];
  const [short, long] = [Math.min(june, december), Math.max(june, december)];
  const where = lat() === place.lat ? `In ${place.name}` : `At ${degrees()}`;
  const same = long - short < 30;
  const size = same ? `about ${duration(long)} all year` : `from ${short ? duration(short) : "no sun at all"} to ${long >= 1439 ? "the whole day" : duration(long)}`;
  const moves = zoneOffset(Date.UTC(now, 0, 1), place.zone) !== zoneOffset(Date.UTC(now, 6, 1), place.zone);
  return `${where}, daylight goes ${size}.${moves ? " Drawn in winter time all year." : ""}`.replace(/(\d) (h|min|\d)/g, "$1\u00a0$2");
}

/** The sample is made for the place, so its days stay days wherever it is. */
function fill() {
  const dates = own ?? sample(today(), place.zone);
  year.moments = dates;
  if (own) {
    year.removeAttribute("from");
    year.removeAttribute("to");
  } else {
    year.setAttribute("from", isoDay(today() - 364));
    year.setAttribute("to", isoDay(today()));
  }
  const unit = own ? "moment|moments" : "commit|commits";
  year.setAttribute("unit", unit);
  $("counted").textContent = own ? "Yours" : "Commits";
  $("sample").hidden = !own;
}

function table() {
  if (!$<HTMLDialogElement>("year-table").open) return;
  const time = (m: number | null) => (m === null ? "none" : clockTime(m));
  $("rows").replaceChildren(...year.weeks.map((w) => {
    const row = document.createElement("tr");
    for (const text of [w.date, time(w.sunrise), time(w.sunset), duration(w.daylight), String(w.count)]) row.insertCell().textContent = text;
    return row;
  }));
}

function setInks() {
  for (const k of Object.keys(INK_NAMES) as Ink[]) $(k).value = INKS[theme()][k];
  paintSwatches();
}

function setPlace(name: string) {
  place = PLACES.find((p) => p.name === name)!;
  for (const s of all("select.place")) (s as HTMLSelectElement).value = name;
  $("lat").value = String(place.lat);
  fill();
  show();
}

function reset() {
  $("field").value = "0.3";
  $("dot").value = "1.4";
  $("light").checked = false;
  setInks();
  setPlace(PLACES[0]!.name);
}

// The picture stays while the text goes by, and shows what the text is about.
const steps = all(".step");
function at(index: number) {
  step = index;
  const view = (steps[index]!.dataset.view as typeof look | undefined) ?? look;
  if (year.view !== view) year.view = view;
  part.dataset.at = String(index);
  part.dataset.view = view;
}
const reading = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) at(steps.indexOf(e.target as HTMLElement));
}, { rootMargin: "-66% 0px -34% 0px" });
steps.forEach((s) => reading.observe(s));

for (const s of all("select.place")) {
  s.append(...PLACES.map((p) => new Option(p.name)));
  s.addEventListener("change", () => setPlace((s as HTMLSelectElement).value));
}
for (const id of ["lat", "field", "dot", "night", "dusk", "noon"]) $(id).addEventListener("input", show);
pickers();
for (const b of all("[data-look]")) b.addEventListener("click", () => {
  look = b.dataset.look as typeof look;
  at(step);
  show();
});
$("light").addEventListener("change", () => { setInks(); show(); });
$("reset").addEventListener("click", () => { look = "orbit"; at(step); reset(); });
$("play").addEventListener("click", () => year.play(9000));
$("open-table").addEventListener("click", () => {
  $<HTMLDialogElement>("year-table").showModal();
  table();
});

// About, Customize and Your dates share one place beside the ring.
const tabs = all('[role="tab"]');
function openPane(name: string) {
  for (const t of tabs) {
    const on = t.dataset.pane === name;
    t.ariaSelected = String(on);
    t.tabIndex = on ? 0 : -1;
  }
  for (const p of all(".pane[data-pane]")) p.hidden = p.dataset.pane !== name;
}
for (const t of tabs) {
  t.addEventListener("click", () => openPane(t.dataset.pane!));
  t.addEventListener("keydown", (e) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    const next = tabs[(tabs.indexOf(t) + by + tabs.length) % tabs.length]!;
    openPane(next.dataset.pane!);
    next.focus();
  });
}
holdSun(year);

$("use").addEventListener("click", () => {
  const lines = $<HTMLTextAreaElement>("times").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const good = lines.filter((l) => Number.isFinite(Date.parse(l)));
  if (!good.length) {
    $("read").textContent = "No dates found. Write them as 2026-12-14T23:41.";
    return;
  }
  own = good;
  const bad = lines.length - good.length;
  $("read").textContent = `${good.length} read${bad ? `, ${bad} could not be read as a date` : ""}.`;
  fill();
  show();
  const { total } = year.summary;
  if (total < good.length) $("read").textContent += ` The ring is one year, so it shows ${total} of them.`;
});
$("sample").addEventListener("click", () => {
  own = null;
  $("read").textContent = "";
  fill();
  show();
});

// ---- The day: one lake, and its time, its date and its storm ----

const january = () => parseDay(`${new Date().getFullYear()}-01-01`);
let date: DayNumber = today();
let running = 0;
/** The time that was chosen, as on the wall. Null is where the light is at its best. */
let minute: number | null = null;
/** The strength of the storm that was chosen. Null is the one measured last. */
let storm: string | null = null;
let sight: AuroraSight | null = null;

const steady = (): Place => ({ ...here(), steady: true });
const summer = () => summerTime(date, place.zone);
/** The minute on the wall for a minute of the picture, which keeps winter time all year. */
const wall = (m: number) => Math.round(m + summer() + 1440) % 1440;
/** The night of the day on show: its darkest minute, and when it gets dark enough for the lights. */
function night() {
  const curve = altitudes(date, steady(), 288);
  let darkest = 0;
  for (let i = 0; i < 288; i++) if (curve[i]! < curve[darkest]!) darkest = i;
  // From noon and on, the first minute of the evening that is dark enough.
  let from: number | null = null;
  const noon = Math.round(solarDay(date, steady()).noon / 5);
  for (let i = 0; i < 288 && from === null; i++) if (curve[(noon + i) % 288]! < -8) from = ((noon + i) % 288) * 5;
  return { ever: curve[darkest]! < -8, darkest: wall(darkest * 5), from: from === null ? null : wall(from) };
}

function writeDay() {
  const sun = sunDay(date, here());
  const text = (options: Intl.DateTimeFormatOptions) => new Date(date * 86_400_000).toLocaleDateString("en", { ...options, timeZone: "UTC" });
  $("date").textContent = text({ day: "numeric", month: "long" });
  $("date-out").textContent = text({ day: "numeric", month: "short" });
  $("sun").textContent = sunText(sun);
  $("when").setAttribute("aria-valuetext", `${$("date").textContent}, ${$("sun").textContent}`);
  $("date-rail").style.setProperty("--at", String(Number($("when").value) / 364));
  $("to-today").style.setProperty("--at", String((today() - january()) / 364));
  placeSpots();
  drawHours();
  writeLights();
}
/** The minutes of the day on show that have a name, as on the wall. Null is a day without one. */
type Spot = "sunrise" | "noon" | "sunset" | "night" | "now";
let spots: Record<Spot, number | null> = { sunrise: null, noon: null, sunset: null, night: null, now: null };
const SPOT_NAMES: Record<Spot, string> = { sunrise: "Sunrise", noon: "Noon", sunset: "Sunset", night: "Night", now: "Now" };
/** Puts each name on the time rail where its minute is. */
function placeSpots() {
  const up = sunDay(date, steady());
  const dark = night();
  const walled = (m: number | null) => (m === null ? null : wall(m));
  spots = {
    sunrise: walled(up.sunrise), noon: wall(solarDay(date, steady()).noon), sunset: walled(up.sunset),
    night: dark.ever ? dark.darkest : null, now: Math.floor(wallClock(Date.now(), place.zone).minute),
  };
  for (const b of all("[data-jump]")) {
    const at = spots[b.dataset.jump as Spot];
    b.hidden = at === null;
    if (at !== null) b.style.setProperty("--at", String(at / 1439));
  }
  fitSoon();
}
setInterval(placeSpots, 30_000);
/** A minute close to one with a name becomes that minute, so a hand that is nearly there is there. */
function snapped(m: number) {
  let reach = (5 / Math.max(1, $("time").clientWidth)) * 1440;
  let best = m;
  for (const at of Object.values(spots)) if (at !== null && Math.abs(at - m) <= reach) [best, reach] = [at, Math.abs(at - m)];
  return best;
}
/** Names that would stand on each other: the one that matters less keeps its mark and gives up its word. */
const RANK = ["sunrise", "sunset", "now", "noon", "night"];
let fitting = 0;
function fitSoon() {
  fitting ||= requestAnimationFrame(() => {
    fitting = 0;
    for (const box of all(".ticks")) {
      const rail = box.parentElement!.getBoundingClientRect();
      if (!rail.width) continue;
      const ticks = ([...box.children] as HTMLElement[]).filter((t) => !t.hidden);
      for (const t of ticks) t.classList.remove("bare");
      const kept: DOMRect[] = [];
      for (const t of ticks.sort((a, b) => RANK.indexOf(a.dataset.jump ?? "") - RANK.indexOf(b.dataset.jump ?? ""))) {
        const r = t.getBoundingClientRect();
        if (r.right > rail.right + 18 || kept.some((k) => r.left < k.right + 4 && r.right > k.left - 4)) t.classList.add("bare");
        else kept.push(r);
      }
    }
  });
}
for (const rail of all(".rail")) new ResizeObserver(fitSoon).observe(rail);

function setDate(day: DayNumber) {
  date = day;
  const el = lake();
  if (el) el.date = isoDay(day);
  writeDay();
}
const tall = matchMedia("(max-aspect-ratio: 1)");
/** On a tall screen the date is in the sun's way, so there it stays lower. */
const fitLake = () => lake()?.setAttribute("ceiling", tall.matches ? "0.7" : "0.93");
tall.addEventListener("change", fitLake);

// ---- The time ----

/** Hands the lake the time that was chosen. */
function showTime() {
  const el = lake();
  if (!el) return;
  if (minute === null) el.removeAttribute("time");
  else el.setAttribute("time", clockTime(minute));
}
function setTime(to: number | null) {
  stopDays();
  clearTimeout(resting);
  sweeping = false;
  minute = to;
  if (to !== null) writeTime(to);
  showTime();
}
/** The time on the rail: its thumb, and the words on it. */
function writeTime(m: number) {
  $("time").value = String(m);
  $("time-out").textContent = clockTime(m);
  $("time").setAttribute("aria-valuetext", clockTime(m));
  $("time-rail").style.setProperty("--at", String(m / 1439));
}
let resting: ReturnType<typeof setTimeout>;
/** While the year goes by the sun stands where it is highest, so it climbs and sinks with its path.
 *  After, it goes back to the time that was chosen. */
function climb(soon: boolean) {
  clearTimeout(resting);
  lake()?.setAttribute("time", "noon");
  if (soon) resting = setTimeout(showTime, 2500);
}

const LIT = [[44, 46, 98, 110], [255, 136, 74, 235], [255, 226, 158, 250]]; // night, dusk, day
const ink = (light: number) => {
  const [from, to, t] = light < 0.5 ? [LIT[0]!, LIT[1]!, light * 2] : [LIT[1]!, LIT[2]!, light * 2 - 1];
  return from.map((v, i) => v + (to[i]! - v) * t);
};
/** The day on show as a strip of its light, by the clock on the wall. */
function drawHours() {
  const canvas = $<HTMLCanvasElement>("hours");
  const { width } = canvas;
  const curve = altitudes(date, steady(), width);
  const image = new ImageData(width, 1);
  const shift = Math.round((summer() / 1440) * width);
  for (let x = 0; x < width; x++) image.data.set(ink(lightAt(curve[(x - shift + width) % width]!)), x * 4);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
}
let litKey = "";
/** A year of light as a strip: a column is a day, a row twenty minutes. */
function drawLit() {
  const key = JSON.stringify(here());
  if (key === litKey) return;
  litKey = key;
  const canvas = $<HTMLCanvasElement>("lit");
  const { width, height } = canvas;
  const image = new ImageData(width, height);
  for (let x = 0; x < width; x++) {
    const curve = altitudes(january() + x, steady(), height);
    for (let y = 0; y < height; y++) image.data.set(ink(lightAt(curve[y]!)), (y * width + x) * 4);
  }
  canvas.getContext("2d")!.putImageData(image, 0, 0);
}

const label = (box: HTMLElement, text: string, at: number) => {
  const name = document.createElement("span");
  name.textContent = text;
  name.style.left = `${at * 100}%`;
  box.append(name);
};
for (let month = 0; month < 12; month++) {
  const start = new Date(Date.UTC(2026, month, 1));
  label($("months"), start.toLocaleDateString("en", { month: "short", timeZone: "UTC" }), (start.getTime() - Date.UTC(2026, 0, 1)) / 86_400_000 / 365);
}
for (let hour = 0; hour <= 24; hour += 3) label($("hour-marks"), String(hour).padStart(2, "0"), hour / 24);
for (const [name, kp] of [["Quiet", 1], ["Restless", 3.5], ["Storm", 5.5], ["Strong storm", 8]] as const) label($("kp-marks"), name, kp / 9);

// The lake says what time it shows, whoever set it: the rail, the picture, a jump or the play button.
document.addEventListener("solvarv-time", (e) => {
  if ((e.target as Element).id !== "day") return;
  const t = (e as CustomEvent<DayTime>).detail;
  // The day that plays by itself on the first visit ends where it began: at the hour with the best light.
  if (sweeping && !t.playing && t.held) {
    sweeping = false;
    lake()?.setAttribute("time", "-");
    lake()?.removeAttribute("time");
    return showHint();
  }
  if (t.held && !t.playing) minute = t.minute;
  // A time that was chosen on the rail is there at once, while the sun is still on its way to it.
  writeTime(t.playing || t.held || minute === null ? t.minute : minute);
  requestAnimationFrame(placeHint);
  $("play-hours").ariaPressed = String(t.playing);
  $("play-hours").setAttribute("aria-label", t.playing ? "Stop the day" : "Play the day");
  writeLights();
});
let pressed = false;
$("time").addEventListener("pointerdown", () => { pressed = true; });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => { pressed = false; }, true);
// By hand the rail catches on its names. The keys go minute by minute.
$("time").addEventListener("input", () => setTime(pressed ? snapped(Number($("time").value)) : Number($("time").value)));
for (const b of all("[data-jump]")) b.addEventListener("click", () => {
  const to = b.dataset.jump as Spot;
  if (to === "now") {
    $("when").value = String(today() - january());
    setDate(today());
    return setTime(Math.floor(wallClock(Date.now(), place.zone).minute));
  }
  const at = spots[to];
  if (at !== null) setTime(at);
});

// Where the pointer is on a rail, before it is pressed: what a press there would give.
const along = (e: PointerEvent, strip: HTMLInputElement) => {
  const box = strip.getBoundingClientRect();
  return Math.round(Math.min(1, Math.max(0, (e.clientX - box.left - 3) / (box.width - 6))) * Number(strip.max));
};
function peeks(rail: HTMLElement, strip: HTMLInputElement, say: (value: number) => string, near = (value: number) => value) {
  const says = rail.querySelector(".ghost-says")!;
  rail.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || e.buttons || (e.target as Element).closest(".tick")) return void rail.classList.remove("peek");
    const value = near(along(e, strip));
    rail.style.setProperty("--peek", String(value / Number(strip.max)));
    says.textContent = say(value);
    rail.classList.toggle("peek", value !== Number(strip.value));
  });
  for (const type of ["pointerleave", "pointerdown"]) rail.addEventListener(type, () => rail.classList.remove("peek"));
}
peeks($("time-rail"), $("time"), (m) => {
  const name = (Object.keys(spots) as Spot[]).find((spot) => spots[spot] === m);
  return name ? `${clockTime(m)} ${SPOT_NAMES[name]}` : clockTime(m);
}, snapped);
peeks($("date-rail"), $("when"), (day) => {
  const on = january() + day;
  return `${new Date(on * 86_400_000).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })}: ${sunText(sunDay(on, here())).toLowerCase()}`;
});

// ---- The way in: the picture can be dragged, and on the first visit a day goes by to show it ----

let sweeping = false;
let shown = false;
const hint = $<HTMLElement>("sun-hint");
function showHint() {
  if (shown) return;
  shown = true;
  hint.hidden = false;
  placeHint();
}
/** Beside the sun, on the side that has room. */
function placeHint() {
  if (hint.hidden) return;
  const box = hint.parentElement!.getBoundingClientRect();
  const sun = lake()?.shadowRoot?.querySelector(".at")?.getBoundingClientRect();
  const wide = hint.offsetWidth;
  let x = box.width / 2 - wide / 2, y = box.height * 0.36;
  if (sun?.width) {
    x = sun.right - box.left + 14;
    if (x + wide > box.width - 24) x = sun.left - box.left - 24 - wide;
    y = sun.top - box.top + sun.height / 2 - 14;
  }
  hint.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  // It points at the sun, so it waits while the sun is down.
  const m = Number($("time").value);
  hint.classList.toggle("away", spots.sunrise === null || spots.sunset === null || m < spots.sunrise || m > spots.sunset);
}
addEventListener("resize", placeHint);
// Once the picture has been taken hold of, the hint has done its work.
for (const type of ["pointerdown", "keydown"]) document.querySelector(".lake")!.addEventListener(type, (e) => {
  sweeping = false;
  if ((e.target as Element).closest("solvarv-day")) hint.classList.add("gone");
}, true);
let inView = false;
/** The first time the lake is on screen, one day goes by. Then the hint says the sun can be dragged. */
function firstLook() {
  const el = lake();
  if (!inView || !el || shown || sweeping) return;
  let swept = true;
  try {
    swept = sessionStorage.getItem("solvarv-swept") !== null;
    sessionStorage.setItem("solvarv-swept", "1");
  } catch { /* no storage: no day goes by */ }
  if (swept || still.matches || minute !== null || running) return showHint();
  sweeping = true;
  el.play(7, 1);
}
new IntersectionObserver(([entry], watch) => {
  if (!entry!.isIntersecting) return;
  watch.disconnect();
  setTimeout(() => { inView = true; firstLook(); }, 900);
}, { threshold: 0.6 }).observe(document.querySelector(".lake")!);
$("play-hours").addEventListener("click", () => {
  const el = lake();
  if (!el) return;
  if (el.playing) return el.pause();
  sweeping = false;
  stopDays();
  clearTimeout(resting);
  showTime();
  el.play(14, Infinity);
});

// ---- The date ----

const stopDays = () => {
  cancelAnimationFrame(running);
  if (running) climb(true);
  running = 0;
  $("play-days").ariaPressed = "false";
  $("play-days").setAttribute("aria-label", "Play the year");
};
$("when").addEventListener("input", () => {
  stopDays();
  setDate(january() + Number($("when").value));
});
// Some phones only let a slider be moved by its thumb, and here that is a thin line.
for (const strip of [$("when"), $("time")]) {
  let finger: { x: number; on: boolean } | null = null;
  const slide = (e: PointerEvent) => {
    const box = strip.getBoundingClientRect();
    const to = Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * Number(strip.max));
    if (String(to) === strip.value) return;
    strip.value = String(to);
    strip.dispatchEvent(new Event("input"));
  };
  strip.addEventListener("pointerdown", (e) => { finger = e.pointerType === "mouse" ? null : { x: e.clientX, on: false }; });
  strip.addEventListener("pointermove", (e) => {
    if (!finger) return;
    finger.on ||= Math.abs(e.clientX - finger.x) > 7;
    if (finger.on) slide(e);
  });
  strip.addEventListener("pointerup", (e) => {
    if (finger) slide(e);
    finger = null;
  });
  strip.addEventListener("pointercancel", () => { finger = null; });
}
$("play-days").hidden = $("play-hours").hidden = still.matches;
$("play-days").addEventListener("click", () => {
  if (running) return stopDays();
  lake()?.pause();
  const from = Number($("when").value);
  climb(false);
  const start = performance.now();
  const run = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / 16_000);
    const x = Math.round(from + t * 365) % 365;
    $("when").value = String(x);
    setDate(january() + x);
    if (t < 1) running = requestAnimationFrame(run);
    else stopDays();
  };
  running = requestAnimationFrame(run);
  $("play-days").ariaPressed = "true";
  $("play-days").setAttribute("aria-label", "Stop the year");
});
$("to-today").addEventListener("click", () => {
  stopDays();
  $("when").value = String(today() - january());
  setDate(today());
});
// The weather that is there now, on today's date. Any other day keeps its made-up weather.
let realWeather = false;
function showWeather(weather?: Weather | null) {
  const button = $("weather-now");
  button.ariaPressed = String(realWeather);
  lake()?.toggleAttribute("live", realWeather);
  const w = weather === undefined ? lake()?.weather : weather;
  button.textContent = realWeather && w ? `Now: ${Number.isFinite(w.temperature) ? `${Math.round(w.temperature)}°, ` : ""}${{ clear: w.cloud < 0.2 ? "clear" : "some clouds", cloudy: "cloudy", rain: "rain", snow: "snow" }[weatherWord(w)]}` : "Weather now";
}
$("weather-now").addEventListener("click", () => {
  realWeather = !realWeather;
  if (realWeather) {
    stopDays();
    $("when").value = String(today() - january());
    setDate(today());
  }
  showWeather();
  refreshCode();
});
document.addEventListener("solvarv-weather", (e) => {
  if ((e.target as Element).id === "day") showWeather((e as CustomEvent<Weather>).detail);
});
// The ring hands its picked day to the lake. The text and the slider go along.
year.addEventListener("solvarv-select", (e) => {
  if (running) return;
  const s = (e as CustomEvent<Selection>).detail;
  const picked = parseDay(s.date) + (s.days === 7 ? 3 : 0);
  date = picked;
  const first = parseDay(`${isoDay(picked).slice(0, 4)}-01-01`);
  $("when").value = String(picked - first);
  writeDay();
});

// ---- The northern lights ----

const SCALE = ["Quiet", "Quiet", "Quiet", "Stirring", "Restless", "Small storm", "Storm", "Strong storm", "Severe storm", "Strongest storm"];
/** The storm in words, on the slider's thumb. */
function writeStorm() {
  if (!sight) return;
  const level = Math.round(storm === null ? sight.kp : Number(storm));
  $("kp-out").textContent = `${storm === null ? "Live: " : ""}${SCALE[level]}, Kp ${level}`;
  $("kp").setAttribute("aria-valuetext", $("kp-out").textContent!);
  $("kp-rail").style.setProperty("--at", String(level / 9));
}
function showStorm() {
  lake()?.setAttribute("kp", storm ?? "live");
  $("kp-now").ariaPressed = String(storm === null);
  writeStorm();
  refreshCode();
}
/** If the lights can be seen tonight, in a line under the date. */
function writeLights() {
  if (!sight) return;
  const { kp, needs, dark, above, facing } = sight;
  const { ever, from } = night();
  const lights = lat() < 0 ? "Southern lights" : "Northern lights";
  // The side they are on is only worth saying when it is not the expected one.
  const way = above ? " straight up" : facing === (lat() < 0 ? "south" : "north") ? "" : ` to the ${facing}`;
  $("kp-text").textContent = needs > 9 ? `No ${lights.toLowerCase()} here, in any storm`
    : kp < needs ? `No ${lights.toLowerCase()}: it takes a storm of ${Math.ceil(needs)}`
    : !ever ? `${lights}, but the night is too light`
    : dark ? `${lights}${way}, where the sky is clear`
    : `${lights} after ${from === null ? "dark" : clockTime(from)}`;
}
document.addEventListener("solvarv-aurora", (e) => {
  if ((e.target as Element).id !== "day") return;
  sight = (e as CustomEvent<AuroraSight>).detail;
  const level = Math.round(sight.kp);
  // The storm that was measured keeps its place on the line while another one is tried.
  if (storm === null) {
    $("kp").value = String(level);
    $("kp-now").style.setProperty("--at", String(level / 9));
  }
  writeStorm();
  // From here and up the lights reach this place.
  const from = Math.max(0, Math.ceil(sight.needs));
  $("kp-seen").hidden = from > 9;
  $("kp-seen").style.setProperty("--at", String(from / 9));
  $("kp-rail").style.setProperty("--seen", from > 9 ? "2" : String(from / 9));
  fitSoon();
  writeLights();
});
$("kp").addEventListener("input", () => {
  storm = $("kp").value;
  showStorm();
  // A storm that is tried in daylight shows nothing, so the night comes with it.
  if (sight && !sight.dark) toNight();
});
$("kp-now").addEventListener("click", () => {
  storm = null;
  showStorm();
});
/** To the darkest minute of the night, where the lights show best. */
function toNight() {
  const { ever, darkest } = night();
  if (ever) setTime(darkest);
}

// On a narrow screen the dock shows one of its rows at a time, and the tabs say what the others are at.
const dock = document.querySelector<HTMLElement>(".dock")!;
function setTab(to: string) {
  dock.dataset.tab = to;
  for (const b of all(".tabs button")) b.ariaPressed = String(b.dataset.tab === to);
}
for (const b of all(".tabs button")) b.addEventListener("click", () => setTab(b.dataset.tab!));
for (const says of all("[data-says]")) {
  const from = $(says.dataset.says!);
  // The storm in a word or two: its number is enough here.
  const write = () => { says.textContent = from.textContent!.split(",")[0]!.replace("Live: ", ""); };
  new MutationObserver(write).observe(from, { childList: true, characterData: true, subtree: true });
  write();
}

// ---- The moon ----

let moons: SolvarvMoon["view"] = "moon";
function showMoon() {
  const el = moon();
  if (el) el.view = moons;
  document.querySelector<HTMLElement>(".orb")!.dataset.view = moons;
  for (const b of all("[data-moon]")) b.ariaPressed = String(b.dataset.moon === moons);
  refreshCode();
}
for (const b of all("[data-moon]")) b.addEventListener("click", () => {
  moons = b.dataset.moon as typeof moons;
  moon()?.roll();
  showMoon();
});

// ---- The Earth and the moon: one screen that stays, and what is in it changes ----

const aroundPart = $<HTMLElement>("around-part");
const aroundStage = aroundPart.querySelector<HTMLElement>(".around-stage")!;
const marks = all(".scene-mark");
let scene = -1;
// The moon and the Earth are in one space. Seen from the Earth it is the moon of tonight, one of them, so that is what is left behind.
const flight = fly(aroundStage, () => {
  moon()?.roll();
  if (moons === "moon") return;
  moons = "moon";
  showMoon();
});
$("find-moon").addEventListener("click", flight.find);
/** Each scene has a screen's worth of scrolling. The screen stays put while it goes by. */
function setScene(n: number) {
  if (n === scene) return;
  aroundStage.dataset.way = n > scene ? "down" : "up";
  flight.show(n, scene);
  scene = n;
  aroundStage.dataset.scene = String(n);
  for (const b of all("[data-go]")) b.ariaPressed = String(Number(b.dataset.go) === n);
  for (const el of all(".around .scene")) {
    el.inert = Number(el.dataset.scene) !== n;
    el.classList.toggle("on", !el.inert);
  }
  for (const el of all(".orb .layer")) el.classList.toggle("on", Number(el.dataset.layer) === n);
}
const sceneAt = (y: number) => Math.max(0, Math.min(marks.length - 1, Math.round((y - top(aroundPart)) / innerHeight)));
const sceneNow = () => sceneAt(scrollY);
for (const b of all("[data-go]")) b.addEventListener("click", () => glide(top(marks[Number(b.dataset.go)]!)));

// ---- Turning the Earth ----

const turn = turner((time) => {
  const earth = document.querySelector<SolvarvEarth>("#earth");
  if (time) earth?.setAttribute("time", time);
  else earth?.removeAttribute("time");
});
$("play-earth").hidden = still.matches;
$("play-earth").addEventListener("click", () => document.querySelector<SolvarvEarth>("#earth")?.play());

// ---- Colours ----

for (const box of all("[data-set]")) for (const [k, v] of SETS[box.dataset.set!]!) box.style.setProperty(k, v);

// ---- Code ----

const where = (): [string, string][] => [["lat", String(lat())], ["lon", String(place.lon)], ["timezone", place.zone]];
const CODE: Record<string, Parameters<typeof codeBlock>[1]> = {
  year: () => {
    const attributes = where();
    if (look !== "orbit") attributes.push(["view", look]);
    if ($("field").value !== "0.3") attributes.push(["field", $("field").value]);
    if (look !== "cells" && $("dot").value !== "1.4") attributes.push(["dot", $("dot").value]);
    if (!own) attributes.push(["unit", "commit|commits"]);
    return { tag: "solvarv-year", attributes, moments: true, css: [`color-scheme: ${theme()};`, ...changedInks().map((k) => `${INK_NAMES[k]}: ${$(k).value};`)] };
  },
  day: () => {
    const live = realWeather && date === today();
    const attributes: [string, string][] = [...where(), live ? ["live", ""] : ["date", isoDay(date)]];
    if (minute !== null) attributes.push(["time", clockTime(minute)]);
    if (storm !== null) attributes.push(["kp", storm]);
    else if (!live) attributes.push(["kp", "live"]);
    return { tag: "solvarv-day", attributes, css: ["--solvarv-height: 100svh;", "--solvarv-radius: 0;"] };
  },
  moon: () => ({ tag: "solvarv-moon", attributes: [...where(), ...(moons === "year" ? [["view", "year"] as [string, string]] : [])], css: [moons === "year" ? "width: 100%;" : "width: 420px;"] }),
  earth: () => ({ tag: "solvarv-earth", attributes: [["awake", "7-23"]], css: ["width: min(100%, 640px);"], people: true }),
  kelp: () => rule("solvarv-year", SETS.kelp!.map(([k, v]) => `${k}: ${v};`)),
  print: () => rule("solvarv-year", SETS.print!.map(([k, v]) => `${k}: ${v};`)),
  install: () => "npm install solvarv\n\n// in your page\nimport \"solvarv\";",
};

// ---- The lift: one stop per screen, and buttons to ride between them ----

const stops = all("[data-stop]");
const floors = stops.map((stop, i) => {
  const li = document.createElement("li");
  const b = Object.assign(document.createElement("button"), { type: "button" });
  b.setAttribute("aria-label", stop.dataset.stop!);
  b.innerHTML = `<span class="floor-name"></span>`;
  b.querySelector("span")!.textContent = stop.dataset.stop!;
  b.addEventListener("click", () => ride(i));
  li.append(b);
  return li;
});
$("floors").append(...floors);
let floor = 0;
/** Where the page stands when a stop is level with it. On a phone the ring covers the top, and the stop's scroll margin says how much. */
const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
let moving = false;
let lifting = 0;
let opening: ReturnType<typeof setTimeout>;
let prebuilding: ReturnType<typeof setTimeout> | undefined;
/** Rides to a floor in a fixed time, however far, and stops level with it. The browser's snap waits meanwhile, or it would pull each step back. */
function ride(i: number, target?: HTMLElement) {
  const aim = Math.max(0, Math.min(stops.length - 1, i));
  const goal = () => (target ? Math.min(top(target), Math.max(top(stops[aim]!), top(stops[aim]!) + stops[aim]!.offsetHeight - innerHeight)) : top(stops[aim]!));
  // The lift knows where it is going, so a push during the ride goes on from there.
  const was = floorAt(scrollY);
  mark(aim);
  cancelAnimationFrame(lifting);
  cancelAnimationFrame(gliding);
  clearTimeout(opening);
  const from = scrollY;
  const root = document.documentElement;
  if (still.matches || Math.abs(goal() - from) < 2) {
    scrollTo({ top: goal(), behavior: "instant" });
    return;
  }
  moving = true;
  // A ride of more than one floor shuts the doors, so the floors on the way are never drawn or made.
  if (Math.abs(aim - was) > 1) {
    const doors = $("doors");
    doors.classList.toggle("paper", !!stops[aim]!.closest(".paper"));
    doors.classList.add("shut");
    opening = setTimeout(() => {
      buildFloor(stops[aim]);
      root.style.scrollSnapType = "none";
      scrollTo({ top: goal(), behavior: "instant" });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        scrollTo({ top: goal(), behavior: "instant" });
        root.style.scrollSnapType = "";
        doors.classList.remove("shut");
        moving = false;
        whereAmI();
      }));
    }, 170);
    return;
  }
  root.style.scrollSnapType = "none";
  root.style.scrollBehavior = "auto";
  const start = performance.now();
  const time = 620;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / time);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    // Aimed again each frame, as a picture coming in can still change the height above.
    const to = goal();
    scrollTo({ top: from + (to - from) * eased, behavior: "instant" });
    if (t < 1) lifting = requestAnimationFrame(step);
    else {
      root.style.scrollSnapType = "";
      root.style.scrollBehavior = "";
      moving = false;
      whereAmI();
    }
  };
  lifting = requestAnimationFrame(step);
}
/** The stop that holds the middle of the screen at a scroll position, so a stop taller than the screen stays the floor all the way down it. */
function floorAt(y: number) {
  let best = 0;
  // A floor can be more than a screen tall, so it is the one that fills the middle of the screen.
  stops.forEach((s, i) => {
    if (top(s) <= y + innerHeight / 2) best = i;
  });
  return best;
}
/** Lights the floor, like the display in a lift. */
function mark(i: number) {
  floor = i;
  floors.forEach((li, n) => li.firstElementChild!.toggleAttribute("aria-current", n === floor));
  $("lift-at").textContent = String(floor + 1);
  $<HTMLButtonElement>("lift-up").disabled = floor === 0;
  $<HTMLButtonElement>("lift-down").disabled = floor === stops.length - 1;
}
/** The floor is the stop whose top is nearest the top of the screen. */
function whereAmI() {
  if (moving) return;
  setScene(sceneNow());
  const best = floorAt(scrollY);
  if (best !== floor || !prebuilding) buildAround(best);
  mark(best);
  // Over paper the lift turns dark, so it can be seen.
  const lift = $("lift");
  const under = document.elementsFromPoint(lift.getBoundingClientRect().left + 16, innerHeight / 2).find((el) => !lift.contains(el));
  const light = !!under?.closest(".paper, .light, [data-set='print']");
  lift.classList.toggle("on-light", light);
  document.documentElement.classList.toggle("on-paper", light);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = light ? "#f7f8fa" : "#07080f";
}
let looking = 0;
addEventListener("scroll", () => {
  cancelAnimationFrame(looking);
  looking = requestAnimationFrame(whereAmI);
}, { passive: true });
addEventListener("resize", whereAmI);
// A wheel or a key moves one floor and no further, however hard the push. The browser's own snap is the fallback, for touch.
const paging = matchMedia("(min-width: 640px) and (min-height: 480px), (min-width: 960px)");
let riding = false;
let quiet: ReturnType<typeof setTimeout>;
/** Rides one floor up or down, and holds until the wheel has been still a moment, so one push is one floor. */
function page(by: number) {
  clearTimeout(quiet);
  quiet = setTimeout(() => (riding = false), 260);
  if (riding) return;
  riding = true;
  // A floor taller than the screen is seen to its end before the lift moves on.
  const here = stops[floor]!;
  const [start, end] = [top(here), top(here) + here.offsetHeight];
  const next = stops[floor + 1];
  const bottom = Math.min(end, next ? top(next) : end);
  const last = bottom - innerHeight;
  // Inside, it stops at each scene.
  const lands = [start, ...[...here.querySelectorAll<HTMLElement>(".scene-mark")].map((el) => top(el)), last]
    .map((y) => Math.max(start, Math.min(last, y)));
  // A stop within a screen is reached at once. A farther one in even steps, so the last lands on it exactly.
  const reach = innerHeight * 0.85;
  const go = (to: number) => {
    const d = to - scrollY;
    // A screen and a hair is still a screen: the page often rests a fraction of a pixel off.
    return glide(Math.abs(d) <= innerHeight + 4 ? to : scrollY + d / Math.ceil(Math.abs(d) / reach));
  };
  if (by > 0 && scrollY < last - 2) return go(Math.min(...lands.filter((y) => y > scrollY + 2)));
  if (by < 0 && scrollY > start + 2) return go(Math.max(...lands.filter((y) => y < scrollY - 2)));
  // Back up into a floor of scenes, and it shows its last one, as if the scrolling went on backwards.
  const back = by < 0 ? [...(stops[floor - 1]?.querySelectorAll<HTMLElement>(".scene-mark") ?? [])].at(-1) : undefined;
  ride(floor + by, back);
}
/** Moves within one floor, without changing it, in a set time. The browser's snap waits meanwhile, or it would pull back. */
function glide(y: number) {
  moving = true;
  // The next scene starts to come in at once, not when the page is halfway there.
  const box = aroundPart.getBoundingClientRect();
  if (y >= top(aroundPart) - 2 && y < top(aroundPart) + box.height - innerHeight + 2) setScene(sceneAt(y));
  const root = document.documentElement;
  root.style.scrollSnapType = "none";
  root.style.scrollBehavior = "auto";
  cancelAnimationFrame(gliding);
  const from = scrollY;
  const start = performance.now();
  const time = still.matches ? 0 : 560;
  const step = (now: number) => {
    const t = time ? Math.min(1, (now - start) / time) : 1;
    const eased = 1 - (1 - t) ** 3;
    scrollTo({ top: from + (y - from) * eased, behavior: "instant" });
    if (t < 1) gliding = requestAnimationFrame(step);
    else {
      root.style.scrollSnapType = "";
      root.style.scrollBehavior = "";
      moving = false;
      whereAmI();
    }
  };
  gliding = requestAnimationFrame(step);
}
let gliding = 0;
/** Whether a wheel over this element should scroll it instead, as in a code sheet or a long text box. */
function scrollsItself(el: EventTarget | null, down: boolean): boolean {
  for (let n = el instanceof Element ? el : null; n && n !== document.documentElement; n = n.parentElement) {
    const { overflowY } = getComputedStyle(n);
    if (!/(auto|scroll)/.test(overflowY) || n.scrollHeight <= n.clientHeight + 1) continue;
    if (down ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) return true;
  }
  return false;
}
addEventListener("wheel", (e) => {
  if (!paging.matches || e.ctrlKey || document.querySelector("dialog[open]")) return;
  if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
  if (scrollsItself(e.target, e.deltaY > 0)) return;
  e.preventDefault();
  if (Math.abs(e.deltaY) < 4) return;
  page(Math.sign(e.deltaY));
}, { passive: false });
const KEYS: Record<string, number> = { PageDown: 1, PageUp: -1, ArrowDown: 1, ArrowUp: -1, " ": 1, Home: -99, End: 99 };
addEventListener("keydown", (e) => {
  const by = KEYS[e.key];
  if (!by || !paging.matches || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target as HTMLElement;
  // Keys typed into a field, or meant for a picture, stay there.
  if (t.closest("input, select, textarea, [contenteditable], dialog, solvarv-year, solvarv-day, solvarv-moon, solvarv-earth, solvarv-aurora")) return;
  if (e.key === " " && t.closest("button, a, summary")) return;
  e.preventDefault();
  if (Math.abs(by) > 1) ride(by > 0 ? stops.length - 1 : 0);
  else page(e.shiftKey && e.key === " " ? -1 : by);
});
// The menu at the top rides the lift too.
for (const a of all('a[href^="#"]')) a.addEventListener("click", (e) => {
  const id = a.getAttribute("href")!.slice(1);
  let i = stops.findIndex((s) => s.id === id);
  // A link can also go to a place inside a floor: one of its scenes, or the sky it shows.
  const inside = document.getElementById(id)?.closest<HTMLElement>(".scene-mark, .anchor") ?? undefined;
  if (inside) i = stops.indexOf(inside.closest<HTMLElement>("[data-stop]")!);
  if (i < 0) return;
  e.preventDefault();
  if (id === "aurora-part") {
    toNight();
    setTab("aurora");
  }
  ride(i, inside);
  history.replaceState(null, "", a.getAttribute("href"));
});
$("lift-up").addEventListener("click", () => ride(floor - 1));
$("lift-down").addEventListener("click", () => ride(floor + 1));
whereAmI();

// ---- Start ----

reset();
at(0);
$("play").hidden = still.matches;
codeSheets(CODE);
$("when").addEventListener("change", refreshCode);
setScene(sceneNow());

// Components further down are made when they are nearly in sight, to keep the start light.
// The lift also makes the floors next to the one you are on while you stay there, and the one a long
// ride goes to while the doors are shut, so that no picture is made while the page is moving.
function build(target: Element) {
  {
    const template = target.querySelector("template");
    if (!template) return;
    near.unobserve(target);
    template.replaceWith(template.content);
    for (const el of target.querySelectorAll<SolvarvYear>("[data-sample]")) {
      el.moments = sample(today(), PLACES[0]!.zone);
      el.setAttribute("from", isoDay(today() - 364));
      el.setAttribute("to", isoDay(today()));
    }
    if (target.querySelector("#day")) {
      show();
      setDate(date);
      showWeather();
    }
    const earth = target.querySelector<SolvarvEarth>("#earth");
    if (earth) earth.people = AROUND.map(({ name, lat, lon, zone }) => ({ name, lat, lon, timezone: zone }));
    if (target.querySelector("#day")) {
      fitLake();
      showStorm();
      if (location.hash === "#aurora-part" && minute === null) {
        minute = night().darkest;
        setTab("aurora");
      }
      showTime();
      firstLook();
    }
    if (target.querySelector("#moon")) {
      show();
      showMoon();
    }
    turn();
  }
}
const near = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) if (isIntersecting) build(target);
}, { rootMargin: "70% 0px" });
/** Makes what is still unmade on one floor. */
function buildFloor(stop: HTMLElement | undefined) {
  stop?.querySelectorAll(".later").forEach(build);
}
const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
/** While the page stands still, the floors above and below are made, one at a time. */
function buildAround(i: number) {
  clearTimeout(prebuilding);
  const waiting = [stops[i + 1], stops[i - 1], stops[i + 2]].flatMap((stop) => (stop ? [...stop.querySelectorAll(".later")] : []))
    .filter((slot) => slot.querySelector("template"));
  const next = () => {
    if (moving || i !== floor) return;
    const slot = waiting.shift();
    if (!slot) return;
    idle(() => {
      if (moving || i !== floor) return;
      build(slot);
      prebuilding = setTimeout(next, 350);
    });
  };
  prebuilding = setTimeout(next, 600);
}
all(".later").forEach((slot) => near.observe(slot));
// The rest are made ahead of time too, nearest first, in moments when the page has nothing to do,
// no one is scrolling and the lift is standing still. Each has then prepared its picture before it is seen.
// A screen with many frames a second leaves only 2 to 4 ms of each, so little is asked for.
let busy = 0;
for (const type of ["scroll", "pointerdown", "keydown", "wheel", "touchmove"]) addEventListener(type, () => { busy = performance.now(); }, { passive: true, capture: true });
const spare = (run: (deadline: IdleDeadline) => void) => ("requestIdleCallback" in window
  ? requestIdleCallback(run, { timeout: 1000 })
  : setTimeout(() => run({ didTimeout: false, timeRemaining: () => 10 } as IdleDeadline), 100));
function ahead(deadline: IdleDeadline) {
  const waiting = all(".later").filter((slot) => slot.querySelector("template"));
  if (!waiting.length) return;
  if (!moving && !deadline.didTimeout && deadline.timeRemaining() > 1 && !disturbs() && performance.now() - busy > 400) {
    const away = (el: Element) => { const box = el.getBoundingClientRect(); return Math.abs(box.top + box.height / 2 - innerHeight / 2); };
    build(waiting.reduce((a, b) => (away(b) < away(a) ? b : a)));
  }
  setTimeout(() => spare(ahead), 100);
}
addEventListener("load", () => setTimeout(() => spare(ahead), 500), { once: true });

// On a phone the pictures come first: the longer notes wait behind one link for each group of them.
const folds = new Map<HTMLElement, HTMLElement>();
for (const note of all(".fold")) folds.set(note.closest<HTMLElement>("[data-folds]") ?? note.parentElement!, note);
for (const [group, last] of folds) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "fold-toggle";
  button.setAttribute("aria-expanded", "false");
  button.textContent = "More";
  button.addEventListener("click", () => {
    const open = group.classList.toggle("unfolded");
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "Less" : "More";
  });
  last.after(button);
}
