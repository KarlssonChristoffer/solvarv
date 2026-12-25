import { expect, test } from "vitest";
import { ASIDE, lean, slid, UP } from "../src/head";
import { CAMP, FALLING, FAR, GROVE, HOMEFRONT, HOMELAND, INLET, LANDSCAPE, NEAR, SKERRIES, SUNNY, WILD } from "../src/scene-day";

const SCENES = { CAMP, FALLING, FAR, GROVE, HOMEFRONT, HOMELAND, INLET, LANDSCAPE, NEAR, SKERRIES, SUNNY, WILD };
/** The line of a shader that begins this way, without its comments. */
const line = (scene: string, start: string) => scene.split(/\r?\n/).find((l) => l.trim().startsWith(start))?.trim() ?? "";

test("the animals slide with the head as far as the shaders move what they sit on", () => {
  const across = /float asideOf\(float d\) \{ return uHead\.x \* ([\d.]+) \* d; \}/.exec(LANDSCAPE)![1], up = /const float HEAD_UP = ([\d.]+);/.exec(LANDSCAPE)![1];
  expect(ASIDE).toBe(Number(across));
  expect(UP).toBe(Number(up));
  // The head to the right and up: what is near goes to the left and down.
  expect(slid(1, 0.5, 0.2)[0]).toBeCloseTo(-0.044, 10);
  expect(slid(1, 0.5, 0.2)[1]).toBeCloseTo(-0.0065, 10);
  expect(slid(1, 1, 0)).toEqual([-0, -0]);
});

test("everything that slides does so by the one shared measure", () => {
  // The camp is seen by lines from the eye, and sparks on snow only turn with the head.
  for (const [name, scene] of Object.entries(SCENES)) {
    const code = scene.replace(/\/\/.*/g, "");
    const others = [...code.matchAll(/uHead\.x[^;]*;/g)].map((m) => m[0]).filter((s) => !s.startsWith("uHead.x * 0.22 * d;") && !s.startsWith("uHead.x * 0.374, 1.7 * (1.0 + uHead.y * HEAD_UP)"));
    expect(others, name).toEqual([]);
  }
  // 0.22 of how far under the horizon the ground is, for an eye 1.7 m over it, is as far as the camp's eye goes.
  expect(1.7 * ASIDE).toBeCloseTo(0.374, 10);
});

test("what lies on the lake in fog, rain and driven snow slides with it, and turns with the camera", () => {
  expect(line(FALLING, "vec2 lake =")).toContain("asideOf(inl)");
  expect(line(FALLING, "float mid_ =")).toContain("asideOf(inl)");
  expect(line(FALLING, "float wisp =")).toContain("onLayer(lake.x,");
  expect(line(FALLING, "float rows =")).toContain("asideOf(inl)");
});

test("rain, snow and down in the air slide the more the nearer they are, and none further than the grass at one's feet", () => {
  const cells = /const float CELLS\[5\] = float\[5\]\(([^)]*)\)/.exec(FALLING)![1]!.split(",").map(Number);
  const near = Number(/near_ = ([\d.]+) \/ cells;/.exec(FALLING)![1]);
  const flakes = cells.map((n) => near / n);
  expect([...flakes].sort((a, b) => a - b)).toEqual(flakes);
  expect(flakes[0]).toBeLessThan(0.03);
  expect(flakes.at(-1)).toBeGreaterThan(0.3);
  expect(flakes.at(-1)).toBeLessThan(0.41);
  const rain = Number(/asideOf\(([\d.]+) \/ cols\)/.exec(FALLING)![1]);
  expect(rain / (150 / (1 + 1.3 * 4))).toBeLessThan(0.37);
  const down = Number(/near_ = ([\d.]+) \/ cells;/.exec(SUNNY)![1]);
  expect(down / 7).toBeLessThan(0.37);
  expect(line(SUNNY, "vec2 f = (w +")).toContain("asideOf(near_)");
  expect(line(SUNNY, "w += ")).toContain("asideOf(");
  expect(line(SUNNY, "float drift_ =")).toContain("hangs.x");
  expect(line(SUNNY, "vec2 hangs =")).toContain("asideOf(");
});

/** The head on its way after a pointer, a frame at a time: where it is after each. */
function follow(to: (t: number) => number, seconds: number, rate: number) {
  let at = 0, speed = 0;
  const way: number[] = [];
  for (let i = 1; i <= Math.round(seconds * rate); i++) {
    [at, speed] = lean(at, speed, to(i / rate), 1 / rate);
    way.push(at);
  }
  return way;
}

test("the head gets there soon, does not swing past, and comes to rest", () => {
  const way = follow(() => 1, 1, 165);
  expect(Math.max(...way)).toBeLessThanOrEqual(1);
  expect(way[Math.round(0.45 * 165)]).toBeGreaterThan(0.93);
  expect(way.at(-1)).toBe(1);
});

test("the head goes the same way however many pictures a second there are", () => {
  const slow = follow(() => 1, 0.5, 30), fast = follow(() => 1, 0.5, 165 * 2);
  for (let i = 0; i < slow.length; i++) expect(slow[i]).toBeCloseTo(fast[(i + 1) * 11 - 1]!, 6);
});

test("the head goes smoothly when the pointer is thrown from side to side", () => {
  // Four times a second across the whole picture, and the pointer is only heard of 125 times a second.
  const way = follow((t) => Math.sign(Math.sin(Math.floor(t * 125) / 125 * Math.PI * 4)) || 1, 3, 165), pace = way.slice(1).map((v, i) => (v - way[i]!) * 165);
  // The most it gathers speed in one frame is a small part of the most it goes at.
  const most = Math.max(...pace.map(Math.abs)), jump = Math.max(...pace.slice(1).map((v, i) => Math.abs(v - pace[i]!)));
  expect(most).toBeLessThan(9);
  expect(jump / most).toBeLessThan(0.25);
});
