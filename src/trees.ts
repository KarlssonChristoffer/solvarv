import { samples, type GL } from "./gl.js";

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
export const PINE_FRAME: Frame = { wide: 0.38, low: 0.44, high: 0.64 };
export const YOUNG_FRAME: Frame = { wide: 0.3, low: -0.035, high: 1.095 };
export const SPRUCE_FRAME: Frame = { wide: 0.29, low: -0.04, high: 1.06 };
export const BIRCH_FRAME: Frame = { wide: 0.38, low: -0.03, high: 1.07 };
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
    if (what !== LEAF) { bx += ny * wb * 0.7; by -= nx * wb * 0.7; }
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
    const many = 12, c = Math.cos(tilt), s = Math.sin(tilt);
    const at = (i: number) => { const a = (i / many) * TAU, u = Math.cos(a) * wide, v = Math.sin(a) * (Math.sin(a) < 0 ? high * 0.35 : high); return [x + u * c - v * s, y + u * s + v * c] as const; };
    for (let i = 0; i < many; i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1);
      this.tri(SNOW, clamp(tone + 0.18 * Math.sin(((i + 0.5) / many) * TAU)), 0, x, y, ax, ay, bx, by);
    }
  }
}

/** A low drift of snow round the foot of a tree. */
function drift(out: Pile, die: () => number, wide: number) {
  for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * 2; out.cushion(0.5 + 0.3 * die(), x * wide, 0.001, wide * (0.34 + 0.2 * die()), wide * (0.34 - 0.2 * x * x) * (0.7 + 0.5 * die())); }
}

/** And what lies against the foot itself, in front of it. */
function collar(out: Pile, die: () => number, wide: number) {
  for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * 2; out.cushion(0.55 + 0.25 * die(), x * wide, -0.002 + 0.004 * die(), wide * (0.45 + 0.25 * die()), wide * (0.5 + 0.35 * die()) * (1 - 0.6 * x * x)); }
}

/** A place on a limb of a pine that is free to sit on, on its upper side. */
export interface Seat { x: number; y: number }
/** What makes one old pine unlike another: where its crown starts and ends, how far and how it spreads, if it
 *  grows out to one side, if its stem is split in two, and how much of it has died. */
interface Habit { seed: number; many: number; low: number; top: number; reach: number; wide: (k: number) => number; aside: number; fork: number; bend: number; dead: number }
// The scene has six old pines, and each of them is one of these, from the west to the east.
const HABITS: Habit[] = [
  // One in its best years, with a round crown.
  { seed: 11, many: 15, low: 0.6, top: 0.95, reach: 1, wide: (k) => Math.sin(Math.PI * clamp(0.3 + 0.66 * k)) ** 0.8, aside: 0, fork: 0, bend: 0.02, dead: 1 },
  // A very old one with a flat top, which leans out to one side.
  { seed: 29, many: 11, low: 0.65, top: 0.925, reach: 0.84, wide: (k) => 0.5 + 0.55 * k, aside: 0.42, fork: 0, bend: 0.05, dead: 3 },
  // One whose top once broke, so that two went on from there.
  { seed: 47, many: 17, low: 0.61, top: 0.96, reach: 0.82, wide: (k) => Math.sin(Math.PI * clamp(0.32 + 0.6 * k)) ** 0.7, aside: 0, fork: 0.085, bend: 0, dead: 2 },
  // One that is still growing, broad below and pointed.
  { seed: 61, many: 18, low: 0.585, top: 0.965, reach: 0.88, wide: (k) => 1 - 0.8 * k, aside: 0.12, fork: 0, bend: -0.022, dead: 2 },
  // One that the wind has thinned on one side.
  { seed: 101, many: 13, low: 0.64, top: 0.94, reach: 0.78, wide: (k) => Math.sin(Math.PI * clamp(0.38 + 0.5 * k)) ** 0.8, aside: -0.4, fork: 0, bend: -0.045, dead: 4 },
  // One that grew up close among others: a small crown high up, dead boughs under it, and a dry top over it.
  { seed: 83, many: 12, low: 0.71, top: 0.93, reach: 0.72, wide: (k) => Math.sin(Math.PI * clamp(0.22 + 0.62 * k)) ** 0.9, aside: -0.15, fork: 0, bend: -0.03, dead: 7 },
];
interface Limb { side: number; base: number; reach: number; deep: number; rise: number; xs: number[]; ys: number[] }
const LIMB = 18;
/** Along a limb, 0 at the stem to 1 at its end: how far out and up it is there, and how thick. */
const along = ({ xs, ys }: Limb, k: number) => { const s = clamp(k) * LIMB, i = Math.min(LIMB - 1, Math.floor(s)); return [mix(xs[i]!, xs[i + 1]!, s - i), mix(ys[i]!, ys[i + 1]!, s - i)] as const; };
const limbThick = (reach: number, k: number) => 0.0092 * (0.5 + 2.1 * reach) * (1 - 0.86 * k ** 0.8) + 0.001;
/** Where the stem is, how far up: it is at 0 as far as the scene draws it. `half` is which of two it is. */
const stemX = ({ bend, fork }: Habit, y: number, half: number) => { const k = clamp((y - 0.7) / 0.27); return bend * k * k * (3 - 2 * k) + half * fork * k ** 0.72; };

/** The limbs of a pine, from the lowest up. */
function limbsOf(habit: Habit): Limb[] {
  const { seed, many, low, top, wide, aside, fork } = habit;
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v;
  return Array.from({ length: many }, (_, i) => {
    const k = i / (many - 1), at = mix(low, top, k ** 0.9) + around(0.022), deep = around(1), side = (i % 2 ? 1 : -1) * (i % 5 === 4 ? -1 : 1);
    const half = fork && at > 0.71 ? (i % 4 < 2 ? 1 : -1) : 0, rise = mix(0.12, wide(1) > 0.8 ? 0.3 : 0.75, k) + around(0.16);
    // One that comes toward the eye, or goes from it, does not reach as far to its side, and nor does one that has the other stem in its way.
    const reach = Math.min(0.28, (0.05 + 0.2 * wide(k)) * habit.reach * (0.62 + 0.62 * die()) * (1 - 0.5 * Math.abs(deep) ** 1.6) * (1 + side * aside) * (half && half !== side ? 0.55 : 1));
    // Out from the stem, down a little at first, and then up: crooked, as each year's shoot took its own way.
    const xs = [0], ys = [at - 0.03 * (1 - rise)];
    let way = mix(-0.1, 0.9, rise), turn = 0;
    for (let s = 1; s <= LIMB; s++) {
      turn = turn * 0.5 + around(0.15);
      way += (mix(0.1, -0.05, rise) + ((wide(1) > 0.8 ? 0.12 : 0.3) - way) * (wide(1) > 0.8 ? 0.36 : 0.2)) / 2 + turn;
      xs.push(xs[s - 1]! + ((Math.cos(way) * reach) / LIMB) * 1.08);
      ys.push(ys[s - 1]! + ((Math.sin(way) * reach) / LIMB) * 1.08);
    }
    return { side, base: stemX(habit, ys[0]!, half), reach, deep, rise, xs, ys };
  });
}

