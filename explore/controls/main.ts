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

/** A minute of a day's curve as the clock on the wall has it. */
const wall = (k: Known, minute: number) => wrap(Math.round(minute + k.ahead));
/** Where on a day's curve the sun stands highest, or lowest, as a minute of the curve. */
function turnOf(curve: Float32Array, high: boolean) {
  let at = 0;
  for (let i = 1; i < curve.length; i++) if (high ? curve[i]! > curve[at]! : curve[i]! < curve[at]!) at = i;
  return at * 5;
}
/** The longest and the shortest day of a year at the place. Over a whole day the sine of the sun's
 *  height adds up to the most on the day the sun's path lies furthest to the place's own side of the
 *  sky, which is its longest day, and to the least on its shortest. That sum is even from day to day,
 *  so it also picks the middle of the weeks when the sun does not set, or does not rise, at all. */
const turns = new Map<string, { long: number; short: number }>();
function turnsOf(y: number) {
  const key = `${place.lat},${place.lon},${y}`;
  let got = turns.get(key);
  if (!got) {
    const jan = dayOf(y, 0, 1), end = dayOf(y + 1, 0, 1);
    let most = jan, least = jan, hi = -Infinity, lo = Infinity;
    for (let d = jan; d < end; d++) {
      const { curve } = info(d);
      let sum = 0;
      for (let i = 0; i < curve.length - 1; i++) sum += Math.sin((curve[i]! * Math.PI) / 180);
      if (sum > hi) [hi, most] = [sum, d];
      if (sum < lo) [lo, least] = [sum, d];
    }
    got = place.lat >= 0 ? { long: most, short: least } : { long: least, short: most };
    turns.set(key, got);
  }
  return got;
}
const named = (d: number) => `${MONTHS[parts(d).m]} ${parts(d).n}`;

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
  if (open === "month" || open === "day") fill();
  mark();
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
/** The date glides to a day. `slow` is for a trip the visitor did not steer, so it can be followed. */
function glideYear(to: number, done?: () => void, slow = false) {
  cancelAnimationFrame(yearRoll);
  const from = yearAt, start = performance.now(), far = Math.abs(to - from);
  const long = still() ? 0 : slow ? clamp(far * 22, 700, 2600) : clamp(far * 9, 160, 1400);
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
const STORMS: Record<string, string> = { live: "as measured now", "1": "calm", "4": "active", "7": "strong", "9": "very strong" };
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
  // On a trip the date stands by the sun too, so the eye that follows the sun sees both change.
  const more = hold.classList.contains("led") ? named(day) : down ? "sun is down" : "";
  const out = $("sun-time");
  if (out.dataset.said !== `${text}${more}`) {
    out.dataset.said = `${text}${more}`;
    out.textContent = text;
    if (more) {
      const small = document.createElement("small");
      small.textContent = ` ${more}`;
      out.append(small);
    }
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
/** The time is taken to a minute of the day on show at a pace the eye can follow. */
let sweep = 0;
let ledOff = 0;
function sweepTo(m: number, done: () => void) {
  cancelAnimationFrame(sweep);
  const from = el.minute ?? m, start = performance.now(), long = still() ? 0 : clamp(Math.abs(m - from) * 4, 700, 2400);
  const step = (now: number) => {
    const t = long ? Math.min(1, (now - start) / long) : 1;
    if (t < 1) {
      el.hold(from + (m - from) * t * t * (3 - 2 * t), true);
      sweep = requestAnimationFrame(step);
    } else {
      sweep = 0;
      el.hold(m);
      done();
    }
  };
  sweep = requestAnimationFrame(step);
}
/** Goes to a date and a time in plain sight, one after the other: first the date runs, and the sun's
 *  path rises or sinks day by day, then the hours run. All the while the date stands by the sun.
 *  With `stay` the hour is left as it is. */
function travel(d: number, m: number, done?: () => void, stay = false) {
  stopAll();
  moved = true;
  const hold = $("sun-hold");
  hold.classList.add("led");
  const arrived = () => {
    ledOff = window.setTimeout(() => hold.classList.remove("led"), 1800);
    say();
    done?.();
  };
  const hours = () => (stay ? arrived() : sweepTo(m, arrived));
  if (d === day) hours();
  else {
    yearAt = day;
    glideYear(d, hours, true);
  }
}
/** Whatever runs by itself stops where it is. */
function stopAll() {
  cancelAnimationFrame(yearRoll);
  cancelAnimationFrame(sweep);
  sweep = 0;
  clearTimeout(ledOff);
  $("sun-hold").classList.remove("led");
  if (el.playing) el.pause();
  yearAt = day;
  $("lights-note").textContent = "";
  pressed();
}
function pressed() {
  $("b-day").setAttribute("aria-pressed", String(el.playing));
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

// ---- Places to go. One press on a name goes there in plain sight, and a sentence says what is on show. ----
const row = $("row");
/** The pressed one of the row is what the picture shows: now, the northern lights, or the date of the
 *  longest or the shortest day. */
function mark() {
  const { long, short } = turnsOf(parts(day).y);
  const on: Record<string, boolean> = { now: !moved, lights: el.sight.seen, long: moved && day === long, short: moved && day === short };
  for (const b of row.querySelectorAll<HTMLElement>("[data-go]")) {
    const is = String(!!on[b.dataset.go!]);
    if (b.getAttribute("aria-pressed") !== is) b.setAttribute("aria-pressed", is);
  }
}
function go(id: string) {
  closePick();
  const note = $("lights-note");
  if (id === "lights") return showLights();
  if (id === "now") {
    // Now is the sky as it is, so the solar activity goes back to what is measured too.
    if (storm !== "live") setStorm("live");
    const now = today();
    travel(now.day, Math.floor(now.minute), () => {
      moved = false;
      say();
    });
    return;
  }
  const y = parts(day).y, d = turnsOf(y)[id === "long" ? "long" : "short"], k = info(d);
  // The longest day is shown at its middle, or where the sun does not set, at the lowest it gets.
  const never = id === "long" ? k.daylight >= 1439 : k.daylight === 0;
  const m = wall(k, turnOf(k.curve, !(id === "long" && never)));
  travel(d, m);
  note.textContent = id === "long"
    ? never ? `${named(d)} is the longest day of the year in ${placeName}: the sun does not set. This is the lowest it gets, at ${clockTime(m)}.`
      : `${named(d)} is the longest day of the year in ${placeName}, with ${duration(k.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`
    : never ? `${named(d)} is the shortest day of the year in ${placeName}: the sun does not rise. This is the lightest it gets, at ${clockTime(m)}.`
      : `${named(d)} is the shortest day of the year in ${placeName}, with ${duration(k.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`;
}
row.addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-go]")?.dataset.go;
  if (id) go(id);
});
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
  // The storm is only spoken of once it has been set to something: until then it is as measured.
  $("storm-say").hidden = sight.needs > 9 || storm === "live";
  mark();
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
  const { d, m } = to, from = day, minute = el.minute, there = info(d);
  // On the date it goes to, the hour on show may be a dark one already: then the time is left alone.
  const stay = d !== day && minute !== null && there.curve[Math.round(clamp(minute - there.ahead, 0, 1440) / 5)]! <= DARK - 2;
  travel(d, m, undefined, stay);
  return d === day ? `Northern lights need a dark sky, so the time moved to ${clockTime(m)}.`
    : stay ? `The nights around ${named(from)} are too light for northern lights, so the date moved to ${named(d)}.`
    : `The nights around ${named(from)} are too light for northern lights, so the date moved to ${named(d)} and the time to ${clockTime(m)}.`;
}
/** Whatever stands in the way of the northern lights is put right, and the line under says what was done. */
function showLights() {
  closePick();
  const sight = el.sight, note = $("lights-note");
  if (sight.needs > 9) {
    stopAll();
    note.textContent = `${placeName} is too far from the pole: northern lights do not reach this sky, even when the sun is at its most active.`;
    return;
  }
  if (sight.seen) return;
  const said: string[] = [];
  let raised = "";
  if (sight.kp < sight.needs) {
    raised = ["4", "7", "9"].find((kp) => Number(kp) >= sight.needs) ?? "9";
    setStorm(raised);
  }
  if (!el.sight.dark) said.push(toDark());
  else stopAll();
  if (raised) said.push(`Northern lights ${said.length ? "also " : ""}need an active sun, so solar activity was set to ${STORMS[raised]}.`);
  note.textContent = said.join(" ");
}
document.addEventListener("solvarv-aurora", (e) => lights((e as CustomEvent<AuroraSight>).detail));
function chooseStorm(kp: string) {
  stopAll();
  setStorm(kp);
  // Asking for a storm is asking to see the lights: if the sky is too light for them, it goes dark.
  const sight = el.sight;
  if (kp !== "live" && Number(kp) >= sight.needs && !sight.dark) $("lights-note").textContent = toDark();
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
