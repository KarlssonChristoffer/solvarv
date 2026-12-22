// The page's style is read from the disk, as the test runner hands over an empty one.
// @ts-ignore: the project has no types for Node.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import lake from "../demo/lake.ts?raw";
import { AHEAD } from "../src/scene-sky";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A sum from the shader as a function here: `from` is how it begins, up to the next comma or semicolon outside brackets. */
function sum(from: string, ...names: string[]) {
  // The last one there is: the sun's comes after the moon's.
  const at = AHEAD.lastIndexOf(from);
  expect(at, from).toBeGreaterThan(-1);
  let deep = 0, end = at + from.length;
  for (; deep > 0 || !",;".includes(AHEAD[end]!); end++) deep += AHEAD[end] === "(" ? 1 : AHEAD[end] === ")" ? -1 : 0;
  return new Function("mix", "smoothstep", ...names, `return ${AHEAD.slice(at + from.length, end)}`).bind(null, mix, smoothstep) as (...v: number[]) => number;
}

test("a cloud that goes in front of the moon dims it bit by bit", () => {
  const straight = sum("straight = ", "shut");
  expect(straight(0)).toBe(1);
  expect(straight(1)).toBe(0);
  for (let i = 1; i <= 50; i++) {
    const less = straight((i - 1) / 50) - straight(i / 50);
    expect(less).toBeGreaterThanOrEqual(0);
    expect(less).toBeLessThan(0.05);
  }
});

test("the moon is never darker than the lit cloud round it, and keeps its face behind a thin one", () => {
  const straight = sum("straight = ", "shut");
  const line = /\n +c = (max\(wool .*);/.exec(AHEAD)?.[1];
  expect(line).toBeTruthy();
  const seen = new Function("max", "wool", "back", "bare", "bright", "straight", `return ${line}`);
  const at = (shut: number, cloud: number, back: number, bright: number): number => seen(Math.max, shut * cloud, back, 1 - shut, bright, straight(shut));
  // Its glow in the sky next to it, and a sea and a bright land on its face, as `behind` paints them.
  const glow = 0.58, sea = 0.7, land = 0.95;
  for (let i = 0; i <= 50; i++) for (const cloud of [0.1, 0.3, 0.5, 0.7]) {
    const round = at(i / 50, cloud, glow, 0);
    expect(at(i / 50, cloud, sea, 1), `${i / 50} ${cloud}`).toBeGreaterThan(round - 0.01);
    if (i <= 20) expect(at(i / 50, cloud, land, 1) - at(i / 50, cloud, sea, 1)).toBeGreaterThan(0.12);
    if (i <= 20) expect(at(i / 50, cloud, land, 1)).toBeLessThan(1);
  }
});

test("behind a thick cover the moon is a bright core without an edge", () => {
  const code = /ghost = (exp\(.*?\)) \*/.exec(AHEAD)?.[1];
  expect(code).toBeTruthy();
  const ghost = new Function("exp", "rim_", `return ${code}`).bind(null, Math.exp) as (rim: number) => number;
  expect(ghost(0)).toBe(1);
  // It fades evenly out past the edge of the disc, which is at 1.
  for (let r = 0.1; r < 2; r += 0.1) expect(ghost(r - 0.1) - ghost(r)).toBeLessThan(0.12);
  expect(ghost(1)).toBeGreaterThan(0.1);
  expect(ghost(2)).toBeLessThan(0.01);
});

test("the sun does not shine bare through a thin place in a whole cover of cloud", () => {
  // It was once a flat patch with the hard edges of the hole.
  const hide = sum("float hide = ", "shut", "veil"), open = sum("open_ = ", "hide", "veil");
  const at = (shut: number, veil: number) => open(hide(shut, veil), veil);
  expect(at(0, 0)).toBe(1);
  expect(at(0, 1)).toBeLessThan(0.3);
  // And there is little between a thin place and a thick one next to it.
  expect(at(0, 1) - at(1, 1)).toBeLessThan(0.3);
});

test("rain takes most of the bare sun, bit by bit, and none of it on a dry day", () => {
  // It once stood as a sharp white disc in pouring rain.
  const pour = (rain: number) => sum("pour = ", "uFall")({ x: rain } as unknown as number), left = sum("open_ *= ", "pour", "veil");
  expect(left(pour(0), 0)).toBe(1);
  expect(left(pour(0.45), 0)).toBeLessThan(0.5);
  for (let i = 1; i <= 50; i++) expect(left(pour((i - 1) / 50), 0) - left(pour(i / 50), 0)).toBeGreaterThanOrEqual(0);
});

test("the sun's own colour is never less than nothing, however far from it, so no sky is darkened by it", () => {
  // Its edge is darker than its middle when it is low. Counted on past the edge, that once turned a whole sky black.
  const code = /\n +hot = mix\(hot, .*?\)\) \* (\(1\.0 - .*\));/.exec(AHEAD)?.[1];
  expect(code).toBeTruthy();
  const shade = new Function("min", "smoothstep", "flat_", "a", `return ${code}`).bind(null, Math.min, smoothstep) as (flat: number, height: number) => number;
  // flat_ is the distance in widths of the disc: 1 at its edge, and some 150 at the far side of a wide picture.
  for (let height = -2; height <= 30; height += 0.5) for (const flat of [0, 0.5, 1, 1.5, 3, 10, 50, 200]) {
    expect(shade(flat, height), `${flat} widths off at ${height} degrees`).toBeGreaterThan(0.8);
    expect(shade(flat, height)).toBeLessThanOrEqual(1);
  }
  expect(shade(1, 0)).toBeLessThan(shade(0, 0));
});

test("neither the sun nor the moon has a ring round it on the page, and a sun that is down keeps its own", () => {
  const css: string = readFileSync("demo/demo.css", "utf8");
  const bare = /([^\n}]*)\{ border-color: transparent; box-shadow: none; \}/.exec(css)?.[1] ?? "";
  expect(bare).toContain(".sun-hold.day b");
  expect(bare).toContain(".sun-hold.moon b");
  expect(bare).not.toContain(".down");
  expect(css).toContain(".sun-hold.down b { border-style: dashed;");
  expect(lake).toContain('classList.toggle("moon", down && onMoon)');
});
