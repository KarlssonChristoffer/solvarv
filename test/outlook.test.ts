import { describe, expect, it } from "vitest";
import { asWeather, type Hour, type Weather } from "../src/live";
import { moonHeight } from "../src/luna";
import { clearUv, nextSun, starNight, sunGap, sunsetLook, uvDay, uvLevel, windOf } from "../src/outlook";
import { sunAltitude } from "../src/sun";

const here = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
const HOUR = 3_600_000;
const noon = Date.parse("2026-06-18T12:00:00+02:00");
const night = Date.parse("2026-12-10T22:00:00+01:00");
/** Weather with a day of hours ahead, each made from its number. */
const weather = (at: number, now: Partial<Weather>, hour: (i: number) => Partial<Hour>): Weather =>
  asWeather({ at, ...now, ahead: Array.from({ length: 25 }, (_, i) => ({ at: Math.floor(at / HOUR) * HOUR + i * HOUR, cloud: 0, ...hour(i) })) })!;

describe("the weather ahead", () => {
  it("keeps the layers of the clouds, the wind's side and the UV index, and marks what is not known", () => {
    const w = asWeather({ direction: -90, gust: 12, uv: 4.2, ahead: [{ at: 1, cloud: 0.5, high: 2, uv: 3 }, { at: 2, cloud: 0.1 }] })!;
    expect(w.direction).toBe(270);
    expect(w.gust).toBe(12);
    expect(w.ahead[0]).toEqual({ at: 1, cloud: 0.5, high: 1, uv: 3 });
    expect(w.ahead[1]).toEqual({ at: 2, cloud: 0.1 });
    expect(w.given).toEqual(["gust", "direction", "uv"]);
    const bare = asWeather({})!;
    expect([bare.direction, bare.gust, bare.uv]).toEqual([NaN, NaN, NaN]);
  });

  it("finds the next sunrise and sunset", () => {
    const set = nextSun(noon, here, "set")!;
    expect(set.rise).toBe(false);
    expect(Math.abs(sunAltitude(set.at, here.lat, here.lon) + 0.833)).toBeLessThan(0.3);
    expect(nextSun(night, here)!.rise).toBe(true);
    // Under the midnight sun there is neither.
    expect(nextSun(noon, { lat: 78.2, lon: 15.6, timeZone: "Arctic/Longyearbyen" })).toBeNull();
    // Reykjavik on 28 June 2026: the sun sets a minute after midnight and again a minute before the next.
    const reykjavik = { lat: 64.15, lon: -21.94, timeZone: "Atlantic/Reykjavik" };
    const first = nextSun(Date.parse("2026-06-28T15:00:00Z"), reykjavik)!;
    expect(first.rise).toBe(false);
    expect(first.at - Date.parse("2026-06-28T15:00:00Z")).toBeLessThan(10 * HOUR);
  });
});

describe("the sun through the clouds", () => {
  it("is out until the clouds come, or until it sets", () => {
    const g = sunGap(weather(noon, { cloud: 0.2 }, (i) => ({ cloud: i < 3 ? 0.2 : 0.9 })), noon, here);
    expect(g).toMatchObject({ sun: "out", ends: "clouds", at: null });
    // A minute on, nothing in it is new.
    expect(sunGap(weather(noon, { cloud: 0.2 }, (i) => ({ cloud: i < 3 ? 0.2 : 0.9 })), noon + 60_000, here)).toEqual(g);
    expect(g.until! - noon).toBeGreaterThan(2 * HOUR);
    expect(g.until! - noon).toBeLessThan(3 * HOUR);
    expect(sunGap(weather(noon, { cloud: 0.1 }, () => ({ cloud: 0.1 })), noon, here).ends).toBe("sunset");
  });

  it("says when it breaks through, and when it does not", () => {
    const later = sunGap(weather(noon, { cloud: 0.9 }, (i) => ({ cloud: i < 4 ? 0.9 : 0.2 })), noon, here);
    expect(later.sun).toBe("later");
    expect(later.rise).toBe(false);
    expect(later.at! - noon).toBeGreaterThan(3 * HOUR);
    expect(later.at! - noon).toBeLessThan(4 * HOUR);
    const dawn = sunGap(weather(night, {}, () => ({})), night, here);
    expect([dawn.sun, dawn.rise]).toEqual(["later", true]);
    expect(dawn.at).toBe(nextSun(night, here, "rise")!.at);
    expect(sunGap(weather(noon, { cloud: 1 }, () => ({ cloud: 1 })), noon, here).sun).toBe("none");
    expect(sunGap(weather(night, {}, () => ({})), night, { lat: 78.2, lon: 15.6, timeZone: "Arctic/Longyearbyen" }).sun).toBe("down");
  });
});

