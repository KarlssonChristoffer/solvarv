import { beforeAll, expect, test } from "vitest";
import { COLUMNS, cover, crests, FALLS, GOES_ON, LOW, Peaks, STRIPS, lowestSun, peaksAt } from "../src/peaks";
import { sunHigh } from "../src/light";
import { sunUpAt } from "../src/tilt";
import { FAR, LANDSCAPE, WOOD } from "../src/scene-day";
import { HORIZON, parseDay, solarDay, sunDay, type Place } from "../src/sun";

// The hills are worked out here by the shader's own lines, turned into JavaScript: with numbers copied into a test,
// the test would go on passing after the picture had changed.
const ROUND = 6.4, SHORE = 0.36, TREES = 1;
/** How high over the horizon the sun is in the picture. */
const upOf = (a: number) => sunUpAt(a) - SHORE;
const js = (glsl: string) => glsl.replace(/\/\/.*/g, "").replace(/\bfloat\(/g, "(").replace(/\b(float|int|bool|vec[234]) (?=\w)/g, "let ").replace(/\.x\b/g, "[0]").replace(/\.y\b/g, "[1]").replace(/\.z\b/g, "[2]").replace(/\.w\b/g, "[3]").replace(/\bvec[234]\(/g, "V(");
function body(name: string) {
  const from = FAR.search(new RegExp(`^(float|vec2|vec3|vec4) ${name}\\(`, "m"));
  expect(from, name).toBeGreaterThan(-1);
  const open = FAR.indexOf("{", from), names = [...FAR.slice(from, open).matchAll(/float (\w+)[,)]/g)].map((m) => m[1]);
  let deep = 0, end = open;
  do { deep += FAR[end] === "{" ? 1 : FAR[end] === "}" ? -1 : 0; end++; } while (deep);
  return `function ${name}(${names.join(",")}) ${js(FAR.slice(open, end))}`;
}
const line = (start: string) => {
  const at = FAR.indexOf(start);
  expect(at, start).toBeGreaterThan(-1);
  return js(FAR.slice(at, FAR.indexOf(";", at) + 1));
};
const MATHS = `
  const f32 = Math.fround, fract = (x) => x - Math.floor(x), floor = Math.floor, abs = Math.abs, sqrt = Math.sqrt, pow = Math.pow, max = Math.max, min = Math.min;
  const mod = (a, b) => a - b * Math.floor(a / b), mix = (a, b, t) => a + (b - a) * t, step = (e, x) => x < e ? 0 : 1, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const degrees = (x) => x * 180 / Math.PI, asin = Math.asin;
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const SPAN = ${ROUND} / 1.15, uPeak = [1, 1, 1, 1], SHORE = ${SHORE}, uYear = [0, 0, 0, 0], uLand = [0, ${TREES}, 0, 0], broad = 0.24;
  let foot_ = 0, bay_ = 0, wet_ = 0, fore_ = false; const TAU = 2 * Math.PI, sin = Math.sin; const V = (...v) => v, ISLE_A = 0.83, ISLE_B = 0.14;
  function hash(p) { let x = f32(fract(f32(p[0] * 123.34))), y = f32(fract(f32(p[1] * 456.21))); const d = f32(x * (x + 45.32) + y * (y + 45.32)); x = f32(x + d); y = f32(y + d); return fract(f32(x * y)); }
`;
// Every function but the ridges' own is left as it is. That one ends in a vector times a number, which is taken apart.
const ridges = () => body("ridges").replace(/return V\((.*?)\) \* (mix\(1\.0, smoothstep.*);/, "return [$1].map((h) => h * $2);");
const parts = ["steps_", "oneR", "hillR", "outR", "awayR", "nearR", "bayR", "pointR", "groundR", "rowOf_", "standR", "northR", "planted"].map(body).join("\n");
const tallest = new Function("t", `${MATHS}${parts}\n${ridges()}
  ${line("vec3 hills = ")} ${line("float h0 = ")} ${line("float h1 = ")}
  return { hills: Math.max(h0, h1, h2), plain: Math.max(...hills), shore: groundR(t), water: bayR(t) + (nearR(t) > 0 ? pointR(t) : 0) };`) as (t: number) => { hills: number; plain: number; shore: number; water: number };

const STEPS = 6400;
const round = Array.from({ length: STEPS }, (_, i) => tallest(i / STEPS));
const STOCKHOLM: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, KIRUNA: Place = { lat: 67.85, lon: 20.22, timeZone: "Europe/Stockholm" };

/** How much of the sun the hills hide at a height, by the shader's lines, and which way it stands at a minute. */
const sunkBy = (() => {
  const how = /sunk = (.*);/.exec(FAR)![1]!, hidden = /hidden = max\((smoothstep\(.*?\)), shut_\);/.exec(FAR)![1]!;
  return new Function("a", "t", "uLat", "sunHigh", `${MATHS}${parts}\n${ridges()}
    const DEGREE = ${ROUND} / 360, heightOf = ${/float heightOf\(float a\) \{ return (.*?); \}/.exec(LANDSCAPE)![1]!.replace(/^/, "(a) => ")};
    let ts = t, there = ridges(t), sun = [0, sunHigh(a)], sunk = ${js(how)};
    return { sunk, hidden: ${js(hidden)} };`) as (a: number, t: number, lat: number[], high: (a: number) => number) => { sunk: number; hidden: number };
})();
const sunk = (a: number, t: number, lat: number[]) => sunkBy(a, t, lat, sunHigh);
const lat = (p: Place) => [Math.sin((p.lat * Math.PI) / 180), Math.cos((p.lat * Math.PI) / 180)];
/** The top of the high ground in each column of a strip, as it was worked out, up from the horizon. */
const peaks = new Peaks();
beforeAll(() => { peaks.advance(); }, 60000);
function crest(strip: number, column: number): number {
  const s = STRIPS[strip]!, from = STRIPS.slice(0, strip).reduce((n, k) => n + k.rows, 0);
  let row = s.rows - 1;
  while (row >= 0 && peaks.pixels[((from + row) * COLUMNS + column) * 4 + 3]! < 64) row--;
  return ((row + 1) / s.rows) * s.up;
}
/** How high the mountains stand at a latitude, so many degrees from due north, 0 to 360: `peaksAt` on what is worked out. */
function mountains(degrees: number, latitude: number): number {
  const [wall, left, south, right, east] = peaksAt(latitude), step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const [i, s] of STRIPS.entries()) {
    const x = ((((degrees / 360 - s.turn + 1.5) % 1) + 1) % 1 - 0.5) * ROUND, column = Math.floor((x / s.half + 1) / 2 * COLUMNS);
    if (Math.abs(x) >= s.half) continue;
    const top = crest(i, column);
    if (i === 2) return top * east;
    return i === 0 ? top * (x > 0 ? wall + (right - wall) * step(GOES_ON[0], GOES_ON[1], x) : left) : Math.min(top, LOW) + Math.max(0, top - LOW) * south;
  }
  return 0;
}
const HALF_SUN = 0.034 / 1.22;
/** The sun's height and the way to it, 0 to 1 round from north, so many minutes after its highest. */
function sunAt(day: string, p: Place, after: number) {
  const { declination } = solarDay(parseDay(day), p), h = (after / 1440) * 2 * Math.PI, lat = (p.lat * Math.PI) / 180, dec = declination;
  const a = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h));
  return { a: (a * 180) / Math.PI, t: (0.5 + Math.atan2(Math.sin(h), Math.sin(lat) * Math.cos(h) - Math.cos(lat) * Math.tan(dec)) / (2 * Math.PI) + 1) % 1 };
}

