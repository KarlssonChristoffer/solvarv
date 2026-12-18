import { expect, test } from "vitest";
import { FULL, Pacer, REST, START, STEPS, judge } from "../src/pace";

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
