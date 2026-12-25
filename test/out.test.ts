import { expect, test } from "vitest";
import { covered, foggy, outside } from "../demo/out";
import type { Weather } from "../src/index";

const w = (of: Partial<Weather>) => ({ cloud: 0, rain: 0, snowfall: 0, wind: 2, code: NaN, visibility: NaN, ...of }) as Weather;

// Kiruna, 22 December 2026: 340 m of sight under 98% clouds. It said "cloudy", over a picture that was all fog.
test("fog is said before clouds, and rain and snow before fog", () => {
  expect(outside(w({ cloud: 0.98, code: 3, visibility: 340 }))).toBe("foggy");
  expect(outside(w({ cloud: 0.1, code: 45 }))).toBe("foggy");
  expect(outside(w({ cloud: 0.98, visibility: 340, rain: 1 }))).toBe("rain");
  expect(outside(w({ cloud: 0.98, visibility: 20000 }))).toBe("cloudy");
  expect(outside(w({ cloud: 0.1 }))).toBe("clear");
  expect(outside(w({ cloud: 0.4 }))).toBe("some clouds");
});

test("weather that is not known hides nothing", () => {
  expect([covered(null), foggy(null)]).toEqual([false, false]);
  expect([covered(w({ cloud: 0.98 })), covered(w({ cloud: 0.7 }))]).toEqual([true, false]);
});
