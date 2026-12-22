import type { GL } from "./gl.js";

/** The trees on the headland of the day view: pines, spruces and birches. Each is grown here limb by
 *  limb and twig by twig, down to single needles and leaves, and painted once to a texture. The scene
 *  then only reads them, so they cost next to nothing in each frame and their programs are quick to build.
 *
 *  A tree is 1 tall, with its foot at 0, 0. */

const TAU = 2 * Math.PI;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));

/** The part of a tree that is painted: from `-wide` to `wide` across, and from `low` to `low + high` up. */
export interface Frame { wide: number; low: number; high: number }
export const PINE_FRAME: Frame = { wide: 0.36, low: 0.44, high: 0.64 };
export const SPRUCE_FRAME: Frame = { wide: 0.275, low: -0.01, high: 1.03 };
export const BIRCH_FRAME: Frame = { wide: 0.32, low: -0.01, high: 1.05 };
/** As many of each kind are grown. */
export const EACH = 2;

const WOOD = 0, LEAF = 1, SNOW = 2;

/** Dice that always fall the same way for one tree. */
function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What a tree is made of, in the order it is painted: what comes later is in front. Each corner has its
 *  place, what it is of, how light it is, and a number that its leaf has to itself. */
class Pile {
  readonly corners: number[] = [];
  tri(what: number, tone: number, own: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
    this.corners.push(ax, ay, what, tone, own, bx, by, what, tone, own, cx, cy, what, tone, own);
  }
  /** A straight piece from a to b, that thick at its ends. */
  stroke(what: number, tone: number, own: number, ax: number, ay: number, bx: number, by: number, wa: number, wb: number) {
    const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l / 2, ny = (bx - ax) / l / 2;
    // The next piece goes off another way, and there must be no gap where they meet.
    if (what === WOOD) { bx += ny * wb * 0.7; by -= nx * wb * 0.7; }
    this.tri(what, tone, own, ax + nx * wa, ay + ny * wa, ax - nx * wa, ay - ny * wa, bx + nx * wb, by + ny * wb);
    if (wb > 0) this.tri(what, tone, own, ax - nx * wa, ay - ny * wa, bx - nx * wb, by - ny * wb, bx + nx * wb, by + ny * wb);
  }
  /** A needle: thickest a little way out, and pointed. */
  needle(tone: number, own: number, x: number, y: number, way: number, long: number, thick: number) {
    const c = Math.cos(way), s = Math.sin(way), mx = x + c * long * 0.35, my = y + s * long * 0.35;
    this.tri(LEAF, tone, own, x, y, mx - s * thick / 2, my + c * thick / 2, mx + s * thick / 2, my - c * thick / 2);
    this.tri(LEAF, tone, own, mx - s * thick / 2, my + c * thick / 2, mx + s * thick / 2, my - c * thick / 2, x + c * long, y + s * long);
  }
  /** A cushion of snow, flat underneath. */
  cushion(tone: number, x: number, y: number, wide: number, high: number, tilt = 0) {
    const many = 8, c = Math.cos(tilt), s = Math.sin(tilt);
    const at = (i: number) => { const a = (i / many) * TAU, u = Math.cos(a) * wide, v = Math.sin(a) * (Math.sin(a) < 0 ? high * 0.35 : high); return [x + u * c - v * s, y + u * s + v * c] as const; };
    for (let i = 0; i < many; i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1);
      this.tri(SNOW, clamp(tone + 0.18 * Math.sin(((i + 0.5) / many) * TAU)), 0, x, y, ax, ay, bx, by);
    }
  }
}

/** A place on a limb of a pine that is free to sit on, on its upper side. */
export interface Seat { x: number; y: number }
interface Limb { side: number; reach: number; deep: number; rise: number; xs: number[]; ys: number[] }
const LIMB = 9;
/** Along a limb, 0 at the stem to 1 at its end: where, and how thick it is there. */
const along = ({ xs, ys }: Limb, k: number) => { const s = clamp(k) * LIMB, i = Math.min(LIMB - 1, Math.floor(s)); return [mix(xs[i]!, xs[i + 1]!, s - i), mix(ys[i]!, ys[i + 1]!, s - i)] as const; };
const limbThick = (reach: number, k: number) => 0.0088 * (0.55 + 1.9 * reach) * (1 - 0.8 * k) + 0.001;