test("the far hills are low all the way round, with their trees, so the sun and the moon set behind the lake and not in the sky", () => {
  const most = Math.max(...round.map((r) => r.hills)), at = round.findIndex((r) => r.hills === most) / STEPS;
  expect(most, `tallest at ${at.toFixed(3)} of the way round`).toBeLessThanOrEqual(0.018);
  // They are hills still, and not a ruled line.
  const plain = round.map((r) => r.plain);
  expect(Math.max(...plain) - Math.min(...plain)).toBeGreaterThan(0.005);
});

test("the near shore is solid only low down, and lies between the horizon and the islets", () => {
  expect(Math.max(...round.map((r) => r.shore))).toBeLessThan(0.018);
  const water = round.map((r) => r.water);
  // In the south the lake goes on, and there it is out at the horizon.
  const round_ = water.filter((_, i) => Math.abs(i / STEPS - 0.5014) > 11 / 360);
  expect(Math.min(...round_)).toBeGreaterThan(0.008);
  for (let i = 0; i < STEPS; i++) if (Math.abs(i / STEPS - 0.5014) < 5 / 360) expect(water[i]).toBeLessThan(0.0015);
  expect(Math.max(...water)).toBeLessThan(0.03);
  // Points and bays, and not one even edge.
  expect(Math.max(...water) - Math.min(...water)).toBeGreaterThan(0.012);
});

