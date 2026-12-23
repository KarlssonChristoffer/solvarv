import { beforeEach, expect, test, vi } from "vitest";

/** As much of a page as the lake's controls need. */
class Fake extends EventTarget {
  attributes = new Map<string, string>();
  parts = new Map<string, Fake>();
  style: Record<string, unknown> = { setProperty() {}, removeProperty() {} };
  dataset: Record<string, string> = {};
  classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
  textContent = ""; hidden = false; className = "";
  get firstChild() { return this.querySelector("first"); }
  get parentElement() { return this.querySelector("parent"); }
  querySelectorAll(name: string): Fake[] { return name === "i" ? [new Fake(), new Fake()] : []; }
  querySelector(name: string) {
    if (!this.parts.has(name)) this.parts.set(name, new Fake());
    return this.parts.get(name)!;
  }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string) { return this.attributes.has(name); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); watched.forEach((w) => w.name === name && w.el === this && w.tell()); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  toggleAttribute(name: string) { this.setAttribute(name, ""); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 500 }; }
  closest() { return null; }
  replaceChildren() {}
  append() {}
  focus() {}
  after() {}
}
let watched: { el: Fake; name: string; tell: () => void }[] = [];
let ids = new Map<string, Fake>();
const $ = (id: string) => {
  if (!ids.has(id)) ids.set(id, new Fake());
  return ids.get(id)!;
};
/** The picture: it has the date and the weather it is given, and is at rest on that date. */
class Lake extends Fake {
  weather: unknown = null;
  sight = { seen: false, dark: false, needs: 5, kp: 2, above: false, facing: "north" };
  minute = 720; playing = false; kp = "live"; sunSpot = null; heading = 1;
  get date() { return this.getAttribute("date") ?? "2026-12-22"; }
  set date(v: string) { this.setAttribute("date", v); }
  get day() { return Date.parse(this.date) / 864e5; }
  look() {}
  hold() {}
  moon() { return null; }
}
vi.stubGlobal("HTMLElement", Fake);
vi.stubGlobal("window", globalThis);
vi.stubGlobal("document", Object.assign(new Fake(), { getElementById: $, createElement: () => new Fake(), documentElement: new Fake() }));
vi.stubGlobal("customElements", { define() {}, get() {} });
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
vi.stubGlobal("addEventListener", () => {});
// What runs frame by frame runs when the test says so.
let frames: ((now: number) => void)[] = [];
vi.stubGlobal("requestAnimationFrame", (f: (now: number) => void) => frames.push(f));
vi.stubGlobal("cancelAnimationFrame", (n: number) => void (frames[n - 1] = () => {}));
let sights: ((all: { isIntersecting: boolean }[]) => void)[] = [];
for (const name of ["ResizeObserver", "IntersectionObserver"]) vi.stubGlobal(name, class {
  constructor(tell: (typeof sights)[number]) { if (name === "IntersectionObserver") sights.push(tell); }
  observe() {} unobserve() {} disconnect() {}
});
vi.stubGlobal("MutationObserver", class {
  constructor(private tell: () => void) {}
  observe(el: Fake, o: { attributeFilter: string[] }) { for (const name of o.attributeFilter) watched.push({ el, name, tell: () => queueMicrotask(this.tell) }); }
  disconnect() {}
});
const { lakeControls, stormToShow } = await import("../demo/lake");

const KIRUNA = { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" }, STOCKHOLM = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
function setUp(date?: string) {
  let place = { name: "Kiruna", at: KIRUNA };
  const el = new Lake();
  if (date) el.date = date;
  const lake = lakeControls(el as never, { place: () => place.at, name: () => place.name, changed() {} });
  const headline = () => `${$("w-month").textContent} ${$("w-day").textContent}`;
  return { el, lake, headline, to: (name: string, at: typeof KIRUNA) => { place = { name, at }; lake.placed(); } };
}
beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-22T20:09:00Z"), toFake: ["Date", "setTimeout", "clearTimeout"] });
  watched = [];
  ids = new Map();
  frames = [];
});

// The headline once said December while the picture stood in August, and Now did not help: it went by the headline.
test("the headline follows whatever date the picture is given", async () => {
  const { el, lake, headline } = setUp();
  expect(headline()).toBe("December 22");
  el.date = "2026-08-22";
  await Promise.resolve();
  expect(headline()).toBe("August 22");
  expect(lake.date).toBe(Date.parse("2026-08-22") / 864e5);
  expect(el.date).toBe("2026-08-22");
  expect($("sun").textContent).toMatch(/^16 h/);
});

test("a date given in the middle of a trip through the dates is where the picture ends", async () => {
  const { el, lake, headline } = setUp("2026-08-22");
  $("w-month").dispatchEvent(Object.assign(new Event("keydown"), { key: "ArrowRight" }));
  expect(el.date).toBe("2026-09-22");
  el.date = "2026-12-24";
  await Promise.resolve();
  frames.splice(0).forEach((f) => f(performance.now()));
  await Promise.resolve();
  expect(el.date).toBe("2026-12-24");
  expect(headline()).toBe("December 24");
  expect(lake.date).toBe(Date.parse("2026-12-24") / 864e5);
});

test("a date the picture has when the controls are made is kept", () => {
  const { el, headline } = setUp("2026-08-22");
  expect(headline()).toBe("August 22");
  expect(el.date).toBe("2026-08-22");
});

test("another place keeps the date, and does not say the weather of the place before", () => {
  const { el, headline, to } = setUp();
  el.weather = { temperature: -8, cloud: 1, rain: 0, snowfall: 0, wind: 1, code: 45, given: ["cloud", "temperature", "code"], ahead: [] };
  el.dispatchEvent(new Event("solvarv-weather"));
  expect($("now-text").textContent).toContain("-8°");
  // The picture has none for the new place until it has been fetched.
  el.weather = null;
  to("Stockholm", STOCKHOLM);
  expect($("now-text").textContent).toBe("");
  expect(headline()).toBe("December 22");
});

// In Kiruna the lights are there on nearly every night, so the button once left them at a calm 1.7: a thin line hardly to be seen.
test("the button for the northern lights gives a show in the far north too, and leaves a storm that is one already", () => {
  expect(stormToShow(1.67, 0)).toBe("4");
  expect(stormToShow(3.7, 0)).toBe("");
  expect(stormToShow(2, 5)).toBe("7");
  expect(stormToShow(7, 5)).toBe("");
  expect(stormToShow(4, 8.5)).toBe("9");
  expect(stormToShow(9, 8.5)).toBe("");
});

test("the sun follows the hand that pulls it, whichever way it goes there", () => {
  for (const heading of [1, -1]) for (const side of [1, -1]) {
    frames = [];
    sights = [];
    const { el } = setUp(), held: number[] = [], knob = $("sun-hold").querySelector("b");
    Object.assign(el, { heading, hold: (m?: number) => { if (m !== undefined) held.push(m); } });
    const point = (type: string, clientX: number) => knob.dispatchEvent(Object.assign(new Event(type), { button: 0, pointerId: 1, clientX }));
    const from = performance.now(), clock = vi.spyOn(performance, "now").mockReturnValue(from);
    sights.forEach((tell) => tell([{ isIntersecting: true }]));
    point("pointerdown", 500);
    point("pointermove", 500 + side * 200);
    clock.mockReturnValue(from + 100);
    frames.splice(0).forEach((f) => f(from + 100));
    clock.mockRestore();
    point("pointerup", 500 + side * 200);
    expect(Math.sign(held[0]! - 720), `pulled ${side} where it goes ${heading}`).toBe(side * heading);
  }
});