/** The limbs of a pine, from the lowest up. */
function limbsOf(seed: number): Limb[] {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v, many = 15;
  return Array.from({ length: many }, (_, i) => {
    const k = i / (many - 1), at = 0.6 + 0.35 * k ** 0.9 + around(0.02), deep = around(1);
    // Widest a little under the middle of the crown, and the lowest limbs are single ones that reach out.
    const full = Math.sin(Math.PI * clamp(0.3 + 0.66 * k)) ** 0.8, rise = mix(0.12, 0.75, k) + around(0.12);
    // One that comes toward the eye, or goes from it, does not reach as far to its side.
    const reach = (0.06 + 0.19 * full) * (0.7 + 0.45 * die()) * (1 - 0.5 * Math.abs(deep) ** 1.6);
    // Out from the stem, down a little at first, and then up: crooked, as each year's shoot took its own way.
    const xs = [0], ys = [at - 0.03 * (1 - rise)];
    let way = mix(-0.1, 0.9, rise);
    for (let s = 1; s <= LIMB; s++) {
      way += mix(0.1, -0.05, rise) + around(0.3) + (0.35 - way) * 0.12;
      xs.push(xs[s - 1]! + ((Math.cos(way) * reach) / LIMB) * 1.08);
      ys.push(ys[s - 1]! + ((Math.sin(way) * reach) / LIMB) * 1.08);
    }
    return { side: i % 2 ? 1 : -1, reach, deep, rise, xs, ys };
  });
}

/** How wide the stem of a pine is, `t` of the way up. The scene draws the lower part of it as wide. */
export const pineStem = (t: number) => { const k = clamp((t - 0.64) / 0.31); return 0.034 * (1 - 0.5 * t) * (1 - 0.8 * k * k * (3 - 2 * k)); };

/** A Scots pine from where its crown begins: a few crooked limbs with sky between them, each with its
 *  twigs spread in a flat layer, and at the end of every twig a brush of long needles. */