const places = new Function("row", `${MATHS}${parts} const many = rowOf_(row); return Array.from({ length: many }, (_, n) => [(n + 0.5 + planted(row, n)[0]) * ${ROUND} / many, ...planted(row, n).slice(1)]);`) as (row: number) => number[][];
const wood = [0, 1, 2].flatMap((row) => places(row)).filter((tree) => tree[1]! > 0.003);

test("a tree on the far shore stands wholly on the point or wholly in the bay behind, and is not cut in half where the shore goes from one to the other", () => {
  // What a tree is drawn like is asked for again in every column it covers, with the waterline as it is in that column.
  const how = js(/mix\(one_\.rgb, haze \* one_\.a, (\(.*?\)) \+ /.exec(WOOD)![1]!);
  const hazeOf = new Function("row", "n", "t", `${MATHS}${parts} bay_ = bayR(t); wet_ = bay_ + pointR(t) * ${js(/wet_ = bay_ \+ pointR\(t\) \* (.*);/.exec(FAR)![1]!).replace("near_", "nearR(t)")}; planted(row, n); return ${how};`) as (row: number, n: number, t: number) => number;
  const many = places(2).length;
  for (let n = 0; n < many; n++) {
    const seen = [-1, -0.5, 0, 0.5, 1].map((k) => hazeOf(2, n, (n + 0.5 + k) / many));
    expect(Math.max(...seen) - Math.min(...seen), `tree ${n}`).toBeLessThan(0.01);
  }
});

test("the trees on the far shore are of uneven height, and none is taller than it may be", () => {
  const tall = wood.map((tree) => tree[1]!).sort((a, b) => a - b);
  expect(wood.length).toBeGreaterThan(300);
  expect(tall.at(-1)).toBeLessThanOrEqual(0.042);
  expect(tall[Math.floor(0.9 * tall.length)]! - tall[Math.floor(0.3 * tall.length)]!).toBeGreaterThan(0.007);
  for (const kind of [0, 1, 2, 3]) expect(wood.some((tree) => tree[2] === kind)).toBe(true);
});

test("some of the low sun is seen between the trees, whichever way it stands", () => {
  // The outline of each kind, in parts of its height: how wide half of it is so far up.
  const half = (kind: number, s: number, own: number) => kind === 0 ? (0.198 / (0.85 - 0.35 * own)) * (1 - s) : kind === 1 ? (s > 0.55 ? 0.22 : 0.012) : kind === 2 ? (0.27 / (1 - 0.25 * own)) * Math.sqrt(Math.max(0, 1 - ((s - 0.6) / 0.42) ** 2)) : (0.22 / (1 - 0.25 * own)) * (1 - s) + 0.02;
  const shut: number[] = [];
  for (let i = 0; i < 360; i++) for (const sun of [0.006, 0.014, 0.022]) {
    const x0 = (i / 360) * ROUND, near = wood.map((tree) => [((tree[0]! - x0 + 1.5 * ROUND) % ROUND) - ROUND / 2, ...tree.slice(1)]).filter((tree) => Math.abs(tree[0]!) < 0.06);
    let seen = 0, all = 0;
    for (let x = -0.034; x <= 0.034; x += 0.002) for (let y = -0.028; y <= 0.028; y += 0.002) {
      if ((x / 0.034) ** 2 + (y / 0.028) ** 2 > 1 || sun + y < 0.0125) continue;
      all++;
      if (!near.some(([at, top, kind, w]) => sun + y < top! && Math.abs(x - at!) < half(kind!, (sun + y + 0.01) / (top! + 0.01), (w! * 2) % 1) * (top! + 0.01))) seen++;
    }
    if (seen / all < 0.15) shut.push(i);
  }
  expect(shut, "degrees from north where the wood is shut").toEqual([]);
});

// Which ways are free of the sun: from the smallest azimuth it rises at, at midsummer, to due north, on both sides. Up to 61 north
// the wall and the range to the left of it stand inside that. North of there the summer sun comes round so far that a grand wall
// can't keep clear of it, and that is chosen: the sun goes behind it for a while after midnight.
const risesAt = (latitude: number) => { for (let d = 0; d < 90; d += 0.1) if (lowestSunOfSummer(latitude, d) > HORIZON) return d; return 90; };
/** How high the midsummer sun stands when it is that way, in degrees from north. */
const lowestSunOfSummer = (latitude: number, d: number) => lowestSun(latitude, d);

test("no high ground stands where the sun rises or sets, from 55 north to 61", () => {
  for (const latitude of [55, 57, 59.33, 60, 61]) {
    const free = risesAt(latitude);
    expect(free, `${latitude}`).toBeGreaterThan(30);
    for (let d = free; d <= 360 - free; d += 0.25) {
      const h = mountains(d, latitude);
      if (h <= 0.0185) continue;
      // What stands higher there than the hills do is under the path of the sun on every day of the year.
      const sun = upOf(lowestSun(latitude, d > 180 ? 360 - d : d)) - HALF_SUN;
      expect(sun - h, `${latitude} north, ${d.toFixed(1)} degrees from north, ${h.toFixed(3)} high`).toBeGreaterThan(0);
    }
  }
});

test("no summit is cut off flat by the top of the picture it is worked out in", () => {
  for (const [i, s] of STRIPS.entries()) {
    const top = Math.max(...Array.from({ length: COLUMNS }, (_, column) => crest(i, column)));
    expect(top, `strip ${i}`).toBeLessThan(s.up - 1.5 * s.up / s.rows);
  }
});

test("the south is low enough for the winter sun at every latitude, and has one mountain where there is room for it", () => {
  for (const latitude of [45, 55, 57, 58.4, 59.33, 60, 61, 62, 63, 64, 65, 66, 67.85, 70]) for (let d = 160; d < 210; d += 0.25) {
    const h = mountains(d, latitude);
    if (h > 0.0185) expect(upOf(lowestSun(latitude, 360 - d > 180 ? d : 360 - d)) - HALF_SUN - h, `${latitude} north, ${d} from north`).toBeGreaterThan(0);
  }
  const at = (d: number) => mountains(d, STOCKHOLM.lat), all = Array.from({ length: 200 }, (_, i) => 165 + i / 5), peak = all.reduce((a, b) => (at(b) > at(a) ? b : a));
  expect(at(peak)).toBeGreaterThan(0.048);
  // Where the winter sun stands higher it is nearly twice that, and it is there in one size all year.
  expect(mountains(peak, 55)).toBeGreaterThan(0.08);
  expect(peak).toBeGreaterThan(186);
  expect(peak).toBeLessThan(196);
  for (let d = 168; d <= 183; d += 0.5) expect(at(d)).toBeLessThan(0.0185);
});

test("in the opening to the south there are ridges behind each other that can be counted, each further off, over the whole of it", () => {
  const from = STRIPS[0]!.rows, s = STRIPS[1]!;
  const counts = Array.from({ length: 13 }, (_, i) => {
    const x = (((175 + i) / 360 - s.turn) * ROUND / s.half + 1) / 2, column = Math.floor(x * COLUMNS);
    // A new ridge is where, going up, what was fading into the mist is clear again and then fades: count the crests against it.
    const near = Array.from({ length: s.rows }, (_, row) => peaks.pixels[((from + row) * COLUMNS + column) * 4 + 3]!).filter((a) => a >= 128);
    let ridges = 1;
    for (let k = 1; k < near.length; k++) if (near[k]! < near[k - 1]! - 6) ridges++;
    return ridges;
  });
  expect(Math.min(...counts), counts.join(" ")).toBeGreaterThanOrEqual(2);
  expect(counts.filter((n) => n >= 3).length, counts.join(" ")).toBeGreaterThanOrEqual(8);
});

test("the wall in the north is tall, stands to the right, and leaves the valley due north open", () => {
  const right = Math.max(...Array.from({ length: 330 }, (_, i) => mountains(i / 10, STOCKHOLM.lat))), left = Math.max(...Array.from({ length: 330 }, (_, i) => mountains(360 - (i + 1) / 10, STOCKHOLM.lat)));
  expect(right).toBeGreaterThan(0.22);
  expect(left).toBeGreaterThan(0.05);
  expect(left).toBeLessThan(0.5 * right);
  for (const latitude of [STOCKHOLM.lat, KIRUNA.lat]) for (let d = -2.5; d <= 2.5; d += 0.25) expect(mountains((d + 360) % 360, latitude), `${d}`).toBeLessThan(0.02);
  // The waterfall comes over an edge that is there, with the mountain higher behind it.
  const falls = (FALLS.x / ROUND) * 360;
  expect(mountains(falls, STOCKHOLM.lat)).toBeGreaterThanOrEqual(FALLS.top - 0.006);
});

test("in Kiruna the midsummer sun comes down in the north-west and stands free due north, and goes behind the wall only after that", () => {
  const behind: number[] = [];
  for (let after = 480; after <= 960; after += 1) {
    const { a, t } = sunAt("2026-06-20", KIRUNA, after), from = t * 360;
    if (upOf(a) < mountains(from, KIRUNA.lat)) behind.push(after - 720);
  }
  // Minutes after the sun is lowest.
  expect(Math.min(...behind)).toBeGreaterThan(15);
  expect(Math.max(...behind)).toBeLessThan(160);
});

let skyline: Float32Array[] | undefined;
/** What the wall leaves of the midsummer sun so many minutes after it is lowest. */
function passing(p: Place, after: number) {
  const { a, t } = sunAt("2026-06-20", p, 720 + after), up = upOf(a) - 0.014 * (1 - Math.min(1, Math.max(0, (a + 0.833) / 1.833)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (a + 0.833) / 1.833))));
  return { ...cover((skyline ??= crests(peaks.pixels)), peaksAt(p.lat), t, up, 0.034, HALF_SUN), a };
}

