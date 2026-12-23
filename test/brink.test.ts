import day from "../src/day.ts?raw";
import { expect, test } from "vitest";
import { HOMELAND, LANDSCAPE, LEDGE } from "../src/scene-day";
import { BACKS, BRINK_AT, BRINK_REACH, BRINK_TOP, BUNDLES, EYE, F, FALLEN, PINE, rockOf, RODS } from "../src/scene-brink";

/** Where in the picture a place in metres is seen: how far round from straight ahead, in turns, and how high over the horizon. */
const seen = ([x, y, z]: readonly number[]) => ({ turn: Math.atan2(x!, z!) / (2 * Math.PI), up: (F * (y! - EYE)) / Math.hypot(x!, z!) });
const places = RODS.flatMap((r) => [r.a, r.b]);

test("all of the pine and the rock lies where the shore's picture is worked out", () => {
  for (const p of places) {
    const { turn, up } = seen(p);
    expect(Math.abs(turn)).toBeLessThan(BRINK_REACH);
    expect(up).toBeLessThan(BRINK_TOP);
  }
  // Where the rock comes out of the water, all the way round: past that nothing of it is cut off.
  for (let x = -9; x < 14; x += 0.1) for (let z = 1; z < 14; z += 0.1) if (rockOf(x, z) > 0) expect(Math.abs(seen([x, 0, z]).turn), `${x} ${z}`).toBeLessThan(BRINK_REACH);
});

test("the sunset stays open: the rock and the stem are under the horizon, and only bare boughs stand a little way over it", () => {
  for (const [x, z, , , tall] of BACKS) expect(seen([x!, tall! + 0.1, z!]).up).toBeLessThan(-0.05);
  for (const p of FALLEN) expect(seen(p.at).up + p.thick / 5).toBeLessThan(-0.05);
  for (const r of RODS) for (const [p, thick] of [[r.a, r.from], [r.b, r.to]] as const) if (seen(p).up > 0) expect(thick).toBeLessThan(0.03);
});

test("the pine rests on the rock at its foot, and its top is in the water", () => {
  const foot = FALLEN[0]!, top = FALLEN[FALLEN.length - 1]!;
  const under = foot.at[1] - foot.thick - rockOf(foot.at[0], foot.at[2]);
  expect(under).toBeLessThan(0.15);
  expect(under).toBeGreaterThan(-0.15);
  expect(top.at[1]).toBeLessThan(0);
  for (const p of FALLEN.slice(1, -1)) expect(p.at[1] - p.thick).toBeGreaterThan(rockOf(p.at[0], p.at[2]));
});

test("each piece begins where the one before it ends, and as thick", () => {
  // The stem is the first bundle, up to the flare of its foot, and every bundle after it is one snag or bough.
  for (const [n, b] of BUNDLES.entries()) for (let i = b.from + 1; i < (n ? b.to : b.to - 2); i++) {
    expect(RODS[i]!.a).toEqual(RODS[i - 1]!.b);
    expect(RODS[i]!.from).toBe(RODS[i - 1]!.to);
  }
});

test("the program draws the rock that is worked out here", () => {
  // The same backs, in the same order, and the same shape.
  const row = /BACK\[\d+\] = vec4\[\d+\]\((.*)\);/.exec(LEDGE)![1]!.match(/-?\d+\.\d+/g)!.map(Number);
  BACKS.forEach((b, i) => b.slice(0, 4).forEach((v, n) => expect(row[4 * i + n]).toBeCloseTo(v, 3)));
  const body = /\nfloat rockOf\(vec2 p\) \{([\s\S]*?)\n\}/.exec(LEDGE)![1]!;
  for (const part of ["1.0 - 0.35 * s - s * s * s + 0.5 * sin(b.x * 5.0 + b.y) * q.x / (1.0 + s)", "0.16 * sin(p.y * 2.3 + b.x), 0.12 * sin(p.x * 2.9 + b.y)", "h * 3.5 + p.x * 0.75 - p.y * 1.15 + 0.3 * sin(p.x * 1.7 + p.y * 0.6)", "k * k * 0.035", "* 0.085 * smoothstep(0.28, 0.44, h)"]) expect(body).toContain(part);
});