function pine(seed: number, out: Pile) {
  const die = dice(seed + 1000), around = (v: number) => (die() - 0.5) * 2 * v, limbs = limbsOf(seed);
  const brush = (x: number, y: number, way: number, light: number, size: number) => {
    const own = die(), count = 17;
    // Those underneath first, dark, and then the ones on top that the sky reaches.
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1), spread = (i % 2 ? 1 : -1) * (1 - k) * 2.1 + around(0.28);
      const a = way + spread, up = Math.sin(a);
      out.needle(clamp(light + 0.24 * up + 0.16 * k + around(0.1)), own, x + around(0.002), y + around(0.002), a, size * (0.72 + 0.4 * die()), size * 0.085);
    }
    // Snow lies in the brush, and the needles stand up through it.
    if (light > 0.3 && die() < 0.86) {
      out.cushion(0.55 + 0.4 * light + around(0.08), x + around(0.002), y + size * 0.2, size * (0.62 + 0.3 * die()), size * 0.36, around(0.25));
      for (let i = 0; i < 5; i++) out.needle(clamp(light * 0.7 + around(0.08)), own, x + around(size * 0.35), y + size * 0.1, way * 0.4 + 0.94 + around(0.9), size * (0.6 + 0.35 * die()), size * 0.075);
    }
  };
  const limb = (own: Limb) => {
    const { side, reach, deep, rise, xs, ys } = own, steps = LIMB, shade = mix(0.36, 0.62, (deep + 1) / 2);
    const thick = (k: number) => limbThick(reach, k), point = (k: number) => along(own, k);
    const twigs: { x: number; y: number; way: number; light: number; low: number; size: number }[] = [];
    // The branches of the limb go off to both sides of it and spread in one layer, which is seen a little from below.
    const branches = Math.round(8 + reach * 46);
    const wood: [number, number, number, number, number, number][] = [];
    for (let b = 0; b < branches; b++) {
      const k = 0.3 + 0.7 * ((b + die()) / branches), [x0, y0] = point(k), long = reach * (0.36 - 0.17 * k) * (0.6 + 0.8 * die()) + 0.014;
      const across = b % 2 ? 1 : -1, up = 0.1 + 0.55 * die() + 0.25 * rise, a = b === branches - 1 ? 0.35 : across > 0 ? up : Math.PI * (0.18 + 0.3 * die()) + up;
      let x = x0, y = y0, d = a;
      const parts = 4;
      for (let p = 0; p < parts; p++) {
        d += around(0.35) + (0.45 - d) * 0.12;
        const nx = x + (Math.cos(d) * long) / parts, ny = y + (Math.sin(d) * long * 0.62) / parts;
        wood.push([x, y, nx, ny, 0.0026 * (1 - p / parts) + 0.0008, 0.0026 * (1 - (p + 1) / parts) + 0.0008]);
        x = nx; y = ny;
        const shoots = p === 0 ? 1 : 3;
        for (let s = 0; s < shoots; s++) {
          const w = d + around(1.1) + 0.25, l = 0.008 + 0.009 * die();
          const tx = x + Math.cos(w) * l, ty = y + Math.sin(w) * l * 0.8;
          wood.push([x, y, tx, ty, 0.0011, 0.0007]);
          twigs.push({ x: tx, y: ty, way: w * 0.5 + 0.75 + around(0.25), light: 0, low: ty - (y0 + 0.2 * long), size: 0.0165 * (0.82 + 0.4 * die()) });
        }
      }
    }
    for (const [ax, ay, bx, by, wa, wb] of wood) out.stroke(WOOD, shade * 0.6, 0, ax * side, ay, bx * side, by, wa, wb);
    for (let i = 0; i < steps; i++) {
      const wa = thick(i / steps), wb = thick((i + 1) / steps), ax = xs[i]! * side, bx = xs[i + 1]! * side, ay = ys[i]!, by = ys[i + 1]!;
      out.stroke(WOOD, shade * 0.72, 0, ax, ay, bx, by, wa, wb);
      out.stroke(WOOD, shade * 1.35, 0, ax, ay + wa * 0.2, bx, by + wb * 0.2, wa * 0.45, wb * 0.45);
      out.stroke(SNOW, 0.8, 0, ax, ay + wa * 0.55, bx, by + wb * 0.55, wa * 0.5, wb * 0.5);
    }
    // From the back and from below, so that the lit ones on top are in front.
    twigs.sort((a, b) => a.low - b.low);
    twigs.forEach((t, i) => brush(t.x * side, t.y, side > 0 ? t.way : Math.PI - t.way, shade * (0.42 + 0.72 * (i / twigs.length)), t.size));
  };
  const stem = () => {
    const parts = 48;
    for (let i = 0; i < parts; i++) {
      const a = mix(0.6, 0.975, i / parts), b = mix(0.6, 0.975, (i + 1) / parts), w = pineStem;
      out.stroke(WOOD, 0.52, 0, 0, a, 0, b, w(a), w(b));
      out.stroke(WOOD, 0.8, 0, -w(a) * 0.12, a, -w(b) * 0.12, b, w(a) * 0.4, w(b) * 0.4);
    }
  };
  limbs.sort((a, b) => a.deep - b.deep);
  for (const l of limbs) if (l.deep < 0) limb(l);
  stem();
  for (const l of limbs) if (l.deep >= 0) limb(l);
  // The top: a round, close cap of shoots.
  const cap = Array.from({ length: 34 }, () => { const a = die() * Math.PI, r = Math.sqrt(die()); return { x: Math.cos(a) * r * 0.052, y: 0.955 + Math.sin(a) * r * 0.05 }; }).sort((a, b) => a.y - b.y);
  cap.forEach((p, i) => brush(p.x, p.y, Math.PI / 2 - p.x * 14 + around(0.3), 0.3 + 0.36 * (i / cap.length), 0.016));
}

/** A Norway spruce: boughs all the way round the stem, longer and hanging more the lower down they are,
 *  that lift at their ends, and from each of them a curtain of twigs with short needles. */
