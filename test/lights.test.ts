import { expect, test } from "vitest";
import { CURTAINS } from "../src/lights.js";

/** `wobble` as the shader has it, worked out here as a graphics card may: numbers are rounded to 32 bits, and
 *  `fract` never gives 1, so a hair below a whole number it can give 0, where `floor` is still one lower. */
function wobbleOnACard(): (x: number) => number {
  const body = /float wobble\(float x\) \{([\s\S]*?)\n\}/.exec(CURTAINS)![1]!
    .replace(/\bfloat /g, "let ").replace(/\bvec2\(/g, "at(");
  const { floor, fround } = Math;
  const fract = (x: number) => { const f = fround(x - floor(x)); return f < 1 ? f : 0; };
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const at = (x: number) => x;
  const hash = (x: number) => { const v = Math.sin(x * 127.1 + 3) * 43758.5453; return v - floor(v); };
  const run = new Function("x", "floor", "fract", "mix", "at", "hash", body) as (...a: unknown[]) => number;
  return (x) => run(fround(x), floor, fract, mix, at, hash);
}

// Due north is 0 km east, where the look comes out a hair to one side of 0. The column of pixels there once
// drew the curtains at another height than those beside it: a thin line straight up through the northern lights.
test("the curtains' folds do not jump at due north", () => {
  const wobble = wobbleOnACard();
  for (const off of [1e-12, 1e-9, 1e-7]) {
    expect(wobble(-off)).toBeCloseTo(wobble(0), 4);
    expect(wobble(off)).toBeCloseTo(wobble(0), 4);
  }
});

/** How bright the curtains are drawn at a strength, `uOval.z`: the line that has the last word on it. */
const power = (z: number) => new Function("z", `return ${/sum \*= (.*?) \* smoothstep\(0\.0, 0\.08, e\);/.exec(CURTAINS)![1]!.replaceAll("uOval.z", "z")};`)(z) as number;
test("the lights of a calm night are dimmer than those of a storm, but bright enough to be seen", () => {
  const at = (kp: number) => power(0.3 + (kp / 9) * 0.8);
  expect(at(1.67)).toBeGreaterThan(0.5 * at(8));
  expect(at(1.67)).toBeLessThan(at(4));
  expect(at(4)).toBeLessThan(at(8));
  expect(at(9)).toBeLessThan(1);
});
