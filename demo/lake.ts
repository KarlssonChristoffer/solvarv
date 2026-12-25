// The controls of the lake. The headline is the control: "December 19, 14:01 in Stockholm" is a
// sentence whose month, day and place are words that can be pressed, each opening the smallest thing
// that does the job right under its line. The sun in the picture is the handle for the time of day:
// taken hold of, it goes with the hand, and the time runs that way for as long as it is held. A row
// of places to go takes the picture there in plain sight and says in a sentence what it did.

import { legs } from "./trip";
import { HIGHEST, ROUND } from "../src/tilt";
import type { AuroraSight } from "../src/aurora";
import type { Animal, SolvarvDay } from "../src/day";
import { moonName } from "../src/luna";
import type { SolvarvMonth } from "../src/month";
import { altitudes, clockTime, duration, isoDay, parseDay, summerTime, sunDay, wallClock, type DayNumber, type Place } from "../src/sun";
import { MINE } from "./find";
import { covered, foggy, outside } from "./out";

export type LakeNeeds = {
  /** Where the picture is, as it has it. */
  place: () => Place;
  /** The name of the place. */
  name: () => string;
  /** Something that the code for the picture says was changed, and has come to rest. */
  changed: () => void;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const parts = (d: number) => {
  const t = new Date(d * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), n: t.getUTCDate() };
};
/** The day number of a date. A day past the end of the month counts on into the next, so day 0 is the last of the month before. */
const dayOf = (y: number, m: number, n: number) => Date.UTC(y, m, n) / 86_400_000;
const daysIn = (y: number, m: number) => parts(dayOf(y, m + 1, 0)).n;
const named = (d: number) => `${MONTHS[parts(d).m]} ${parts(d).n}`;

/** What an animal in the picture is called. */
const ANIMALS: Record<Animal, string> = {
  skein: "Geese or cranes", swift: "Swift", gull: "Gull", raven: "Raven", osprey: "Osprey", swan: "Whooper swan", cygnet: "Cygnet",
  diver: "Diver", goldeneye: "Goldeneye", fox: "Fox", squirrel: "Squirrel", tit: "Tit", bullfinch: "Bullfinch", chaffinch: "Chaffinch",
  crow: "Crow", owl: "Owl", woodpecker: "Woodpecker", butterfly: "Butterfly", moth: "Moth", dragonfly: "Dragonfly", bee: "Bumblebee",
  "glow-worm": "Glow-worm",
};
const WAYS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** The sun has to be this far under the horizon, in degrees, before the picture shows northern lights. */
const DARK = -8;
/** How strong the storm is set, and the word the sentence has for it. */
const STORMS: Record<string, string> = { live: "as measured now", "1": "calm", "4": "active", "7": "strong", "9": "very strong" };

/** The storm the button for the northern lights sets, or "" where the one there is will do. One just strong enough puts them low at the
 *  horizon, so it takes a step more. In the far north they are there on most calm nights too, but then as a thin still line, and who
 *  presses the button wants to see them dance. Not stronger than it takes: a great storm moves them south, away from there. */
export function stormToShow(kp: number, needs: number): string {
  const least = Math.max(needs + 1.5, 3.5);
  return kp >= least ? "" : (["4", "7", "9"].find((k) => Number(k) >= least) ?? (kp < 9 ? "9" : ""));
}

