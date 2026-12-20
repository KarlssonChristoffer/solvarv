import "@fontsource-variable/familjen-grotesk";
import { altitudes, clockTime, duration, isoDay, summerTime, sunDay, wallClock, type AuroraSight, type DayTime, type Place } from "../../src/index";
import type { SolvarvDay } from "../../src/day";

// The sun is the only control, and it goes two ways. Pulled sideways it runs the time, as before.
// Pulled up it runs the date towards the height of summer, pulled down towards the depth of winter,
// so the hand does to the sun what the season does to it: lifts it or lowers it. Both are holds:
// the further the pull, the faster it runs, for as long as the sun is held. While it is held, a word
// on each of its four sides says what a pull that way does, and the time and the date stand under it.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parts = (d: number) => {
  const t = new Date(d * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), n: t.getUTCDate() };
};
const dateSay = (d: number) => `${MONTHS[parts(d).m]} ${parts(d).n}`;

const PLACES: Record<string, Place> = {
  Stockholm: { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" },
  Kiruna: { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" },
  Singapore: { lat: 1.35, lon: 103.82, timeZone: "Asia/Singapore" },
};
let place = PLACES.Stockholm!;
const el = $<SolvarvDay>("day");
const lake = $("lake");
const hold = $("sun-hold");
const knob = $("sun-knob");
const today = () => wallClock(Date.now(), place.timeZone);
let day = today().day;
/** If the time or the date was moved off now. */
let moved = false;

// ---- What the sun does on a day, worked out once a day and place. ----
type Known = { curve: Float32Array; ahead: number; daylight: number; high: number };
const known = new Map<string, Known>();
function info(d: number): Known {
  const key = `${place.lat},${d}`;
  let got = known.get(key);
  if (!got) {
    const steady = { ...place, steady: true };
    const curve = altitudes(d, steady, 288);
    const sun = sunDay(d, steady, curve);
    // How high the sun stands taken over the whole day and night: the mean of the sine of its height.
    // It rises every day from midwinter to midsummer and falls every day back, also where the sun
    // never sets or never rises, where the hours of daylight stand still for weeks.
    let sum = 0;
    for (let i = 0; i < 288; i++) sum += Math.sin((curve[i]! * Math.PI) / 180);
    got = { curve, ahead: summerTime(d, place.timeZone), daylight: sun.daylight, high: sum / 288 };
    if (known.size > 1500) known.clear();
    known.set(key, got);
  }
  return got;
}
const sunSay = (d: number) => {
  const { daylight } = info(d);
  return daylight === 0 ? "The sun does not rise" : daylight >= 1439 ? "The sun does not set" : `${duration(daylight)} of sun`;
};

// ---- The seasons, read from the sun's height. ----
/** Near the equator the sun's year has no summer and winter to speak of, so there up and down are
 *  only later and earlier in the calendar. */
const seasonal = () => Math.abs(place.lat) >= 10;
/** The way through the calendar in which the sun climbs from the date on show: 1 is on, -1 is back. */
const summerWay = () => (!seasonal() || info(day + 1).high >= info(day - 1).high ? 1 : -1);
/** 1 on the day the sun stands highest in the year, -1 on the day it stands lowest, else 0. */
function turn(d: number): number {
  if (!seasonal()) return 0;
  const at = info(d).high, before = info(d - 1).high, after = info(d + 1).high;
  return at > before && at >= after ? 1 : at < before && at <= after ? -1 : 0;
}
const turnSay = (d: number) => (turn(d) > 0 ? "the longest day" : turn(d) < 0 ? "the shortest day" : "");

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
function say() {
  const p = parts(day), turned = turnSay(day), { daylight } = info(day);
  $("date").textContent = dateSay(day);
  $("sun").textContent = [
    p.y === parts(today().day).y ? "" : String(p.y),
    sunSay(day),
    // Where the sun does not set or rise at all, the longest and the shortest day are not one day.
    turned && daylight > 0 && daylight < 1439 ? `${turned} of the year` : "",
  ].filter(Boolean).join(" · ");
  $("b-now").hidden = !moved;
}

// ---- The picture itself can be pulled along too, and has its own keys. ----
el.addEventListener("pointerdown", () => {
  stopAll();
  moved = true;
  say();
});
el.addEventListener("keydown", () => {
  moved = true;
  say();
});

// ---- The date as a number that can stand between two days, while it runs or glides. ----
let yearAt = day;
let yearRoll = 0;
function putYear(to: number) {
  yearAt = to;
  moved = true;
  const d = Math.round(to);
  if (d === day) return;
  // The time on the wall stays what it was when the date passes a change to or from summer time.
  const was = info(day).ahead, keep = el.minute;
  setDay(d);
  if (keep !== null && info(d).ahead !== was && !sunPace && !sweep && !el.playing) el.hold(keep);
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
      yearRoll = 0;
      say();
      done?.();
    }
  };
  yearRoll = requestAnimationFrame(step);
}