test("the sun goes in behind the wall as its disc does and comes out the same way: never early, and gone only with the last of it", () => {
  // At 65 and 63.8 north it rises behind the wall, and only comes out.
  for (const [latitude, goesIn] of [[KIRUNA.lat, true], [65, false], [63.8, false]] as const) {
    const film = Array.from({ length: 1000 }, (_, i) => passing({ ...KIRUNA, lat: latitude }, i / 5)).filter((s) => s.a > HORIZON);
    const gone = film.findIndex((s) => s.part > 0.999), out = film.findIndex((s, i) => i > gone && s.part < 0.999), free = film.findIndex((s, i) => i > out && s.part < 0.001);
    const ways = [film.slice(out, free).reverse()];
    if (goesIn) ways.push(film.slice(film.findIndex((s) => s.part > 0.001), gone));
    for (const way of ways) {
      // It moves its own width, 0.068 picture heights, in about 15 minutes, and the wall leans over it.
      expect(way.length / 5, `${latitude}`).toBeGreaterThan(9);
      expect(way.length / 5, `${latitude}`).toBeLessThan(40);
      for (let i = 1; i < way.length; i++) {
        expect(way[i]!.part - way[i - 1]!.part, `${latitude}, step ${i}`).toBeGreaterThan(-0.004);
        expect(way[i]!.part - way[i - 1]!.part, `${latitude}, step ${i}`).toBeLessThan(0.04);
      }
    }
    // What is left is on the open side, inside the disc: to the left as it goes in, to the right as it comes out.
    if (goesIn) expect(film.find((s) => s.part > 0.8)!.x).toBeLessThan(-0.01);
    expect(film.slice(out).find((s) => s.part < 0.9)!.x).toBeGreaterThan(0.01);
    expect(Math.max(...film.map((s) => (s.x / 0.034) ** 2 + (s.y / HALF_SUN) ** 2))).toBeLessThan(1);
  }
});

