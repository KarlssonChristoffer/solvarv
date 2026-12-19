import "@fontsource-variable/familjen-grotesk";
import {
  altitudes, clockTime, duration, isoDay, lightAt, parseDay, solarDay, summerTime, sunDay, wallClock, zoneOffset,
  type AuroraSight, type DayNumber, type DayTime, type Place, type Selection, type SolvarvDay, type SolvarvEarth, type SolvarvMoon, type SolvarvYear, type SunDay,
} from "../src/index";
import { stormNow, weatherWord, type Weather } from "../src/index";
import "./clock-element";
import { codeBlock, codeSheets, refreshCode, rule, type Tabs } from "./code";
import { fly } from "./flight";
import { disturbs } from "../src/gl";
import { paintSwatches, pickers } from "./picker";
import { AROUND, PLACES } from "./places";
import { betterPlace, finders, keptPlace, MINE, zonePlace, type Spot } from "./find";
import { sample as made } from "./sample";
import { holdSun } from "./sun";
import { turner } from "./turn";
import { compassRing } from "./compass";
import { orbControl } from "./orb";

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

/** Where the page starts: the place chosen last time, else the visitor's own as near as can be told. */
let home: Spot = keptPlace() ?? zonePlace(PLACES) ?? PLACES[0]!;
let place: Spot = home;
let chosen = keptPlace() !== null;
let own: string[] | null = null;
let look: SolvarvYear["view"] = "orbit"; // what the visitor chose, while the text before it has its own
let step = 0;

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
  writeDay();
  refreshCode();
  table();
}

