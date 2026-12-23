import { expect, test } from "vitest";
import { legs } from "../demo/trip";
import { Gaze } from "../src/gaze";
import { summerTime, sunAzimuth } from "../src/sun";

// The day view itself, without a page round it: only its clock is run, 60 times a second, and the way it looks is read
// from what it tells the shader. So what is tested is what the picture does and not how it is worked out.
const attributes = new WeakMap<object, Map<string, string>>();
class Bare {
  isConnected = false;
  getAttribute(name: string) { return attributes.get(this)?.get(name) ?? null; }
  hasAttribute(name: string) { return this.getAttribute(name) !== null; }
  setAttribute(name: string, value: string) {
    const all = attributes.get(this) ?? new Map<string, string>(), old = all.get(name) ?? null;
    attributes.set(this, all.set(name, value));
    (this as unknown as { attributeChangedCallback(n: string, o: string | null, v: string): void }).attributeChangedCallback(name, old, value);
  }
  closest() { return null; }
  dispatchEvent() { return true; }
}
Object.assign(globalThis, {
  HTMLElement: Bare,
  matchMedia: () => ({ matches: false }),
  ResizeObserver: class { observe() {} },
});
const { SolvarvDay } = await import("../src/day");

type Hold = (minute?: number, pulled?: boolean | "led") => void;
type Inner = { root: unknown; step(passed: number, first: boolean): unknown; extra(gl: unknown, p: unknown): void; hold: Hold; look?: (minute?: number) => void; moon(): { turned: number } };

/** A day view at rest, and the ways it looks from there on, in degrees. */
function view(date: string, minute: number, set: Record<string, string> = {}, weather: object | null = { cloud: 0.05, rain: 0, snowfall: 0, wind: 2 }) {
  const el = new SolvarvDay();
  const inner = el as unknown as Inner;
  Object.defineProperties(el, { refresh: { value: () => {} }, works: { value: true }, onShow: { value: true } });
  const scene = { clientWidth: 1680, clientHeight: 1266 };
  // Nothing is written on the picture: its labels are not there.
  inner.root = { querySelector: (what: string) => (what === ".scene" ? scene : null), querySelectorAll: () => [] };
  for (const [name, value] of Object.entries({ lat: "59.33", lon: "18.07", date, kp: "0", ...set })) el.setAttribute(name, value);
  (el as { weather: unknown }).weather = weather;
  const facing = () => {
    let look = NaN;
    const gl = new Proxy({}, { get: () => (at: string, value: number) => { if (at === "uLook") look = (value / 6.4) * 360; } });
    try { inner.extra(gl, { at: (name: string) => name }); } catch (error) { if (Number.isNaN(look)) throw error; }
    return look;
  };
  const run = (seconds: number, each?: (t: number) => void) => {
    const ways = [facing()];
    for (let i = 0; i < seconds * 60; i++) {
      each?.(i / 60);
      inner.step(1 / 60, false);
      ways.push(facing());
    }
    return ways;
  };
  inner.step(0, true);
  inner.hold(minute);
  run(9);
  // Whoever leads the time lets the camera go where it likes.
  const free = (to?: number) => inner.look?.(to);
  return { el, inner, run, free, facing };
}
const steps = (ways: number[]) => ways.slice(1).map((w, i) => w - ways[i]!);
/** How far it went in all, and how far it got. */
const path = (ways: number[]) => steps(ways).reduce((all, by) => all + Math.abs(by), 0);
const net = (ways: number[]) => Math.abs(ways.at(-1)! - ways[0]!);
const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
/** The most it changes speed by from one picture to the next, in degrees a second. */
const jolt = (ways: number[]) => Math.max(...steps(steps(ways)).map((by) => Math.abs(by) * 60));

test("another month at night takes the camera to the moon there without a way round", () => {
  const { el, run, free, inner } = view("2026-12-21", 18 * 60 + 28);
  expect(inner.moon().turned).toBe(1);
  free();
  el.setAttribute("date", "2026-11-21");
  const ways = run(8);
  expect(inner.moon().turned).toBe(1);
  expect(path(ways)).toBeLessThan(net(ways) + 3);
});

test("from the moon to the northern lights it goes the short way", () => {
  const { el, run, free, facing } = view("2026-12-21", 18 * 60 + 28);
  const from = facing();
  free();
  el.setAttribute("kp", "7");
  const ways = run(8);
  expect(apart(facing(), 0)).toBeLessThan(1);
  expect(path(ways)).toBeLessThan(apart(from, 0) + 3);
});

test("a day that rolls by does not throw the camera when it is taken hold of", () => {
  const { el, run, inner } = view("2026-12-21", 11 * 60 + 45);
  el.setAttribute("date", "2026-12-22");
  run(0.6);
  inner.hold(undefined, true);
  const ways = run(1);
  expect(Math.max(...steps(ways).map(Math.abs))).toBeLessThan(1);
});

