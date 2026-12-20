import "@fontsource-variable/familjen-grotesk";
import { altitudes, clockTime, duration, isoDay, lightAt, summerTime, sunDay, wallClock, type AuroraSight, type DayTime, type Place } from "../../src/index";
import type { SolvarvDay } from "../../src/day";

// The base every rival starts from: the real picture, with the sun marked as the thing to hold.
// Hold the sun and pull it to one side, and the time runs that way for as long as it is held.
// The year ring here is the old date control, which was turned down: each rival replaces it.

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
/** A day's colour: the longer the sun is up, the lighter. */
const dayInk = (d: number) => mix(NIGHT, NOON, clamp((info(d).daylight / 1440 - 0.15) / 0.7, 0, 1));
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
  $("y-date").textContent = `${SHORT[p.m]} ${p.n}`;
  const { daylight } = info(day);
  $("y-sun").textContent = daylight === 0 ? "No sunrise" : daylight >= 1439 ? "No sunset" : `${duration(daylight)} of sun`;
  $("y-year").textContent = p.y === parts(today().day).y ? "" : String(p.y);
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

// ---- B: the year as a ring. One turn is one year, and nothing jumps to where it is taken hold of. ----
const ring = $<HTMLCanvasElement>("year-glass");
/** The date while the ring is turned or glides, in days and parts of days. */
let yearAt = day;
let yearRoll = 0;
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
  const { c, w } = sized(ring);
  if (!w) return;
  const R = w / 2, y = parts(Math.round(yearAt)).y, jan = newYear(y), days = newYear(y + 1) - jan;
  c.translate(R, R);
  const at = (turn: number, r: number): [number, number] => [r * R * Math.sin(turn * TAU), -r * R * Math.cos(turn * TAU)];
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.fillStyle = BODY;
  c.fill();
  // The rim is the light of the year: pale where the days are long.
  c.lineWidth = 0.15 * R;
  for (let d = 0; d < days; d++) {
    c.strokeStyle = dayInk(jan + d);
    c.beginPath();
    c.arc(0, 0, 0.88 * R, (d / days) * TAU - Math.PI / 2, ((d + 1) / days) * TAU - Math.PI / 2 + 0.004);
    c.stroke();
  }
  const month = parts(Math.round(yearAt)).m;
  c.lineWidth = 1.2;
  c.font = `500 ${R < 90 ? 10 : 11.5}px ${FONT}`;
  for (let m = 0; m < 12; m++) {
    const start = (Date.UTC(y, m, 1) / 86_400_000 - jan) / days;
    c.strokeStyle = "rgb(255 255 255 / .35)";
    c.beginPath();
    c.moveTo(...at(start, 0.745));
    c.lineTo(...at(start, 0.7));
    c.stroke();
    c.fillStyle = `rgb(255 255 255 / ${m === month ? 1 : 0.6})`;
    c.fillText(SHORT[m]!, ...at(start + 15.2 / days, 0.6));
  }
  const now = today().day;
  if (now >= jan && now < jan + days) {
    c.beginPath();
    c.arc(...at((now - jan + 0.5) / days, 0.775), 3.4, 0, TAU);
    c.fillStyle = "rgb(16 17 29 / .95)";
    c.fill();
    c.beginPath();
    c.arc(...at((now - jan + 0.5) / days, 0.775), 2.2, 0, TAU);
    c.fillStyle = LIVE;
    c.fill();
  }
  // The date, a bead on the rim.
  const [bx, by] = at((yearAt - jan + 0.5) / days, 0.88);
  c.beginPath();
  c.arc(bx, by, ring.classList.contains("held") ? 9 : 7.5, 0, TAU);
  c.fillStyle = "#fff";
  c.fill();
  c.lineWidth = 2.5;
  c.strokeStyle = "rgb(16 17 29 / .9)";
  c.stroke();
  ring.setAttribute("aria-valuetext", `${parts(day).n} ${MONTHS[parts(day).m]} ${y}`);
}
{
  type Grip = { id: number; x: number; y: number; on: boolean; prev: number; trail: [number, number][] };
  let grip: Grip | null = null;
  const where = (e: { clientX: number; clientY: number }) => {
    const b = ring.getBoundingClientRect(), dx = e.clientX - b.x - b.width / 2, dy = e.clientY - b.y - b.height / 2;
    return { turn: Math.atan2(dx, -dy) / TAU, far: Math.hypot(dx, dy) / (b.width / 2) };
  };
  const daysNow = () => {
    const y = parts(Math.round(yearAt)).y;
    return newYear(y + 1) - newYear(y);
  };
  ring.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    stopAll();
    yearAt = day;
    document.body.classList.add("year-used");
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, prev: where(e).turn, trail: [] };
    try { ring.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
    ring.classList.add("held");
    dirty = true;
  });
  ring.addEventListener("pointermove", (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    const now = where(e);
    if (!grip.on) {
      if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 4) return;
      grip.on = true;
      grip.prev = now.turn;
      return;
    }
    const by = half(now.turn - grip.prev);
    grip.prev = now.turn;
    // Close to the middle the angle swings wildly, so nothing is read there.
    if (now.far < 0.25) return;
    putYear(yearAt + by * daysNow());
    grip.trail.push([e.timeStamp, yearAt]);
    while (grip.trail.length > 2 && e.timeStamp - grip.trail[0]![0] > 90) grip.trail.shift();
  });
  const release = (e: PointerEvent, thrown: boolean) => {
    if (!grip) return;
    const g = grip;
    grip = null;
    ring.classList.remove("held");
    dirty = true;
    if (!g.on) {
      // A press on the rim or a month takes the date there, the short way round.
      const p = where(e);
      if (!thrown || p.far < 0.5) return;
      const y = parts(day).y, jan = newYear(y), days = daysNow();
      return glideYear(Math.round(yearAt + half(p.turn - (yearAt - jan + 0.5) / days) * days));
    }
    let speed = 0;
    if (thrown && g.trail.length > 1 && !still()) {
      const [t0, p0] = g.trail[0]!, [t1, p1] = g.trail[g.trail.length - 1]!;
      if (t1 - t0 > 10 && performance.now() - t1 < 80) speed = (p1 - p0) / ((t1 - t0) / 1000);
    }
    glideYear(Math.round(yearAt + clamp(speed * 0.25, -30, 30)));
  };
  ring.addEventListener("pointerup", (e) => release(e, true));
  for (const type of ["pointercancel", "lostpointercapture"] as const) ring.addEventListener(type, (e) => release(e, false));
  ring.addEventListener("wheel", (e) => {
    e.preventDefault();
    const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 1 ? by * 33 : e.deltaMode === 2 ? by * 400 : by;
    stopAll();
    // A notch is three days.
    putYear(Math.round(yearAt) + (Math.round(clamp((px / 100) * 3, -10, 10)) || Math.sign(px)));
    say();
  }, { passive: false });
  ring.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    stopAll();
    putYear(Math.round(yearAt) + by);
    say();
  });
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

// ---- The northern lights: the line that says what is seen is also where the storm is chosen. ----
function lights(sight: AuroraSight) {
  $("lights-say").textContent = sight.seen
    ? `Northern lights ${sight.above ? "right above" : `to the ${sight.facing}`}`
    : sight.needs > 9 ? "Too far from the pole for northern lights"
    : !sight.dark ? "Too light for northern lights"
    : "No northern lights: the solar storm is too calm";
  $("lights-go").hidden = sight.seen || sight.needs > 7;
}
const STORMS: Record<string, string> = { "1": "Calm", "4": "Active", "7": "Storm" };
function setStorm(kp: string) {
  el.kp = kp;
  for (const b of $("storm").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.kp === kp));
  lights(el.sight);
}
/** Takes the time, and the date if it has to, to the nearest sky dark enough for northern lights,
 *  in plain sight: the year turns and the sun goes down, so it shows what they need. */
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
$("storm").addEventListener("click", (e) => {
  const kp = (e.target as HTMLElement).closest("button")?.dataset.kp;
  if (!kp) return;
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
