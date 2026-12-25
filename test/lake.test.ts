import { beforeEach, expect, test, vi } from "vitest";

/** As much of a page as the lake's controls need. */
class Fake extends EventTarget {
  attributes = new Map<string, string>();
  parts = new Map<string, Fake>();
  style: Record<string, unknown> = { setProperty() {}, removeProperty() {} };
  dataset: Record<string, string> = {};
  classes = new Set<string>();
  classList = {
    toggle: (n: string, on?: boolean) => void ((on ?? !this.classes.has(n)) ? this.classes.add(n) : this.classes.delete(n)),
    add: (n: string) => void this.classes.add(n), remove: (n: string) => void this.classes.delete(n), contains: (n: string) => this.classes.has(n),
  };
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
  /** A look round, which here is at once where it is asked to be. */
  asked: ({ turn: number; up: number; zoom: number }) | null = null;
  there: { kind: string; x: number; y: number; size: number } | null = null;
  peek(to: { turn?: number; up?: number; zoom?: number } | null) {
    this.asked = to && { ...(this.asked ?? { turn: 0.5, up: 0.5, zoom: 1 }), ...to };
    this.dispatchEvent(new Event("solvarv-peek"));
  }
  get peeking() { return this.asked && { ...this.asked, turn: ((this.asked.turn % 1) + 1) % 1 }; }
  within(x: number, y: number) { const a = this.there; return a && Math.hypot(a.x - x, a.y - y) < a.size + 0.012 ? a : null; }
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

// ---- Looking around. The picture is 1000 wide and 500 high here. ----

/** Makes the controls and presses "Look around". */
function looking() {
  const made = setUp();
  $("look").hidden = true;
  $("b-look").dispatchEvent(new Event("click"));
  const view = $("look-view");
  const point = (type: string, x: number, y: number, more: object = {}) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, ...more });
    view.dispatchEvent(e);
    return e;
  };
  const drag = (from: [number, number], to: [number, number], more: object = {}) => {
    point("pointerdown", ...from, more);
    point("pointermove", ...to, more);
    point("pointerup", ...to, more);
  };
  const wheel = (deltaY: number, x = 500, y = 250, more: object = {}) => {
    const e = Object.assign(new Event("wheel", { cancelable: true }), { deltaY, deltaMode: 0, clientX: x, clientY: y, ctrlKey: false, ...more });
    $("look").dispatchEvent(e);
    return e;
  };
  const key = (name: string) => {
    const e = Object.assign(new Event("keydown", { cancelable: true }), { key: name });
    document.dispatchEvent(e);
    return e;
  };
  return { ...made, view, point, drag, wheel, key, at: () => made.el.asked! };
}
/** Where a place in what is seen is in the whole picture: the way in turns, and the height. */
const placed = (a: { turn: number; up: number; zoom: number }, x: number, y: number) =>
  [a.turn + ((x / 1000 - 0.5) * 2) / a.zoom / 6.4, a.up + (0.5 - y / 500) / a.zoom];

test("Look around holds the time where it is, and Done lets it go", () => {
  const { el } = looking();
  expect(el.asked).not.toBeNull();
  expect($("look").hidden).toBe(false);
  expect($("lake").classList.contains("looking")).toBe(true);
  expect($("look-way").textContent).toBe("Looking south");
  $("look-done").dispatchEvent(new Event("click"));
  expect(el.asked).toBeNull();
  expect($("look").hidden).toBe(true);
  expect($("lake").classList.contains("looking")).toBe(false);
});

test("the picture goes with the hand, both ways and up and down, and by less the further in", () => {
  const { at, drag, wheel } = looking();
  drag([500, 250], [600, 250]);
  // Pulled to the right, what was at the pointer is under it still: the camera looks further left.
  expect(at().turn).toBeCloseTo(0.5 - 100 / 500 / 6.4);
  drag([600, 250], [400, 250]);
  expect(at().turn).toBeCloseTo(0.5 + 100 / 500 / 6.4);
  drag([500, 100], [500, 200]);
  // Pulled down, one looks higher.
  expect(at().up).toBeCloseTo(0.7);
  drag([500, 200], [500, 150]);
  expect(at().up).toBeCloseTo(0.6);
  for (let i = 0; i < 20; i++) wheel(-500);
  const was = at().turn;
  drag([500, 250], [600, 250]);
  expect(was - at().turn).toBeCloseTo(100 / 500 / 8 / 6.4);
});

test("one cannot pull past the water or past straight up, and turns straight back from there", () => {
  const { at, drag } = looking();
  drag([500, 0], [500, 5000]);
  const top = at().up;
  expect(top).toBeCloseTo(2.12 - 0.5);
  drag([500, 250], [500, 200]);
  expect(at().up).toBeCloseTo(top - 0.1);
  drag([500, 5000], [500, 0]);
  expect(at().up).toBeCloseTo(0.5);
});

