import { expect, test } from "vitest";
import { SKERRIES } from "../src/scene-day";
import { BENT_PINES, ISLES_AT, ISLES_REACH, ISLETS, RESTING } from "../src/scene-islets";
import { HORIZON, parseDay, solarDay, sunDay, type Place } from "../src/sun";

// The rock is worked out by the shader's own lines, turned into JavaScript, so that these fail when the picture changes.
const SHORE = 0.36, CEILING = 0.93, ROUND = 6.4, LIMIT = 0.018, HEAD_UP = 0.065;
const code = (name: string) => {
  const from = SKERRIES.search(new RegExp(`^float ${name}\\(`, "m"));
  expect(from, name).toBeGreaterThan(-1);
  const text = SKERRIES.slice(from, SKERRIES.indexOf("\n}", from) + 2).replace(/\/\/.*/g, "");
  return text.replace(/^float (\w+)\(([^)]*)\)/, (_, n: string, a: string) => `function ${n}(${a.replace(/\b(float|vec4) /g, "")})`)
    .replace(/\bfloat (?=\w)/g, "let ").replace(/\.(x|y|z|w)\b/g, (_, c: string) => `[${"xyzw".indexOf(c)}]`);
};
const rock = new Function("i", "u", `
  const abs = Math.abs, max = Math.max, min = Math.min, pow = Math.pow, fract = (x) => x - Math.floor(x);
  const mix = (a, b, t) => a + (b - a) * t, step = (e, x) => x < e ? 0 : 1;
  const hash = (x, y) => { let a = fract(x * 123.34), b = fract(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); return fract((a + d) * (b + d)); };
  const one = (x) => { const i = Math.floor(x), f = x - i; return mix(hash(i, 7), hash(i + 1, 7), f * f * (3 - 2 * f)); };
  const ISLET = ${JSON.stringify(ISLETS.map((o) => [o.turn, o.deep, o.half, o.tall]))}, KIND = ${JSON.stringify(ISLETS.map((o) => [o.seed, o.skew, 0, 0]))};
  ${code("hump")}
  let most = 0;
  for (let n = 0; n < 3; n++) most = max(most, hump(u, n, KIND[i]));
  return most * ISLET[i][3];`) as (i: number, u: number) => number;
const LINE = Array.from({ length: 401 }, (_, n) => n / 200 - 1);
/** How high over the horizon the rock stands that way, with the head as far down as it goes: then it stands highest. */
const over = (turn: number) => Math.max(0, ...ISLETS.map((o, i) => { const u = ((turn - o.turn) * ROUND) / o.half; return Math.abs(u) > 1 ? 0 : rock(i, u) - o.deep * (1 - HEAD_UP); }));

const STOCKHOLM: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, KIRUNA: Place = { lat: 67.85, lon: 20.22, timeZone: "Europe/Stockholm" };
function sunAt(day: string, p: Place, after: number) {
  const { declination: dec } = solarDay(parseDay(day), p), h = (after / 1440) * 2 * Math.PI, lat = (p.lat * Math.PI) / 180;
  const a = (Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)) * 180) / Math.PI;
  const k = Math.min(1, Math.max(0, (a + 0.833) / 1.833)), top = 90 - Math.max(0, p.lat - 23.44);
  return {
    a, t: (0.5 + Math.atan2(Math.sin(h), Math.sin(lat) * Math.cos(h) - Math.cos(lat) * Math.tan(dec)) / (2 * Math.PI) + 1) % 1,
    // As light() has it, over the horizon.
    y: ((a + 0.833) / top) * (CEILING - SHORE) - 0.014 * (1 - k * k * (3 - 2 * k)),
  };
}
/** The sun as it is drawn low down: how far from its middle to its edge, across and up. */
const WIDE = 0.034, HIGH = 0.034 / 1.22;

test("the rock stands no higher over the horizon than the far hills may", () => {
  ISLETS.forEach((o, i) => {
    const tall = Math.max(...LINE.map((u) => rock(i, u)));
    expect(tall - o.deep * (1 - HEAD_UP), `islet ${i}`).toBeLessThanOrEqual(LIMIT);
    // It reaches what it is said to be, or the numbers would say nothing about the picture.
    expect(tall, `islet ${i}`).toBeGreaterThan(o.tall * 0.8);
    // And it is out of the water: seen from here, over the horizon or in front of it.
    expect(rock(i, -1)).toBeCloseTo(0, 5);
    expect(rock(i, 1)).toBeCloseTo(0, 5);
  });
});

test("the lake is open round due south, with islets on both sides of it that are not placed evenly", () => {
  const reach = [...ISLETS.map((o) => [o.turn - o.half / ROUND, o.turn + o.half / ROUND]), ...BENT_PINES.map((p) => { const o = ISLETS[p.on]!, at = o.turn + (p.at * o.half) / ROUND, r = (0.35 * p.tall) / ROUND; return [at - r, at + r]; })];
  const left = Math.max(...reach.filter(([a]) => a! < 0.5).map(([, b]) => b!)), right = Math.min(...reach.filter(([, b]) => b! > 0.5).map(([a]) => a!));
  expect((0.5 - left) * 360).toBeGreaterThan(8);
  expect((right - 0.5) * 360).toBeGreaterThan(8);
  const sides = [ISLETS.filter((o) => o.turn < 0.5), ISLETS.filter((o) => o.turn > 0.5)];
  for (const side of sides) expect(side.length).toBeGreaterThan(1);
  for (const o of sides[0]!) for (const q of sides[1]!) expect(Math.abs(0.5 - o.turn - (q.turn - 0.5)) + Math.abs(o.deep - q.deep) * 3, "a mirror image of another").toBeGreaterThan(0.004);
});

