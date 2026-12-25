import { expect, test } from "vitest";
import day from "../src/day.ts?raw";
import { CAMP, LIT } from "../src/scene-camp";

// camp() is long, and Windows writes it out anew for each place in a program that asks for it. Twice in one program took over a second to build.
test("each of the camp's two programs asks how far off its things are in one place only", () => {
  for (const code of [LIT, CAMP]) expect(code.replace(/\/\/.*/g, "").match(/(?<!vec2 )\bcamp\(/g)).toHaveLength(1);
});
test("the things are laid over the fire's light, in the same picture", () => {
  expect(day).toMatch(/as: "uCamp", scene: LIT, more: \[CAMP\]/);
  expect(LIT).not.toContain("kind < 1.5");
  expect(CAMP).toContain("kind < 1.5");
});
