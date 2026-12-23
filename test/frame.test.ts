import { expect, test } from "vitest";
import { coarser, FRAME, placed, tiles, within, type Frame, type Tile } from "../src/frame.js";
import { FAR, LANDSCAPE } from "../src/scene-day.js";
import { COVER } from "../src/gl.js";

const frame = (zoom: number, glass = true): Frame => {
  const size = 1 / zoom, x = 0.5 - size / 2, y = 0.36 - size / 2;
  return { x, y, size, glass: glass ? [x - 0.08 * size, 0.3, x + 1.08 * size, 0.36 + size] : null };
};
const cut = (a: Tile["at"], b: Tile["at"]) => Math.min(a[0] + a[2], b[0] + b[2]) > Math.max(a[0], b[0]) && Math.min(a[1] + a[3], b[1] + b[3]) > Math.max(a[1], b[1]);

test("the tiles lie on the sheet, apart from each other, at any size and zoom", () => {
  for (const [w, h] of [[3440, 1323], [1400, 667], [390, 600], [200, 120]] as const) for (const zoom of [1.01, 2, 4, 8]) {
    const t = tiles(w, h, frame(zoom)), all = [t.seen, t.whole, t.glass!];
    for (const { at } of all) {
      expect(at[0]).toBeGreaterThanOrEqual(0);
      expect(at[0] + at[2]).toBeLessThanOrEqual(t.w);
      expect(at[1] + at[3]).toBeLessThanOrEqual(t.h);
    }
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) expect(cut(all[a]!.at, all[b]!.at)).toBe(false);
  }
});

test("a place in the picture is found where its tile has it", () => {
  const t = tiles(3440, 1323, frame(5));
  for (const tile of [t.seen, t.whole, t.glass!]) {
    const [x, y, w, h] = placed(t, tile), [x0, y0, x1, y1] = within(t, tile, 0);
    expect(x + tile.of[0] * w).toBeCloseTo(x0, 9);
    expect(y + tile.of[1] * h).toBeCloseTo(y0, 9);
    expect(x + (tile.of[0] + tile.of[2]) * w).toBeCloseTo(x1, 9);
    expect(y + (tile.of[1] + tile.of[3]) * h).toBeCloseTo(y1, 9);
  }
});

test("without water in sight nothing is drawn for a mirror image, and the sheet keeps its size", () => {
  const dry = tiles(1400, 667, frame(4, false)), wet = tiles(1400, 667, frame(4));
  expect(dry.glass).toBeNull();
  expect([dry.w, dry.h]).toEqual([wet.w, wet.h]);
});

test("the closer one is the coarser the sheets are, without a step, and never under two thirds", () => {
  expect(coarser(1)).toBe(1);
  let last = 1;
  for (let zoom = 1; zoom <= 8; zoom += 0.05) {
    const now = coarser(zoom);
    expect(now).toBeLessThanOrEqual(last);
    expect(last - now).toBeLessThan(0.02);
    last = now;
  }
  expect(last).toBeGreaterThan(2 / 3);
  // On the screen itself nothing is coarser.
  expect(tiles(1400, 667, frame(8)).screen).toMatchObject({ at: [0, 0, 1400, 667], dense: 8 });
});

test("the two numbers under the far shores can be told apart in the small picture of the whole", () => {
  // They are rows 0.0145 of the height apart, and in between one is not to be read as the other.
  for (const h of [120, 667, 1323]) expect(tiles(2 * h, h, frame(8)).whole.at[3] * 0.0145).toBeGreaterThan(h < 200 ? 1.7 : 2.5);
});

test("a program nobody tells anything draws all of the picture, and the scenes read those under them through the frame", () => {
  expect(COVER).toContain("vAt = p + (uFrame.xy + p * uFrame.zw)");
  for (const scene of [LANDSCAPE, FAR]) {
    expect(scene).toContain(FRAME);
    // The sheets hold tiles, so a place in the picture is never by itself a place on a sheet.
    expect(scene).not.toMatch(/textureLod\(u(Glow|Back|Clear|Sky|Near|Home|Front|Camp|Blaze|Grove|Fowl|Wild|Isles|Brink|Fen|Scene), *(p|vAt|vec2\()/);
  }
});

test("the edge of what is seen is not mixed with the empty sheet beside it", () => {
  // The outermost pixel of the screen lies outside the middle of the coarser tile's outermost one.
  const t = tiles(1400, 667, frame(8)), [, , wide] = placed(t, t.seen), [, , x1] = within(t, t.seen);
  expect(placed(t, t.seen)[0] + (t.seen.of[0] + t.seen.of[2] * (1 - 0.5 / 1400)) * wide).toBeGreaterThan(x1);
  expect(FRAME).toMatch(/#define HERE\(p\) clamp\(uHere\.xy \+ \(p\) \* uHere\.zw, uHereIn\.xy, uHereIn\.zw\)/);
});

test("a value every picture is given has no other meaning in any scene", () => {
  const files = import.meta.glob("../src/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>, picture = files["../src/picture.ts"]!;
  const scenes = Object.keys(files).filter((f) => /\/(scene-.*|frame)\.ts$/.test(f));
  expect(scenes.length).toBeGreaterThan(10);
  const kinds = new Map<string, string>();
  for (const [, how, name] of picture.matchAll(/gl\.uniform(1f|2f|4f)\(p\.at\("(\w+)"\)/g)) kinds.set(name!, ({ "1f": "float", "2f": "vec2", "4f": "vec4" } as Record<string, string>)[how!]!);
  for (const [, name] of picture.matchAll(/put\("(\w+)"/g)) kinds.set(name!, "vec4");
  expect(kinds.size).toBeGreaterThan(18);
  const wrong: string[] = [];
  for (const file of scenes)
    for (const [, type, names] of files[file]!.matchAll(/\buniform\s+(?:(?:high|medium|low)p\s+)?(\w+)\s+([^;]+);/g))
      for (const name of names!.split(",").map((one) => one.trim())) if (kinds.has(name) && kinds.get(name) !== type) wrong.push(`${file}: ${type} ${name}`);
  expect(wrong).toEqual([]);
});
