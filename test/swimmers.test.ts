import { expect, test } from "vitest";
import { FLOCK, LANDSCAPE } from "../src/scene-day";
import { ISLETS } from "../src/scene-islets";
import { SWIMS } from "../src/scene-swim";
import { CYGNET, DIVER, GOLDENEYE, SWAN, swimmersAt, UNDER, UP, type SwimSky } from "../src/swimmers";

const sky = (more: Partial<SwimSky> = {}): SwimSky => ({ ice: 0, warm: 0.9, wind: 0.1, north: 59, ...more });
const START = 1_800_000_000;
/** Two hours, every third second. */
const moments = Array.from({ length: 2400 }, (_, i) => START + i * 3);
const half = (turn: number) => turn - Math.round(turn);

test("the same moment has the same birds in the same places, and never more than are drawn", () => {
  for (const t of moments.slice(0, 200)) {
    expect(swimmersAt(t, sky())).toEqual(swimmersAt(t, sky()));
    expect(swimmersAt(t, sky()).length).toBeLessThanOrEqual(SWIMS);
  }
});

test("there are none on a frozen lake, nor far from the north, and the young are there in summer only", () => {
  expect(swimmersAt(START, sky({ ice: 1, warm: -1 }))).toEqual([]);
  expect(swimmersAt(START, sky({ north: 20 }))).toEqual([]);
  const kinds = (warm: number) => new Set(moments.flatMap((t) => swimmersAt(t, sky({ warm })).map((o) => Math.floor(o.kind))));
  expect(kinds(0.9)).toEqual(new Set([SWAN, CYGNET, DIVER, GOLDENEYE]));
  expect(kinds(-0.2)).toEqual(new Set([SWAN, GOLDENEYE]));
});

test("they stay on open water: past the shore at one's feet, and off the islets", () => {
  for (const t of moments) for (const o of swimmersAt(t, sky())) {
    const metres = 1.73 / o.deep;
    expect(metres).toBeGreaterThan(12.5);
    expect(metres).toBeLessThan(36);
    for (const isle of ISLETS) if (Math.abs(isle.deep - o.deep) < 0.004) expect(Math.abs(half(isle.turn - o.turn)) * 6.4, `${t}`).toBeGreaterThan(isle.half);
  }
});

test("they swim as birds do: no jumps, no faster than they can, and with the breast first", () => {
  for (const kind of [SWAN, CYGNET, GOLDENEYE]) {
    // Several of a kind may pass close by each other in a turn, so each only has to be where one of them can have swum.
    let was = swimmersAt(START, sky()).filter((o) => Math.floor(o.kind) === kind);
    for (let t = START + 0.5; t < START + 900; t += 0.5) {
      const now = swimmersAt(t, sky()).filter((o) => Math.floor(o.kind) === kind);
      for (const o of now) expect(was.some((w) => {
        // In metres: across by how near it is, and toward one by how much nearer the water is there.
        const across = (half(o.turn - w.turn) * 6.4 * 1.7) / o.deep, past = 1.73 / o.deep - 1.73 / w.deep, went = Math.hypot(across, past) / 0.5;
        return went < 0.08 || (went < 0.75 && (across * Math.cos(o.heading) + past * Math.sin(o.heading)) / went / 0.5 > 0.8);
      }), `${kind} at ${t - START}`).toBe(true);
      was = now;
    }
  }
});

test("the diver goes under, leaves its rings, and comes up a way off", () => {
  const start = Math.ceil(START / (UP + UNDER)) * (UP + UNDER), diver = (t: number) => swimmersAt(start + t, sky()).find((o) => o.kind === DIVER);
  expect(diver(UP / 2)!.down).toBe(0);
  expect(diver(UP + 1)).toMatchObject({ down: 1, pace: 0 });
  expect(diver(UP + 1)!.since).toBeCloseTo(1, 5);
  expect(diver(UP + 12)).toBeUndefined();
  const down = diver(UP - 1)!, up = diver(UP + UNDER + 1)!;
  expect(Math.hypot((half(up.turn - down.turn) * 6.4 * 1.7) / up.deep, 1.73 / up.deep - 1.73 / down.deep)).toBeGreaterThan(2);
});

test("the young swim after each other and not in a heap", () => {
  for (const t of moments.filter((_, i) => i % 5 === 0)) {
    const at = swimmersAt(t, sky()).filter((o) => o.kind === CYGNET).map((o) => { const r = 1.73 / o.deep, a = o.turn * 2 * Math.PI; return [r * Math.sin(a), r * Math.cos(a)] as const; });
    const near = at.map((p, i) => Math.min(...at.filter((_, j) => j !== i).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
    // Two may pass each other where they turn, but on the whole they keep a length apart.
    expect(near.reduce((sum, d) => sum + d, 0) / near.length).toBeGreaterThan(0.3);
  }
});

test("a bird that turns round does so without a jump: nothing in its shape is mirrored at once", () => {
  expect(FLOCK).not.toMatch(/o < 0\.0 \? -1\.0/);
  expect(FLOCK).toContain("swan(one_, q, o,");
});

test("those that swim have the lower half of the birds' picture, which the lake lays over the water", () => {
  expect(FLOCK).toContain("vAt.y > SHORE ? flock(vAt) : swims(vAt)");
  expect(LANDSCAPE).toMatch(/if \(water\) \{\s+vec4 swim_ = textureLod\(uFowl, HERE\(p\), 0\.0\);/);
});

test("each keeps its own time when it turns its head, and none but the diver breaks the water", () => {
  const all = swimmersAt(START, sky({ warm: 0.9 })).filter((o) => o.kind !== DIVER), own = all.map((o) => o.since);
  expect(all.length).toBeGreaterThan(7);
  expect(new Set(own).size).toBe(own.length);
  expect(Math.min(...own)).toBeGreaterThanOrEqual(99);
});