/** What the light in the flat view says about the place. */
function band(): string {
  const now = new Date().getFullYear();
  const [june, december] = ["06-21", "12-21"].map((d) => sunDay(parseDay(`${now}-${d}`), here()).daylight) as [number, number];
  const [short, long] = [Math.min(june, december), Math.max(june, december)];
  const where = lat() !== place.lat ? `At ${degrees()}` : place.name === MINE ? "Where you are" : `In ${place.name}`;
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

function setPlace(to: Spot) {
  place = to;
  places.show(to);
  $("lat").value = String(place.lat);
  fill();
  show();
}

function reset() {
  $("field").value = "0.3";
  $("dot").value = "1.4";
  $("light").checked = false;
  setInks();
  setPlace(home);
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

const places = finders(PLACES, (to) => {
  chosen = true;
  setPlace(to);
  refreshCode();
});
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
/** The time that was chosen, as on the wall. Null follows the clock. */
let minute: number | null = null;
/** The strength of the storm that was chosen. Null is the one measured last. */
let storm: string | null = null;
let sight: AuroraSight | null = null;

/** The time is a ring to turn: the horizon from above, with the sun on it where it stands. */
const ring = compassRing($("dial"), {
  day: () => ({ date, place: steady(), ahead: summer() }),
  minute: () => lake()?.minute ?? null,
  view: () => {
    const box = lake()?.getBoundingClientRect();
    return box?.height ? Math.min(0.9, box.width / box.height / 6.4) : 0.3;
  },
  grab: () => {
    stopDays();
    clearTimeout(resting);
    lake()?.hold();
  },
  pull: (m) => lake()?.hold(m, true),
  rest: (m) => lake()?.hold(m),
  step: (m) => setTime(Math.round(m) % 1440),
  ink: (altitude) => ink(lightAt(altitude)),
  clock: (m) => clockTime(Math.round(m) % 1440),
  drawn: () => orb?.draw(),
});
/** Round the time ring: the year as an orbit with the Earth on it, and the storm arched over the top. */
const yearOf = (day: DayNumber) => new Date(day * 86_400_000).getUTCFullYear();
/** 1 January of the year on show, which the orbit goes round. */
const newYear = () => parseDay(`${yearOf(date)}-01-01`);
const orb = orbControl($("dock-orb"), {
  year: () => yearOf(date),
  day: () => date - newYear(),
  today: () => (yearOf(today()) === yearOf(date) ? today() - newYear() : null),
  place: () => JSON.stringify(here()),
  heights: (day, rows) => altitudes(newYear() + day, steady(), rows),
  ink: (altitude) => ink(lightAt(altitude)),
  grabDate: () => {
    stopDays();
  },
  setDay: (day) => setDate(newYear() + day),
  doneDate: refreshCode,
  storm: () => ({ kp: storm === null ? (sight?.kp ?? liveKp ?? 0) : Number(storm), chosen: storm !== null, live: liveKp }),
  setStorm: (kp, done) => {
    storm = String(kp);
    lake()?.setAttribute("kp", storm);
    sayStorm();
    showNow();
    if (done) refreshCode();
  },
  sun: () => ring.sun(),
  dayName: (day) => new Date((newYear() + day) * 86_400_000).toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" }),
});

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
  $("orbit").setAttribute("aria-valuetext", `${$("date").textContent}, ${$("sun").textContent}`);
  ring.draw();
  showNow();
  writeLights();
}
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
  // Set afresh, so a time that was paused on or dragged to lets go even when it already followed the clock.
  el.removeAttribute("now");
  el.toggleAttribute("now", minute === null);
  if (minute === null) el.removeAttribute("time");
  else el.setAttribute("time", clockTime(minute));
  showNow();
}
function setTime(to: number | null) {
  stopDays();
  clearTimeout(resting);
  minute = to;
  showTime();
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
// The lake says what time it shows, whoever set it: the ring, the picture, a jump or the play button.
document.addEventListener("solvarv-time", (e) => {
  if ((e.target as Element).id !== "day") return;
  const t = (e as CustomEvent<DayTime>).detail;
  if (t.held && !t.playing) minute = t.minute;
  dayPlaying = t.playing;
  $("time-out").textContent = clockTime(t.minute);
  ring.draw();
  $("play-hours").ariaPressed = String(t.playing);
  $("play-hours").setAttribute("aria-label", t.playing ? "Stop the day" : "Play the day");
  writeLights();
  showNow();
});
$("play-hours").addEventListener("click", () => {
  const el = lake();
  if (!el) return;
  if (el.playing) return el.pause();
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
  showNow();
};
$("play-days").hidden = $("play-hours").hidden = still.matches;
$("play-days").addEventListener("click", () => {
  if (running) return stopDays();
  lake()?.pause();
  // Once round the year on show, from the day on show.
  const jan = newYear(), days = parseDay(`${yearOf(date) + 1}-01-01`) - jan, from = date - jan;
  climb(false);
  const start = performance.now();
  const run = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / 16_000);
    setDate(jan + (Math.round(from + t * days) % days));
    if (t < 1) running = requestAnimationFrame(run);
    else stopDays();
  };
  running = requestAnimationFrame(run);
  $("play-days").ariaPressed = "true";
  $("play-days").setAttribute("aria-label", "Stop the year");
  showNow();
});
// Today has the weather that is there now. Any other day keeps its made-up weather.
function showWeather(weather?: Weather | null) {
  lake()?.toggleAttribute("live", true);
  const w = weather === undefined ? lake()?.weather : weather;
  const text = $("now-text");
  if (!w) return void (text.textContent = "Now");
  // On a phone the word before it is left out, to leave room for the place.
  const roomy = Object.assign(document.createElement("span"), { className: "roomy", textContent: "Now: " });
  text.replaceChildren(roomy, `${Number.isFinite(w.temperature) ? `${Math.round(w.temperature)}°, ` : ""}${{ clear: w.cloud < 0.2 ? "clear" : "some clouds", cloudy: "cloudy", rain: "rain", snow: "snow" }[weatherWord(w)]}`);
}
/** While the lake shows this very moment, the top says what it is like out. Once anything was changed, one button brings it all back. */
let dayPlaying = false;
function showNow() {
  const atNow = minute === null && !dayPlaying && !running && date === today() && storm === null;
  $("now-text").hidden = !atNow;
  $("to-now").hidden = atNow;
}
$("to-now").addEventListener("click", () => {
  stopDays();
  const el = lake();
  if (el?.playing) el.pause();
  setDate(today());
  storm = null;
  showStorm();
  setTime(null);
  $("to-now").hidden = true;
  $("now-text").hidden = false;
  refreshCode();
});
document.addEventListener("solvarv-weather", (e) => {
  if ((e.target as Element).id !== "day") return;
  showWeather((e as CustomEvent<Weather>).detail);
  writeLights();
});
// The ring hands its picked day to the lake. The text and the slider go along.
year.addEventListener("solvarv-select", (e) => {
  if (running) return;
  const s = (e as CustomEvent<Selection>).detail;
  const picked = parseDay(s.date) + (s.days === 7 ? 3 : 0);
  date = picked;
  writeDay();
});

