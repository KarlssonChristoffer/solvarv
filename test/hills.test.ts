import { expect, test } from "vitest";
import { FAR, LANDSCAPE } from "../src/scene-day";
import { HORIZON, parseDay, solarDay, sunDay, type Place } from "../src/sun";

// The hills are worked out here by the shader's own lines, turned into JavaScript: with numbers copied into a test,
// the test would go on passing after the picture had changed.
const ROUND = 6.4, SHORE = 0.36, CEILING = 0.93, TREES = 1;
const js = (glsl: string) => glsl.replace(/\/\/.*/g, "").replace(/\bfloat\(/g, "(").replace(/\b(float|int|vec[23]) (?=\w)/g, "let ").replace(/\.x\b/g, "[0]").replace(/\.y\b/g, "[1]").replace(/\.z\b/g, "[2]").replace(/\bvec[23]\(/g, "V(");
function body(name: string) {
  const from = FAR.search(new RegExp(`^(float|vec3) ${name}\\(`, "m"));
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
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const SPAN = ${ROUND} / 1.15, uCeil = ${CEILING}, SHORE = ${SHORE}, uLand = [0, ${TREES}, 0, 0], broad = 0.24;
  const V = (x, y, z) => { const v = [x, y, z]; v.scaled = 1; return v; };
  function hash(p) { let x = f32(fract(f32(p[0] * 123.34))), y = f32(fract(f32(p[1] * 456.21))); const d = f32(x * (x + 45.32) + y * (y + 45.32)); x = f32(x + d); y = f32(y + d); return fract(f32(x * y)); }
`;
// Every function but the ridges' own is left as it is. That one ends in a vector times a number, which is taken apart.
const ridges = () => body("ridges").replace(/return V\((.*)\) \* (.*);/, "return [$1].map((h) => h * $2);");
const parts = ["steps_", "oneR", "hillR", "topsR", "forest"].map(body).join("\n").replace(/uLand\.w/g, "0");
const tallest = new Function("t", `${MATHS}${parts}\n${ridges()}
  ${line("vec3 hills = ")} ${line("float h0 = ")} ${line("float h1 = ")} ${line("vec3 t2 = ")} ${line("float h2 = ")}
  ${line("float stand = ")} ${line("float floor_ = ")} let tr = t; ${line("vec3 t4 = ")} ${line("float h4 = ")}
  return { hills: Math.max(h0, h1, h2), plain: Math.max(...hills), shore: h4 };`) as (t: number) => { hills: number; plain: number; shore: number };

const STEPS = 6400;
const round = Array.from({ length: STEPS }, (_, i) => tallest(i / STEPS));
const STOCKHOLM: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, KIRUNA: Place = { lat: 67.85, lon: 20.22, timeZone: "Europe/Stockholm" };

/** How much of the sun the hills hide at a height, by the shader's lines, and which way it stands at a minute. */
const sunk = (() => {
  const place = /sun = vec2\(onScreen\(sunTurn\(uMinute\)\), (.*)\);/.exec(LANDSCAPE)![1]!;
  const how = /sunk = (.*);/.exec(FAR)![1]!, hidden = /hidden = (smoothstep\(.*\));/.exec(FAR)![1]!;
  return new Function("a", "t", "uTop", `${MATHS}${parts}\n${ridges()}
    const heightOf = (a) => SHORE + (a + 0.833) / uTop * (uCeil - SHORE);
    let there = ridges(t), sun = [0, ${js(place)}], sunk = ${js(how)};
    return { sunk, hidden: ${js(hidden)} };`) as (a: number, t: number, top: number) => { sunk: number; hidden: number };
})();
const top = (p: Place) => 90 - (p.lat - 23.44);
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

test("the forest along the water does not stand over the hills enough to hide a sunset", () => {
  const over = round.filter((r) => r.shore > 0.02).length / STEPS;
  expect(over).toBeLessThan(0.01);
});

test("the midnight sun in Kiruna is never hidden by the hills", () => {
  for (let after = 0; after < 1440; after += 5) {
    const { a, t } = sunAt("2026-06-20", KIRUNA, after);
    expect(a).toBeGreaterThan(HORIZON);
    expect(sunk(a, t, top(KIRUNA)).hidden, `${after} minutes after noon, ${a.toFixed(2)} degrees up`).toBe(0);
  }
});

test("in Stockholm the last of the sun goes behind the hills within a few minutes of the written sunset", () => {
  for (const day of ["2026-06-21", "2026-09-22", "2026-12-22"]) {
    const { noon } = solarDay(parseDay(day), STOCKHOLM), set = sunDay(parseDay(day), STOCKHOLM).sunset!;
    // The disc is flattened low down: from its middle to its upper edge is 0.034 / 1.22 of the picture's height.
    let gone = NaN;
    for (let m = noon + 60; m < noon + 700 && Number.isNaN(gone); m += 0.5) {
      const { a, t } = sunAt(day, STOCKHOLM, m - noon);
      if (sunk(a, t, top(STOCKHOLM)).sunk >= 0.034 / 1.22) gone = m;
    }
    expect(Math.abs(gone - set), `${day}: gone ${(gone - set).toFixed(1)} minutes after`).toBeLessThanOrEqual(6);
  }
});

