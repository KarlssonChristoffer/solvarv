import { expect, test } from "vitest";
import { galaxyOver, overhead, starTime, stars } from "../src/stars";

const RAD = Math.PI / 180;
const all = stars();
// In the order of the list: the brightest first.
const [sirius] = all;
const named = (ra: number) => all.find((s) => Math.abs(s.ra - ra * 15 * RAD) < 1e-9)!;
/** Degrees between two stars. */
const apart = (a: typeof sirius, b: typeof sirius) =>
  Math.acos(a!.sin * b!.sin + a!.cos * b!.cos * Math.cos(a!.ra - b!.ra)) / RAD;

test("the stars are a fixed lot, the brightest first", () => {
  expect(all.length).toBe(1500);
  expect(sirius!.bright).toBe(1);
  expect(stars()).toBe(all);
  expect(all.every((s) => s.bright > 0 && s.bright <= 1 && s.warm >= 0 && s.warm <= 1)).toBe(true);
});

test("well-known stars are as far apart as they are in the sky", () => {
  const betelgeuse = named(5.919), rigel = named(5.242), vega = named(18.616), altair = named(19.846), deneb = named(20.69);
  expect(apart(betelgeuse, rigel)).toBeCloseTo(18.6, 0);
  expect(apart(named(5.533), named(5.679))).toBeCloseTo(2.7, 0); // the ends of Orion's belt
  expect(apart(vega, altair)).toBeCloseTo(34.2, 0);
  expect(apart(vega, deneb)).toBeCloseTo(23.8, 0);
  expect(apart(named(11.062), named(11.031))).toBeCloseTo(5.4, 0); // the pointers of the Plough
  expect(apart(named(12.443), named(12.519))).toBeCloseTo(6.0, 0); // the long arm of the Southern Cross
});

test("the pole star stands as high as the place is far north, all night", () => {
  const polaris = named(2.53);
  for (const hour of [0, 6, 12, 18]) {
    const up = overhead(polaris.ra, polaris.sin, polaris.cos, starTime(Date.UTC(2026, 11, 18, hour), 18.07), 59.33).up;
    expect(Math.abs(Math.asin(up) / RAD - 59.33)).toBeLessThan(0.8);
  }
});

test("a star is highest in the south, at ninety less the latitude plus its own height over the equator", () => {
  let best = { up: -1, east: 0, north: 0 };
  for (let m = 0; m < 1440; m++) {
    const o = overhead(sirius!.ra, sirius!.sin, sirius!.cos, starTime(Date.UTC(2026, 11, 18) + m * 60_000, 18.07), 59.33);
    if (o.up > best.up) best = o;
  }
  expect(Math.asin(best.up) / RAD).toBeCloseTo(90 - 59.33 - 16.72, 1);
  expect(best.north).toBeLessThan(0);
  expect(Math.abs(best.east)).toBeLessThan(0.01);
});

test("the stars are back where they were four minutes sooner each day", () => {
  const a = starTime(Date.UTC(2026, 0, 1), 0), b = starTime(Date.UTC(2026, 0, 2) - 235_909, 0);
  expect(Math.abs(Math.sin(a - b))).toBeLessThan(1e-4);
  // At noon on the first day of 2000 the stars had turned 280.46 degrees past Greenwich.
  expect(starTime(Date.UTC(2000, 0, 1, 12), 0) / RAD).toBeCloseTo(280.46, 1);
});

test("the middle of the Milky Way is a quarter turn from its pole", () => {
  const { pole, core } = galaxyOver(Date.UTC(2026, 5, 1), -33.87, 151.21);
  expect(pole.east * core.east + pole.north * core.north + pole.up * core.up).toBeCloseTo(0, 2);
  expect(Math.hypot(pole.east, pole.north, pole.up)).toBeCloseTo(1, 6);
});