// ---- The northern lights ----

/** Each step of the storm scale in words: as it is, and as what the lights need. */
const SCALE = ["Calm", "Calm", "Calm", "Stirring", "Restless", "Small storm", "Storm", "Strong storm", "Severe storm", "Extreme"];
const TAKES = ["a little more stir", "a little more stir", "a little more stir", "a little more stir", "a restless night", "a small storm", "a storm", "a strong storm", "a severe storm", "the strongest storm"];
function showStorm() {
  lake()?.setAttribute("kp", storm ?? "live");
  sayStorm();
  showNow();
  refreshCode();
}
/** The storm NOAA measured last, once it has answered; the picture asks too, and the answer is kept for both. */
let liveKp: number | null = null;
stormNow().then((kp) => {
  liveKp = kp;
  sayStorm();
}, () => {});
/** The storm in a word over its arch, and for those who hear the page. */
function sayStorm() {
  const kp = storm === null ? sight?.kp ?? liveKp : Number(storm);
  if (kp === null || kp === undefined) return;
  const level = Math.round(kp);
  $("kp-out").textContent = SCALE[level]!;
  $("storm-say").classList.toggle("live", storm === null && liveKp !== null);
  $("storm-live").hidden = storm === null || liveKp === null;
  $("storm").setAttribute("aria-valuetext", `${SCALE[level]}, ${level} of 9${storm === null && liveKp !== null ? ", as measured now" : ""}`);
  orb.draw();
}
/** If the lights can be seen tonight, in a line under the date. */
function writeLights() {
  if (!sight) return;
  const { kp, needs, dark, above, facing } = sight;
  const { ever, from } = night();
  const lights = lat() < 0 ? "Southern lights" : "Northern lights";
  // The side they are on is only worth saying when it is not the expected one.
  const way = above ? " straight up" : facing === (lat() < 0 ? "south" : "north") ? "" : ` to the ${facing}`;
  // With the weather of today the picture hides them behind the clouds, so the words say so too.
  const cloud = lake()?.weather?.cloud ?? 0;
  const sky = cloud > 0.9 ? ", but the clouds hide them" : cloud > 0.6 ? ", in the gaps in the clouds" : ", where the sky is clear";
  $("kp-text").textContent = needs > 9 ? `No ${lights.toLowerCase()} here, in any storm`
    : kp < needs ? `No ${lights.toLowerCase()}: it takes ${TAKES[Math.min(9, Math.ceil(needs))]}`
    : !ever ? `${lights}, but the night is too light`
    : dark ? `${lights}${way}${sky}`
    : `${lights} after ${from === null ? "dark" : clockTime(from)}`;
}
document.addEventListener("solvarv-aurora", (e) => {
  if ((e.target as Element).id !== "day") return;
  sight = (e as CustomEvent<AuroraSight>).detail;
  sayStorm();
  writeLights();
});
/** For screenshots and checks: sets the date, the time and the storm as the controls do, and the controls follow. */
(window as unknown as { dockTest: object }).dockTest = {
  /** Days from 1 January. */
  setDate(day: number) {
    stopDays();
    setDate(january() + day);
  },
  /** As "13:00". */
  setTime(clock: string) {
    const [h, m] = clock.split(":").map(Number);
    setTime(h! * 60 + m!);
  },
  /** 0 to 9, or null for the one measured last. */
  setStorm(kp: number | null) {
    storm = kp === null ? null : String(kp);
    showStorm();
  },
};

