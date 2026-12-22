import { describe, expect, it } from "vitest";
import { airAt, airOf, between, dice } from "../src/air";
import { asWeather } from "../src/live";

const year = Array.from({ length: 365 }, (_, i) => 20454 + i);

describe("the weather a picture draws", () => {
  it("gives a day the same made-up number every time, sliding on to the next day's", () => {
    expect(dice(20500, 1)).toBe(dice(20500, 1));
    expect(dice(20500.5, 1)).toBeCloseTo((dice(20500, 1) + dice(20501, 1)) / 2);
    for (const day of year) {
      expect(dice(day, 4)).toBeGreaterThanOrEqual(0);
      expect(dice(day, 4)).toBeLessThan(1);
    }
  });

  it("makes up rain on some grey days and none on clear ones", () => {
    const days = year.map((day) => airOf(null, dice(day, 1), day));
    const wet = days.filter((a) => a.fall[0]! > 0.1);
    expect(wet.length).toBeGreaterThan(25);
    expect(wet.length).toBeLessThan(120);
    // What falls comes from a low, full cover.
    for (const a of wet) expect(a.deck[0]).toBeGreaterThan(0.6);
    for (const day of year) {
      const clear = airOf(null, 0.3, day);
      expect(clear.fall[0]).toBe(0);
      expect(clear.fall[1]).toBe(0);
    }
  });

  it("lets it snow instead where the ground is white", () => {
    for (const day of year) {
      const a = airOf(null, 1, day, false, 1);
      expect(a.fall[0]).toBe(0);
      const b = airOf(null, 1, day, false, 0);
      expect(b.fall[1]).toBe(0);
      expect(a.fall[1]).toBeCloseTo(b.fall[0]!);
    }
  });

  it("keeps every made-up value within what the picture takes", () => {
    for (const day of year) for (const cloud of [0, 0.5, 1]) {
      const { fall, deck } = airOf(null, cloud, day + 0.4, false, 0.5);
      for (const v of [fall[0]!, fall[1]!, fall[2]!, ...deck]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(fall[3]).toBe(-1);
    }
  });

  it("draws real weather as it is: what falls, how hard it blows and from where", () => {
    const calm = airOf(asWeather({ cloud: 0.5 }), 0.5, 20500);
    expect(calm.fall).toEqual([0, 0, 0.3, -1]);
    expect(calm.deck).toEqual([0.25, 0.3, 0.35]);

    const storm = airOf(asWeather({ cloud: 1, rain: 5, snowfall: 0.5, wind: 14, direction: 270 }), 1, 20500);
    expect(storm.fall[0]).toBe(1);
    expect(storm.fall[1]).toBeCloseTo(0.5);
    expect(storm.fall[2]).toBe(1);
    // A west wind goes from right to left where the picture looks south, and the other way below the equator.
    expect(storm.fall[3]).toBeCloseTo(-1);
    expect(airOf(asWeather({ cloud: 1, wind: 5, direction: 270 }), 1, 20500, true).fall[3]).toBeCloseTo(1);
    // Where it goes, as a bearing for a picture that turns: a west wind goes east, a north wind south.
    expect(storm.toward).toBeCloseTo(0.25);
    expect(airOf(asWeather({ wind: 5, direction: 0 }), 0, 20500).toward).toBeCloseTo(0.5);
    // Not known, or made up: from the west.
    expect(calm.toward).toBeCloseTo(0.25);
    expect(airOf(null, 0.5, 20500).toward).toBe(0.25);
    // A gust counts when it is much stronger than the wind.
    expect(airOf(asWeather({ wind: 2, gust: 20 }), 0, 20500).fall[2]).toBeGreaterThan(airOf(asWeather({ wind: 2 }), 0, 20500).fall[2]!);
  });

  it("takes the heights of the clouds from the hour nearest now, when it has them", () => {
    const at = 1_800_000_000_000;
    const w = asWeather({ cloud: 0.9, at, ahead: [{ at: at + 600_000, cloud: 0.9, low: 0.1, mid: 0.2, high: 0.9 }, { at: at + 4_000_000, cloud: 1, low: 1, mid: 1, high: 1 }] })!;
    expect(airOf(w, 0.9, 20500).deck).toEqual([0.1, 0.2, 0.9]);
    const far = asWeather({ cloud: 0.9, at, ahead: [{ at: at + 9_000_000, cloud: 1, low: 1, mid: 1, high: 1 }] })!;
    expect(airOf(far, 0.9, 20500).deck[0]).toBeCloseTo(0.81);
  });

  it("tells the kind of cloud from what makes it", () => {
    const of = (w: object, cloud = 0.5) => airOf(asWeather({ cloud, ...w }), cloud, 20500).kind;
    expect(of({})).toEqual([0, 0, 0, 0]);
    // Air that rises hard builds towers, and thunder puts a thunderhead over them.
    expect(of({ cape: 1500 })[0]).toBe(1);
    expect(of({ cape: 100 })[0]).toBe(0);
    expect(of({ code: 81 })[0]).toBeCloseTo(0.8);
    expect(of({ code: 95 }).slice(0, 2)).toEqual([1, 1]);
    // Fog, from its code or from how far one can see.
    expect(of({ code: 45 })[3]).toBe(1);
    expect(of({ visibility: 300 })[3]).toBe(1);
    expect(of({ visibility: 2200 })[3]).toBeCloseTo(0.5);
    expect(of({ visibility: 20000 })[3]).toBe(0);
    // Middle clouds that leave some sky are a mackerel sky, unless low ones hide them or towers grow.
    const at = 1_800_000_000_000;
    const mid = (low: number, m: number, more = {}) => airOf(asWeather({ cloud: 0.5, at, ahead: [{ at, cloud: 0.5, low, mid: m, high: 0 }], ...more }), 0.5, 20500).kind[2];
    expect(mid(0, 0.5)).toBe(1);
    expect(mid(0, 1)).toBe(0);
    expect(mid(1, 0.5)).toBe(0);
    expect(mid(0, 0.5, { code: 95 })).toBe(0);
  });

  it("makes up a kind now and then, with thunder only when it rains and never when it snows", () => {
    let towers = 0, thunder = 0, rows = 0, fog = 0;
    for (const day of year) {
      const cloud = dice(day, 1);
      const a = airOf(null, cloud, day);
      for (const v of a.kind) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      if (a.kind[1]! > 0) expect(a.fall[0]).toBeGreaterThan(0);
      expect(airOf(null, cloud, day, false, 1).kind[1]).toBe(0);
      towers += +(a.kind[0]! > 0.3); thunder += +(a.kind[1]! > 0.5); rows += +(a.kind[2]! > 0.5); fog += +(a.kind[3]! > 0.5);
    }
    expect(towers).toBeGreaterThan(20);
    expect(thunder).toBeGreaterThan(2);
    expect(thunder).toBeLessThan(40);
    expect(rows).toBeGreaterThan(10);
    expect(fog).toBeGreaterThan(2);
    expect(fog).toBeLessThan(40);
  });
});

describe("the weather between two days", () => {
  const cloud = (day: number) => dice(day, 1);
  const at = (moment: number, frost = 0) => airAt(moment, cloud, false, () => frost);
  const all = ({ cloud, air }: ReturnType<typeof at>) => [cloud, ...air.fall, ...air.deck, ...air.kind];

  it("is a day's own at its noon and halfway to the next day's at midnight", () => {
    for (const day of year) {
      expect(at(day)).toEqual({ cloud: cloud(day), air: airOf(null, cloud(day), day) });
      const [one, two, mid] = [at(day), at(day + 1), at(day + 0.5)];
      expect(mid.cloud).toBeCloseTo((one.cloud + two.cloud) / 2);
      mid.air.deck.forEach((v, i) => expect(v).toBeCloseTo((one.air.deck[i]! + two.air.deck[i]!) / 2));
    }
  });

  it("never changes more than a little in five minutes, at midnight or at noon either", () => {
    const step = 1 / 288;
    for (const frost of [0, 1]) for (const day of year.slice(0, 120)) for (let i = 0; i < 288; i++) {
      const a = all(at(day + i * step, frost)), b = all(at(day + (i + 1) * step, frost));
      a.forEach((v, k) => expect(Math.abs(v - b[k]!)).toBeLessThan(0.02));
    }
  }, 30_000); // it goes through 120 days twice, and a busy computer needs more than the usual five seconds

  it("does not let rain fall out of a sky that is mostly clear", () => {
    for (const day of year) for (let i = 6; i <= 18; i++) {
      const { fall, deck } = at(day + i / 24).air;
      if (deck[0]! < 0.2) expect(fall[0]).toBe(0);
    }
  });

  it("takes a number from one day's to the next without turning back on the way", () => {
    let last = -1;
    for (let i = 0; i <= 24; i++) {
      const v = between(7 + i / 24, (day) => day);
      expect(v).toBeGreaterThan(last);
      last = v;
    }
    expect(last).toBe(8);
  });
});