test("the wheel zooms towards the pointer, up to 8 times and back, and the page does not scroll", () => {
  const { at, wheel } = looking();
  const before = placed(at(), 800, 100);
  const event = wheel(-100, 800, 100);
  expect(event.defaultPrevented).toBe(true);
  expect(at().zoom).toBeGreaterThan(1.1);
  const after = placed(at(), 800, 100);
  expect(after[0]).toBeCloseTo(before[0]!);
  expect(after[1]).toBeCloseTo(before[1]!);
  for (let i = 0; i < 30; i++) wheel(-200);
  expect(at().zoom).toBe(8);
  for (let i = 0; i < 30; i++) wheel(200);
  expect(at().zoom).toBe(1);
});

test("two fingers zoom", () => {
  const { at, point } = looking();
  const finger = (id: number) => ({ pointerId: id, pointerType: "touch" });
  point("pointerdown", 450, 250, finger(1));
  point("pointerdown", 550, 250, finger(2));
  point("pointermove", 400, 250, finger(1));
  point("pointermove", 600, 250, finger(2));
  expect(at().zoom).toBeCloseTo(2);
});

test("a hand that lets go while moving throws the picture a little further, but not for who wants less motion", () => {
  for (const calm of [false, true]) {
    vi.stubGlobal("matchMedia", () => ({ matches: calm, addEventListener() {} }));
    const { at, point } = looking();
    const timed = (type: string, x: number, t: number) => {
      const e = Object.assign(new Event(type), { button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: 250 });
      Object.defineProperty(e, "timeStamp", { value: t });
      $("look-view").dispatchEvent(e);
    };
    void point;
    timed("pointerdown", 500, 1000);
    timed("pointermove", 520, 1030);
    timed("pointermove", 540, 1060);
    timed("pointerup", 540, 1070);
    const pulled = 0.5 - 40 / 500 / 6.4;
    if (calm) expect(at().turn).toBeCloseTo(pulled);
    else expect(at().turn).toBeLessThan(pulled - 0.02);
    ids = new Map();
  }
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
});

test("the keys turn, look up and down, zoom and are done", () => {
  const { el, at, key } = looking();
  expect(key("ArrowRight").defaultPrevented).toBe(true);
  expect(at().turn).toBeGreaterThan(0.5);
  key("ArrowLeft");
  key("ArrowLeft");
  expect(at().turn).toBeLessThan(0.5);
  key("ArrowUp");
  expect(at().up).toBeGreaterThan(0.5);
  key("ArrowDown");
  key("+");
  expect(at().zoom).toBeCloseTo(1.5);
  key("-");
  expect(at().zoom).toBe(1);
  key("Escape");
  expect(el.asked).toBeNull();
  // Then the arrows are the page's again.
  expect(key("ArrowDown").defaultPrevented).toBe(false);
});

test("an animal that is pointed at or tapped while zoomed in is named", () => {
  const { el, point, wheel } = looking();
  el.there = { kind: "swan", x: 0.3, y: 0.6, size: 0.05 };
  const name = () => ($("look-name").hidden ? "" : $("look-name").textContent);
  point("pointermove", 300, 300);
  expect(name()).toBe("");
  wheel(-300, 300, 300);
  point("pointermove", 300, 300);
  expect(name()).toBe("Whooper swan");
  point("pointermove", 900, 100);
  expect(name()).toBe("");
  el.there = { kind: "osprey", x: 0.3, y: 0.6, size: 0.05 };
  const finger = { pointerType: "touch" };
  point("pointerdown", 300, 300, finger);
  point("pointerup", 300, 300, finger);
  expect(name()).toBe("Osprey");
});

// A link such as /day/?date=2026-06-21&time=04:30 writes both on the picture before the controls are there.
test("a picture that already has a date and a time keeps them, and the code says so", () => {
  const el = new Lake();
  el.date = "2026-06-21";
  el.setAttribute("time", "04:30");
  el.minute = 270;
  const lake = lakeControls(el as never, { place: () => STOCKHOLM, name: () => "Stockholm", changed() {} });
  expect(el.getAttribute("time")).toBe("04:30");
  expect(el.hasAttribute("now")).toBe(false);
  expect(lake.date).toBe(Date.parse("2026-06-21") / 864e5);
  expect(lake.minute).toBe(270);
});

test("on a phone the places to go wait behind one button, and a choice or a press elsewhere puts them away", () => {
  const el = new Lake();
  lakeControls(el as never, { place: () => STOCKHOLM, name: () => "Stockholm", changed() {} });
  const open = () => $("row").classList.contains("open");
  expect(open()).toBe(false);
  $("b-goto").dispatchEvent(new Event("click"));
  expect(open()).toBe(true);
  expect(($("b-goto") as { ariaExpanded?: string }).ariaExpanded).toBe("true");
  $("b-goto").dispatchEvent(new Event("click"));
  expect(open()).toBe(false);
});