describe("the sunset", () => {
  const at = (hour: Partial<Hour>) => sunsetLook(weather(noon, {}, () => hour), noon, here);
  it("is vivid under high clouds and an open horizon", () => {
    const s = at({ cloud: 0.5, low: 0.05, mid: 0.2, high: 0.5 });
    expect(s.look).toBe("vivid");
    expect(s.at).toBe(nextSun(noon, here, "set")!.at);
  });
  it("is grey behind low clouds, and clear without any", () => {
    expect(at({ cloud: 0.9, low: 0.9, mid: 0.4, high: 0.6 }).look).toBe("grey");
    expect(at({ cloud: 0.02, low: 0, mid: 0, high: 0.02 }).look).toBe("clear");
    expect(at({ cloud: 1, low: 0.2, mid: 1, high: 1 }).look).toBe("pale");
  });
  it("promises less of clouds whose height is not known", () => {
    expect([at({ cloud: 0.5 }).layers, at({ cloud: 0.5, low: 0, mid: 0, high: 0.5 }).layers]).toEqual([false, true]);
    expect(at({ cloud: 0.5 }).score).toBeLessThan(at({ cloud: 0.5, low: 0.15, mid: 0, high: 0.5 }).score);
    expect(at({ cloud: 0.95 }).look).toBe("grey");
  });
});

describe("a night for stars", () => {
  it("counts the dark, the clouds and the moon", () => {
    // 10 December 2026 is a day after new moon.
    expect(starNight(weather(night, {}, () => ({})), night, here)).toMatchObject({ stars: "many", when: "now", dark: null, cloud: 0, moon: 0 });
    expect(starNight(weather(night, { cloud: 0.9 }, () => ({ cloud: 0.9 })), night, here).stars).toBe("none");
    expect(starNight(null, night, here)).toMatchObject({ stars: "many", cloud: null });
    // Christmas night 2026 has a full moon, high up.
    const full = Date.parse("2026-12-24T23:00:00+01:00");
    expect(moonHeight(full, here.lat, here.lon)).toBeGreaterThan(30);
    expect(starNight(null, full, here)).toMatchObject({ stars: "some", when: "now" });
  });
  it("waits for the clouds to part, later in the night", () => {
    const w = weather(night, { cloud: 1 }, (i) => ({ cloud: i < 3 ? 1 : 0.1 }));
    const s = starNight(w, night, here);
    expect(s.when).toBe("later");
    expect(s.stars).not.toBe("none");
    expect(s.dark! - night).toBeGreaterThan(2 * HOUR);
    expect(s.dark! - night).toBeLessThanOrEqual(3 * HOUR);
    expect(starNight(w, night + 60_000, here)).toEqual(s);
  });
  it("says when it gets dark, and when it never does", () => {
    const day = Date.parse("2026-12-10T13:00:00+01:00");
    const s = starNight(null, day, here);
    expect(s.when).toBe("later");
    expect(sunAltitude(s.dark!, here.lat, here.lon)).toBeCloseTo(-12, 1);
    expect(starNight(null, noon, here)).toMatchObject({ when: "never", stars: "none" });
  });
});

describe("the UV index", () => {
  it("follows the sun under a clear sky", () => {
    expect(clearUv(-5)).toBe(0);
    // Thin ozone at the equator gives more than the thicker layer toward the poles.
    expect(clearUv(90, 0)).toBeGreaterThan(13);
    expect(clearUv(54.1, 59.33)).toBeGreaterThan(5.5);
    expect(clearUv(54.1, 59.33)).toBeLessThan(6.6);
    expect(clearUv(30)).toBeGreaterThan(1.7);
    expect(clearUv(30)).toBeLessThan(2.6);
    expect([0, 3, 6, 8, 11].map(uvLevel)).toEqual(["low", "moderate", "high", "very high", "extreme"]);
  });
  it("takes what is measured, and looks ahead in the day", () => {
    const morning = Date.parse("2026-06-18T09:00:00+02:00");
    const u = uvDay(weather(morning, { uv: 2.4 }, (i) => ({ uv: [2, 4, 5.5, 6.2, 6, 5, 3.5, 2, 1][i] ?? 0 })), morning, here);
    expect(u).toMatchObject({ uv: 2.4, level: "low", guess: false, until: null });
    expect(u.peak).toBeCloseTo(6.2);
    expect(u.peakAt! - morning).toBe(3 * HOUR);
    const guessed = uvDay(null, noon, here);
    expect(guessed.guess).toBe(true);
    expect(guessed.uv).toBeGreaterThan(5);
    // An index given for now holds, and the rest of the day follows it and not the clear sky.
    const given = uvDay(asWeather({ at: noon, cloud: 0.4, uv: 2 })!, noon, here);
    expect(given).toMatchObject({ uv: 2, level: "low", guess: false });
    expect(given.peak).toBeLessThan(2.6);
    expect(guessed.until! - noon).toBeGreaterThan(3 * HOUR);
    expect(uvDay(null, night, here)).toMatchObject({ uv: 0, peak: 0, peakAt: null });
  });
});

describe("the wind", () => {
  it("has its step on Beaufort's scale and the side it comes from", () => {
    expect(windOf(asWeather({ wind: 9, gust: 14, direction: 315 })!)).toEqual({ speed: 9, gust: 14, from: 315, side: "northwest", force: 5, name: "Fresh breeze" });
    expect(windOf(asWeather({ wind: 0.2, direction: 90 })!)).toMatchObject({ force: 0, name: "Calm", from: null, side: null, gust: null });
    expect(windOf(asWeather({ wind: 40, direction: 350 })!)).toMatchObject({ force: 12, name: "Hurricane", side: "north" });
  });
});
