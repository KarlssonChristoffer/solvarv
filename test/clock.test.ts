import { expect, test } from "vitest";
import { sunAhead } from "../src/clock";
import { parseDay, sunDay, type Place } from "../src/sun";

const stockholm: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
const longyearbyen: Place = { lat: 78.22, lon: 15.64, timeZone: "Arctic/Longyearbyen" };
const minutes = (text: string) => {
  const [, h, m] = /(?:(\d+) h)? ?(?:(\d+) min)?$/.exec(text)!;
  return Number(h ?? 0) * 60 + Number(m ?? 0);
};

test("by day it counts down to sunset, after dark to the sunrise of the next day", () => {
  const day = parseDay("2026-12-19"), sun = sunDay(day, stockholm);
  expect(sunAhead(day, 12 * 60, stockholm)).toMatch(/^sunset in 2 h \d+ min$/);
  expect(minutes(sunAhead(day, 12 * 60, stockholm))).toBeCloseTo(sun.sunset! - 720, -1);
  expect(sunAhead(day, 60, stockholm)).toMatch(/^sunrise in 7 h \d+ min$/);
  const late = sunAhead(day, 23 * 60, stockholm);
  expect(late).toMatch(/^sunrise in 9 h \d+ min$/);
  expect(minutes(late)).toBeCloseTo(60 + sunDay(day + 1, stockholm).sunrise!, -1);
});

test("the last minute before sunset is a minute, not none", () => {
  const day = parseDay("2026-06-01"), sun = sunDay(day, stockholm);
  expect(sunAhead(day, sun.sunset! - 0.2, stockholm)).toBe("sunset in 1 min");
});

test("in the polar night and the midnight sun it counts the days", () => {
  const dark = sunAhead(parseDay("2026-12-19"), 600, longyearbyen);
  expect(dark).toMatch(/^no sun for \d+ days$/);
  // The sun is back over Longyearbyen in the middle of February.
  expect(Number(/\d+/.exec(dark)![0])).toBeGreaterThan(50);
  expect(Number(/\d+/.exec(dark)![0])).toBeLessThan(65);
  expect(sunAhead(parseDay("2026-06-20"), 600, longyearbyen)).toMatch(/^sun up for \d+ more days$/);
});
