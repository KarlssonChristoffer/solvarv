import { expect, test } from "vitest";
import { wallClock } from "../src/sun";
import { zoneOf } from "../src/team";

const at = (lon: number, timezone?: string) => zoneOf({ name: "x", lat: 0, lon, timezone });

test("a person's zone is their own when it is one", () => {
  expect(at(18, "Europe/Stockholm")).toBe("Europe/Stockholm");
  expect(at(18, "Nope/Nope")).toBe("Etc/GMT-1");
  expect(at(18, '"><img>')).toBe("Etc/GMT-1");
});

test("without a zone it is the hour of the longitude", () => {
  expect(at(0)).toBe("UTC");
  expect(at(5)).toBe("UTC");
  expect(at(18)).toBe("Etc/GMT-1");
  expect(at(-74)).toBe("Etc/GMT+5");
  expect(at(139.7)).toBe("Etc/GMT-9");
});

test("a longitude the long way round is the same place", () => {
  expect(at(350)).toBe(at(-10));
  expect(at(-190)).toBe(at(170));
  expect(at(360)).toBe("UTC");
  expect(at(-360)).toBe("UTC");
  expect(at(1e9)).toBe(at(1e9 % 360 > 180 ? (1e9 % 360) - 360 : 1e9 % 360));
});

test("every longitude gives a zone that the clock can be read in", () => {
  for (let lon = -720; lon <= 720; lon += 0.5) {
    expect(() => wallClock(0, at(lon)), `lon ${lon}`).not.toThrow();
  }
});