/** How wide the stem of a pine is, `t` of the way up. The scene draws the lower part of it as wide. */
export const pineStem = (t: number) => { const k = clamp((t - 0.64) / 0.31); return 0.034 * (1 - 0.5 * t) * (1 - 0.8 * k * k * (3 - 2 * k)); };

/** Draws the brushes of long needles at the ends of a pine's twigs. */
const brushes = (die: () => number, out: Pile) => {
  const around = (v: number) => (die() - 0.5) * 2 * v;
  return (x: number, y: number, way: number, light: number, size: number, snowy = true) => {
    const own = die(), count = 30;
    // Those underneath first, dark, and then the ones on top that the sky reaches.
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1), spread = (i % 2 ? 1 : -1) * (1 - k) * 1.75 + around(0.3);
      const a = way + spread, up = Math.sin(a);
      out.needle(clamp(light * (0.45 + 0.75 * k) + 0.2 * up + around(0.17)), own, x + around(0.002), y + around(0.002), a, size * (0.55 + 0.45 * die()), size * 0.056);
    }
    // Snow lies in the brush, and the needles stand up through it.
    if (snowy && light > 0.3 && die() < 0.3) {
      out.cushion(0.55 + 0.4 * light + around(0.08), x + around(0.002), y + size * 0.2, size * (0.75 + 0.75 * die()), size * (0.36 + 0.24 * die()), around(0.25));
      for (let i = 0; i < 4; i++) out.needle(clamp(light * 0.7 + around(0.08)), own, x + around(size * 0.35), y + size * 0.1, way * 0.4 + 0.94 + around(0.9), size * (0.6 + 0.35 * die()), size * 0.075);
    }
  };
};

interface Shoot { x: number; y: number; way: number; size: number }
/** Draws one bunch of a pine's brushes, all that grow at the end of one branch, and the snow it carries: one load
 *  that follows the top of the bunch, thick in the middle and gone toward its ends, with needles through it. */
const bunches = (die: () => number, out: Pile) => {
  const around = (v: number) => (die() - 0.5) * 2 * v, brush = brushes(die, out);
  return (shoots: Shoot[], light: number) => {
    if (!shoots.length) return;
    const xs = shoots.map((s) => s.x), ys = shoots.map((s) => s.y), left = Math.min(...xs), right = Math.max(...xs), low = Math.min(...ys), high = Math.max(...ys);
    shoots.sort((a, b) => a.y - b.y);
    for (const s of shoots) brush(s.x, s.y, s.way, light * (0.5 + 0.75 * (high > low ? (s.y - low) / (high - low) : 1)) + around(0.05), s.size, false);
    if (die() < 0.3) return;
    // The top of the bunch from one side to the other, evened out, as snow bridges what is small.
    const n = Math.max(4, Math.round((right - left) / 0.0042)), size = shoots[0]!.size;
    const raw = Array.from({ length: n + 1 }, (_, i) => { const x = mix(left, right, i / n); return Math.max(...shoots.map((s) => s.y - 9 * (s.x - x) ** 2 / size)); });
    const from = 0.4 * die() ** 2, to = 1 - 0.4 * die() ** 2, heavy = size * (0.14 + 0.6 * die()), lump = die() * 9;
    for (let i = 0; i <= n; i++) {
      const k = i / n; if (k < from || k > to) continue;
      const load = Math.sin(Math.PI * clamp((k - from) / (to - from))) ** 0.6 * (0.75 + 0.35 * Math.sin(i * 1.1 + lump));
      let y = 0;
      for (let o = -3; o <= 3; o++) y += raw[Math.min(n, Math.max(0, i + o))]! / 7;
      if (load > 0.12) out.cushion(clamp(0.5 + 0.45 * light + around(0.05)), mix(left, right, k), y + size * 0.3, 0.0068 + 0.0032 * load, Math.min(heavy * load, 0.0095) + 0.001, 0);
    }
    for (const s of shoots) if (die() < 0.8) for (let i = 0; i < 6; i++) out.needle(clamp(light * 0.7 + around(0.1)), die(), s.x + around(size * 0.3), s.y - size * 0.05, -Math.PI / 2 + around(1.5), size * (0.4 + 0.4 * die()), size * 0.055);
  };
};

/** A Scots pine from where its crown begins: a few crooked limbs with sky between them, each with its
 *  twigs spread in a flat layer, and at the end of every twig a brush of long needles. */