function spruce(seed: number, out: Pile) {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v;
  type Bough = { at: number; x: number; deep: number; reach: number };
  const boughs: Bough[] = [];
  const many = 118;
  for (let i = 0; i < many; i++) {
    const k = i / (many - 1), at = 0.085 + 0.895 * k + around(0.006), a = i * 2.39996 + around(0.35);
    boughs.push({ at, x: Math.cos(a), deep: Math.sin(a), reach: (0.225 * (1 - at) ** 0.82 + 0.006) * (0.74 + 0.42 * die()) });
  }
  const stem = () => { out.stroke(WOOD, 0.42, 0, 0, -0.01, 0, 0.5, 0.021, 0.012); out.stroke(WOOD, 0.42, 0, 0, 0.5, 0, 0.99, 0.012, 0.0015); out.stroke(WOOD, 0.66, 0, -0.002, -0.01, 0, 0.5, 0.007, 0.004); };
  const bough = ({ at, x, deep, reach }: Bough) => {
    // Seen from a little below its middle: what comes toward the eye hangs in front of what is under it.
    const steps = Math.max(4, Math.round(reach / 0.0085)), old = 1 - at, sag = 0.35 + 0.45 * old + around(0.08), lift = 0.32 + 0.22 * old;
    // The lowest ones lie almost on the ground, and none goes into it.
    const spot = (s: number) => { const y = at + reach * (-sag * s + lift * s * s) - Math.max(0, deep) * reach * 0.16 * s; return [x * reach * s, y < 0.06 ? 0.03 + 0.03 * Math.exp((y - 0.06) / 0.03) : y] as const; };
    const light = mix(0.1, 0.62, clamp(0.5 + 0.5 * deep)) * (0.82 + 0.36 * die()), own = die();
    const spray = (px: number, py: number, s: number, way: number, longest: number, bright: number) => {
      const long = Math.min(longest, Math.max(0.006, (py - 0.008 - 0.012 * die()) / Math.max(0.2, -Math.sin(way))));
      const parts = Math.max(3, Math.round(long / 0.0052)), c = Math.cos(way), d = Math.sin(way);
      for (let p = parts; p >= 0; p--) {
        const k = p / parts, nx = px + c * long * k, ny = py + d * long * k, size = 0.0105 * (1 - 0.35 * k);
        const tone = clamp(bright * (1.1 - 0.62 * k) + 0.16 * s + around(0.07));
        out.needle(tone, own, nx, ny, way + 0.75 + around(0.2), size, size * 0.24);
        out.needle(tone * 0.86, own, nx, ny, way - 0.75 + around(0.2), size, size * 0.24);
        if (p === parts) out.needle(tone, own, nx, ny, way, size, size * 0.24);
      }
    };
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, [px, py] = spot(s), side = x < 0 ? -1 : 1, lean = Math.abs(x);
      // The twigs hang down from it, the longest in the middle of the bough.
      const long = (0.016 + 0.046 * old) * (0.55 + 0.75 * die()) * (1 - 0.62 * s * s) * (0.55 + 0.45 * Math.min(1, s * 4));
      const way = side > 0 ? -Math.PI / 2 + 0.2 + 0.5 * s * lean + around(0.22) : -Math.PI / 2 - 0.2 - 0.5 * s * lean + around(0.22);
      spray(px, py, s, way, long, light * 0.92);
      // One that comes toward the eye is seen from its end, and spreads to both sides.
      if (lean < 0.75) for (const o of [1, -1]) spray(px, py, s, -Math.PI / 2 + o * (0.95 + around(0.2)), (0.02 + 0.03 * old) * (1 - 0.45 * s) * (1.1 - lean), light * 1.05);
    }
    for (let i = 0; i <= steps; i++) {
      // And short ones stand out along the top of it, where the light is.
      const s = i / steps, [px, py] = spot(s), side = x < 0 ? 0 : Math.PI, lean_ = Math.abs(x);
      for (const o of [0.35, -0.35]) spray(px, py + 0.001, s, side + Math.PI + o * (side ? 1 : -1) + around(0.2), 0.011 * (1 - 0.3 * s), light * 1.28);
      if (i % 2 === 0 && die() < 0.8) {
        const [qx, qy] = spot(Math.min(1, s + 1.6 / steps));
        out.cushion(mix(0.42, 0.88, clamp(0.5 + 0.5 * deep)) + around(0.07), (px + qx) / 2, (py + qy) / 2 + 0.0015, (0.0105 + 0.006 * die() + 0.011 * (1 - lean_) * (0.4 + old)) * (1 - 0.35 * s), 0.0068 * (0.7 + 0.6 * die()) * (1 - 0.35 * s) * (0.6 + 0.6 * old), lean_ < 0.6 ? around(0.25) : Math.atan2(qy - py, qx - px) + (qx < px ? Math.PI : 0));
      }
    }
  };
  // The dark inside of the tree: twigs that have lost the light.
  for (let i = 0; i < 900; i++) {
    const at = 0.07 + 0.88 * die() ** 1.15, r = 0.1 * (1 - at) ** 0.9;
    out.needle(0.04 + 0.08 * die(), 0.5, around(r), at, -Math.PI / 2 + around(1), 0.03 * (1.15 - at), 0.0045);
  }
  const order = boughs.sort((a, b) => a.deep + a.at * 0.9 - (b.deep + b.at * 0.9));
  let stood = false;
  for (const b of order) {
    if (!stood && b.deep + b.at * 0.9 > 0.1) { stem(); stood = true; }
    bough(b);
  }
  for (let i = 0; i < 9; i++) out.needle(0.55, 0.5, 0, 0.955 + 0.004 * i, Math.PI / 2 + (i % 2 ? 0.5 : -0.5), 0.011, 0.002);
}

