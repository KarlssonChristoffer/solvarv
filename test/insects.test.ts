import { describe, expect, it } from "vitest";
import { BEE, BUTTERFLY, DRAGONFLY, GLOW, MOTH, insectsAt, type Season } from "../src/insects";
import { groundAt, wildlifeAt } from "../src/wildlife";

const sky = (more: Partial<Season> = {}): Season => ({ sun: 30, falling: 0, wind: 0.2, fog: 0, thunder: 0, frost: 0, trees: 1, warm: 1, ...more });
const START = 1_800_000_000;
const moments = Array.from({ length: 1500 }, (_, i) => START + i * 2.3);
const kinds = (more: Partial<Season>) => [...new Set(insectsAt(START, sky(more)).map((one) => one.kind))].sort();

describe("the insects", () => {
  it("are butterflies, dragonflies and bumblebees by day in summer, and moths and glow-worms at night", () => {
    expect(kinds({})).toEqual([BUTTERFLY, DRAGONFLY, BEE]);
    expect(kinds({ sun: -8 })).toEqual([BUTTERFLY, GLOW]);
    expect(insectsAt(START, sky({ sun: -8 })).filter((one) => one.kind === BUTTERFLY).every((one) => one.coat === MOTH)).toBe(true);
    expect(insectsAt(START, sky()).some((one) => one.coat === MOTH)).toBe(false);
  });

  it("have their seasons: glow-worms only about midsummer, and none in winter", () => {
    expect(kinds({ sun: -20, warm: 0.6 })).toEqual([BUTTERFLY]);
    expect(kinds({ warm: 0.2 })).toEqual([BUTTERFLY, BEE]);
    for (const sun of [30, -20]) expect(kinds({ sun, warm: -0.5 })).toEqual([]);
  });

  it("stay away in rain, wind, fog, thunder and snow, and where the trees do not grow", () => {
    for (const more of [{ falling: 0.5 }, { wind: 0.8 }, { fog: 1 }, { thunder: 1 }, { frost: 1 }, { trees: 0 }]) for (const sun of [30, -20]) expect(kinds({ sun, ...more })).toEqual([]);
  });

  it("are the same at the same moment, are whole, and have room beside the other animals", () => {
    for (const at of moments) for (const sun of [30, -20]) {
      const all = insectsAt(at, sky({ sun }));
      expect(all).toEqual(insectsAt(at, sky({ sun })));
      for (const one of all) expect(Object.values(one).every((v) => v === null || typeof v === "boolean" || Number.isFinite(v))).toBe(true);
      // No one view holds all that is out: the picture is less than half the way round.
      const others = wildlifeAt(at, { ...sky({ sun }), point: 1 });
      for (const mid of [-1, 0, 1, 2.1, 3.2]) expect([...all, ...others].filter((one) => Math.abs(one.x - mid) < 1.25).length).toBeLessThanOrEqual(28);
    }
  });

  it("fly without a jump", () => {
    for (const sun of [30, -20]) for (let at = START; at < START + 200; at += 1 / 60) {
      const now = insectsAt(at, sky({ sun })), then = insectsAt(at + 1 / 60, sky({ sun }));
      now.forEach((one, i) => expect(Math.hypot(one.x - then[i]!.x, one.y - then[i]!.y)).toBeLessThan(0.045));
    }
  });

  it("have no two butterflies on one leaf", () => {
    for (const at of moments) {
      const sitting = insectsAt(at, sky()).filter((one) => one.kind === BUTTERFLY && one.mood === 0);
      expect(new Set(sitting.map((one) => `${one.x} ${one.y}`)).size).toBe(sitting.length);
    }
  });

  it("have the butterflies sit on land", () => {
    for (const at of moments) for (const one of insectsAt(at, sky()).filter((one) => one.kind === BUTTERFLY && one.mood === 0)) {
      expect(0.36 - one.deep).toBeLessThan(groundAt(Math.abs(one.x) / 6.4, one.x));
    }
  });
});
