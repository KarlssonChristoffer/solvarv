import "@fontsource-variable/familjen-grotesk";
import { altitudes, clockTime, duration, isoDay, summerTime, sunDay, wallClock, type AuroraSight, type Place } from "../../src/index";
import type { SolvarvDay } from "../../src/day";

// Moments to go to, not settings to set. Along the bottom of the picture is one row of named
// moments: now, the northern lights, this date's sunrise, sunset and night, the longest and the
// shortest day of the year. One press travels there in plain sight: the date in the headline runs,
// then the sun moves, and a line of text says what is on show. After that the sun is still the
// handle for the time, and a small stepper under the headline moves the date a day or a month.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const RAD = Math.PI / 180;
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parts = (d: number) => {
  const t = new Date(d * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), n: t.getUTCDate() };
};
const named = (d: number) => `${MONTHS[parts(d).m]} ${parts(d).n}`;
const newYear = (y: number) => Date.UTC(y, 0, 1) / 86_400_000;

const PLACES: Record<string, Place> = {
  Stockholm: { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" },
  Kiruna: { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" },
  Singapore: { lat: 1.35, lon: 103.82, timeZone: "Asia/Singapore" },
};
let here = "Stockholm";
let place = PLACES[here]!;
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

/** The sun has to be this far under the horizon, in degrees, before the picture shows northern lights. */
const DARK = -8;
/** From here down the night is counted as fully dark. */
const DEEP = -14;
/** The dark of a date's night, as on the wall: the first fully dark minute of the evening, else the
 *  darkest of the day. `from` says which of the two it is, and `low` how far under the horizon the
 *  sun gets at the most, in degrees. */
function nightOn(d: number): { m: number; from: boolean; low: number } {
  const { curve, ahead } = info(d);
  const last = Math.min(curve.length - 1, Math.floor((1435 - ahead) / 5));
  let low = 0;
  for (let i = 1; i <= last; i++) if (curve[i]! < curve[low]!) low = i;
  for (let i = 144; i <= last; i++) if (curve[i]! <= DEEP) return { m: i * 5 + ahead, from: true, low: curve[low]! };
  return { m: low * 5 + ahead, from: false, low: curve[low]! };
}
/** A dark minute on a date, or null on a date whose night never gets the sun `under` degrees below
 *  the horizon: by default just dark enough for northern lights to show at all. */
function darkOn(d: number, under = DARK): number | null {
  const night = nightOn(d);
  return night.low > under ? null : night.m;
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
    const jan = newYear(y), end = newYear(y + 1);
    let most = jan, least = jan, hi = -Infinity, lo = Infinity;
    for (let d = jan; d < end; d++) {
      const { curve } = info(d);
      let sum = 0;
      for (let i = 0; i < curve.length - 1; i++) sum += Math.sin(curve[i]! * RAD);
      if (sum > hi) [hi, most] = [sum, d];
      if (sum < lo) [lo, least] = [sum, d];
    }
    got = place.lat >= 0 ? { long: most, short: least } : { long: least, short: most };
    turns.set(key, got);
  }
  return got;
}

// ---- The moments. Each is a date and a time to go to, and the words for what is seen there. ----
type Moment = { id: string; label: string; d: number; m: number; say: string };
/** The moments on offer while a date is on show. Those of the sun are that date's own, and one that
 *  does not happen there is left out for what does: no sunrise in the polar night, but its midday. */
function momentsOn(d: number): Moment[] {
  const k = info(d), on = named(d), y = parts(d).y;
  // Now and the northern lights are worked out when they are pressed.
  const list: Moment[] = [
    { id: "now", label: "Now", d, m: 0, say: "" },
    { id: "lights", label: "Northern lights", d, m: 0, say: "" },
  ];
  if (k.daylight >= 1439) {
    const m = wall(k, turnOf(k.curve, false));
    list.push({ id: "midnight", label: "Midnight sun", d, m, say: `The sun does not set on ${on} in ${here}. This is the lowest it gets, at ${clockTime(m)}.` });
  } else {
    if (k.daylight === 0) {
      const m = wall(k, turnOf(k.curve, true));
      list.push({ id: "midday", label: "Midday", d, m, say: `The sun does not rise on ${on} in ${here}. This is the lightest it gets, at ${clockTime(m)}.` });
    } else {
      if (k.rise !== null) {
        const m = wall(k, k.rise);
        list.push({ id: "rise", label: "Sunrise", d, m, say: `The sun rises at ${clockTime(m)} on ${on}.` });
      }
      if (k.set !== null) {
        const m = wall(k, k.set);
        list.push({ id: "set", label: "Sunset", d, m, say: `The sun sets at ${clockTime(m)} on ${on}.` });
      }
    }
    const night = nightOn(d), m = wrap(night.m);
    list.push({
      id: "night",
      label: d === today().day ? "Tonight" : "Night",
      d,
      m,
      say: night.from ? `The sky is dark from about ${clockTime(m)} on ${on}.`
        : night.low <= DEEP ? `The darkest of the night on ${on}, at ${clockTime(m)}.`
        : `The night of ${on} does not get fully dark in ${here}. This is the darkest of it, at ${clockTime(m)}.`,
    });
  }
  const { long, short } = turnsOf(y);
  {
    const L = info(long), up = L.daylight >= 1439, m = wall(L, turnOf(L.curve, !up));
    list.push({
      id: "long",
      label: "Longest day",
      d: long,
      m,
      say: up ? `${named(long)} is the longest day of ${y} in ${here}: the sun does not set. This is the lowest it gets, at ${clockTime(m)}.`
        : `${named(long)} is the longest day of ${y} in ${here}, with ${duration(L.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`,
    });
  }
  {
    const S = info(short), m = wall(S, turnOf(S.curve, true));
    list.push({
      id: "short",
      label: "Shortest day",
      d: short,
      m,
      say: S.daylight === 0 ? `${named(short)} is the shortest day of ${y} in ${here}: the sun does not rise. This is the lightest it gets, at ${clockTime(m)}.`
        : `${named(short)} is the shortest day of ${y} in ${here}, with ${duration(S.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`,
    });
  }
  return list;
}

const row = $("row"), track = $("track");
/** The moments on offer for the date on show, and their buttons in the same order. */
let offer: Moment[] = [];
let buttons: HTMLButtonElement[] = [];
/** The moment that was pressed, until the picture has got there or something else is touched. */
let going: string | null = null;
/** If northern lights are seen in the picture as it is. */
let seen = false;
function offerNow() {
  offer = momentsOn(day);
  if (offer.map((m) => m.id).join() !== buttons.map((b) => b.dataset.go).join()) {
    for (const b of buttons) b.remove();
    buttons = offer.map((m) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.go = m.id;
      b.setAttribute("aria-pressed", "false");
      track.append(b);
      return b;
    });
  }
  offer.forEach((m, i) => {
    if (buttons[i]!.textContent !== m.label) buttons[i]!.textContent = m.label;
  });
}
/** If a moment is what the picture shows: its date, and its time to within a couple of minutes. */
function onShow(id: string): boolean {
  if (id === "now") return !moved;
  if (id === "lights") return seen;
  const m = offer.find((o) => o.id === id), at = el.minute;
  if (!m || at === null || m.d !== day) return false;
  const off = Math.abs(at - m.m);
  return Math.min(off, 1440 - off) <= 2;
}
/** The moment on show is the pressed one of the row. On the way to one, that one is. */
function mark() {
  if (going && going !== "now" && onShow(going)) going = null;
  for (const b of buttons) {
    const on = String(going ? going === b.dataset.go : onShow(b.dataset.go!));
    if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on);
  }
}

