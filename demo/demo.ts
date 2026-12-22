import "@fontsource-variable/familjen-grotesk";
import {
  clockTime, duration, isoDay, parseDay, sunDay, wallClock, zoneOffset,
  type DayNumber, type Place, type Selection, type SolvarvDay, type SolvarvEarth, type SolvarvMoon, type SolvarvYear,
} from "../src/index";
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
import { lakeControls, type Lake } from "./lake";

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

const phone = matchMedia("(max-width: 639px), (max-width: 959px) and (orientation: portrait)");
// The picture stays while the text goes by, and shows what the text is about. A phone has the view's buttons right under the ring, so there it shows what was chosen.
const steps = all(".step");
function at(index: number) {
  step = index;
  const view = (phone.matches ? undefined : (steps[index]!.dataset.view as typeof look | undefined)) ?? look;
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
$("light").addEventListener("change", () => { setInks(); show(); requestAnimationFrame(whereAmI); });
$("reset").addEventListener("click", () => { look = "orbit"; at(step); reset(); });
$("play").addEventListener("click", () => year.play(9000));
$("open-table").addEventListener("click", () => {
  $<HTMLDialogElement>("year-table").showModal();
  table();
});
// The button for the table is in the settings, which shut when it opens, so their button takes the place back.
$("year-table").addEventListener("close", () => {
  if (phone.matches) document.querySelector<HTMLElement>(".panel-open")!.focus();
});

// About, Customize and Your dates share one place beside the ring.
const tabs = all('[role="tab"]');
let pane = "read";
function openPane(name: string, keep = true) {
  if (keep) pane = name;
  for (const t of tabs) {
    const on = t.dataset.pane === name;
    t.ariaSelected = String(on);
    t.tabIndex = on ? 0 : -1;
  }
  // On a phone the words about the view stay on the page, and the other two are in the panel.
  for (const p of all(".pane[data-pane]")) p.hidden = p.dataset.pane !== name && !(phone.matches && p.dataset.pane === "read");
}
for (const t of tabs) {
  t.addEventListener("click", () => openPane(t.dataset.pane!));
  t.addEventListener("keydown", (e) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    const shown = tabs.filter((x) => x.checkVisibility());
    const next = shown[(shown.indexOf(t) + by + shown.length) % shown.length]!;
    openPane(next.dataset.pane!);
    next.focus();
  });
}
holdSun(year);

// On a phone Play joins the view's buttons under the ring, and the settings slide up from the bottom.
const panel = $<HTMLElement>("year-more");
const playRow = $("play").parentElement!;
const codeRow = $("open-table").parentElement!;
const says = document.querySelector<HTMLElement>(".lead p")!;
const lead = says.parentElement!;
function arrange() {
  if (phone.matches) {
    $("view-row").append($("play"));
    document.querySelector(".hero h1")!.after(says);
    panel.before($("pane-read"));
    panel.append($("open-table"));
    panel.popover = "auto";
    openPane(pane === "read" ? "style" : pane, false);
  } else {
    panel.removeAttribute("popover");
    playRow.prepend($("play"));
    lead.prepend(says);
    $("pane-style").before($("pane-read"));
    codeRow.append($("open-table"));
    openPane(pane);
  }
}
phone.addEventListener("change", () => { arrange(); at(step); show(); });
arrange();
// The ring goes to the top of the screen as the panel comes up, so what is changed can be seen.
panel.addEventListener("toggle", (e) => {
  if ((e as ToggleEvent).newState === "open") part.querySelector(".stage")!.scrollIntoView({ behavior: still.matches ? "instant" : "smooth" });
});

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

/** The controls of the lake, once its picture has been made. */
let lakeSet: Lake | null = null;
/** A day picked on the ring before the lake was made. */
let early: DayNumber | null = null;
/** If the menu asked for the northern lights before the lake was made. */
let wantLights = location.hash === "#aurora-part";
const dayDate = () => lakeSet?.date ?? early ?? today();
function writeDay() {
  lakeSet?.placed();
}
const tall = matchMedia("(max-aspect-ratio: 1)");
/** On a tall screen the date is in the sun's way, so there it stays lower. */
const fitLake = () => lake()?.setAttribute("ceiling", tall.matches ? "0.7" : "0.86");
tall.addEventListener("change", fitLake);
// The ring gives a day that is picked on it to the lake by itself, once there is one. It tells of its
// day also when only the sun's times on it are others, as at another place, so that is no new date.
year.addEventListener("solvarv-select", (e) => {
  const s = (e as CustomEvent<Selection>).detail;
  if (!lakeSet) early = parseDay(s.date) + (s.days === 7 ? 3 : 0);
});
/** To where the northern lights show. */
function toNight() {
  if (lakeSet) lakeSet.lights();
  else wantLights = true;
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
$("find-moon").addEventListener("click", () => {
  // On a phone the button waits behind More, which shuts again so the Earth has its size for the search.
  const more = phone.matches ? document.querySelector<HTMLElement>('.scene[data-scene="0"].unfolded .fold-toggle') : null;
  more?.click();
  // The button that was pressed is folded away with the rest, so More takes the focus.
  more?.focus({ preventScroll: true });
  flight.find();
});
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
    const date = dayDate(), minute = lakeSet?.minute ?? null, storm = lakeSet?.storm ?? null;
    const live = date === today();
    const attributes: [string, string][] = [...where(), live ? ["live", ""] : ["date", isoDay(date)]];
    if (minute !== null) attributes.push(["time", clockTime(minute)]);
    else if (live) attributes.push(["now", ""]);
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
  // The bar at the bottom of a phone lights the place on show. The last floors have none of their own.
  const tab = ["year", "year", "day", "space"][i];
  for (const a of all(".tabbar a")) {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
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
  if (!paging.matches || phone.matches || e.ctrlKey || e.defaultPrevented || document.querySelector("dialog[open]")) return;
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
  if (!by || !paging.matches || phone.matches || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target as HTMLElement;
  // Keys typed into a field, or meant for a picture, stay there.
  if (t.closest("input, select, textarea, [contenteditable], dialog, [role='slider'], .word, solvarv-month, solvarv-year, solvarv-day, solvarv-moon, solvarv-earth, solvarv-aurora")) return;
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
    const earth = target.querySelector<SolvarvEarth>("#earth");
    if (earth) earth.people = AROUND.map(({ name, lat, lon, zone }) => ({ name, lat, lon, timezone: zone }));
    const day = target.querySelector<SolvarvDay>("#day");
    if (day) {
      show();
      fitLake();
      if (early !== null) day.date = isoDay(early);
      lakeSet = lakeControls(day, { place: here, name: () => place.name, changed: refreshCode });
      // The ring hands its day over now, and not at the next change of place, when another may have been chosen here.
      year.refresh();
      if (wantLights) lakeSet.lights();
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