test("the shader dims the sun by what is really covered, and never the disc itself", () => {
  // It once asked a blurred copy of the mountains at the middle of the sun, which was nearly full when half of the disc was in the open.
  expect(FAR).not.toContain("shutBy");
  expect(FAR).toContain("shut_ = uShut.x");
});

test("where the noon sun stands in the north, the mountains are under it", () => {
  for (const latitude of [-20, -33.87, -41, -45, -54.8]) for (let d = -33; d <= 33; d += 0.5) {
    const h = mountains((d + 360) % 360, latitude);
    if (h > 0.0185) expect(upOf(lowestSun(latitude, Math.abs(d))) - h, `${latitude}, ${d} from north`).toBeGreaterThan(0);
  }
});

test("the midnight sun in Kiruna is never hidden by the hills", () => {
  for (let after = 0; after < 1440; after += 5) {
    const { a, t } = sunAt("2026-06-20", KIRUNA, after);
    expect(a).toBeGreaterThan(HORIZON);
    expect(sunk(a, t, lat(KIRUNA)).hidden, `${after} minutes after noon, ${a.toFixed(2)} degrees up`).toBe(0);
  }
});

test("in Stockholm the last of the sun goes behind the hills within a few minutes of the written sunset", () => {
  for (const day of ["2026-06-21", "2026-09-22", "2026-12-22"]) {
    const { noon } = solarDay(parseDay(day), STOCKHOLM), set = sunDay(parseDay(day), STOCKHOLM).sunset!;
    // The disc is flattened low down: from its middle to its upper edge is 0.034 / 1.22 of the picture's height.
    let gone = NaN;
    for (let m = noon + 60; m < noon + 700 && Number.isNaN(gone); m += 0.5) {
      const { a, t } = sunAt(day, STOCKHOLM, m - noon);
      if (sunk(a, t, lat(STOCKHOLM)).sunk >= 0.034 / 1.22) gone = m;
    }
    expect(Math.abs(gone - set), `${day}: gone ${(gone - set).toFixed(1)} minutes after`).toBeLessThanOrEqual(6);
  }
});

