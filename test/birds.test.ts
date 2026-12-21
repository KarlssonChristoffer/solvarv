import { describe, expect, it } from "vitest";
import { GOOSE, LONE, SWIFT, birdYear, birdsAt, type BirdSky } from "../src/birds";
import { parseDay } from "../src/sun";

const STOCKHOLM = 59.33;
const on = (date: string) => parseDay(date);
const sky = (date: string, more: Partial<BirdSky> = {}): BirdSky => ({ day: on(date), lat: STOCKHOLM, sun: 20, falling: 0, wind: 0.2, fog: 0, thunder: 0, frost: 0, ...more });
/** Every tenth second of six hours. */
const moments = Array.from({ length: 2160 }, (_, i) => 1_800_000_000 + i * 10);
/** How far a way is from north, in turns, 0 to 0.5. */
const fromNorth = (turn: number) => Math.abs(turn - Math.round(turn));

describe("the birds of the year", () => {
  it("has geese pass Stockholm in April and at the start of October, and at no other time", () => {
    expect(birdYear(on("2026-04-15"), STOCKHOLM).poleward).toBeGreaterThan(0.95);
    expect(birdYear(on("2026-10-02"), STOCKHOLM).equatorward).toBeGreaterThan(0.95);
    for (const date of ["2026-01-15", "2026-06-21", "2026-07-20", "2026-12-20"]) {
      const year = birdYear(on(date), STOCKHOLM);
      expect(year.poleward).toBeLessThan(0.01);
      expect(year.equatorward).toBeLessThan(0.01);
    }
  });

  it("has them pass later in spring and earlier in autumn farther north", () => {
    const best = (lat: number, of: "poleward" | "equatorward") =>
      Array.from({ length: 365 }, (_, i) => on("2026-01-01") + i).reduce((a, b) => (birdYear(b, lat)[of] > birdYear(a, lat)[of] ? b : a));
    expect(best(45, "poleward")).toBeLessThan(best(59, "poleward"));
    expect(best(59, "poleward")).toBeLessThan(best(68, "poleward"));
    expect(best(68, "equatorward")).toBeLessThan(best(59, "equatorward"));
    expect(best(59, "equatorward")).toBeLessThan(best(45, "equatorward"));
  });

  it("has swifts from the end of May to the middle of August", () => {
    for (const date of ["2026-06-01", "2026-07-01", "2026-08-01"]) expect(birdYear(on(date), STOCKHOLM).swifts).toBe(1);
    for (const date of ["2026-01-01", "2026-04-20", "2026-09-10", "2026-12-20"]) expect(birdYear(on(date), STOCKHOLM).swifts).toBe(0);
  });

  it("has no passage where it is warm all year, but swifts every day", () => {
    for (let day = on("2026-01-01"); day < on("2027-01-01"); day += 7) {
      const year = birdYear(day, 5);
      expect(year.poleward + year.equatorward).toBe(0);
      expect(year.swifts).toBe(1);
    }
  });

  it("turns the year half round below the equator", () => {
    const north = birdYear(on("2026-04-15"), 45);
    const south = birdYear(on("2026-04-15") + 365.2425 / 2, -45);
    expect(south.poleward).toBeCloseTo(north.poleward, 3);
    expect(south.swifts).toBeCloseTo(north.swifts, 3);
  });
});