$("storm-live").addEventListener("click", () => {
  storm = null;
  showStorm();
});

/** To the darkest minute of the night, where the lights show best. */
function toNight() {
  const { ever, darkest } = night();
  if (ever) setTime(darkest);
}

// The sliders are folded away until they are asked for.
function openDock(on: boolean) {
  $("lake").classList.toggle("open", on);
  $("adjust").setAttribute("aria-expanded", String(on));
}
$("adjust").addEventListener("click", () => openDock(!$("lake").classList.contains("open")));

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
    const live = date === today();
    const attributes: [string, string][] = [...where(), live ? ["live", ""] : ["date", isoDay(date)]];
    if (minute !== null) attributes.push(["time", clockTime(minute)]);
    else if (date === today()) attributes.push(["now", ""]);
    if (storm !== null) attributes.push(["kp", storm]);
    else if (!live) attributes.push(["kp", "live"]);
    return { tag: "solvarv-day", attributes, css: ["--solvarv-height: 100svh;", "--solvarv-radius: 0;"] };
  },
  moon: () => ({ tag: "solvarv-moon", attributes: [...where(), ...(moons === "year" ? [["view", "year"] as [string, string]] : [])], css: [moons === "year" ? "width: 100%;" : "width: 420px;"] }),
  earth: () => ({ tag: "solvarv-earth", attributes: [["awake", "7-23"]], css: ["width: min(100%, 640px);"], people: true }),
  kelp: () => rule("solvarv-year", SETS.kelp!.map(([k, v]) => `${k}: ${v};`)),
  print: () => rule("solvarv-year", SETS.print!.map(([k, v]) => `${k}: ${v};`)),
  install: () => (byHand ? "npm install solvarv\n\n// in your page\nimport \"solvarv\";" : PROMPT),
};
/** What to hand to the one that writes the code. The README comes with the package, so it is the one for the version that was installed. */
const PROMPT = `Add solvarv to this project. It is an npm package of web components that show time against the light outside: a year as a ring around the sun, a day over a lake, the moon, the Earth, and small lines for timestamps, daylight and weather. They can be seen at https://solvarv.xyz

1. Run npm install solvarv
2. Read node_modules/solvarv/README.md before you write anything. It has every tag, attribute, event and CSS property. Do not guess them.
3. Import "solvarv" once, where the page's scripts start. In React 19, import "solvarv/react" instead, for the types.
4. Ask me which component I want and where, unless I have said so. Give it my place with lat, lon and timezone.
5. Set the --solvarv-* colours so that it fits the page it is on.`;
let byHand = false;
const HOW: Tabs = { label: "How to add it", names: ["Prompt", "npm"], at: () => Number(byHand), pick: (i) => (byHand = i === 1) };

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
function ride(i: number, target?: HTMLElement, time = 620) {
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
  $<HTMLButtonElement>("lift-top").disabled = $<HTMLButtonElement>("lift-up").disabled = floor === 0;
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
// A push of the wheel or a key moves one floor. A wheel that keeps turning goes on, floor after floor. The browser's own snap is the fallback, for touch.
const paging = matchMedia("(min-width: 640px) and (min-height: 480px), (min-width: 960px)");
let riding = false;
let quiet: ReturnType<typeof setTimeout>;
/** Rides one floor up or down, and holds until the wheel has been still a moment, so one push is one floor. With `on`, the wheel is still turning after a ride, and the next one starts at once and goes faster. */
function page(by: number, on = false) {
  clearTimeout(quiet);
  quiet = setTimeout(() => (riding = false), 260);
  if (riding && !on) return;
  riding = true;
  const [glideTime, rideTime] = on ? [300, 340] : [560, 620];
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
    return glide(Math.abs(d) <= innerHeight + 4 ? to : scrollY + d / Math.ceil(Math.abs(d) / reach), glideTime);
  };
  if (by > 0 && scrollY < last - 2) return go(Math.min(...lands.filter((y) => y > scrollY + 2)));
  if (by < 0 && scrollY > start + 2) return go(Math.max(...lands.filter((y) => y < scrollY - 2)));
  // Back up into a floor of scenes, and it shows its last one, as if the scrolling went on backwards.
  const back = by < 0 ? [...(stops[floor - 1]?.querySelectorAll<HTMLElement>(".scene-mark") ?? [])].at(-1) : undefined;
  ride(floor + by, back, rideTime);
}
/** Moves within one floor, without changing it, in a set time. The browser's snap waits meanwhile, or it would pull back. */
function glide(y: number, lasts = 560) {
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
  const time = still.matches ? 0 : lasts;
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
let pushed = 0;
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
  if (!paging.matches || e.ctrlKey || e.defaultPrevented || document.querySelector("dialog[open]")) return;
  // Over the orb the wheel turns its parts, and between them it does nothing rather than leave the lake.
  if ((e.target as Element | null)?.closest?.(".dock-orb")) return e.preventDefault();
  if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
  if (scrollsItself(e.target, e.deltaY > 0)) return;
  e.preventDefault();
  if (Math.abs(e.deltaY) < 4) return;
  // A notch of a mouse wheel is as large as the one before it. The coast of a trackpad fades, so it is not taken for more turning.
  const push = e.deltaMode ? 100 : Math.abs(e.deltaY);
  const on = riding && !moving && push >= 50 && push >= pushed;
  pushed = push;
  page(Math.sign(e.deltaY), on);
}, { passive: false });
const KEYS: Record<string, number> = { PageDown: 1, PageUp: -1, ArrowDown: 1, ArrowUp: -1, " ": 1, Home: -99, End: 99 };
addEventListener("keydown", (e) => {
  const by = KEYS[e.key];
  if (!by || !paging.matches || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target as HTMLElement;
  // Keys typed into a field, or meant for a picture, stay there.
  if (t.closest("input, select, textarea, [contenteditable], dialog, [role='slider'], solvarv-year, solvarv-day, solvarv-moon, solvarv-earth, solvarv-aurora")) return;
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
  }
  ride(i, inside);
  history.replaceState(null, "", a.getAttribute("href"));
});
// The list of places shuts when one is picked, on a click outside it, and on Escape.
const scenes = $<HTMLDetailsElement>("places");
addEventListener("click", (e) => {
  const at = e.target as Element;
  if (scenes.open && (!scenes.contains(at) || at.closest("a"))) scenes.open = false;
});
scenes.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !scenes.open) return;
  scenes.open = false;
  scenes.querySelector("summary")!.focus();
});
$("lift-top").addEventListener("click", () => ride(0));
$("lift-up").addEventListener("click", () => ride(floor - 1));
$("lift-down").addEventListener("click", () => ride(floor + 1));
whereAmI();

// ---- Start ----

reset();
// A closer guess at the visitor's place may come a moment later, unless they have chosen one by then.
if (!chosen) void betterPlace(PLACES).then((better) => {
  if (!better || chosen) return;
  home = better;
  setPlace(better);
});
at(0);
$("play").hidden = still.matches;
codeSheets(CODE, { install: HOW });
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
        openDock(true);
      }
      showTime();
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
