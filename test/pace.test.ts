import { expect, test } from "vitest";
import { FULL, Pacer, REST, START, STEPS, judge, nextPart, waitsFor, type Moment } from "../src/pace";
import day from "../src/day.ts?raw";

type Device = {
  /** Time between two pictures of the screen. */
  screen: number;
  /** What a whole frame at full sharpness costs the graphics card. */
  paint: number;
  /** Work of the page itself that holds up every frame. */
  page?: number;
  goal?: number;
};

/** Runs a device for some seconds. Returns the share of sharpness after each change. */
function run(device: (second: number) => Device, seconds: number, pacer = new Pacer()) {
  const seen = [pacer.share];
  for (let now = 0, n = 0; now < seconds * 1000; n++) {
    const { screen, paint, page = 0, goal = FULL } = device(now / 1000);
    const work = paint * pacer.share ** 2;
    const gap = Math.max(goal > FULL ? REST : 0, Math.ceil(Math.max(work, page) / screen - 0.01) * screen);
    now += gap;
    if (n % 3 === 0) pacer.worked(work);
    pacer.frame(gap, goal);
    if (pacer.share !== seen.at(-1)) seen.push(pacer.share);
  }
  return seen;
}

test("a device that keeps up is left alone, at any screen speed", () => {
  for (const screen of [1000 / 144, 1000 / 120, 1000 / 90, 1000 / 60, 1000 / 30]) {
    expect(run(() => ({ screen, paint: 6 }), 60), `${screen}`).toEqual([1]);
  }
});

test("a 120 Hz screen is not a reason to blur what runs at 60", () => {
  expect(run(() => ({ screen: 1000 / 120, paint: 14 }), 60)).toEqual([1]);
});

test("a slow device gets fewer pixels, soon, and then stays there", () => {
  const seen = run(() => ({ screen: 1000 / 60, paint: 30 }), 600);
  expect(seen.at(-1)! ** 2 * 30).toBeLessThan(FULL);
  expect(seen.length).toBeLessThanOrEqual(3);
  expect(run(() => ({ screen: 1000 / 60, paint: 30 }), 3).length).toBeGreaterThan(1);
});

test("one that is far too slow stops at half and no lower", () => {
  expect(run(() => ({ screen: 1000 / 60, paint: 400 }), 30).at(-1)).toBe(STEPS.at(-1));
});

test("a busy page is not the picture's fault", () => {
  expect(run(() => ({ screen: 1000 / 60, paint: 5, page: 60 }), 60)).toEqual([1]);
});

test("a screen slowed down to save power is not a slow picture", () => {
  expect(run((s) => ({ screen: s < 10 ? 1000 / 60 : 1000 / 30, paint: 12 }), 60)).toEqual([1]);
});

test("a resting picture is not late", () => {
  expect(run(() => ({ screen: 1000 / 60, paint: 12, goal: REST }), 60)).toEqual([1]);
});

test("a slow frame now and then, and a pause, change nothing", () => {
  const pacer = new Pacer();
  for (let i = 0; i < 3000; i++) {
    const gap = i % 200 === 199 ? 5000 : i % 9 === 8 ? 120 : FULL;
    pacer.worked(gap > FULL ? 100 : 5);
    pacer.frame(gap, FULL);
    expect(pacer.share).toBe(1);
  }
});

test("sharpness comes back one step at a time when there is room for it", () => {
  const seen = run((s) => ({ screen: 1000 / 60, paint: s < 20 ? 60 : 6 }), 90);
  expect(seen.at(-1)).toBe(1);
  const low = seen.indexOf(Math.min(...seen));
  expect(seen.slice(low)).toEqual(STEPS.slice(0, STEPS.indexOf(seen[low]!) + 1).reverse());
});