test("the low land in the south lets go of the sun a little at a time where it ends", () => {
  const lines = (skyline ??= crests(peaks.pixels));
  for (const latitude of [KIRUNA.lat, 65, 63.8]) for (const up of [-0.004, 0, 0.004]) {
    let last = cover(lines, peaksAt(latitude), 0.44, up, 0.034, HALF_SUN).part;
    for (let t = 0.44; t < 0.6; t += 0.0002) {
      const { part } = cover(lines, peaksAt(latitude), t, up, 0.034, HALF_SUN);
      expect(Math.abs(part - last), `${latitude} north, ${t.toFixed(4)} round, ${up} up`).toBeLessThan(0.1);
      last = part;
    }
  }
});

test("the fjäll in the east stands in the far north only, with a high summit to the left, a lower range to the right, and a valley between them that the sun comes up in at the equinox", () => {
  const at = (d: number) => mountains(d, KIRUNA.lat), most = (from: number, to: number) => Math.max(...Array.from({ length: (to - from) * 4 }, (_, i) => at(from + i / 4)));
  expect(most(60, 84)).toBeGreaterThan(0.28);
  expect(most(94, 108)).toBeGreaterThan(0.13);
  expect(most(94, 108)).toBeLessThan(0.65 * most(60, 84));
  expect(Math.min(...Array.from({ length: 40 }, (_, i) => at(86 + i / 4)))).toBeLessThan(0.035);
  // Morning by morning through the year the sun is behind them for a while, and never all the morning.
  const lines = (skyline ??= crests(peaks.pixels));
  let seen = 0;
  for (const day of ["2026-03-21", "2026-04-20", "2026-06-20", "2026-08-20", "2026-09-22"]) {
    let hid = 0, first = NaN;
    for (let m = -720; m < 0; m += 2) {
      const { a, t } = sunAt(day, KIRUNA, m);
      if (a < HORIZON || t < 0.105 || t > 0.33) continue;
      const { part } = cover(lines, peaksAt(KIRUNA.lat), t, upOf(a), 0.034, HALF_SUN);
      if (part > 0.9) hid += 2; else if (part < 0.5 && Number.isNaN(first)) first = m;
    }
    expect(hid, day).toBeLessThan(210);
    if (hid > 0) seen++;
  }
  expect(seen).toBeGreaterThan(2);
  const valley = sunAt("2026-09-22", KIRUNA, 0) && Array.from({ length: 200 }, (_, i) => sunAt("2026-09-22", KIRUNA, -420 + i)).find((s) => s.a > 0.5)!;
  expect(cover(lines, peaksAt(KIRUNA.lat), valley.t, upOf(valley.a), 0.034, HALF_SUN).part).toBeLessThan(0.5);
});

test("each strip of the mountains is read to a little under its top, where nothing stands, so the foot of the next one does not show as a line in the sky", () => {
  const tops = [...FAR.matchAll(/v > (0\.9\d|1\.0)\b/g)].map((m) => Number(m[1]));
  expect(tops.length).toBe(STRIPS.length);
  for (const [i, s] of STRIPS.entries()) {
    expect(tops[i === 0 ? 0 : i === 1 ? 2 : 1]!).toBeLessThan(0.99);
    expect(Math.max(...Array.from({ length: COLUMNS }, (_, column) => crest(i, column))) / s.up - 1 / s.rows, `strip ${i}`).toBeLessThan(tops[i === 0 ? 0 : i === 1 ? 2 : 1]!);
  }
});
