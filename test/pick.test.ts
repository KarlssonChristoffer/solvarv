import { expect, test, vi } from "vitest";

/** As much of a page as the year needs to be pointed at. Every element is 365 px wide, so in the flat view a pixel is a day. */
class Fake extends EventTarget {
  attributes = new Map<string, string>();
  parts = new Map<string, Fake>();
  style = { setProperty() {}, removeProperty() {} };
  classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
  isConnected = false;
  clientWidth = 365; clientHeight = 100; offsetWidth = 50; offsetHeight = 20; offsetLeft = 0; offsetTop = 0;
  attachShadow() { return this; }
  insertAdjacentHTML() {}
  querySelectorAll() { return []; }
  querySelector(name: string) {
    if (!this.parts.has(name)) this.parts.set(name, new Fake());
    return this.parts.get(name)!;
  }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string) { return this.attributes.has(name); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 365, height: 100 }; }
  getRootNode() { return page; }
  replaceChildren() {}
  append() {}
  remove() {}
  get lastElementChild() { return this.querySelector("last"); }
  closest() { return null; }
}
const linked = new Map<string, unknown>();
const page = Object.assign(new Fake(), { createElement: () => new Fake(), documentElement: new Fake(), getElementById: (id: string) => linked.get(id) ?? null });

vi.stubGlobal("HTMLElement", Fake);
vi.stubGlobal("document", page);
vi.stubGlobal("customElements", { define() {}, get() {} });
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
vi.stubGlobal("requestAnimationFrame", () => 0);
vi.stubGlobal("cancelAnimationFrame", () => {});
vi.stubGlobal("setInterval", () => 0);
for (const name of ["ResizeObserver", "IntersectionObserver"]) vi.stubGlobal(name, class { observe() {} unobserve() {} disconnect() {} });
const { SolvarvYear } = await import("../src/year");
const { SolvarvDay } = await import("../src/day");

function setUp() {
  const year = new SolvarvYear() as InstanceType<typeof SolvarvYear> & Fake;
  const lake = Object.assign(Object.create(SolvarvDay.prototype), { attributes: new Map() });
  linked.set("lake", lake);
  for (const [k, v] of [["from", "2026-01-01"], ["to", "2026-12-31"], ["view", "sky"], ["for", "lake"]]) year.setAttribute(k!, v!);
  year.connectedCallback();
  const told: string[] = [];
  year.addEventListener("solvarv-select", (e) => told.push((e as CustomEvent<{ date: string }>).detail.date));
  const plot = year.querySelector(".plot")!;
  const mouse = (type: string, x = 0) => plot.dispatchEvent(Object.assign(new Event(type), { pointerType: "mouse", clientX: x, clientY: 50 }));
  return { year, lake, told, mouse };
}

// A mouse that only rested where the ring draws itself once sent the day view to July, until it moved again.
test("a day under the mouse is not picked, so the page and the linked day are not told of it", () => {
  const { year, lake, told, mouse } = setUp();
  mouse("pointermove", 194.5);
  mouse("pointermove", 200.5);
  mouse("pointerleave");
  expect(told).toEqual([]);
  expect(lake.getAttribute("date")).toBeNull();
  expect(year.selected).toBe("2026-12-31");
});

test("a day that is pressed is picked, and the page and the linked day are told once", () => {
  const { year, lake, told, mouse } = setUp();
  mouse("pointermove", 194.5);
  mouse("pointerdown", 194.5);
  mouse("pointermove", 20.5);
  mouse("pointerleave");
  expect(told).toEqual(["2026-07-14"]);
  expect(lake.getAttribute("date")).toBe("2026-07-14");
  expect(year.selected).toBe("2026-07-14");
});

// The day view has a date of its own to choose. A new size of the window once put the picture back to the ring's day.
test("the linked day keeps a date chosen there when the ring is drawn again, until a day is picked", () => {
  const { year, lake, mouse } = setUp();
  const draw = () => (year as unknown as { draw(): void }).draw();
  draw();
  expect(lake.getAttribute("date")).toBe("2026-12-31");
  mouse("pointerdown", 194.5);
  lake.date = "2026-12-21";
  draw();
  expect(lake.getAttribute("date")).toBe("2026-12-21");
  mouse("pointerdown", 194.5);
  expect(lake.getAttribute("date")).toBe("2026-07-14");
});
