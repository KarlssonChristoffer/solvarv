import { describe, expect, it } from "vitest";
import { HOMELAND } from "../src/scene-day";
import { CROW, OWL, PECKER, PINES, POINT_DEEP, SONGBIRD, SQUIRREL, groundAt, hash, wildlifeAt, type Creature, type Wilds, footing } from "../src/wildlife";

const sky = (more: Partial<Wilds> = {}): Wilds => ({ sun: 20, falling: 0, wind: 0.2, fog: 0, thunder: 0, frost: 0, trees: 1, point: 1, ...more });
const night = sky({ sun: -20 });
const START = 1_800_000_000;
/** Every third second of two hours. */
const moments = Array.from({ length: 2400 }, (_, i) => START + i * 3);
const kinds = (all: Creature[]) => new Set(all.map((one) => one.kind));
/** What the scene draws has to be numbers, every one. */
const whole = (one: Creature) => [one.kind, one.x, one.y, one.deep, one.size, one.turn, one.back, one.limb, one.mood, one.look, one.coat, one.sway, one.gust, one.own, one.show].every(Number.isFinite);

describe("the animals in the trees", () => {
  it("are the same at the same moment, and are whole", () => {
    for (const at of moments) for (const air of [sky(), night]) {
      const all = wildlifeAt(at, air);
      expect(all).toEqual(wildlifeAt(at, air));
      expect(all.every(whole)).toBe(true);
      expect(all.length).toBeLessThanOrEqual(16);
    }
  });

  it("are squirrels, birds and a woodpecker by day, and only owls at night", () => {
    const day = new Set(moments.flatMap((at) => [...kinds(wildlifeAt(at, sky()))]));
    expect([...day].sort()).toEqual([SONGBIRD, SQUIRREL, PECKER]);
    for (const at of moments) expect([...kinds(wildlifeAt(at, night))]).toEqual([OWL]);
  });

  it("are never owls and small birds at once as day turns to night", () => {
    for (let sun = -10; sun < 2; sun += 0.1) expect(kinds(wildlifeAt(START, sky({ sun }))).has(OWL) && kinds(wildlifeAt(START, sky({ sun }))).size > 1).toBe(false);
  });

  it("do not stand about half seen while it gets dark", () => {
    const suns = Array.from({ length: 200 }, (_, i) => -9 + i * 0.05);
    const half = suns.filter((sun) => wildlifeAt(START, sky({ sun })).filter((one) => one.kind === SONGBIRD || one.kind === OWL).some((one) => one.show > 0.05 && one.show < 0.95));
    expect(half.length).toBeLessThan(5);
  });

  it("stay away in a storm, in hard rain and where no such trees grow", () => {
    for (const more of [{ thunder: 1 }, { falling: 1 }, { wind: 1 }, { fog: 1 }, { trees: 0 }]) for (const sun of [20, -20]) expect(wildlifeAt(START, sky({ sun, ...more }))).toEqual([]);
  });

  it("go from place to place without a jump", () => {
    // Followed by their order, which stays the same as long as as many are out.
    for (const air of [sky(), night]) for (let at = START; at < START + 400; at += 1 / 30) {
      const now = wildlifeAt(at, air), then = wildlifeAt(at + 1 / 30, air);
      if (now.length !== then.length) continue;
      now.forEach((one, i) => {
        const next = then[i]!;
        if (one.kind !== next.kind || one.show < 0.05) return;
        expect(Math.hypot(one.x - next.x, one.y - next.y)).toBeLessThan(0.045);
      });
    }
  });

  it("come and go out of sight or a little at a time", () => {
    for (let at = START; at < START + 400; at += 1 / 30) {
      const now = wildlifeAt(at, sky()).filter((one) => one.kind === SQUIRREL), then = wildlifeAt(at + 1 / 30, sky()).filter((one) => one.kind === SQUIRREL);
      if (now.length === then.length) continue;
      const more = now.length > then.length ? now : then;
      expect(Math.min(...more.map((one) => one.show))).toBeLessThan(0.1);
    }
  });

  it("have the squirrels on a stem or on the ground, and on land", () => {
    for (const at of moments) for (const one of wildlifeAt(at, sky()).filter((one) => one.kind === SQUIRREL)) {
      const foot = 0.36 - one.deep;
      const climbs = PINES.some((p) => Math.abs(p.deep - one.deep) < 1e-9 && Math.abs(one.x - p.at) < p.tall * 0.09);
      if (!climbs) {
        expect(one.y - foot).toBeLessThan(0.08);
        expect(foot).toBeLessThan(groundAt(Math.abs(one.x) / 6.4, one.x));
      }
    }
  });

  it("keep out of the camp fire", () => {
    // Its flames stand at 0.5 along the horizon, and from 0.225 to 0.32 up in the picture.
    for (const at of moments) for (const one of wildlifeAt(at, sky()).filter((one) => one.kind === SQUIRREL || (one.kind === SONGBIRD && one.mood === 0))) {
      expect(Math.abs(one.x - 0.5) < 0.045 && one.y > 0.225 && one.y < 0.32, `${one.kind} at ${one.x}, ${one.y}`).toBe(false);
    }
  });

  it("have no bird stand on the lake", () => {
    for (const at of moments) for (const one of wildlifeAt(at, sky()).filter((one) => one.kind === SONGBIRD && one.mood === 0 && one.deep !== POINT_DEEP)) {
      if (one.sway === 0) expect(one.y - 0.01).toBeLessThan(groundAt(Math.abs(one.x) / 6.4, one.x));
    }
  });

  it("have no two birds sit in one place", () => {
    for (const at of moments) {
      const sitting = wildlifeAt(at, sky()).filter((one) => one.kind === SONGBIRD && one.mood === 0);
      // Further apart than half a bird is long.
      sitting.forEach((one, i) => { for (const other of sitting.slice(i + 1)) expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(one.size * 0.5); });
    }
  });

  it("have crows on the point, all year, and owls there at night", () => {
    for (const frost of [0, 1]) expect(wildlifeAt(START, sky({ frost })).filter((one) => one.coat === CROW && one.deep === POINT_DEEP)).toHaveLength(5);
    expect(wildlifeAt(START, night).filter((one) => one.deep === POINT_DEEP)).toHaveLength(1);
  });

  it("know the trees by the scene's own numbers", () => {
    for (let n = -5; n < 5; n++) for (const salt of [55, 61, 63]) {
      const v = hash(n, salt);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(PINES.filter((p) => p.camp).map((p) => +p.at.toFixed(6))).toEqual([0.3, 0.58]);
    expect(PINES.filter((p) => p.at < 0).length).toBeGreaterThan(1);
  });
});

describe("the plants on the ground", () => {
  const steps = Array.from({ length: 900 }, (_, i) => -1 + i * 0.0022);
  it("are where the scene draws them", () => {
    // The formula is written twice, once for the graphics card. What a plant's place and size go by must be the same.
    for (const line of ["tall = 0.2 * near_, wide_ = 1.6 * tall", "exp2(r / 6.0)", "7.3 * hash(vec2(r, 201.0))", "hash(vec2(i, r + 211.0))", "bare = noise(foot * 0.45 + 3.0) - 0.3 - 0.12 * h", "(0.55 + 0.3 * h) * (1.0 - 4.2 * aside * aside)", "bare < 0.0 ||", "< 2.7) return -1.0"]) expect(HOMELAND).toContain(line);
  });
  it("lift what walks over them, more where they stand high and not at all on open ground or snow", () => {
    const over = steps.map((x) => footing(x, 0.17, 0));
    expect(Math.max(...over)).toBeGreaterThan(0.007);
    expect(Math.min(...over)).toBeLessThan(0.002);
    expect(steps.every((x) => footing(x, 0.17, 1) === 0)).toBe(true);
    // It goes up and down with them, and does not jump.
    for (let i = 1; i < over.length; i++) expect(Math.abs(over[i]! - over[i - 1]!)).toBeLessThan(0.0025);
  });
  it("hide the feet of what is down among them, and nothing up in the trees", () => {
    const seen = Array.from({ length: 2000 }, (_, i) => wildlifeAt(1_800_000_000 + i * 0.7, { sun: 30, falling: 0, wind: 0.2, fog: 0, thunder: 0, frost: 0, trees: 1, point: 1 })).flat();
    const low = seen.filter((one) => one.among);
    expect(new Set(low.map((one) => one.kind))).toEqual(new Set([SQUIRREL, SONGBIRD]));
    expect(low.every((one) => one.y - (0.36 - one.deep) > -0.006 && one.y - (0.36 - one.deep) < 0.05)).toBe(true);
  });
});

describe("the land the animals stand on", () => {
  // The same formula is written twice: for the graphics card in the scene, and here for the animals.
  it("is the land that the scene draws", () => {
    const smoothstep = (from: number, to: number, v: number) => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };
    const one = (x: number) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return hash(i, 7) * (1 - k) + hash(i + 1, 7) * k; };
    const body = /float groundAt\(float u, float X\) \{([\s\S]*?)\n\}/.exec(HOMELAND)![1]!.replace(/\bfloat (\w+) =/g, "const $1 =");
    const drawn = new Function("u", "X", "SHORE", "smoothstep", "pow", "one", body) as (...all: unknown[]) => number;
    for (let X = -1.6; X < 1.6; X += 0.013) expect(groundAt(Math.abs(X) / 6.4, X)).toBeCloseTo(drawn(Math.abs(X) / 6.4, X, 0.36, smoothstep, Math.pow, one), 6);
  });
});

