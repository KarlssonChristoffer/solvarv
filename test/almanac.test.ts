import { describe, expect, it } from "vitest";
import { goldenHour, lightSince, moonNow, shadowAt, solarNoon, solsticeAhead } from "../src/almanac";
import { moonHeight } from "../src/luna";
import { DAY, parseDay, sunAltitude, sunAzimuth } from "../src/sun";

const here = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
const north = { lat: 78.2, lon: 15.6, timeZone: "Arctic/Longyearbyen" };
const HOUR = 3_600_000;
const at = (iso: string) => Date.parse(iso);

describe("the moon in a line", () => {
  it("knows if it is up, when that turns, and what comes next", () => {
    const m = moonNow(at("2026-12-18T14:40:00+01:00"), here);
    expect(m).toMatchObject({ name: "Waxing gibbous", up: true });
    expect(m.lit).toBeGreaterThan(0.6);
    expect(Math.abs(moonHeight(m.turns!, here.lat, here.lon))).toBeLessThan(0.05);
    expect(m.next.full).toBe(true);
    expect(new Date(m.next.at).toISOString().slice(0, 10)).toBe("2026-12-24");
    // On the day it is full, the next to tell of is the new one.
    expect(moonNow(at("2026-12-24T01:00:00+01:00"), here)).toMatchObject({ name: "Full moon", next: { full: false } });
  });
});

describe("the golden hour", () => {
  it("comes before the blue hour in the evening, and after it in the morning", () => {
    const noon = goldenHour(at("2026-06-18T13:00:00+02:00"), here);
    expect(noon).toMatchObject({ now: null, evening: true });
    expect(sunAltitude(noon.golden!.from, here.lat, here.lon)).toBeCloseTo(6, 1);
    expect(sunAltitude(noon.golden!.to, here.lat, here.lon)).toBeCloseTo(-4, 1);
    expect(noon.blue!.from).toBe(noon.golden!.to);
    const night = goldenHour(at("2026-12-24T01:00:00+01:00"), here);
    expect(night.evening).toBe(false);
    expect(night.blue!.to).toBe(night.golden!.from);
  });
  it("is on, or is the blue hour, or is not at all", () => {
    const on = goldenHour(at("2026-12-18T14:40:00+01:00"), here);
    expect(on.now).toBe("golden");
    const blue = goldenHour(on.golden!.to + 5 * 60_000, here);
    expect(blue).toMatchObject({ now: "blue", golden: null, evening: true });
    expect(blue.blue!.to).toBe(on.blue!.to);
    expect(goldenHour(at("2026-06-18T13:00:00+02:00"), north)).toMatchObject({ now: null, golden: null, blue: null });
    // At noon in the polar night of Tromsø the sun is 3 degrees down: light, but not golden.
    expect(goldenHour(at("2026-12-18T10:30:00Z"), { lat: 69.65, lon: 18.96, timeZone: "Europe/Oslo" })).toMatchObject({ now: null, golden: null });
  });
});

describe("the solstice by the equator", () => {
  it("knows that the days are all as long there", () => {
    const at = Date.parse("2026-12-18T12:00:00Z");
    expect(solsticeAhead(at, { lat: 0, lon: -78.5, timeZone: "America/Guayaquil" }).swing).toBeLessThan(10);
    expect(solsticeAhead(at, { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }).swing).toBeGreaterThan(600);
  });
});

describe("the shadow", () => {
  it("is as long as the sun is low, and falls away from it", () => {
    const noon = at("2026-06-18T12:49:00+02:00");
    expect(sunAzimuth(noon, here.lat, here.lon)).toBeCloseTo(180, 0);
    const s = shadowAt(noon, here);
    expect(s.side).toBe("north");
    expect(s.length).toBeCloseTo(1 / Math.tan((s.altitude * Math.PI) / 180));
    expect(s.length!).toBeLessThan(1);
    expect(sunAzimuth(at("2026-06-18T07:00:00+02:00"), here.lat, here.lon)).toBeLessThan(120);
    expect(shadowAt(at("2026-06-18T18:00:00+02:00"), here).side).toBe("east");
    expect(shadowAt(at("2026-12-24T01:00:00+01:00"), here)).toMatchObject({ length: null, side: null });
  });
});

describe("the solstice", () => {
  it("counts the days to it, on either side of the equator", () => {
    const s = solsticeAhead(at("2026-12-18T14:00:00+01:00"), here);
    expect(s).toMatchObject({ day: parseDay("2026-12-21"), days: 3, longest: false });
    expect(s.daylight).toBeGreaterThan(355);
    expect(s.daylight).toBeLessThan(375);
    expect(solsticeAhead(at("2026-12-18T14:00:00+01:00"), { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" })).toMatchObject({ longest: true, days: 2 });
    expect(solsticeAhead(at("2026-12-21T12:00:00+01:00"), here).days).toBe(0);
    expect(solsticeAhead(at("2026-12-23T12:00:00+01:00"), here)).toMatchObject({ longest: true, day: parseDay("2027-06-21") });
    // It is counted in the days of the place: the evening of the 21st in Honolulu is the 22nd in Greenwich.
    expect(solsticeAhead(at("2026-12-22T05:00:00Z"), { lat: 21.3, lon: -157.86, timeZone: "Pacific/Honolulu" })).toMatchObject({ days: 0, longest: false });
  });
});

describe("how long ago, in light", () => {
  const now = at("2026-12-18T14:00:00+01:00");
  it("counts sunsets, full moons and winters", () => {
    expect(lightSince(now - 4 * DAY, now, here)).toMatchObject({ ahead: false, sunsets: 4, sunrises: 4, days: 4 });
    expect(lightSince(now - 2 * HOUR, now, here)).toMatchObject({ sunsets: 0, sunrises: 0, minutes: 120, light: true });
    expect(lightSince(now - 70 * DAY, now, here)).toMatchObject({ sunsets: null, moons: 2, winters: 0 });
    expect(lightSince(now - 1200 * DAY, now, here)).toMatchObject({ moons: null, winters: 3 });
    expect(lightSince(now + 3 * DAY, now, here)).toMatchObject({ ahead: true, sunsets: 3 });
  });
});

describe("the sun's own noon", () => {
  it("is when the sun is highest, late by the summer time and early by a place east in its zone", () => {
    const summer = solarNoon(at("2026-06-18T09:00:00+02:00"), here);
    expect(summer.late).toBeGreaterThan(45);
    expect(summer.late).toBeLessThan(55);
    expect(summer.altitude).toBeGreaterThan(sunAltitude(summer.at + 20 * 60_000, here.lat, here.lon));
    expect(summer.altitude).toBeGreaterThan(sunAltitude(summer.at - 20 * 60_000, here.lat, here.lon));
    // Three degrees east of the zone's own meridian is twelve minutes, and in December the sun is a few more ahead.
    const winter = solarNoon(at("2026-12-18T09:00:00+01:00"), here).late;
    expect(winter).toBeLessThan(-12);
    expect(winter).toBeGreaterThan(-20);
  });
});