function pine(habit: Habit, out: Pile) {
  const die = dice(habit.seed + 1000), around = (v: number) => (die() - 0.5) * 2 * v, limbs = limbsOf(habit), bunch = bunches(die, out);
  const limb = (own: Limb) => {
    const { side, base, reach, deep, rise, xs, ys } = own, steps = LIMB, out_ = (x: number) => base + side * x, shade = mix(0.36, 0.62, (deep + 1) / 2);
    const thick = (k: number) => limbThick(reach, k), point = (k: number) => along(own, k);
    // Its branches go off to both sides of it. Each forks, is bare near the limb and carries one bunch at its end,
    // and the bunches are of all sizes with sky between them.
    const grown: { low: number; shoots: Shoot[] }[] = [];
    const branches = Math.round(4 + reach * 27);
    const wood: [number, number, number, number, number, number][] = [];
    for (let b = 0; b < branches; b++) {
      const last = b === branches - 1, k = last ? 1 : 0.3 + 0.68 * ((b + die()) / branches), [x0, y0] = point(k), big = 0.45 + 1.05 * die() ** 1.3, long = (reach * (0.36 - 0.16 * k) + 0.014) * big;
      const up = -0.3 + 1.2 * die() + 0.2 * rise, start = last ? 0.3 : b % 3 ? up : Math.PI * (0.2 + 0.32 * die()) + up, shoots: Shoot[] = [];
      const fork = (x: number, y: number, way: number, length: number, thick_: number, level: number) => {
        let d = way;
        const parts = 4;
        for (let p = 0; p < parts; p++) {
          d += around(0.4) + (0.5 - d) * 0.12;
          const nx = x + (Math.cos(d) * length) / parts, ny = y + (Math.sin(d) * length * 0.78) / parts;
          wood.push([x, y, nx, ny, thick_ * (1 - (0.7 * p) / parts), thick_ * (1 - (0.7 * (p + 1)) / parts)]);
          x = nx; y = ny;
          if (level && p === 1) fork(x, y, d + (die() < 0.5 ? 1 : -1) * (0.55 + 0.4 * die()), length * (0.45 + 0.25 * die()), thick_ * 0.6, level - 1);
          if (p < 2) continue;
          for (let s = 0; s < 3; s++) {
            const w = d + around(1.25) + 0.15, l = 0.006 + 0.01 * die(), tx = x + Math.cos(w) * l, ty = y + Math.sin(w) * l;
            wood.push([x, y, tx, ty, 0.0012, 0.0007]);
            const turned = w * 0.6 + 0.6 + around(0.35);
            shoots.push({ x: out_(tx), y: ty, way: side > 0 ? turned : Math.PI - turned, size: 0.0168 * (0.7 + 0.55 * die()) });
          }
        }
      };
      fork(x0, y0, start, long, 0.0029, 1);
      grown.push({ low: y0 + 0.4 * long * Math.sin(start), shoots });
    }
    for (const [ax, ay, bx, by, wa, wb] of wood) out.stroke(WOOD, shade * 0.6, 0, out_(ax), ay, out_(bx), by, wa, wb);
    // Snow lies along it in lengths, thicker and thinner, and starts where it is clear of the stem.
    const clear = pineStem(ys[0]!) * 0.62, ends = around(9);
    const lying = (i: number) => (xs[i]! < clear ? 0 : thick(i / steps) * clamp(0.75 * Math.sin((i + ends) * 0.55) + 0.55, 0, 1) * Math.min(1, (xs[i]! - clear) / 0.012));
    for (let i = 0; i < steps; i++) {
      const wa = thick(i / steps), wb = thick((i + 1) / steps), ax = out_(xs[i]!), bx = out_(xs[i + 1]!), ay = ys[i]!, by = ys[i + 1]!, sa = lying(i), sb = lying(i + 1);
      out.stroke(WOOD, shade * 0.72, 0, ax, ay, bx, by, wa, wb);
      out.stroke(WOOD, shade * 1.35, 0, ax, ay + wa * 0.2, bx, by + wb * 0.2, wa * 0.45, wb * 0.45);
      if (sa + sb > 0.0008) out.stroke(SNOW, 0.8, 0, ax, ay + wa * 0.4 + sa * 0.25, bx, by + wb * 0.4 + sb * 0.25, sa * 0.8, sb * 0.8);
    }
    // From the back and from below, so that the lit ones on top are in front. Each has its own share of the light.
    grown.sort((a, b) => a.low - b.low);
    grown.forEach(({ shoots }, i) => bunch(shoots, shade * (0.55 + 0.5 * (i / grown.length) + around(0.16))));
  };
  const halves = habit.fork ? [-1, 1] : [0];
  const stem = () => {
    const parts = 48, w = (y: number) => pineStem(y) * (habit.fork ? mix(1, 0.72, clamp((y - 0.69) / 0.07)) : 1);
    // The boughs that have died under the crown, and the dry top of one that has begun to die from above.
    for (let i = 0; i < habit.dead; i++) {
      const y = habit.low - 0.02 - 0.012 * i * (1 + die()), side = die() < 0.5 ? -1 : 1, long = 0.03 + 0.055 * die(), dip = around(0.4);
      if (y < 0.57) continue;
      let x = 0, h = y, way = dip;
      for (let p = 0; p < 9; p++) {
        const nx = x + (Math.cos(way) * long) / 9, ny = h + (Math.sin(way) * long) / 9, w = (q: number) => 0.0042 * (1 - q / 9) ** 0.8 + 0.0005;
        out.stroke(WOOD, 0.3, 0, side * x, h, side * nx, ny, w(p), w(p + 1));
        if (p > 2 && die() < 0.55) { const o = way + (die() < 0.5 ? 1 : -1) * (0.5 + 0.4 * die()), l = long * 0.24 * (0.5 + die()); out.stroke(WOOD, 0.3, 0, side * nx, ny, side * (nx + Math.cos(o) * l), ny + Math.sin(o) * l, 0.0015, 0.0005); }
        x = nx; h = ny; way += 0.05 + around(0.16);
      }
    }
    if (habit.dead > 5) {
      const x = stemX(habit, 0.95, 0);
      out.stroke(WOOD, 0.3, 0, x, 0.93, x - 0.007, 1, 0.0075, 0.004);
      out.stroke(WOOD, 0.3, 0, x - 0.007, 1, x + 0.004, 1.045, 0.004, 0.001);
      for (const [y, dx, dy] of [[0.985, 0.035, 0.014], [1.005, -0.03, 0.02], [1.022, 0.02, 0.012]] as const) { out.stroke(WOOD, 0.3, 0, x - 0.004, y, x + dx * 0.6, y + dy * 0.3, 0.0026, 0.0018); out.stroke(WOOD, 0.3, 0, x + dx * 0.6, y + dy * 0.3, x + dx, y + dy, 0.0018, 0.0007); }
    }
    for (const half of halves) for (let i = 0; i < parts; i++) {
      const a = mix(0.6, habit.top - 0.004, i / parts), b = mix(0.6, habit.top - 0.004, (i + 1) / parts), xa = stemX(habit, a, half), xb = stemX(habit, b, half);
      out.stroke(WOOD, 0.52, 0, xa, a, xb, b, w(a), w(b));
      out.stroke(WOOD, 0.8, 0, xa - w(a) * 0.12, a, xb - w(b) * 0.12, b, w(a) * 0.4, w(b) * 0.4);
    }
  };
  limbs.sort((a, b) => a.deep - b.deep);
  for (const l of limbs) if (l.deep < 0) limb(l);
  stem();
  for (const l of limbs) if (l.deep >= 0) limb(l);
  // The top: a few short boughs that go up and out, none as high as the next.
  for (const half of halves) {
    const x0 = stemX(habit, 0.96, half), flat = habit.wide(1) > 0.8 ? 1.7 : 1, many = 6 + Math.round(2 * flat);
    const tops = Array.from({ length: many }, (_, i) => ({ a: mix(0.12, 0.88, i / (many - 1)) * Math.PI + around(0.12), far: 0.45 + 0.6 * die() })).sort((a, b) => Math.sin(a.a) * a.far - Math.sin(b.a) * b.far);
    const y0 = habit.top - 0.012, ends = tops.map(({ a, far }) => [Math.cos(a) * 0.052 * far * flat, (Math.sin(a) * 0.056 * far) / Math.sqrt(flat)] as const);
    // Each leaves the stem at a height of its own, and turns up on its way. All their wood is behind all their needles.
    for (const [ex, ey] of ends) {
      const from = y0 - 0.008 - 0.055 * die(), xf = stemX(habit, from, half), mx = xf + 0.6 * ex, my = mix(from, y0 + ey, 0.38);
      out.stroke(WOOD, 0.45, 0, xf, from, mx, my, 0.0036, 0.0024);
      out.stroke(WOOD, 0.45, 0, mx, my, x0 + ex, y0 + ey, 0.0024, 0.0012);
    }
    ends.forEach(([ex, ey], n) => bunch(Array.from({ length: 7 }, () => ({ x: x0 + ex + around(0.019), y: y0 + ey + around(0.013), way: tops[n]!.a * 0.6 + 0.63 + around(0.7), size: 0.0165 * (0.75 + 0.5 * die()) })), 0.4 + 0.25 * (n / many) + around(0.07)));
  }
}

