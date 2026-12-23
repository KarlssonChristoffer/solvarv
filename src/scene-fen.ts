/** The marsh to the east: tussocks and beds of sedge with cotton grass in still pools, and behind them a pine that died
 *  standing long ago, with an osprey's nest in its top. In a calm and cool dawn mist lies between them. It is worked out in metres, as
 *  the shore to the west-south-west is, and needs METRES before it. */
import { EYE as EYE_ } from "./scene-brink.js";
import { CLOSE_UP, COAT } from "./scene-coat.js";

/** The way that is straight ahead in these metres, in turns from north through east, how far to each side there is anything, and how
 *  high over the horizon the dead pine reaches and the rest does, in picture heights. */
export const FEN_AT = 0.262, FEN_REACH = 0.1, FEN_TOP = 0.32, FEN_LOW = 0.045;

/** The tussocks, from the farthest: to the right and ahead, in metres, how tall their sedge is and how wide it hangs out. */
export const TUSSOCKS: [number, number, number, number][] = [
  [-3.1, 13.2, 0.62, 0.55], [1.9, 12.6, 0.7, 0.6], [4.9, 12.1, 0.6, 0.55], [-0.6, 11.2, 0.75, 0.62], [3.3, 10.4, 0.66, 0.6],
  [-2.6, 9.6, 0.7, 0.62], [5.0, 9.3, 0.72, 0.66], [1.0, 8.9, 0.6, 0.55], [2.6, 7.6, 0.74, 0.66], [-1.2, 7.3, 0.7, 0.62],
  [4.3, 7.1, 0.62, 0.6], [0.7, 6.1, 0.6, 0.55], [2.4, 5.5, 0.52, 0.52],
];
type P2 = [number, number];
/** A dead pine: the way to it to the right and ahead in metres, and its pieces, each from one place to another across and up, with
 *  how thick it is at both ends. */
const limb = (a: P2, b: P2, from: number, to: number): [...P2, ...P2, number, number] => [...a, ...b, from, to];
export const SNAG = { x: 1.2, z: 22, limbs: [
  limb([0, -0.2], [0.12, 2.6], 0.24, 0.19), limb([0.12, 2.6], [-0.02, 5.1], 0.19, 0.14), limb([-0.02, 5.1], [0.1, 6.95], 0.14, 0.09),
  limb([0.1, 3.0], [0.62, 3.32], 0.045, 0.025), limb([0.06, 3.7], [-0.7, 4.15], 0.055, 0.035), limb([-0.7, 4.15], [-1.25, 4.1], 0.035, 0.01),
  limb([0.02, 4.4], [0.85, 4.95], 0.06, 0.035), limb([0.85, 4.95], [1.3, 5.5], 0.035, 0.01), limb([0.55, 4.76], [1.1, 4.62], 0.025, 0.008),
  limb([-0.01, 5.2], [-0.85, 5.9], 0.055, 0.03), limb([-0.85, 5.9], [-1.0, 6.5], 0.03, 0.008), limb([-0.45, 5.57], [-1.2, 5.5], 0.025, 0.008),
  limb([0.04, 6.0], [0.7, 6.8], 0.05, 0.025), limb([0.06, 6.4], [-0.5, 6.95], 0.045, 0.03),
] };
/** Two more, smaller ones, further off and to the sides. */
export const STUBS = { limbs: [
  limb([-6.6, -0.2], [-6.35, 2.2], 0.1, 0.07), limb([-6.35, 2.2], [-6.5, 3.7], 0.07, 0.02), limb([-6.4, 1.9], [-5.9, 2.5], 0.025, 0.008), limb([-6.4, 2.6], [-6.95, 3.0], 0.025, 0.008),
  limb([5.2, -0.2], [5.05, 1.7], 0.12, 0.09), limb([5.05, 1.7], [5.15, 2.6], 0.09, 0.05), limb([5.07, 1.3], [5.6, 1.75], 0.03, 0.01),
] };
/** Where the nest lies on it, across and up, and how wide and high it is. */
export const NEST = { at: [0.1, 7.05] as P2, wide: 0.78, tall: 0.34 };

const f = (v: number) => { const s = String(+v.toFixed(4)); return /[.e]/.test(s) ? s : `${s}.0`; };
const LIMBS = [...STUBS.limbs, ...SNAG.limbs];