/** A silver birch: limbs that go steeply up and arch over only at their ends, each with side branches, and
 *  from all of them long thin twigs that hang, with small leaves. */
function birch(seed: number, out: Pile) {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v;
  type Line = [number, number][];
  type Part = { points: Line; thick: number; deep: number; tone: number; leaves: boolean };
  const parts: Part[] = [];
  const stem = (y: number) => clamp(y * 4) * 0.007 * Math.sin(y * 7 + seed) + clamp(y * 4) * 0.004 * Math.sin(y * 17 + seed * 2);
  const twig = (x: number, y: number, deep: number, long: number, way: number) => {
    const points: Line = [[x, y]], many = 7;
    let w = way;
    // Down, by the shorter way round.
    const down = Math.cos(way) < 0 ? (way > 0 ? 1.5 : -0.5) * Math.PI : -Math.PI / 2;
    for (let p = 0; p < many; p++) {
      w += (down - w) * 0.34 + around(0.13);
      points.push([(x += (Math.cos(w) * long) / many), (y += (Math.sin(w) * long) / many)]);
    }
    parts.push({ points, thick: 0.0015, deep: deep + around(0.35), tone: 0.24, leaves: true });
  };
  /** A branch from a place, that way, which gives off smaller ones and then the hanging twigs. */
  const branch = (x: number, y: number, way: number, long: number, thick: number, deep: number, level: number) => {
    const steps = level ? 7 : 11, points: Line = [[x, y]], side = Math.cos(way) < 0 ? -1 : 1;
    let w = side > 0 ? way : Math.PI - way;
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      w -= (level ? 0.16 : 0.035 + 0.2 * k * k) + around(0.12);
      x += (side * Math.cos(w) * long) / steps;
      y += (Math.sin(w) * long) / steps;
      points.push([x, y]);
      if (!level && s > 1 && s < steps) {
        const out_ = die() < 0.62 ? 1 : -1, off = w + out_ * (0.35 + 0.4 * die()) * -1;
        const a = side > 0 ? off : Math.PI - off;
        branch(x, y, a, long * (0.5 - 0.26 * k) * (0.7 + 0.6 * die()), thick * 0.42, deep + around(0.4), 1);
      }
      if (level ? s > 1 : k > 0.35) for (let h = 0; h < (s === steps ? 4 : 2); h++) twig(x, y, deep, 0.03 + 0.062 * die(), (side > 0 ? w : Math.PI - w) + around(1));
    }
    parts.push({ points, thick, deep, tone: level ? 0.36 : 0.6, leaves: false });
  };
  const many = 21;
  for (let i = 0; i < many; i++) {
    const k = i / (many - 1), at = mix(0.3, 0.9, k ** 0.95) + around(0.012), deep = around(1);
    // How far it goes to a side is how much of it is seen from the side.
    const aside = Math.sin(i * 2.39996 + seed), full = Math.sin(Math.PI * clamp(0.3 + 0.62 * k));
    const lean = (0.18 + 0.5 * (1 - k)) * aside + around(0.08);
    branch(stem(at), at, Math.PI / 2 - lean, (0.11 + 0.2 * full) * (0.8 + 0.35 * die()) * (1 - 0.35 * k), 0.0078 * (1.1 - 0.75 * k), deep, 0);
  }
  const line = ({ points, thick, tone, leaves }: Part) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!, w = (j: number) => thick * (1 - 0.8 * (j / (points.length - 1)));
      out.stroke(WOOD, tone, 0, ax, ay, bx, by, w(i - 1), w(i));
      // Snow stays on what is level enough, and only on the thicker wood.
      if (!leaves && Math.abs(bx - ax) > 0.35 * Math.abs(by - ay)) out.stroke(SNOW, 0.75, 0, ax, ay + w(i) * 0.5, bx, by + w(i) * 0.5, w(i - 1) * 0.6 + 0.0004, w(i) * 0.6 + 0.0004);
    }
  };
  const leaves = ({ points, deep }: Part) => {
    const own0 = die(), n = points.length, count = 15;
    for (let i = 1; i < count; i++) {
      const s = Math.min(n - 1.001, (i / count) * (n - 1)), j = Math.floor(s), a = points[j]!, b = points[j + 1]!;
      const x = mix(a[0], b[0], s - j) + around(0.006), y = mix(a[1], b[1], s - j) + around(0.003), way = -Math.PI / 2 + around(1.1), long = 0.0108 * (0.7 + 0.5 * die()), wide = long * 0.68;
      const c = Math.cos(way), d = Math.sin(way), tone = clamp(mix(0.12, 0.6, clamp(0.5 + 0.5 * deep)) + 0.34 * (y - 0.62) + 0.26 * (0.5 - s / n) + around(0.16)), own = clamp(0.35 * own0 + 0.65 * die());
      const mx = x + c * long * 0.4, my = y + d * long * 0.4;
      // One half of a leaf is turned more to the light than the other.
      out.tri(LEAF, clamp(tone + 0.07), own, x, y, mx - (d * wide) / 2, my + (c * wide) / 2, x + c * long, y + d * long);
      out.tri(LEAF, clamp(tone - 0.07), own, x, y, mx + (d * wide) / 2, my - (c * wide) / 2, x + c * long, y + d * long);
    }
  };
  parts.sort((a, b) => a.deep - b.deep);
  let stood = false;
  for (const p of parts) {
    if (!stood && p.deep > -0.1) {
      stood = true;
      for (let i = 0; i < 28; i++) { const a = mix(-0.01, 0.97, i / 28), b = mix(-0.01, 0.97, (i + 1) / 28), w = (y: number) => 0.0195 * (1.04 - y) + 0.012 * Math.exp(-Math.max(0, y) * 45); out.stroke(WOOD, 0.95, 0, stem(a), a, stem(b), b, w(a), w(b)); }
    }
    line(p);
    if (p.leaves) leaves(p);
  }
}