/** A young pine: boughs in rings, one ring to a year, that point upward, green almost to the ground. */
function young(seed: number, out: Pile) {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v, brush = brushes(die, out);
  const sway = (y: number) => 0.012 * Math.sin(y * 5 + seed), rings = 10, boughs: { at: number; x: number; deep: number; long: number }[] = [];
  for (let i = 0; i < rings; i++) {
    const at = 0.2 + 0.74 * (i / rings) ** 0.95 + around(0.012), many = 5 + Math.floor(die() * 2), first = die() * TAU;
    for (let b = 0; b < many; b++) { const a = first + (b / many) * TAU + around(0.3); if (die() < 0.88) boughs.push({ at: at + around(0.008), x: Math.cos(a), deep: Math.sin(a), long: (0.27 * (1 - at) ** 0.8 + 0.02) * (0.65 + 0.5 * die()) }); }
  }
  boughs.sort((a, b) => a.deep - b.deep);
  const bough = ({ at, x, deep, long }: (typeof boughs)[number]) => {
    const steps = Math.max(4, Math.round(long / 0.014)), light = mix(0.22, 0.56, 0.5 + 0.5 * deep), side = x < 0 ? -1 : 1;
    let px = sway(at), py = at, way = 0.25 + 0.3 * at + around(0.15);
    for (let i = 0; i < steps; i++) {
      const s = i / steps; way += (0.55 + 0.5 * at - way) * 0.2 + around(0.12);
      const nx = px + (x * Math.cos(way) * long) / steps, ny = py + ((Math.sin(way) - 0.25 * Math.max(0, deep)) * long) / steps;
      out.stroke(WOOD, light, 0, px, py, nx, ny, 0.005 * (1 - 0.7 * s), 0.005 * (1 - 0.7 * (s + 1 / steps)));
      px = nx; py = ny;
      if (s > 0.18) for (let j = 0; j < 3; j++) { const w = way + around(1) + 0.2; brush(px + around(0.017), py + around(0.012), side > 0 ? w : Math.PI - w, light * (0.75 + 0.5 * die()), 0.026 * (0.8 + 0.4 * die())); }
    }
  };
  const w = (y: number) => 0.03 * (1.03 - y) + 0.012 * Math.exp(-Math.max(0, y) * 40);
  let stood = false;
  for (const b of boughs) {
    if (!stood && b.deep > 0) { stood = true; for (let i = 0; i < 24; i++) { const a = -0.01 + 0.98 * (i / 24), c = -0.01 + 0.98 * ((i + 1) / 24); out.stroke(WOOD, 0.5, 0, sway(a), a, sway(c), c, w(a), w(c)); out.stroke(WOOD, 0.75, 0, sway(a) - 0.1 * w(a), a, sway(c) - 0.1 * w(c), c, 0.4 * w(a), 0.4 * w(c)); } }
    bough(b);
  }
  // This year's shoots stand up at the top.
  for (let i = 0; i < 9; i++) brush(sway(0.95) + around(0.02), 0.94 + 0.007 * i, Math.PI / 2 + around(0.4), 0.4 + 0.02 * i, 0.024);
  drift(out, die, 0.06);
  collar(out, die, 0.022);
}

/** A Norway spruce: boughs all the way round the stem, longer and hanging more the lower down they are,
 *  that lift at their ends, and from each of them a curtain of twigs with short needles. `slim` is how broad it is. */
