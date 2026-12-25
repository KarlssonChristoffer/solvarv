import { expect, test } from "vitest";
import { SKY } from "../src/gl";
import { lightOf, sunHigh } from "../src/light";
import { part } from "../src/parts";
import * as scenes from "../src/scene-day";
import { sunUpAt } from "../src/tilt";

const inks = { night: [13, 27, 62], dusk: [242, 140, 74], day: [190, 220, 245], ink: [0, 0, 0], muted: [0, 0, 0], surface: [255, 255, 255] } as Parameters<typeof lightOf>[0]["inks"];
const plain = { inks, moon: 0, against: 0, year: [0, 0, 0, 0], air: [0, 0, 0, 0], land: [0, 1, 0, 0], oval: [0, 1, 0, 0], fall: [0, 0, 0, 0], deck: [0, 0, 0, 0] };

/** `zenith` or `rim` for one of the three colours, by the shader's own lines: they do the same to each, so a vector is one number at a time. */
const shader = (name: string) => {
  const body = new RegExp(`vec3 ${name}\\(float a\\) \\{([\\s\\S]*?)\\n\\}`).exec(SKY)![1]!.replace(/vec3 c/, "let c").replace(/vec3\(/g, "V(");
  return new Function("a", "V", "uNight", "uDusk", "uDay", `const mix = (a, b, t) => a + (b - a) * t, smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; ${body}`) as (a: number, V: (...all: number[]) => number, ...inks: number[]) => number;
};

test("the light of the hour has the same sky as the pictures that work it out in their shader", () => {
  const zenith = shader("zenith"), rim = shader("rim");
  // Where nothing else is laid on it: by day, as the night has some light of its own in the day view.
  for (let up = -6.9; up < 70; up += 0.7) {
    const { uHigh, uLow } = lightOf({ ...plain, up });
    for (const i of [0, 1, 2]) {
      const by = [up, (...all: number[]) => all[i]!, inks.night[i]! / 255, inks.dusk[i]! / 255, inks.day[i]! / 255] as const;
      expect(uHigh[i], `high ${up}`).toBeCloseTo(zenith(...by), 9);
      expect(uLow[i], `low ${up}`).toBeCloseTo(rim(...by), 9);
    }
  }
});

test("the light goes out at night, comes from everywhere under a low cover, and is green under northern lights", () => {
  const noon = lightOf({ ...plain, up: 45 }), night = lightOf({ ...plain, up: -30 }), grey = lightOf({ ...plain, up: 45, deck: [1, 0, 0, 0] });
  expect(noon.uHour).toEqual([45, 1, 0, 0]);
  expect(night.uHour[2]).toBe(1);
  expect(night.uKey).toEqual([0, 0, 0]);
  expect(grey.uVeil[0]).toBe(1);
  expect(grey.uKey[0]).toBeCloseTo(noon.uKey[0] * 0.35, 9);
  const lit = lightOf({ ...plain, up: -30, land: [0, 1, 1, 0], oval: [0, 1, 1, 1] });
  expect(lit.uHour[3]).toBe(1);
  expect(lit.uAmb[1] - night.uAmb[1]).toBeGreaterThan(lit.uAmb[0] - night.uAmb[0]);
});

test("the sun is drawn as high as it is, but for the last degrees down", () => {
  expect(sunHigh(10)).toBe(sunUpAt(10));
  expect(sunUpAt(-0.833) - sunHigh(-0.833)).toBeCloseTo(0.014, 9);
});

test("a part has its own lines and those that all parts share, also where one mark is inside another", () => {
  const code = "all\n//<a,b\nboth\n  //<a\n  only a\n  //a>\n//a,b>\n//<c\nonly c\n//c>\nend";
  expect(part(code, "a")).toBe("all\nboth\n  only a\nend");
  expect(part(code, "b")).toBe("all\nboth\nend");
  expect(part(code, "c")).toBe("all\nonly c\nend");
});

const programs = Object.entries(scenes).filter((e): e is [string, string] => typeof e[1] === "string");

test("no program works out the light of the hour by itself, which all of them would be slower to build for", () => {
  // They all have the two functions with the rest of what they share, and what is not asked for costs nothing.
  for (const [name, code] of programs) expect(code.replace(SKY, ""), name).not.toMatch(/\b(zenith|rim)\(/);
  // What the light is made of is all handed over by `lightOf`.
  const given = Object.keys(lightOf({ ...plain, up: 0 }));
  for (const name of given) expect(scenes.FAR, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
});

test("no mark of a part is left in a program, and every program ends in a picture", () => {
  expect(programs.length).toBeGreaterThan(25);
  for (const [name, code] of programs) {
    expect(code, name).not.toMatch(/^\s*\/\/(<[\w,]+|[\w,]+>)$/m);
    expect(code.match(/void main\(\)/g), name).toHaveLength(1);
    expect(code.split("{").length, name).toBe(code.split("}").length);
  }
});