const SEEDS = { pine: [11, 47], spruce: [5, 23], birch: [3, 19] };
/** Every tree, in the order of the texture's layers, each of which has two: its wood and its leaves in the
 *  first, and the snow on it and what each leaf has to itself in the second. */
const KINDS: { grow: (out: Pile) => void; frame: Frame; sheds?: boolean }[] = [
  ...SEEDS.pine.map((s) => ({ grow: (out: Pile) => pine(s, out), frame: PINE_FRAME })),
  ...SEEDS.spruce.map((s) => ({ grow: (out: Pile) => spruce(s, out), frame: SPRUCE_FRAME })),
  ...SEEDS.birch.map((s) => ({ grow: (out: Pile) => birch(s, out), frame: BIRCH_FRAME, sheds: true })),
];
/** Where on each pine there is a bare piece of limb to sit on: the lower ones, near the stem and in front of it. */
export const SEATS: Seat[][] = SEEDS.pine.map((seed) => limbsOf(seed).slice(0, 9).filter((l) => l.reach > 0.13 && l.deep > -0.6)
  .map((l) => { const [x, y] = along(l, 0.17); return { x: x * l.side, y: y + 0.5 * limbThick(l.reach, 0.17) }; })
  // No two so close that those who sit there would be in each other's way.
  .filter((seat, i, all) => all.slice(0, i).every((other) => Math.hypot(other.x - seat.x, other.y - seat.y) > 0.045)));
/** How many corners a tree has, for the tests. */
export function cornersOf(i: number): number[] { const out = new Pile(); KINDS[i]!.grow(out); return out.corners; }
export const TREES = KINDS.length;