test("they stand in the south only, away from the open sunsets in the east and the west", () => {
  for (const o of ISLETS) {
    expect((o.turn - o.half / ROUND) * 360).toBeGreaterThan(130);
    expect((o.turn + o.half / ROUND) * 360).toBeLessThan(245);
  }
});

test("the islets give the lake depth: near ones larger, and in clear steps out to the farthest", () => {
  // A few in a forest lake, and not an archipelago.
  expect(ISLETS.length).toBeLessThanOrEqual(7);
  const largest = ISLETS.reduce((o, q) => (q.half > o.half ? q : o)), far = ISLETS.slice(0, 2);
  expect(largest.deep).toBeGreaterThan(1.6 * far[0]!.deep);
  expect(largest.half).toBeGreaterThan(2 * Math.max(...far.map((o) => o.half)));
  // Each is drawn after those behind it.
  ISLETS.forEach((o, i) => { if (i) { expect(o.deep).toBeGreaterThanOrEqual(ISLETS[i - 1]!.deep); expect(o.haze).toBeLessThanOrEqual(ISLETS[i - 1]!.haze); } });
  // The picture is only worked out where they are, so all of them must be in there, with their pines.
  for (const o of ISLETS) expect(Math.abs(o.turn - ISLES_AT) + (o.half * 1.1 + 0.01) / ROUND).toBeLessThan(ISLES_REACH);
});

test("no two islets are alike", () => {
  const shapes = ISLETS.map((_, i) => LINE.map((u) => rock(i, u) / ISLETS[i]!.tall));
  shapes.forEach((s, i) => shapes.slice(0, i).forEach((r, j) => {
    const same = Math.max(...s.map((v, n) => Math.abs(v - r[n]!))), turned = Math.max(...s.map((v, n) => Math.abs(v - r[r.length - 1 - n]!)));
    expect(Math.min(same, turned), `${i} and ${j}`).toBeGreaterThan(0.08);
  }));
});

test("the rock never hides the low sun of winter: a clear piece of it shows over the rock as long as it is up", () => {
  for (const [day, p] of [["2026-11-25", KIRUNA], ["2026-11-30", KIRUNA], ["2027-01-12", KIRUNA], ["2027-01-16", KIRUNA], ["2026-12-22", STOCKHOLM]] as const) {
    let seen = 0;
    for (let after = -300; after <= 300; after += 1) {
      const { a, t, y } = sunAt(day, p, after);
      // The last half degree it is going down, behind the hills as much as behind the rock.
      if (a < HORIZON + 0.5) continue;
      seen++;
      const most = Math.max(...[-0.6, -0.3, 0, 0.3, 0.6].map((k) => over(t + (k * WIDE) / ROUND)));
      expect(y + HIGH - most, `${day}, ${after} minutes from noon`).toBeGreaterThan(0.01);
    }
    expect(seen, day).toBeGreaterThan(10);
  }
});

test("in Stockholm on 22 December the last of the sun is seen until a few minutes from the written sunset", () => {
  const day = "2026-12-22", { noon } = solarDay(parseDay(day), STOCKHOLM), { sunrise, sunset } = sunDay(parseDay(day), STOCKHOLM);
  for (const [from, to] of [[noon, sunset!], [noon, sunrise!]] as const) {
    const way = Math.sign(to - from);
    let gone = NaN;
    for (let m = from; Math.abs(m - from) < 300 && Number.isNaN(gone); m += way * 0.5) {
      const { t, y } = sunAt(day, STOCKHOLM, m - noon);
      if (y + HIGH < over(t)) gone = m;
    }
    if (!Number.isNaN(gone)) expect((to - gone) * way).toBeLessThanOrEqual(6);
  }
});

test("the pines are thin enough that the sun is seen past them", () => {
  // Their crowns, as wide as the painted pine is at its widest. No more than half of the sun's width is behind them.
  const crowns = BENT_PINES.map((p) => { const o = ISLETS[p.on]!; return { x: o.turn * ROUND + p.at * o.half, half: 0.22 * p.tall }; });
  for (let x = 0.36 * ROUND; x < 0.7 * ROUND; x += 0.002) {
    let behind = 0;
    for (let k = -50; k <= 50; k++) if (crowns.some((c) => Math.abs(x + (k / 50) * WIDE - c.x) < c.half)) behind++;
    expect(behind / 101, `${((x / ROUND) * 360).toFixed(1)} degrees`).toBeLessThan(0.62);
  }
  for (const p of BENT_PINES) expect(ISLETS[p.on]!.tall).toBeGreaterThan(0.015);
});

test("the birds sit on the rock", () => {
  for (const b of RESTING) expect(rock(b.on, b.at) / ISLETS[b.on]!.tall, JSON.stringify(b)).toBeGreaterThan(0.2);
});
