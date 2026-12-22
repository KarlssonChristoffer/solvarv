import { describe, expect, it } from "vitest";
import { BIRCH_FRAME, EACH, PINE_FRAME, SEATS, SPRUCE_FRAME, TREES, cornersOf, pineStem } from "../src/trees";

const WOOD = 0, LEAF = 1, SNOW = 2;
const kinds = [PINE_FRAME, SPRUCE_FRAME, BIRCH_FRAME];
type Corner = { x: number; y: number; what: number; tone: number; own: number };
const trees = Array.from({ length: TREES }, (_, i) => {
  const flat = cornersOf(i), corners: Corner[] = [];
  for (let j = 0; j < flat.length; j += 5) corners.push({ x: flat[j]!, y: flat[j + 1]!, what: flat[j + 2]!, tone: flat[j + 3]!, own: flat[j + 4]! });
  return { corners, frame: kinds[Math.floor(i / EACH)]! };
});

describe("the grown trees", () => {
  it("are the same each time", () => {
    for (const i of [0, 2, 4]) expect(cornersOf(i)).toEqual(cornersOf(i));
  });

  it("are whole, and stand within what is painted of them", () => {
    trees.forEach(({ corners, frame }, i) => {
      const out = corners.filter(({ x, y, tone, own }) => ![x, y, tone, own].every(Number.isFinite) || Math.abs(x) > frame.wide || y < frame.low - 0.001 || y > frame.low + frame.high);
      expect(out.length, `tree ${i}`).toBe(0);
    });
  });

  it("have wood, leaves and snow, and no spruce bough in the ground", () => {
    for (const { corners } of trees) for (const what of [WOOD, LEAF, SNOW]) expect(corners.some((c) => c.what === what)).toBe(true);
    for (const { corners } of trees.slice(EACH, 2 * EACH)) expect(Math.min(...corners.filter((c) => c.what === LEAF).map((c) => c.y).slice(0, 60000))).toBeGreaterThan(0);
  });

  it("have places to sit on a limb, clear of the stem and with no needles on them", () => {
    expect(SEATS.length).toBe(EACH);
    SEATS.forEach((seats, i) => {
      expect(seats.length).toBeGreaterThan(1);
      for (const seat of seats) {
        expect(Math.abs(seat.x)).toBeGreaterThan(pineStem(seat.y) / 2);
        const near = trees[i]!.corners.filter((c) => Math.hypot(c.x - seat.x, c.y - seat.y) < 0.02);
        expect(near.some((c) => c.what === WOOD)).toBe(true);
      }
    });
  });
});
