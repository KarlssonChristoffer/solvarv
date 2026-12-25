// The year page: the ring with its settings, two rings in other colours, and a small one on paper.
import { SolvarvClock } from "../src/clock";
import { define } from "../src/element";
import { disturbs } from "../src/gl";
import { clockTime, duration, isoDay, parseDay, sunDay, wallClock, zoneOffset, type DayNumber, type Place } from "../src/sun";
import { SolvarvYear, type Selection } from "../src/year";
import { askFor } from "./asked";
import { $ as get, all, foldNotes, phone, still } from "./base";
import { codeSheets, refreshCode, rule } from "./code";
import { MINE, type Spot } from "./find";
import { paintSwatches, pickers } from "./picker";
import { followPlace } from "./place";
import { PLACES } from "./places";
import { sample as made } from "./sample";
import { holdSun } from "./sun";

define("solvarv-year", SolvarvYear);
define("solvarv-clock", SolvarvClock);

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

// Most of what this page asks for by name is a field.
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => get<T>(id);
const year = $<SolvarvYear>("year");
const part = $("year-part");
const where = followPlace(setPlace);

let place: Spot = where.at;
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
  year.lat = lat();
  year.lon = place.lon;
  year.timezone = place.zone;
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

  for (const b of all("[data-look]")) b.ariaPressed = String(b.dataset.look === look);
  for (const d of all("[data-about]")) d.hidden = d.dataset.about !== look;
  $("view-title").textContent = TITLES[look];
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
  $("lat").value = String(place.lat);
  fill();
  show();
}

function reset() {
  $("field").value = "0.3";
  $("dot").value = "1.4";
  $("light").checked = false;
  setInks();
  where.reset();
}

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

for (const id of ["lat", "field", "dot", "night", "dusk", "noon"]) $(id).addEventListener("input", show);
pickers();
for (const b of all("[data-look]")) b.addEventListener("click", () => {
  look = b.dataset.look as typeof look;
  at(step);
  show();
});
$("light").addEventListener("change", () => { setInks(); show(); ground(); });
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

// On a phone Play joins the view's buttons under the ring, the way to the picked day comes under them, and the settings slide up from the bottom.
const panel = $<HTMLElement>("year-more");
const playRow = $("play").parentElement!;
const codeRow = $("open-table").parentElement!;
const says = document.querySelector<HTMLElement>(".lead p")!;
const lead = says.parentElement!;
function arrange() {
  if (phone.matches) {
    $("view-row").append($("play"));
    $("view-row").after($("to-day"));
    document.querySelector(".hero h1")!.after(says);
    panel.before($("pane-read"));
    panel.append($("open-table"));
    panel.popover = "auto";
    openPane(pane === "read" ? "style" : pane, false);
  } else {
    panel.removeAttribute("popover");
    playRow.prepend($("play"));
    part.querySelector(".stage")!.append($("to-day"));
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

// A day that is picked on the ring can be seen on the day page.
year.addEventListener("solvarv-select", (e) => {
  const picked = (e as CustomEvent<Selection>).detail, link = $<HTMLAnchorElement>("to-day");
  // A week is seen by the day in the middle of it.
  const day = parseDay(picked.date) + (picked.days === 7 ? 3 : 0);
  link.href = `../day/${askFor(day)}`;
  link.textContent = `See ${new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" }).format(day * 86_400_000)} over the lake`;
  link.hidden = false;
});

/** Phones paint the strips around the page in the colour of the part on show, and the bar at the bottom follows it too. */
function ground() {
  const on = all("main > section, .set").filter((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top <= innerHeight / 2 && bottom > innerHeight / 2;
  }).at(-1);
  const light = !!on?.matches(".paper, .light, [data-set='print']");
  document.documentElement.classList.toggle("on-paper", light);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = light ? "#f7f8fa" : "#07080f";
}
let looking = 0;
for (const type of ["scroll", "resize"]) addEventListener(type, () => {
  cancelAnimationFrame(looking);
  looking = requestAnimationFrame(ground);
}, { passive: true });

// ---- Colours ----

for (const box of all("[data-set]")) for (const [k, v] of SETS[box.dataset.set!]!) box.style.setProperty(k, v);

// ---- Code ----

codeSheets({
  year: () => {
    const attributes: [string, string][] = [["lat", String(lat())], ["lon", String(place.lon)], ["timezone", place.zone]];
    if (look !== "orbit") attributes.push(["view", look]);
    if ($("field").value !== "0.3") attributes.push(["field", $("field").value]);
    if (look !== "cells" && $("dot").value !== "1.4") attributes.push(["dot", $("dot").value]);
    if (!own) attributes.push(["unit", "commit|commits"]);
    return { tag: "solvarv-year", attributes, moments: true, css: [`color-scheme: ${theme()};`, ...changedInks().map((k) => `${INK_NAMES[k]}: ${$(k).value};`)] };
  },
  kelp: () => rule("solvarv-year", SETS.kelp!.map(([k, v]) => `${k}: ${v};`)),
  print: () => rule("solvarv-year", SETS.print!.map(([k, v]) => `${k}: ${v};`)),
});

// ---- Start ----

reset();
at(0);
$("play").hidden = still.matches;
foldNotes();
ground();

// The small ones further down are made when they are nearly in sight, or before that in moments when the page has
// nothing to do and no one is using it, so that neither the start nor the scrolling waits for them.
function build(target: Element) {
  near.unobserve(target);
  const template = target.querySelector("template");
  if (!template) return;
  template.replaceWith(template.content);
  for (const el of target.querySelectorAll<SolvarvYear>("[data-sample]")) {
    el.moments = sample(today(), PLACES[0]!.zone);
    el.setAttribute("from", isoDay(today() - 364));
    el.setAttribute("to", isoDay(today()));
  }
}
const near = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) if (isIntersecting) build(target);
}, { rootMargin: "70% 0px" });
all(".later").forEach((slot) => near.observe(slot));
// A screen with many frames a second leaves only 2 to 4 ms of each, so little is asked for.
let busy = 0;
for (const type of ["scroll", "pointerdown", "keydown", "wheel", "touchmove"]) addEventListener(type, () => { busy = performance.now(); }, { passive: true, capture: true });
const spare = (run: (deadline: IdleDeadline) => void) => ("requestIdleCallback" in window
  ? requestIdleCallback(run, { timeout: 1000 })
  : setTimeout(() => run({ didTimeout: false, timeRemaining: () => 10 } as IdleDeadline), 100));
function ahead(deadline: IdleDeadline) {
  const waiting = all(".later").filter((slot) => slot.querySelector("template"));
  if (!waiting.length) return;
  if (!deadline.didTimeout && deadline.timeRemaining() > 1 && !disturbs() && performance.now() - busy > 400) {
    const away = (el: Element) => { const box = el.getBoundingClientRect(); return Math.abs(box.top + box.height / 2 - innerHeight / 2); };
    build(waiting.reduce((a, b) => (away(b) < away(a) ? b : a)));
  }
  setTimeout(() => spare(ahead), 100);
}
addEventListener("load", () => setTimeout(() => spare(ahead), 500), { once: true });