test("let go of in the dark, the camera stays where it was left", () => {
  const { run, inner, free } = view("2026-12-21", 13 * 60);
  inner.hold(undefined, true);
  run(1.5, (t) => inner.hold(13 * 60 + Math.min(1, t) * 330, true));
  inner.hold(18 * 60 + 30);
  run(0.3);
  expect(path(run(8))).toBeLessThan(2);
  // And it still goes to the moon when it may.
  free();
  run(8);
  expect(inner.moon().turned).toBe(1);
});

test("a turn stops in the hand, and does not go on when it is let go of", () => {
  const { el, run, inner, facing } = view("2026-12-21", 18 * 60 + 28);
  inner.look?.();
  el.setAttribute("kp", "7");
  run(1.3);
  inner.hold(undefined, true);
  const at = facing();
  run(1);
  inner.hold(18 * 60 + 28);
  run(6);
  expect(apart(facing(), at)).toBeLessThan(1);
  expect(apart(at, 0)).toBeGreaterThan(20);
});

test("a rainbow that is looked at is not swung away from by the hand", () => {
  const { run, inner, facing } = view("2026-09-22", 15 * 60, {}, { cloud: 0.3, rain: 3, snowfall: 0, wind: 3 });
  const before = facing();
  run(1);
  inner.hold(undefined, true);
  const ways = run(3);
  expect(apart(before, facing())).toBeLessThan(1);
  expect(path(ways)).toBeLessThan(2);
});

test("pulled out of the night, the camera leaves the northern lights for the sun", () => {
  const { run, inner, facing } = view("2026-12-22", 17 * 60, { kp: "7" });
  expect(apart(facing(), 0)).toBeLessThan(1);
  inner.hold(undefined, true);
  run(5, (t) => inner.hold(17 * 60 - Math.min(1, t / 2.5) * 355, true));
  expect(apart(facing(), 170)).toBeLessThan(5);
});

test("time led out of the night turns the camera at once and in one go", () => {
  const { run, inner, facing, free } = view("2026-12-21", 17 * 60, { kp: "7" });
  free(12 * 60);
  const ways = run(5, (t) => inner.hold(17 * 60 - Math.min(1, t / 1.5) * 300, inner.look ? "led" : true));
  expect(Math.abs(ways[60]! - ways[0]!)).toBeGreaterThan(5);
  expect(apart(facing(), 183)).toBeLessThan(5);
  expect(path(ways)).toBeLessThan(net(ways) + 2);
  expect(jolt(ways)).toBeLessThan(12);
});

test("while the arrow by the date is held at night the camera waits, and then turns once", () => {
  const { el, run, inner } = view("2026-12-21", 18 * 60 + 28);
  // As the page does it: a day at once, the next after 0.42 seconds, and then sooner and sooner.
  let day = 0, at = 0, wait = 0.42;
  const ways = run(12, (t) => {
    if (t < at || t > 2) return;
    day++;
    el.setAttribute("date", new Date(Date.UTC(2026, 11, 21 + day)).toISOString().slice(0, 10));
    at += wait;
    wait = wait === 0.42 ? 0.15 : Math.max(0.04, wait * 0.88);
  });
  expect(day).toBeGreaterThan(15);
  expect(inner.moon().turned).toBe(1);
  expect(path(ways)).toBeLessThan(net(ways) + 3);
});

test("a picture that stands still for a moment does not make a turn skip", () => {
  const { el, run, inner, facing } = view("2026-12-21", 18 * 60 + 28);
  inner.look?.();
  el.setAttribute("kp", "7");
  run(1.3);
  const at = facing();
  inner.step(0.1, false);
  expect(apart(facing(), at)).toBeGreaterThan(0.5);
  expect(apart(facing(), at)).toBeLessThan(6);
});

const KIRUNA = { lat: "67.85", lon: "20.22", timezone: "Europe/Stockholm" };
/** Goes to a date and a minute as the page does it: the camera is told of both, the date runs, and then the hours. */
function go(date: string, from: number, goal: string, to: number, set: Record<string, string>) {
  const { el, run, inner, facing } = view(date, from, set);
  const at = (d: string) => Date.parse(d) / 864e5, ahead = (d: string) => summerTime(at(d), "Europe/Stockholm");
  const { start, by } = legs(at(date), at(goal), from - ahead(date) + ahead(goal), to);
  if (start !== at(date)) inner.hold();
  (el as unknown as { look(minute?: number, day?: number, by?: number): void }).look(to, at(goal), by);
  const put = (d: number) => el.setAttribute("date", new Date(d * 864e5).toISOString().slice(0, 10));
  if (start !== at(date)) put(start);
  const first = start === at(date) ? [facing()] : run(4), long = Math.min(2.4, Math.max(0.7, Math.abs(by) * 0.004));
  let there = start;
  const hours = run(8, (t) => {
    const k = Math.min(1, t / long), now = to - by + by * k * k * (3 - 2 * k);
    if (there !== at(goal) && (k >= 1 || (by > 0 ? now >= 0 : now < 1440))) put(there = at(goal));
    if (t <= long + 0.02) inner.hold(k < 1 ? (now + 1440) % 1440 : to, k < 1 ? "led" : false);
  });
  return { ways: [...first, ...hours], facing, el };
}

