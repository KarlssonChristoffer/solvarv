import { describe, expect, it } from "vitest";
import { auroraAt, magneticLatitude } from "../src/oval";

describe("northern lights", () => {
  it("knows how far it is to the magnetic pole", () => {
    expect(magneticLatitude(67.86, 20.23)).toBeCloseTo(65, -0.5);
    expect(magneticLatitude(-33.87, 151.21)).toBeLessThan(-38);
  });
  it("puts them above Kiruna, north of Stockholm and nowhere near Quito", () => {
    for (const kp of [3, 5, 7, 9]) expect(auroraAt(67.86, 20.23, kp).above, `Kp ${kp}`).toBe(true);
    expect(auroraAt(67.86, 20.23, 2).needs).toBe(0);
    const south = auroraAt(59.33, 18.07, 4);
    expect(south.facing).toBe("north");
    expect(south.above).toBe(false);
    expect(south.needs).toBeGreaterThan(2);
    expect(south.needs).toBeLessThan(5);
    expect(auroraAt(-0.18, -78.47, 9).needs).toBeGreaterThan(9);
  });
  it("turns south of the equator and north of the ring", () => {
    expect(auroraAt(-43, 147, 5).facing).toBe("south");
    expect(auroraAt(78.22, 15.64, 4).facing).toBe("south");
  });
});