test("the reeds at one's feet are the shore's own, and the old ones are gone from the lake's picture", () => {
  expect(LEDGE).toMatch(/void reedsAt\(/);
  expect(LANDSCAPE).not.toMatch(/reeds\(/);
  expect(LANDSCAPE).toContain("textureLod(uBrink, HERE(p), 0.0)");
  // The shore is behind the headland, whose bushes stand in front of the rock.
  expect(LANDSCAPE.indexOf("uBrink, HERE(p)")).toBeLessThan(LANDSCAPE.indexOf("vec4 home_ = textureLod(uHome"));
  expect(BRINK_AT).toBeGreaterThan(0.6);
});

test("every piece of the pine is in one bundle, and the ball round it holds all of the piece, so none is left out where it should show", () => {
  expect(BUNDLES.flatMap((b) => RODS.slice(b.from, b.to))).toEqual(RODS);
  BUNDLES.forEach((b, i) => {
    // The program is handed which pieces are in each, and tries those.
    expect([...PINE.uSpan.slice(4 * i, 4 * i + 2)]).toEqual([b.from, b.to]);
    for (const r of RODS.slice(b.from, b.to)) for (let k = 0; k <= 1; k += 0.1) {
      const at = r.a.map((v, n) => v + (r.b[n]! - v) * k - b.mid[n]!);
      expect(Math.hypot(...at) + r.from + (r.to - r.from) * k).toBeLessThan(b.out);
    }
  });
});

test("the stretch of the way where rock is looked for holds all of the rock", () => {
  // A back is no wider than this, also with the winding of its edge: as the program has it.
  expect(LEDGE).toContain("max(b.z, b.w) + 0.35");
  for (let x = -9; x < 14; x += 0.05) for (let z = 1; z < 14; z += 0.05) if (rockOf(x, z) > -0.03) expect(BACKS.some(([cx, cz, rx, rz]) => Math.hypot(x - cx!, z - cz!) < Math.max(rx!, rz!) + 0.35), `${x} ${z}`).toBe(true);
});

test("a rock that stands over the water is dry and light, and only a thin band at the water's edge is wet, so one can tell which rocks are under it", () => {
  const [, from, to] = /float wet = 1\.0 - smoothstep\(([\d.]+), ([\d.]+), h/.exec(LEDGE)!.map(Number);
  // The lowest rock that stands over the water is dry on most of its height.
  expect(to!).toBeLessThan(Math.min(...BACKS.map((b) => b[4]!)) / 4);
  expect(from!).toBeGreaterThan(0);
});

test("one can tell what is shore and what stands in the lake", () => {
  // The first two backs are one shelf: the way from the one to the other goes over dry rock.
  const [ax, az] = BACKS[0]!, [bx, bz] = BACKS[1]!;
  for (let k = 0; k <= 1; k += 0.02) expect(rockOf(ax! + (bx! - ax!) * k, az! + (bz! - az!) * k)).toBeGreaterThan(0.15);
  // Of each of the boulders at the lilies one can go all the way round in the water, and never come to the other rocks.
  for (const [x, z, rx, rz] of [BACKS[2]!, BACKS[3]!] as [number, number, number, number][]) for (let t = 0; t < 6.28; t += 0.05) {
    expect(rockOf(x + 1.5 * rx * Math.cos(t), z + 1.5 * rz * Math.sin(t)), `${x} ${t}`).toBeLessThan(-0.05);
  }
  // Their sides go down steeply where the water is, so that it does not creep in over the rock: a hand's breadth out it is deep.
  let edge = 0, shallow = 0;
  for (let x = -4; x < 3; x += 0.05) for (let z = 4.2; z < 10; z += 0.05) if (rockOf(x, z) > 0) for (const [dx, dz] of [[-0.25, 0], [0, 0.25], [0.25, 0]] as const) {
    const out = rockOf(x + dx, z + dz);
    if (out <= 0) { edge++; if (out > -0.03) shallow++; }
  }
  expect(edge).toBeGreaterThan(100);
  expect(shallow / edge).toBeLessThan(0.12);
});

test("no line on the rock follows its height, as the water's edge does: the beds in it lean", () => {
  const row = /float bed_ = h \* ([\d.]+) \+ p\.x \* ([\d.]+) - p\.y \* ([\d.]+)/.exec(LEDGE)!.map(Number);
  // Over a metre across the rock the lean counts for more than the few hands' breadths it rises on that way.
  expect(Math.hypot(row[2]!, row[3]!)).toBeGreaterThan(row[1]! * 0.35);
});

test("the bank lays none of its own water, beach stones or sedge over the rock, which would look as if it lay under the lake", () => {
  // The bank can only know of the rock if that is drawn before it.
  const drawn = [...day.matchAll(/\{ as: "(u\w+)"/g)].map((m) => m[1]);
  expect(drawn).toContain("uBrink");
  expect(drawn.indexOf("uBrink")).toBeLessThan(drawn.indexOf("uHome"));
  expect(HOMELAND).toContain("float bare_ = up < 0.0 ? rockyAt(p) : 0.0, lake_ = open_ * (1.0 - bare_);");
  // All that is laid for the water at the bank's edge goes by it.
  const shallows = /if \(up < 0\.0 && bare_ < 1\.0 && out_ > -0\.3[^\n]*\{\n([\s\S]*?)\n  \}\n/.exec(HOMELAND)![1]!;
  const laid = shallows.split("\n").filter((l) => /^\s*lay\(/.test(l));
  expect(laid).toHaveLength(6);
  for (const l of laid) expect(l).toMatch(/lake_|near_/);
  expect(shallows).toContain("near_ = wave * (1.0 - bare_)");
  // Stones and sedge stand whole or not at all, by where their foot is.
  expect(HOMELAND).toMatch(/if \(rockyAt\(p - o \* size_ [^\n]*> 0\.5\) continue;/);
});