// ---- The sun is a handle. Take hold of it and pull to one side: the time runs that way, faster the
// further it is pulled, and goes on for as long as it is held, past midnight into the next day.
// Pull it up or down and the date runs instead. A pull keeps to the way it started in, so a sideways
// pull never changes the date by accident; back in the middle, the hand may choose again. ----
/** How fast the time runs by the sun's handle, in minutes a second. Zero when it is let go. */
let sunPace = 0;
/** The time the handle has run to, in minutes on the wall, which may pass midnight either way. */
let sunAt = 0;
/** How fast the date runs, in days a second, on through the calendar or back. */
let datePace = 0;
/** The date waits a moment on the longest and the shortest day, until this time. */
let waitUntil = 0;
/** A time that ran past midnight is put on the day it ran into. */
function overMidnight() {
  if (sunAt < 1440 && sunAt >= 0) return;
  const by = sunAt < 0 ? -1 : 1;
  sunAt -= by * 1440;
  yearAt = day + by;
  setDay(day + by);
}
function runSun(dt: number) {
  if (!sunPace || el.minute === null) return;
  sunAt += sunPace * dt;
  overMidnight();
  el.hold(sunAt, true);
}
/** The seasons run in a loop: a pull towards summer that is held goes on through the calendar the
 *  way it started, over midsummer and down the other side. So that this is seen and not a surprise,
 *  the date stops for a moment on the longest and on the shortest day, and the words by the sun
 *  change to what is true from there. */
function runDate(dt: number, now: number) {
  if (!datePace || now < waitUntil) return;
  const way = Math.sign(datePace), from = Math.round(yearAt);
  let to = yearAt + datePace * dt;
  for (let d = from + way; way > 0 ? d <= Math.round(to) : d >= Math.round(to); d += way) {
    if (turn(d)) {
      to = d;
      waitUntil = now + 700;
      break;
    }
  }
  putYear(to);
}

