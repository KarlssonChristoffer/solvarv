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
// How near the far shore is that way: 1 all round, but in the south the lake goes on, and there the shore runs away on both sides
// and is lost in the distance, 0. The way to the middle of that opening a little east of south.
float outR(float t) { float w = t * 360.0 - 180.5; return w < 0.0 ? -w - 1.5 : w - 1.5; }
float awayR(float t) { return smoothstep(6.6, 9.4, outR(t) + 1.8 * (oneR(t, 40.0, 5.0) - 0.5)); }
// How far out on a point that way is: 0 in the bays, and 1 a little way in from its end. Two of the points are long, in
// the north-west and the north-east.
float nearR(float t) {
  float out_ = max(1.0 - abs(fract(t - ISLE_A + 0.5) - 0.5) / 0.03, 1.0 - abs(fract(t - ISLE_B + 0.5) - 0.5) / 0.026);
  return clamp(max((oneR(t, 6.0, 11.0) - 0.45) / 0.3, 1.6 * out_), 0.0, 1.0) * smoothstep(9.0, 17.0, outR(t));
}
// How far under the horizon the water meets the land in the bays, and how much further down on the points before them. Low
// stones lie out in the water here and there, so it is never one straight line.
float bayR(float t) { return mix(0.001, 0.0082 + 0.0075 * smoothstep(0.25, 0.75, oneR(t, 6.0, 4.0)) + 0.0013 * smoothstep(0.35, 0.75, oneR(t, 71.0, 2.0)), awayR(t)); }
float pointR(float t) { return 0.0052 + 0.0068 * smoothstep(0.2, 0.8, oneR(t, 3.0, 2.0)); }
// How high the ground is behind the water's edge with that wood on it. It is all of the shore that nothing shines through.
float groundR(float t) { return (0.002 * oneR(t, 7.0, 3.0) + 0.0075 * oneR(t, 150.0, 1.0)) * (0.4 + 0.6 * uLand.y) * awayR(t); }
// Those two depths here, worked out once for all the trees, and how far under the horizon the foot of the tree asked for last is.
float bay_ = 0.0, wet_ = 0.0, foot_ = 0.0;
// If that tree stands on the point, which is nearer than the bay, so that there is less air before it.
bool fore_ = false;
// How dense and high a stand grows there, in the two rows behind (3) or in the nearest (9), and how far from the north it is. In the
// north the trees are few and low, so that the mountains and the midnight sun are seen over them.
float standR(float t, float seed) { return smoothstep(0.15, 0.8, oneR(t, 8.0, seed)); }
float northR(float t) { return smoothstep(24.0, 42.0, abs(fract(t + 0.5) - 0.5) * 360.0); }
// The n:th place for a tree in one of the three rows, 0 the one farthest off: how far to the side of its middle the tree stands, in
// places, how high over the horizon it reaches, 0 where none grows, which kind it is, and a number of its own.
float rowOf_(float row) { return steps_(108.0 - 21.0 * row); }
vec4 planted(float row, float n) {
  float many = rowOf_(row), w = mod(n, many), t = (w + 0.5) / many;
  float h = hash(vec2(w, 21.0 + row)), k = hash(vec2(w, 33.0 + row)), g = fract(h * 37.0 + k * 11.0);
  // They stand in groups with openings between them, one kind here and another there.
  float group = standR(t, 3.0 + 6.0 * step(1.5, row)), north_ = northR(t), kind_ = 0.55 * k + 0.45 * (0.5 + 0.5 * sin(TAU * steps_(3.0) * t + 2.0 * row));
  float grows = step(g, mix(row > 1.5 ? 0.75 : 0.4, 1.0, smoothstep(0.05, 0.22, group)) * mix(0.35, 1.0, north_));
  // All three rows leave openings with only young trees in them, closer together than the sun is wide, so that some of it
  // always comes through.
  float gap = (t + (k - 0.5) * 0.6 / many) * steps_(18.0), r_ = hash(vec2(floor(gap), 49.0)), way = abs(fract(gap) - 0.5 - (r_ - 0.5) * 0.35);
  float open_ = 1.0 - step((kind_ > 0.66 || h > 0.72 ? 0.26 : 0.17) + 0.12 * smoothstep(0.55, 0.8, fract(r_ * 9.0)), way), n_ = nearR(t);
  fore_ = row > 1.5 && n_ > 0.2;
  foot_ = fore_ ? wet_ * (0.8 + 0.14 * g) : bay_ * (0.3 + 0.3 * row + 0.1 * g);
  float away_ = awayR(t), tall = (0.0115 + 0.0095 * h + 0.0085 * h * h * h + 0.0125 * group) * (0.84 + 0.15 * n_) * mix(1.0, 0.4 + 0.18 * k, open_) * mix(0.38, 1.0, north_) * sqrt(away_) * mix(mix(0.5, 1.4, step(0.74, k)), 1.0, smoothstep(9.0, 26.0, abs(t * 360.0 - 182.5))) * uLand.y;
  return vec4((k - 0.5) * 0.6, tall * grows, uLand.w > 0.5 ? 2.0 : kind_ < 0.5 ? 0.0 : kind_ > 0.66 ? 2.0 : h > 0.72 && open_ < 0.5 ? 1.0 : 3.0, fract(h * 17.0 + k));
}
// One small tree at q, which is 1 tall: the picture of a grown one in plain light. How much of the pixel it covers is the last.
vec4 small(vec2 q, int kind, float own, float px, float behind, float toSun, vec3 shade_) {
  // An old pine is a bare red stem with its crown at the top, and that is the picture of a young one drawn in that place:
  // so small, the picture of an old one is only a square.
  bool old = kind == 1;
  vec2 s = old ? vec2(q.x * 0.95, (q.y - 0.52) / 0.48) : q;
  if (old) kind = 3;
  float f = WIDE[kind];
  vec2 at = vec2(0.5 + 0.5 * s.x * (kind == 0 ? 0.85 - 0.35 * own : 1.0 - 0.25 * own) / f, (s.y - LOW[kind]) / HIGH[kind]);
  vec4 A = vec4(0.0), B = vec4(0.0);
  if (min(at.x, at.y) > 0.0 && max(at.x, at.y) < 1.0) {
    float n = 2.0 * (FIRST[kind] + floor(own * MANY[kind])), lod = max(0.0, log2(px * float(textureSize(uTrees, 0).x) / sqrt(2.0 * f * HIGH[kind])) - 0.9);
    A = textureLod(uTrees, vec3(at, n), lod);
    B = textureLod(uTrees, vec3(at, n + 1.0), lod);
  }
  bool birchy = kind == 2;
  float l = A.b / max(A.a, 0.01), own_ = B.b / max(B.a, 0.01), on = A.a, stem = A.g;
  if (old) stem = max(stem, (1.0 - smoothstep(0.006, 0.014 + px, abs(q.x))) * step(0.0, q.y) * step(q.y, 0.8));
  if (birchy) on *= smoothstep(0.0, 0.15, own_ + 0.15 - 1.2 * uYear.z) * (1.0 - uYear.x) * (1.0 - 0.4 * behind);
  vec3 bark = birchy ? vec3(0.62, 0.6, 0.56) : kind == 0 ? vec3(0.2, 0.15, 0.12) : mix(vec3(0.3, 0.2, 0.15), vec3(0.62, 0.33, 0.17), smoothstep(0.3, 0.7, q.y));
  vec3 green = birchy ? mix(mix(vec3(0.2, 0.32, 0.08), leaf, 0.45), vec3(0.86, 0.6, 0.1), smoothstep(0.0, 0.3, uYear.y * 1.3 - 0.3 * own_)) : kind == 0 ? vec3(0.065, 0.125, 0.07) : vec3(0.115, 0.18, 0.085);
  float side = 0.5 + 0.5 * clamp(q.x / (0.4 * f), -1.0, 1.0) * toSun;
  vec3 ink = lit(green * (0.45 + 1.1 * l) * (0.8 + 0.4 * own), 0.2 + 0.55 * side * l + 0.25 * smoothstep(8.0, 40.0, a));
  // A low sun behind it shines through where it is thin: at the ends of the boughs and at the edges.
  float thin_ = on * (1.0 - on) * 4.0;
  ink += key * (birchy ? mix(vec3(0.5, 0.5, 0.12), vec3(0.9, 0.62, 0.14), uYear.y) : vec3(0.8, 0.6, 0.26)) * behind * (thin_ * (0.9 + 1.6 * (1.0 - smoothstep(1.0, 5.0, a))) * (1.0 - 0.5 * uYear.x) + (birchy ? 0.9 * l : 0.12 * l));
  vec4 c = vec4(lit(bark * 0.8, 0.15 + 0.5 * side) * stem, stem);
  c = c * (1.0 - on) + vec4(ink * on, on);
  float snow = B.g * uYear.x;
  return c * (1.0 - snow) + vec4(mix(shade_ * 0.75, white, 0.2 + 0.6 * B.r / max(B.g, 0.01) * side) * snow, snow);
}
// How much of this pixel the near shore covers, which the lake and the sun's light take from here, and how far down its
// mirror image begins: that goes over from the bay's to the point's little by little where a point ends.
float isle_ = 0.0, line_ = 0.0;
// A piece of the shore from its waterline up: stones, or grass and here and there reeds, along the water, and over them the low
// wood, in soft tufts that are light on top and dark in between. rocky is how much of it is stones there, 0 to 1.
vec3 bank(float t, float up_, float rocky, float behind, vec3 shade_) {
  float fine_ = noiseR(t, 300.0, 0.0, up_ * 900.0), tuft = noiseR(t, 110.0, 5.0, up_ * 260.0), wet = 1.0 - smoothstep(0.0003, 0.0022, up_ + 0.0012 * (fine_ - 0.5));
  float stones = smoothstep(0.44, 0.56, rocky) * (1.0 - smoothstep(0.003, 0.006, up_ + 0.005 * (0.5 - fine_))), bright = 0.4 + 0.8 * smoothstep(0.25, 0.8, 0.6 * tuft + 0.4 * fine_);
  vec3 green = mix(vec3(0.09, 0.15, 0.07), mix(mix(vec3(0.17, 0.27, 0.07), vec3(0.7, 0.47, 0.09), uYear.y), vec3(0.24, 0.19, 0.16), max(uYear.x, uYear.z)), smoothstep(0.35, 0.8, tuft) * 0.75) * bright;
  // Reeds, each blade as tall as its own number says.
  float blade = hash(vec2(floor(t * steps_(700.0)), 13.0));
  green = mix(green, mix(vec3(0.13, 0.19, 0.07), vec3(0.42, 0.33, 0.17), max(uYear.x, max(uYear.y, uYear.z))) * (0.6 + 0.6 * blade), 0.8 * under(up_ - 0.0075 * blade * (1.0 - smoothstep(0.22, 0.4, rocky))));
  // Where it meets the lake it is wet and dark, stones and all.
  vec3 c = lit(mix(green, vec3(0.5, 0.47, 0.44), stones) * (0.7 + 0.6 * fine_) * (1.0 - 0.72 * wet), 0.2 + 0.25 * bright);
  return mix(c, shade_ * (0.4 + 0.5 * bright), uYear.x * mix(0.5, 0.95, max(wet, stones))) + key * vec3(0.9, 0.7, 0.3) * behind * 0.12 * bright;
}
//<wood,sky
//<wood
vec4 shore(vec2 p, float t, float y, vec3 haze, float thick) {
//wood>
//<sky
vec3 shore(vec3 c, vec2 p, float t, float y, float ts, float lowSun) {
//sky>
  float near_ = nearR(t), top_ = groundR(t), toSun = clamp(sideOf((sun.x - p.x) * uWide) * 9.0, -1.0, 1.0), rocky = oneR(t, 27.0, 9.0);
  bay_ = bayR(t);
  wet_ = bay_ + pointR(t) * (0.2 + 0.8 * smoothstep(0.0, 0.8, near_));
  float edge_ = near_ > 0.0 ? wet_ : bay_;
  line_ = mix(bay_, wet_, smoothstep(0.0, 0.25, near_));
  //<sky
  if (y > 0.046) return c;
  // Low down in the picture is written how much of the sun is hidden. The wood takes up to half of it before the ground does,
  // by how high and dense it is there and not by single trees, so it glides.
  if (y < HIDDEN_AT + 0.007) {
    if (lowSun <= 0.0) return c;
    float north_ = northR(ts), high_ = (0.019 + 0.0125 * standR(ts, 3.0)) * mix(0.38, 1.0, north_) * awayR(ts) * uLand.y;
    hidden = 1.0 - (1.0 - hidden) * (1.0 - 0.5 * uLand.y * mix(0.35, 1.0, north_) * smoothstep(-0.026, 0.026, high_ - sun.y + SHORE));
    return c;
  }
  //sky>
  //<wood
  if (y > 0.046 || y < HIDDEN_AT + 0.007) return vec4(0.0);
  //wood>
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  // Under the water's edge the shore is folded down, as in a mirror. The lake does not show that, but its blurred mirror image reads
  // a little over the edge, and finds the same stones and stems there: so the image begins right at the waterline.
  float down = -edge_ - y;
  //<sky
  vec4 land = textureLod(uWood, HERE(p), 0.0);
  //sky>
  //<wood
  y = abs(down) - edge_;
  float behind = exp(-abs((sun.x - p.x) * uWide) * 2.6) * (1.0 - smoothstep(6.0, 30.0, a)) * (1.0 - 0.8 * veil);
  vec4 land = vec4(0.0);
  // The ground is either the point's, which is low at its end so that the bay is seen behind it, or the bay's.
  float to_ = 0.001 - wet_ + (0.0065 + 1.6 * top_) * min(1.0, 2.5 * near_) * (1.0 - 0.5 * uYear.x);
  bool front = near_ > 0.0 && y < to_ + 0.5 * edge;
  float foot = front ? wet_ : bay_;
  vec4 soil = vec4(mix(bank(t, y + foot, rocky, behind, shade_), haze, (front ? 0.03 : 0.46) + 0.42 * thick), 1.0) * under(-foot - y) * under(y - (front ? to_ : top_));
  // The row behind, the land round the bay, a row on it, the points before it, and the row nearest to us.
  for (int i = 0; i < 9; i++) {
    if (i == (front ? 6 : 3)) land = land * (1.0 - soil.a) + soil;
    float row = float(i / 3), many = rowOf_(row), here = t * many, n = floor(here) + float(i % 3 - 1);
    vec4 it = planted(row, n);
    if (it.y < 0.003) continue;
    float at = n + 0.5 + it.x, tall = it.y + foot_;
    vec2 q = vec2((here - at) * ROUND / many, y + foot_) / tall;
    vec4 one_ = small(vec2(it.w > 0.5 ? q.x : -q.x, q.y), int(it.z), fract(it.w * 2.0), edge / tall, behind, it.w > 0.5 ? toSun : -toSun, shade_);
    one_.rgb = mix(one_.rgb, haze * one_.a, (fore_ ? 0.02 : 0.44 - 0.06 * row) + 0.45 * thick);
    land = land * (1.0 - one_.a) + one_;
  }
  return land;
  //wood>
  //<sky
  isle_ = land.a * under(down);
  // Close under land there is no wind, and a thin line of still water shines there with the sky, between the stones and the reeds.
  float shine_ = bell((down - 0.9 * uPixel) / (0.6 * uPixel + 0.0002)) * bell((rocky - 0.42) / 0.07) * 0.6 * (1.0 - uLand.x);
  isle_ = max(isle_, shine_);
  return mix(c * (1.0 - land.a) + land.rgb, mix(low, top, 0.25), smoothstep(0.0, 0.3, shine_) * step(0.0, down));
  //sky>
}
//wood,sky>
`;
