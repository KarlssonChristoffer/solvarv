import { expect, test } from "vitest";
import ring from "../src/ring.ts?raw";
import { enough, live, moment, pit } from "../demo/hole";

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

test("the disk does not go out when it all turns back, nor while the hole gets small", () => {
  for (let t = 8.3; t < 12.8; t += 1 / 60) {
    const m = moment(t, sizes);
    expect(m.uFeed, `how much there is of it at ${t.toFixed(2)} s`).toBeGreaterThan(0.8);
    expect(Math.abs(moment(t + 1 / 60, sizes).uFeed - m.uFeed), `its change at ${t.toFixed(2)} s`).toBeLessThan(0.01);
  }
  // By then the gas around the sun is there, on the ring's own picture.
  expect(moment(13.0, sizes).uKindle * moment(13.0, sizes).uFeed).toBeGreaterThan(0.5);
  expect(moment(13.55, sizes).uKindle).toBe(0);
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

test("the sun turns into the hole: it is there at once, as large as the sun is by then, and full of its light", () => {
  const first = pit(2.29, sizes)!;
  expect(pit(2.2, sizes)).toBeUndefined();
  expect(first.light).toBeGreaterThan(0.95);
  expect(first.size).toBeCloseTo(moment(2.29, sizes).uHole, 5);
  // The light goes out little by little: a black disc that was there from one picture to the next looked laid on.
  for (let t = 2.25; t < 3.2; t += 1 / 60) {
    const a = pit(t, sizes)!, b = pit(t + 1 / 60, sizes)!;
    expect(a.light - b.light).toBeLessThan(0.05);
    expect(b.light).toBeLessThanOrEqual(a.light);
  }
  expect(pit(3.2, sizes)!.light).toBe(0);
});

test("the shadow is drawn in one place at a time: in among the ring while there is one, and else on its own", () => {
  for (let t = 2.3; t < 13.6; t += 1 / 60) {
    const ring = t <= 5.3 || t >= 11.4;
    expect(moment(t, sizes).uSolid, `at ${t.toFixed(2)} s`).toBe(ring ? 0 : 1);
    if (ring) expect(pit(t, sizes), `at ${t.toFixed(2)} s`).toBeDefined();
  }
  expect(pit(END, sizes)).toBeUndefined();
});

test("what is on this side of the hole goes in front of it", () => {
  // The hole is drawn with the sun, which the cloth of the ring can be in front of, and the light of the threads comes after it.
  const draw = ring.slice(ring.indexOf("  draw(f: Frame")), sun = draw.indexOf("this.#common(this.#sun, f)");
  expect(draw.indexOf("cloth();")).toBeLessThan(sun);
  expect(draw.indexOf('s.at("uGlow"), 1)')).toBeGreaterThan(sun);
});
