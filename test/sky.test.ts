import { expect, test } from "vitest";
import { dayCard } from "../src/card";
import { change, daylightOn } from "../src/daylight";
import { moonPath, nextSolstice, skyAt, zonePlace } from "../src/sky";
import { parseDay } from "../src/sun";

const STHLM = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };

test("the sky is day at noon, night at midnight, and dawn or dusk between", () => {
  expect(skyAt(Date.parse("2026-06-21T12:00:00+02:00"), STHLM).part).toBe("day");
  expect(skyAt(Date.parse("2026-12-21T00:30:00+01:00"), STHLM).part).toBe("night");
  expect(skyAt(Date.parse("2026-12-21T08:30:00+01:00"), STHLM).part).toBe("dawn");
  expect(skyAt(Date.parse("2026-12-21T15:30:00+01:00"), STHLM).part).toBe("dusk");
});

test("the words say how far it is from sunset or sunrise", () => {
  expect(skyAt(Date.parse("2026-12-14T23:41:07+01:00"), STHLM).text).toMatch(/after sunset$/);
  expect(skyAt(Date.parse("2026-12-15T06:30:00+01:00"), STHLM).text).toMatch(/before sunrise$/);
  expect(skyAt(Date.parse("2026-12-21T12:00:00+01:00"), { lat: 78.22, lon: 15.64, timeZone: "Arctic/Longyearbyen" }).text).toBe("polar night");
});

test("the moon's path is a whole disc when full and nothing when new", () => {
  // Full: the shadow's edge runs round the far side. New: it runs back along the lit edge.
  expect(moonPath(0.5, 7)).toBe("M0 -7A7 7 0 0 0 0 7A7 7 0 0 0 0 -7Z");
  expect(moonPath(0, 7)).toBe("M0 -7A7 7 0 0 1 0 7A7 7 0 0 0 0 -7Z");
  expect(moonPath(0.25, 7)).toContain("A0 7");
  // Waxing is lit on the right in the north and on the left in the south.
  expect(moonPath(0.2, 7)).toMatch(/^M0 -7A7 7 0 0 1/);
  expect(moonPath(0.2, 7, true)).toMatch(/^M0 -7A7 7 0 0 0/);
});

test("a time zone gives about the place", () => {
  expect(zonePlace("Europe/Stockholm").lat).toBeCloseTo(59.33, 1);
  const guess = zonePlace("America/Bahia_Banderas");
  expect(guess.lon).toBeLessThan(-80);
  expect(zonePlace("Australia/Lord_Howe").lat).toBeLessThan(0);
});

test("the days grow longer after the shortest and shorter after the longest", () => {
  const before = daylightOn(parseDay("2026-12-15"), STHLM);
  const after = daylightOn(parseDay("2026-12-28"), STHLM);
  expect(before.change).toBeLessThan(0);
  expect(after.change).toBeGreaterThan(0);
  expect(before.solstice).toEqual({ days: 6, longest: false });
  expect(daylightOn(parseDay("2026-03-20"), STHLM).change).toBeGreaterThan(300); // about 5.5 minutes a day
  expect(nextSolstice(Date.UTC(2026, 11, 15), -33).longest).toBe(true);
});

test("seconds are written as minutes and seconds", () => {
  expect(change(72.4)).toBe("+1 min 12 s");
  expect(change(-5)).toBe("−5 s");
  expect(change(120)).toBe("+2 min");
  expect(change(0.2)).toBe("±0 s");
});

test("a card is SVG, with its text made safe", () => {
  const svg = dayCard({ time: "2026-12-14T23:41:07+01:00", title: "Fish & <chips> at night", where: "Stockholm" });
  expect(svg.startsWith("<svg")).toBe(true);
  expect(svg).toContain("Fish &amp; &lt;chips&gt;");
  expect(svg).toContain("after sunset");
  expect(() => dayCard({ time: "not a time" })).toThrow();
});