function setDay(d: number) {
  day = d;
  el.date = isoDay(d);
  say();
}
function say() {
  const p = parts(day);
  $("date").textContent = `${MONTHS[p.m]} ${p.n}`;
  $("year").textContent = p.y === parts(today().day).y ? "" : String(p.y);
  $("sun").textContent = sunSay(day);
  offerNow();
}

// ---- The picture is touched: whatever ran by itself stops, and it is no longer now. ----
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

// ---- Going somewhere in plain sight: the date runs there day by day, then the sun moves. ----
/** The date while it runs, in days and parts of days. */
let dateAt = day;
let dateRoll = 0;
/** The date it is running to, or null when it stands still. */
let aim: number | null = null;
function putDate(to: number) {
  dateAt = to;
  const d = Math.round(to);
  if (d !== day) setDay(d);
}
function glideDate(to: number, done?: () => void) {
  cancelAnimationFrame(dateRoll);
  aim = to;
  const from = dateAt, start = performance.now(), long = still() ? 0 : clamp(Math.abs(to - from) * 12, 200, 1800);
  const step = (now: number) => {
    const t = long ? Math.min(1, (now - start) / long) : 1;
    putDate(from + (to - from) * (1 - Math.pow(1 - t, 3)));
    if (t < 1) dateRoll = requestAnimationFrame(step);
    else {
      aim = null;
      say();
      done?.();
    }
  };
  dateRoll = requestAnimationFrame(step);
}
/** Goes to a date and a time on the wall. The time on show stays as it is while the date runs. */
function travel(d: number, m: number, done?: () => void) {
  moved = true;
  el.hold();
  const arrive = () => {
    el.hold(m);
    say();
    done?.();
  };
  if (d === day) arrive();
  else {
    dateAt = day;
    glideDate(d, arrive);
  }
}
/** Whatever runs by itself stops where it is. */
function stopAll() {
  cancelAnimationFrame(dateRoll);
  aim = null;
  going = null;
  if (el.playing) el.pause();
  dateAt = day;
  $("note").textContent = "";
}

