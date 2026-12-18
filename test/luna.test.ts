import { expect, test } from "vitest";
import { moonAt, moonName, nextMoon } from "../src/luna";

const HOUR = 3_600_000;

test("new and full moons come within minutes of the eclipses that prove them", () => {
  // Greatest eclipse is a few minutes from the exact new or full moon.
  for (const [at, age] of [
    [Date.UTC(2024, 3, 8, 18, 21), 0], [Date.UTC(2026, 7, 12, 17, 37), 0], [Date.UTC(2027, 7, 2, 10, 5), 0],
    [Date.UTC(2025, 2, 14, 6, 55), 0.5], [Date.UTC(2026, 2, 3, 11, 38), 0.5],
  ] as const) {
    expect(Math.abs(nextMoon(at - 5 * 24 * HOUR, age) - at) / HOUR).toBeLessThan(0.75);
  }
});

test("a full moon is lit all over and a new one not at all", () => {
  expect(moonAt(Date.UTC(2026, 2, 3, 11, 38)).lit).toBeGreaterThan(0.999);
  expect(moonAt(Date.UTC(2026, 7, 12, 17, 37)).lit).toBeLessThan(0.001);
});

test("it matches the worked example in Meeus for 12 April 1992", () => {
  // Chapters 47, 48 and 53: 368409.7 km, lit 0.6786, limb 285.0, facing -1.23 and 4.20, axis 15.08 degrees.
  const m = moonAt(Date.UTC(1992, 3, 12) - 59_000);
  const deg = 180 / Math.PI;
  expect(Math.abs(m.distance - 368409.7)).toBeLessThan(250);
  expect(m.lit).toBeCloseTo(0.6786, 2);
  expect(((m.limb * deg) + 360) % 360).toBeCloseTo(285.0, 0);
  expect(Math.abs(m.facing.lon * deg + 1.23)).toBeLessThan(0.15);
  expect(Math.abs(m.facing.lat * deg - 4.2)).toBeLessThan(0.15);
  expect(Math.abs(m.axis * deg - 15.08)).toBeLessThan(0.15);
});

test("names follow the age", () => {
  expect([0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.995].map(moonName)).toEqual([
    "New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent", "New moon",
  ]);
});

test("the next moon is always ahead", () => {
  const full = nextMoon(Date.UTC(2026, 11, 16), 0.5);
  expect(full).toBeGreaterThan(Date.UTC(2026, 11, 16));
  expect((nextMoon(full, 0.5) - full) / (24 * HOUR)).toBeGreaterThan(29);
  expect((nextMoon(full, 0.5) - full) / (24 * HOUR)).toBeLessThan(30);
});
