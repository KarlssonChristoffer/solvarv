import { afterEach, expect, test, vi } from "vitest";
import { Peek } from "../src/gaze";
import { HIGHEST, sunUpAt } from "../src/tilt";

// The day view itself, without a page round it, as in gaze.test.ts: its clock is run 60 times a second, and what it
// tells the shader is read.
const attributes = new WeakMap<object, Map<string, string>>();
let calm = false;
class Bare {
  isConnected = false;
  told: { type: string; detail: unknown }[] = [];
  getAttribute(name: string) { return attributes.get(this)?.get(name) ?? null; }
  hasAttribute(name: string) { return this.getAttribute(name) !== null; }
  setAttribute(name: string, value: string) {
    const all = attributes.get(this) ?? new Map<string, string>(), old = all.get(name) ?? null;
    attributes.set(this, all.set(name, value));
    (this as unknown as { attributeChangedCallback(n: string, o: string | null, v: string): void }).attributeChangedCallback(name, old, value);
  }
  closest() { return null; }
  dispatchEvent(e: { type: string; detail: unknown }) { this.told.push({ type: e.type, detail: e.detail }); return true; }
}
Object.assign(globalThis, {
  HTMLElement: Bare,
  matchMedia: () => ({ get matches() { return calm; } }),
  ResizeObserver: class { observe() {} },
});
const { SolvarvDay } = await import("../src/day");
type Inner = { root: unknown; step(passed: number, first: boolean): unknown; extra(gl: unknown, p: unknown): void };

function view(set: Record<string, string>, weather: object | null = { cloud: 0.05, rain: 0, snowfall: 0, wind: 2 }) {
  const el = new SolvarvDay(), inner = el as unknown as Inner;
  Object.defineProperties(el, { refresh: { value: () => {} }, works: { value: true }, onShow: { value: true } });
  const scene = { clientWidth: 1680, clientHeight: 1266 };
  inner.root = { querySelector: (what: string) => (what === ".scene" ? scene : null), querySelectorAll: () => [] };
  for (const [name, value] of Object.entries({ lat: "59.33", lon: "18.07", timezone: "Europe/Stockholm", kp: "0", ...set })) el.setAttribute(name, value);
  (el as { weather: unknown }).weather = weather;
  const read = (want: string) => {
    let got: number[] = [];
    const gl = new Proxy({}, { get: () => (at: string, ...values: number[]) => { if (at === want) got = values; } });
    try { inner.extra(gl, { at: (name: string) => name }); } catch (error) { if (!got.length) throw error; }
    return got;
  };
  /** The way it looks, in turns. */
  const look = () => read("uLook")[0]! / 6.4;
  const run = (seconds: number, each?: (t: number) => void) => {
    const ways = [look()];
    for (let i = 0; i < seconds * 60; i++) {
      each?.(i / 60);
      vi.setSystemTime(Date.now() + 1000 / 60);
      inner.step(1 / 60, false);
      ways.push(look());
    }
    return ways;
  };
  const begin = () => inner.step(0, true);
  const told = (type: string) => (el as unknown as Bare).told.filter((e) => e.type === type);
  return { el, inner, run, look, read, begin, told };
}
const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));
const moves = (ways: number[]) => ways.slice(1).map((w, i) => w - ways[i]!);
vi.useFakeTimers({ toFake: ["Date"] });
const at = (iso: string) => vi.setSystemTime(new Date(iso));
at("2026-06-21T10:00:00Z");
afterEach(() => { calm = false; at("2026-06-21T10:00:00Z"); });

test("without a look round there is none", () => {
  const { el, begin, run, told } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  run(1);
  expect(el.peeking).toBeNull();
  expect(told("solvarv-peek")).toEqual([]);
});

test("it looks where it is asked to, says so, and goes softly", () => {
  const { el, begin, run, look, told } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  run(1);
  el.peek({ turn: 0.4, up: 0.6, zoom: 4 });
  const ways = run(6);
  expect(apart(look(), 0.4)).toBeLessThan(1e-4);
  expect(el.peeking!.turn).toBeCloseTo(0.4, 4);
  expect(el.peeking!.up).toBeCloseTo(0.6, 4);
  expect(el.peeking!.zoom).toBeCloseTo(4, 3);
  expect(told("solvarv-peek").at(-1)!.detail).toEqual(el.peeking);
  // Not faster than a quarter of a turn a second, and no jerk.
  expect(Math.max(...moves(ways).map(Math.abs)) * 60).toBeLessThan(0.25);
  expect(Math.max(...moves(moves(ways)).map(Math.abs)) * 3600).toBeLessThan(2);
  // When it rests nothing more is told.
  const many = told("solvarv-peek").length;
  run(1);
  expect(told("solvarv-peek").length).toBe(many);
});

