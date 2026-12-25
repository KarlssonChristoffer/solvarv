import { waitsFor } from "../src/pace";
import { afterEach, expect, test, vi } from "vitest";
import { LANDSCAPE } from "../src/scene-day";
import { METRES } from "../src/scene-brink";
import { ISLES } from "../src/scene-islets";
import { sunUpAt } from "../src/tilt";
import type { Frame } from "../src/frame";

// The day view itself, without a page round it, as in peek.test.ts. Everything here is about where the sun is seen, so what is
// asked is the place the page is told, and how much of the picture is seen.
const attributes = new WeakMap<object, Map<string, string>>();
let calm = true;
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
Object.assign(globalThis, { HTMLElement: Bare, matchMedia: () => ({ get matches() { return calm; } }), ResizeObserver: class { observe() {} } });
const { SolvarvDay } = await import("../src/day");
type Inner = { root: unknown; step(passed: number, first: boolean): unknown; extra(gl: unknown, p: unknown): void; framed(): Frame | null; under(): { as: string; scene: string | null; more?: string[]; need?: boolean; idle?: boolean }[]; over(): unknown[] };

const QUITO = { lat: "-0.18", lon: "-78.47", timezone: "America/Guayaquil" }, STOCKHOLM = { lat: "59.33", lon: "18.07", timezone: "Europe/Stockholm" };
const KIRUNA = { lat: "67.85", lon: "20.22", timezone: "Europe/Stockholm" }, SYDNEY = { lat: "-33.87", lon: "151.21", timezone: "Australia/Sydney" };
const SHORE = 0.36, DEGREE = 6.4 / 360;
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

function view(set: Record<string, string>, [clientWidth, clientHeight] = [1680, 1000]) {
  const el = new SolvarvDay(), inner = el as unknown as Inner;
  Object.defineProperties(el, { refresh: { value: () => {} }, works: { value: true }, onShow: { value: true } });
  const scene = { clientWidth, clientHeight };
  inner.root = { querySelector: (what: string) => (what === ".scene" ? scene : null), querySelectorAll: () => [] };
  for (const [name, value] of Object.entries({ kp: "0", ceiling: "0.86", ...set })) el.setAttribute(name, value);
  (el as { weather: unknown }).weather = { cloud: 0.05, rain: 0, snowfall: 0, wind: 2 };
  const look = () => {
    let got = NaN;
    const gl = new Proxy({}, { get: () => (at: string, value: number) => { if (at === "uLook") got = value / 6.4; } });
    try { inner.extra(gl, { at: (name: string) => name }); } catch (error) { if (Number.isNaN(got)) throw error; }
    return got;
  };
  const seen = () => inner.framed() ?? { x: 0, y: 0, size: 1 };
  /** How high the sun stands in the picture, however much of it is seen. */
  const high = () => { const { y, size } = seen(); return y + size * (1 - el.sunSpot!.y); };
  /** Where the horizon is in what is seen, from below. */
  const horizon = () => { const { y, size } = seen(); return (SHORE - y) / size; };
  const run = (seconds: number, each: () => void) => {
    for (let i = 0; i < seconds * 60; i++) { vi.setSystemTime(Date.now() + 1000 / 60); inner.step(1 / 60, false); each(); }
  };
  inner.step(0, true);
  return { el, inner, look, seen, high, horizon, run };
}
vi.useFakeTimers({ toFake: ["Date"] });
const now = () => vi.setSystemTime(new Date("2026-06-21T10:00:00Z"));
now();
afterEach(() => { calm = true; now(); });

test("the sun is as high over the horizon as it is out of doors, by the scale that ways along it have", () => {
  for (const [place, date, time, degrees] of [
    [QUITO, "2026-12-21", "10:39", 57.6], [QUITO, "2026-06-19", "09:41", 45.7], [QUITO, "2026-03-20", "12:20", 89.6],
    [STOCKHOLM, "2026-06-21", "13:00", 54.1], [STOCKHOLM, "2026-12-21", "11:46", 7.3], [KIRUNA, "2026-06-21", "00:40", 1.3], [SYDNEY, "2026-12-21", "12:53", 79.6],
  ] as const) {
    const { el, high } = view({ ...place, date, time });
    expect(el.sunSpot!.altitude, `${date} ${time}`).toBeCloseTo(degrees, -0.3);
    // The horizon is where the sun is said to set, with its middle 0.833 degrees under.
    expect((high() - SHORE) / DEGREE - 0.833, `${date} ${time}`).toBeCloseTo(el.sunSpot!.altitude, 6);
  }
});

test("the shader has the sun, the moon and their rings by the same scale, and none of its own for a place", () => {
  expect(LANDSCAPE).toContain("const float ROUND = 6.4, DEGREE = ROUND / 360.0;");
  expect(LANDSCAPE).toMatch(/float heightOf\(float a\) \{ return SHORE \+ \(a \+ 0\.833\) \* DEGREE; \}/);
  expect(LANDSCAPE).not.toMatch(/uTop|uCeil/);
});

