import { expect, test } from "vitest";
import { swims, swum } from "../src/air";
import { FALLING, LANDSCAPE, SUNNY } from "../src/scene-day";

const main = LANDSCAPE.slice(LANDSCAPE.lastIndexOf("void main() {"));
const water = main.slice(0, main.indexOf("// The far shore comes down over the lake"));

test("no light on the lake is laid over the picture after the waves are drawn", () => {
  // Sparkles once were, by where they were in the picture: they stood still on the glass while the waves slid under them.
  expect(SUNNY).not.toMatch(/lit_ \* water|sparkles on the lake/);
  expect(water).toContain("miss = shown + vec2(-lamp.x * uWide,");
});

test("the sun and the moon shine from the place that the same wave mirrors", () => {
  expect(water.match(/\bwaves\(/g)).toHaveLength(1);
  expect(water).toMatch(/waves\(ahead \* dist/);
  expect(water).toContain("ahead = onLayer(w.x, 1.0)");
  expect(water).toMatch(/eye = vec2\(thrown\.x \/ uWide, min\(thrown\.y,/);
});

test("what lies on the lake goes with the land as the head moves and as the camera turns", () => {
  // p and vAt know nothing of the head, and w alone nothing of the turn: wx and onLayer(w.x) know both. The pale bands under
  // the far shore once were laid on by w.x and followed the camera round.
  for (const [, read] of water.matchAll(/noise\(((?:[^()]|\([^()]*\))*)\)/g)) expect(read).not.toMatch(/\bp\.x|\bvAt\b|\bw\.x/);
  // So did the rings that rain makes.
  expect(/vec2 q = vec2\((.*)\);/.exec(water)![1]).toMatch(/^wx \* /);
});

test("a size of waves has faded to nothing where the next takes its place", () => {
  const on = /size = float\(i\) \+ w, on = ([^;]*);/.exec(LANDSCAPE)![1]!;
  const much = new Function("size", `const fall = 0.75, { min } = Math, exp2 = (x) => 2 ** x; return ${on};`) as (size: number) => number;
  // At the end of an octave wave size i, at w = 1, is what size i + 1 is at w = 0. The first comes from nothing and the last goes to it.
  expect(much(0)).toBe(0);
  expect(much(4)).toBe(0);
  for (let s = 0; s < 4; s += 0.01) expect(Math.abs(much(s + 0.01) - much(s))).toBeLessThan(0.03);
});

/** How steep the drawn waves are at one's feet, by how hard it blows and how rough the wind and the rain make the water. */
const steepness = new Function("blow", "rough", `const open = 1, small_ = 1, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; return ${/steep = (\(0\.[^;]*);/.exec(LANDSCAPE)?.[1] ?? NaN};`) as (blow: number, rough: number) => number;

test("still water is a whole mirror, by night as by day, and the wind breaks it up", () => {
  // The northern lights once lay in the still inlet as dark scratches: by night the lake had ripples of its own.
  // The lake's roughness is 0.05 without wind and rain.
  expect(steepness(0, 0.05)).toBeLessThan(0.005);
  expect(steepness(0.25, 0.05)).toBeGreaterThan(0.03);
  expect(steepness(1, 3)).toBeGreaterThan(0.25);
});

test("the rain draws its rings on the lake once", () => {
  expect(water.match(/float ring = /g)).toHaveLength(1);
  expect(FALLING).not.toContain("float ring = ");
});

test("the water does not slide along the far shore, and does with the islets", () => {
  const caught = /pan = asideOf\(under_\) \* (smoothstep[^;]*);/.exec(main)![1]!;
  const much = new Function("edge_", "down_", `const { max } = Math, smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return ${caught};`) as (edge: number, down: number) => number;
  for (const edge of [0, 0.01, 0.027]) {
    expect(much(edge, edge)).toBe(0);
    // The islet that is furthest off stands 0.0345 under the horizon, and a little less with the head down.
    expect(much(edge, 0.033)).toBe(1);
  }
});

test("the first row of water under the horizon is not blurred to the sky's mean colour", () => {
  // What water mirrors is compared with the pixel beside it, which at the horizon is no water: that one has to hold the horizon's place.
  expect(main).toContain("vec2 thrown = vec2(p.x * uWide, SHORE)");
  expect(main).toContain("shown = vec2(p.x * uWide, 0.0)");
});

test("the waves do not jump when the wind turns back past where they began", () => {
  for (let at = -20; at < 20; at += 0.5) expect(swum(at)).toBeCloseTo(at, 6);
  // Nor do they run off: the shader's numbers stay small.
  for (const at of [2100, 5000, -2100, -9000]) expect(Math.abs(swum(at))).toBeLessThanOrEqual(2048);
});

test("the waves at one's feet run like water and not like syrup", () => {
  // As `waves` moves them: how many waves of the size seen there go by in a second. In a light breeze it once was one in six seconds.
  const [, half, slower] = /P - ([\d.]+) \* exp2\(-([\d.]+) \* n\)/.exec(LANDSCAPE)!.map(Number), n = 5.4;
  const pass = (wind: number) => swims(wind) * half! * 2 ** (n * (1 - slower!));
  expect(pass(0.2)).toBeGreaterThan(0.35);
  expect(pass(1)).toBeLessThan(1.2);
  expect(pass(0.6)).toBeGreaterThan(pass(0.2));
});
