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
// How far out on a point that way is: 0 in the bays, and 1 a little way in from its end. Two of the points are long, in
// the north-west and the north-east.
float nearR(float t) {
  float out_ = max(1.0 - abs(fract(t - ISLE_A + 0.5) - 0.5) / 0.03, 1.0 - abs(fract(t - ISLE_B + 0.5) - 0.5) / 0.026);
  return clamp(max((oneR(t, 9.0, 11.0) - 0.46) / 0.26, 1.6 * out_), 0.0, 1.0);
}
// How far under the horizon the water meets the land in the bays, and how much further down on the points before them.
float bayR(float t) { return 0.0082 + 0.0075 * smoothstep(0.25, 0.75, oneR(t, 6.0, 4.0)) + 0.001 * oneR(t, 47.0, 2.0); }
float pointR(float t, float n) { return n > 0.0 ? 0.0045 + 0.0066 * smoothstep(0.2, 0.8, oneR(t, 3.0, 2.0)) + 0.002 * sqrt(n) : 0.0; }
// The low wood that covers the ground, in tiers from the back down to the water: how high the tree here in the tier is
// just here, in parts of the tallest, and a number of its own. Some are pointed and some are round.
vec2 crownR(float t, float tier) {
  float many = steps_(104.0 - 16.0 * tier), x = t * many + 0.5 * (oneR(t, 290.0, tier) - 0.5), h = hash(vec2(mod(floor(x), many), 71.0 + tier));
  float off = 2.0 * abs(fract(x) - 0.5 - 0.3 * (h - 0.5));
  return vec2((0.35 + 0.65 * h) * (0.55 + 0.6 * oneR(t, 21.0, tier)) * (fract(h * 7.0) < 0.6 + 0.3 * uYear.x ? pow(max(0.0, 1.0 - off), 1.4) : sqrt(max(0.0, 1.0 - off * off)) * 0.8), h);
}
// How high the ground is behind the water's edge with that wood on it. It is all of the shore that nothing shines through.
float groundR(float t) { return (0.002 * oneR(t, 7.0, 3.0) + 0.0085 * crownR(t, 0.0).x) * (0.4 + 0.6 * uLand.y); }
// How far under the horizon the foot of the tree asked for last is.
float foot_ = 0.0;
// The n:th place for a tree in one of the three rows, 0 the one farthest off: how far to the side of its middle the tree stands, in
// places, how high over the horizon it reaches, 0 where none grows, which kind it is, and a number of its own.
float rowOf_(float row) { return steps_(108.0 - 21.0 * row); }
vec4 planted(float row, float n) {
  float many = rowOf_(row), w = mod(n, many), t = (w + 0.5) / many;
  float h = hash(vec2(w, 21.0 + row)), g = hash(vec2(w, 27.0 + row)), k = hash(vec2(w, 33.0 + row));
  // They stand in groups with openings between them, one kind here and another there.
  float group = oneR(t, 11.0, 3.0 + 6.0 * row), kind_ = 0.55 * k + 0.45 * oneR(t, 6.0, 17.0 + row);
  // In the north they are few and low, so that the mountains and the midnight sun are seen over them.
  float north_ = smoothstep(24.0, 42.0, abs(fract(t + 0.5) - 0.5) * 360.0);
  float grows = step(g, mix(0.85, 1.0, smoothstep(0.2, 0.45, group)) * mix(0.35, 1.0, north_));
  // All three rows leave openings with only young trees in them, closer together than the sun is wide, so that some of it
  // always comes through.
  float gap = (t + (k - 0.5) * 0.6 / many) * steps_(18.0), r_ = hash(vec2(floor(gap), 45.0)), way = abs(fract(gap) - 0.5 - (r_ - 0.5) * 0.35);
  float open_ = 1.0 - step((kind_ > 0.66 || h > 0.84 ? 0.26 : 0.17) + 0.12 * smoothstep(0.55, 0.8, fract(r_ * 9.0)), way), n_ = nearR(t), bay = bayR(t);
  foot_ = row > 1.5 && n_ > 0.1 ? (bay + pointR(t, n_)) * (0.8 + 0.14 * g) : bay * (0.3 + 0.3 * row + 0.1 * g);
  float tall = (0.0165 + 0.0105 * h + 0.008 * h * h * h + 0.007 * smoothstep(0.15, 0.85, group)) * (0.8 + 0.19 * n_) * mix(1.0, 0.4 + 0.18 * k, open_) * mix(0.38, 1.0, north_) * uLand.y;
  return vec4((k - 0.5) * 0.6, tall * grows, uLand.w > 0.5 ? 2.0 : kind_ < 0.5 ? 0.0 : kind_ > 0.66 ? 2.0 : h > 0.84 && open_ < 0.5 ? 1.0 : 3.0, fract(h * 17.0 + k));
}
// One small tree at q, which is 1 tall: the picture of a grown one in plain light. How much of the pixel it covers is the last.
vec4 small(vec2 q, int kind, float own, float px, float behind, float toSun, vec3 shade_) {
  float f = WIDE[kind];
  vec2 at = vec2(0.5 + 0.5 * q.x * (kind == 0 ? 0.76 : 1.0) / f, (q.y - LOW[kind]) / HIGH[kind]);
  vec4 A = vec4(0.0), B = vec4(0.0);
  if (kind != 1 && min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) {
    float n = 2.0 * (FIRST[kind] + floor(own * MANY[kind])), lod = max(0.0, log2(px * float(textureSize(uTrees, 0).x) / sqrt(2.0 * f * HIGH[kind])) - 0.9);
    A = textureLod(uTrees, vec3(at, n), lod);
    B = textureLod(uTrees, vec3(at, n + 1.0), lod);
  }
  bool birchy = kind == 2;
  float l = A.b / max(A.a, 0.01), own_ = B.b / max(B.a, 0.01), on = A.a, stem = A.g;
  // An old pine is a bare red stem with a few round tufts at the top. So small, its own picture is only a square, so it is drawn.
  if (kind == 1) {
    vec3 x_ = (q.x - vec3(-0.1, 0.09, 0.01) * (0.8 + 0.5 * own)) / vec3(0.18, 0.17, 0.14), y_ = (q.y - vec3(0.7, 0.79, 0.88)) / vec3(0.12, 0.12, 0.11), tuft = 1.0 - x_ * x_ - y_ * y_;
    stem = (1.0 - smoothstep(0.006, 0.014 + px, abs(q.x))) * step(0.0, q.y) * step(q.y, 0.8);
    on = smoothstep(0.0, 0.8, max(tuft.x, max(tuft.y, tuft.z)));
    l = 0.2 + 0.35 * smoothstep(-0.7, 0.8, tuft.x > max(tuft.y, tuft.z) ? y_.x : tuft.y > tuft.z ? y_.y : y_.z);
  }
  if (birchy) on *= smoothstep(0.0, 0.15, own_ + 0.15 - 1.2 * uYear.z) * (1.0 - uYear.x);
  vec3 bark = birchy ? vec3(0.62, 0.6, 0.56) : kind == 0 ? vec3(0.2, 0.15, 0.12) : mix(vec3(0.3, 0.2, 0.15), vec3(0.62, 0.33, 0.17), smoothstep(0.3, 0.7, q.y));
  vec3 green = birchy ? mix(mix(vec3(0.2, 0.32, 0.08), leaf, 0.45), vec3(0.86, 0.6, 0.1), smoothstep(0.0, 0.3, uYear.y * 1.3 - 0.3 * own_)) : kind == 0 ? vec3(0.065, 0.125, 0.07) : vec3(0.115, 0.18, 0.085);
  float side = 0.5 + 0.5 * clamp(q.x / (0.4 * f), -1.0, 1.0) * toSun;
  vec3 ink = lit(green * (0.45 + 1.1 * l) * (0.8 + 0.4 * own), 0.2 + 0.55 * side * l + 0.25 * smoothstep(8.0, 40.0, a));
  // A low sun behind it shines through where it is thin: at the ends of the boughs and at the edges.
  float thin_ = on * (1.0 - on) * 4.0;
  ink += key * (birchy ? mix(vec3(0.5, 0.5, 0.12), vec3(0.9, 0.62, 0.14), uYear.y) : vec3(0.8, 0.6, 0.26)) * behind * (thin_ * (0.7 + 1.1 * (1.0 - smoothstep(1.0, 5.0, a))) * (1.0 - 0.5 * uYear.x) + (birchy ? 0.55 * l : 0.12 * l));
  vec4 c = vec4(lit(bark * 0.8, 0.15 + 0.5 * side) * stem, stem);
  c = c * (1.0 - on) + vec4(ink * on, on);
  float snow = (kind == 1 ? on * smoothstep(0.3, 0.7, l) * 0.7 : B.g) * uYear.x;
  return c * (1.0 - snow) + vec4(mix(shade_ * 0.75, white, 0.2 + 0.6 * (kind == 1 ? 0.8 : B.r / max(B.g, 0.01)) * side) * snow, snow);
}
// How much of this pixel the near shore covers, which the lake and the sun's light take from here, and how far down its
// mirror image begins: that goes over from the bay's to the point's little by little where a point ends.
float isle_ = 0.0, line_ = 0.0;
// A piece of the shore from its waterline up to its top: stones and grass along the water, and over them the low wood.
vec4 bank(float t, float y, float wet_, float top_, float tall, float behind, vec3 shade_) {
  float k = clamp((y + wet_) / (top_ + wet_), 0.0, 1.0), up_ = y + wet_, fine_ = noiseR(t, 300.0, 0.0, y * 900.0), rough_ = oneR(t, 210.0, 1.0);
  vec3 grass = mix(vec3(0.2, 0.27, 0.09), vec3(0.45, 0.35, 0.16), max(uYear.y, uYear.z)) * (0.6 + 0.8 * fine_);
  float stones = smoothstep(0.42, 0.6, oneR(t, 27.0, 9.0)) * (1.0 - smoothstep(0.003, 0.0055, up_ + 0.004 * (0.5 - rough_)));
  grass = mix(grass, vec3(0.42, 0.39, 0.37) * (0.55 + 0.75 * fine_), stones);
  vec3 c = mix(lit(grass, 0.3 + 0.2 * fine_), mix(shade_, white, 0.25 + 0.5 * fine_), uYear.x * smoothstep(0.0, 0.0016, up_));
  for (int i = 0; i < 4; i++) {
    float tier = float(i);
    vec2 it = crownR(t, tier);
    float tip = i == 0 ? top_ : mix(top_ - 0.004, 0.0015 - wet_, tier / 3.0) + tall * (it.x + 0.22 * (rough_ - 0.5)) * (0.55 + 0.45 * smoothstep(0.0, 0.02, top_ + wet_)), under_ = clamp((tip - y) / 0.009, 0.0, 1.0);
    bool birchy = fract(it.y * 7.0) >= 0.6 + 0.3 * uYear.x;
    vec3 green = birchy ? mix(mix(vec3(0.17, 0.27, 0.07), leaf, 0.3), vec3(0.7, 0.47, 0.09), uYear.y) : mix(vec3(0.07, 0.13, 0.07), vec3(0.12, 0.18, 0.08), fract(it.y * 13.0));
    if (birchy) green = mix(green, vec3(0.24, 0.19, 0.16), max(uYear.x, uYear.z));
    // Light falls on the tops, and it is dark in under them, where the next ones stand.
    vec3 ink = lit(green * (1.25 - 0.95 * under_) * (0.75 + 0.5 * fine_), 0.42 - 0.3 * under_);
    // In winter there is rime on all of it, and snow on the tops.
    ink = mix(ink, shade_ * (0.72 - 0.3 * under_), uYear.x * (birchy ? 0.34 : 0.46));
    ink = mix(ink, mix(shade_, white, 0.4), uYear.x * (1.0 - smoothstep(-0.3, 0.8, under_ + 0.7 * (fine_ - 0.5))) * (birchy ? 0.12 : 0.42));
    ink += key * vec3(0.9, 0.7, 0.3) * behind * (i == 0 ? 0.3 : 0.1) * (1.0 - smoothstep(0.0, 0.3, under_));
    c = mix(c, ink, under(y - tip) * smoothstep(0.0002, 0.0022, up_));
  }
  float solid = under(y - top_) * under(-up_);
  return vec4(c * mix(0.5, 1.0, smoothstep(0.0, 0.0014, up_)), 1.0) * solid;
}
vec3 shore(vec3 c, vec2 p, float t, float y, vec3 haze, float thick, float ts, float lowSun) {
  float near_ = nearR(t), bay_ = bayR(t), wet_ = bay_ + pointR(t, near_), got = 0.0, top_ = groundR(t), toSun = clamp((sun.x - p.x) * uWide * 9.0, -1.0, 1.0);
  line_ = mix(bay_, wet_, smoothstep(0.0, 0.25, near_));
  if (y > 0.046) return c;
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  // Under the water's edge lies the bank's own shade, which the lake's blurred mirror image reads a little of.
  c = mix(mix(lit(vec3(0.06, 0.08, 0.045), 0.3), shade_ * 0.8, uYear.x), c, under(-wet_ - y));
  // Low down in the picture is written how much of the sun is hidden. There the same trees are asked how much they stand
  // in front of it. Each hides as much as there is of it before the disc, so it glides.
  bool asked = y < HIDDEN_AT + 0.007;
  if (asked ? lowSun <= 0.0 : y < -wet_ - 0.004) return c;
  float behind = exp(-abs((sun.x - p.x) * uWide) * 2.6) * (1.0 - smoothstep(6.0, 30.0, a)) * (1.0 - 0.8 * veil);
  vec4 land = vec4(0.0);
  // The row behind, the land round the bay, a row on it, the points before it, and the row nearest to us.
  for (int i = 0; i < 21; i++) {
    int k = i % 7 - 3;
    if (!asked && abs(k) > 1) continue;
    float row = float(i / 7), many = rowOf_(row), here = (asked ? ts : t) * many, n = floor(here) + float(k);
    if (!asked && (i == 9 || (i == 16 && near_ > 0.0))) {
      // A point is low at its end, so that the bay is seen behind it.
      float wet = i == 9 ? bay_ : wet_, to = i == 9 ? top_ : 0.001 - wet_ + (0.0065 + 0.014 * crownR(t, 1.0).x) * near_ * (1.6 - 0.6 * near_);
      vec4 some = bank(t, y, wet, to, i == 9 ? 0.0125 : 0.0115, behind, shade_);
      some.rgb = mix(some.rgb, haze * some.a, (i == 9 ? 0.46 : 0.03) + 0.42 * thick);
      land = land * (1.0 - some.a) + some;
    }
    vec4 it = planted(row, n);
    if (it.y < 0.003) continue;
    if (asked) {
      float off = (n + 0.5 + it.x - here) * ROUND / many;
      got += (1.0 - smoothstep(0.012, 0.042, abs(off))) * smoothstep(-0.026, 0.026, it.y - sun.y + SHORE) * it.y;
      continue;
    }
    float at = n + 0.5 + it.x, tall = it.y + foot_;
    vec2 q = vec2((here - at) * ROUND / many, y + foot_) / tall;
    vec4 one_ = small(vec2(it.w > 0.5 ? q.x : -q.x, q.y), int(it.z), fract(it.w * 2.0), edge / tall, behind, it.w > 0.5 ? toSun : -toSun, shade_);
    one_.rgb = mix(one_.rgb, haze * one_.a, (foot_ > bay_ + 0.002 ? 0.02 : 0.44 - 0.06 * row) + 0.45 * thick);
    land = land * (1.0 - one_.a) + one_;
  }
  if (asked) hidden = 1.0 - (1.0 - hidden) * (1.0 - min(got * 2.6, 0.5));
  isle_ = land.a;
  return c * (1.0 - land.a) + land.rgb;
}
`;