describe("the crows", () => {
  /** The first crow as it flies, 30 times a second, over many flights. */
  const flights = Array.from({ length: 12 }, (_, n) => Array.from({ length: 435 }, (_, k) => wildlifeAt(Math.ceil(START / 38) * 38 + n * 38 + 0.01 + k / 30, sky()).filter((one) => one.coat === CROW)[0]!));
  it("fly in a ring that comes nearer and goes further off, not to and fro on a line", () => {
    for (const flight of flights) {
      const sizes = flight.map((one) => one.size);
      expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(1.2);
      // They are seen from the side and from the end, and turn from one side to the other only when seen from the end.
      expect(Math.max(...flight.map((one) => one.look))).toBeGreaterThan(0.95);
      flight.slice(1).forEach((one, i) => { if (one.back !== flight[i]!.back) expect(one.look).toBeGreaterThan(0.8); });
    }
  });
  it("leave a tree at once and do not hang in the air", () => {
    for (const flight of flights) {
      expect(Math.hypot(flight[9]!.x - flight[0]!.x, flight[9]!.y - flight[0]!.y)).toBeGreaterThan(0.012);
      for (let i = 60; i < 300; i++) {
        const a = flight[i]!, b = flight[i + 6]!;
        // Across the picture, or toward the eye and away.
        expect(Math.hypot(a.x - b.x, a.y - b.y) + (a.look > 0.6 ? 0.02 : 0)).toBeGreaterThan(0.008);
      }
    }
  });
});
