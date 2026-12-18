import { expect, test } from "vitest";
import { dot, face, toward, underSun, unpack } from "../src/globe";
import { CITIES, LAKES, LAND } from "../src/map";
import { sunAltitude } from "../src/sun";

test("the sun is straight up at the place under it", () => {
  for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2027, 0, 1); ms += 37 * 3_600_000) {
    const { lat, lon } = underSun(ms);
    expect(sunAltitude(ms, lat, lon)).toBeGreaterThan(89.99);
  }
});

test("the sun stands over the tropics at the solstices and the equator at the equinox", () => {
  expect(underSun(Date.UTC(2026, 5, 21, 8, 25)).lat).toBeCloseTo(23.44, 1);
  expect(underSun(Date.UTC(2026, 11, 21, 20, 50)).lat).toBeCloseTo(-23.44, 1);
  expect(Math.abs(underSun(Date.UTC(2026, 2, 20, 14, 46)).lat)).toBeLessThan(0.05);
});

test("the place in the middle is toward us, with north up and east to the right", () => {
  const [right, up, out] = face({ lat: 30, lon: 100 });
  expect(dot(toward({ lat: 30, lon: 100 }), out)).toBeCloseTo(1);
  expect(dot(toward({ lat: 30, lon: 110 }), right)).toBeGreaterThan(0.1);
  expect(dot(toward({ lat: 40, lon: 100 }), up)).toBeGreaterThan(0.1);
});

/** Counts the coasts west of a place. An odd number means it is inside. */
function inside(text: string, lon: number, lat: number) {
  const all = unpack(text);
  let odd = false, x = 0, y = 0;
  for (let i = 0; i < all.length;) {
    const count = all[i++]!;
    const ring = Array.from({ length: count }, () => [(x += all[i++]!) / 10, (y += all[i++]!) / 10] as const);
    ring.forEach(([a, b], k) => {
      const [u, v] = ring[(k + 1) % count]!;
      if (b > lat !== v > lat && lon < ((u - a) * (lat - b)) / (v - b) + a) odd = !odd;
    });
  }
  return odd;
}

test("the map has land, sea and lakes where they are", () => {
  for (const [lon, lat] of [[14.16, 57.5], [-100, 40], [134, -25], [25, 0], [0, -85], [-42, 72]] as const) expect(inside(LAND, lon, lat)).toBe(true);
  for (const [lon, lat] of [[-30, 30], [-150, 0], [80, -30], [19.5, 58.5], [5, 40]] as const) expect(inside(LAND, lon, lat)).toBe(false);
  expect(inside(LAKES, -87, 43.5)).toBe(true); // Lake Michigan
  expect(inside(LAKES, 13.3, 58.9)).toBe(true); // Vänern
  expect(unpack(CITIES).length % 3).toBe(0);
});