function spruce(seed: number, slim: number, out: Pile) {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v;
  type Bough = { at: number; x: number; deep: number; reach: number };
  const boughs: Bough[] = [];
  const many = 126;
  for (let i = 0; i < many; i++) {
    const k = i / (many - 1), at = 0.05 + 0.885 * k + around(0.008), a = i * 2.39996 + around(0.45), x = Math.cos(a);
    // None points right at the eye: they would all lie in one line up the middle.
    boughs.push({ at, x: (x < 0 ? -1 : 1) * (0.24 + 0.76 * Math.abs(x)), deep: Math.sin(a), reach: Math.min(0.27, (0.23 * (1 - at) ** 0.86 + 0.004) * slim * (0.58 + 0.56 * die()) * (at < 0.2 ? 0.86 : 1) * (1 + 0.16 * Math.sin(i * 0.21 + seed) * (x < 0 ? -1 : 1))) });
  }
  const stem = () => {
    for (let i = 0; i < 20; i++) { const a = 0.002 + 0.968 * (i / 20), b = 0.002 + 0.968 * ((i + 1) / 20), w = (y: number) => 0.021 * (1 - y) + 0.0012 + 0.016 * Math.exp(-Math.max(0, y) * 50); out.stroke(WOOD, 0.4, 0, 0, a, 0, b, w(a), w(b)); out.stroke(WOOD, 0.62, 0, -0.1 * w(a), a, -0.1 * w(b), b, w(a) * 0.35, w(b) * 0.35); }
  };
  const bough = ({ at, x, deep, reach }: Bough) => {
    // Seen from a little below its middle: what comes toward the eye hangs in front of what is under it.
    const steps = Math.max(4, Math.round(reach / 0.0075)), old = 1 - at, lean = Math.abs(x), side = x < 0 ? -1 : 1;
    // At the top they still point up, and further down their own weight has bent them.
    const sag = mix(-0.75, 0.78, clamp(old * 2.6)) + around(0.2), lift = mix(0.1, 0.5, clamp(old * 2.6)), lies = 0.004 + 0.034 * die();
    // The lowest ones lie almost on the ground, and none goes into it.
    const spot = (s: number) => { const y = at + reach * (-sag * s + lift * s * s) - Math.max(0, deep) * reach * 0.2 * s; return [x * reach * s, y < lies + 0.028 ? lies + 0.028 * Math.exp((y - lies - 0.028) / 0.028) : y] as const; };
    const light = mix(0.06, 0.64, clamp(0.5 + 0.5 * deep)) * (0.6 + 0.75 * die()), own = die(), bare = die() < (lean < 0.55 && deep > 0 ? 0.6 : 0.05), lump = die() * 9;
    const spray = (px: number, py: number, s: number, way: number, longest: number, bright: number) => {
      const long = Math.min(longest, Math.max(0.005, (py + 0.012 - 0.026 * die()) / Math.max(0.2, -Math.sin(way))));
      const parts = Math.max(3, Math.round(long / 0.0034)), c = Math.cos(way), d = Math.sin(way);
      out.stroke(LEAF, bright * 0.35, own, px, py, px + c * long, py + d * long, 0.0016, 0.0006);
      for (let p = parts; p >= 0; p--) {
        const k = p / parts, nx = px + c * long * k, ny = py + d * long * k, size = 0.0068 * (1 - 0.3 * k), tone = clamp(bright * (1.15 - 0.7 * k) + 0.16 * s + around(0.08));
        out.needle(tone, own, nx, ny, way + 0.62 + around(0.25), size, size * 0.2);
        out.needle(tone * 0.84, own, nx, ny, way - 0.62 + around(0.25), size, size * 0.2);
      }
    };
    // Its wood is behind them, and of one that comes toward the eye none is seen.
    if (lean > 0.6) for (let i = 0; i < steps; i++) { const [ax, ay] = spot(i / steps), [bx, by] = spot((i + 1) / steps), w = (s: number) => 0.0034 * (1 - 0.75 * s) * (0.5 + old); out.stroke(WOOD, 0.3, 0, ax, ay, bx, by, w(i / steps), w((i + 1) / steps)); }
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, [px, py] = spot(s);
      // The twigs hang down from it, the longest in the middle of the bough, and each is of its own length.
      const long = (0.01 + 0.05 * old) * (0.45 + 0.85 * die()) * (1 - 0.7 * s * s) * (0.55 + 0.45 * Math.min(1, s * 4));
      spray(px, py, s, -Math.PI / 2 + side * (0.15 + 0.5 * s * lean) + around(0.2), long, light * 0.9);
      // One that comes toward the eye is seen from its end, and spreads to both sides.
      if (lean < 0.8) for (const o of [1, -1]) spray(px, py, s, -Math.PI / 2 + o * (0.95 + around(0.25)), (0.016 + 0.034 * old) * (1 - 0.86 * s) * (1.15 - lean) * (0.55 + 0.7 * die()), light * (0.75 + 0.35 * s));
    }
    for (let i = 0; i <= steps; i++) {
      // And short ones stand out along the top of it, where the light is.
      const s = i / steps, [px, py] = spot(s), out_ = side > 0 ? 0 : Math.PI;
      for (const o of [0.45, -0.3]) spray(px, py + 0.0008, s, out_ + o * side + around(0.25), 0.0095 * (1 - 0.35 * s), light * (0.95 + 0.35 * s));
    }
    if (!bare) {
      // The snow on it is one long load, thickest some way out and gone at the tip, and its lower edge is uneven.
      for (let i = 0; i <= steps * 2; i++) {
        const s = i / (steps * 2), [px, py] = spot(s), load = Math.sin(Math.PI * clamp(0.12 + 0.86 * s)) ** 0.7 * (0.72 + 0.28 * Math.sin(i * 0.9 + lump) + around(0.12));
        if (py < 0.035 || (lean < 0.55 && Math.sin(i * 0.7 + lump) < 0.1)) continue;
        out.cushion(mix(0.35, 0.8, clamp(0.5 + 0.5 * deep)) + around(0.05), px + (lean < 0.55 ? around(0.004) : 0), py + 0.0018, 0.0062 + 0.006 * (1 - lean) * (0.4 + old) * load, 0.0074 * mix(0.62, 1, lean) * load * (0.55 + 0.65 * old), 0);
      }
      // Here and there a twig stands up through it.
      for (let i = 0; i < steps; i++) if (die() < 0.4) { const s = die(), [px, py] = spot(s); spray(px, py + 0.002, s, -Math.PI / 2 + side * 0.5 + around(0.8), 0.009, light); }
    }
  };
  // The dark inside of the tree: twigs that have lost the light.
  for (let i = 0; i < 7000; i++) {
    const at = 0.05 + 0.86 * die() ** 1.15, r = 0.1 * slim * (1 - at) ** 0.95;
    out.needle(0.05 + 0.13 * die(), 0.5, around(r) * (0.35 + 0.65 * die()), at, -Math.PI / 2 + around(1), Math.min(0.0095, at), 0.002);
  }
  const order = boughs.filter(() => die() > 0.09).sort((a, b) => a.deep + a.at * 0.9 - (b.deep + b.at * 0.9));
  let stood = false;
  for (const b of order) {
    if (!stood && b.deep + b.at * 0.9 > 0.1) { stem(); stood = true; }
    bough(b);
  }
  // This year's shoot, and the ring of short ones under it.
  for (let i = 0; i < 26; i++) { const y = 0.93 + 0.0026 * i; for (const o of [1, -1]) out.needle(0.36 + 0.3 * die(), 0.5, 0, y, Math.PI / 2 + o * (0.5 + around(0.2)), 0.0085, 0.0017); }
  for (const [y, long] of [[0.945, 0.028], [0.965, 0.017]] as const) for (const o of [1, -1]) for (let i = 0; i < 7; i++) { const k = (i / 7) * long, px = o * k * 0.75, py = y + k * 0.66; for (const q of [0.5, -0.5]) out.needle(0.36 + 0.24 * die(), 0.5, px, py, Math.PI / 2 - o * 0.85 + q, 0.0075, 0.0016); }
}

