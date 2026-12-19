import { expect, test } from "vitest";
import { DAY, FARTHEST, altitudes, clockTime, isoDay, zoneOffset, monday, parseDay, dayStart, moonAge, solarDay, steadyClock, summerTime, warmth, sunAltitude, sunDay, wallClock, type Place } from "../src/sun";
import { height, noaa } from "./noaa";

const stockholm: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
const kiruna: Place = { lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" };

const near = (minute: number | null, clock: string, within = 4) => {
  const [h, m] = clock.split(":").map(Number);
  expect(minute).not.toBeNull();
  expect(Math.abs(minute! - (h! * 60 + m!)), `${clockTime(minute!)} against ${clock}`).toBeLessThanOrEqual(within);
};

test("Stockholm's longest and shortest day match the almanac", () => {
  const june = sunDay(parseDay("2026-06-21"), stockholm);
  near(june.sunrise, "03:31");
  near(june.sunset, "22:08");
  const december = sunDay(parseDay("2026-12-21"), stockholm);
  near(december.sunrise, "08:44");
  near(december.sunset, "14:48");
});

test("Kiruna has a sun that never sets and one that never rises", () => {
  const june = sunDay(parseDay("2026-06-21"), kiruna);
  expect([june.sunrise, june.sunset]).toEqual([null, null]);
  expect(june.daylight).toBeCloseTo(1440);
  expect(sunDay(parseDay("2026-12-21"), kiruna)).toEqual({ sunrise: null, sunset: null, daylight: 0 });
});

test("December is summer in Sydney", () => {
  const december = sunDay(parseDay("2026-12-21"), { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" });
  near(december.sunrise, "05:41");
  near(december.sunset, "20:05");
});

test("the clocks going back moves sunrise an hour", () => {
  const before = sunDay(parseDay("2026-10-24"), stockholm).sunrise!;
  const after = sunDay(parseDay("2026-10-25"), stockholm).sunrise!;
  expect(before - after).toBeGreaterThan(54);
  expect(before - after).toBeLessThan(61);
});

test("a moment lands on the day and hour of the place, not of the computer", () => {
  const ms = Date.UTC(2026, 11, 14, 23, 30);
  expect(isoDay(wallClock(ms, "Europe/Stockholm").day)).toBe("2026-12-15");
  expect(wallClock(ms, "Europe/Stockholm").minute).toBe(30);
  expect(wallClock(ms, "Asia/Kolkata").minute).toBe(300);
  expect(isoDay(wallClock(ms, "America/New_York").day)).toBe("2026-12-14");
});

test("weeks start on Monday", () => {
  expect(isoDay(monday(parseDay("2026-12-16")))).toBe("2026-12-14");
  expect(isoDay(monday(parseDay("2026-12-14")))).toBe("2026-12-14");
  expect(isoDay(monday(parseDay("1969-12-31")))).toBe("1969-12-29");
});

test("the noon sun at the equator is overhead at the equinox", () => {
  expect(sunAltitude(Date.UTC(2026, 2, 20, 12, 7), 0, 0)).toBeGreaterThan(89);
});

test("the numbers the pictures are drawn from give the same sun as the maths", () => {
  for (const date of ["2026-03-20", "2026-06-21", "2026-10-25", "2026-12-21"]) {
    const day = parseDay(date);
    const { declination, noon } = solarDay(day, stockholm);
    const lat = (stockholm.lat * Math.PI) / 180;
    for (const minute of [300, 600, 720, 1000, 1300]) {
      const drawn = Math.asin(Math.sin(lat) * Math.sin(declination)
        + Math.cos(lat) * Math.cos(declination) * Math.cos(((minute - noon) / 1440) * Math.PI * 2)) * (180 / Math.PI);
      // On the day the clocks change, the early hours are an hour off by design.
      if (date === "2026-10-25") continue;
      expect(Math.abs(drawn - sunAltitude(dayStart(day, stockholm.timeZone) + minute * 60_000, stockholm.lat, stockholm.lon))).toBeLessThan(0.5);
    }
  }
});

test("the moon is full and new when the almanac says", () => {
  // Total solar eclipses are new moons and total lunar eclipses are full ones.
  const off = (ms: number, phase: number) => Math.abs(((moonAge(ms) - phase + 1.5) % 1) - 0.5) * 29.53;
  expect(off(Date.UTC(2024, 3, 8, 18, 21), 0)).toBeLessThan(0.7);
  expect(off(Date.UTC(2026, 7, 12, 17, 37), 0)).toBeLessThan(0.7);
  expect(off(Date.UTC(2025, 2, 14, 6, 55), 0.5)).toBeLessThan(0.7);
  expect(off(Date.UTC(2026, 2, 3, 11, 38), 0.5)).toBeLessThan(0.7);
});

test("January is cold in the north and warm in the south", () => {
  expect(warmth(parseDay("2026-01-20"), 58)).toBeLessThan(-0.95);
  expect(warmth(parseDay("2026-01-20"), -58)).toBeGreaterThan(0.95);
  expect(Math.abs(warmth(parseDay("2026-01-20"), 0))).toBe(0);
});

// The places the showcase offers, and the ends of its latitude slider.
const places: [string, number, number, string][] = [
  ["Stockholm", 59.33, 18.07, "Europe/Stockholm"],
  ["Kiruna", 67.86, 20.23, "Europe/Stockholm"],
  ["Longyearbyen", 78.22, 15.64, "Arctic/Longyearbyen"],
  ["Reykjavík", 64.15, -21.94, "Atlantic/Reykjavik"],
  ["New York", 40.71, -74.01, "America/New_York"],
  ["Quito", -0.18, -78.47, "America/Guayaquil"],
  ["Sydney", -33.87, 151.21, "Australia/Sydney"],
  ["89° north", 89, 18.07, "Europe/Stockholm"],
  ["89° south", -89, 18.07, "Europe/Stockholm"],
];
const changes = ["2026-03-08", "2026-03-29", "2026-04-05", "2026-10-04", "2026-10-25", "2026-11-01"].map(parseDay);

test.each(places)("%s agrees with NOAA's equations all year", (_, lat, lon, timeZone) => {
  const place = { lat, lon, timeZone };
  const days = [...changes];
  for (let d = parseDay("2026-01-01"); d < parseDay("2027-01-01"); d += 3) days.push(d);
  for (const d of days) {
    const theirs = noaa(d, lat, lon, timeZone);
    // Also with the coarser curve the pictures use.
    for (const ours of [sunDay(d, place), sunDay(d, place, altitudes(d, place, 96))]) {
      for (const way of ["sunrise", "sunset"] as const) {
        const said = `${isoDay(d)} ${way} ${ours[way]} against ${theirs[way]}`;
        expect(ours[way] === null, said).toBe(theirs[way].length === 0);
        // When there are two, the later one is told.
        if (ours[way] !== null) expect(Math.abs(ours[way] - theirs[way].at(-1)!), said).toBeLessThan(3);
      }
      // A day here always has 24 hours, also the two a year that have 23 or 25 on the clock.
      const allDay = ours.daylight > 1439.9 && changes.includes(d) && !theirs.sunset.length;
      if (!allDay) expect(Math.abs(ours.daylight - theirs.daylight), isoDay(d)).toBeLessThan(5);
    }
  }
});

test("a day can have two sunsets, just after one midnight and just before the next", () => {
  const { sunrise, sunset } = noaa(parseDay("2026-07-18"), kiruna.lat, kiruna.lon, kiruna.timeZone);
  expect([sunrise.length, sunset.length]).toEqual([1, 2]);
  const ours = sunDay(parseDay("2026-07-18"), kiruna);
  expect(Math.abs(ours.sunset! - sunset[1]!)).toBeLessThan(2);
  expect(Math.abs(ours.sunrise! - sunrise[0]!)).toBeLessThan(2);
});

test("the sun stays right for a lifetime and works for any year", () => {
  for (const date of ["1926-06-21", "1975-03-01", "2060-10-10", "2099-12-21"]) {
    const ms = parseDay(date) * DAY;
    for (let h = 0; h < 24; h++) {
      expect(Math.abs(sunAltitude(ms + h * 3_600_000, 59.33, 18.07) - height(ms + h * 3_600_000, 59.33, 18.07)), date).toBeLessThan(0.05);
    }
  }
  for (const iso of ["0001-01-01", "0099-06-21", "1500-06-21", "9999-12-31", "+012026-06-21", "-000300-06-21"]) {
    const day = parseDay(iso);
    expect(isoDay(day)).toBe(iso);
    const { day: same, minute } = wallClock(dayStart(day, "Europe/Stockholm") + 600 * 60_000, "Europe/Stockholm");
    expect([same, minute]).toEqual([day, 600]);
    const { daylight } = sunDay(day, stockholm);
    expect(daylight > 300 && daylight < 1140, `${iso} ${daylight}`).toBe(true);
  }
});

test("zones far from Greenwich, and at the end of a month and a year", () => {
  const at = (iso: string, zone: string) => {
    const { day, minute } = wallClock(Date.parse(iso), zone);
    return `${isoDay(day)} ${clockTime(minute)}`;
  };
  expect(at("2026-12-31T12:00:00Z", "Pacific/Kiritimati")).toBe("2027-01-01 02:00");
  expect(at("2026-03-01T05:00:00Z", "Pacific/Pago_Pago")).toBe("2026-02-28 18:00");
  expect(at("2026-01-01T05:00:00Z", "Pacific/Pago_Pago")).toBe("2025-12-31 18:00");
  expect(at("2026-02-28T20:00:00Z", "Asia/Kathmandu")).toBe("2026-03-01 01:45");
});

test("the moon goes round evenly and the season turns once a year", () => {
  for (let d = 20_000; d < 20_400; d++) {
    const step = moonAge((d + 1) * DAY) - moonAge(d * DAY);
    expect((step + 1) % 1).toBeCloseTo(1 / 29.530588853, 6);
  }
  const year = Array.from({ length: 365 }, (_, i) => warmth(parseDay("2026-01-01") + i, 58));
  expect(isoDay(parseDay("2026-01-01") + year.indexOf(Math.max(...year)))).toBe("2026-07-21");
  expect(Math.max(...year.map(Math.abs))).toBeLessThanOrEqual(1);
  expect(warmth(parseDay("2026-07-21"), 20)).toBeLessThan(0.5);
});

test("in winter time all year the light has no jump, and is still true", () => {
  const places: Place[] = [
    { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" },
    { lat: 53.35, lon: -6.26, timeZone: "Europe/Dublin" }, { lat: 28.61, lon: 77.21, timeZone: "Asia/Kolkata" },
  ];
  for (const place of places) {
    const steady = { ...place, steady: true };
    const first = parseDay("2026-01-01");
    for (let d = first; d < first + 364; d++) {
      expect(Math.abs(solarDay(d + 1, steady).noon - solarDay(d, steady).noon)).toBeLessThan(1);
      const [wall, drawn] = [sunDay(d, place), sunDay(d, steady)];
      expect(Math.abs(wall.sunrise! - drawn.sunrise! - summerTime(d, place.timeZone))).toBeLessThan(2);
    }
  }
  expect(summerTime(parseDay("2026-07-01"), "Europe/Stockholm")).toBe(60);
  expect(summerTime(parseDay("2026-12-01"), "Europe/Stockholm")).toBe(0);
  expect(steadyClock(Date.parse("2026-07-01T07:00:00Z"), "Europe/Stockholm").minute).toBe(480);
});

test("the last days a date can hold are no days, and no moment breaks the clock", () => {
  expect(parseDay("2026-12-14")).toBe(Math.floor(Date.parse("2026-12-14T00:00:00Z") / DAY));
  for (const far of ["+275760-09-13", "+275759-01-01", "-271821-04-20"]) expect(parseDay(far), far).toBeNaN();
  // The furthest that is one can be counted on from, a year and more.
  const last = Math.floor(FARTHEST / DAY);
  expect(parseDay(isoDay(last))).toBe(last);
  expect(() => isoDay(last + 400)).not.toThrow();
  expect(() => wallClock((last + 400) * DAY, "Europe/Stockholm")).not.toThrow();
  for (const none of [8.64e15 + 1, -8.64e15 - 1, Infinity, NaN]) expect(() => zoneOffset(none, "Europe/Stockholm"), String(none)).not.toThrow();
  expect(() => zoneOffset(0, "Nope/Nope")).toThrow();
  expect(() => zoneOffset(NaN, "Nope/Nope")).toThrow();
});
