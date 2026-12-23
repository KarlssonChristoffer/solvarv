import { expect, test } from "vitest";
import { FROZEN, LANDSCAPE, MARSH } from "../src/scene-day";
import { EYE, F } from "../src/scene-brink";
import { FEN, FEN_AT, FEN_LOW, FEN_REACH, FEN_TOP, NEST, SNAG, STUBS, TUSSOCKS } from "../src/scene-fen";
import { FOX_EVERY, foxAt, FOX_WAY, swimmersAt, type SwimSky } from "../src/swimmers";

/** Where in the picture a place in metres is seen: how far round from straight ahead, in turns, and how high over the horizon. */
const seen = (x: number, y: number, z: number) => ({ turn: Math.atan2(x, z) / (2 * Math.PI), up: (F * (y - EYE)) / Math.hypot(x, z) });

test("all of the marsh lies where its picture is worked out", () => {
  for (const [x, z, tall, wide] of TUSSOCKS) {
    expect(Math.abs(seen(Math.abs(x) + 1.25 * wide, 0, z).turn)).toBeLessThan(FEN_REACH);
    expect(seen(x, 1.3 * tall + 0.2, z).up).toBeLessThan(FEN_LOW);
  }
  expect(seen(SNAG.x, NEST.at[1] + 1, SNAG.z).up).toBeLessThan(FEN_TOP);
});

test("the sunrise stays open: only bare thin trunks and the nest stand over the horizon, and the sedge is under it", () => {
  for (const [x, z, tall] of TUSSOCKS) expect(seen(x, tall * 1.1 + 0.09, z).up).toBeLessThan(0);
  // How much of the way round is behind a trunk, thickest at its foot.
  const thick = [...SNAG.limbs, ...STUBS.limbs].filter((l) => l[1] < 0).map((l) => (2 * l[4]) / SNAG.z);
  expect(thick.reduce((a, b) => a + b, 0) / (2 * Math.PI * 2 * FEN_REACH)).toBeLessThan(0.04);
});

test("each piece of the dead pine begins on another, so none hangs in the air", () => {
  const away = ([x, y]: number[], [ax, ay, bx, by]: number[]) => {
    const vx = bx! - ax!, vy = by! - ay!, t = Math.min(1, Math.max(0, ((x! - ax!) * vx + (y! - ay!) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(x! - ax! - vx * t, y! - ay! - vy * t);
  };
  for (const tree of [SNAG.limbs, STUBS.limbs]) for (const l of tree) if (l[1] > 0) expect(Math.min(...tree.filter((o) => o !== l).map((o) => away([l[0], l[1]], o) - Math.max(o[4], o[5])))).toBeLessThan(0.02);
});

test("sedge is not worked out below its own foot, where its width has no meaning", () => {
  // It is a power of how far up one is, and of a number below nothing there is none.
  const fan = /void fan\([\s\S]*?\n\}/.exec(FEN)![0];
  expect(fan.indexOf("q.y <= 0.0")).toBeGreaterThan(0);
  expect(fan.indexOf("q.y <= 0.0")).toBeLessThan(fan.indexOf("pow(up_"));
});

test("the marsh has its own picture, laid behind the headland, and the lake's program does not work it out", () => {
  expect(MARSH).toContain("vec4 fen(vec2 at, vec4 c)");
  expect(LANDSCAPE).not.toContain("vec4 fen(");
  expect(LANDSCAPE.indexOf("uFen, HERE(p)")).toBeLessThan(LANDSCAPE.indexOf("vec4 home_ = textureLod(uHome"));
  expect(FEN_AT - FEN_REACH).toBeGreaterThan(0.15);
});

const sky = (more: Partial<SwimSky> = {}): SwimSky => ({ ice: 1, warm: -1, wind: 0.1, north: 59, ...more });
const START = 1_800_000_000;

test("the fox comes when the lake is frozen and the swimming birds are gone, and not in a storm", () => {
  const seenIn = (s: SwimSky) => Array.from({ length: 2 * FOX_EVERY }, (_, i) => foxAt(START + i, s).length).filter(Boolean).length;
  expect(seenIn(sky())).toBeGreaterThan(40);
  expect(seenIn(sky({ ice: 0.3 }))).toBe(0);
  expect(seenIn(sky({ wind: 1 }))).toBe(0);
  for (let ice = 0; ice <= 1; ice += 0.05) for (let t = 0; t < FOX_EVERY; t += 10) if (swimmersAt(START + t, sky({ ice, warm: 0 })).length) expect(foxAt(START + t, sky({ ice })).length).toBe(0);
});

test("the fox goes in its own prints without a jump, and is gone at both ends before it stops being drawn", () => {
  const [[ax, az], [bx, bz]] = [FOX_WAY.from, FOX_WAY.to], long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long;
  // The program's own line of prints.
  const winds = new Function("s", `const { sin } = Math; return ${FOX_WAY.winds};`) as (s: number) => number;
  expect(FROZEN).toContain(FOX_WAY.winds);
  let last: { x: number; z: number; show: number } | undefined;
  for (let t = START; t < START + 2 * FOX_EVERY; t += 0.1) {
    const [fox] = foxAt(t, sky());
    if (!fox) { if (last) expect(last.show).toBeLessThan(0.05); last = undefined; continue; }
    const r = 1.73 / fox.deep, way = (fox.turn - 0.5) * 2 * Math.PI, x = r * Math.sin(way), z = r * Math.cos(way);
    const s = (x - ax) * dx + (z - az) * dz, off = (x - ax) * dz - (z - az) * dx;
    expect(Math.abs(off - winds(s))).toBeLessThan(0.02);
    if (last) expect(Math.hypot(x - last.x, z - last.z)).toBeLessThan(0.25); else expect(fox.show).toBeLessThan(0.05);
    last = { x, z, show: fox.show };
  }
});