describe("the birds in the air", () => {
  it("has the same birds at the same moment", () => {
    expect(birdsAt(moments[77]!, sky("2026-04-15"))).toEqual(birdsAt(moments[77]!, sky("2026-04-15")));
  });

  it("has none at night", () => {
    for (const date of ["2026-04-15", "2026-07-01", "2026-10-02"]) for (const at of moments) expect(birdsAt(at, sky(date, { sun: -8 }))).toEqual([]);
  });

  it("has skeins in the passage, some of the time, and none at midsummer or midwinter", () => {
    const withGeese = (date: string) => moments.filter((at) => birdsAt(at, sky(date)).some((b) => b.kind === GOOSE)).length / moments.length;
    expect(withGeese("2026-04-15")).toBeGreaterThan(0.15);
    expect(withGeese("2026-04-15")).toBeLessThan(0.7);
    expect(withGeese("2026-10-02")).toBeGreaterThan(0.15);
    expect(withGeese("2026-06-21")).toBe(0);
    expect(withGeese("2026-12-20")).toBe(0);
  });

  it("has a skein of five to eleven that flies north in spring and south in autumn", () => {
    for (const [date, north] of [["2026-04-15", true], ["2026-10-02", false]] as const) {
      let seen = 0;
      // Half a minute before and after each skein is nearest.
      for (let n = 9_000_000; n < 9_000_060; n++) {
        const early = birdsAt((n + 0.5) * 200 - 30, sky(date)).filter((b) => b.kind === GOOSE);
        const late = birdsAt((n + 0.5) * 200 + 30, sky(date)).filter((b) => b.kind === GOOSE);
        if (!early.length || !late.length) continue;
        seen++;
        expect(early.length).toBeGreaterThanOrEqual(5);
        expect(early.length).toBeLessThanOrEqual(11);
        if (north) expect(fromNorth(late[0]!.turn)).toBeLessThan(fromNorth(early[0]!.turn));
        else expect(fromNorth(late[0]!.turn)).toBeGreaterThan(fromNorth(early[0]!.turn));
      }
      expect(seen).toBeGreaterThan(10);
    }
  });

  it("has swifts on a summer evening, fewer at midday and none in rain or in winter", () => {
    const swifts = (date: string, more: Partial<BirdSky>) => birdsAt(moments[5]!, sky(date, more)).filter((b) => b.kind === SWIFT);
    expect(swifts("2026-07-01", { sun: 5 }).length).toBe(9);
    expect(swifts("2026-07-01", { sun: 45 }).length).toBeLessThan(4);
    expect(swifts("2026-07-01", { sun: 5, falling: 0.6 }).length).toBe(0);
    expect(swifts("2026-12-20", { sun: 5 }).length).toBe(0);
    for (const at of moments.slice(0, 300)) for (const b of birdsAt(at, sky("2026-07-01", { sun: 5 })).filter((b) => b.kind === SWIFT)) {
      expect(Math.abs(b.lean)).toBeLessThanOrEqual(1.1);
      expect(b.up).toBeGreaterThan(0);
      expect(b.up).toBeLessThan(65);
    }
  });

  it("has a gull now and then, and a raven instead when the ground is white", () => {
    const alone = (more: Partial<BirdSky>) => moments.flatMap((at) => birdsAt(at, sky("2026-12-20", more)).filter((b) => b.kind === LONE));
    const gulls = alone({ frost: 0 });
    const ravens = alone({ frost: 1 });
    expect(gulls.length / moments.length).toBeGreaterThan(0.1);
    expect(gulls.length / moments.length).toBeLessThan(0.5);
    expect(ravens.length).toBeGreaterThan(0);
    expect(ravens.length).toBeLessThan(gulls.length);
    for (const gull of gulls) expect(gull.pale).toBeGreaterThan(0.8);
    for (const raven of ravens) expect(raven.pale).toBe(0);
  });

  it("lets a bird come out of the haze and go into it, and never jump into sight", () => {
    for (const date of ["2026-04-15", "2026-07-01"]) {
      // What shows of the geese and the lone bird together changes little in a tenth of a second.
      const showing = (at: number) => birdsAt(at, sky(date, { sun: 5 })).filter((b) => b.kind !== SWIFT).reduce((sum, b) => sum + b.show, 0);
      let before = showing(1_800_000_000);
      let most = 0;
      for (let at = 1_800_000_000.1; at < 1_800_001_200; at += 0.1) {
        const now = showing(at);
        expect(Math.abs(now - before)).toBeLessThan(0.1);
        most = Math.max(most, now);
        before = now;
      }
      expect(most).toBeGreaterThan(0.9);
    }
  });
});
