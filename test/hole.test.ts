import { expect, test } from "vitest";
import { enough, live, moment } from "../demo/hole";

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
  expect(live(END)).toMatchObject({ pull: 0, wind: 0, sun: 1, lit: 1, fall: 0, tip: 0 });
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

test("the ring feels it as soon as the sun gives way, and more all the time", () => {
  expect(live(0)).toEqual({ pull: 0, wind: 0, sun: 1, lit: 1, fall: 0, tip: 0 });
  expect(live(0.15).pull).toBeGreaterThan(0.08);
  expect(live(0.15).wind).toBeGreaterThan(0.03);
  for (let t = 0; t < 2.3; t += 1 / 60) {
    const a = live(t), b = live(t + 1 / 60);
    expect(b.pull, `the pull at ${t.toFixed(2)} s`).toBeGreaterThanOrEqual(a.pull);
    expect(b.wind, `the winding at ${t.toFixed(2)} s`).toBeGreaterThan(a.wind);
    expect(b.wind - a.wind).toBeLessThan(0.05);
  }
});

test("the ring never stands still before all of it has gone down", () => {
  for (let t = 0.2; t < 5.3; t += 1 / 60) expect(live(t + 1 / 60).wind - live(t).wind, `at ${t.toFixed(2)} s`).toBeGreaterThan(0.0015);
  for (let t = 1.95; t < 5.25; t += 1 / 60) expect(live(t + 1 / 60).fall, `at ${t.toFixed(2)} s`).toBeGreaterThan(live(t).fall);
  expect(live(5.3).fall).toBe(1);
});

test("on a page that stutters it is the time it was held that counts", () => {
  expect(enough(0.4, 700)).toBe(false);
  expect(enough(0.4, 1900)).toBe(true);
  expect(enough(1.8, 0)).toBe(true);
});
