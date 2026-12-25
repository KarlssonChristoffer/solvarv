import { afterEach, expect, test, vi } from "vitest";
import { STILLS, nearest, stillFor } from "../demo/stills";

const STOCKHOLM = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, KIRUNA = { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" };
const SYDNEY = { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" }, NAIROBI = { lat: -1.29, lon: 36.82, timeZone: "Africa/Nairobi" };
const name = (place: typeof STOCKHOLM, date: string, hour: number, minute = 0) => nearest(place, Date.parse(date) / 864e5, hour * 60 + minute).name;

afterEach(() => { vi.useRealTimers(); });

test("a day in every season gets a still of that season", () => {
  expect(name(STOCKHOLM, "2027-02-05", 12)).toMatch(/^winter-/);
  expect(name(STOCKHOLM, "2027-04-10", 13)).toMatch(/^spring-/);
  expect(name(STOCKHOLM, "2027-07-20", 13)).toMatch(/^summer-/);
  expect(name(STOCKHOLM, "2027-10-10", 13)).toMatch(/^autumn-/);
});
test("the sun is on the same side and about as high", () => {
  expect(name(STOCKHOLM, "2027-06-20", 4)).toBe("summer-sunrise");
  expect(name(STOCKHOLM, "2027-06-20", 21, 45)).toBe("summer-sunset");
  expect(name(STOCKHOLM, "2027-01-30", 8, 30)).toBe("winter-sunrise");
  expect(name(STOCKHOLM, "2027-01-30", 15, 40)).toBe("winter-sunset");
});
test("the night has stars, the moon or northern lights", () => {
  // Full on 22 January 2027 and new on the 7th.
  expect(name(STOCKHOLM, "2027-01-21", 23, 30)).toBe("winter-moon");
  expect(name(STOCKHOLM, "2027-01-07", 23, 30)).toBe("winter-night");
  expect(name(KIRUNA, "2027-01-07", 22)).toBe("winter-lights");
});
test("south of the equator the seasons are the other way round, and the sun is in the north at noon", () => {
  expect(name(SYDNEY, "2027-01-10", 13)).toBe("south-high");
  expect(name(SYDNEY, "2027-06-25", 12)).toBe("south-low");
});
test("there is never snow where it is warm", () => {
  for (const place of [NAIROBI, SYDNEY]) for (let day = 20_500; day < 20_865; day += 13) for (let minute = 0; minute < 1440; minute += 45)
    expect(nearest(place, day, minute).name, `${place.timeZone} ${day} ${minute}`).not.toMatch(/^winter-(?!moon|night|lights)/);
});
test("without a minute it is what the clock shows at the place", () => {
  vi.useFakeTimers({ now: Date.parse("2027-07-01T02:10:00Z") }); // 04:10 in Stockholm
  expect(nearest(STOCKHOLM, Date.parse("2027-07-01") / 864e5, null).name).toBe("summer-sunrise");
});
test("every still is nearest to itself", () => {
  for (const s of STILLS) expect(nearest(s.place, s.day, s.minute).name.replace("lights", "night")).toBe(s.name.replace("lights", "night"));
});
test("the address is that of a picture there is, in both shapes, and the whole set is light", async () => {
  expect(stillFor(STOCKHOLM, Date.parse("2027-07-01") / 864e5, 780, false)).toMatch(/\/stills\/summer-noon-wide\.webp$/);
  expect(stillFor(STOCKHOLM, Date.parse("2027-07-01") / 864e5, 780, true)).toMatch(/\/stills\/summer-noon-tall\.webp$/);
  // @ts-expect-error: the types of Node are not installed
  const { readdirSync, statSync } = await import("node:fs") as { readdirSync(p: string): string[]; statSync(p: string): { size: number } };
  const files = readdirSync("public/stills");
  expect(files.sort()).toEqual(STILLS.flatMap((s) => [`${s.name}-tall.webp`, `${s.name}-wide.webp`]).sort());
  const sizes = files.map((f) => statSync(`public/stills/${f}`).size);
  expect(Math.max(...sizes)).toBeLessThan(90_000);
  expect(sizes.reduce((a, b) => a + b)).toBeLessThan(5_000_000);
});
