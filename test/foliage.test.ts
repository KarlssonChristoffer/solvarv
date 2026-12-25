import { expect, test } from "vitest";
import camp from "../src/scene-camp.ts?raw";
import scene from "../src/scene-day.ts?raw";

const TAU = 2 * Math.PI;
const smoothstep = (a: number, b: number, v: number) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
/** `facing` as the shader has it, for a sun `b` radians to the right of what it lights and `a` degrees up. */
function facing(n: [number, number, number], b: number, a: number, thin: number): number {
  const body = /float facing\(vec3 n, float X, float thin\) \{([\s\S]*?)\n\}/.exec(scene)?.[1] ?? "";
  const code = body.replace(/float b = [^,]*,/, "const b = B,").replace(/vec3 s = vec3\((.*)\);/, "const s = [$1];").replace("dot(normalize(n), s)", "dot(n, s)").replace("s.z", "s[2]").replace(/\b(cos|sin|max|min)\(/g, "Math.$1(");
  const dot = (p: number[], q: number[]) => p.reduce((sum, v, i) => sum + v * q[i]!, 0) / Math.hypot(...p);
  return new Function("n", "B", "a", "thin", "dot", "smoothstep", "radians", code)(n, b, a, thin, dot, smoothstep, (d: number) => d / 360 * TAU) as number;
}

test("a bush is light on the side the sun is on", () => {
  expect(facing([1, 0.3, 0.5], TAU / 4, 10, 0)).toBeGreaterThan(facing([-1, 0.3, 0.5], TAU / 4, 10, 0) + 0.5);
  expect(facing([-1, 0.3, 0.5], -TAU / 4, 10, 0)).toBeGreaterThan(facing([1, 0.3, 0.5], -TAU / 4, 10, 0) + 0.5);
});

test("against a low sun the middle of a bush is dark and its thin leaves shine, and with the sun behind one it is lit", () => {
  const middle: [number, number, number] = [0, 0.2, 0.9];
  expect(facing(middle, 0, 4, 0)).toBeLessThan(0.05);
  expect(facing(middle, 0, 4, 1)).toBeGreaterThan(0.9);
  expect(facing(middle, TAU / 2, 4, 0)).toBeGreaterThan(0.9);
});

test("the ground, its bushes and the ferns all go by where the same sun comes down between the crowns", () => {
  expect(scene).toMatch(/sunny = sunfall\(onGround\(X,/);
  expect(scene).toMatch(/face_ = mix\(face_, facing\(/);
  expect(camp).toMatch(/falls = sunfall\(stands_\);[\s\S]*gets = [^;]*falls/);
  expect(camp).toMatch(/face_ = facing\(/);
});

test("ferns throw shadows away from the sun, by a loop that always starts at 0", () => {
  expect(camp).toMatch(/float t = -dot\(to_, sunward_\)/);
  // Begun at 8 where there were no shadows, Windows' compiler cut the tops off all the plants.
  expect(camp).toContain("for (int j_ = 0; j_ < 16; j_++)");
});
