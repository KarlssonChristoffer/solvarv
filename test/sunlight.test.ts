import { expect, test } from "vitest";
import { FALLING, LANDSCAPE, SUNNY } from "../src/scene-day";
import { OVERCAST, sunlit } from "../src/scene-sun";

test("the sun's light is drawn by day and at dusk, and rests at night and under a whole cover of low cloud", () => {
  expect(sunlit(30, 0)).toBe(true);
  expect(sunlit(-2, 0.5)).toBe(true);
  expect(sunlit(-4, 0)).toBe(false);
  expect(sunlit(-20, 0)).toBe(false);
  expect(sunlit(30, 0.9)).toBe(false);
  // Before the first weather and height are known.
  expect(sunlit(NaN, NaN)).toBe(true);
});

test("the sun's light has faded to nothing where it is left out", () => {
  const [, from, , cover] = /float up_ = smoothstep\((-?[\d.]+), ([\d.]+), a\) \* \(1\.0 - smoothstep\(0\.6, ([\d.]+), uDeck\.x\)\)/.exec(SUNNY)!;
  expect(Number(from)).toBeGreaterThan(-4);
  expect(Number(cover)).toBe(OVERCAST);
});

test("the sun's rays are there until it sets, and gone a few minutes after", () => {
  const [, gone, whole] = /up_ \*= smoothstep\((-?[\d.]+), (-?[\d.]+), a\);/.exec(SUNNY)!.map(Number);
  // It sets at -0.833 degrees, and in Stockholm goes down 4 to 8 degrees an hour there.
  expect(whole).toBeGreaterThanOrEqual(-0.833);
  expect(whole).toBeLessThan(-0.7);
  expect(((whole! - gone!) / 4.5) * 60).toBeLessThan(10);
});

test("the sun's light is drawn once, and after the rain", () => {
  for (const scene of [LANDSCAPE, FALLING]) expect(scene).not.toContain("vec3 sunlight(");
  expect(SUNNY).toContain("vec3 sunlight(");
});

test("the sun's glare stays on the sun when only an edge of it is seen", () => {
  // It once sat in the middle of the part that was seen, and hopped from gap to gap as the sun went by the trees.
  const glare = /float glare = [^;]*rest = ([^;]*);/.exec(SUNNY)?.[1];
  expect(glare).toBe("max(0.0, r - size * 0.5)");
  expect(SUNNY).not.toContain("star_");
});

test("the light round the edge of a trunk has no circle in it", () => {
  // It once changed side at once at a set distance from the sun, which showed as a ring on the bark.
  const round = LANDSCAPE.slice(LANDSCAPE.indexOf("float from_ ="), LANDSCAPE.indexOf("openAt(p + sunward)"));
  expect(round).toContain("float round_ = 1.0 - smoothstep(");
  expect(round).not.toMatch(/from_ [<>]|step\([\d.]+, from_\)(?<!smoothstep\([\d.]+, [\d.]+, from_\))/);
});

test("the mist and the sun's haze lie behind the hammock, as they do behind the pines", () => {
  // They once knew only of the pines and the trees, so they were laid over the camp, but not where a birch
  // stood behind it: the birch showed through the cloth.
  const nearer = /float nearer = ([^;]*);/.exec(SUNNY)?.[1];
  expect(nearer).toContain("uFront");
  expect(nearer).toContain("uGrove");
});

test("no beams, no glow and no lit edges on the trees while a mountain stands before the sun", () => {
  // They once shone round the camp's pine as if the mountain behind it was not there.
  expect(SUNNY).toMatch(/up_ \*= 1\.0 - uAgainst;/);
  expect(/float glint = [^;]*;/.exec(SUNNY)![0]).toContain("(1.0 - uAgainst)");
  expect(/float rimmed = [^;]*;/.exec(LANDSCAPE)![0]).toContain("(1.0 - uAgainst)");
});
