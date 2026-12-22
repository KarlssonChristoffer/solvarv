import { expect, test } from "vitest";
import { FAR, LANDSCAPE } from "../src/scene-day";
import { HORIZON, parseDay, solarDay, sunDay, type Place } from "../src/sun";

// The hills are worked out here by the shader's own lines, turned into JavaScript: with numbers copied into a test,
// the test would go on passing after the picture had changed.
const ROUND = 6.4, SHORE = 0.36, CEILING = 0.93, TREES = 1;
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
  const SPAN = ${ROUND} / 1.15, uCeil = ${CEILING}, SHORE = ${SHORE}, uYear = [0, 0, 0, 0], uLand = [0, ${TREES}, 0, 0], broad = 0.24;
  let foot_ = 0, bay_ = 0, wet_ = 0; const TAU = 2 * Math.PI, sin = Math.sin; const V = (...v) => v, ISLE_A = 0.83, ISLE_B = 0.14;
  function hash(p) { let x = f32(fract(f32(p[0] * 123.34))), y = f32(fract(f32(p[1] * 456.21))); const d = f32(x * (x + 45.32) + y * (y + 45.32)); x = f32(x + d); y = f32(y + d); return fract(f32(x * y)); }
`;
// Every function but the ridges' own is left as it is. That one ends in a vector times a number, which is taken apart.
const ridges = () => body("ridges").replace(/return V\((.*)\) \* (.*);/, "return [$1].map((h) => h * $2);");
const parts = ["steps_", "oneR", "hillR", "fells", "fell", "beyond", "nearR", "bayR", "pointR", "groundR", "rowOf_", "standR", "northR", "planted"].map(body).join("\n");
const tallest = new Function("t", `${MATHS}${parts}\n${ridges()}
  ${line("vec3 hills = ")} ${line("float h0 = ")} ${line("float h1 = ")}
  return { hills: Math.max(h0, h1, h2), plain: Math.max(...hills), shore: groundR(t), water: bayR(t) + (nearR(t) > 0 ? pointR(t) : 0) };`) as (t: number) => { hills: number; plain: number; shore: number; water: number };

const STEPS = 6400;
const round = Array.from({ length: STEPS }, (_, i) => tallest(i / STEPS));
const STOCKHOLM: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, KIRUNA: Place = { lat: 67.85, lon: 20.22, timeZone: "Europe/Stockholm" };

/** How much of the sun the hills hide at a height, by the shader's lines, and which way it stands at a minute. */
const sunk = (() => {
  const place = /sun = vec2\(onScreen\(sunTurn\(uMinute\)\), (.*)\);/.exec(LANDSCAPE)![1]!;
  const how = /sunk = (.*);/.exec(FAR)![1]!, hidden = /hidden = (smoothstep\(.*\));/.exec(FAR)![1]!;
  return new Function("a", "t", "uTop", "uLat", `${MATHS}${parts}\n${ridges()}
    const heightOf = (a) => SHORE + (a + 0.833) / uTop * (uCeil - SHORE);
    let tall = fells(), ts = t, there = ridges(t), sun = [0, ${js(place)}], sunk = ${js(how)};
    return { sunk, hidden: ${js(hidden)} };`) as (a: number, t: number, top: number, lat: number[]) => { sunk: number; hidden: number };
})();
const top = (p: Place) => 90 - Math.max(0, Math.abs(p.lat) - 23.44);
const lat = (p: Place) => [Math.sin((p.lat * Math.PI) / 180), Math.cos((p.lat * Math.PI) / 180)];
/** How high the mountains in the north stand, the near ones and those behind them, so many degrees from due north. */
const mountains = (() => {
  const at = new Function("t", "uTop", "uLat", `${MATHS}${parts} let tall = fells(); return Math.max(fell(t, tall), beyond(t, tall));`) as (t: number, top: number, lat: number[]) => number;
  return (degrees: number, p: Place) => at((degrees / 360 + 1) % 1, top(p), lat(p));
})();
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
  expect(Math.min(...water)).toBeGreaterThan(0.008);
  expect(Math.max(...water)).toBeLessThan(0.03);
  // Points and bays, and not one even edge.
  expect(Math.max(...water) - Math.min(...water)).toBeGreaterThan(0.012);
});

const places = new Function("row", `${MATHS}${parts} const many = rowOf_(row); return Array.from({ length: many }, (_, n) => [(n + 0.5 + planted(row, n)[0]) * ${ROUND} / many, ...planted(row, n).slice(1)]);`) as (row: number) => number[][];
const wood = [0, 1, 2].flatMap((row) => places(row)).filter((tree) => tree[1]! > 0.003);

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

test("the mountains stand in the north only, clear of every place the sun sets in Stockholm", () => {
  for (let d = 33; d <= 327; d += 0.25) expect(mountains(d, STOCKHOLM), `${d} degrees from north`).toBeLessThan(1e-6);
  const west = Math.max(...Array.from({ length: 330 }, (_, i) => mountains(-i / 10, STOCKHOLM))), east = Math.max(...Array.from({ length: 330 }, (_, i) => mountains(i / 10, STOCKHOLM)));
  // Two peaks that are not alike, and a wide valley between them.
  expect(west).toBeGreaterThan(0.07);
  expect(west).toBeLessThanOrEqual(0.09);
  expect(east).toBeGreaterThan(0.05);
  expect(Math.abs(west - east)).toBeGreaterThan(0.01);
  for (let d = -2; d <= 2; d += 0.25) expect(mountains(d, STOCKHOLM)).toBeLessThan(0.4 * east);
  for (let d = -10; d <= 10; d += 0.25) expect(mountains(d, KIRUNA)).toBeLessThan(0.02);
});

test("the midsummer sun goes clear over the mountains wherever it reaches them", () => {
  for (const latitude of [60, 60.7, 61.5, 62.5, 63.8, 65, 65.6, 66.6, 67.85, 69.6, 71, 78]) {
    const place: Place = { ...KIRUNA, lat: latitude };
    for (let after = 480; after <= 960; after += 2) {
      const { a, t } = sunAt("2026-06-20", place, after);
      if (a < HORIZON) continue;
      const sun = ((a - HORIZON) / top(place)) * (CEILING - SHORE), from = t > 0.5 ? (t - 1) * 360 : t * 360, over = mountains(from, place);
      if (over > 0.018) expect(sun - over, `${latitude} north, ${from.toFixed(0)} degrees from north`).toBeGreaterThan(0.009);
    }
  }
});

test("the midnight sun in Kiruna is never hidden by the hills", () => {
  for (let after = 0; after < 1440; after += 5) {
    const { a, t } = sunAt("2026-06-20", KIRUNA, after);
    expect(a).toBeGreaterThan(HORIZON);
    expect(sunk(a, t, top(KIRUNA), lat(KIRUNA)).hidden, `${after} minutes after noon, ${a.toFixed(2)} degrees up`).toBe(0);
  }
});

test("in Stockholm the last of the sun goes behind the hills within a few minutes of the written sunset", () => {
  for (const day of ["2026-06-21", "2026-09-22", "2026-12-22"]) {
    const { noon } = solarDay(parseDay(day), STOCKHOLM), set = sunDay(parseDay(day), STOCKHOLM).sunset!;
    // The disc is flattened low down: from its middle to its upper edge is 0.034 / 1.22 of the picture's height.
    let gone = NaN;
    for (let m = noon + 60; m < noon + 700 && Number.isNaN(gone); m += 0.5) {
      const { a, t } = sunAt(day, STOCKHOLM, m - noon);
      if (sunk(a, t, top(STOCKHOLM), lat(STOCKHOLM)).sunk >= 0.034 / 1.22) gone = m;
    }
    expect(Math.abs(gone - set), `${day}: gone ${(gone - set).toFixed(1)} minutes after`).toBeLessThanOrEqual(6);
  }
});

