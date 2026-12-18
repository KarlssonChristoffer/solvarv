import { DAY, dayStart, type DayNumber } from "../src/index";

/** Made-up commits for a year: the same every time, with busy spells, lunches and late nights. */
export function sample(last: DayNumber, timeZone: string): number[] {
  let seed = 1759;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const bell = (middle: number, spread: number) => middle + spread * (random() + random() + random() - 1.5);
  const times: number[] = [];
  for (let i = 0; i < 365; i++) {
    const day = last - 364 + i;
    const weekday = (day + 3) % 7;
    const spell = 0.5 + 0.5 * Math.sin(i / 17) * Math.sin(i / 41 + 1);
    const month = new Date(day * DAY).getUTCMonth();
    const away = month === 6 ? 0.15 : 1; // July is holiday in Sweden
    const start = dayStart(day, timeZone);
    const add = (n: number, middle: number, spread: number) => {
      for (let k = 0; k < n; k++) times.push(start + bell(middle, spread) * 3_600_000);
    };
    const busy = (weekday < 5 ? 11 : 3) * spell * away * (0.4 + random());
    add(busy * 0.45, 10, 2.4);
    add(busy * 0.55, 15, 2.8);
    if (random() < 0.5) add(9 * spell * away, 21, 2.6);
    if (random() < 0.1 * spell * away) add(8, 24.8, 2.2);
  }
  return times.sort((a, b) => a - b);
}
