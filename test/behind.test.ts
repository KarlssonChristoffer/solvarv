import { expect, test } from "vitest";
import camp from "../src/scene-camp.ts?raw";
import clouds from "../src/scene-clouds.ts?raw";
import scene from "../src/scene-day.ts?raw";
import shore from "../src/scene-shore.ts?raw";
import { ROUND } from "../src/tilt";

/** `sideOf` as the shader has it: how far to the side of a place a lamp is that stands `d` picture heights along from it. */
const smoothstep = (a: number, b: number, v: number) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
const code = (/float sideOf\(float d\) \{([^}]*)\}/.exec(scene)?.[1] ?? "").replace(/float (\w+) =/g, "const $1 =").replace(/\b(floor|abs)\(/g, "Math.$1(");
const shader = new Function("d", "ROUND", "smoothstep", code) as (d: number, round: number, ease: typeof smoothstep) => number;
const side = (d: number) => shader(d, ROUND, smoothstep);

test("a lamp that goes round behind the camera does not jump from one side to the other", () => {
  for (let d = -1.5 * ROUND; d < 1.5 * ROUND; d += 0.01) expect(Math.abs(side(d + 0.01) - side(d)), `at ${d.toFixed(2)}`).toBeLessThan(0.06);
  expect(side(ROUND / 2)).toBeCloseTo(0, 5);
  expect(side(ROUND / 2 - 0.4)).toBeGreaterThan(0);
  expect(side(ROUND / 2 + 0.4)).toBeLessThan(0);
});

test("in front of the camera and well out to the side it is where it is", () => {
  for (const d of [-2, -0.7, 0, 0.3, 1.6, 2.1]) expect(side(d)).toBeCloseTo(d, 9);
});

test("which side the light falls from is asked for in that way everywhere", () => {
  for (const [name, text] of Object.entries({ camp, clouds, scene, shore })) {
    const raw = text.split("\n").filter((line) => /(clamp|sin|normalize)\([^;]*\bsun\.x/.test(line) && !/sideOf\(|sin\(uLook/.test(line));
    expect(raw, name).toEqual([]);
  }
  expect(clouds).not.toMatch(/uLuna\.xy - p\)/);
});