test("the hours run on past midnight to another date, and back only where that is much nearer", () => {
  expect(legs(100, 200, 22 * 60, 60)).toEqual({ start: 199, by: 180 });
  expect(legs(100, 200, 60, 22 * 60)).toEqual({ start: 201, by: -180 });
  expect(legs(100, 200, 600, 720)).toEqual({ start: 200, by: 120 });
  expect(legs(100, 100, 22 * 60, 60)).toEqual({ start: 100, by: -21 * 60 });
});

test("every go-to in Kiruna is one turn of the camera and never back", () => {
  for (const [date, from, goal, to] of [
    ["2026-12-21", 12 * 60, "2026-12-26", 22 * 60], ["2026-12-26", 22 * 60, "2026-06-21", 12 * 60 + 40],
    ["2026-06-21", 12 * 60 + 40, "2026-12-21", 11 * 60 + 45], ["2026-03-05", 23 * 60, "2026-09-20", 60], ["2026-12-26", 22 * 60, "2026-12-21", 12 * 60],
  ] as const) {
    const { ways } = go(date, from, goal, to, KIRUNA);
    // Noon itself comes up to 20 minutes earlier or later over the year, and a camera that follows the sun goes with it.
    expect(path(ways), `${date} to ${goal}`).toBeLessThan(net(ways) + 13);
    expect(net(ways), `${date} to ${goal}`).toBeLessThan(200);
  }
});

test("northern lights right overhead are looked for toward the pole, however strong the storm", () => {
  const { el, run, facing, free } = view("2026-12-21", 21 * 60, { ...KIRUNA, kp: "4" });
  expect(apart(facing(), 0)).toBeLessThan(1);
  for (const kp of ["6", "7", "8"]) {
    free();
    el.setAttribute("kp", kp);
    run(6);
    expect([kp, el.sight.above, el.sight.facing, Math.round(apart(facing(), el.sight.above || el.sight.facing === "north" ? 0 : 180))]).toEqual([kp, el.sight.above, el.sight.facing, 0]);
  }
});

test("right behind, it turns on the side the sun goes", () => {
  for (const along of [1, -1]) for (const from of [0.49, -0.49]) {
    const gaze = new Gaze();
    gaze.step(0, "a", from, { quiet: true });
    let was = gaze.look, all = 0;
    for (let i = 0; i < 600; i++) { gaze.step(1 / 60, "b", 0, { fixed: true, along }); all += gaze.look - was; was = gaze.look; }
    expect(Math.sign(all)).toBe(along);
  }
});

// Under a closed sky the camera once stood looking north at lights that could not be seen, away from the moon and the sun.
test("northern lights behind a closed cover of clouds are not looked for, and are again when it opens", () => {
  const at = { ...KIRUNA, kp: "4" }, sky = (cloud: number) => ({ cloud, rain: 0, snowfall: 0, wind: 2 });
  const { el, run, facing, free, inner } = view("2026-12-22", 16 * 60 + 21, at, sky(0.98));
  expect(el.sight.seen).toBe(true);
  expect(inner.moon().turned).toBe(1);
  expect(apart(facing(), 0)).toBeGreaterThan(20);
  free();
  (el as { weather: unknown }).weather = sky(0.05);
  run(8);
  expect(inner.moon().turned).toBe(0);
  expect(apart(facing(), 0)).toBeLessThan(1);
});

test("the sun is said to go the way it goes round the horizon, also just south of the equator", () => {
  const cases = { Quito: [-0.18, -78.47, "2026-12-23", 1], "Quito in June": [-0.18, -78.47, "2026-06-21", -1], Bogota: [4.71, -74.07, "2026-06-21", -1], Stockholm: [59.33, 18.07, "2026-06-21", 1], Sydney: [-33.87, 151.21, "2026-12-23", -1] } as const;
  for (const [name, [lat, lon, date, way]] of Object.entries(cases)) {
    const noon = Date.parse(`${date}T12:00Z`) - (lon / 360) * 86_400_000, turned = sunAzimuth(noon + 1_800_000, lat, lon) - sunAzimuth(noon - 1_800_000, lat, lon);
    expect(Math.sign(((turned + 540) % 360) - 180), name).toBe(way);
    const { el, run } = view(date, 720, { lat: String(lat), lon: String(lon) });
    run(1);
    expect(el.heading, name).toBe(way);
  }
});

test("by day it is the sun that is pulled, also while the picture is still turned to where the moon was", () => {
  const { el, inner, run } = view("2026-12-23", 23 * 60, { lat: "-0.18", lon: "-78.47", timezone: "America/Guayaquil" });
  expect(inner.moon().turned).toBeGreaterThan(0.5);
  expect(el.heading).toBe(-1);
  inner.hold(720);
  let both = 0;
  for (let i = 0; i < 600; i++) {
    run(1 / 60);
    if (el.sunSpot!.altitude < 0 || inner.moon().turned <= 0.5) continue;
    both++;
    expect(el.heading).toBe(1);
  }
  expect(both).toBeGreaterThan(10);
});
