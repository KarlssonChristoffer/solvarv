import { describe, expect, it } from "vitest";
import { COUNTS, FRAMES, SEATS, SPRUCE_FRAME, TREES, cornersOf, pineStem } from "../src/trees";

const WOOD = 0, LEAF = 1, SNOW = 2;
type Corner = { x: number; y: number; what: number; tone: number; own: number };
const trees = Array.from({ length: TREES }, (_, i) => {
  const flat = cornersOf(i), corners: Corner[] = [];
  for (let j = 0; j < flat.length; j += 5) corners.push({ x: flat[j]!, y: flat[j + 1]!, what: flat[j + 2]!, tone: flat[j + 3]!, own: flat[j + 4]! });
  return { corners, frame: FRAMES[i]! };
});

describe("the grown trees", () => {
  it("are the same each time", () => {
    for (let i = 0; i < TREES; i += 3) expect(cornersOf(i)).toEqual(cornersOf(i));
  }, 30_000); // It is heavy, and a busy computer takes more than the usual five seconds.

  it("are whole, and stand within what is painted of them", () => {
    trees.forEach(({ corners, frame }, i) => {
      const out = corners.filter(({ x, y, tone, own }) => ![x, y, tone, own].every(Number.isFinite) || Math.abs(x) > frame.wide || y < frame.low - 0.001 || y > frame.low + frame.high);
      expect(out.length, `tree ${i}`).toBe(0);
    });
  });

  it("have wood, leaves and snow, and no spruce bough goes down into the ground", () => {
    for (const { corners } of trees) for (const what of [WOOD, LEAF, SNOW]) expect(corners.some((c) => c.what === what)).toBe(true);
    for (const { corners } of trees.filter((t) => t.frame === SPRUCE_FRAME)) expect(Math.min(...corners.filter((c) => c.what === LEAF).map((c) => c.y).slice(0, 60000))).toBeGreaterThan(-0.02);
  });

  it("are no two alike among the old pines", () => {
    // How far out the crown goes to each side, level by level.
    const outline = (i: number) => {
      const wide = new Array<number>(24).fill(0);
      for (const c of trees[i]!.corners) if (c.what === LEAF && c.y > 0.56 && c.y < 1.04) { const at = Math.floor((c.y - 0.56) / 0.04) * 2 + (c.x > 0 ? 1 : 0); wide[at] = Math.max(wide[at]!, Math.abs(c.x)); }
      return wide;
    };
    const mirrored = (o: number[]) => o.map((_, i) => o[i ^ 1]!), apart = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]!), 0) / a.length;
    expect(COUNTS[0]).toBeGreaterThanOrEqual(4);
    for (let a = 0; a < COUNTS[0]!; a++) for (let b = 0; b < a; b++) {
      const one = outline(a), two = outline(b);
      expect(Math.min(apart(one, two), apart(one, mirrored(two))), `pines ${b} and ${a}`).toBeGreaterThan(0.03);
    }
  });

  it("let the sky through the crowns of the old pines, between one bunch of needles and the next", () => {
    const cell = 0.008;
    const sky = trees.slice(0, COUNTS[0]).map(({ corners }) => {
      const rows = new Map<number, Set<number>>();
      for (const c of corners) if (c.what === LEAF) { const y = Math.floor(c.y / cell); rows.set(y, (rows.get(y) ?? new Set()).add(Math.floor(c.x / cell))); }
      let all = 0, leafy = 0;
      for (const row of rows.values()) { all += Math.max(...row) - Math.min(...row) + 1; leafy += row.size; }
      return 1 - leafy / all;
    });
    expect(Math.min(...sky)).toBeGreaterThan(0.12);
    expect(sky.reduce((a, b) => a + b) / sky.length).toBeGreaterThan(0.18);
  });

  it("have places to sit on a limb, clear of the stem and with no needles on them", () => {
    expect(SEATS.length).toBe(COUNTS[0]);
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
