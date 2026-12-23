import { expect, test } from "vitest";
import * as scenes from "../src/scene-day";
import { FEN, NEST } from "../src/scene-fen";
import { WILD } from "../src/scene-wild";
import { FROST } from "../src/scene-frost";
import { SWIMMERS } from "../src/scene-swim";
import { COAT } from "../src/scene-coat";

/** The part of a program between the braces of what begins so. */
const block = (src: string, begins: string) => {
  const at = src.indexOf(begins), from = src.indexOf("{", at + begins.length - 1);
  if (at < 0) throw new Error(`nothing begins with ${begins}`);
  let deep = 0;
  for (let i = from; i < src.length; i++) { if (src[i] === "{") deep++; if (src[i] === "}" && --deep === 0) return src.slice(from, i + 1); }
  throw new Error("no end");
};
const smoothstep = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

test("the finer animals are for when one has zoomed in: the whole picture has none of them, and at two times they are all there", () => {
  const [, from, to] = /smoothstep\(([\d.]+), ([\d.]+), uDot \/ uPixel\)/.exec(COAT)!.map(Number);
  // A picture that is seen whole is drawn at one dot to a pixel, or fewer where it is only read by others. Zoomed in twice it is drawn at 0.85 of two.
  expect(smoothstep(from!, to!, 1)).toBe(0);
  expect(smoothstep(from!, to!, 0.2)).toBe(0);
  expect(smoothstep(from!, to!, 2 * 0.85)).toBe(1);
});

test("the osprey and the sticks of its nest are drawn close up only, and the simple ones only from afar", () => {
  const nest = block(FEN, "if (abs(g.x) < 1.2 && abs(g.y) < 1.2) ");
  const fine = block(nest, "if (near_ > 0.0) "), plain = block(nest, "if (near_ < 1.0) ");
  expect(fine).toContain("osprey(c, g -");
  expect(fine).toContain("sticks(c, g,");
  expect(plain).not.toContain("osprey(");
  expect(nest.replace(fine, "").replace(plain, "")).not.toMatch(/osprey\(|sticks\(|mark\(/);
});

test("the osprey stands on its nest and not over it", () => {
  const [, x, y] = /osprey\(c, g - vec2\(([\d.]+), ([\d.]+)\)/.exec(FEN)!.map(Number);
  // The highest sticks have their middle a little lower than that, and its claws go round them.
  const [, top] = /mid\.y > ([\d.]+) \+/.exec(FEN)!.map(Number);
  expect(y! - 0.029).toBeLessThan(top! + 0.03);
  expect(Math.abs(x!)).toBeLessThan(NEST.wide / 2);
});

test("the animals in the trees have their feathers and fur close up only, and those that fly are as they were", () => {
  const main = block(WILD, "void main() ");
  expect(main).toContain("bool fine_ = near_by > 0.0 && B.x < 3.5 && (B.w < 0.5 || abs(B.x - 1.0) < 0.5);");
  const fine = block(main, "if (fine_) ");
  for (const one of ["scamper(", "watcher(", "perched("]) {
    expect(fine).toContain(one);
    expect(main.replace(fine, "")).not.toContain(one);
  }
  // Each is laid over the picture by as much as one is close, and the simple one by the rest.
  expect(main).toContain("one_.a * show * (1.0 - near_by)");
  expect(main).toContain("two_.a * show * near_by");
});

test("the birds on the lake have their feathers close up only, also in the water's mirror", () => {
  const swims = block(SWIMMERS, "vec4 swims(vec2 at) "), fine = block(swims, "if (closer > 0.0) "), plain = block(swims, "if (closer < 1.0) ");
  expect(swims).toContain("closer = close_up()");
  for (const one of ["cob(", "loon(", "golden("]) {
    expect(fine).toContain(one);
    expect(swims.replace(fine, "")).not.toContain(one);
  }
  for (const one of ["swan(", "diver(", "duck("]) {
    expect(plain).toContain(one);
    expect(swims.replace(plain, "")).not.toContain(one);
  }
  expect(plain).toContain("seen_ * (1.0 - closer)");
  expect(fine).toContain("seen_ * closer");
});

test("the fox has its fur close up only, and none of it is in the program of the birds", () => {
  const frost = block(FROST, "vec4 frost(vec2 at) "), fine = block(frost, "if (closer > 0.0) "), plain = block(frost, "if (closer < 1.0) ");
  expect(frost).toContain("closer = close_up()");
  expect(fine).toContain("reynard(one_, q, ");
  expect(frost.replace(fine, "")).not.toContain("reynard(");
  expect(plain).toContain("fox(one_, q, cos(F.w), G.z * uSwimC[i], G.y);");
  expect(frost.replace(plain, "")).not.toMatch(/\bfox\(/);
  expect(plain).toContain("one_.a * G.w * (1.0 - closer)");
  expect(SWIMMERS).not.toContain("reynard");
});

test("a foot of the fox that is on the snow goes back under it while the fox goes on", () => {
  const [, far_] = /swing = ([\d.]+) \* sin\(phase\) \* go/.exec(FROST)!.map(Number);
  expect(FROST).toMatch(/lift = [\d.]+ \* max\(0\.0, cos\(phase\)\) \* go/);
  // Where it is down, cos(phase) is below 0 and sin(phase) gets smaller, so the foot goes back. In half a stride of 0.72 m it is to go 0.36 m at most.
  expect(2 * far_!).toBeGreaterThan(0.2);
  expect(2 * far_!).toBeLessThanOrEqual(0.36);
});

test("the lit side of the animals does not leap over when the sun or the moon goes round behind the camera", () => {
  for (const [text, lamp] of [[block(WILD, "void main() "), "toSun"], [block(SWIMMERS, "vec4 swims(vec2 at) "), "lamp"]] as const) {
    const src = text.replace(/\/\/.*$/gm, "");
    expect(src).toContain(`vec2(sideOf(${lamp}.x), ${lamp}.y) / max(far_`);
    // The raw way to it would leap. Only how far off it is may be taken from that.
    expect(src.replace(`vec2 ${lamp} =`, "").match(new RegExp(`\\b${lamp}\\b(?!\\.)`, "g"))).toEqual([lamp]);
    expect(src).toContain(`length(${lamp})`);
  }
});

test("no name in the programs has two underscores in a row, which Windows refuses", () => {
  for (const [name, src] of Object.entries(scenes)) if (typeof src === "string") expect(src.replace(/\/\/.*$/gm, "").match(/\w*__\w*/g) ?? [], name).toEqual([]);
});