const glsl = (f: Frame) => `vec3(${[f.wide, f.low, f.high].map((v) => v.toFixed(3)).join(", ")})`;
/** Draws a grown tree in a scene that has the shared parts. */
export const GROWN_TREES = `precision highp sampler2DArray;
uniform sampler2DArray uTrees;
const int PINE = 0, SPRUCE = 1, BIRCH = 2;
// q is a place on the tree, which is 1 tall with its foot at 0; which is what one of its kind it is, and px how
// large a pixel is on it. The light: toSun is which way the sun is from it, -1 to 1 and 0 where it is right
// behind, and behind how much its light comes through from there. warm is a colour of the tree's own.
void grown(inout vec4 c, vec2 q, int kind, float which, float px, float toSun, float behind, vec3 shade_, vec3 air_, float haze, float warm) {
  vec3 f = kind == PINE ? ${glsl(PINE_FRAME)} : kind == SPRUCE ? ${glsl(SPRUCE_FRAME)} : ${glsl(BIRCH_FRAME)};
  vec2 at = vec2(0.5 + 0.5 * q.x / f.x, (q.y - f.y) / f.z);
  if (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) return;
  float side = float(textureSize(uTrees, 0).x), lod = max(0.0, log2(px * side / sqrt(2.0 * f.x * f.z)) - 0.6), n = 2.0 * (float(kind) * ${EACH}.0 + which);
  vec4 A = textureLod(uTrees, vec3(at, n), lod), B = textureLod(uTrees, vec3(at, n + 1.0), lod);
  // How much of the tree there is a little way off, up and toward the sun: what is under much of it is in
  // shade, and at its thin edges a sun behind it shines through.
  float over_ = textureLod(uTrees, vec3(at + vec2(0.02 * toSun, 0.03), n), lod + max(0.0, log2(side / 40.0) - lod)).a;
  float high = smoothstep(8.0, 40.0, a), lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  float facing = 0.5 + 0.5 * clamp(q.x / (0.45 * f.x), -1.0, 1.0) * toSun, open_ = 1.0 - 0.55 * smoothstep(0.35, 0.95, over_);
  float t = B.b / max(B.a, 0.01), w = A.r / max(A.g, 0.01), l = A.b / max(A.a, 0.01);
  // Its wood: the thin red bark of a pine, the grey brown of a spruce, and of a birch white on the stem and brown on the twigs.
  float mark = smoothstep(0.6, 0.72, noise(vec2(q.x * 60.0 + warm * 9.0, q.y * 62.0))) + 1.0 - smoothstep(0.0, 0.1, q.y);
  vec3 bark = kind == PINE ? vec3(0.62, 0.33, 0.17) : kind == SPRUCE ? vec3(0.27, 0.2, 0.16) : mix(vec3(0.3, 0.2, 0.19), mix(vec3(0.84, 0.83, 0.79), vec3(0.1, 0.09, 0.08), min(mark, 1.0)), smoothstep(0.5, 0.85, w));
  bark = lit(bark * (0.35 + 0.8 * w), 0.08 + (0.75 * facing * abs(toSun) + 0.35 * high) * open_ + 0.3 * behind * lowSun);
  // The scene draws the lower stem of a pine itself, and this one comes out of it.
  lay(c, mix(bark, air_, haze), A.g * (kind == PINE && abs(q.x) < 0.0155 * (1.0 - 0.5 * q.y) * (1.0 - 0.8 * smoothstep(0.64, 0.95, q.y)) ? smoothstep(0.62, 0.74, q.y) : 1.0));
  float on = A.a;
  vec3 low_, mid_, top_;
  if (kind == BIRCH) {
    vec3 green = mix(mix(vec3(0.2, 0.34, 0.07), leaf, 0.35), vec3(0.36, 0.5, 0.14), 0.7 * uYear.w);
    vec3 gold = mix(vec3(0.72, 0.42, 0.06), vec3(0.92, 0.72, 0.13), t);
    // They do not all turn on one day, nor fall.
    green = mix(green, gold, smoothstep(0.0, 0.3, uYear.y * 1.3 - 0.3 * t));
    low_ = green * 0.32; mid_ = green * 0.72; top_ = green * 1.3;
    on *= smoothstep(0.0, 0.15, t + 0.15 - 1.2 * uYear.z);
  } else if (kind == PINE) { low_ = vec3(0.022, 0.056, 0.046); mid_ = vec3(0.075, 0.145, 0.085); top_ = vec3(0.2, 0.29, 0.13); }
  else { low_ = vec3(0.014, 0.038, 0.032); mid_ = vec3(0.05, 0.11, 0.062); top_ = vec3(0.135, 0.225, 0.095); }
  l = clamp(l * (0.72 + 0.5 * open_), 0.0, 1.0);
  vec3 ink = mix(mix(low_, mid_, smoothstep(0.08, 0.4, l)), top_, smoothstep(0.38, 0.85, l)) * (0.84 + 0.32 * (kind == BIRCH ? t : warm));
  ink = mix(ink, ink * vec3(1.5, 1.15, 0.65), 0.7 * lowSun * facing * abs(toSun));
  ink = lit(ink, 0.14 + 0.16 * lowSun + (0.95 * facing * abs(toSun) + 0.6 * high + 0.2 * behind) * open_ * (0.3 + 0.8 * l));
  // Against a low sun the edge of the tree glows, and birch leaves let the light through.
  ink += key * (kind == BIRCH ? vec3(0.8, 0.75, 0.2) : vec3(1.0, 0.84, 0.42)) * behind * lowSun * (1.0 - smoothstep(0.15, 0.7, over_)) * (0.16 + 0.5 * l);
  if (kind == BIRCH) ink += lit(mid_ * vec3(1.3, 1.15, 0.5), 1.0) * behind * (0.25 + 0.5 * l) * (1.0 - high) * smoothstep(0.0, 6.0, a);
  lay(c, mix(ink, air_, haze), on);
  // Snow, blue in the shade and white where the light is.
  float s = B.r / max(B.g, 0.01);
  lay(c, mix(mix(shade_ * (0.55 + 0.5 * s), white, clamp((0.1 + 0.5 * facing * abs(toSun) + 0.4 * high) * open_ * s * 1.3, 0.0, 1.0)), air_, haze), B.g * uYear.x);
}
`;