test("a step up that does not last is tried less and less often", () => {
  // Runs warm: it looks as if there is room at the lower step, and there is none at the higher.
  let pace = { ...START, step: 1 };
  const changes: number[] = [];
  for (let s = 0; s < 3600; s++) {
    const next = pace.step ? judge(pace, FULL, 7, FULL, 1000) : judge(pace, 33, 30, FULL, 1000);
    if (next.step !== pace.step) changes.push(s);
    pace = next.step > 1 ? { ...next, step: 1 } : next;
  }
  expect(changes.length).toBeLessThan(20);
  expect(changes.filter((s) => s > 1800).length).toBeLessThan(5);
});

// ---- What is built when ----
const need = { need: true }, away = { need: true, idle: true }, extra = {}, bird = { passing: true }, hidden = { idle: true };
const moment = (m: Partial<Moment> = {}): Moment => ({ opened: true, covered: false, free: false, rest: Infinity, since: Infinity, took: 0, lacked: 0, ...m });

test("the first picture waits for what it shows and cannot be without, and for nothing else", () => {
  expect([need, away, extra, bird, hidden, { need: true, passing: true }].map(waitsFor)).toEqual([true, false, false, false, false, false]);
  expect(nextPart([hidden, bird, away, need], moment({ opened: false }))).toBe(3);
  expect(nextPart([hidden, bird, away, extra], moment({ opened: false }))).toBe(-1);
});
test("after that, what is in sight comes before what is not", () => {
  expect(nextPart([away, bird, extra, need], moment())).toBe(3);
  expect(nextPart([away, bird, extra], moment())).toBe(2);
  // The headland one turns to in the evening comes before a bird, which nobody misses, and the bird before a rain that may never fall.
  expect(nextPart([bird, away], moment())).toBe(1);
  expect(nextPart([hidden, bird], moment())).toBe(1);
  expect(nextPart([hidden, away], moment())).toBe(1);
  expect(nextPart([hidden], moment())).toBe(0);
  expect(nextPart([], moment())).toBe(-1);
});
test("nothing extra is built in the middle of a sunset, unless it goes on and on", () => {
  expect(nextPart([extra], moment({ rest: 0, since: 1000 }))).toBe(-1);
  expect(nextPart([extra], moment({ rest: 0, since: 1000, lacked: 3500 }))).toBe(0);
  // What the picture is not whole without comes at once, with some frames in between.
  expect(nextPart([need], moment({ rest: 0, since: 100 }))).toBe(-1);
  expect(nextPart([need], moment({ rest: 0, since: 300 }))).toBe(0);
  // What is out of sight waits for a longer rest.
  expect(nextPart([away], moment({ rest: 0, since: 5000, lacked: 9000 }))).toBe(-1);
  expect(nextPart([away], moment({ rest: 600, since: 5000 }))).toBe(-1);
});
test("a picture left alone goes on nearly all of the time, however slow the computer", () => {
  for (const part of [bird, away, hidden]) {
    expect(nextPart([part], moment({ since: 1000, took: 100 }))).toBe(0);
    expect(nextPart([part], moment({ since: 5000, took: 1000 }))).toBe(-1);
    expect(nextPart([part], moment({ since: 6500, took: 1000 }))).toBe(0);
  }
  // What is in sight and missing does not wait for that.
  expect(nextPart([extra], moment({ since: 300, took: 1000 }))).toBe(0);
  expect(nextPart([need], moment({ since: 300, took: 1000 }))).toBe(0);
});
test("the time under a still picture is for what is in sight only", () => {
  // One right after the other: nothing is drawn under it meanwhile, so there is nobody to wait for.
  expect(nextPart([away, extra], moment({ covered: true, rest: 0, since: 0 }))).toBe(1);
  expect(nextPart([away], moment({ covered: true }))).toBe(-1);
  expect(nextPart([bird], moment({ covered: true }))).toBe(-1);
});
test("where building disturbs nothing, nothing waits", () => {
  for (const part of [need, extra, bird, away, hidden]) expect(nextPart([part], moment({ free: true, rest: 0, since: 0 }))).toBe(0);
});
test("northern lights that cannot be seen from there hold nothing up", () => {
  expect(day).toMatch(/LIGHTS : null, idle: !night, passing: !seen/);
  expect(day).toMatch(/const seen = kp >= needs && /);
});
