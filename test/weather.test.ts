import { afterEach, describe, expect, it, vi } from "vitest";
import { asWeather, cloudAt, weatherFrom, weatherNow } from "../src/live";
import { weatherWord } from "../src/theme";

afterEach(() => {
  weatherFrom();
  vi.unstubAllGlobals();
});

describe("weather", () => {
  it("fills in what is missing as a clear and dry moment", () => {
    const w = asWeather({ cloud: 3, snow: -1 })!;
    expect(w.cloud).toBe(1);
    expect(w.snow).toBe(0);
    expect(w.rain).toBe(0);
    expect(w.ahead).toEqual([]);
    expect(asWeather(null)).toBeNull();
  });

  it("reads the answer from Open-Meteo, and asks once for a place", async () => {
    const answer = {
      current: { time: 1797547500, interval: 900, temperature_2m: 3.5, cloud_cover: 88, rain: 0.2, showers: 0.1, snowfall: 0, snow_depth: 0.12, wind_speed_10m: 1.4 },
      hourly: { time: [1797544800, 1797548400], cloud_cover: [90, 50] },
    };
    const fetched = vi.fn(async (_url: string) => ({ ok: true, json: async () => answer }));
    vi.stubGlobal("fetch", fetched);
    const w = await weatherNow({ lat: 12.3456, lon: -45.6789 });
    await weatherNow({ lat: 12.3461, lon: -45.681 });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0]![0]).toContain("latitude=12.35&longitude=-45.68");
    expect(w.cloud).toBeCloseTo(0.88);
    expect(w.rain).toBeCloseTo(1.2);
    expect(w.snow).toBe(0.12);
    expect(w.at).toBe(1797547500000);
    expect(cloudAt(w, 1797546600000)).toBeCloseTo(0.7);
    expect(cloudAt(w, 1797548400000 + 1)).toBeCloseTo(0.5);
    expect(cloudAt(w, 0)).toBeCloseTo(0.88);
  });

  it("asks a source of your own instead", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    weatherFrom(async ({ lat }) => ({ cloud: lat > 60 ? 1 : 0.2, snowfall: 2 }));
    const w = await weatherNow({ lat: 67.86, lon: 20.23 });
    expect(fetched).not.toHaveBeenCalled();
    expect(w.cloud).toBe(1);
    expect(weatherWord(w)).toBe("snow");
    expect(weatherWord(asWeather({ cloud: 0.7 })!)).toBe("cloudy");
    expect(weatherWord(asWeather({ cloud: 0.7, rain: 1 })!)).toBe("rain");
    expect(weatherWord(asWeather({})!)).toBe("clear");
    await expect(weatherNow({ lat: 200, lon: 0 })).rejects.toThrow();
  });
});

describe("weather that is handed in wrong", () => {
  it("leaves out hours that are no hours", () => {
    const w = asWeather({ cloud: 0.5, ahead: [null, undefined, 5, "x", { at: "x" }, { at: 1000, cloud: 2 }] as never });
    expect(w?.ahead).toEqual([{ at: 1000, cloud: 1 }]);
  });

  it("asks a source again for a place it has not kept, however many places there were", async () => {
    let asked = 0;
    weatherFrom(async () => { asked++; return { cloud: 0.2 }; });
    for (let i = 0; i < 500; i++) await weatherNow({ lat: (i % 90) + 0.01 * Math.floor(i / 90), lon: i % 180 });
    expect(asked).toBe(500);
    // The last one is still kept, and the first has been let go.
    await weatherNow({ lat: (499 % 90) + 0.01 * Math.floor(499 / 90), lon: 499 % 180 });
    expect(asked).toBe(500);
    await weatherNow({ lat: 0, lon: 0 });
    expect(asked).toBe(501);
    weatherFrom(null);
  });
});
