import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { Peaks } from "../src/peaks";
import { PATIENCE, rise } from "../src/rise";

let whole: Uint8Array;
beforeAll(() => { const all = new Peaks(); all.advance(); whole = all.pixels; });
afterEach(() => vi.unstubAllGlobals());

const same = (got: Uint8Array) => got.length === whole.length && got.every((v, i) => v === whole[i]);
const ground = () => new Promise<Uint8Array>((done) => rise(done));
/** A worker that does this as soon as somebody listens for it, and nothing else. */
const only = (kind: string, event: object) => class {
  static ended = 0;
  addEventListener(name: string, tell: (e: object) => void) { if (name === kind) setTimeout(() => tell(event)); }
  terminate() { (this.constructor as unknown as { ended: number }).ended++; }
};

test("the mountains come from the worker where there is one", async () => {
  const sent = new Uint8Array(4), Works = only("message", { data: sent });
  vi.stubGlobal("Worker", Works);
  expect(await ground()).toBe(sent);
  expect(Works.ended).toBe(1);
});

test("the page works them out itself where there are no workers", async () => {
  vi.stubGlobal("Worker", undefined);
  expect(same(await ground())).toBe(true);
}, 60000);

test("the page works them out itself where making a worker is refused", async () => {
  vi.stubGlobal("Worker", class { constructor() { throw new DOMException("no", "SecurityError"); } });
  expect(same(await ground())).toBe(true);
}, 60000);

test("the page works them out itself where the worker fails to start", async () => {
  const Fails = only("error", {});
  vi.stubGlobal("Worker", Fails);
  expect(same(await ground())).toBe(true);
  expect(Fails.ended).toBe(1);
}, 60000);

test("the page works them out itself where the worker never answers, and is told once", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  try {
    const Silent = only("nothing", {}), told: Uint8Array[] = [];
    vi.stubGlobal("Worker", Silent);
    rise((pixels) => told.push(pixels));
    await vi.advanceTimersByTimeAsync(PATIENCE - 100);
    expect(told.length).toBe(0);
    await vi.advanceTimersByTimeAsync(60000);
    expect(told.length).toBe(1);
    expect(same(told[0]!)).toBe(true);
    expect(Silent.ended).toBe(1);
  } finally {
    vi.useRealTimers();
  }
}, 60000);