test("a hand that pulls goes all the way round without a jump at north", () => {
  const { el, begin, run } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  el.peek({ turn: 0.9 });
  run(6);
  const ways = run(5, (t) => el.peek({ turn: (0.9 + t * 0.5) % 1 }));
  expect(Math.min(...moves(ways))).toBeGreaterThanOrEqual(0);
  expect(Math.max(...moves(ways)) * 60).toBeLessThan(0.55);
  // Two and a half times round, less the little it is behind the hand.
  expect(ways.at(-1)! - ways[0]!).toBeGreaterThan(2.3);
});

test("one can look from the water at one's feet to straight up, and no further", () => {
  const { el, begin, run } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  el.peek({ up: 0 });
  run(2);
  expect(el.peeking!.up).toBeCloseTo(0.5, 4);
  const seen: [number, number][] = [];
  const watch = () => { const p = el.peeking!; seen.push([p.up - 0.5 / p.zoom, p.up + 0.5 / p.zoom]); };
  el.peek({ up: 1, zoom: 99 });
  run(2, watch);
  expect(el.peeking!.zoom).toBeCloseTo(8, 3);
  expect(el.peeking!.up).toBeCloseTo(1, 4);
  el.peek({ up: 9 });
  run(2, watch);
  expect(el.peeking!.up).toBeCloseTo(HIGHEST - 1 / 16, 4);
  el.peek({ up: 0 });
  run(0.2, watch);
  el.peek({ zoom: 1.5 });
  run(2, watch);
  expect(Math.min(...seen.map(([low]) => low))).toBeGreaterThan(-1e-9);
  expect(Math.max(...seen.map(([, high]) => high))).toBeLessThan(HIGHEST + 1e-9);
});

test("a place under the pointer stays there while one zooms", () => {
  const peek = new Peek();
  peek.begin(0.3, 0);
  // The place 0.3 of the picture's height to the right of the middle and 0.2 over it.
  const across = 0.3 / 6.4;
  peek.ask({ turn: 0.3 + across - across / 4, up: 0.7 - 0.2 / 4, zoom: 4 });
  for (let i = 0; i < 90; i++) {
    peek.step(1 / 60, false);
    expect((0.3 + across - peek.turn) / peek.size).toBeCloseTo(across, 6);
    expect((0.7 - peek.up) / peek.size).toBeCloseTo(0.2, 6);
  }
  expect(peek.at.zoom).toBeCloseTo(4, 2);
});

test("the time stands still where it follows the clock, and catches up afterwards", () => {
  const { el, begin, run } = view({ now: "" });
  begin();
  run(1);
  const minute = el.minute!;
  el.peek({ turn: 0.1 });
  run(1);
  at("2026-06-21T10:40:00Z");
  run(2);
  expect(el.minute).toBe(minute);
  el.peek(null);
  run(6);
  expect(el.minute).toBe(minute + 40);
});

test("the date stays too when midnight goes by", () => {
  at("2026-06-21T21:58:00Z");
  const { el, begin, run } = view({ now: "" });
  begin();
  el.peek({ zoom: 2 });
  at("2026-06-21T22:20:00Z");
  run(2);
  expect(el.date).toBe("2026-06-21");
  expect(el.day).toBe(Date.UTC(2026, 5, 21) / 864e5);
  el.peek(null);
  run(6);
  expect(el.date).toBe("2026-06-22");
  expect(el.day).toBe(Date.UTC(2026, 5, 22) / 864e5);
});

test("a day that plays stands still, and plays on from there", () => {
  const { el, begin, run } = view({ date: "2026-06-21", time: "12:00" });
  begin();
  el.play(20, Infinity);
  run(2);
  const minute = el.minute!;
  el.peek({ turn: 0.2 });
  run(3);
  expect(Math.abs(el.minute! - minute)).toBeLessThanOrEqual(1);
  expect(el.playing).toBe(true);
  el.peek(null);
  run(0.5);
  expect(el.minute! - minute).toBeGreaterThan(5);
  expect(el.minute! - minute).toBeLessThan(120);
});

