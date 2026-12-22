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
  const straight = sum("straight = ", "hide");
  expect(straight(0)).toBe(1);
  expect(straight(1)).toBe(0);
  for (let i = 1; i <= 50; i++) {
    const less = straight((i - 1) / 50) - straight(i / 50);
    expect(less).toBeGreaterThanOrEqual(0);
    expect(less).toBeLessThan(0.05);
  }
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

test("neither the sun nor the moon has a ring round it on the page, and a sun that is down keeps its own", () => {
  const css: string = readFileSync("demo/demo.css", "utf8");
  const bare = /([^\n}]*)\{ border-color: transparent; box-shadow: none; \}/.exec(css)?.[1] ?? "";
  expect(bare).toContain(".sun-hold.day b");
  expect(bare).toContain(".sun-hold.moon b");
  expect(bare).not.toContain(".down");
  expect(css).toContain(".sun-hold.down b { border-style: dashed;");
  expect(lake).toContain('classList.toggle("moon", down && onMoon)');
});
