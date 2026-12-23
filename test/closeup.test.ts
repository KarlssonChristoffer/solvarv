import { expect, test } from "vitest";
import * as scenes from "../src/scene-day";
import { CLOSE_UP } from "../src/scene-coat";
import { CLOSE_NEST, NEST } from "../src/scene-fen";
import { CLOSE_FOX } from "../src/scene-frost";

const { CLOSE, DEADWOOD, FLOCK, FROZEN, OWLS, MARSH, WILD } = scenes;

/** The part of a program between the braces of what begins so. */
const block = (src: string, begins: string) => {
  const at = src.indexOf(begins), from = src.indexOf("{", at + begins.length - 1);
  if (at < 0) throw new Error(`nothing begins with ${begins}`);
  let deep = 0;
  for (let i = from; i < src.length; i++) { if (src[i] === "{") deep++; if (src[i] === "}" && --deep === 0) return src.slice(from, i + 1); }
  throw new Error("no end");
};
const smoothstep = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

test("the finer animals are for when one has zoomed in: the whole picture has none of them, and at two times they are all there", () => {
  const [, from, to] = /smoothstep\(([\d.]+), ([\d.]+), uDot \/ uPixel\)/.exec(CLOSE_UP)!.map(Number);
  // A picture that is seen whole is drawn at one dot to a pixel, or fewer where it is only read by others. Zoomed in twice it is drawn at 0.85 of two.
  expect(smoothstep(from!, to!, 1)).toBe(0);
  expect(smoothstep(from!, to!, 0.2)).toBe(0);
  expect(smoothstep(from!, to!, 2 * 0.85)).toBe(1);
});

/** Each animal's own function, and the program that has it. */
const FINE = { songs: ["perched"], owls: ["watcher"], squirrels: ["scamper"], swans: ["cob"], fowl: ["loon", "golden"], fox: ["reynard"], nest: ["osprey", "sticks"] } as const;
const PLAIN = { WILD, OWLS, FLOCK, FROZEN, MARSH, DEADWOOD };
/** How much is left of a program when every call has been written out where it stands, as Windows does before it builds it. The time that takes in Firefox there
 *  grew with the square of this: 1775 took 442 ms, 3077 took 1603, 4844 took 2911 and 6993 took 6733. */