test("whatever the place and the hour, the sun is no higher in what is seen than it is asked to be, and over the horizon by day", () => {
  for (const ceiling of ["0.86", "0.7"]) for (const lat of [-60, -23.4, -0.18, 12, 23.4, 45, 59.33, 78]) for (const date of ["2026-03-20", "2026-06-21", "2026-12-21"]) {
    const { el, horizon, seen } = view({ lat: String(lat), lon: "0", timezone: "UTC", ceiling, date, time: "12:00" });
    for (let minute = 0; minute < 1440; minute += 40) {
      el.setAttribute("time", clock(minute));
      (el as unknown as Inner).step(1, false);
      const spot = el.sunSpot!, what = `${lat} ${date} ${clock(minute)}`;
      expect(1 - spot.y, what).toBeLessThan(Number(ceiling) + 1e-6);
      // The things in it are never larger or smaller for it.
      expect(seen().size, what).toBe(1);
      if (spot.altitude > -0.8) expect(1 - spot.y, what).toBeGreaterThanOrEqual(horizon() - 1e-6);
    }
  }
});

test("the camera looks level at a low sun, with the lake at its feet, and up at a high one", () => {
  expect(view({ ...STOCKHOLM, date: "2026-12-21", time: "11:46" }).inner.framed()).toBeNull();
  expect(view({ ...QUITO, date: "2026-12-21", time: "07:00" }).inner.framed()).toBeNull();
  for (const box of [[1680, 1000], [3440, 1300], [390, 844], [3000, 700], [1000, 160]] as [number, number][]) {
    const { seen, el } = view({ ...QUITO, date: "2026-03-20", time: "12:20" }, box);
    expect(seen(), `${box}`).toMatchObject({ x: 0, size: 1 });
    expect(seen().y, `${box}`).toBeGreaterThan(1);
    expect(1 - el.sunSpot!.y, `${box}`).toBeCloseTo(0.86, 6);
  }
});

test("the camera tilts up and down again without a jerk as the day goes by", () => {
  calm = false;
  const { el, seen, run } = view({ ...QUITO, date: "2026-12-21", time: "05:00" });
  run(0.5, () => {});
  const lows: number[] = [];
  el.play(12);
  run(12, () => lows.push(seen().y));
  const moves = lows.slice(1).map((s, i) => s - lows[i]!), jerks = moves.slice(1).map((m, i) => m - moves[i]!);
  expect(Math.max(...lows)).toBeGreaterThan(0.6);
  expect(lows.at(-1)).toBe(0);
  expect(Math.max(...moves.map(Math.abs))).toBeLessThan(0.02);
  expect(Math.max(...jerks.map(Math.abs))).toBeLessThan(0.004);
});

test("a sun that goes by right overhead does not whip the camera round, and stays in sight", () => {
  for (const [box, most] of [[[1680, 1000], 0.1], [[3440, 1300], 0.03]] as const) {
    const { el, inner, look } = view({ ...QUITO, date: "2026-03-20", time: "10:00" }, [...box]);
    let last = look();
    for (let minute = 600; minute < 880; minute++) {
      el.setAttribute("time", clock(minute));
      inner.step(1, false);
      const way = look(), turned = way - last - Math.round(way - last);
      // The sun itself goes a fifth of the way round in the fastest minute. The camera takes it at half that at most, and slower the wider the picture.
      expect(Math.abs(turned), `${box} ${clock(minute)}`).toBeLessThan(most);
      expect(Math.abs(el.sunSpot!.x - 0.5), `${box} ${clock(minute)}`).toBeLessThan(0.46);
      last = way;
    }
  }
  // A narrow picture has to turn faster, or the sun would be out of it.
  const { el, inner } = view({ ...QUITO, date: "2026-03-20", time: "10:00", ceiling: "0.7" }, [390, 844]);
  for (let minute = 600; minute < 880; minute++) {
    el.setAttribute("time", clock(minute));
    inner.step(1, false);
    expect(Math.abs(el.sunSpot!.x - 0.5), clock(minute)).toBeLessThan(0.46);
  }
});

test("where the sun never comes near the top of the sky it is in the middle all day", () => {
  const { el, inner } = view({ ...STOCKHOLM, date: "2026-06-21", time: "04:00" });
  for (let minute = 240; minute < 1300; minute += 20) {
    el.setAttribute("time", clock(minute));
    inner.step(1, false);
    expect(el.sunSpot!.x, clock(minute)).toBeCloseTo(0.5, 6);
  }
});