function go(id: string) {
  const to = offer.find((m) => m.id === id);
  if (!to) return;
  stopAll();
  if (id === "lights") $("note").textContent = toLights();
  else if (id === "now") {
    const now = today(), minute = Math.floor(now.minute);
    going = id;
    $("note").textContent = `Now in ${here}: ${clockTime(minute)} on ${named(now.day)}.`;
    travel(now.day, minute, () => {
      moved = false;
      going = null;
    });
  } else {
    going = id;
    $("note").textContent = to.say;
    travel(to.d, to.m);
  }
  // The pressed moment is brought to the middle of the row, where the row is wider than the screen.
  const b = buttons.find((x) => x.dataset.go === id);
  if (b) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: still() ? "auto" : "smooth" });
}
track.addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest("button")?.dataset.go;
  if (id) go(id);
});

// ---- The date by hand: a day or a month back or on, and it keeps going while it is held. ----
function stepDate(unit: string, by: number) {
  // A month is counted from where the date is running to, so months held down add up.
  const from = unit === "month" ? aim ?? day : day;
  stopAll();
  el.hold();
  moved = true;
  if (unit === "day") return setDay(from + by);
  const p = parts(from), length = new Date(Date.UTC(p.y, p.m + by + 1, 0)).getUTCDate();
  dateAt = day;
  glideDate(Date.UTC(p.y, p.m + by, Math.min(p.n, length)) / 86_400_000);
}
{
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  for (const b of $("step").querySelectorAll("button")) {
    const unit = b.dataset.unit!, by = Number(b.dataset.by);
    b.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      try { b.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
      stop();
      stepDate(unit, by);
      // Held, it goes on by itself, the days faster and faster.
      let wait = 420;
      const again = () => {
        stepDate(unit, by);
        wait = Math.max(unit === "month" ? 260 : 45, wait * 0.8);
        timer = window.setTimeout(again, wait);
      };
      timer = window.setTimeout(again, wait);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) b.addEventListener(type, stop);
    // A press from the keyboard has no pointer.
    b.addEventListener("click", (e) => {
      if (e.detail === 0) stepDate(unit, by);
    });
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  addEventListener("blur", stop);
}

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
    dateAt = day + by;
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

// ---- The northern lights. A line by the headline says what is seen, and the moment in the row
// puts right whatever stands in their way. ----
const whereSeen = (sight: AuroraSight) => (sight.above ? "right above" : `to the ${sight.facing}`);
function lights(sight: AuroraSight) {
  seen = sight.seen;
  $("lights-say").textContent = sight.seen ? `Northern lights ${whereSeen(sight)}`
    : sight.needs > 9 ? "Too far from the pole for northern lights"
    : !sight.dark ? "Too light for northern lights"
    : "No northern lights: the solar storm is too calm";
  // Where no storm brings them there is nothing to choose.
  $("storm-pick").hidden = sight.needs > 9;
}
const STORMS: Record<string, string> = { "1": "Calm", "4": "Active", "7": "Storm", "9": "Severe storm" };
const storm = $<HTMLSelectElement>("storm");
function setStorm(kp: string) {
  el.kp = kp;
  storm.value = kp;
  lights(el.sight);
}
/** Takes the time, and the date if it has to, to the nearest sky dark enough for northern lights,
 *  in plain sight: the date runs and the sun goes down, so it shows what they need. */
function toDark(): string {
  let to: { d: number; m: number } | null = null;
  for (let k = 0; k <= 190 && !to; k++) {
    for (const d of k ? [day + k, day - k] : [day]) {
      // A night where they show well, not one that is only just dark enough.
      const m = darkOn(d, DARK - 4);
      if (m !== null && !to) to = { d, m: wrap(m) };
    }
  }
  if (!to) return "";
  const { d, m } = to, from = day;
  going = "lights";
  travel(d, m);
  return d === from
    ? `Northern lights need a dark sky, so the time went to ${clockTime(m)}.`
    : `The nights are too light around ${named(from)}, so the date went to ${named(d)}, at ${clockTime(m)}.`;
}
/** The moment of the northern lights: whatever stands in their way is put right, and what was done
 *  comes back as words. Where nothing can bring them, the words say that. */
function toLights(): string {
  const sight = el.sight;
  if (sight.needs > 9) return `${here} is too far from the pole: northern lights do not reach this sky, even in the strongest solar storm.`;
  if (sight.seen) return `Northern lights are showing ${whereSeen(sight)}.`;
  const said: string[] = [];
  if (sight.kp < sight.needs) {
    const to = ["4", "7", "9"].find((kp) => Number(kp) >= sight.needs) ?? "9";
    setStorm(to);
    said.push(`The solar storm was too calm for them here, so it was raised to ${STORMS[to]}.`);
  }
  if (!el.sight.dark) said.unshift(toDark());
  return said.join(" ");
}
document.addEventListener("solvarv-aurora", (e) => lights((e as CustomEvent<AuroraSight>).detail));
storm.addEventListener("change", () => {
  const kp = storm.value;
  stopAll();
  setStorm(kp);
  // Asking for a storm that is strong enough is asking to see the lights: if the sky is too light for them, it goes dark.
  const sight = el.sight;
  if (kp !== "live" && Number(kp) >= sight.needs && !sight.dark) $("note").textContent = toDark();
});

// ---- The page round them. ----
$<HTMLSelectElement>("place").addEventListener("change", (e) => {
  stopAll();
  here = (e.target as HTMLSelectElement).value;
  place = PLACES[here]!;
  el.setAttribute("lat", String(place.lat));
  el.setAttribute("lon", String(place.lon));
  el.setAttribute("timezone", place.timeZone);
  // Still at now, it is now at the new place.
  if (!moved) setDay(today().day);
  else say();
  lights(el.sight);
});

function frame() {
  placeSun();
  runSun();
  mark();
  requestAnimationFrame(frame);
}
setDay(day);
lights(el.sight);
requestAnimationFrame(frame);