/** A silver birch: limbs that go steeply up and arch over only at their ends, each with side branches, and
 *  from all of them long thin twigs that hang, with small leaves. */
function birch(seed: number, out: Pile) {
  const die = dice(seed), around = (v: number) => (die() - 0.5) * 2 * v;
  type Line = [number, number][];
  type Part = { points: Line; thick: number; deep: number; tone: number; leaves: boolean; shade: number };
  const parts: Part[] = [];
  const stem = (y: number) => clamp(y * 4) * 0.007 * Math.sin(y * 7 + seed) + clamp(y * 4) * 0.004 * Math.sin(y * 17 + seed * 2);
  const twig = (x: number, y: number, deep: number, long: number, way: number, shade: number) => {
    const points: Line = [[x, y]], many = 7;
    let w = way;
    // Down, by the shorter way round.
    const down = Math.cos(way) < 0 ? (way > 0 ? 1.5 : -0.5) * Math.PI : -Math.PI / 2;
    for (let p = 0; p < many; p++) {
      w += (down - w) * 0.34 + around(0.13);
      points.push([(x += (Math.cos(w) * long) / many), (y += (Math.sin(w) * long) / many)]);
    }
    parts.push({ points, thick: 0.0015, deep: deep + around(0.18), tone: 0.24, leaves: true, shade });
  };
  /** A branch from a place, that way, which gives off smaller ones and then the hanging twigs. */
  const branch = (x: number, y: number, way: number, long: number, thick: number, deep: number, level: number) => {
    // Each branch has its own bunch of leaves, lighter or darker than the next, and there is sky between them.
    const shade = around(0.26), steps = level ? 7 : 11, points: Line = [[x, y]], side = Math.cos(way) < 0 ? -1 : 1;
    let w = side > 0 ? way : Math.PI - way;
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      w -= (level ? 0.16 : (0.03 + 0.15 * k * k) * (y > 0.75 ? 0.45 : 1)) + around(0.14);
      x += (side * Math.cos(w) * long) / steps;
      y += (Math.sin(w) * long) / steps;
      points.push([x, y]);
      if (!level && s > 1 && s < steps) {
        const out_ = die() < 0.62 ? 1 : -1, off = w + out_ * (0.35 + 0.4 * die()) * -1;
        const a = side > 0 ? off : Math.PI - off;
        branch(x, y, a, long * (0.5 - 0.26 * k) * (0.7 + 0.6 * die()), thick * 0.42, deep + around(0.4), 1);
      }
      if (level ? s > 2 : k > 0.4) for (let h = 0; h < (s === steps ? 4 : die() < 0.7 ? 1 : 2); h++) twig(x, y, deep, (0.012 + 0.12 * die() ** 2.8) * (s === steps ? 1.2 : 1), (side > 0 ? w : Math.PI - w) + around(1), shade + 0.1 * (k - 0.5) + around(0.13));
    }
    parts.push({ points, thick, deep, tone: level ? 0.36 : 0.6, leaves: false, shade });
  };
  const many = 19;
  for (let i = 0; i < many; i++) {
    const k = i / (many - 1), at = mix(0.3, 0.9, k ** 0.95) + around(0.012), deep = around(1);
    // Here and there one is missing, and the sky shows there.
    if (i % 4 === 3 && k > 0.15) continue;
    // How far it goes to a side is how much of it is seen from the side.
    const aside = Math.sin(i * 2.39996 + seed), full = Math.sin(Math.PI * clamp(0.3 + 0.62 * k));
    const lean = (0.18 + 0.5 * (1 - k)) * aside + around(0.08);
    branch(stem(at), at, Math.PI / 2 - lean, Math.min(0.29, (0.1 + 0.2 * full) * (0.4 + 1.05 * die()) * (1 - 0.32 * k * k)), 0.0078 * (1.1 - 0.75 * k), deep, 0);
  }
  const line = ({ points, thick, tone, leaves }: Part) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!, w = (j: number) => thick * (1 - 0.8 * (j / (points.length - 1)));
      out.stroke(WOOD, tone, 0, ax, ay, bx, by, w(i - 1), w(i));
      // Snow stays on what is level enough, and only on the thicker wood.
      if (!leaves && Math.abs(bx - ax) > 0.35 * Math.abs(by - ay)) out.stroke(SNOW, 0.75, 0, ax, ay + w(i) * 0.5, bx, by + w(i) * 0.5, w(i - 1) * 0.6 + 0.0004, w(i) * 0.6 + 0.0004);
    }
  };
  const leaves = ({ points, deep, shade }: Part) => {
    const own0 = die(), n = points.length, count = 15;
    for (let i = 1; i < count; i++) {
      const s = Math.min(n - 1.001, (i / count) * (n - 1)), j = Math.floor(s), a = points[j]!, b = points[j + 1]!;
      const x = mix(a[0], b[0], s - j) + around(0.006), y = mix(a[1], b[1], s - j) + around(0.003), way = -Math.PI / 2 + around(1.1), long = 0.0108 * (0.7 + 0.5 * die()), wide = long * 0.68;
      const c = Math.cos(way), d = Math.sin(way), tone = clamp(shade + mix(0.1, 0.6, clamp(0.5 + 0.5 * deep)) + 0.34 * (y - 0.62) + 0.26 * (0.5 - s / n) + around(0.16)), own = clamp(0.35 * own0 + 0.65 * die());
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
      for (let i = 0; i < 28; i++) { const a = mix(-0.01, 0.925, i / 28), b = mix(-0.01, 0.925, (i + 1) / 28), w = (y: number) => 0.0195 * (0.96 - y) + 0.012 * Math.exp(-Math.max(0, y) * 45); out.stroke(WOOD, 0.95, 0, stem(a), a, stem(b), b, w(a), w(b)); out.stroke(WOOD, 0.74, 0, stem(a) + 0.32 * w(a), a, stem(b) + 0.32 * w(b), b, 0.36 * w(a), 0.36 * w(b)); }
    }
    line(p);
    if (p.leaves) leaves(p);
  }
  collar(out, die, 0.026);
}