/** The tussocks and the trees for the program, handed over once, as the pine on the other shore is. */
export const STAND = {
  uTuft: new Float32Array(TUSSOCKS.flat()),
  uLimb: new Float32Array(LIMBS.flatMap((l) => l.slice(0, 4))),
  uGirth: new Float32Array(LIMBS.flatMap((l) => l.slice(4))),
};
const GROWN = `float toLamp = 0.0, gust_ = 0.0;
// The light on it: from the sky, and through it from a lamp that stands behind.
vec3 grown(vec3 stuff, float tip) { return night_(stuff * (amb * (0.55 + 0.6 * tip) + beam_ * (0.18 + 0.4 * tip)) + glow_ * stuff * (0.3 + 1.5 * tip) * exp(-toLamp * 1.3)); }
float seg(vec2 q, vec2 a, vec2 b, vec2 ends, out vec2 along) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0), r = mix(ends.x, ends.y, t);
  along = vec2(t, (w.x * v.y - w.y * v.x) / length(v) / r);
  return length(w - v * t) - r;
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void mark(inout vec4 c, vec3 stuff, float d, float px, float on) { lay(c, stuff, clamp(0.5 - d / px, 0.0, 1.0) * on); }
`;
const MIST = `// Mist that lies over the water, that far away: thicker in some places and thinner in others, and it wanders.
void mist(inout vec4 c, float r, float n, float much) {
  float y = eye_.y + way_.y * r;
  if (much < 0.01 || y < 0.0 || y > 2.6) return;
  float x = atan(way_.x, way_.z) * r, drift = slowly(20.0) * (0.4 + 0.12 * n);
  float puff = noise(vec2(x * 0.33 + drift + n * 7.0, y * 0.9 + n * 3.0)) * 0.65 + noise(vec2(x * 0.9 - drift * 0.6 + n * 5.0, y * 2.3 - drift)) * 0.35;
  float on = smoothstep(0.28, 0.75, puff) * exp(-y * y / (0.35 + 0.9 * puff)) * smoothstep(0.0, 0.3 + 0.5 * puff, y) * smoothstep(0.62, 0.38, abs(atan(way_.x, way_.z) - 0.02 * n));
  vec3 ink = mix(mix(low, top, 0.2), glow_ + low * 0.4, 0.4 * exp(-toLamp * 1.6));
  lay(c, ink, on * much * 0.5);
}
`;
// What the marsh and the dead pines both need to know of the place and the light.
const ROUND_ME = `  stand(at, ${f(FEN_AT)});
  lamps(${f(FEN_AT)});
  gust_ = gustAt(vAt.x * uWide);
  float round_ = atan(way_.x, way_.z), open_ = 1.0 - uLand.x, m = way_.y, rw = m < -0.02 ? min(-eye_.y / m, 60.0) : 60.0;
  toLamp = abs(atan(lamp_.x, lamp_.z) - round_);
  vec2 lake = (eye_ + way_ * rw).xz;
  float rip = noise(vec2(lake.x * 1.6 + 4.0, lake.y * 5.0 - steadily(40.0))) - 0.5;
  // Between the tussocks the water is still, also in some wind.
  float show = open_ * open_ * mix(0.9, 0.55, smoothstep(0.05, 0.7, uFall.z)) * (1.0 - 0.3 * uFall.x) * (1.0 - 0.5 * smoothstep(0.15, 0.4, rip));
  // Mist comes in a calm at dawn, when the lake is warmer than the air. There is less of it as the sun climbs.
  float dawn = smoothstep(-7.0, -1.0, a) * (1.0 - smoothstep(6.0, 17.0, a)) * step(uMinute, uNoon) * open_ * (1.0 - smoothstep(0.1, 0.35, uFall.z)) * (1.0 - max(uFall.x, uFall.y)) * (1.0 - 0.7 * veil);
`;
export const FEN = "uniform vec4 uTuft[" + TUSSOCKS.length + "];\n" + GROWN + `
// What the sedge looks like just now: green, rust red in the autumn and straw in the winter. tip is how far up a blade it is.
vec3 sedge(float own, float tip) {
  vec3 green = mix(vec3(0.1, 0.16, 0.04), vec3(0.34, 0.42, 0.1), tip), rust = mix(vec3(0.24, 0.12, 0.04), vec3(0.78, 0.42, 0.1), tip), straw = mix(vec3(0.22, 0.17, 0.1), vec3(0.72, 0.6, 0.4), tip);
  return mix(mix(green, rust, uYear.y), straw, max(uYear.z, uYear.x)) * (0.65 + 0.7 * own);
}
// Sedge in a fan from one foot: blades that go up and hang out to the sides. q is in metres from the foot, tall and wide how large it is.
void fan(inout vec4 c, vec2 q, float tall, float wide, float own, float px, float wool, float on) {
  if (q.y <= 0.0 || q.y > tall * 1.1 || abs(q.x) > wide * 1.15) return;
  float up_ = q.y / tall, blow = gust_ * 0.16 + 0.02 * sin(inTime(1.2) + own * 6.0);
  for (int k = 0; k < 3; k++) {
    float n = float(k), many = 30.0 - 6.0 * n;
    // The blades lean out more the higher up it is: so far to each side that is.
    float reach = wide * (0.2 + 0.85 * pow(up_, 1.5)), u = (q.x + uFall.w * blow * up_ * up_ * tall) / reach * 0.5 + 0.5, cell = floor(u * many), h = hash(vec2(cell, own * 57.0 + n)), g = hash(vec2(cell, own * 31.0 + n + 5.0));
    if (u < 0.0 || u > 1.0) continue;
    float out_ = abs((cell + 0.5) / many * 2.0 - 1.0), top_ = (0.5 + 0.5 * h) * (1.0 - 0.42 * out_ * out_) * (0.86 + 0.07 * n), t = up_ / top_;
    float off = abs(fract(u * many) - 0.5 - 0.5 * (g - 0.5)) / many * 2.0 * reach;
    if (t < 1.0) lay(c, grown(sedge(g, t * (0.6 + 0.2 * n)), t), clamp(0.5 - (off - 0.0055 * (1.0 - t * t)) / px, 0.0, 1.0) * on);
    // Cotton grass: here and there a stem with a white tuft of wool.
    if (wool > 0.0 && k == 2 && g > 0.62 && out_ < 0.8) {
      float y_ = q.y - top_ * tall * 1.02, d = length(vec2(off + 0.4 * max(-y_, 0.0) * 0.2, y_ * 0.8)) - 0.02 * (0.7 + 0.6 * h);
      lay(c, night_((amb * 1.15 + beam_ * 0.55) * vec3(0.95, 0.94, 0.9) + glow_ * 0.5 * exp(-toLamp * 1.3)), clamp(0.5 - d / max(px, 0.006), 0.0, 1.0) * on * wool);
    }
  }
}
// A bed of sedge that far away: tight blades, as high as the bed is there, and open water where it has none.
void bed(inout vec4 c, float r, float n, float show, float wool) {
  // Its edge toward one goes in and out.
  r += 1.5 * (noise(vec2(atan(way_.x, way_.z) * r * 0.55, n * 0.7)) - 0.5) + 0.35 * (noise(vec2(way_.x * r * 2.7, n * 3.1)) - 0.5);
  float y = eye_.y + way_.y * r, up_ = abs(y), px = uPixel * r / F_;
  if (up_ > 0.95) return;
  vec2 at = (eye_ + way_ * r).xz;
  float clump = noise(vec2(at.x * 0.42 + 9.0, r * 0.31)), side = atan(at.x, at.y), tall = 0.72 * smoothstep(0.42, 0.72, clump) * smoothstep(0.5, 0.36, abs(side + 0.02));
  if (tall < 0.06 || up_ > tall * 1.25) return;
  float x = at.x * 21.0 + n * 0.37, on = y < 0.0 ? show : 1.0;
  float push = uFall.w * gust_ * 0.12;
  for (int j = -1; j < 2; j++) {
    float cell = floor(x) + float(j), h = hash(vec2(cell, n + 3.0)), g = hash(vec2(cell, n + 71.0)), high = tall * (0.45 + 0.75 * h), t = up_ / high;
    float lean = (g - 0.5) * 0.34 - push, off = (x - cell - 0.5) / 21.0 - lean * t * t * high;
    if (t < 1.0) lay(c, grown(sedge(g, 0.75 * t), t), clamp(0.5 - (abs(off) - 0.0085 * (1.0 - t * t)) / px, 0.0, 1.0) * on * (y < 0.0 ? 0.8 : 1.0));
    if (wool > 0.0 && g > 0.72) lay(c, night_((amb * 1.15 + beam_ * 0.55) * vec3(0.95, 0.94, 0.9) + glow_ * 0.5 * exp(-toLamp * 1.3)), clamp(0.5 - (length(vec2((x - cell - 0.5) / 21.0 - lean * high, (up_ - high) * 0.8)) - 0.022) / px, 0.0, 1.0) * on * wool);
  }
  // Low down they stand so close that nothing is seen between them.
  lay(c, grown(sedge(0.4, 0.1), 0.15), smoothstep(0.32, 0.05, up_ / tall) * smoothstep(0.1, 0.3, tall) * 0.85 * on);
  // Snow has caught in them.
  lay(c, mix(white, top * 1.15, 0.4), uYear.x * smoothstep(0.24, 0.12, up_ / tall));
}
${MIST}// Laid over the dead pines, which are behind all of this and are a picture of their own.
vec4 fen(vec2 at, vec4 c) {
${ROUND_ME}  float wool = smoothstep(0.55, 0.75, uWarm) * uLand.y * (1.0 - uYear.y) * (1.0 - uYear.x);
  // The mist farthest away is behind the pines.
  vec4 far_ = vec4(0.0);
  mist(far_, 34.0, 1.0, dawn);
  c += far_ * (1.0 - c.a);
  mist(c, 21.0, 2.0, dawn);
  if (at.y < SHORE + ${f(FEN_LOW)} && uLand.y > 0.0) {
    for (int i = 0; i < 6; i++) bed(c, 19.0 - 1.15 * float(i), float(i), show, wool);
    mist(c, 13.0, 3.0, dawn);
    for (int i = 0; i < ${TUSSOCKS.length}; i++) {
      vec4 t = uTuft[i];
      float r = length(t.xy - eye_.xz), y = eye_.y + m * r, px = uPixel * r / F_, x = (round_ - atan(t.x - eye_.x, t.y - eye_.z)) * r, own = float(i) * 0.137;
      if (abs(x) > t.w * 1.25 || abs(y) > t.z * 1.3 + 0.2) continue;
      float on = y < 0.0 ? show * 0.8 * step(uLand.x, 0.6) : 1.0, up_ = abs(y);
      x += y < 0.0 ? rip * 0.06 : 0.0;
      // It stands on a foot of old roots and moss, dark and wet at the water.
      float foot = blob(vec2(x, up_), vec2(0.0, -0.02), vec2((0.46 + 0.1 * sin(own * 50.0)) * t.w, 0.21)) + 0.07 * (noise(vec2(x * 9.0, up_ * 7.0) + own * 40.0) - 0.5);
      if (y < 0.0) lay(c, night_(vec3(0.02, 0.025, 0.02) + amb * 0.05), 0.5 * show * smoothstep(0.25, 0.0, foot));
      vec3 peat = mix(vec3(0.12, 0.085, 0.055), mix(vec3(0.2, 0.26, 0.07), vec3(0.4, 0.23, 0.1), uYear.y), smoothstep(0.03, 0.12, up_ + 0.12 * (noise(vec2(x * 22.0, up_ * 22.0)) - 0.5)));
      lay(c, mix(grown(peat, 0.4), mix(white, top * 1.15, 0.35), uYear.x), clamp(0.5 - foot / px, 0.0, 1.0) * on);
      fan(c, vec2(x, up_ - 0.09), t.z, t.w, own + 0.05, px, wool, on * step(0.09, up_));
      // Old straw hangs down round it.
      fan(c, vec2(x, 0.36 - up_), 0.38, t.w * 0.72, own + 0.41, px, 0.0, on * 0.85 * step(up_, 0.36) * smoothstep(0.36, 0.26, up_));
      // In the winter the snow lies up round it.
      float heap = blob(vec2(x, y - 0.05 * noise(vec2(x * 5.0, own * 30.0))), vec2(0.05 * t.w, -0.02), vec2(1.2 * t.w, 0.2));
      lay(c, mix(white, top * 1.15, 0.15 + 0.2 * smoothstep(0.16, -0.04, y)) + 0.12 * glow_ * smoothstep(0.02, 0.16, y), uYear.x * min(1.0, 1.7 * uLand.x) * smoothstep(0.0, -0.09, heap) * smoothstep(-0.21, -0.03, y));
      if (i == 6) mist(c, 8.5, 4.0, dawn * 0.8);
    }
  }
  return c;
}
`;
// Where none of them is, across from the largest in metres, with room for the wind on the water and for how the eye moves.
const PLACES = [SNAG.limbs, STUBS.limbs.filter((l) => l[0] < 0), STUBS.limbs.filter((l) => l[0] > 0)].map((all) => {
  const across = all.flatMap((l) => [l[0], l[2]]), from = Math.min(...across) - 0.6, to = Math.max(...across) + 0.6;
  return `abs(aside - ${f((from + to) / 2)}) > ${f((to - from) / 2)}`;
}).join(" && ");
/** The dead pines and the nest, which the marsh is laid over. They are apart from it so that neither takes long to build. */
export const DEAD = "uniform vec4 uLimb[" + LIMBS.length + "];\nuniform vec2 uGirth[" + LIMBS.length + "];\n" + CLOSE_UP + GROWN + `// The dead pines, with the nest and the bird that sits on it from spring to autumn.
void snags(inout vec4 c, float round_, float show, float rip) {
  float z = ${f(SNAG.z)}, r = length(vec2(${f(SNAG.x)}, z)), y = eye_.y + way_.y * r, px = uPixel * r / F_, on = y < 0.0 ? show : 1.0, up_ = abs(y);
  // Across, as far as the way there goes round.
  float x = (round_ + uHead.x * 0.22 * ${f(EYE_)} / r - atan(${f(SNAG.x)}, z)) * r + (y < 0.0 ? rip * 0.35 * min(1.0, up_) : 0.0);
  if (on < 0.01 || up_ > 8.2 || abs(x) > 8.0) return;
  vec2 q = vec2(x, up_), a_;
  for (int i = 0; i < ${LIMBS.length}; i++) {
    vec4 l = uLimb[i];
    if (q.x < min(l.x, l.z) - 0.4 || q.x > max(l.x, l.z) + 0.4 || q.y < l.y - 0.4 && q.y < l.w - 0.4 || q.y > max(l.y, l.w) + 0.4) continue;
    float d = seg(q, l.xy, l.zw, uGirth[i], a_);
    if (d > px) continue;
    // Close up a bough grows out of its stem: its root goes over into that.
    float root = abs(l.z - l.x) > 0.3 && c.a > 0.5 ? mix(1.0, smoothstep(0.02, 0.16, a_.x), close_up()) : 1.0;
    // Silver, with long dark splits, and a last piece of bark at the foot.
    float w = clamp(a_.y, -1.0, 1.0), fibre = noise(vec2(w * 3.0 + float(i) * 7.0, q.y * 1.4)), split_ = noise(vec2(w * 7.0 + float(i) * 3.0, q.y * 0.9 + 4.0));
    vec3 wood = mix(vec3(0.42, 0.41, 0.4), vec3(0.78, 0.74, 0.68), fibre) * (1.0 - 0.5 * smoothstep(0.6, 0.75, split_));
    wood = mix(wood, vec3(0.3, 0.19, 0.12), smoothstep(0.6, 0.7, noise(q * vec2(5.0, 1.6) + 2.0)) * smoothstep(3.2, 1.0, q.y) * 0.8);
    vec3 N = vec3(w, 0.15, -sqrt(max(0.0, 1.0 - w * w)));
    vec3 ink = wood * (amb * 0.9 + beam_ * (0.1 + 0.9 * max(dot(N, lamp_), 0.0))) + glow_ * wood * smoothstep(0.3, 1.0, w * sign(lamp_.x - way_.x + 1e-4)) * 0.9 * exp(-toLamp * 0.8);
    ink = mix(ink, white * 0.92, uYear.x * step(0.3, abs(l.z - l.x)) * smoothstep(0.1, 0.7, -a_.y * sign(l.z - l.x)));
    lay(c, night_(ink) * (y < 0.0 ? 0.75 : 1.0), clamp(0.5 - d / px, 0.0, 1.0) * on * root);
  }
  // The nest is a heap of sticks as wide as a man is tall is long, built on for many years.
  vec2 g = q - vec2(${f(NEST.at[0])}, ${f(NEST.at[1])});
  if (abs(g.x) < 1.2 && abs(g.y) < 1.2) {
    float near_ = close_up(), far_ = on * (1.0 - near_);
    bool home_ = uWarm > -0.1 && uLand.x < 0.1;
    // Close up they are drawn by a program of their own, see CLOSE_NEST.
    if (near_ < 1.0) {
      float twig = noise(vec2(g.x * 13.0 + g.y * 21.0, g.y * 34.0 - g.x * 4.0)), twig2 = noise(vec2(g.x * 11.0 - g.y * 24.0, g.y * 30.0 + g.x * 5.0));
      float heap = blob(g, vec2(0.0, 0.0), vec2(${f(NEST.wide)}, ${f(NEST.tall)})), rough = heap + 0.16 * (max(twig, twig2) - 0.62);
      rough = max(rough, g.y - 0.2 - 0.05 * twig);
      // The bird: a dark back, a white breast and head, and a dark band through its eye. It looks about.
      if (home_) {
        float look = sin(floor(inTime(0.25) / TAU * 4.0) * 2.4) > 0.0 ? 1.0 : -1.0;
        vec2 b = g - vec2(0.12, 0.22);
        vec3 pale = vec3(0.9, 0.88, 0.83), brown = vec3(0.17, 0.12, 0.085);
        float is_ = far_ * smoothstep(-0.1, 0.0, uWarm);
        mark(c, grown(brown, 0.6), min(blob(b, vec2(0.0, 0.16), vec2(0.13, 0.24)), blob(b, vec2(-0.05, 0.0), vec2(0.1, 0.22))), px, is_);
        mark(c, grown(pale, 0.7), blob(b, vec2(0.045 * look, 0.16), vec2(0.075, 0.19)), px, is_);
        mark(c, grown(pale, 0.8), blob(b, vec2(0.02 * look, 0.42), vec2(0.075, 0.075)), px, is_);
        mark(c, grown(brown, 0.4), max(blob(b, vec2(0.02 * look, 0.42), vec2(0.078, 0.078)), abs(b.y - 0.425) - 0.016), px, is_);
        mark(c, grown(brown * 0.5, 0.2), blob(b, vec2(0.1 * look, 0.4), vec2(0.035, 0.02)), px, is_);
      }
      vec3 stick = mix(vec3(0.13, 0.1, 0.08), vec3(0.5, 0.44, 0.37), smoothstep(0.4, 0.75, max(twig, twig2)));
      mark(c, grown(stick, 0.35 + 0.5 * smoothstep(-0.2, 0.2, g.y)), rough, px, far_);
      mark(c, white * 0.95, max(rough, 0.1 + 0.05 * twig - g.y), px, far_ * uYear.x);
    }
  }
}
vec4 dead(vec2 at) {
  vec4 c = vec4(0.0);
  // Most of the picture has none of them: nothing is worked out there, not even the light.
  stand(at, ${f(FEN_AT)});
  float aside = (atan(way_.x, way_.z) - atan(${f(SNAG.x)}, ${f(SNAG.z)})) * length(vec2(${f(SNAG.x)}, ${f(SNAG.z)}));
  if (${PLACES}) return c;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
${ROUND_ME}  snags(c, round_, show, rip);
  return c;
}
`;
/** The nest and the bird on it close up, laid over the picture of the marsh, which it reads from uFen. */
export const CLOSE_NEST = COAT + GROWN + `// Light on something round: from the sky over it, from the lamp on the side that is turned to it, and round its edge from a lamp behind it.
vec3 round_lit(vec3 stuff, vec3 n) {
  float edge_ = 1.0 - n.z, side = dot(n.xy, normalize(vec2(lamp_.x - way_.x, lamp_.y - way_.y) + 1e-4));
  return night_(stuff * (amb * (0.78 + 0.34 * n.y) + beam_ * (0.12 + 0.75 * max(dot(vec3(n.xy, -n.z), lamp_), 0.0) + 0.22 * smoothstep(-0.2, 1.0, side)))
    + glow_ * (stuff * 0.8 + 0.05) * smoothstep(0.35, 0.95, edge_) * smoothstep(-0.1, 0.8, side) * exp(-toLamp * 0.8));
}
// The osprey close up, in metres from its feet: slim and upright, white under, with brown wings that reach past its tail, a brown band from
// its yellow eye down its neck, and long pale legs. px is a pixel.
void osprey(inout vec4 all_, vec2 b, float px, float on) {
  if (abs(b.x) > 0.42 || b.y < -0.12 || b.y > 0.68) return;
  vec4 c = vec4(0.0);
  float preen = now_(20.0, 3.0, 0.4, 0.55), shake = now_(24.0, 5.0, 0.3, 0.1) * sin(uTime * 38.0), fluff = 0.012 * abs(shake), stir = 0.004 * sin(inTime(1.7));
  vec3 white_ = vec3(0.88, 0.86, 0.81), brown = vec3(0.2, 0.135, 0.09), dark_ = vec3(0.075, 0.055, 0.045), skin2 = vec3(0.6, 0.63, 0.62);
  b.x += shake * 0.006 * b.y * 2.0;
  // The tail, in narrow bars, and the far wing's tip beside it.
  vec2 u = along_(b, vec2(-0.09, 0.14), vec2(-0.185, -0.06));
  bool off_;
  float s, toe, turn_, nod, r_, tip_, co, si, sn, cs, az, el, fine;
  vec2 h, q, k0, k1, k2;
  // One part after the other, those behind first. What paints them is asked for in one place: Windows writes out every call.
  vec3 paint_ = vec3(0.0);
  float soft_ = 1.0, rough_ = 0.0;
  // Its shapes, from one place to another and as thick as that at both.
  vec4 a0 = vec4(0.0), a1 = vec4(0.0);
  vec2 w0 = vec2(0.0), w1 = vec2(0.0);
  for (int part = 0; part < 7; part++) {
    int many = 0;
    vec2 at_q = b;
    if (part == 0) {
      a0 = vec4(vec2(-0.08, 0.16), vec2(-0.178, -0.045)); w0 = vec2(0.035, 0.026);
      many = 1; paint_ = mix(brown * 1.25, dark_, smoothstep(0.35, 0.65, abs(fract(u.x * 27.0) - 0.5) * 2.0)) * (1.0 - 0.35 * smoothstep(0.004, 0.0, abs(abs(u.y) - 0.009))); soft_ = 160.0; rough_ = 0.0;
    } else if (part == 1) {
      // Its legs: white trousers of feathers, and bare grey shins with scales.
      // Only the leg that is nearest is worked out, and of that only the nearest toe.
      off_ = b.x > 0.026 + 0.18 * max(b.y - 0.07, 0.0);
      s = off_ ? 0.058 : 0.002; toe = clamp(floor((b.x - s) / 0.027 + 0.8 + 0.5), 0.0, 2.0) - 0.8;
      a0 = vec4(vec2(s - 0.006, 0.09), vec2(s, 0.0)); w0 = vec2(0.0125, 0.0105);
      a1 = vec4(vec2(s, 0.004), vec2(s + toe * 0.027, -0.012)); w1 = vec2(0.0095, 0.0065);
      many = 2; paint_ = skin2 * (off_ ? 0.62 : 0.95) * (0.82 + 0.18 * smoothstep(0.2, 0.5, abs(fract(b.y * 95.0) - 0.5))); soft_ = 260.0; rough_ = 0.0;
    } else if (part == 2) {
      // Black claws that go round what it stands on.
      lay(c, vec3(0.035), clamp(0.5 - seg(b, vec2(s + toe * 0.03, -0.013), vec2(s + toe * 0.03 + 0.003, -0.029), vec2(0.0052, 0.0012), u) / px, 0.0, 1.0));
      a0 = vec4(vec2(s - 0.018, 0.165), vec2(s - 0.005, 0.068)); w0 = vec2(0.044, 0.017);
      many = 1; paint_ = white_ * (off_ ? 0.72 : 1.0) * (0.92 + 0.08 * hash(floor(b * vec2(150.0, 90.0)))); soft_ = 90.0; rough_ = 0.004 * (hash(floor(b.xx * 260.0)) - 0.5);
    } else if (part == 3) {
      // The body, and the neck that goes up from it to the head.
      turn_ = clamp(0.55 + 1.15 * mood_(4.0, 7.0), -0.75, 1.6); nod = 0.006 * mood_(2.0, 11.0);
      turn_ = mix(turn_, 1.35, preen);
      h = mix(vec2(0.052 + 0.012 * sin(turn_), 0.47 + nod), vec2(0.118, 0.395 + 0.006 * sin(uTime * 9.0)), preen);
      a0 = vec4(vec2(0.03, 0.31), vec2(-0.035, 0.17)); w0 = vec2(0.088 + fluff + stir, 0.07 + fluff);
      a1 = vec4(vec2(0.018, 0.36), h - vec2(0.008, 0.02)); w1 = vec2(0.066 + fluff, 0.043);
      vec4 f = plume(vec2(0.62 - b.y, b.x + 0.02) * vec2(38.0, 34.0));
      vec3 breast = white_ * (0.93 + 0.07 * smoothstep(0.0, 0.5, f.x) * f.w);
      // Brown streaks lie across the breast as a loose band.
      float band = smoothstep(0.045, 0.0, abs(b.y - 0.345 + 0.25 * (b.x - 0.03)) - 0.018);
      breast = mix(breast, brown * 1.5, band * smoothstep(0.5, 0.68, noise(vec2(b.x * 105.0 + 0.4 * f.y, b.y * 48.0))) * 0.8);
      // From the eye the brown goes down the side of the neck into the back.
      breast = mix(breast, brown * (0.75 + 0.5 * f.x), smoothstep(0.012, -0.012, b.x - (h.x - 0.052 + 0.11 * (h.y - b.y)) + 0.012 * f.y) * smoothstep(0.24, 0.35, b.y - 0.02 * f.z));
      many = 2; paint_ = breast; soft_ = 60.0; rough_ = 0.003 * (f.y * f.y - 0.5);
    } else if (part == 4) {
      // The folded wing: small feathers at the shoulder, larger ones below, and the long dark ones crossed over the tail, each with a pale edge.
      u = along_(b, vec2(0.0, 0.375), vec2(-0.235, -0.05));
      a0 = vec4(vec2(-0.022, 0.33), vec2(-0.088, 0.17)); w0 = vec2(0.056 + fluff, 0.06);
      a1 = vec4(vec2(-0.09, 0.18), vec2(-0.23, -0.075)); w1 = vec2(0.05, 0.008);
      float far_ = smoothstep(0.17, 0.27, u.x);
      vec4 w_ = plume(u.x < 0.13 ? u * vec2(34.0, 42.0) : vec2(u.x * 17.0 + 0.3, u.y * 26.0 + 0.4));
      vec3 wing_ = mix(brown, dark_ * 1.4, far_) * (0.78 + 0.45 * w_.z) * (0.55 + 0.45 * w_.w);
      wing_ = mix(wing_, vec3(0.62, 0.52, 0.4), smoothstep(0.2, 0.06, w_.x) * (0.55 - 0.3 * far_) * (1.0 - 0.6 * w_.y * w_.y));
      wing_ *= 1.0 - 0.35 * smoothstep(0.12, 0.0, abs(w_.y)) * (1.0 - far_);
      // The long ones lie side by side.
      float quill = (u.y + 0.05) / mix(0.1, 0.02, smoothstep(0.2, 0.47, u.x)) * 5.0;
      wing_ = mix(wing_, dark_ * (0.9 + 0.9 * fract(quill)) + 0.1 * smoothstep(0.86, 1.0, fract(quill)), smoothstep(0.215, 0.235, u.x + 0.02 * w_.y));
      many = 2; paint_ = wing_; soft_ = 80.0; rough_ = 0.003 * (w_.x - 0.6);
    } else if (part == 5) {
      // The head is a ball. What is on it goes round with it as it turns.
      r_ = 0.05; tip_ = mix(-0.04 + 0.1 * mood_(5.0, 13.0), -1.25 + 0.12 * sin(uTime * 9.0), preen); co = cos(tip_); si = sin(tip_);
      q = b - h;
      q = vec2(q.x * co + q.y * si, q.y * co - q.x * si);
      sn = sin(turn_); cs = cos(turn_);
      a0 = vec4(vec2(-0.006 * sn, 0.0), vec2(0.012 * sn, -0.004)); w0 = vec2(r_ + 0.4 * fluff, r_ * 0.86); at_q = q;
      // A few feathers stand up at the back of its neck.
      a1 = vec4(vec2(-0.034 * sn, 0.02), vec2(-0.064 * sn, 0.008 + 0.006 * preen)); w1 = vec2(0.018, 0.004);
      az = asin(clamp(q.x / r_, -0.999, 0.999)) - turn_; el = q.y / r_; fine = hash(floor(vec2(az * 13.0, el * 11.0)));
      vec3 head_ = white_ * (0.9 + 0.1 * fine);
      head_ = mix(head_, brown * (0.7 + 0.4 * fine), smoothstep(0.42, 0.6, abs(az)) * smoothstep(0.26, 0.14, abs(el - 0.1 + 0.16 * (abs(az) - 0.9)) - 0.05 * smoothstep(0.8, 1.6, abs(az))));
      head_ = mix(head_, brown, smoothstep(0.62, 0.95, el) * smoothstep(0.35, 0.75, fine) * 0.6);
      many = 2; paint_ = head_; soft_ = 120.0; rough_ = 0.0015 * fine;
    } else {
      // The bill: grey at its root, black, and hooked down over the lower half.
      k0 = vec2(0.042 * sn, -0.004); k1 = vec2(0.076 * sn, -0.012); k2 = vec2(0.083 * sn, -0.036);
      a0 = vec4(k0, k1); w0 = vec2(0.0185, 0.0125); at_q = q;
      a1 = vec4(k1, k2); w1 = vec2(0.0125, 0.0022);
      float root = length((q - k0) / vec2(0.7 + 0.3 * abs(cs), 1.0));
      many = 2; paint_ = mix(vec3(0.36, 0.42, 0.46), vec3(0.035, 0.035, 0.04), smoothstep(0.017, 0.021, root)); soft_ = 300.0; rough_ = 0.0;
    }
    flesh(at_q, a0.xy, a0.zw, w0, soft_);
    if (many > 1) flesh(at_q, a1.xy, a1.zw, w1, soft_);
    skin_(c, paint_, soft_, rough_, px);
  }
  lay(c, vec3(0.01), clamp(0.5 - (seg(q, k0 + vec2(-0.01 * sn, -0.013), mix(k1, k2, 0.35) - vec2(0.006 * sn, 0.0), vec2(0.0009), u) / px), 0.0, 1.0) * 0.8 * c.a);
  // The eye on that side: yellow, under a brow that makes it look stern, and shut now and then.
  float wink = smoothstep(0.1, 0.0, abs(mod(uTime, 4.7) - 0.15)), glint = 0.0;
  float at_ = turn_ + (az > 0.0 ? 0.82 : -0.82), seen_ = cos(at_);
  if (seen_ > 0.08) {
    vec2 e = (q - vec2(r_ * 0.97 * sin(at_), 0.0055)) / vec2(0.35 + 0.65 * seen_, 1.0);
    float d = length(e), lid = e.y - 0.0085 + 0.02 * wink;
    lay(c, vec3(0.03, 0.02, 0.015), clamp(0.5 - (d - 0.0138) / px, 0.0, 1.0));
    lay(c, vec3(0.98, 0.7, 0.06) * (0.75 + 0.35 * smoothstep(0.004, 0.011, d)), clamp(0.5 - max(d - 0.0112, lid) / px, 0.0, 1.0));
    lay(c, vec3(0.004), clamp(0.5 - max(d - 0.0061, lid) / px, 0.0, 1.0));
    glint = clamp(0.5 - (length(e - vec2(0.0035 * sign(lamp_.x - way_.x + 1e-4), 0.0045)) - 0.0021) / px, 0.0, 1.0) * (1.0 - wink);
  }
  if (c.a < 0.004) return;
  vec3 stuff = c.rgb / c.a;
  // Down at the nest less light comes to it.
  vec3 ink = round_lit(stuff, normalize(nap_)) * (0.72 + 0.28 * smoothstep(-0.02, 0.16, b.y));
  ink = mix(ink, low * 0.9 + amb * 0.5 + beam_ * 0.4, min(glint, 1.0));
  lay(all_, ink, c.a * on);
}
// The nest close up: sticks laid across each other, thicker below and finer on top, with moss and dry grass in the bowl. g is in metres from its middle.
void sticks(inout vec4 c, vec2 g, float px, float on) {
  vec2 a_;
  float heap = blob(vec2(g.x, max(g.y, -0.4) * (g.y > 0.0 ? 0.45 : 1.0)), vec2(0.0, -0.01), vec2(${f(NEST.wide * 0.62)}, ${f(NEST.tall * 0.8)}));
  mark(c, grown(vec3(0.05, 0.038, 0.03), 0.3), max(heap, g.y - 0.125 - 0.03 * noise(g.xx * 14.0)), px, on);
  for (int k = 0; k < 11; k++) {
    float n = float(k), lean = (mod(n, 2.0) < 0.5 ? 1.0 : -1.0) * (0.04 + hash(vec2(n, 3.0)) * (k < 5 ? 0.75 : 0.42)), co = cos(lean), si = sin(lean);
    vec2 p = vec2(g.x * co + g.y * si, g.y * co - g.x * si), size = vec2(k < 5 ? 0.42 : 0.62, k < 5 ? 0.082 : 0.066), at = p / size + vec2(n * 0.37, n * 0.61), cell = floor(at);
    at = (at - cell - 0.5) * size;
    float h = hash(cell + n * 17.0), j = hash(cell + n * 31.0 + 7.0), thick = mix(0.006, 0.015, h * h);
    // Where the middle of the stick is on the nest. One whose middle is on it reaches out over its edge.
    vec2 mid = (cell + 0.5 - vec2(n * 0.37, n * 0.61)) * size;
    mid = vec2(mid.x * co - mid.y * si, mid.y * co + mid.x * si);
    if (blob(vec2(mid.x, mid.y > 0.0 ? mid.y * 0.45 : mid.y), vec2(0.0, -0.015), vec2(${f(NEST.wide * 0.88)}, ${f(NEST.tall * 0.86)})) > 0.0 || mid.y > 0.135 + 0.03 * h) continue;
    float bend = (j - 0.5) * 0.09, half_ = size.x * (0.36 + 0.12 * j) - thick;
    vec2 s = vec2(at.x, at.y - bend * (at.x * at.x / size.x - 0.06));
    float d = seg(s, vec2(-half_, 0.0), vec2(half_, 0.0), vec2(thick, thick * 0.55), a_);
    if (d > px * 3.0 + 0.012) continue;
    // The stick over it throws a shadow on those under it.
    lay(c, c.rgb * 0.35, smoothstep(0.012, 0.0, d) * 0.7 * c.a * on);
    float w = clamp(-a_.y, -1.0, 1.0), bark = noise(vec2(s.x * 60.0 + n * 9.0, w * 2.0 + h * 40.0));
    vec3 wood = mix(mix(vec3(0.3, 0.21, 0.14), vec3(0.74, 0.67, 0.58), j), vec3(0.42, 0.46, 0.33), 0.5 * step(0.8, h)) * (0.7 + 0.5 * bark);
    vec3 N = vec3(-si * w, co * w, sqrt(1.0 - 0.96 * w * w));
    vec3 ink = round_lit(wood * (0.62 + 0.38 * smoothstep(-0.28, 0.14, g.y)), N);
    // Snow stays on the upper side of those that lie near the top or reach out.
    ink = mix(ink, white * 0.95, uYear.x * smoothstep(0.1, 0.5, w + 0.5 * (bark - 0.5)) * smoothstep(-0.2, 0.06, g.y + 0.25 * abs(g.x) + 0.1 * (j - 0.5)));
    lay(c, ink, clamp(0.5 - d / px, 0.0, 1.0) * on);
  }
}
void main() {
  vec4 c = texelFetch(uFen, ivec2(gl_FragCoord.xy), 0);
  float near_ = close_up(), on = 1.0;
  oColour = c;
  if (vAt.y < SHORE + 0.05 || near_ <= 0.0) return;
  stand(vAt, ${f(FEN_AT)});
  float round_ = atan(way_.x, way_.z), z = ${f(SNAG.z)}, r = length(vec2(${f(SNAG.x)}, z)), px = uPixel * r / F_;
  vec2 g = vec2((round_ + uHead.x * 0.22 * ${f(EYE_)} / r - atan(${f(SNAG.x)}, z)) * r, eye_.y + way_.y * r) - vec2(${f(NEST.at[0])}, ${f(NEST.at[1])});
  if (abs(g.x) > 1.2 || abs(g.y) > 1.2) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  stand(vAt, ${f(FEN_AT)});
  lamps(${f(FEN_AT)});
  toLamp = abs(atan(lamp_.x, lamp_.z) - round_);
  bool home_ = uWarm > -0.1 && uLand.x < 0.1;
  sticks(c, g, px, on * near_);
  // Snow lies on it in the winter, in the bowl and on the sticks.
  float swell = 0.105 + 0.085 * sqrt(max(0.0, 1.0 - g.x * g.x / 0.36)) + 0.02 * (noise(vec2(g.x * 6.0, 3.0)) - 0.5), rag = 0.1 + 0.05 * (noise(vec2(g.x * 17.0, 7.0)) - 0.6);
  if (uYear.x > 0.0) lay(c, mix(white, top * 1.15, 0.42 * smoothstep(0.08, 0.0, g.y - swell + 0.1)), clamp(0.5 - max(g.y - swell, max(abs(g.x) - 0.6, rag - g.y)) / px, 0.0, 1.0) * on * near_ * uYear.x);
  if (home_) osprey(c, g - vec2(0.1, 0.165), px, on * near_ * smoothstep(-0.1, 0.0, uWarm));
  oColour = c;
}
`;