test("the camera seeks neither the sun nor the moon nor the northern lights meanwhile, and goes softly back", () => {
  const { el, begin, run, look } = view({ date: "2026-12-21", time: "18:28" });
  begin();
  run(3);
  const before = look();
  el.peek({ turn: 0.35, zoom: 3 });
  run(6);
  el.setAttribute("kp", "8");
  expect(Math.max(...run(5).map((w) => apart(w, 0.35)))).toBeLessThan(1e-3);
  el.setAttribute("kp", "0");
  run(1);
  el.peek(null);
  expect(el.peeking).toBeNull();
  const ways = run(8);
  expect(apart(look(), before)).toBeLessThan(1e-3);
  expect(Math.max(...moves(moves(ways)).map(Math.abs)) * 3600).toBeLessThan(1);
});

test("the date and the place can change while one looks around", () => {
  const { el, begin, run, look } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  el.peek({ turn: 0.35, zoom: 3 });
  run(5);
  for (const [name, value] of [["date", "2026-06-22"], ["date", "2026-12-24"], ["lat", "67.85"], ["lon", "20.22"]] as const) {
    el.setAttribute(name, value);
    run(6);
    expect(apart(look(), 0.35)).toBeLessThan(1e-3);
    expect(el.peeking!.zoom).toBeCloseTo(3, 3);
  }
  expect(el.day).toBe(Date.UTC(2026, 11, 24) / 864e5);
  // The same time on the wall, though that is winter time.
  expect(Math.abs(el.minute! - 14 * 60)).toBeLessThanOrEqual(1);
});

test("for someone who wants less motion it is there at once", () => {
  calm = true;
  const { el, begin, run, look } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  const before = look();
  el.peek({ turn: 0.9, zoom: 5, up: 0.4 });
  run(1 / 60);
  expect(apart(look(), 0.9)).toBeLessThan(1e-9);
  expect(el.peeking!.zoom).toBeCloseTo(5, 6);
  el.peek(null);
  run(1 / 60);
  expect(apart(look(), before)).toBeLessThan(1e-6);
});

test("it can be asked for before the first picture", () => {
  const { el, begin, run, look } = view({ date: "2026-06-21", time: "15:00" });
  el.peek({ turn: 0.6, zoom: 2 });
  begin();
  run(1);
  expect(apart(look(), 0.6)).toBeLessThan(1e-6);
  expect(el.minute).toBe(15 * 60);
});

test("the sun's place follows what is seen", () => {
  const { el, begin, run } = view({ date: "2026-06-21", time: "15:00" });
  begin();
  el.peek({ zoom: 2, up: 1.1 });
  run(3);
  // The camera looks at the sun, which is in the middle across.
  expect(el.sunSpot!.x).toBeCloseTo(0.5, 3);
  // It is twice as far from the middle as in the whole picture.
  expect(el.sunSpot!.y).toBeCloseTo(0.5 - (sunUpAt(el.sunSpot!.altitude) - 1.1) * 2, 3);
});

test("an animal is found where it is drawn, whatever is seen of the picture", () => {
  at("2026-07-10T09:00:00Z");
  const { el, begin, run, read } = view({ date: "2026-07-10", time: "11:00" });
  begin();
  // Level, with the horizon at 0.36.
  el.peek({ turn: 0.27, up: 0.5 });
  run(4);
  // The osprey sits on its nest in the marsh to the east.
  const wide = 1680 / 1266;
  const near = (kind: string) => {
    for (let y = 0.3; y < 0.8; y += 0.01) for (let x = 0; x < 1; x += 0.01) {
      const one = el.within(x, y);
      if (one?.kind === kind) return one;
    }
    return null;
  };
  const small = near("osprey")!;
  expect(small.y).toBeGreaterThan(0.2);
  expect(small.y).toBeLessThan(0.64);
  el.peek({ zoom: 6, up: 1 - small.y, turn: 0.27 + ((small.x - 0.5) * wide) / 6.4 });
  run(4);
  const large = el.within(0.5, 0.5)!;
  expect(large.kind).toBe("osprey");
  expect(large.x).toBeCloseTo(0.5, 2);
  expect(large.size).toBeCloseTo(small.size * 6, 2);
  expect(el.within(0.05, 0.02)).toBeNull();
  // One that swims is where the shader is told that it is.
  el.peek({ zoom: 1 });
  el.peek({ turn: 0.722 });
  run(4);
  const swan = near("swan");
  expect(swan).not.toBeNull();
  expect(read("uSwims")[0]).toBeGreaterThan(0);
});