type Way = "x" | "y";
type Grip = {
  id: number; x: number; y: number;
  /** The way the pull has chosen, sideways or up and down, or null while it is still in the middle. */
  axis: Way | null;
  /** The way through the calendar that up means in this pull: the one the sun climbed in when it began. */
  summer: number;
  /** One of the four arrows was pressed and not the sun itself: which, and if it has begun to run. */
  press: { axis: Way; sign: number } | null;
  running: boolean;
  at: number;
};
let grip: Grip | null = null;
/** From 6 points out the time starts to run: a day in a quarter of a minute at 40, in 3 seconds at the most. */
const pace = (dx: number) => Math.sign(dx) * clamp((Math.abs(dx) - 6) * 3, 0, 480);
/** The date likewise: a month a second at 40 points out, a year in 3 seconds at the most. */
const datePaceOf = (dy: number) => Math.sign(dy) * clamp((Math.abs(dy) - 6) * 0.9, 0, 120);
/** What the hand is doing is marked on the handle: the way it pulls, and the side it pulls to. */
function mark(axis: Way | null, sign = 0) {
  hold.dataset.axis = axis ?? "";
  hold.dataset.go = !axis || !sign ? "" : axis === "x" ? (sign < 0 ? "left" : "right") : sign > 0 ? "up" : "down";
}
/** The running stops, and the date comes to rest on a whole day. */
function rest() {
  sunPace = 0;
  datePace = 0;
  waitUntil = 0;
  if (yearAt !== day) putYear(Math.round(yearAt));
  yearAt = day;
}
function take(e: PointerEvent, press: Grip["press"]) {
  if (e.button || el.minute === null) return;
  e.preventDefault();
  stopAll();
  el.hold();
  moved = true;
  sunAt = el.minute;
  grip = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: press?.axis ?? null, summer: summerWay(), press, running: false, at: performance.now() };
  try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
  hold.classList.add("held");
  document.body.classList.add("sun-used");
  mark(grip.axis, press?.sign);
}
function drop(e: PointerEvent) {
  if (!grip || e.pointerId !== grip.id) return;
  const g = grip;
  grip = null;
  rest();
  // A short press on an arrow is one step: to the next quarter of an hour, or to the next day.
  if (g.press && !g.running) {
    const { axis, sign } = g.press;
    if (axis === "x") {
      sunAt = sign > 0 ? Math.floor(sunAt / 15) * 15 + 15 : Math.ceil(sunAt / 15) * 15 - 15;
      overMidnight();
    } else putYear(day + sign * g.summer);
  }
  hold.classList.remove("held");
  hold.style.removeProperty("--pull-x");
  hold.style.removeProperty("--pull-y");
  mark(null);
  el.hold(wrap(sunAt));
  say();
}
/** An arrow that is kept pressed starts to run at a steady pace after a moment. */
function runPress(now: number) {
  if (!grip?.press || grip.running || now - grip.at < 220) return;
  grip.running = true;
  if (grip.press.axis === "x") sunPace = grip.press.sign * 110;
  else datePace = grip.press.sign * grip.summer * 20;
}
knob.addEventListener("pointerdown", (e) => take(e, null));
knob.addEventListener("pointermove", (e) => {
  if (!grip || e.pointerId !== grip.id || grip.press) return;
  const dx = e.clientX - grip.x, dy = e.clientY - grip.y;
  // Back in the middle the pull is over, and the next one may go another way.
  if (grip.axis && Math.hypot(dx, dy) < 5) {
    rest();
    el.hold(wrap(sunAt));
    grip.axis = null;
  }
  if (!grip.axis) {
    hold.style.removeProperty("--pull-x");
    hold.style.removeProperty("--pull-y");
    mark(null);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
    grip.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    // Up means the way the sun climbs from the date this pull starts on, and keeps meaning it.
    if (grip.axis === "y") grip.summer = summerWay();
  }
  // The ring leans the way it is pulled, so the hand can see what it is doing.
  if (grip.axis === "x") {
    sunPace = pace(dx);
    hold.style.setProperty("--pull-x", `${(Math.sign(dx) * Math.min(10, Math.abs(dx) * 0.3)).toFixed(1)}px`);
    mark("x", dx);
  } else {
    datePace = datePaceOf(-dy) * grip.summer;
    hold.style.setProperty("--pull-y", `${(Math.sign(dy) * Math.min(10, Math.abs(dy) * 0.3)).toFixed(1)}px`);
    mark("y", -dy);
  }
});
{
  const arrow = (name: string, axis: Way, sign: number) => {
    const part = hold.querySelector<HTMLElement>(`.${name}`)!;
    part.addEventListener("pointerdown", (e) => take(e, { axis, sign }));
    return part;
  };
  const sides = [arrow("left", "x", -1), arrow("right", "x", 1), arrow("up", "y", 1), arrow("down", "y", -1)];
  for (const part of [knob, ...sides]) for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) part.addEventListener(type, drop as EventListener);
}

