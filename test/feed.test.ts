import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Feed, weatherFrom } from "../src/live";

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { weatherFrom(); vi.useRealTimers(); vi.restoreAllMocks(); });

/** A component with `live`, as far as its weather goes: it reads it again whenever it is told to. */
function component(answers: () => boolean) {
  const asked: number[] = [], start = Date.now();
  weatherFrom(async () => {
    asked.push((Date.now() - start) / 1000);
    if (!answers()) throw new Error("no answer");
    return { cloud: 1 };
  });
  const host = { lat: 59.33, lon: 18.07, isConnected: true, hasAttribute: () => true, refresh: () => void feed.read() };
  const feed: Feed = new Feed(host as never);
  feed.read();
  return { feed, asked };
}

test("one lost answer costs half a minute without weather, not a quarter of an hour", async () => {
  let up = false;
  const { feed, asked } = component(() => up);
  await vi.advanceTimersByTimeAsync(1000);
  expect(feed.lost).toBe(true);
  up = true;
  await vi.advanceTimersByTimeAsync(30_000);
  expect(asked).toEqual([0, 30]);
  expect(feed.read()?.cloud).toBe(1);
  expect(feed.lost).toBe(false);
  // From then on every quarter, as always.
  await vi.advanceTimersByTimeAsync(898_000);
  expect(asked.length).toBe(2);
  await vi.advanceTimersByTimeAsync(2000);
  expect(asked.length).toBe(3);
});

test("a source that stays down is asked more and more seldom, and never while nobody is there", async () => {
  const { feed, asked } = component(() => false);
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(asked.slice(0, 6)).toEqual([0, 30, 90, 210, 450, 930]);
  expect(asked.length).toBeLessThan(10);
  const before = asked.length;
  feed.stop();
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(asked.length).toBe(before);
});
