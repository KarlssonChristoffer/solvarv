import "@fontsource-variable/familjen-grotesk";
import { altitudes, clockTime, duration, isoDay, summerTime, sunDay, wallClock, type AuroraSight, type DayTime, type Place } from "../../src/index";
import type { SolvarvDay } from "../../src/day";

// The headline is the control. The page reads as a sentence, "December 19, 14:01 in Stockholm", and
// the month, the day and the place are words that can be pressed: each opens the smallest list that
// does the job, right under its line. Two arrows step a day at a time and keep going while held.
// The time of day is still changed by holding the sun in the picture. Nothing is drawn on a canvas.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const parts = (d: number) => {
  const t = new Date(d * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), n: t.getUTCDate(), w: t.getUTCDay() };
};
/** The day number of a date. A day past the end of the month counts on into the next, so day 0 is the last of the month before. */
const dayOf = (y: number, m: number, n: number) => Date.UTC(y, m, n) / 86_400_000;
const daysIn = (y: number, m: number) => parts(dayOf(y, m + 1, 0)).n;

const PLACES: Record<string, Place> = {
  Stockholm: { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" },
  Kiruna: { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" },
  Singapore: { lat: 1.35, lon: 103.82, timeZone: "Asia/Singapore" },
};
let placeName = "Stockholm";
let place = PLACES[placeName]!;
const el = $<SolvarvDay>("day");
const lake = $("lake");
const today = () => wallClock(Date.now(), place.timeZone);
let day = today().day;
/** If the time or the date was moved off now. */
let moved = false;

// ---- What the sun does on a day, worked out once a day and place. ----
type Known = { curve: Float32Array; ahead: number; daylight: number; rise: number | null; set: number | null };
const known = new Map<string, Known>();
function info(d: number): Known {
  const key = `${place.lat},${d}`;
  let got = known.get(key);
  if (!got) {
    const steady = { ...place, steady: true };
    const curve = altitudes(d, steady, 288);
    const sun = sunDay(d, steady, curve);
    got = { curve, ahead: summerTime(d, place.timeZone), daylight: sun.daylight, rise: sun.sunrise, set: sun.sunset };
    if (known.size > 1500) known.clear();
    known.set(key, got);
  }
  return got;
}
const sunSay = (d: number) => {
  const { daylight } = info(d);
  return daylight === 0 ? "The sun does not rise" : daylight >= 1439 ? "The sun does not set" : `${duration(daylight)} of sun`;
};

/** The sun has to be this far under the horizon, in degrees, before the picture shows northern lights. */
const DARK = -8;
/** A dark minute on a date, as on the wall: the first deep dark one of the evening, else the darkest
 *  of the day. Null on a date whose night never gets the sun `under` degrees below the horizon:
 *  by default just dark enough for northern lights to show at all. */
function darkOn(d: number, under = DARK): number | null {
  const { curve, ahead } = info(d);
  const last = Math.min(curve.length - 1, Math.floor((1435 - ahead) / 5));
  let low = 0;
  for (let i = 1; i <= last; i++) if (curve[i]! < curve[low]!) low = i;
  if (curve[low]! > under) return null;
  for (let i = 144; i <= last; i++) if (curve[i]! <= -14) return i * 5 + ahead;
  return low * 5 + ahead;
}

function setDay(d: number) {
  day = d;
  el.date = isoDay(d);
  say();
}
/** Writes the date into the sentence: the month and the day are its two words that can be pressed. */
function say() {
  const p = parts(day);
  $("w-month").textContent = MONTHS[p.m]!;
  $("w-month").setAttribute("aria-label", `Month: ${MONTHS[p.m]}`);
  $("w-day").textContent = String(p.n);
  $("w-day").setAttribute("aria-label", `Day of the month: ${p.n}`);
  // The year is only said when it is not this one.
  $("w-year").textContent = p.y === parts(today().day).y ? "" : String(p.y);
  $("sun").textContent = sunSay(day);
  $("b-now").hidden = !moved;
  if (open === "month" || open === "day") fill();
}
/** Writes the time into the sentence, as it runs. */
function sayTime() {
  const text = el.minute === null ? "" : clockTime(sunPace ? wrap(Math.round(sunAt)) : el.minute);
  const out = $("w-time");
  if (out.textContent !== text) out.textContent = text;
}

// ---- The picture is touched or playing by itself: then the controls follow it. ----
let touched = false;
el.addEventListener("pointerdown", () => {
  stopAll();
  touched = true;
  moved = true;
  $("sun-hold").classList.add("held");
  document.body.classList.add("sun-used");
});
addEventListener("pointerup", () => {
  if (!touched) return;
  touched = false;
  $("sun-hold").classList.remove("held");
  say();
});
el.addEventListener("keydown", () => { moved = true; });

// ---- The date moves a day at a time or glides, so the headline rolls through the days in between. ----
/** The date while it glides or plays, in days and parts of days. */
let yearAt = day;
let yearRoll = 0;
function putYear(to: number) {
  yearAt = to;
  moved = true;
  const d = Math.round(to);
  if (d !== day) setDay(d);
}
function glideYear(to: number, done?: () => void) {
  cancelAnimationFrame(yearRoll);
  const from = yearAt, start = performance.now(), long = still() ? 0 : clamp(Math.abs(to - from) * 9, 160, 1400);
  const step = (now: number) => {
    const t = long ? Math.min(1, (now - start) / long) : 1;
    putYear(from + (to - from) * (1 - Math.pow(1 - t, 3)));
    if (t < 1) yearRoll = requestAnimationFrame(step);
    else {
      say();
      done?.();
    }
  };
  yearRoll = requestAnimationFrame(step);
}
/** Takes the date to a day that was picked. */
function goTo(d: number) {
  stopAll();
  moved = true;
  if (d === day) return say();
  glideYear(d);
}
/** One day back or on, at once. */
function stepDay(by: number) {
  putYear(day + by);
  say();
}
/** The same day of the month a month back or on, or the last day of a shorter month. */
function stepMonth(by: number) {
  const p = parts(day), to = parts(dayOf(p.y, p.m + by, 1));
  goTo(dayOf(to.y, to.m, Math.min(p.n, daysIn(to.y, to.m))));
}

// ---- The arrows by the date: a press is one day, and a hold keeps going, faster the longer it lasts. ----
for (const [id, by] of [["s-back", -1], ["s-on", 1]] as const) {
  const b = $(id);
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const run = (wait: number) => {
    stepDay(by);
    timer = window.setTimeout(run, wait, Math.max(40, wait * 0.88));
  };
  b.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    stop();
    stopAll();
    closePick();
    stepDay(by);
    timer = window.setTimeout(run, 420, 150);
    try { b.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) b.addEventListener(type, stop);
  addEventListener("blur", stop);
  // A long press by finger must not bring up the menu for the arrow.
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  // The keyboard presses with a click that no pointer made.
  b.addEventListener("click", (e) => {
    if (e.detail) return;
    stopAll();
    stepDay(by);
  });
}
// With a word of the date in focus, the arrow keys step it.
$("w-day").addEventListener("keydown", (e) => {
  const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (by === undefined || open) return;
  e.preventDefault();
  stopAll();
  stepDay(by);
});
$("w-month").addEventListener("keydown", (e) => {
  const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (by === undefined || open) return;
  e.preventDefault();
  stepMonth(by);
});

// ---- A pressed word opens its list right under its own line, and a choice closes it again. ----
type Pick = "month" | "day" | "place" | "storm";
const WORDS: Record<Pick, string> = { month: "w-month", day: "w-day", place: "w-place", storm: "w-storm" };
const pick = $("pick");
let open: Pick | null = null;
/** How strong the storm is set, and the word the sentence has for it. */
const STORMS: Record<string, string> = { live: "as measured now", "1": "calm", "4": "active", "7": "strong" };
let storm = "live";

function closePick(back = false) {
  if (!open) return;
  const word = $(WORDS[open]);
  word.setAttribute("aria-expanded", "false");
  open = null;
  pick.hidden = true;
  pick.replaceChildren();
  if (back) word.focus({ preventScroll: true });
}
function openPick(kind: Pick, byKeys: boolean) {
  closePick();
  stopAll();
  open = kind;
  const word = $(WORDS[kind]);
  word.setAttribute("aria-expanded", "true");
  word.closest(".line")!.after(pick);
  fill();
  pick.hidden = false;
  if (byKeys) pick.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
}
/** One choice in the open list. */
function choice(label: string, on: boolean, act: () => void, name?: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.setAttribute("aria-pressed", String(on));
  if (name) b.setAttribute("aria-label", name);
  b.addEventListener("click", () => {
    closePick(true);
    act();
  });
  return b;
}
function fill() {
  if (!open) return;
  const p = parts(day), all: HTMLElement[] = [];
  pick.className = `pick ${open}s`;
  if (open === "month") {
    // The twelve months of the year on show. The day of the month stays, or is the last of a shorter month.
    for (let m = 0; m < 12; m++) all.push(choice(MONTHS[m]!, m === p.m, () => goTo(dayOf(p.y, m, Math.min(p.n, daysIn(p.y, m))))));
  } else if (open === "day") {
    // The days of the month as on a calendar, the week starting on Monday.
    for (const name of WEEK) {
      const head = document.createElement("span");
      head.textContent = name;
      head.setAttribute("aria-hidden", "true");
      all.push(head);
    }
    const first = dayOf(p.y, p.m, 1);
    for (let i = (parts(first).w + 6) % 7; i > 0; i--) all.push(document.createElement("span"));
    for (let n = 1; n <= daysIn(p.y, p.m); n++) all.push(choice(String(n), n === p.n, () => goTo(first + n - 1), `${MONTHS[p.m]} ${n}`));
  } else if (open === "place") {
    for (const name of Object.keys(PLACES)) all.push(choice(name, name === placeName, () => setPlace(name)));
  } else {
    for (const [kp, word] of Object.entries(STORMS).sort(([a], [b]) => (a === "live" ? -1 : b === "live" ? 1 : Number(a) - Number(b)))) {
      all.push(choice(word[0]!.toUpperCase() + word.slice(1), kp === storm, () => chooseStorm(kp)));
    }
  }
  pick.replaceChildren(...all);
}
for (const kind of Object.keys(WORDS) as Pick[]) {
  $(WORDS[kind]).addEventListener("click", (e) => {
    if (open === kind) closePick();
    else openPick(kind, !e.detail);
  });
}
// A press anywhere else, or Escape, closes the list.
document.addEventListener("pointerdown", (e) => {
  const on = e.target as Element | null;
  if (open && !on?.closest?.(".pick, .word")) closePick();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && open) closePick(true);
});

/** The ring round the sun in the picture, so it is plain that the sun is what is held. The picture's own pull does the rest. */
function placeSun() {
  const spot = el.sunSpot, hold = $("sun-hold");
  hold.style.opacity = spot ? "1" : "0";
  if (!spot) return;
  const box = lake.getBoundingClientRect(), down = spot.altitude < -0.833;
  hold.style.transform = `translate(${(clamp(spot.x, 0.06, 0.94) * box.width).toFixed(1)}px, ${((down ? 0.64 : spot.y) * box.height).toFixed(1)}px)`;
  hold.classList.toggle("down", down);
  const text = el.minute === null ? "" : clockTime(sunPace ? wrap(Math.round(sunAt)) : el.minute);
  const out = $("sun-time");
  if (out.dataset.said !== `${text}${down}`) {
    out.dataset.said = `${text}${down}`;
    out.textContent = text;
    if (down) out.insertAdjacentHTML("beforeend", " <small>sun is down</small>");
  }
}

// ---- The sun is a handle. Take hold of it and pull to one side: the time runs that way, faster the
// further it is pulled, and goes on for as long as it is held, past midnight into the next day. The
// arrows beside it do the same at a steady pace, and a short press on one is a quarter of an hour. ----
/** How fast the time runs by the sun's handle, in minutes a second. Zero when it is let go. */
let sunPace = 0;
let sunLast = 0;
/** The time the handle has run to, in minutes on the wall, which may pass midnight either way. */
let sunAt = 0;
function runSun() {
  const now = performance.now(), dt = Math.min(0.1, (now - sunLast) / 1000);
  sunLast = now;
  if (!sunPace || el.minute === null) return;
  sunAt += sunPace * dt;
  if (sunAt >= 1440 || sunAt < 0) {
    const by = sunAt < 0 ? -1 : 1;
    sunAt -= by * 1440;
    yearAt = day + by;
    setDay(day + by);
  }
  el.hold(sunAt, true);
}
{
  const hold = $("sun-hold"), knob = hold.querySelector("b")!;
  /** From 6 points out the time starts to run: a day in a quarter of a minute at 40, in 3 seconds at the most. */
  const pace = (dx: number) => Math.sign(dx) * clamp((Math.abs(dx) - 6) * 3, 0, 480);
  let grip: { id: number; x: number; steady: number; at: number } | null = null;
  const take = (e: PointerEvent, steady: number) => {
    if (e.button || el.minute === null) return;
    e.preventDefault();
    stopAll();
    el.hold();
    moved = true;
    sunAt = el.minute;
    sunPace = steady;
    grip = { id: e.pointerId, x: e.clientX, steady, at: performance.now() };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
    hold.classList.add("held");
    document.body.classList.add("sun-used");
  };
  const drop = (e: PointerEvent) => {
    if (!grip || e.pointerId !== grip.id) return;
    // A short press on an arrow is one step of a quarter of an hour.
    if (grip.steady && performance.now() - grip.at < 220) sunAt = Math.round(sunAt / 15) * 15 + Math.sign(grip.steady) * 15;
    grip = null;
    sunPace = 0;
    hold.classList.remove("held");
    hold.style.removeProperty("--pull");
    el.hold(wrap(sunAt));
    say();
  };
  knob.addEventListener("pointerdown", (e) => take(e, 0));
  knob.addEventListener("pointermove", (e) => {
    if (!grip || e.pointerId !== grip.id || grip.steady) return;
    const dx = e.clientX - grip.x;
    sunPace = pace(dx);
    // The ring leans the way it is pulled, so the hand can see what it is doing.
    hold.style.setProperty("--pull", `${(Math.sign(dx) * Math.min(22, Math.abs(dx) * 0.3)).toFixed(1)}px`);
  });
  const [back, on] = [...hold.querySelectorAll("i")] as HTMLElement[];
  back!.addEventListener("pointerdown", (e) => take(e, -110));
  on!.addEventListener("pointerdown", (e) => take(e, 110));
  for (const part of [knob, back!, on!]) for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) part.addEventListener(type, drop as EventListener);
}

