/** The marsh to the east: tussocks and beds of sedge with cotton grass in still pools, and behind them a pine that died
 *  standing long ago, with an osprey's nest in its top. In a calm and cool dawn mist lies between them. It is worked out in metres, as
 *  the shore to the west-south-west is, and needs METRES before it. */
import { EYE as EYE_ } from "./scene-brink.js";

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
export const FEN = "uniform vec4 uTuft[" + TUSSOCKS.length + "], uLimb[" + LIMBS.length + "];\nuniform vec2 uGirth[" + LIMBS.length + "];\n" + `
// What the sedge looks like just now: green, rust red in the autumn and straw in the winter. tip is how far up a blade it is.
vec3 sedge(float own, float tip) {
  vec3 green = mix(vec3(0.1, 0.16, 0.04), vec3(0.34, 0.42, 0.1), tip), rust = mix(vec3(0.24, 0.12, 0.04), vec3(0.78, 0.42, 0.1), tip), straw = mix(vec3(0.22, 0.17, 0.1), vec3(0.72, 0.6, 0.4), tip);
  return mix(mix(green, rust, uYear.y), straw, max(uYear.z, uYear.x)) * (0.65 + 0.7 * own);
}
float toLamp = 0.0, gust_ = 0.0;
// The light on it: from the sky, and through it from a lamp that stands behind.
vec3 grown(vec3 stuff, float tip) { return night_(stuff * (amb * (0.55 + 0.6 * tip) + beam_ * (0.18 + 0.4 * tip)) + glow_ * stuff * (0.3 + 1.5 * tip) * exp(-toLamp * 1.3)); }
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
float seg(vec2 q, vec2 a, vec2 b, vec2 ends, out vec2 along) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0), r = mix(ends.x, ends.y, t);
  along = vec2(t, (w.x * v.y - w.y * v.x) / length(v) / r);
  return length(w - v * t) - r;
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void mark(inout vec4 c, vec3 stuff, float d, float px, float on) { lay(c, stuff, clamp(0.5 - d / px, 0.0, 1.0) * on); }
// The dead pines, with the nest and the bird that sits on it from spring to autumn.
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
    // Silver, with long dark splits, and a last piece of bark at the foot.
    float w = clamp(a_.y, -1.0, 1.0), fibre = noise(vec2(w * 3.0 + float(i) * 7.0, q.y * 1.4)), split_ = noise(vec2(w * 7.0 + float(i) * 3.0, q.y * 0.9 + 4.0));
    vec3 wood = mix(vec3(0.42, 0.41, 0.4), vec3(0.78, 0.74, 0.68), fibre) * (1.0 - 0.5 * smoothstep(0.6, 0.75, split_));
    wood = mix(wood, vec3(0.3, 0.19, 0.12), smoothstep(0.6, 0.7, noise(q * vec2(5.0, 1.6) + 2.0)) * smoothstep(3.2, 1.0, q.y) * 0.8);
    vec3 N = vec3(w, 0.15, -sqrt(max(0.0, 1.0 - w * w)));
    vec3 ink = wood * (amb * 0.9 + beam_ * (0.1 + 0.9 * max(dot(N, lamp_), 0.0))) + glow_ * wood * smoothstep(0.3, 1.0, w * sign(lamp_.x - way_.x + 1e-4)) * 0.9 * exp(-toLamp * 0.8);
    ink = mix(ink, white * 0.92, uYear.x * step(0.3, abs(l.z - l.x)) * smoothstep(0.1, 0.7, -a_.y * sign(l.z - l.x)));
    lay(c, night_(ink) * (y < 0.0 ? 0.75 : 1.0), clamp(0.5 - d / px, 0.0, 1.0) * on);
  }
  // The nest is a heap of sticks as wide as a man is tall is long, built on for many years.
  vec2 g = q - vec2(${f(NEST.at[0])}, ${f(NEST.at[1])});
  if (abs(g.x) < 1.2 && abs(g.y) < 1.2) {
    float twig = noise(vec2(g.x * 13.0 + g.y * 21.0, g.y * 34.0 - g.x * 4.0)), twig2 = noise(vec2(g.x * 11.0 - g.y * 24.0, g.y * 30.0 + g.x * 5.0));
    float heap = blob(g, vec2(0.0, 0.0), vec2(${f(NEST.wide)}, ${f(NEST.tall)})), rough = heap + 0.16 * (max(twig, twig2) - 0.62);
    rough = max(rough, g.y - 0.2 - 0.05 * twig);
    // The bird: a dark back, a white breast and head, and a dark band through its eye. It looks about.
    if (uWarm > -0.1 && uLand.x < 0.1) {
      float look = sin(floor(inTime(0.25) / TAU * 4.0) * 2.4) > 0.0 ? 1.0 : -1.0;
      vec2 b = g - vec2(0.12, 0.22);
      vec3 pale = vec3(0.9, 0.88, 0.83), brown = vec3(0.17, 0.12, 0.085);
      float is_ = on * smoothstep(-0.1, 0.0, uWarm);
      mark(c, grown(brown, 0.6), min(blob(b, vec2(0.0, 0.16), vec2(0.13, 0.24)), blob(b, vec2(-0.05, 0.0), vec2(0.1, 0.22))), px, is_);
      mark(c, grown(pale, 0.7), blob(b, vec2(0.045 * look, 0.16), vec2(0.075, 0.19)), px, is_);
      mark(c, grown(pale, 0.8), blob(b, vec2(0.02 * look, 0.42), vec2(0.075, 0.075)), px, is_);
      mark(c, grown(brown, 0.4), max(blob(b, vec2(0.02 * look, 0.42), vec2(0.078, 0.078)), abs(b.y - 0.425) - 0.016), px, is_);
      mark(c, grown(brown * 0.5, 0.2), blob(b, vec2(0.1 * look, 0.4), vec2(0.035, 0.02)), px, is_);
    }
    vec3 stick = mix(vec3(0.13, 0.1, 0.08), vec3(0.5, 0.44, 0.37), smoothstep(0.4, 0.75, max(twig, twig2)));
    mark(c, grown(stick, 0.35 + 0.5 * smoothstep(-0.2, 0.2, g.y)), rough, px, on);
    mark(c, white * 0.95, max(rough, 0.1 + 0.05 * twig - g.y), px, on * uYear.x);
  }
}
// Mist that lies over the water, that far away: thicker in some places and thinner in others, and it wanders.
void mist(inout vec4 c, float r, float n, float much) {
  float y = eye_.y + way_.y * r;
  if (much < 0.01 || y < 0.0 || y > 2.6) return;
  float x = atan(way_.x, way_.z) * r, drift = slowly(20.0) * (0.4 + 0.12 * n);
  float puff = noise(vec2(x * 0.33 + drift + n * 7.0, y * 0.9 + n * 3.0)) * 0.65 + noise(vec2(x * 0.9 - drift * 0.6 + n * 5.0, y * 2.3 - drift)) * 0.35;
  float on = smoothstep(0.28, 0.75, puff) * exp(-y * y / (0.35 + 0.9 * puff)) * smoothstep(0.0, 0.3 + 0.5 * puff, y) * smoothstep(0.62, 0.38, abs(atan(way_.x, way_.z) - 0.02 * n));
  vec3 ink = mix(mix(low, top, 0.2), glow_ + low * 0.4, 0.4 * exp(-toLamp * 1.6));
  lay(c, ink, on * much * 0.5);
}
vec4 fen(vec2 at) {
  vec4 c = vec4(0.0);
  stand(at, ${f(FEN_AT)});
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
  float wool = smoothstep(0.55, 0.75, uWarm) * uLand.y * (1.0 - uYear.y) * (1.0 - uYear.x);
  //<far
  mist(c, 34.0, 1.0, dawn);
  snags(c, round_, show, rip);
  mist(c, 21.0, 2.0, dawn);
  //far>
  if (at.y < SHORE + ${f(FEN_LOW)} && uLand.y > 0.0) {
    //<far
    for (int i = 0; i < 6; i++) bed(c, 19.0 - 1.15 * float(i), float(i), show, wool);
    mist(c, 13.0, 3.0, dawn);
    //far>
    //<near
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
    //near>
  }
  return c;
}
`;
