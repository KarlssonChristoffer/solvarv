import { expect, test } from "vitest";
import { HOMEFRONT, HOMELAND, NEAR, WILD } from "../src/scene-day";
import { hash } from "../src/wildlife";

/** The near shore, worked out from the scene's own lines, as the graphics card has them. */
const clamp = (v: number, from: number, to: number) => Math.min(to, Math.max(from, v));
const smoothstep = (from: number, to: number, v: number) => { const k = clamp((v - from) / (to - from), 0, 1); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const one = (x: number) => { const i = Math.floor(x); return mix(hash(i, 7), hash(i + 1, 7), smoothstep(0, 1, x - i)); };
const line = (from: RegExp) => { const found = from.exec(HOMELAND); expect(found, String(from)).not.toBeNull(); return found![1]!; };

test("the bottom seen by the bank is never lighter than the lake, and is gone within a few metres", () => {
  const down = line(/float down = off_ \/ (.+?);/), cover = line(/lay\(c, .+?lit\(bed, .+?vec3\(.+?\), (mix\(.+? \* open_)\);\n/);
  const at = new Function("off_", "sandy", "inl", "mix", "exp", "smoothstep", `const open_ = 1, down = off_ / ${down}; return ${cover};`) as (...all: unknown[]) => number;
  for (const sandy of [0, 1]) for (const inl of [0.05, 0.12, 0.25]) {
    let last = Infinity;
    for (let out = 0; out < 7; out += 0.02) {
      const seen = at(out, sandy, inl, mix, Math.exp, smoothstep);
      expect(seen).toBeLessThan(last);
      last = seen;
    }
    expect(at(sandy ? 2.5 : 1, sandy, inl, mix, Math.exp, smoothstep)).toBeLessThan(0.04);
  }
  // It lets less than half of the sky's mirror image through, and that part is not warmer than the sky is.
  const through = line(/lit\(bed, .+?mirror_ \* vec3\((.+?)\)/).split(",").map(Number);
  expect(Math.max(...through)).toBeLessThan(0.45);
  expect(through[0]! / through[2]!).toBeLessThan(1.2);
});

test("a bush has come down to the ground where the next one begins, or it is cut off straight there", () => {
  const dome = new Function("h", "aside", "leaf_", `return ${line(/float dome = (.+?);/)};`) as (...all: number[]) => number;
  // Its foot is up to 0.25 under the ground. With the leaves as they are on the whole there is nothing left at its side.
  for (const h of [0, 0.5, 1]) for (const side of [-0.5, 0.5]) expect(dome(h, side, 0.5)).toBeLessThan(0.001);
  // The same goes for where a beach begins: that is asked for once for a bush, at its middle.
  expect(HOMELAND).toContain("beachAt(Xb + mid_)");
});

test("the grass at one's feet is drawn whole, and not out over the open lake", () => {
  expect(HOMEFRONT).toMatch(/abs\(at\) > 0\.165 \* ROUND\) continue;/);
  expect(HOMEFRONT).not.toMatch(/abs\(at\) \/ ROUND\)/);
});

test("in snow the tufts at the edge stand on land, inside of where the snow lies out over it", () => {
  const deep = new Function("near_", "g2", "uYear", `return ${line(/deep_ = (near_ - \(g2 .+?\) \* 0\.9 .+?)[,;]\s/).replace(/uLand\.\w/g, "0")};`);
  // Farther under the horizon is nearer to one, and up on land.
  for (const g2 of [0, 0.35, 0.7, 1]) expect(deep(0.15, g2, { x: 1 })).toBeGreaterThan(0.15);
});

test("what stands at the waterline moves with the head as one thing, by where its foot is", () => {
  const place = line(/vec2 o = (vec2\(Xs - at .+?\)) \/ size_;/);
  expect(place).toContain("asideOf(deep_)");
  expect(place).toContain("deep_ * (1.0 + e_)");
});

test("the bushes slide by their own foot, and those that hide an animal are the ones that are drawn", () => {
  const X = line(/float growth\(float Xs, float under, .+?\) \{\n.+? X = (.+?), inl/), inl = line(/ inl = (under - .+?), tall/);
  const place = new Function("Xs", "under", "foot_", "head", "asideOf", "HEAD_UP", `const uHead = { x: head, y: head }; return [${X}, ${inl}];`) as (...all: unknown[]) => [number, number];
  // The top and the foot of one bush move across, and up and down, by the same.
  const moved = (under: number) => { const [a, b] = [0, 1].map((head) => place(1, under, 0.2, head, (d: number) => head * 0.22 * d, 0.065)); return [b![0] - a![0], b![1] - a![1]]; };
  expect(moved(0.16)[0]).toBeCloseTo(moved(0.2)[0]!, 12);
  expect(moved(0.16)[1]).toBeCloseTo(moved(0.2)[1]!, 12);
  expect(HOMELAND).toContain("growth(Xs, SHORE - ys, r, g_)");
  expect(WILD).toContain("growth(Xg, down, row_, g_)");
});

test("there is a small beach on either side, and turf along most of the shore", () => {
  const beach = new Function("X", "one", "smoothstep", line(/float beachAt\(float X\) \{(.+?)\}/)) as (...all: unknown[]) => number;
  for (const side of [-1, 1]) {
    const all = Array.from({ length: 60 }, (_, i) => beach(side * (0.72 + i * 0.01), one, smoothstep));
    const share = all.filter((v) => v > 0.5).length / all.length;
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.4);
  }
});

test("no slope is asked of the graphics card where only some of the pixels go in, or a line shows where they stop", () => {
  // Pixels are worked out four at a time, and one that stayed out of a branch has no value there to compare with.
  let depth = 0;
  for (const part of HOMELAND.replace(/\/\/.*$/gm, "").match(/[{}]|dFd[xy]|fwidth/g)!) {
    if (part === "{") depth++; else if (part === "}") depth--; else expect(depth, `${part} inside a branch`).toBeLessThan(2);
  }
  expect(depth).toBe(0);
});

test("the low growth on the point leaves no line on the lake where it ends", () => {
  // It goes down to no height at all out there, and what has no height still covered half a pixel: a thin dark line on from the fallen birch.
  expect(NEAR).toContain("under(y - brush) * smoothstep(0.0, 0.0015, brush)");
});

test("ice mirrors no bank, and a snowy bank is not mirrored as dark turf", () => {
  const image = /The turf that hangs over the edge[^\n]*\n\s*lay\(c, ([^\n]*)/.exec(HOMELAND)![1]!;
  expect(image).toMatch(/, uYear\.x\), 0\.85 \* open_ \*/);
});