// The same by the keys, with the sun in focus: left and right are a quarter of an hour, up and down
// a day towards summer or winter, Page Up and Page Down a month. A run of presses keeps to the way
// through the calendar that the first one took, like a pull does, so it too can pass midsummer.
{
  let keyAt = 0, keyWay = 1, keyTime = -1e9, wayTime = -1e9;
  knob.addEventListener("keydown", (e) => {
    const minutes = { ArrowLeft: -15, ArrowRight: 15 }[e.key], days = { ArrowUp: 1, ArrowDown: -1, PageUp: 30, PageDown: -30 }[e.key];
    if ((minutes === undefined && days === undefined) || el.minute === null || grip) return;
    e.preventDefault();
    const now = performance.now();
    stopAll();
    moved = true;
    document.body.classList.add("sun-used");
    if (minutes !== undefined) {
      // The picture glides to the time it is given, so a quick second press counts from where the first one is going.
      sunAt = (now - keyTime < 1000 ? keyAt : el.minute) + minutes;
      overMidnight();
      keyAt = sunAt;
      keyTime = now;
      el.hold(sunAt);
    } else if (days !== undefined) {
      if (now - wayTime > 1500) keyWay = summerWay();
      wayTime = now;
      putYear(day + days * keyWay);
    }
    say();
  });
}

/** The handle is put on the sun in the picture, and the words round it are kept true. */
function placeSun() {
  const spot = el.sunSpot;
  hold.style.opacity = spot ? "1" : "0";
  if (!spot) return;
  const box = lake.getBoundingClientRect(), down = spot.altitude < -0.833;
  const x = clamp(spot.x, 0.06, 0.94) * box.width, y = (down ? 0.64 : spot.y) * box.height;
  hold.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  hold.classList.toggle("down", down);
  // Near the left or right edge the words that are centred on the sun are moved in, and a word that
  // would stand outside the picture is left out.
  for (const [name, half] of [["--nudge", 66], ["--nudge-wide", 156]] as const) {
    const room = Math.min(half, box.width / 2);
    hold.style.setProperty(name, `${(clamp(x, room, box.width - room) - x).toFixed(1)}px`);
  }
  hold.classList.toggle("tight-l", x < 112);
  hold.classList.toggle("tight-r", box.width - x < 100);

  // Up is where the sun climbs. Past the longest day a pull that is still held goes on down the
  // other side of the year, and then the words say so.
  let up = "later in the year", under = "earlier in the year";
  if (seasonal()) {
    const way = grip?.axis === "y" ? grip.summer : summerWay(), high = info(day).high;
    up = info(day + way).high > high ? "towards summer" : "towards winter";
    under = info(day - way).high > high ? "towards summer" : "towards winter";
  }
  const shown = hold.classList.contains("held") || hold.classList.contains("led");
  const time = el.minute === null ? "" : clockTime(sunPace ? wrap(Math.round(sunAt)) : el.minute);
  const turned = turnSay(day);
  const more = shown ? dateSay(day) + (turned ? `, ${turned}` : "") : down ? "sun is down" : "";
  const said = `${time}|${more}|${up}|${under}`;
  if (hold.dataset.said === said) return;
  hold.dataset.said = said;
  $("sun-time").textContent = time;
  $("sun-more").textContent = more;
  $("word-up").textContent = up;
  $("word-down").textContent = under;
  $("hint-what").textContent = seasonal() ? "season" : "date";
  if (el.minute !== null) knob.setAttribute("aria-valuenow", String(el.minute));
  knob.setAttribute("aria-valuetext", `${time}, ${dateSay(day)}`);
}

