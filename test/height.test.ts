import { afterEach, expect, test, vi } from "vitest";
import { LANDSCAPE } from "../src/scene-day";
import { METRES } from "../src/scene-brink";
import { ISLES } from "../src/scene-islets";
import { farFor, seenFrom, sunUpAt } from "../src/stand";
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
type Inner = { root: unknown; step(passed: number, first: boolean): unknown; extra(gl: unknown, p: unknown): void; framed(): Frame | null };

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

test("whatever the place and the hour, the sun is no higher in what is seen than it is asked to be, with the lake under it", () => {
  for (const ceiling of ["0.86", "0.7"]) for (const lat of [-60, -23.4, -0.18, 12, 23.4, 45, 59.33, 78]) for (const date of ["2026-03-20", "2026-06-21", "2026-12-21"]) {
    const { el, horizon } = view({ lat: String(lat), lon: "0", timezone: "UTC", ceiling, date, time: "12:00" });
    for (let minute = 0; minute < 1440; minute += 40) {
      el.setAttribute("time", clock(minute));
      (el as unknown as Inner).step(1, false);
      const spot = el.sunSpot!, what = `${lat} ${date} ${clock(minute)}`;
      expect(1 - spot.y, what).toBeLessThan(Number(ceiling) + 1e-6);
      expect(horizon(), what).toBeGreaterThan(0.12);
      if (spot.altitude > -0.8) expect(1 - spot.y, what).toBeGreaterThanOrEqual(horizon() - 1e-6);
    }
  }
});

test("a low sun is seen as close as ever, and the picture never ends below or beside what there is to see", () => {
  expect(view({ ...STOCKHOLM, date: "2026-12-21", time: "11:46" }).inner.framed()).toBeNull();
  expect(view({ ...QUITO, date: "2026-12-21", time: "07:00" }).inner.framed()).toBeNull();
  expect(view({ ...QUITO, date: "2026-12-21", time: "12:12" }).seen().size).toBeGreaterThan(1.5);
  for (const box of [[1680, 1000], [3440, 1300], [390, 844], [3000, 700], [1000, 160]] as [number, number][]) {
    const { seen, el } = view({ ...QUITO, date: "2026-03-20", time: "12:20" }, box), { x, y, size } = seen();
    expect(y, `${box}`).toBeGreaterThanOrEqual(-1e-9);
    expect(x + size / 2, `${box}`).toBeCloseTo(0.5, 9);
    // Not so wide that the same shore is seen twice.
    if (size > 1) expect((size * box[0]!) / box[1]!, `${box}`).toBeLessThan(6.4);
    expect(1 - el.sunSpot!.y, `${box}`).toBeLessThan(box[0]! / box[1]! > 2.6 ? 0.94 : 0.86 + 1e-6);
  }
});

test("the camera steps back and comes nearer again without a jerk as the day goes by", () => {
  calm = false;
  const { el, seen, run } = view({ ...QUITO, date: "2026-12-21", time: "05:00" });
  run(0.5, () => {});
  const sizes: number[] = [];
  el.play(12);
  run(12, () => sizes.push(seen().size));
  const moves = sizes.slice(1).map((s, i) => s - sizes[i]!), jerks = moves.slice(1).map((m, i) => m - moves[i]!);
  expect(Math.max(...sizes)).toBeGreaterThan(1.6);
  expect(Math.max(...moves.map(Math.abs))).toBeLessThan(0.02);
  expect(Math.max(...jerks.map(Math.abs))).toBeLessThan(0.004);
});

test("a sun that goes by right overhead does not whip the camera round, and stays in sight", () => {
  for (const [box, most] of [[[1680, 1000], 0.012], [[3440, 1300], 0.012]] as const) {
    const { el, inner, look } = view({ ...QUITO, date: "2026-03-20", time: "10:00" }, [...box]);
    let last = look();
    for (let minute = 600; minute < 880; minute++) {
      el.setAttribute("time", clock(minute));
      inner.step(1, false);
      const way = look(), turned = way - last - Math.round(way - last);
      // Half a turn is made in the time round noon and not in a few minutes: never more than this for one of them.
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

test("one looks around in what is seen, also when the camera has stepped back", () => {
  const { el, inner, seen } = view({ ...QUITO, date: "2026-12-21", time: "12:12" });
  const whole = seen(), spot = el.sunSpot!;
  el.peek({ zoom: 2, up: 0.7 });
  for (let i = 0; i < 3; i++) inner.step(1, false);
  const part = seen();
  expect(part.size).toBeCloseTo(whole.size / 2, 6);
  expect(part.y).toBeCloseTo(whole.y + whole.size * 0.45, 6);
  expect(el.sunSpot!.y).toBeCloseTo(0.5 + (spot.y - 0.3) * 2, 5);
  el.peek(null);
  for (let i = 0; i < 3; i++) inner.step(1, false);
  expect(seen().size).toBeCloseTo(whole.size, 6);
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

test("in a wide, low picture with the sun overhead there is still water at the foot of it, and all of the sun at the top", () => {
  for (const aspect of [2.6, 3, 3.27]) {
    const { size, low } = seenFrom(farFor(sunUpAt(89.6), 0.86), 0.86, aspect);
    expect((SHORE - low) / size, `${aspect} times wider than high`).toBeGreaterThan(0.07);
    expect((sunUpAt(89.6) - low) / size, `${aspect} times wider than high`).toBeLessThan(0.945);
  }
});
