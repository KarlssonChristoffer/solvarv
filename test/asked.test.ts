import { expect, test } from "vitest";
import { Asked } from "../src/gl";
import picture from "../src/picture.ts?raw";

/** One frame that asks for its scenes in turn. The first asking for one that has no program starts it, and from then on the page holds still. */
function frame(asked: Asked, scenes: string[], built: Set<string>): string[] {
  let held = false;
  asked.drawing = true;
  const drawn = scenes.filter((scene) => {
    if (!asked.may(scene, held)) return false;
    if (!built.has(scene)) held = true;
    return asked.was(scene, built.has(scene));
  });
  asked.drawing = false;
  return drawn;
}

test("a scene that is asked for in the middle of a frame does not take those after it out of the picture", () => {
  const asked = new Asked(), built = new Set(["lake", "islets", "shore", "sunlight"]);
  expect(frame(asked, ["lake", "islets", "shore", "sunlight"], built)).toEqual(["lake", "islets", "shore", "sunlight"]);
  expect(frame(asked, ["lake", "frozen", "islets", "shore", "sunlight"], built)).toEqual(["lake", "islets", "shore", "sunlight"]);
});

test("only one new scene is asked for at a time, and nothing outside of a frame while a program is prepared", () => {
  const asked = new Asked();
  frame(asked, ["lake"], new Set(["lake"]));
  asked.drawing = true;
  expect(asked.may("marsh", true)).toBe(false);
  expect(asked.may("lake", true)).toBe(true);
  asked.drawing = false;
  expect(asked.may("lake", true)).toBe(false);
  // One that is lost with its context is not drawn with until it is there again.
  asked.was("lake", false);
  asked.drawing = true;
  expect(asked.may("lake", true)).toBe(false);
});

test("the picture asks this way, and only its own round starts what is missing", () => {
  expect(picture).toContain("!this.#asked.may(scene, preparing())");
  // One program at a time, and which one is decided in pace.ts (see its tests).
  expect(picture).toMatch(/nextPart\(parts, moment\)/);
  expect(picture).toContain("!this.#missing().some(waitsFor)");
});

test("nothing is drawn under the still picture while a part is missing, or the next program would wait for it", () => {
  const show = picture.slice(picture.indexOf("  #show(now"));
  const stops = show.indexOf('this.#waits()) return "unseen"');
  expect(stops).toBeGreaterThan(show.indexOf("this.step(passed, first)"));
  expect(stops).toBeLessThan(show.indexOf("fit(canvas"));
  // Whoever has pressed is not kept waiting for the parts that are missing.
  expect(picture).toMatch(/#waits\(\): boolean \{\s+return !this\.#lifting && !this\.#touched/);
});