/** Every tree, in the order of the texture's layers, each of which has two: its wood and its leaves in the
 *  first, and the snow on it and what each leaf has to itself in the second. */
const KINDS: { grow: (out: Pile) => void; frame: Frame; sheds?: boolean }[] = [
  ...HABITS.map((h) => ({ grow: (out: Pile) => pine(h, out), frame: PINE_FRAME })),
  ...([[5, 1], [23, 0.8], [37, 1.12]] as const).map(([s, slim]) => ({ grow: (out: Pile) => spruce(s, slim, out), frame: SPRUCE_FRAME })),
  ...[3, 19].map((s) => ({ grow: (out: Pile) => birch(s, out), frame: BIRCH_FRAME, sheds: true })),
  ...[7, 31].map((s) => ({ grow: (out: Pile) => young(s, out), frame: YOUNG_FRAME })),
];
/** How many of each there are: old pines, spruces, birches, young pines. */
export const COUNTS = [PINE_FRAME, SPRUCE_FRAME, BIRCH_FRAME, YOUNG_FRAME].map((f) => KINDS.filter((k) => k.frame === f).length);
export const FRAMES = KINDS.map((k) => k.frame);
/** Where on each pine there is a bare piece of limb to sit on: the lower ones, near the stem and in front of it. */
export const SEATS: Seat[][] = HABITS.map((habit) => limbsOf(habit).slice(0, 9).filter((l) => l.reach > 0.1 && l.deep > -0.6)
  .map((l) => { const [x, y] = along(l, 0.17); return { x: l.base + x * l.side, y: y + 0.5 * limbThick(l.reach, 0.17) }; })
  // No two so close that those who sit there would be in each other's way.
  .filter((seat, i, all) => all.slice(0, i).every((other) => Math.hypot(other.x - seat.x, other.y - seat.y) > 0.045)));
/** How many corners a tree has, for the tests. */
export function cornersOf(i: number): number[] { const out = new Pile(); KINDS[i]!.grow(out); return out.corners; }
export const TREES = KINDS.length;