const PLACE = `layout(location = 0) in vec4 aAt; layout(location = 1) in float aOwn;
uniform vec3 uFrame; uniform float uPass, uSheds; flat out vec4 vInk;
void main() {
  // The passes are wood, leaves, snow, and what each leaf has to itself. What is in front of a thing
  // hides it, and what belongs to a later pass is left out, so that a bare birch has all its twigs.
  float of_ = uPass > 2.5 ? 1.0 : uPass;
  vInk = vec4(vec2(uPass > 2.5 ? aOwn : aAt.w, 1.0), vec2(uPass > 2.5 ? aOwn : aAt.w, 1.0)) * (aAt.z == of_ ? 1.0 : 0.0);
  // Where the leaves fall, the snow lies on the wood behind them.
  gl_Position = aAt.z > of_ || uSheds * of_ == 2.0 && aAt.z == 1.0 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(aAt.x / uFrame.x, (aAt.y - uFrame.y) / uFrame.z * 2.0 - 1.0, 0.0, 1.0);
}`;
const FILL = `flat in vec4 vInk; out vec4 oColour; void main() { oColour = vInk; }`;

/** Paints the trees to a texture of their own, one at each call. */
export class Trees {
  readonly texture: WebGLTexture;
  #gl: GL;
  #program: WebGLProgram;
  #next = 0;
  readonly side: number;
  constructor(gl: GL, unit: number, side: number) {
    this.#gl = gl;
    this.side = side;
    const p = (this.#program = gl.createProgram()!);
    for (const [kind, source] of [[gl.VERTEX_SHADER, PLACE], [gl.FRAGMENT_SHADER, FILL]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    this.texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(side)) + 1, gl.RGBA8, side, side, TREES * 2);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
  }
  /** Paints the next one. True when all are there. */
  grow(unit: number): boolean {
    if (this.#next >= TREES) return true;
    const gl = this.#gl, i = this.#next++, { grow, frame, sheds } = KINDS[i]!, side = this.side, pile = new Pile();
    grow(pile);
    const was = gl.getParameter(gl.VIEWPORT) as Int32Array, rows = gl.createVertexArray(), data = gl.createBuffer();
    gl.bindVertexArray(rows);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pile.corners), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    // Drawn with several samples to a point and evened out, or the needles would be jagged.
    const many = gl.createFramebuffer(), store = gl.createRenderbuffer(), one = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(8, gl.getParameter(gl.MAX_SAMPLES) as number), gl.RGBA8, side, side);
    gl.viewport(0, 0, side, side);
    gl.useProgram(this.#program);
    gl.uniform3f(gl.getUniformLocation(this.#program, "uFrame"), frame.wide, frame.low, frame.high);
    gl.uniform1f(gl.getUniformLocation(this.#program, "uSheds"), sheds ? 1 : 0);
    for (const layer of [0, 1]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, many);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [pass, low] of layer ? [[2, true], [3, false]] as const : [[0, true], [1, false]] as const) {
        gl.colorMask(low, low, !low, !low);
        gl.uniform1f(gl.getUniformLocation(this.#program, "uPass"), pass);
        gl.drawArrays(gl.TRIANGLES, 0, pile.corners.length / 5);
      }
      gl.colorMask(true, true, true, true);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one);
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.texture, 0, i * 2 + layer);
      gl.blitFramebuffer(0, 0, side, side, 0, 0, side, side, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.deleteVertexArray(rows);
    gl.deleteBuffer(data);
    gl.deleteFramebuffer(many);
    gl.deleteFramebuffer(one);
    gl.deleteRenderbuffer(store);
    gl.viewport(was[0]!, was[1]!, was[2]!, was[3]!);
    if (this.#next < TREES) return false;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE0);
    gl.deleteProgram(this.#program);
    return true;
  }
}