// ---- The date without pulling anything: a step back and a step on by the headline. A press is one
// day, and one that is kept down runs on. ----
{
  const step = (id: string, by: number) => {
    const b = $(id);
    let wait = 0;
    const end = () => {
      clearTimeout(wait);
      if (!datePace) return;
      rest();
      say();
    };
    b.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      stopAll();
      putYear(day + by);
      say();
      wait = window.setTimeout(() => { datePace = by * 20; }, 400);
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) b.addEventListener(type, end);
    // The pointer has stepped already when the click comes. A click with no pointer is the keyboard.
    b.addEventListener("click", (e) => {
      if (e.detail) return;
      stopAll();
      putYear(day + by);
      say();
    });
  };
  step("d-prev", -1);
  step("d-next", 1);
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
/** Whatever runs by itself stops where it is. */
function stopAll() {
  cancelAnimationFrame(yearRoll);
  cancelAnimationFrame(sweep);
  clearTimeout(ledOff);
  yearRoll = sweep = 0;
  if (yearPlay) {
    cancelAnimationFrame(yearPlay);
    yearPlay = 0;
  }
  if (el.playing) el.pause();
  rest();
  hold.classList.remove("led");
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

// ---- The northern lights. One line says what is seen, and when they are not, one button goes to them. ----
function lights(sight: AuroraSight) {
  $("lights-say").textContent = sight.seen
    ? `Northern lights ${sight.above ? "right above" : `to the ${sight.facing}`}`
    : sight.needs > 9 ? "Too far from the pole for northern lights"
    : !sight.dark ? "Too light for northern lights"
    : "No northern lights: the solar storm is too calm";
  $("lights-go").hidden = sight.seen || sight.needs > 7;
}
const STORMS: Record<string, string> = { "1": "calm", "4": "active", "7": "strong" };
function setStorm(kp: string) {
  el.kp = kp;
  $<HTMLSelectElement>("storm").value = kp;
  lights(el.sight);
}
/** Takes the date, if it has to, and then the time to the nearest sky dark enough for northern
 *  lights, in plain sight and one after the other: first the date runs and the sun stands lower day
 *  by day, then the hours run and the sun goes down. All the while the time and the date stand by the
 *  sun, as when it is held, so it shows what the lights need. Returns what was done, in words. */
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
  stopAll();
  moved = true;
  hold.classList.add("led");
  const arrived = () => {
    ledOff = window.setTimeout(() => hold.classList.remove("led"), 1800);
    say();
  };
  const sink = () => (stay ? arrived() : sweepTo(m, arrived));
  if (d === day) sink();
  else {
    yearAt = day;
    glideYear(d, sink, true);
  }
  return d === day ? `Northern lights need a dark sky, so the time went to ${clockTime(m)}.`
    : stay ? `The nights are too light around ${dateSay(from)}, so the date went to ${dateSay(d)}.`
    : `The nights are too light around ${dateSay(from)}, so the date went to ${dateSay(d)}, at ${clockTime(m)}.`;
}
/** Whatever stands in the way of the northern lights is put right, and the line under says what was done. */
function showLights() {
  const said: string[] = [];
  const { kp, needs } = el.sight;
  if (kp < needs) {
    const to = needs <= 4 ? "4" : "7";
    setStorm(to);
    said.push(`They need a solar storm, so it was set to ${STORMS[to]}.`);
  }
  if (!el.sight.dark) said.unshift(toDark());
  $("lights-note").textContent = said.join(" ");
}
$("lights-go").addEventListener("click", showLights);
document.addEventListener("solvarv-aurora", (e) => lights((e as CustomEvent<AuroraSight>).detail));
$<HTMLSelectElement>("storm").addEventListener("change", (e) => setStorm((e.target as HTMLSelectElement).value));

// ---- The page round them. ----
$<HTMLSelectElement>("place").addEventListener("change", (e) => {
  stopAll();
  place = PLACES[(e.target as HTMLSelectElement).value]!;
  el.setAttribute("lat", String(place.lat));
  el.setAttribute("lon", String(place.lon));
  el.setAttribute("timezone", place.timeZone);
  say();
  lights(el.sight);
});

let last = performance.now();
function frame() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  runPress(now);
  runSun(dt);
  runDate(dt, now);
  placeSun();
  requestAnimationFrame(frame);
}
setDay(day);
lights(el.sight);
requestAnimationFrame(frame);
