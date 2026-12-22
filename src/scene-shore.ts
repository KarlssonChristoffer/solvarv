/** The shore on the other side of the lake: points and bays, stones and grass along the water, and an open wood of
 *  spruce, pine and birch that the low sun shines through. It is solid only low down, so that the sun goes down
 *  behind it when it should. */
import { COUNTS, FRAMES } from "./trees.js";

const from = (kind: number) => COUNTS.slice(0, kind).reduce((n, k) => n + k, 0);
// Spruce, old pine, birch and young pine: where the first of each lies among the grown trees, and how many there are.
const ORDER = [1, 0, 2, 3];
const vec = (n: number[]) => `vec4(${n.map((v) => v.toFixed(3)).join(", ")})`;
const frames = ORDER.map((k) => FRAMES[from(k)]!);

export const WOODS = `precision highp sampler2DArray;
uniform sampler2DArray uTrees;
const vec4 FIRST = ${vec(ORDER.map(from))}, MANY = ${vec(ORDER.map((k) => COUNTS[k]!))};
const vec4 WIDE = ${vec(frames.map((f) => f.wide))}, LOW = ${vec(frames.map((f) => f.low))}, HIGH = ${vec(frames.map((f) => f.high))};
// How near the shore is that way, 0 at the back of a bay and 1 at the end of a point. Two of the points are long, in the
// north-west and the north-east.
float nearR(float t) {
  float out_ = max(1.0 - abs(fract(t - ISLE_A + 0.5) - 0.5) / 0.028, 1.0 - abs(fract(t - ISLE_B + 0.5) - 0.5) / 0.024);
  return max(smoothstep(0.4, 0.62, oneR(t, 9.0, 11.0)) * (0.55 + 0.45 * oneR(t, 4.0, 2.0)), smoothstep(0.0, 0.6, out_));
}
// How far under the horizon the water meets the land there.
float waterline(float t) { return 0.0088 + 0.0145 * nearR(t) + 0.0022 * oneR(t, 23.0, 4.0) + 0.001 * oneR(t, 67.0, 2.0); }
// How high the ground is behind the water's edge, over the horizon. It is all of the shore that nothing shines through.
float groundR(float t) { return (0.001 + 0.003 * oneR(t, 7.0, 3.0) + 0.0065 * oneR(t, 170.0, 8.0) * oneR(t, 61.0, 1.0)) * (0.4 + 0.6 * uLand.y); }
// The n:th place for a tree in one of the three rows, 0 the one farthest off: how far to the side of its middle the tree stands, in
// places, how high over the horizon it reaches, 0 where none grows, which kind it is, and a number of its own.
float rowOf_(float row) { return steps_(92.0 - 17.0 * row); }
vec4 planted(float row, float n) {
  float many = rowOf_(row), w = mod(n, many), t = (w + 0.5) / many;
  float h = hash(vec2(w, 21.0 + row)), g = hash(vec2(w, 27.0 + row)), k = hash(vec2(w, 33.0 + row));
  // They stand in groups with openings between them, one kind here and another there.
  float group = oneR(t, 11.0, 3.0 + 6.0 * row), kind_ = 0.55 * k + 0.45 * oneR(t, 6.0, 17.0 + row);
  // In the north they are few and low, so that the mountains and the midnight sun are seen over them.
  float north_ = smoothstep(24.0, 42.0, abs(fract(t + 0.5) - 0.5) * 360.0);
  float grows = step(g, mix(0.72, 1.0, smoothstep(0.2, 0.45, group)) * mix(0.35, 1.0, north_));
  // All three rows leave openings, closer together than the sun is wide, so that some of it always comes through.
  float gap = (t + (k - 0.5) * 0.6 / many) * steps_(18.0), way = abs(fract(gap) - 0.5 - (hash(vec2(floor(gap), 45.0)) - 0.5) * 0.35);
  grows *= step(kind_ > 0.66 || h > 0.84 ? 0.26 : 0.17, way);
  float tall = (0.0175 + 0.012 * h + 0.0075 * h * h * h + 0.004 * group) * (0.8 + 0.22 * nearR(t)) * mix(0.38, 1.0, north_) * uLand.y;
  return vec4((k - 0.5) * 0.6, tall * grows, uLand.w > 0.5 ? 2.0 : kind_ < 0.5 ? 0.0 : kind_ > 0.66 ? 2.0 : h > 0.84 ? 1.0 : 3.0, fract(h * 17.0 + k));
}
// How much of the sun the trees stand in front of. Each hides as much as there is of it before the disc, so it glides.
float leaves(vec2 at, float t) {
  float got = 0.0;
  for (int i = 0; i < 21; i++) {
    float row = float(i / 7), many = rowOf_(row), n = floor(t * many) + float(i % 7 - 3);
    vec4 it = planted(row, n);
    float off = (n + 0.5 + it.x - t * many) * ROUND / many, high = it.y - (at.y - SHORE);
    got += (1.0 - smoothstep(0.012, 0.042, abs(off))) * smoothstep(-0.026, 0.026, high) * it.y;
  }
  return min(got * 2.6, 0.5);
}
// One small tree at q, which is 1 tall: the picture of a grown one in plain light. How much of the pixel it covers is the last.
vec4 small(vec2 q, int kind, float own, float px, float behind, float toSun, vec3 shade_) {
  float f = WIDE[kind];
  vec2 at = vec2(0.5 + 0.5 * q.x / f, (q.y - LOW[kind]) / HIGH[kind]);
  vec4 A = vec4(0.0), B = vec4(0.0);
  if (min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) {
    float n = 2.0 * (FIRST[kind] + floor(own * MANY[kind])), lod = max(0.0, log2(px * float(textureSize(uTrees, 0).x) / sqrt(2.0 * f * HIGH[kind])) - 0.9);
    A = textureLod(uTrees, vec3(at, n), lod);
    B = textureLod(uTrees, vec3(at, n + 1.0), lod);
  }
  bool birchy = kind == 2;
  float l = A.b / max(A.a, 0.01), own_ = B.b / max(B.a, 0.01), on = A.a, stem = A.g;
  // Of an old pine only the crown is in the picture: under it is its bare red stem.
  if (kind == 1) stem = max(stem, (1.0 - smoothstep(0.004, 0.011 + px, abs(q.x))) * step(0.0, q.y) * step(q.y, 0.8));
  if (birchy) on *= smoothstep(0.0, 0.15, own_ + 0.15 - 1.2 * uYear.z) * (1.0 - uYear.x);
  vec3 bark = birchy ? vec3(0.62, 0.6, 0.56) : kind == 0 ? vec3(0.2, 0.15, 0.12) : mix(vec3(0.3, 0.2, 0.15), vec3(0.62, 0.33, 0.17), smoothstep(0.3, 0.7, q.y));
  vec3 green = birchy ? mix(mix(vec3(0.2, 0.32, 0.08), leaf, 0.45), vec3(0.86, 0.6, 0.1), smoothstep(0.0, 0.3, uYear.y * 1.3 - 0.3 * own_)) : kind == 0 ? vec3(0.065, 0.125, 0.07) : vec3(0.115, 0.18, 0.085);
  float side = 0.5 + 0.5 * clamp(q.x / (0.4 * f), -1.0, 1.0) * toSun;
  vec3 ink = lit(green * (0.45 + 1.1 * l) * (0.8 + 0.4 * own), 0.2 + 0.55 * side * l + 0.25 * smoothstep(8.0, 40.0, a));
  // A low sun behind it shines through where it is thin: at the ends of the boughs and at the edges.
  float thin_ = on * (1.0 - on) * 4.0;
  ink += key * (birchy ? mix(vec3(0.5, 0.5, 0.12), vec3(0.9, 0.62, 0.14), uYear.y) : vec3(0.8, 0.6, 0.26)) * behind * (thin_ * 0.9 + (birchy ? 0.55 * l : 0.12 * l));
  vec4 c = vec4(lit(bark * 0.8, 0.15 + 0.5 * side) * stem, stem);
  c = c * (1.0 - on) + vec4(ink * on, on);
  float snow = B.g * uYear.x;
  return c * (1.0 - snow) + vec4(mix(shade_ * 0.75, white, 0.2 + 0.6 * B.r / max(B.g, 0.01) * side) * snow, snow);
}
// How much of this pixel the near shore covers, which the lake and the sun's light take from here.
float isle_ = 0.0;
vec3 shore(vec3 c, vec2 p, float t, float y, vec3 haze, float thick) {
  float wet_ = waterline(t), top_ = groundR(t), toSun = clamp((sun.x - p.x) * uWide * 9.0, -1.0, 1.0);
  if (y > 0.046) return c;
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  // Under the water's edge lies the bank's own shade, which the lake's blurred mirror image reads a little of.
  c = mix(mix(lit(vec3(0.06, 0.08, 0.045), 0.3), shade_ * 0.8, uYear.x), c, under(-wet_ - y));
  if (y < -wet_ - 0.004) return c;
  float behind = exp(-abs((sun.x - p.x) * uWide) * 2.6) * (1.0 - smoothstep(6.0, 30.0, a)) * (1.0 - 0.8 * veil);
  float near_ = clamp((wet_ - 0.0095) / 0.0145, 0.0, 1.0);
  vec4 land = vec4(0.0);
  // The ground: dark under the trees, grass and stones along the water. The nearer the water the less air lies before it.
  float k = clamp((y + wet_) / (top_ + wet_), 0.0, 1.0), fine_ = noiseR(t, 300.0, 0.0, y * 900.0), rough_ = noiseR(t, 90.0, 5.0, y * 420.0);
  vec3 grass = mix(vec3(0.2, 0.27, 0.09), vec3(0.45, 0.35, 0.16), max(uYear.y, uYear.z));
  vec3 earth = mix(grass, vec3(0.05, 0.075, 0.035), smoothstep(0.1, 0.32, k + 0.4 * (rough_ - 0.5))) * (0.6 + 0.8 * fine_);
  float stony = smoothstep(0.42, 0.6, oneR(t, 27.0, 9.0));
  float stones = stony * (1.0 - smoothstep(0.12, 0.3, k + 0.3 * (0.5 - oneR(t, 210.0, 1.0))));
  earth = mix(earth, vec3(0.42, 0.39, 0.37) * (0.55 + 0.75 * oneR(t, 340.0, 4.0)), stones);
  vec3 ground = mix(lit(earth, 0.3 + 0.2 * fine_), mix(shade_, white, 0.25 + 0.5 * fine_), uYear.x * smoothstep(0.02, 0.12, k) * (1.0 - 0.6 * smoothstep(0.15, 0.5, k + 0.6 * (rough_ - 0.5))));
  ground *= mix(0.45, 1.0, smoothstep(0.0, 0.07, k));
  ground += key * vec3(0.9, 0.7, 0.3) * behind * 0.25 * smoothstep(0.75, 1.0, k);
  float solid = under(y - top_) * under(-wet_ - y);
  // The row behind, the ground, and the two rows in front of it.
  for (int i = 0; i < 9; i++) {
    float row = float(i / 3), many = rowOf_(row), n = floor(t * many) + float(i % 3 - 1);
    if (i == 3) land = land * (1.0 - solid) + vec4(mix(ground, haze, 0.18 - 0.1 * near_ + 0.42 * thick) * solid, solid);
    vec4 it = planted(row, n);
    if (it.y < 0.003) continue;
    float at = n + 0.5 + it.x, foot = -wet_ * (0.42 * row + 0.1 * fract(it.w * 7.0)), tall = it.y - foot;
    vec2 q = vec2((t * many - at) * ROUND / many, y - foot) / tall;
    vec4 one_ = small(vec2(it.w > 0.5 ? q.x : -q.x, q.y), int(it.z), fract(it.w * 2.0), edge / tall, behind, it.w > 0.5 ? toSun : -toSun, shade_);
    one_.rgb = mix(one_.rgb, haze * one_.a, 0.26 - 0.08 * row + 0.12 * (0.5 - near_) + 0.45 * thick);
    land = land * (1.0 - one_.a) + one_;
  }
  isle_ = land.a;
  return c * (1.0 - land.a) + land.rgb;
}
`;