test("a look round begins where the camera looks, goes all the way down to the water, and ends with the sun again", () => {
  calm = false;
  const { el, seen, run } = view({ ...QUITO, date: "2026-12-21", time: "12:12" });
  run(0.5, () => {});
  const home = seen().y, ways: number[] = [home];
  const still = () => {};
  el.peek({});
  run(1, still);
  expect(seen().y).toBeCloseTo(home, 6);
  el.peek({ up: 0.5 });
  run(3, () => ways.push(seen().y));
  expect(seen().y).toBeCloseTo(0, 4);
  el.peek({ zoom: 4, up: 0.36 });
  run(3, still);
  expect(seen().size).toBeCloseTo(0.25, 4);
  expect(seen().y + 0.125).toBeCloseTo(0.36, 4);
  el.peek(null);
  run(4, () => ways.push(seen().y));
  expect(seen().size).toBe(1);
  expect(seen().y).toBeCloseTo(home, 4);
  expect(1 - el.sunSpot!.y).toBeLessThan(0.86 + 1e-6);
});

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
test("the sun's path goes through every place the sun is in, and ends straight up", () => {
  const away = /float from_path = (.*?);/.exec(LANDSCAPE)![1]!, ends = /line \*= (1\.0 - smoothstep\(.*?\(el_ - .*?\));/.exec(LANDSCAPE)![1]!;
  const off = new Function("uLat", "uDec", "el_", "flat_", `const { sin } = Math; return ${away};`) as (lat: object, dec: object, el: number, flat: number) => number;
  const left = new Function("el_", "smoothstep", "fwidth", `return ${ends};`) as (el: number, s: typeof smoothstep, f: () => number) => number;
  for (const lat of [-0.18, 59.33, -33.9]) for (const dec of [-23.4, -0.2, 0, 23.4]) for (let hour = -170; hour <= 170; hour += 10) {
    const r = Math.PI / 180, L = { x: Math.sin(lat * r), y: Math.cos(lat * r) }, D = { x: Math.sin(dec * r), y: Math.cos(dec * r) };
    const el = Math.asin(L.x * D.x + L.y * D.y * Math.cos(hour * r)), north = L.y * D.x - L.x * D.y * Math.cos(hour * r);
    expect(off(L, D, el, north), `${lat}, ${dec}, ${hour}`).toBeCloseTo(0, 10);
  }
  // The place in the sky above the zenith is the other side of it, where the same path would be seen again.
  const degree = Math.PI / 180;
  expect(left(89 * degree, smoothstep, () => 0.003)).toBe(1);
  expect(left(91 * degree, smoothstep, () => 0.003)).toBe(0);
  expect(sunUpAt(90)).toBeGreaterThan(1.9);
});

test("the moon lights the rocks only when the light has turned from the sun to it", () => {
  for (const text of [METRES, ISLES]) {
    const turns = Number(/bySun = a > (-\d+\.\d+);/.exec(text)![1]), fades = /vec3 silver = .*?\(1\.0 - (smoothstep\([^)]*, a\))\)/.exec(text)![1]!;
    const lit = new Function("a", "smoothstep", `return 1 - ${fades};`) as (a: number, s: typeof smoothstep) => number;
    expect(lit(turns, smoothstep)).toBe(0);
    expect(lit(turns - 0.1, smoothstep)).toBeLessThan(0.02);
    expect(lit(-8, smoothstep)).toBe(1);
  }
});

test("the first picture waits only for what is in sight, and there is room for all the pictures under it", () => {
  const layers = (set: Record<string, string>, turn?: number) => {
    const { el, inner } = view(set);
    if (turn !== undefined) { (el as unknown as { peek(to: object): void }).peek({ turn }); for (let i = 0; i < 200; i++) inner.step(0.1, false); }
    return inner.under();
  };
  const noon = layers({ ...STOCKHOLM, date: "2026-07-10", time: "13:00" }), north = layers({ ...STOCKHOLM, date: "2026-07-10", time: "13:00" }, 0.02);
  const waits = (all: ReturnType<typeof layers>) => all.filter(waitsFor).map((one) => one.as);
  for (const as of ["uFloor", "uHome", "uFront"]) {
    expect(waits(noon)).not.toContain(as);
    expect(waits(north)).toContain(as);
  }
  for (const as of ["uSky", "uNear", "uLake"]) expect(waits(noon)).toContain(as);
  // One that is waited for has to be there: without a program the picture would wait for ever.
  for (const all of [noon, north]) for (const one of all) if (waitsFor(one)) expect(one.scene, one.as).toBeTruthy();
  // They lie on the graphics card's 32 places from the third on, with one more for what is laid over the picture.
  expect(new Set(noon.map((one) => one.as)).size).toBe(noon.length);
  expect(3 + noon.length + 1).toBeLessThan(30);
});

test("no program reads more pictures than a graphics card is sure to have places for", () => {
  // A picture that a piece of code reads without being asked counts too, so this is on the safe side.
  const { inner } = view({ ...STOCKHOLM, date: "2026-07-10", time: "13:00" });
  const layers = inner.under();
  for (const { as, scene, more = [] } of layers) for (const code of scene ? [scene, ...more] : []) {
    const body = code.replace(/uniform [^;]*;/g, ""), reads = [...new Set([...body.matchAll(/texture(?:Lod)?\((u\w+)/g)].map((m) => m[1]))];
    expect(reads.length, `${as}: ${reads}`).toBeLessThanOrEqual(15);
  }
});