export function lakeControls(el: SolvarvDay, o: LakeNeeds) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const lake = $("lake");
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const today = () => wallClock(Date.now(), o.place().timeZone);
  /** The place as the sentences have it: "in Stockholm", or "here" for the visitor's own. */
  const inPlace = () => (o.name() === MINE ? "here" : `in ${o.name()}`);
  const lightsName = () => (o.place().lat < 0 ? "southern lights" : "northern lights");
  const Lights = () => lightsName()[0]!.toUpperCase() + lightsName().slice(1);
  /** The name on the button, of which a phone shows the last word only. */
  const sayGoLights = () => ($("go-lights").textContent = Lights());

  // A picture that already has a date or a time keeps it.
  let day: DayNumber = el.hasAttribute("date") ? parseDay(el.date) : today().day;
  /** The date the headline says. On a trip to a date far off it is the one the picture has come to. */
  let shown = day;
  /** If the time or the date was moved off now. */
  let moved = day !== today().day || el.hasAttribute("time");
  let storm = "live";
  let settling = 0;
  /** Tells the page once things have come to rest, as its code is written from them. */
  const settle = () => {
    clearTimeout(settling);
    settling = window.setTimeout(o.changed, 250);
  };

  // ---- What the sun does on a day, worked out once a day and place. ----
  type Known = { curve: Float32Array; ahead: number; daylight: number };
  const known = new Map<string, Known>();
  function info(d: number): Known {
    const place = o.place(), key = `${place.lat},${place.lon},${place.timeZone},${d}`;
    let got = known.get(key);
    if (!got) {
      const steady = { ...place, steady: true };
      const curve = altitudes(d, steady, 288);
      got = { curve, ahead: summerTime(d, place.timeZone), daylight: sunDay(d, steady, curve).daylight };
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
    const place = o.place(), key = `${place.lat},${place.lon},${y}`;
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
  /** A dark minute on a date, as on the wall: the first deep dark one of the evening, else the darkest
   *  of the day. Null on a date whose night never gets the sun `under` degrees below the horizon. */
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
    if (!trip) shown = d;
    el.date = isoDay(d);
    say();
  }
  /** Writes the date into the sentence: the month and the day are its two words that can be pressed. */
  function sayDate() {
    const p = parts(shown);
    $("w-month").textContent = MONTHS[p.m]!;
    $("w-month").setAttribute("aria-label", `Month: ${MONTHS[p.m]}`);
    $("w-day").textContent = String(p.n);
    $("w-day").setAttribute("aria-label", `Day of the month: ${p.n}`);
    // The year is only said when it is not this one.
    $("w-year").textContent = p.y === parts(today().day).y ? "" : String(p.y);
    $("sun").textContent = sunSay(shown);
  }
  function say() {
    sayDate();
    sayWeather();
    if (open === "month") fill();
    if (open === "day") showMonth();
    mark();
    settle();
  }
  /** Writes the time into the sentence, as it runs. */
  function sayTime() {
    // Until the picture says its time, the one the page started with stands.
    if (el.minute === null) return;
    const text = clockTime(sunPace ? wrap(Math.round(sunAt)) : el.minute);
    const out = $("w-time");
    if (out.textContent !== text) out.textContent = text;
  }

  // ---- The moon, in a line of its own: what it looks like, and when it is up. In the dark the
  // picture turns to it, so the line says when that is worth waiting for. ----
  let moonSaid = "", moonAt = 0;
  function sayMoon(now = false) {
    const minute = el.minute;
    if (minute === null) return;
    // While the time runs it is worked out a few times a second, not every frame.
    const key = `${shown},${Math.floor(minute / 5)},${o.place().lat},${o.place().lon}`;
    if (key === moonSaid || (!now && performance.now() - moonAt < 200)) return;
    moonSaid = key;
    moonAt = performance.now();
    const here = el.moon(minute);
    if (!here) return;
    const up = here.altitude > 0;
    // When it next crosses the horizon, looked for through the day and night that follow.
    let turn: number | null = null;
    for (let m = minute + 5; m <= minute + 1440 && turn === null; m += 5) {
      if ((el.moon(m)!.altitude > 0) !== up) turn = m;
    }
    const name = moonName(here.age), moon = /moon$/i.test(name) ? name : `${name} moon`;
    const when = turn === null ? "" : `${clockTime(wrap(Math.round(turn / 5) * 5))}${turn >= 1440 ? " tomorrow" : ""}`;
    const text = turn === null ? `${moon}, ${up ? "up" : "down"} all day and night`
      : up ? `${moon}, up until ${when}` : `${moon}, rises at ${when}`;
    const out = $("moon-say");
    if (out.textContent !== text) out.textContent = text;
  }

  // ---- The picture is touched or playing by itself: then the controls follow it. ----
  let touched = false;
  el.addEventListener("pointerdown", () => {
    closePick();
    stopAll();
    touched = true;
    moved = true;
    $("sun-hold").classList.add("held");
    lake.classList.add("sun-used");
    // Before the picture hears of it: what runs by itself stops first, and then the hand has hold.
  }, true);
  addEventListener("pointerup", () => {
    if (!touched) return;
    touched = false;
    $("sun-hold").classList.remove("held");
    say();
  });
  el.addEventListener("keydown", () => {
    moved = true;
    say();
  });

  // ---- The date moves a day at a time, or the picture is given a date far off and goes there by
  // itself, in one even movement, as it then knows where it is going. The headline rolls through the
  // days the picture passes. ----
  /** A trip the picture is on: where to, when it has to be over at the latest, and what is done then. */
  let trip: { to: number; until: number; done?: () => void } | null = null;
  /** Where the picture was a frame ago on its trip, and when, and how fast it goes, in days a second. */
  let tripWas: { at: number; now: number } | null = null;
  let tripPace = 0;
  let yearRoll = 0;
  function glideYear(to: number, done?: () => void) {
    cancelAnimationFrame(yearRoll);
    moved = true;
    trip = { to, until: performance.now() + 4000, done };
    tripWas = null;
    tripPace = 0;
    setDay(to);
    const step = (now: number) => {
      if (!trip) return;
      const at = el.day;
      // A picture that is not drawn, as when it is out of sight, does not hold the trip up.
      const there = at === null || at === trip.to || still() || now > trip.until;
      const on = there ? trip.to : Math.round(at);
      if (at !== null) {
        if (tripWas && now > tripWas.now) tripPace = (at - tripWas.at) / ((now - tripWas.now) / 1000);
        tripWas = { at, now };
      }
      if (on !== shown) {
        shown = on;
        sayDate();
      }
      if (!there) return void (yearRoll = requestAnimationFrame(step));
      const { done } = trip;
      trip = null;
      // The moon was last said for a day on the way.
      moonSaid = "";
      say();
      done?.();
    };
    yearRoll = requestAnimationFrame(step);
  }
  /** Takes the date to a day that was picked. */
  function goTo(d: number) {
    stopAll();
    moved = true;
    el.look();
    if (d === day) return say();
    glideYear(d);
  }
  /** One day back or on, at once. */
  function stepDay(by: number) {
    moved = true;
    setDay(day + by);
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
  for (const [id, step] of [["w-day", stepDay], ["w-month", stepMonth]] as const) {
    $(id).addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (by === undefined || open) return;
      e.preventDefault();
      stopAll();
      step(by);
    });
  }

  // ---- A pressed word opens what changes it, right under its own line, and a choice closes it again. ----
  type Pick = "month" | "day" | "place" | "storm";
  const WORDS: Record<Pick, string> = { month: "w-month", day: "w-day", place: "w-place", storm: "w-storm" };
  /** The months and the storms are short lists. The day has the calendar, and the place its search. */
  const PANELS: Record<Pick, string> = { month: "pick", storm: "pick", day: "cal-pick", place: "place-pick" };
  let open: Pick | null = null;
  /** The word whose panel shut by itself a moment ago, so the press that shut it does not open it again. */
  let shut: { kind: Pick; at: number } | null = null;

  function closePick(back = false) {
    if (!open) return;
    const kind = open, word = $(WORDS[kind]);
    word.setAttribute("aria-expanded", "false");
    open = null;
    shut = { kind, at: performance.now() };
    $(PANELS[kind]).hidden = true;
    if (kind === "place") $("place-pick").querySelector("input")!.blur();
    if (back) word.focus({ preventScroll: true });
  }
  function openPick(kind: Pick, byKeys: boolean) {
    closePick();
    stopAll();
    open = kind;
    const word = $(WORDS[kind]), panel = $(PANELS[kind]);
    word.setAttribute("aria-expanded", "true");
    word.closest(".line")!.after(panel);
    if (kind === "day") showMonth();
    else if (kind !== "place") fill();
    panel.hidden = false;
    if (kind === "place") panel.querySelector("input")!.focus({ preventScroll: true });
    else if (byKeys && kind !== "day") panel.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  /** One choice in the open list. */
  function choice(label: string, on: boolean, act: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", () => {
      closePick(true);
      act();
    });
    return b;
  }
  function fill() {
    const pick = $("pick"), p = parts(day), all: HTMLElement[] = [];
    pick.className = `pop ${open}s`;
    if (open === "month") {
      // The twelve months of the year on show. The day of the month stays, or is the last of a shorter month.
      for (let m = 0; m < 12; m++) all.push(choice(MONTHS[m]!, m === p.m, () => goTo(dayOf(p.y, m, Math.min(p.n, daysIn(p.y, m))))));
    } else {
      for (const [kp, word] of Object.entries(STORMS).sort(([a], [b]) => (a === "live" ? -1 : b === "live" ? 1 : Number(a) - Number(b)))) {
        all.push(choice(word[0]!.toUpperCase() + word.slice(1), kp === storm, () => chooseStorm(kp)));
      }
    }
    pick.replaceChildren(...all);
  }
  /** The day is picked in solvarv's own month: each day is its own sky, as long as its light. It is made when first asked for. */
  let month: SolvarvMonth | null = null;
  function showMonth() {
    if (!month) {
      month = document.createElement("solvarv-month");
      month.addEventListener("solvarv-select", () => {
        const picked = month!.selected;
        closePick(true);
        if (picked !== null) goTo(picked);
      });
      $("cal-pick").append(month);
    }
    const place = o.place();
    month.lat = place.lat;
    month.lon = place.lon;
    month.timezone = place.timeZone;
    const iso = isoDay(day);
    if (month.getAttribute("selected") !== iso) month.setAttribute("selected", iso);
    if (month.getAttribute("month") !== iso.slice(0, 7)) month.setAttribute("month", iso.slice(0, 7));
  }
  for (const kind of Object.keys(WORDS) as Pick[]) {
    $(WORDS[kind]).addEventListener("click", (e) => {
      const just = shut?.kind === kind && performance.now() - shut.at < 400;
      if (open === kind) closePick();
      else if (!just) openPick(kind, !e.detail);
    });
  }
  // A press anywhere else, or Escape, closes it. The search for a place also closes when it is left.
  document.addEventListener("pointerdown", (e) => {
    const on = e.target as Element | null;
    if (open && !on?.closest?.(".pop, .word")) closePick();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) closePick(true);
  });
  $("place-pick").addEventListener("focusout", () => {
    if (open === "place") closePick();
  });

  /** The handle, which lies on the sun in the picture. After dark a ring shows where it is; by day the sun does. */
  function placeSun() {
    const spot = el.sunSpot, hold = $("sun-hold");
    if (!spot) return void (hold.style.opacity = "0");
    const box = lake.getBoundingClientRect(), down = spot.altitude < -0.833;
    // After dark the picture turns to the moon, little by little as the light goes: the one handle
    // rises with it from the horizon to the moon, straight up, and comes down again before dawn.
    const moon = down ? el.moon() : null, over = moon?.turned ?? 0, onMoon = over > 0.5;
    // The handle does not fly across the picture while it turns: it goes out where the sun went down
    // and comes on again on the moon when the picture is nearly there. Held, it is never put out.
    const x = clamp(down && onMoon && moon ? moon.x : spot.x, 0.06, 0.94) * box.width;
    const y = (down ? (onMoon && moon ? moon.y : 0.64) : spot.y) * box.height;
    // On a trip through the dates the moon races round the sky, and the handle does not chase it.
    const seen = trip && down && over > 0.18 ? 0 : !down || hold.classList.contains("held") ? 1 : Math.max(clamp(1 - over / 0.18, 0, 1), clamp((over - 0.8) / 0.2, 0, 1));
    // While a day rolls by the sun goes out of the picture on one side and comes in again on the other, and its handle with it.
    const rolls = el.day !== null && !Number.isInteger(el.day) && !hold.classList.contains("held");
    const inside = rolls ? clamp((0.52 - Math.abs((down && onMoon && moon ? moon.x : spot.x) - 0.5)) / 0.08, 0, 1) : 1;
    hold.style.opacity = (seen * inside).toFixed(2);
    hold.style.visibility = seen * inside < 0.05 ? "hidden" : "visible";
    hold.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    hold.classList.toggle("day", !down);
    hold.classList.toggle("moon", down && onMoon);
    hold.classList.toggle("down", down && !onMoon);
    const hint = `Hold the ${onMoon ? "moon" : "sun"} and pull to a side`;
    if ($("sun-hint").textContent !== hint) $("sun-hint").textContent = hint;
    const text = el.minute === null ? "" : clockTime(sunPace ? wrap(Math.round(sunAt)) : el.minute);
    // On a trip the date stands by the sun too, so the eye that follows the sun sees both change.
    const more = hold.classList.contains("led") ? named(shown) : onMoon ? "moon" : down ? "sun is down" : "";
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

  // ---- The sun is a handle. Take hold of it and pull to a side: the sun stays in its place, a line
  // shows the pull, and the time runs that way, faster the further, for as long as it is held, past
  // midnight into the next day. The picture does not turn to the moon meanwhile. The
  // arrows beside it run the time at a steady pace, and a short press on one is a quarter of an hour. ----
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
      setDay(day + by);
    }
    el.hold(sunAt, true);
  }
  {
    const hold = $("sun-hold"), knob = hold.querySelector("b")!;
    /** As when a page is scrolled with the middle button held: the sun stays where it is, and the time
     *  runs at a pace set by how far the hand is from where it took hold. Gently: a quarter of an hour
     *  a second at 50 points, half an hour at 100, an hour and a quarter at 200, and four hours at the
     *  most, so a small move of the hand is a small change. */
    const pace = (dx: number) => {
      const far = Math.max(0, Math.abs(dx) - 8);
      return Math.sign(dx) * Math.min(240, 0.25 * far + 0.0006 * far * far);
    };
    const pull = hold.querySelector("u")!;
    /** The line from the sun to the hand, which shows how hard the time is pulled and which way. */
    const drawn = (dx: number) => {
      const far = Math.max(0, Math.abs(dx) - 40);
      pull.style.width = `${far}px`;
      pull.style.transform = `translateX(${dx < 0 ? -40 - far : 40}px)`;
      pull.classList.toggle("back", dx < 0);
      pull.style.opacity = far ? "1" : "0";
    };
    let grip: { id: number; x: number; way: number; steady: number; at: number } | null = null;
    const take = (e: PointerEvent, side: number) => {
      if (e.button || el.minute === null) return;
      e.preventDefault();
      closePick();
      stopAll();
      el.hold(undefined, true);
      moved = true;
      sunAt = el.minute;
      // The sun goes the way it is pulled. Which way is later depends on the place and the season, and stays the same
      // for as long as it is held.
      const way = el.heading, steady = side * way;
      sunPace = steady;
      grip = { id: e.pointerId, x: e.clientX, way, steady, at: performance.now() };
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
      hold.classList.add("held");
      lake.classList.add("sun-used");
    };
    const drop = (e: PointerEvent) => {
      if (!grip || e.pointerId !== grip.id) return;
      // A short press on an arrow is one step of a quarter of an hour.
      if (grip.steady && performance.now() - grip.at < 220) sunAt = Math.round(sunAt / 15) * 15 + Math.sign(grip.steady) * 15;
      grip = null;
      sunPace = 0;
      drawn(0);
      hold.classList.remove("held");
      el.hold(wrap(sunAt));
      say();
    };
    knob.addEventListener("pointerdown", (e) => take(e, 0));
    knob.addEventListener("pointermove", (e) => {
      if (!grip || e.pointerId !== grip.id || grip.steady) return;
      const dx = e.clientX - grip.x;
      drawn(dx);
      sunPace = pace(dx) * grip.way;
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
  /** The date it is on its way to, which may be a day off the one the date runs to. */
  let bound: number | null = null;
  /** `by` is how far the time runs to get there, back if below 0. Where it passes midnight, so does the date, to `d`. */
  function sweepTo(d: number, m: number, by: number, done: () => void) {
    cancelAnimationFrame(sweep);
    const from = m - by, start = performance.now(), long = still() ? 0 : clamp(Math.abs(by) * 4, 700, 2400);
    const step = (now: number) => {
      const t = long ? Math.min(1, (now - start) / long) : 1;
      const at = from + by * t * t * (3 - 2 * t);
      if (day !== d && (t >= 1 || (by > 0 ? at >= 0 : at < 1440))) setDay(d);
      if (t < 1) {
        el.hold(wrap(at), "led");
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
   *  path rises or sinks day by day, then the hours run, on past midnight if that is the nearer way. All the
   *  while the date stands by the sun, and the camera makes one turn to what there is to see at the end.
   *  With `stay` the hour is left as it is. */
  function travel(d: number, m: number, done?: () => void, stay = false) {
    stopAll();
    moved = true;
    const hold = $("sun-hold");
    hold.classList.add("led");
    const arrived = () => {
      leading = false;
      bound = null;
      ledOff = window.setTimeout(() => hold.classList.remove("led"), 1800);
      say();
      done?.();
    };
    // The sun keeps its place in the day while the date runs, also where the clocks are changed on
    // the way: else it would go an hour one way with the date and then back with the hours.
    const from = wrap((el.minute ?? m) - info(day).ahead + info(d).ahead);
    const { start, by } = stay ? { start: d, by: 0 } : legs(day, d, from, m);
    const hours = () => (stay ? arrived() : sweepTo(d, m, by, arrived));
    leading = true;
    bound = d;
    if (start !== day && !stay) el.hold();
    // The camera turns at once to what will be there.
    if (stay) el.look();
    else el.look(m, d, by);
    if (start === day) hours();
    else glideYear(start, hours);
  }
  /** If a trip is leading the time to where it goes. */
  let leading = false;
  /** Whatever runs by itself stops where it is. */
  function stopAll() {
    cancelAnimationFrame(yearRoll);
    if (trip) {
      // The picture stops a little further on than it has come, so it slows down and does not halt, and never past where it was going.
      const at = el.day, to = trip.to;
      trip = null;
      const on = at === null ? day : Math.round(at + clamp(tripPace * 0.12, -30, 30));
      setDay(at === null ? day : at < to ? Math.min(to, on) : Math.max(to, on));
    }
    cancelAnimationFrame(sweep);
    sweep = 0;
    if (leading) el.hold();
    leading = false;
    bound = null;
    clearTimeout(ledOff);
    $("sun-hold").classList.remove("led");
    if (el.playing) el.pause();
    $("lights-note").textContent = "";
    pressed();
  }
  function pressed() {
    // Its words say what a press does, so it is not also a pressed button. It keeps the lit look while it plays.
    $("b-day").classList.toggle("strong", el.playing);
    $("b-day").querySelector("span")!.firstChild!.textContent = el.playing ? "Stop" : "Play";
    $("b-day").querySelector("path")!.setAttribute("d", el.playing ? "M3.5 3.5h9v9h-9z" : "M4.5 2.6v10.8L13.4 8z");
  }
  $("b-day").hidden = still();
  $("b-day").addEventListener("click", () => {
    const on = el.playing;
    closePick();
    stopAll();
    if (on) return;
    moved = true;
    el.play(14, 1);
    pressed();
    say();
  });
  /** Lets go of the time, so the picture follows the clock again. */
  function follow() {
    el.removeAttribute("time");
    el.removeAttribute("now");
    el.setAttribute("now", "");
  }

  // ---- Places to go. One press on a name goes there in plain sight, and a sentence says what is on show. ----
  const row = $("row");
  /** The pressed one of the row is what the picture shows: now, the northern lights, or the date of the
   *  longest or the shortest day. */
  const isNow = () => !moved && !cleared && storm === "live";
  function mark() {
    const at = bound ?? day, { long, short } = turnsOf(parts(at).y);
    const on: Record<string, boolean> = { now: isNow(), lights: el.sight.seen && !covered(el.weather), long: moved && at === long, short: moved && at === short };
    for (const b of row.querySelectorAll<HTMLElement>("[data-to]")) {
      const is = String(!!on[b.dataset.to!]);
      if (b.getAttribute("aria-pressed") !== is) b.setAttribute("aria-pressed", is);
    }
  }
  function go(id: string) {
    closePick();
    if (id === "lights") return showLights();
    const already = isNow();
    cloudsBack();
    if (id === "now") {
      // Now is the sky as it is, so the solar activity goes back to what is measured too.
      if (storm !== "live") setStorm("live");
      const now = today();
      travel(now.day, Math.floor(now.minute), () => {
        moved = false;
        follow();
        say();
      });
      // A press that has nowhere to go says so, or it looks as if the button is broken.
      if (already) $("lights-note").textContent = `This is already now ${inPlace()}.${foggy(el.weather) ? " The fog hides most of the view." : ""}`;
      return;
    }
    const y = parts(day).y, d = turnsOf(y)[id === "long" ? "long" : "short"], k = info(d);
    // The longest day is shown at its middle, or where the sun does not set, at the lowest it gets.
    const never = id === "long" ? k.daylight >= 1439 : k.daylight === 0;
    const m = wall(k, turnOf(k.curve, !(id === "long" && never)));
    travel(d, m);
    const which = `${named(d)} is the ${id === "long" ? "longest" : "shortest"} day of the year ${inPlace()}`;
    $("lights-note").textContent = id === "long"
      ? never ? `${which}: the sun does not set. This is the lowest it gets, at ${clockTime(m)}.`
        : `${which}, with ${duration(k.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`
      : never ? `${which}: the sun does not rise. This is the lightest it gets, at ${clockTime(m)}.`
        : `${which}, with ${duration(k.daylight)} of sun. This is the middle of it, at ${clockTime(m)}.`;
  }
  row.addEventListener("click", (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-to]")?.dataset.to;
    if (!id) return;
    unfold(false);
    go(id);
  });
  // On a phone the places wait behind one button, so that they do not lie over the picture.
  const goto = $("b-goto");
  function unfold(on: boolean, back = false) {
    goto.ariaExpanded = String(on);
    row.classList.toggle("open", on);
    if (back) goto.focus();
  }
  goto.addEventListener("click", () => {
    closePick();
    unfold(goto.ariaExpanded !== "true");
  });
  document.addEventListener("pointerdown", (e) => {
    if (!(e.target as Element | null)?.closest?.("#row, #b-goto")) unfold(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && goto.ariaExpanded === "true") unfold(false, true);
  });
  el.addEventListener("solvarv-time", () => {
    pressed();
    settle();
  });

  // ---- The northern lights, in words: a sentence says what is seen and why, the storm is one word of
  // it that can be changed, and one press on their name goes to where they show. ----
  function lights(sight: AuroraSight) {
    // With the weather of today the picture hides them behind the clouds, so the words say so too.
    const cloud = el.weather?.cloud ?? 0;
    $("lights-say").textContent = sight.seen
      ? `${Lights()} ${sight.above ? "right above" : `to the ${sight.facing}`}${covered(el.weather) ? ", but the clouds hide them" : cloud > 0.6 ? ", in the gaps in the clouds" : ""}.`
      : sight.needs > 9 ? `Too far from the pole for ${lightsName()}.`
      : !sight.dark ? `No ${lightsName()} now: the sky is too light.`
      : `No ${lightsName()} now: they need more solar activity.`;
    // The storm is only spoken of once it has been set to something: until then it is as measured.
    $("storm-say").hidden = sight.needs > 9 || storm === "live";
    // A phone folds this line away with the longer notes, unless it has something to report.
    $("lights-say").parentElement!.classList.toggle("news", sight.seen || storm !== "live");
    mark();
  }
  function setStorm(kp: string) {
    storm = kp;
    el.kp = kp;
    $("w-storm").textContent = STORMS[kp] ?? `${kp} of 9`;
    lights(el.sight);
    settle();
  }
  /** Takes the time, and the date if it has to, to the nearest sky dark enough for the lights, in
   *  plain sight. Returns the sentence that says what was done. */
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
    const stay = d !== day && minute !== null && there.curve[Math.round(clamp(minute - there.ahead, 0, 1435) / 5)]! <= DARK - 2;
    travel(d, m, undefined, stay);
    return d === from ? `${Lights()} need a dark sky, so the time moved to ${clockTime(m)}.`
      : stay ? `The nights around ${named(from)} are too light for ${lightsName()}, so the date moved to ${named(d)}.`
      : `The nights around ${named(from)} are too light for ${lightsName()}, so the date moved to ${named(d)} and the time to ${clockTime(m)}.`;
  }
  /** Whatever stands in the way of the lights is put right, and the line under says what was done. */
  let cleared = false;
  /** The weather is that of the day again, after the sky was cleared for the lights. */
  function cloudsBack() {
    if (!cleared) return;
    cleared = false;
    el.weather = null;
  }
  function showLights() {
    closePick();
    const sight = el.sight, note = $("lights-note");
    if (sight.needs > 9) {
      stopAll();
      note.textContent = `${o.name() === MINE ? "This place" : o.name()} is too far from the pole: ${lightsName()} do not reach this sky, even when the sun is at its most active.`;
      return;
    }
    const said: string[] = [];
    // The button is there to show the lights, so the sky is cleared for them: under today's clouds, or
    // in rain or snow, there would be nothing to see.
    const w = el.weather, cloud = w?.cloud ?? 0;
    if (!cleared && (!w || cloud > 0.25 || w.rain > 0 || w.snowfall > 0)) {
      cleared = true;
      el.weather = w ? { cloud: 0.05, rain: 0, snowfall: 0, wind: Math.min(w.wind, 3), temperature: w.temperature, snow: w.snow } : { cloud: 0.05, rain: 0, snowfall: 0, wind: 2 };
      if (cloud > 0.25) said.push(`The clouds were cleared away so the ${lightsName()} show.`);
    // A storm that was chosen by hand is left as it is while its lights are in sight.
    } else if (sight.seen && (storm !== "live" || !stormToShow(sight.kp, sight.needs))) return el.look();
    const raised = stormToShow(sight.kp, sight.needs);
    if (raised) setStorm(raised);
    if (!el.sight.dark) said.push(toDark());
    else {
      stopAll();
      el.look();
    }
    if (raised) said.push(`${Lights()} ${said.length ? "also " : ""}need an active sun, so solar activity was set to ${STORMS[raised]}.`);
    note.textContent = said.join(" ");
    mark();
  }
  el.addEventListener("solvarv-aurora", (e) => lights((e as CustomEvent<AuroraSight>).detail));
  function chooseStorm(kp: string) {
    stopAll();
    setStorm(kp);
    el.look();
    // Asking for a storm is asking to see the lights: if the sky is too light for them, it goes dark.
    const sight = el.sight;
    if (kp !== "live" && Number(kp) >= sight.needs && !sight.dark) $("lights-note").textContent = toDark();
  }

  // ---- What it is like out, while the picture shows this very moment. ----
  function weather() {
    sayWeather();
    lights(el.sight);
  }
  function sayWeather() {
    const w = cleared ? null : el.weather;
    $("now-text").hidden = moved;
    $("now-text").textContent = w
      ? `. Now ${Number.isFinite(w.temperature) ? `${Math.round(w.temperature)}° and ` : ""}${outside(w)}.`
      : "";
  }
  el.addEventListener("solvarv-weather", weather);

  // ---- Looking around. The time is held, and a layer over the picture takes the hand: a pull turns
  // the camera and the picture goes with it, the wheel and two fingers zoom in towards where they
  // are, and an animal that is pointed at is named. Done, or Escape, gives the picture back. ----
  type Look = NonNullable<SolvarvDay["peeking"]>;
  const layer = $("look"), view = $("look-view"), name = $("look-name");
  /** Where it was last asked to look, which the picture is on its way to. Null when one does not look around. */
  let look: Look | null = null;
  /** The place in what is seen that an animal is looked for at, in parts from the top left, and until when. A finger is less exact. */
  let pointed: { x: number; y: number; until: number; finger: boolean } | null = null;
  /** The mouse, while it is over the picture: the keys zoom towards it. */
  let mouse: { x: number; y: number } | null = null;
  /** What is down on the picture, where it went down and is now. */
  const hands = new Map<number, { x: number; y: number }>();
  /** How one hand has moved since it went down: to tell a tap from a pull, and how fast it let go. */
  let grip = { far: 0, two: false, trail: [] as [number, number, number][] };

  function ask(to: Look) {
    // Not past the water or straight up, or the hand would have to come all that way back.
    to.up = clamp(to.up, 0.5 / to.zoom, HIGHEST - 0.5 / to.zoom);
    look = to;
    el.peek({ ...to });
  }
  /** A pull of so many pixels: the picture goes with the hand. */
  function pull(dx: number, dy: number) {
    const { height } = view.getBoundingClientRect(), { turn, up, zoom } = look!;
    ask({ turn: turn - dx / height / zoom / ROUND, up: up + dy / height / zoom, zoom });
  }
  /** Zooms so that the place at `x`, `y` of what is seen stays where it is. */
  function zoomAt(x: number, y: number, to: number) {
    const { width, height } = view.getBoundingClientRect(), { turn, up, zoom } = look!;
    const next = clamp(to, 1, 8), by = 1 / zoom - 1 / next;
    ask({ turn: turn + ((x - 0.5) * (width / height) * by) / ROUND, up: up + (0.5 - y) * by, zoom: next });
  }
  /** A place on the screen in parts of the picture. */
  function spot(e: { clientX: number; clientY: number }) {
    const box = view.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  }

  /** Says which animal is where one points, beside it, or nothing. */
  function sayAnimal() {
    let found: ReturnType<SolvarvDay["within"]> = null;
    if (pointed && performance.now() < pointed.until && el.peeking && el.peeking.zoom > 1.05) {
      const { width, height } = view.getBoundingClientRect();
      // Round a finger too, as far as it may be off.
      const slip = pointed.finger ? [[0, 0], [0, -18], [0, 18], [-18, 0], [18, 0]] : [[0, 0]];
      for (const [dx, dy] of slip) if (!found) found = el.within(pointed.x + dx! / width, pointed.y + dy! / height);
      if (found) {
        name.textContent = ANIMALS[found.kind];
        name.hidden = false;
        const half = (name.offsetWidth || 0) / 2 + 8, above = (found.y - found.size) * height - 8;
        // Under it where there is no room above.
        const under = above < (name.offsetHeight || 0) + 8;
        const top = clamp(under ? (found.y + found.size) * height + 8 : above, 8, height - 8);
        name.style.left = `${clamp(found.x * width, half, width - half).toFixed(1)}px`;
        name.style.top = `${top.toFixed(1)}px`;
        name.style.translate = under ? "-50% 0" : "-50% -100%";
        // A tapped animal is gone along with while it moves.
        if (pointed.finger) pointed = { ...pointed, x: found.x, y: found.y };
      }
    }
    if (!found) name.hidden = true;
  }

  function startLook() {
    if (look || el.minute === null) return;
    closePick();
    stopAll();
    el.peek({});
    look = { ...el.peeking! };
    pointed = mouse = null;
    hands.clear();
    name.hidden = true;
    layer.hidden = false;
    lake.classList.add("looking");
    sayWay();
    view.focus({ preventScroll: true });
  }
  function endLook(back = false) {
    if (!look) return;
    look = null;
    pointed = null;
    hands.clear();
    name.hidden = true;
    el.peek(null);
    layer.hidden = true;
    lake.classList.remove("looking");
    if (back) $("b-look").focus({ preventScroll: true });
    say();
  }
  function sayWay() {
    const at = el.peeking;
    if (!at) return;
    const text = `Looking ${WAYS[Math.round(at.turn * 8) % 8]}`;
    if ($("look-way").textContent !== text) $("look-way").textContent = text;
  }
  el.addEventListener("solvarv-peek", sayWay);
  $("b-look").addEventListener("click", startLook);
  $("look-done").addEventListener("click", () => endLook(true));

  view.addEventListener("pointerdown", (e) => {
    if (!look || e.button) return;
    e.preventDefault();
    view.focus({ preventScroll: true });
    try { view.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured. */ }
    if (!hands.size) {
      grip = { far: 0, two: false, trail: [[e.timeStamp, e.clientX, e.clientY]] };
      // A picture that still glides stops under the hand.
      ask({ ...el.peeking! });
    } else grip.two = true;
    hands.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  view.addEventListener("pointermove", (e) => {
    if (!look) return;
    const had = hands.get(e.pointerId);
    if (e.pointerType === "mouse") {
      mouse = spot(e);
      pointed = hands.size ? null : { ...mouse, until: Infinity, finger: false };
    }
    if (!had) return sayAnimal();
    const now = { x: e.clientX, y: e.clientY };
    if (hands.size === 1) {
      grip.far += Math.abs(now.x - had.x) + Math.abs(now.y - had.y);
      grip.trail.push([e.timeStamp, now.x, now.y]);
      while (grip.trail.length > 2 && e.timeStamp - grip.trail[0]![0] > 90) grip.trail.shift();
      hands.set(e.pointerId, now);
      pointed = null;
      pull(now.x - had.x, now.y - had.y);
    } else {
      // Two fingers: what is between them goes along, and grows as they part.
      const other = [...hands].find(([id]) => id !== e.pointerId)![1];
      const apart = (a: typeof other) => Math.hypot(a.x - other.x, a.y - other.y);
      const was = apart(had), is = apart(now);
      hands.set(e.pointerId, now);
      pull((now.x - had.x) / 2, (now.y - had.y) / 2);
      const mid = spot({ clientX: (now.x + other.x) / 2, clientY: (now.y + other.y) / 2 });
      if (was > 0) zoomAt(mid.x, mid.y, look.zoom * (is / was));
    }
    sayAnimal();
  });
  view.addEventListener("pointerup", (e) => {
    if (!look || !hands.delete(e.pointerId)) return;
    if (hands.size) {
      // The finger that stays goes on alone, from where it is.
      grip.trail = [];
      return;
    }
    if (grip.two) return;
    if (grip.far < (e.pointerType === "mouse" ? 4 : 10)) {
      pointed = { ...spot(e), until: e.pointerType === "mouse" ? Infinity : performance.now() + 3000, finger: e.pointerType !== "mouse" };
      return sayAnimal();
    }
    // Let go while it moves, and it goes on a quarter of a second of that, and comes softly to rest.
    const first = grip.trail[0], last = grip.trail[grip.trail.length - 1];
    if (still() || !first || !last || last[0] - first[0] <= 10 || e.timeStamp - last[0] >= 80) return;
    const on = 250 / (last[0] - first[0]), { height } = view.getBoundingClientRect();
    // Never so far that the picture takes it for a long way to go.
    const wide = 0.07 * ROUND * look.zoom * height, high = (0.3 * height) / look.zoom;
    pull(clamp((last[1] - first[1]) * on, -wide, wide), clamp((last[2] - first[2]) * on, -high, high));
  });
  for (const type of ["pointercancel", "lostpointercapture"]) view.addEventListener(type, (e) => hands.delete((e as PointerEvent).pointerId));
  view.addEventListener("pointerleave", (e) => {
    if ((e as PointerEvent).pointerType !== "mouse" || hands.size) return;
    mouse = pointed = null;
    sayAnimal();
  });
  view.addEventListener("contextmenu", (e) => e.preventDefault());
  layer.addEventListener("wheel", (e) => {
    if (!look) return;
    // The page stays where it is. A pinch on a trackpad comes as a wheel with Ctrl, in small steps.
    e.preventDefault();
    const by = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 0.01 : 0.002);
    const at = spot(e);
    zoomAt(at.x, at.y, look.zoom * Math.exp(-clamp(by, -0.5, 0.5)));
    mouse = at;
    pointed = { ...at, until: Infinity, finger: false };
  }, { passive: false });
  // Safari on a Mac says a pinch in its own way, and would else zoom the whole page.
  let pinched = 1;
  layer.addEventListener("gesturestart", (e) => {
    e.preventDefault();
    pinched = look?.zoom ?? 1;
  });
  layer.addEventListener("gesturechange", (e) => {
    e.preventDefault();
    const { scale, clientX, clientY } = e as Event & { scale: number; clientX: number; clientY: number };
    // On a touch screen the two fingers are followed already.
    if (!look || hands.size) return;
    const at = spot({ clientX, clientY });
    zoomAt(at.x, at.y, pinched * scale);
  });
  document.addEventListener("keydown", (e) => {
    if (!look || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") return endLook(true);
    const { turn, up, zoom } = look, at = mouse ?? { x: 0.5, y: 0.5 };
    const turned = (by: number) => ask({ turn: turn + by / zoom / ROUND, up, zoom });
    const raised = (by: number) => ask({ turn, up: up + by / zoom, zoom });
    const acts: Record<string, () => void> = {
      ArrowLeft: () => turned(-0.25), ArrowRight: () => turned(0.25), ArrowUp: () => raised(0.12), ArrowDown: () => raised(-0.12),
      "+": () => zoomAt(at.x, at.y, zoom * 1.5), "=": () => zoomAt(at.x, at.y, zoom * 1.5),
      "-": () => zoomAt(at.x, at.y, zoom / 1.5), _: () => zoomAt(at.x, at.y, zoom / 1.5),
      // Space would take the page on from under the look round. On the button it presses it.
      ...(e.target === $("look-done") ? {} : { " ": () => {} }),
    };
    const act = acts[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });

  // ---- The picture is only followed while it is in sight. ----
  let seen = false, looping = 0;
  /** Asked for before the picture had drawn: then it goes to the lights as soon as it has. */
  let wanted = false;
  function frame() {
    looping = 0;
    if (!seen) return;
    placeSun();
    runSun();
    sayTime();
    sayMoon();
    if (look) sayAnimal();
    if (wanted && el.minute !== null) {
      wanted = false;
      showLights();
    }
    looping = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting;
    // Left behind, it does not stay held.
    if (!seen) endLook();
    if (seen && !looping) looping = requestAnimationFrame(frame);
  }).observe(lake);

  /** The place the words were last written for. */
  let at = `${o.name()},${o.place().lat},${o.place().lon},${o.place().timeZone}`;
  el.toggleAttribute("live", true);
  el.kp = "live";
  if (!el.hasAttribute("time")) follow();
  setDay(day);
  $("w-place").textContent = o.name();
  sayGoLights();
  lights(el.sight);
  weather();

  // The picture's date is the only one there is. Whatever else gives it another, the headline and the
  // buttons go along.
  new MutationObserver(() => {
    const d = parseDay(el.date);
    if (d === day) return;
    // What is stopped first puts the date where the picture has come to, so the new one is given after it.
    stopAll();
    el.look();
    if (d !== today().day) moved = true;
    setDay(d);
  }).observe(el, { attributeFilter: ["date"] });

  return {
    /** The date on show. */
    get date() { return day; },
    /** The minute that was chosen, as on the wall. Null follows the clock. */
    get minute() { return moved ? el.minute : null; },
    /** The strength of the storm that was chosen. Null is the one measured last. */
    get storm() { return storm === "live" ? null : storm; },
    /** The place was changed. */
    placed() {
      const place = o.place(), now = `${o.name()},${place.lat},${place.lon},${place.timeZone}`;
      if (now === at) return;
      at = now;
      closePick();
      endLook();
      stopAll();
      el.look();
      $("w-place").textContent = o.name();
      sayGoLights();
      if (!moved) setDay(today().day);
      else say();
      lights(el.sight);
    },
    /** Goes to where the northern lights show. */
    lights() {
      endLook();
      if (el.minute === null) wanted = true;
      else showLights();
    },
  };
}
export type Lake = ReturnType<typeof lakeControls>;