const glsl = (f: Frame) => `vec3(${[f.wide, f.low, f.high].map((v) => v.toFixed(3)).join(", ")})`;
/** Draws a grown tree in a scene that has the shared parts. */
export const GROWN_TREES = `precision highp sampler2DArray;
uniform sampler2DArray uTrees;
const int PINE = 0, SPRUCE = 1, BIRCH = 2, YOUNG = 3;
// q is a place on the tree, which is 1 tall with its foot at 0; which is what one of its kind it is, and px how
// large a pixel is on it. The light: toSun is which way the sun is from it, -1 to 1 and 0 where it is right
// behind, and behind how much its light comes through from there. warm is a colour of the tree's own.
void grown(inout vec4 c, vec2 q, int kind, float which, float px, float toSun, float behind, vec3 shade_, vec3 air_, float haze, float warm) {
  vec3 f = kind == PINE ? ${glsl(PINE_FRAME)} : kind == SPRUCE ? ${glsl(SPRUCE_FRAME)} : kind == BIRCH ? ${glsl(BIRCH_FRAME)} : ${glsl(YOUNG_FRAME)};
  vec2 at = vec2(0.5 + 0.5 * q.x / f.x, (q.y - f.y) / f.z);
  if (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) return;
  float side = float(textureSize(uTrees, 0).x), lod = max(0.0, log2(px * side / sqrt(2.0 * f.x * f.z)) - 0.6), n = 2.0 * (which + (kind == PINE ? 0.0 : kind == SPRUCE ? ${COUNTS[0]}.0 : kind == BIRCH ? ${COUNTS[0]! + COUNTS[1]!}.0 : ${COUNTS[0]! + COUNTS[1]! + COUNTS[2]!}.0));
  vec4 A = textureLod(uTrees, vec3(at, n), lod), B = textureLod(uTrees, vec3(at, n + 1.0), lod);
  // How much of the tree there is a little way off, up and toward the sun: what is under much of it is in
  // shade, and at its thin edges a sun behind it shines through.
  float over_ = textureLod(uTrees, vec3(at + vec2(0.02 * toSun, 0.03), n), lod + max(0.0, log2(side / 40.0) - lod)).a;
  float high = smoothstep(8.0, 40.0, a), lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  float facing = 0.5 + 0.5 * clamp(q.x / (0.45 * f.x), -1.0, 1.0) * toSun, open_ = 1.0 - 0.55 * smoothstep(0.35, 0.95, over_);
  // At its very edge toward a low sun there is nothing a hair's breadth on, and there the light comes round.
  float rim_ = max(0.0, A.a - textureLod(uTrees, vec3(at + vec2(0.007 * toSun, 0.004), n), lod + 1.5).a) * behind * lowSun;
  float t = B.b / max(B.a, 0.01), w = A.r / max(A.g, 0.01), l = A.b / max(A.a, 0.01);
  // Its wood: the thin red bark of a pine, the grey brown of a spruce, and of a birch white on the stem and brown on the twigs.
  // A birch has thin dark marks across it, each pointed at its ends, and at the foot its bark is black and cracked.
  float row_ = q.y * 78.0 + warm * 9.0, wide_ = noise(vec2(q.x * 120.0, floor(row_) * 7.3));
  float mark = smoothstep(-0.05, 0.05, 0.75 * (wide_ - 0.52) - abs(fract(row_) - 0.5)) + smoothstep(0.62, 0.72, 0.55 * noise(vec2(q.x * 330.0 + warm * 7.0, q.y * 95.0)) + 0.35 * noise(vec2(q.x * 150.0, q.y * 40.0 + 5.0)) + 0.42 * (1.0 - smoothstep(0.0, 0.17, q.y)));
  vec3 bark = kind == YOUNG ? mix(vec3(0.3, 0.23, 0.18), vec3(0.55, 0.32, 0.18), smoothstep(0.3, 0.8, q.y)) : kind == PINE ? vec3(0.62, 0.33, 0.17) : kind == SPRUCE ? vec3(0.27, 0.2, 0.16) : mix(vec3(0.3, 0.2, 0.19), mix(vec3(0.84, 0.83, 0.79), vec3(0.1, 0.09, 0.08), min(mark, 1.0)), smoothstep(0.5, 0.85, w));
  // Under its lowest boughs a spruce's stem is in the dark, and grass and needles hide where it ends.
  if (kind == SPRUCE) bark *= (0.3 + 0.7 * smoothstep(0.02, 0.16, q.y)) * (1.0 - 0.6 * smoothstep(0.008, 0.02, abs(q.x)));
  float foot_ = kind == PINE ? 1.0 : kind == SPRUCE ? smoothstep(0.03, 0.055, q.y) : mix(smoothstep(0.002, 0.014, q.y - 0.016 * noise(vec2(q.x * 420.0, 3.0))), smoothstep(0.004, 0.008, q.y), uYear.x);
  if (kind == PINE) bark *= 0.72 + 0.5 * smoothstep(0.3, 0.65, noise(q * vec2(130.0, 90.0) + warm * 9.0));
  bark = lit(bark * (0.35 + 0.8 * w), 0.08 + (0.75 * facing * abs(toSun) + 0.35 * high) * open_ * (1.0 - 0.5 * behind * lowSun));
  // The scene draws the lower stem of a pine itself, and this one comes out of it.
  lay(c, mix(bark, air_, haze), foot_ * A.g * (kind == PINE && abs(q.x) < 0.0155 * (1.0 - 0.5 * q.y) * (1.0 - 0.8 * smoothstep(0.64, 0.95, q.y)) ? smoothstep(0.63, 0.69, q.y) : 1.0));
  float on = A.a;
  vec3 low_, mid_, top_;
  if (kind == BIRCH) {
    vec3 green = mix(mix(vec3(0.2, 0.34, 0.07), leaf, 0.35), vec3(0.36, 0.5, 0.14), 0.7 * uYear.w);
    vec3 gold = mix(vec3(0.72, 0.42, 0.06), vec3(0.92, 0.72, 0.13), t);
    // They do not all turn on one day, nor fall.
    green = mix(green, gold, smoothstep(0.0, 0.3, uYear.y * 1.3 - 0.3 * t));
    low_ = green * 0.32; mid_ = green * 0.72; top_ = green * 1.3;
    // None hang there while snow lies.
    on *= smoothstep(0.0, 0.15, t + 0.15 - 1.2 * uYear.z) * (1.0 - uYear.x);
  } else if (kind == PINE || kind == YOUNG) { low_ = vec3(0.022, 0.056, 0.046); mid_ = vec3(0.075, 0.145, 0.085); top_ = vec3(0.2, 0.29, 0.13); }
  else { low_ = vec3(0.018, 0.056, 0.05); mid_ = vec3(0.05, 0.11, 0.062); top_ = vec3(0.135, 0.225, 0.095); }
  l = clamp(l * (0.72 + 0.5 * open_), 0.0, 1.0);
  // A spruce is dark near its stem, and lighter out at the ends of its boughs.
  if (kind == SPRUCE) l *= 0.72 + 0.42 * smoothstep(0.1, 0.75, abs(q.x) / (0.03 + 0.2 * (1.0 - q.y)));
  vec3 ink = mix(mix(low_, mid_, smoothstep(0.08, 0.4, l)), top_, smoothstep(0.38, 0.85, l)) * (0.84 + 0.32 * (kind == BIRCH ? t : warm));
  ink = mix(ink, ink * vec3(1.5, 1.15, 0.65), (kind == SPRUCE ? 0.4 : 0.7) * lowSun * facing * abs(toSun));
  ink = lit(ink, 0.14 + 0.16 * lowSun + (0.95 * facing * abs(toSun) + 0.6 * high + 0.2 * behind) * open_ * (0.3 + 0.8 * l));
  // Against a low sun its middle is dark and its thin parts glow, a birch the most, as its leaves let the light through.
  float thin_ = 1.0 - smoothstep(0.12, 0.8, over_);
  ink *= 1.0 - 0.3 * behind * lowSun * (1.0 - thin_);
  ink += key * (kind == BIRCH ? mix(vec3(0.4, 0.46, 0.1), vec3(0.8, 0.6, 0.12), uYear.y) : vec3(0.86, 0.72, 0.32)) * (behind * lowSun * thin_ * (kind == BIRCH ? (0.2 + 1.1 * l) * (0.12 + 1.1 * t * t) : 0.08 + 0.42 * l) + 0.85 * rim_);
  if (kind == BIRCH) ink += lit(mid_ * vec3(1.35, 1.0, 0.5), 0.75) * behind * (0.3 + 0.9 * l) * (1.0 - high) * smoothstep(-2.0, 4.0, a) * (0.35 + 0.65 * thin_);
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
  #at: Record<"uFrame" | "uSheds" | "uPass", WebGLUniformLocation | null>;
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
    // Asked for at once, as the answer waits for all that the graphics card is at by then.
    this.#at = { uFrame: gl.getUniformLocation(p, "uFrame"), uSheds: gl.getUniformLocation(p, "uSheds"), uPass: gl.getUniformLocation(p, "uPass") };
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
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(8, samples(gl)), gl.RGBA8, side, side);
    gl.viewport(0, 0, side, side);
    gl.useProgram(this.#program);
    gl.uniform3f(this.#at.uFrame, frame.wide, frame.low, frame.high);
    gl.uniform1f(this.#at.uSheds, sheds ? 1 : 0);
    for (const layer of [0, 1]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, many);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [pass, low] of layer ? [[2, true], [3, false]] as const : [[0, true], [1, false]] as const) {
        gl.colorMask(low, low, !low, !low);
        gl.uniform1f(this.#at.uPass, pass);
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
