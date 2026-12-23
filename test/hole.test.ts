import { expect, test } from "vitest";
import { enough, moment } from "../demo/hole";

const sizes = { sun: 82, hole: 25, full: 110, far: 1200 };
const END = 14.9;

test("the hole grows by what it takes, until it is larger than the sun was", () => {
  expect(moment(2.6, sizes).uHole).toBeCloseTo(sizes.hole, 0);
  expect(moment(9, sizes).uHole).toBeCloseTo(sizes.full, 0);
  expect(sizes.full).toBeGreaterThan(sizes.sun);
});

test("the disk still shines while the words are read", () => {
  expect(moment(9.5, sizes).uFeed).toBeGreaterThan(0.9);
});

test("the sun, the page and the sky are as they were in the end", () => {
  const m = moment(END, sizes);
  expect(m.uShrink).toBe(1);
  expect(m.uPage).toBe(1);
  expect(m.uSheet).toBe(0);
  for (const gone of [m.uDust, m.uStars, m.uFeed, m.uBend, m.uRing, m.uFlash, m.uShow]) expect(gone).toBeCloseTo(0, 5);
});

test("nothing about the hole jumps from one frame to the next", () => {
  for (let t = 0; t < END; t += 1 / 60) {
    const a = moment(t, sizes), b = moment(t + 1 / 60, sizes);
    expect(Math.abs(b.uHole - a.uHole), `the hole at ${t.toFixed(2)} s`).toBeLessThan(9);
    for (const k of ["uFeed", "uDust", "uLift"] as const) expect(Math.abs(b[k] - a[k]), `${k} at ${t.toFixed(2)} s`).toBeLessThan(0.08);
  }
});

test("the time it takes to get ready counts as held", () => {
  expect(enough(0, 700)).toBe(false);
  expect(enough(0.4, 1900)).toBe(true);
  expect(enough(1.8, 0)).toBe(true);
});