const size = (src: string) => {
  const text = src.replace(/\/\/.*$/gm, "").replace(/\/\*[^]*?\*\//g, ""), bodies = new Map<string, string>(), done = new Map<string, number>();
  for (const m of text.matchAll(/\b(?:void|float|vec[234]|bool|int|mat[23])\s+(\w+)\s*\([^)]*\)\s*\{/g)) {
    let deep = 1, i = m.index + m[0].length;
    for (; deep; i++) { if (text[i] === "{") deep++; if (text[i] === "}") deep--; }
    bodies.set(m[1]!, (bodies.get(m[1]!) ?? "") + text.slice(m.index + m[0].length, i - 1));
  }
  const cost = (name: string): number => {
    if (!done.has(name)) {
      done.set(name, 0);
      let sum = 0;
      for (const [one] of bodies.get(name)!.matchAll(/\w+(?=\s*\()|[-+*/<>?]|\b[xy]\b/g)) sum += 1 + (bodies.has(one) && one !== name ? cost(one) : 0);
      done.set(name, sum);
    }
    return done.get(name)!;
  };
  return cost("main");
};

test("no program with animals is so large that Firefox on Windows stands still for long while it is built", () => {
  // 2800 is about a second there.
  for (const [name, src] of Object.entries({ ...PLAIN, ...CLOSE })) expect(size(src), name).toBeLessThan(2800);
});

test("the animals close up are apart from the simple ones, a small program for each few of them", () => {
  for (const [name, own] of Object.entries(FINE)) {
    const src = CLOSE[name as keyof typeof CLOSE];
    for (const one of own) expect(src.match(new RegExp(`\\b${one}\\(`, "g")), `${one} in ${name}`).toHaveLength(2);
    for (const other of Object.values(FINE).flat()) {
      if (!(own as readonly string[]).includes(other)) expect(src, name).not.toContain(`${other}(`);
      for (const [plain, simple] of Object.entries(PLAIN)) expect(simple, plain).not.toContain(` ${other}(`);
    }
    // What was drawn before it stays where it has nothing of its own.
    expect(src, name).toMatch(/vec4 c = texelFetch\(u(Fowl|Wild|Fen), ivec2\(gl_FragCoord\.xy\), 0\);/);
  }
});

test("each lies over the picture by as much as one is close, and the simple one by the rest", () => {
  expect(WILD).toContain("one_.a * show * (1.0 - near_by)");
  expect(FLOCK).toContain("one_.a * seen_ * (1.0 - closer)");
  expect(FROZEN).toContain("one_.a * G.w * (1.0 - closer)");
  expect(DEADWOOD).toContain("far_ = on * (1.0 - near_)");
  for (const name of ["songs", "owls", "squirrels"] as const) expect(CLOSE[name]).toContain("two_.a * show * closer");
  for (const name of ["swans", "fowl"] as const) expect(CLOSE[name]).toContain("one_.a * seen_ * closer");
  expect(CLOSE.fox).toContain("G.w * closer");
});

test("the simple animals stay also close up until the finer ones can be drawn with", () => {
  expect(CLOSE_UP).toMatch(/return smoothstep\([^;]*\) \* uFine;/);
  for (const [name, src] of Object.entries(CLOSE)) expect(src, name).toContain("uniform float uFine;");
});

test("the birds that fly, and no others, are as they were also close up", () => {
  expect(WILD).toContain("bool fine_ = near_by > 0.0 && B.x < 3.5 && (B.w < 0.5 || abs(B.x - 1.0) < 0.5);");
  expect(CLOSE.songs).toContain("if (!((B.x < 0.5 || abs(B.x - 3.0) < 0.5) && B.w < 0.5)) continue;");
  expect(CLOSE.owls).toContain("if (!(abs(B.x - 2.0) < 0.5 && B.w < 0.5)) continue;");
  expect(CLOSE.squirrels).toContain("if (!(abs(B.x - 1.0) < 0.5)) continue;");
});

test("the owls are apart from the others, and the insects are drawn once: with the others when there are any", () => {
  expect(block(WILD, "void main() ")).toContain("if (abs(uWildB[i].x - 2.0) < 0.5) continue;");
  expect(WILD).not.toContain("owl(");
  expect(OWLS).toContain("if (abs(uWildB[i].x - 2.0) > 0.5 && (uWildB[i].x < 3.5 || uBirds > 0.5)) continue;");
  for (const src of [WILD, OWLS]) expect(src).toContain("if (B.x > 3.5) insect(one_, q, B.x, B.z, D.w);");
});

test("the osprey stands on its nest and not over it", () => {
  const [, x, y] = /osprey\(c, g - vec2\(([\d.]+), ([\d.]+)\)/.exec(CLOSE_NEST)!.map(Number);
  // The highest sticks have their middle a little lower than that, and its claws go round them.
  const [, top] = /mid\.y > ([\d.]+) \+/.exec(CLOSE_NEST)!.map(Number);
  expect(y! - 0.029).toBeLessThan(top! + 0.03);
  expect(Math.abs(x!)).toBeLessThan(NEST.wide / 2);
});

test("the head and the bill go with the head, also where all parts are drawn from one place", () => {
  // Of a bird its own function, and how its head and its bill begin.
  for (const [src, name, head, bill] of [[CLOSE.nest, "void osprey(", "vec2(r_ +", "vec4(k0, k1)"], [CLOSE.songs, "void perched(", "vec2(ball, ball", "vec4(b0, b1)"], [CLOSE.owls, "void watcher(", "vec2(0.175, 0.175)", "vec2(0.021, 0.005)"]] as const) {
    const own = name === "void osprey(" ? "q" : "h";
    for (const part of [head, bill]) expect(block(src, name).split("\n").find((line) => line.includes("a0 = ") && line.includes(part)), name + part).toContain(`at_q = ${own};`);
  }
});

test("a foot of the fox that is on the snow goes back under it while the fox goes on", () => {
  const [, far_] = /swing = ([\d.]+) \* sin\(phase\) \* go/.exec(CLOSE_FOX)!.map(Number);
  expect(CLOSE_FOX).toMatch(/lift = [\d.]+ \* max\(0\.0, cos\(phase\)\) \* go/);
  // Where it is down, cos(phase) is below 0 and sin(phase) gets smaller, so the foot goes back. In half a stride of 0.72 m it is to go 0.36 m at most.
  expect(2 * far_!).toBeGreaterThan(0.2);
  expect(2 * far_!).toBeLessThanOrEqual(0.36);
});

test("the lit side of the animals does not leap over when the sun or the moon goes round behind the camera", () => {
  for (const [text, lamp] of [...[WILD, OWLS, CLOSE.songs, CLOSE.owls, CLOSE.squirrels].map((src) => [block(src, "void main() "), "toSun"]), ...[CLOSE.swans, CLOSE.fowl].map((src) => [block(src, "void main() "), "lamp"])] as [string, string][]) {
    const src = text.replace(/\/\/.*$/gm, "");
    expect(src).toContain(`vec2(sideOf(${lamp}.x), ${lamp}.y) / max(far_`);
    // The raw way to it would leap. Only how far off it is may be taken from that.
    expect(src.replace(`vec2 ${lamp} =`, "").match(new RegExp(`\\b${lamp}\\b(?!\\.)`, "g"))).toEqual([lamp]);
    expect(src).toContain(`length(${lamp})`);
  }
});

test("no name in the programs has two underscores in a row, which Windows refuses", () => {
  for (const [name, src] of Object.entries({ ...scenes, ...CLOSE })) if (typeof src === "string") expect(src.replace(/\/\/.*$/gm, "").match(/\w*__\w*/g) ?? [], name).toEqual([]);
});
