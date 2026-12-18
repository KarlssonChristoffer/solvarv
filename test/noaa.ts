// The sun as NOAA's solar calculator works it out (Meeus, "Astronomical Algorithms", chapter 25),
// written from the published equations and sharing nothing with src/sun.ts, so that one can check the other.
const RAD = Math.PI / 180;
const DAY = 86_400_000;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);

/** The sun's height in degrees, without the bend of the air. */
export function height(ms: number, lat: number, lon: number): number {
  const t = (ms / DAY + 2440587.5 - 2451545) / 36525; // Julian centuries since J2000
  const meanLong = 280.46646 + t * (36000.76983 + t * 0.0003032);
  const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre = sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + sin(2 * anomaly) * (0.019993 - 0.000101 * t) + sin(3 * anomaly) * 0.000289;
  const node = 125.04 - 1934.136 * t;
  const apparent = meanLong + centre - 0.00569 - 0.00478 * sin(node);
  const tilt = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(node);
  const declination = Math.asin(sin(tilt) * sin(apparent)) / RAD;
  const y = Math.tan((tilt / 2) * RAD) ** 2;
  const equationOfTime = (4 / RAD) * (y * sin(2 * meanLong) - 2 * eccentricity * sin(anomaly)
    + 4 * eccentricity * y * sin(anomaly) * cos(2 * meanLong) - 0.5 * y * y * sin(4 * meanLong)
    - 1.25 * eccentricity * eccentricity * sin(2 * anomaly));
  const solarTime = (((ms % DAY) + DAY) % DAY) / 60_000 + equationOfTime + 4 * lon;
  return Math.asin(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(solarTime / 4 - 180)) / RAD;
}

/** What the clock on the wall says, as [days since 1970, minutes]. */
function wall(clock: Intl.DateTimeFormat, ms: number): [number, number] {
  const [date, time] = clock.format(ms).split(" ") as [string, string];
  const [h, m, s] = time.split(":").map(Number) as [number, number, number];
  return [Date.parse(`${date}T00:00:00Z`) / DAY, h * 60 + m + s / 60];
}

/** Every sunrise and sunset whose wall clock falls on the day, and the minutes of sun. Walks minute by minute. */
export function noaa(day: number, lat: number, lon: number, timeZone: string) {
  const clock = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "medium" });
  const sunrise: number[] = [];
  const sunset: number[] = [];
  let daylight = 0;
  let first = day * DAY - 15 * 3_600_000;
  while (wall(clock, first)[0] < day) first += 15 * 60_000;
  let b = height(first, lat, lon) + 0.833;
  for (let ms = first; ms % 900_000 || wall(clock, ms)[0] === day; ms += 60_000) {
    const a = b;
    b = height(ms + 60_000, lat, lon) + 0.833;
    if (a <= 0 && b <= 0) continue;
    daylight += a > 0 && b > 0 ? 1 : Math.max(a, b) / Math.abs(a - b);
    if (a > 0 !== b > 0) (b > 0 ? sunrise : sunset).push(wall(clock, ms + (a / (a - b)) * 60_000)[1]);
  }
  return { sunrise, sunset, daylight };
}
