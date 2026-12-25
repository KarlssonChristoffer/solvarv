import day from "../src/day.ts?raw";
import { expect, test } from "vitest";
import { linger } from "../src/linger";
import { CLOUDS } from "../src/scene-clouds";
import { altitudes, parseDay } from "../src/sun";

/** Plays a day at 60 pictures a second. Returns the seconds it took, and those between two heights of the sun. */
function played(date: string, lat: number, lon: number, seconds: number, low: number, high: number) {
  const curve = altitudes(parseDay(date), { lat, lon, timeZone: "Europe/Stockholm" }, 96);
  const at = (m: number) => { const x = (m / 1440) * (curve.length - 1), i = Math.min(curve.length - 2, Math.floor(x)); return curve[i]! + (curve[i + 1]! - curve[i]!) * (x - i); };
  let whole = 0, part = 0;
  for (let m = 0; m < 1440; whole += 1 / 60) {
    if (at(m) > low && at(m) < high) part += 1 / 60;
    m += (1440 / seconds / 60) * linger(curve, at(m));
  }
  const even = Array.from({ length: 1440 }, (_, m) => at(m)).filter((a) => a > low && a < high).length / 1440 * seconds;
  return { whole, part, even };
}

test("a day that is played lingers at sunrise and sunset, and takes as long as it was asked to", () => {
  const { whole, part, even } = played("2026-09-22", 67.86, 20.23, 14, -8, 3);
  expect(part).toBeGreaterThan(even * 1.8);
  expect(Math.abs(whole - 14)).toBeLessThan(0.3);
});

test("a day without a sunset takes as long as it was asked to as well", () => {
  for (const [date, lat] of [["2026-06-21", 78], ["2026-12-21", 78], ["2026-12-21", 67.86]] as const) expect(Math.abs(played(date, lat, 20.23, 9, 0, 1).whole - 9)).toBeLessThan(0.3);
});

const step = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

test("the light goes out of the clouds slowly, and last where the sun went down", () => {
  // It once left every low cloud at the same moment, within the 25 minutes after a sunset in Kiruna.
  const range = (name: string) => new RegExp(`float ${name} = smoothstep\\((-?[\\d.]+), (-?[\\d.]+), late\\)`).exec(CLOUDS)?.slice(1).map(Number) as [number, number] | undefined;
  const ahead = Number(/late = a \+ ([\d.]+) \* ahead/.exec(CLOUDS)?.[1]);
  for (const name of ["risen", "hi"]) {
    const [from, to] = range(name)!;
    expect(step(from, to, -3.2)).toBeGreaterThan(0.35);
    expect(step(from, to, -3.2 + ahead)).toBeGreaterThan(0.9);
    expect(step(from, to, -14)).toBe(0);
  }
});

test("the northern lights are made ready by day, so that the picture does not stand still in the middle of a sunset", () => {
  // They were once first asked for with the sun 4 degrees down, and the picture waited for them.
  const layer = /\{ as: "uGlow", ([^}]*) \}/.exec(day)![1]!;
  expect(layer).toContain("idle: !night");
  expect(/scene: ([^?]*)\?/.exec(layer)![1]).not.toContain("night");
});
