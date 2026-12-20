import "@fontsource-variable/familjen-grotesk";
import { altitudes, clockTime, duration, isoDay, lightAt, summerTime, sunDay, wallClock, type AuroraSight, type DayTime, type Place } from "../../src/index";
import type { SolvarvDay } from "../../src/day";

// The ribbon: the real picture, with the sun marked as the thing to hold for the time of day, and
// the year laid flat along the bottom edge for the date, months left to right like a ruler.
// Hold the sun and pull it to one side, and the time runs that way for as long as it is held.

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TAU = 2 * Math.PI;
const FONT = '"Familjen Grotesk Variable", system-ui, sans-serif';
const LIVE = "#8fd6a4";
const BODY = "rgb(16 17 29 / .66)";
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const half = (turns: number) => turns - Math.round(turns);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const parts = (d: number) => {
  const t = new Date(d * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), n: t.getUTCDate(), w: t.getUTCDay() };
};
const newYear = (y: number) => Date.UTC(y, 0, 1) / 86_400_000;

const PLACES: Record<string, Place> = {
  Stockholm: { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" },
  Kiruna: { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" },
  Singapore: { lat: 1.35, lon: 103.82, timeZone: "Asia/Singapore" },
};
let place = PLACES.Stockholm!;
const el = $<SolvarvDay>("day");
const lake = $("lake");
const today = () => wallClock(Date.now(), place.timeZone);
let day = today().day;
/** Something on show changed, so what is drawn has to be drawn again. */
let dirty = true;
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
const NIGHT = [42, 46, 86], DUSK = [240, 151, 108], NOON = [250, 232, 186];
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(" ")})`;
/** The colour of the light at a minute on the wall, counted from the start of 1970. */
function hourInk(at: number) {
  const d = Math.floor(at / 1440), i = info(d);
  const light = lightAt(i.curve[Math.round(clamp(at - d * 1440 - i.ahead, 0, 1440) / 5)]!);
  return light < 0.5 ? mix(NIGHT, DUSK, light * 2) : mix(DUSK, NOON, light * 2 - 1);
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
function say() {
  const p = parts(day);
  $("date").textContent = `${MONTHS[p.m]} ${p.n}`;
  $("sun").textContent = sunSay(day);
  $("year").textContent = String(p.y);
  $("b-now").hidden = !moved;
  dirty = true;
}
function sized(cv: HTMLCanvasElement) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  c.textAlign = "center";
  c.textBaseline = "middle";
  return { c, w, h };
}

// ---- The picture is touched or playing by itself: then the controls follow it. ----
let touched = false, touchedUntil = 0;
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
  touchedUntil = performance.now() + 900;
  $("sun-hold").classList.remove("held");
  say();
});
el.addEventListener("keydown", () => { touchedUntil = performance.now() + 900; moved = true; });
const follows = () => el.playing || touched || performance.now() < touchedUntil;

// ---- The year as a flat ribbon along the bottom: the months left to right, as on a ruler, and one
// marker for the date on show. The pale band is the light of the year, a day to a column: as thick
// as the sun is long up, so the summer swells and the winter thins. ----
const strip = $<HTMLCanvasElement>("ribbon");
/** Where things sit in the ribbon, in points: the room at each end, the top of the bar under the
 *  date's own label, the middle of the band of light and its greatest thickness, the ticks, the names. */
const INSET = 12, TOP = 24, MID = 45, SWELL = 34, TICK = 64, NAMES = 77;
/** The date while the marker is moved or glides, in days and parts of days. */
let yearAt = day;
let yearRoll = 0;
/** The year laid out on the ribbon, and how a day and a place on it answer to each other. */
function span() {
  const y = parts(Math.round(yearAt)).y, jan = newYear(y), days = newYear(y + 1) - jan;
  const w = strip.clientWidth, long = Math.max(1, w - 2 * INSET);
  return {
    y, jan, days, w, long,
    /** How far in from the left a day starts. */
    x: (d: number) => INSET + ((d - jan) / days) * long,
    /** The day under a place on the ribbon, never outside the year. */
    day: (x: number) => clamp(jan + ((x - INSET) / long) * days - 0.5, jan, jan + days - 1),
  };
}
function putYear(to: number) {
  yearAt = to;
  moved = true;
  const d = Math.round(to);
  if (d !== day) setDay(d);
  dirty = true;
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
function drawYear() {
  const { c, w, h } = sized(strip);
  if (!w) return;
  const s = span(), px = s.long / s.days;
  c.fillStyle = BODY;
  c.beginPath();
  c.roundRect(0, TOP, w, h - TOP, 12);
  c.fill();
  // A hairline through the whole year, so a winter without sun is still a place on the ruler.
  c.fillStyle = "rgb(255 255 255 / .16)";
  c.fillRect(INSET, MID - 0.5, s.long, 1);
  // The light of the year. Each column ends where the next begins, on whole points, so no seams show.
  for (let d = 0; d < s.days; d++) {
    const part = info(s.jan + d).daylight / 1440;
    if (!part) continue;
    const x0 = Math.round(s.x(s.jan + d)), x1 = Math.round(s.x(s.jan + d + 1)), thick = Math.max(1.5, part * SWELL);
    c.fillStyle = mix(DUSK, NOON, part);
    c.fillRect(x0, MID - thick / 2, x1 - x0, thick);
  }
  // The ruler: a long tick where a month starts, short ones for the days, or for every tenth day
  // where the days are too close to tell apart. The names are written out where there is room.
  const month = parts(Math.round(yearAt)).m;
  c.font = `500 ${w < 600 ? 11 : 12.5}px ${FONT}`;
  for (let m = 0; m < 12; m++) {
    const start = Date.UTC(s.y, m, 1) / 86_400_000, end = Date.UTC(s.y, m + 1, 1) / 86_400_000;
    c.fillStyle = "rgb(255 255 255 / .42)";
    if (m) c.fillRect(Math.round(s.x(start)), TICK - 2, 1, 8);
    c.fillStyle = "rgb(255 255 255 / .24)";
    for (let n = 2; n <= end - start; n++) if (px >= 2.5 || n === 11 || n === 21) c.fillRect(Math.round(s.x(start + n - 1)), TICK, 1, 3);
    c.fillStyle = `rgb(255 255 255 / ${m === month ? 1 : 0.62})`;
    c.fillText((s.x(end) - s.x(start) >= 84 ? MONTHS : SHORT)[m]!, (s.x(start) + s.x(end)) / 2, NAMES);
  }
  const now = today().day;
  if (now >= s.jan && now < s.jan + s.days) {
    c.beginPath();
    c.arc(s.x(now + 0.5), MID, 4.2, 0, TAU);
    c.fillStyle = "rgb(16 17 29 / .95)";
    c.fill();
    c.beginPath();
    c.arc(s.x(now + 0.5), MID, 2.6, 0, TAU);
    c.fillStyle = LIVE;
    c.fill();
  }
  // The marker: a line down through the bar with a knob to take hold of, and the date written over it.
  const mx = s.x(yearAt + 0.5), p = parts(Math.round(yearAt));
  c.fillStyle = "rgb(16 17 29 / .55)";
  c.fillRect(mx - 2, TOP, 4, TICK + 6 - TOP);
  c.fillStyle = "#fff";
  c.fillRect(mx - 1, TOP - 3, 2, TICK + 9 - TOP);
  c.beginPath();
  c.arc(mx, MID, strip.classList.contains("held") ? 9 : 7.5, 0, TAU);
  c.fill();
  c.lineWidth = 2.5;
  c.strokeStyle = "rgb(16 17 29 / .9)";
  c.stroke();
  const text = `${SHORT[p.m]} ${p.n}`;
  c.font = `600 12.5px ${FONT}`;
  const wide = c.measureText(text).width + 18, bx = clamp(mx, wide / 2, w - wide / 2);
  c.fillStyle = "#f3f2f8";
  c.beginPath();
  c.roundRect(bx - wide / 2, 1, wide, 20, 10);
  c.fill();
  c.fillStyle = "#07080f";
  c.fillText(text, bx, 11.5);
  strip.setAttribute("aria-valuetext", `${p.n} ${MONTHS[p.m]} ${p.y}`);
}
{
  // Taken by the marker, the date follows the hand from where it stood. A press anywhere else on the
  // ribbon sends the marker there, as on the bar under a film, and a hand that stays down leads it on.
  type Grip = { id: number; x: number; off: number; on: boolean };
  let grip: Grip | null = null;
  const across = (e: { clientX: number }) => e.clientX - strip.getBoundingClientRect().x;
  strip.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    stopAll();
    yearAt = day;
    const s = span(), x = across(e), mx = s.x(yearAt + 0.5), near = Math.abs(x - mx) <= 22;
    grip = { id: e.pointerId, x: e.clientX, off: near ? mx - x : 0, on: false };
    try { strip.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
    strip.classList.add("held");
    if (!near) glideYear(Math.round(s.day(x)));
    dirty = true;
  });
  strip.addEventListener("pointermove", (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    if (!grip.on) {
      if (Math.abs(e.clientX - grip.x) < 4) return;
      grip.on = true;
      cancelAnimationFrame(yearRoll);
    }
    putYear(span().day(across(e) + grip.off));
  });
  const release = (e: PointerEvent) => {
    if (!grip || e.pointerId !== grip.id) return;
    const g = grip;
    grip = null;
    strip.classList.remove("held");
    dirty = true;
    // Let go, the marker settles on a whole day. A press that never moved is already on its way.
    if (g.on) glideYear(Math.round(yearAt));
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) strip.addEventListener(type, release);
  strip.addEventListener("wheel", (e) => {
    e.preventDefault();
    const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 1 ? by * 33 : e.deltaMode === 2 ? by * 400 : by;
    stopAll();
    // A notch is three days.
    putYear(Math.round(yearAt) + (Math.round(clamp((px / 100) * 3, -10, 10)) || Math.sign(px)));
    say();
  }, { passive: false });
  strip.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    stopAll();
    putYear(Math.round(yearAt) + by);
    say();
  });
}
/** The same date a year earlier or later: the ribbon is one year, and this changes which. */
function stepYear(by: number) {
  stopAll();
  const p = parts(day), last = new Date(Date.UTC(p.y + by, p.m + 1, 0)).getUTCDate();
  putYear(Date.UTC(p.y + by, p.m, Math.min(p.n, last)) / 86_400_000);
  say();
}
$("y-back").addEventListener("click", () => stepYear(-1));
$("y-on").addEventListener("click", () => stepYear(1));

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
  touchedUntil = now + 900;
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
    touchedUntil = performance.now() + 900;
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

// ---- The northern lights: one line says what is seen, and one button beside it goes to them. ----
function lights(sight: AuroraSight) {
  $("lights-say").textContent = sight.seen
    ? `Northern lights ${sight.above ? "right above" : `to the ${sight.facing}`}`
    : sight.needs > 9 ? "Too far from the pole for northern lights"
    : !sight.dark ? "Too light for northern lights"
    : "No northern lights: the solar storm is too calm";
  $("lights-go").hidden = sight.seen || sight.needs > 7;
}
const STORMS: Record<string, string> = { "1": "calm", "4": "active", "7": "strong" };
const storm = $<HTMLSelectElement>("storm");
function setStorm(kp: string) {
  el.kp = kp;
  storm.value = kp;
  lights(el.sight);
}
/** Takes the time, and the date if it has to, to the nearest sky dark enough for northern lights,
 *  in plain sight: the marker travels along the ribbon and the sun goes down, so it shows what they need. */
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
    touchedUntil = performance.now() + 1600;
    say();
  };
  if (d === day) down();
  else {
    yearAt = day;
    glideYear(d, down);
  }
  return d === day
    ? `Northern lights need a dark sky, so the time went to ${clockTime(m)}.`
    : `The nights are too light around ${MONTHS[from.m]} ${from.n}, so the date went to ${MONTHS[p.m]} ${p.n}, at ${clockTime(m)}.`;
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
storm.addEventListener("change", () => {
  const kp = storm.value;
  setStorm(kp);
  // Asking for a storm is asking to see the lights: if the sky is too light for them, it goes dark.
  const sight = el.sight;
  if (Number(kp) >= 4 && !sight.dark && sight.needs <= 9) $("lights-note").textContent = toDark();
});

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

function frame() {
  placeSun();
  runSun();
  if (dirty) {
    dirty = false;
    drawYear();
  }
  requestAnimationFrame(frame);
}
new ResizeObserver(() => { dirty = true; }).observe(lake);
document.fonts?.ready.then(() => { dirty = true; });
setDay(day);
lights(el.sight);
requestAnimationFrame(frame);