// ---- Playing, and the way back to now. ----
let yearPlay = 0;
function playYear() {
  let last = performance.now();
  const step = (now: number) => {
    const by = ((now - last) / 1000) * 24;
    last = now;
    putYear(yearAt + by);
    yearPlay = requestAnimationFrame(step);
  };
  yearPlay = requestAnimationFrame(step);
  pressed();
}
/** Whatever runs by itself stops where it is. */
function stopAll() {
  cancelAnimationFrame(yearRoll);
  if (yearPlay) {
    cancelAnimationFrame(yearPlay);
    yearPlay = 0;
    putYear(Math.round(yearAt));
  }
  if (el.playing) el.pause();
  yearAt = day;
  $("lights-note").textContent = "";
  pressed();
}
function pressed() {
  $("b-day").setAttribute("aria-pressed", String(el.playing));
  $("b-year").setAttribute("aria-pressed", String(yearPlay > 0));
}
function playDay() {
  moved = true;
  el.play(14, 1);
  say();
}
$("b-day").addEventListener("click", () => {
  const on = el.playing;
  stopAll();
  if (!on) playDay();
});
$("b-year").addEventListener("click", () => {
  const on = yearPlay > 0;
  stopAll();
  if (!on) playYear();
});
function toNow() {
  stopAll();
  closePick();
  const now = today();
  setDay(now.day);
  el.hold(now.minute);
  moved = false;
  yearAt = day;
  say();
}
$("b-now").addEventListener("click", toNow);
document.addEventListener("solvarv-time", (e) => {
  if ((e as CustomEvent<DayTime>).detail) pressed();
});

// ---- The northern lights, in words: a sentence says what is seen and why, the storm is one word of
// it that can be changed, and one button goes to where they show. ----
function lights(sight: AuroraSight) {
  $("lights-say").textContent = sight.seen
    ? `Northern lights ${sight.above ? "right above" : `to the ${sight.facing}`}.`
    : sight.needs > 9 ? `Too far from the pole for northern lights.`
    : !sight.dark ? "No northern lights now: the sky is too light."
    : "No northern lights now: they need more solar activity.";
  // The strongest storm to choose is 7, so the button is only there where that is enough.
  $("lights-go").hidden = sight.seen || sight.needs > 7;
  $("storm-say").hidden = sight.needs > 9;
}
function setStorm(kp: string) {
  storm = kp;
  el.kp = kp;
  $("w-storm").textContent = STORMS[kp]!;
  lights(el.sight);
}
/** Takes the time, and the date if it has to, to the nearest sky dark enough for northern lights,
 *  in plain sight: the headline rolls through the days to a dark month, and then the time runs
 *  to the night. Returns the sentences that say what was done. */
function toDark(): string {
  let to: { d: number; m: number } | null = null;
  for (let k = 0; k <= 190 && !to; k++) {
    for (const d of k ? [day + k, day - k] : [day]) {
      // A night where they show well, not one that is only just dark enough.
      const m = darkOn(d, DARK - 4);
      if (m !== null && !to) to = { d, m };
    }
  }
  if (!to) return "";
  const { d, m } = to, from = parts(day), p = parts(d);
  stopAll();
  moved = true;
  const down = () => {
    el.hold(m);
    say();
  };
  if (d === day) down();
  else {
    yearAt = day;
    glideYear(d, down);
  }
  return d === day
    ? `Northern lights need a dark sky, so the time moved to ${clockTime(m)}.`
    : `The nights around ${MONTHS[from.m]} ${from.n} are too light for northern lights, so the date moved to ${MONTHS[p.m]} ${p.n} and the time to ${clockTime(m)}.`;
}
/** Whatever stands in the way of the northern lights is put right, and the line under says what was done. */
function showLights() {
  closePick();
  const said: string[] = [];
  const { kp, needs } = el.sight;
  if (kp < needs) {
    const to = needs <= 4 ? "4" : "7";
    setStorm(to);
    said.push(`They also need solar activity, so it was set to ${STORMS[to]}.`);
  }
  if (!el.sight.dark) said.unshift(toDark());
  $("lights-note").textContent = said.join(" ");
}
$("lights-go").addEventListener("click", showLights);
document.addEventListener("solvarv-aurora", (e) => lights((e as CustomEvent<AuroraSight>).detail));
function chooseStorm(kp: string) {
  stopAll();
  setStorm(kp);
  // Asking for a storm is asking to see the lights: if the sky is too light for them, it goes dark.
  const sight = el.sight;
  if (Number(kp) >= 4 && !sight.dark && sight.needs <= 9) $("lights-note").textContent = toDark();
}

// ---- The place, the last word of the sentence. ----
function setPlace(name: string) {
  stopAll();
  placeName = name;
  place = PLACES[name]!;
  $("w-place").textContent = name;
  el.setAttribute("lat", String(place.lat));
  el.setAttribute("lon", String(place.lon));
  el.setAttribute("timezone", place.timeZone);
  say();
  lights(el.sight);
}

function frame() {
  placeSun();
  runSun();
  sayTime();
  requestAnimationFrame(frame);
}
setDay(day);
lights(el.sight);
requestAnimationFrame(frame);
