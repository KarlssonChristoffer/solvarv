import { INKS, NOISE, SKY, SUN } from "./gl.js";
import { CURTAINS } from "./lights.js";
import { CLOUDS } from "./scene-clouds.js";
import { FALL } from "./scene-fall.js";
import { AHEAD, BEHIND, BEYOND, SHORES } from "./scene-sky.js";

/** uYear: snow, autumn, bare trees, fresh leaves. uLand: ice, how tall trees grow, how much of the northern lights gets here,
 *  and 1 where it is warm all year, for broadleaves and palms.
 *  uAir: cloud, where the clouds are (two values), how fast the days go by. uLuna: the moon across,
 *  up, its light and its age. uFall: rain, falling snow and wind, 0 to 1, and which way the wind goes
 *  across. uDeck: low, middle and high clouds, and how far the wind has carried them. uKind: how much the heaps
 *  tower, a thunderhead, how much the middle clouds are small ones in rows, and fog. uGround is the moon's ground, once uLunar.w says it is painted, uTurn how
 *  its near side is turned and uLunar.xyz the way from it to the sun. `row` is a line of spruces
 *  against the sky, as a height. */
const WORLD = `${INKS}${NOISE}${SKY}${SUN}
in vec2 vAt; out vec4 oColour;
uniform float uMinute, uTime, uWide, uTop, uPath, uPixel, uCeil;
uniform vec4 uYear, uAir, uLuna, uLand, uLunar, uFall, uDeck, uKind, uOval, uShape;
uniform sampler2D uGround, uGlow, uBack, uClear, uSky, uScene; uniform mat3 uTurn;
uniform float uOver;
const float SHORE = 0.36, BASE = 0.325;
vec3 top, low, amb, key, leaf, white, shimmer;
float a, day, dark, lights, K, edge, veil;
// How much of the sun the hills hide, for the lake and the land in their shadow. Only the picture
// itself reads it, from the far shores' picture: the sky's clouds stay lit.
float hidden = 0.0;
vec2 sun;

float heightOf(float a) { return SHORE + (a + 0.833) / uTop * (uCeil - SHORE); }
// The camera turns to follow the sun. uLook is the way it faces, in picture heights round the
// horizon from north through east, and it goes on past a whole turn instead of starting again at 0, so
// what drifts (water, clouds, rain) never jumps. ROUND picture heights are once round.
uniform float uLook;
// How far the wind has carried the waves over the lake, east and north.
uniform vec2 uWave;
const float ROUND = 6.4;
// The way one looks at x across the picture, 0 to 1 round the horizon from north through east.
float turnAt(float x) { return fract(uLook / ROUND + (x - 0.5) * uWide / ROUND); }
// Where across the picture, 0 to 1, a thing is that stands that way, the nearest way round.
float onScreen(float turn) { return 0.5 + (fract(turn - uLook / ROUND + 0.5) - 0.5) * ROUND / uWide; }
// A place on something flat and level, the lake or the underside of the clouds, seen at x across the
// picture and r away: as east and north on that plane, so it stays where it is as the camera turns.
// Drawn on this plane a pattern keeps its perspective whichever way one looks. Laid on across the
// picture instead, and moved along as the camera turns, every row would move by its own amount, and
// the pattern would tear into streaks.
vec2 onLayer(float x, float r) { float b = (uLook / ROUND + (x - 0.5) * uWide / ROUND) * TAU; return r * vec2(sin(b), cos(b)); }
// Smooth noise on the lake at P, f of it for each step out over the water, from -0.5 to 0.5. f may
// be any number and change from place to place: the noise comes in whole octaves, one fading into
// the next, so nothing is torn apart where f changes.
float ripple(vec2 P, float f, float o) {
  float t = log2(max(f, 1e-4)), k = floor(t), w = fract(t);
  float n = mix(noise(P * exp2(k) + o + 17.0 * k), noise(P * exp2(k + 1.0) + o + 17.0 * k + 17.0), w);
  // Two noises half and half vary less than one: as much as one again.
  return (n - 0.5) / sqrt(1.0 - 2.0 * w * (1.0 - w));
}
// The way to the sun at a minute, 0 to 1 round from north through east.
float sunTurn(float minute) {
  float h = (minute - uNoon) / 1440.0 * TAU;
  return fract(0.5 + atan(sin(h), uLat.x * cos(h) - uLat.y * uDec.x / uDec.y) / TAU);
}
// The near point stands to the southeast and the reeds to the southwest: these are the ways to the
// point's foot and to the reeds' edge. cape and bed are how far those are from the picture's left edge.
const float CAPE = 0.336, BED = 0.664;
// The two islets: one to the north-west, where the sun sets at midsummer just to its right, and one
// to the north-east, where it rises.
const float ISLE_A = 0.83, ISLE_B = 0.14;
float cape, bed;
float one(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f); }
float hill(float x) { return one(x) * 0.55 + one(x * 2.3 + 5.0) * 0.28 + one(x * 5.1 + 9.0) * 0.17; }
float row(float x) { float i = floor(x), h = hash(vec2(i, 3.0)); return (0.3 + 0.7 * h) * max(0.0, 1.0 - abs(fract(x) - 0.35 - 0.3 * h) * 2.9); }
// Half a circle over each whole number, no two as tall: the round swells of a cloud's top.
float arc(float x) { float f = fract(x) * 2.0 - 1.0; return sqrt(1.0 - f * f) * (0.5 + 0.5 * hash(vec2(floor(x), 5.0))); }
// The tops of a far forest: spires where spruce grows, round crowns where it is warm all year.
float tops(float x) {
  if (uLand.w < 0.5) return row(x);
  float i = floor(x * 0.55), f = fract(x * 0.55) * 2.0 - 1.0;
  return (0.3 + 0.7 * hash(vec2(i, 3.0))) * sqrt(max(0.0, 1.0 - f * f));
}
// Where the thunderhead stands, across the picture in picture heights from the middle.
float stormAt() { return (onScreen(0.5 + (uAir.z / 7.0 - 0.5) * 0.16) - 0.5) * uWide; }
// Lightning, when there is thunder. x: how bright the flash is now, 0 to 1. y: where it strikes,
// across the picture in picture heights from the middle. z: a number of its own for each strike.
vec3 struck;
vec3 strike() { return struck; }
// Worked out once for a pixel, at the start of main.
vec3 strikeNow() {
  if (uKind.y < 0.01) return vec3(0.0);
  float n = floor(uTime / 6.0), since = fract(uTime / 6.0) * 6.0 - 0.4 - 4.2 * hash(vec2(n, 17.0));
  float on = step(0.3, hash(vec2(n, 91.0))) * step(0.0, since) * uKind.y;
  // A strike flickers: a first stroke and one or two weaker ones after it.
  float flick = exp(-since * 7.0) + 0.6 * exp(-abs(since - 0.22) * 22.0) + 0.35 * exp(-abs(since - 0.41) * 26.0);
  return vec3(min(1.0, flick) * on, stormAt() + (hash(vec2(n, 5.0)) - 0.5) * 0.34, hash(vec2(n, 3.0)));
}
vec3 lit(vec3 stuff, float direct) { return stuff * (amb + key * direct); }
float under(float d) { return 1.0 - smoothstep(-edge, edge, d); }
float bell(float x) { return exp(-x * x); }
void lay(inout vec4 c, vec3 ink, float on) { c = mix(c, vec4(ink, 1.0), on); }`;

/** The near point: spruces in tiers that narrow upward, and two birches that show the
 *  season. Returns light and cover. At 0, 0 is the left edge
 *  and the water. */
const POINT = `// How hard it blows just now at a place across the picture, in picture heights from the left: the
// gusts come one after another and travel with the wind. Nothing in a calm, 1 and over in a gale.
float gustAt(float x) {
  float way = uFall.w < 0.0 ? -1.0 : 1.0;
  return uFall.z * (0.3 + 1.2 * one((x + uLook) * 3.0 - way * uTime * (0.3 + 0.6 * uFall.z) + 31.0));
}
// How far over a stem that stands at x is pushed: a lean the way the wind goes, a slow sway of its
// own, and a shiver when it blows hard.
float bent(float x, float h) {
  float push = gustAt(x);
  return uFall.w * push * 0.9 + smoothstep(0.0, 0.12, uFall.z) * (0.2 + 0.6 * push) * sin(uTime * (0.9 + 0.8 * h) + h * 40.0)
    + push * push * 0.14 * sin(uTime * (7.0 + 4.0 * h) + h * 90.0);
}
vec4 shore(vec2 p, float soft) {
  edge = uPixel / K * (0.8 + soft * 3.0);
  float x = p.x, y = p.y;
  float toSun = sign(sun.x * uWide - cape - x * K);
  vec4 c = vec4(0.0);
  // It runs out into the lake on the right, and the other way it sinks into the water too.
  float bank = (0.016 + 0.012 * one(x * 17.0)) * (1.0 - smoothstep(0.22, 0.37, x)) * smoothstep(-0.62, -0.38, x) - 0.0015;
  // The boughs shiver in a gust.
  float here = gustAt(cape + x * K);
  float rag = noise(p * vec2(260.0, 420.0) + vec2(here * here * 0.5 * sin(uTime * 9.0 + y * 70.0), 0.0));
  // Low growth under the trees, young spruce and juniper, so the point is a wood and not a row of trees.
  float brush = (0.022 + 0.026 * row(x * 150.0) * (0.45 + 0.55 * one(x * 37.0))) * (1.0 - smoothstep(0.19, 0.31, x)) * smoothstep(-0.6, -0.42, x) * uLand.y * (1.0 - uLand.w);
  lay(c, mix(lit(vec3(0.06, 0.12, 0.09) * (0.65 + 0.5 * rag), 0.25), white * 0.85, uYear.x * smoothstep(0.45, 0.7, rag) * 0.7), under(y - brush));
  for (int i = 0; i < 12; i++) {
    float n = float(i), h = hash(vec2(n, 5.0));
    float back = step(n, 4.5);
    float at = back > 0.0 ? n * 0.052 + 0.026 * h : (n - 5.0) * 0.04 - 0.012 + 0.016 * h;
    float tall = (back > 0.0 ? 0.12 + 0.05 * h : (0.12 + 0.14 * hash(vec2(n, 9.0))) * (1.0 - 0.07 * (n - 5.0))) * uLand.y;
    float t = (y - 0.012) / max(tall, 0.001);
    if (t < 0.0 || t > 1.0) continue;
    // A tree bends most at its top.
    float off = x - at - tall * 0.05 * bent(cape + at * K, h) * t * t;
    if (uLand.w > 0.5) {
      // Where it never freezes: a round crown of leaves on a thin trunk.
      vec2 k = vec2(off / (tall * (0.3 + 0.1 * h)), (t - 0.66) / 0.34);
      float lump = length(k) + (noise(p * vec2(70.0, 90.0) + h * 9.0) - 0.5) * 0.35 + 0.1 * sin(atan(k.y, k.x) * (5.0 + 3.0 * h));
      float sunny = smoothstep(-0.8, 0.9, k.x * toSun + k.y * 0.6);
      lay(c, lit(vec3(0.07, 0.17, 0.08) * (0.8 + 0.5 * h) * (0.8 + 0.4 * rag), 0.15 + 0.7 * sunny), under((lump - 1.0) * tall * 0.3));
      lay(c, lit(vec3(0.2, 0.15, 0.12), 0.3), under(abs(off) - tall * 0.018) * step(t, 0.5));
      continue;
    }
    float tier = fract(t * sqrt(t) * (9.0 + 4.0 * h) + abs(off) * 26.0 + step(0.0, off) * h + rag * 0.35);
    // The lowest boughs have died off, so the stem shows at the foot.
    float wide = tall * (0.17 + 0.07 * h) * (1.0 - t) * (1.0 - 0.4 * tier) * (0.72 + 0.5 * rag) * mix(0.3, 1.0, smoothstep(0.02, 0.09 + 0.07 * h, t)) + 0.001;
    float across = off / wide, facing = smoothstep(-0.6, 1.0, across * toSun);
    // Each spruce has a green of its own, some bluer, some more yellow. The ends of the boughs catch
    // the light; in by the stem and low down it is dark.
    vec3 needle = mix(vec3(0.065, 0.15, 0.12), vec3(0.1, 0.165, 0.07), hash(vec2(n, 13.0))) * (0.75 + 0.45 * h);
    float tip = smoothstep(0.3, 0.95, abs(across));
    vec3 bough = lit(needle * (1.25 - 0.7 * tier) * (0.6 + 0.35 * t + 0.3 * tip), 0.75 * facing * (0.5 + 0.5 * tip));
    bough = mix(bough, white * (0.62 + 0.38 * facing), uYear.x * smoothstep(0.3, 0.6, rag * 0.6 + 0.5 - 0.5 * tier) * 0.85);
    vec3 air_ = mix(low, top, 0.4);
    lay(c, mix(lit(vec3(0.17, 0.12, 0.1), 0.2 + 0.4 * facing), air_, back * 0.16), under(abs(off) - tall * (0.008 + 0.008 * (1.0 - t))) * step(t, 0.35));
    lay(c, mix(bough, air_, back * 0.16), under(abs(off) - wide));
  }
  for (int i = 0; i < 2; i++) {
    if (uLand.w <= 0.5) break;
    // Palms that lean out over the water, their fronds hanging from the top.
    float n = float(i), tall = 0.15 - 0.035 * n, lean = 0.05 + 0.03 * n;
    vec2 foot = vec2(0.255 + 0.05 * n, 0.008), crown = foot + vec2(lean, tall);
    float u = clamp((y - foot.y) / tall, 0.0, 1.0);
    float trunk = under(abs(x - foot.x - lean * u * u) - 0.0028 * (1.3 - 0.5 * u)) * step(foot.y, y) * step(y, crown.y);
    lay(c, lit(vec3(0.32, 0.25, 0.18) * (0.8 + 0.3 * step(0.5, fract(u * 34.0))), 0.4), trunk);
    for (int j = 0; j < 7; j++) {
      float th = float(j) / 7.0 * 6.2832 + n * 0.7 + 0.14 * here * sin(uTime * (0.7 + 1.5 * uFall.z) + float(j)), long_ = 0.055 + 0.012 * hash(vec2(float(j), n));
      vec2 r = vec2(x, y) - crown, dir = vec2(cos(th), sin(th) * 0.3 + 0.12);
      float along = dot(r, normalize(dir)) / long_, side = dot(r, vec2(-normalize(dir).y, normalize(dir).x)) + along * along * long_ * 0.9;
      float frond = under(abs(side) - 0.009 * sin(3.1416 * clamp(along, 0.0, 1.0)) * (0.75 + 0.25 * sin(along * 60.0))) * step(0.0, along) * step(along, 1.0);
      lay(c, lit(vec3(0.08, 0.2, 0.07) * (0.85 + 0.3 * hash(vec2(float(j), 3.0))), 0.2 + 0.6 * smoothstep(-0.5, 1.0, dir.x * toSun + dir.y)), frond);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (uLand.w > 0.5) break;
    float n = float(i), at = 0.262 + 0.043 * n, tall = (0.115 - 0.03 * n) * uLand.y;
    // A birch gives more than a spruce, and its leaves flutter.
    float up = clamp((y - 0.008) / max(tall, 0.001), 0.0, 1.3);
    vec2 s = vec2(x - at - 0.004 * sin(y * 40.0 + n * 2.0) - tall * 0.1 * bent(cape + at * K, 0.3 + 0.4 * n) * up * up, y - 0.008);
    if (abs(s.x) > 0.05 || s.y < 0.0 || s.y > tall * 1.3) continue;
    float u = s.y / tall, thick = 0.0019 * (1.25 - u);
    vec2 crown = (s - vec2(0.0, tall * 0.7)) / vec2(0.034 - 0.006 * n, tall * 0.48);
    vec2 flutter = here * 0.45 * vec2(sin(uTime * 5.0 + s.y * 190.0), cos(uTime * 4.3 + s.x * 190.0));
    float lace = noise(s * 260.0 + flutter) * 0.6 + noise(s * 110.0 + n + flutter * 0.4) * 0.6;
    // The crown hangs in clumps with sky between them; its edge is ragged, not soft.
    float inside = 1.0 - smoothstep(0.82, 0.94, length(crown) + (lace - 0.6) * 0.75);
    // Bare, the crown is a haze of fine hanging twigs, brown with a hint of purple.
    float hang = noise(vec2(s.x * 1100.0 + flutter.x * 3.0, s.y * 140.0));
    float twigs = 1.0 - smoothstep(0.35, 1.0, length(crown) + (lace - 0.6) * 0.5);
    lay(c, lit(vec3(0.26, 0.18, 0.17), 0.3), twigs * (0.12 + 0.3 * smoothstep(0.3, 0.8, hang)) * uYear.z);
    // Boughs go up and out from the stem, and droop toward their ends.
    float bough = 0.0;
    for (int j = 0; j < 5; j++) {
      float m = float(j), side = mod(m + n, 2.0) * 2.0 - 1.0, long_ = tall * (0.3 - 0.035 * m);
      vec2 r = vec2(s.x * side, s.y - tall * (0.36 + 0.11 * m));
      float along = clamp(r.x / long_, 0.0, 1.0);
      bough = max(bough, under(abs(r.y - long_ * (1.3 * along - 0.75 * along * along)) - 0.0006 * (1.0 - 0.6 * along)) * step(0.0, r.x) * step(r.x, long_) * (1.0 - 0.5 * along));
    }
    lay(c, lit(vec3(0.36, 0.3, 0.28), 0.35), bough * (0.5 + 0.5 * uYear.z));
    // White bark with black marks across it, dark and rough at the foot, rounder in the light.
    float mark = step(0.74, hash(vec2(floor(s.y * 460.0), n + 4.0))) * step(s.x * sign(hash(vec2(floor(s.y * 460.0), n + 7.0)) - 0.5), thick * 0.4);
    vec3 bark = mix(vec3(0.84, 0.82, 0.78), vec3(0.08, 0.07, 0.07), max(mark * 0.85, 1.0 - smoothstep(0.03, 0.15, u)));
    lay(c, lit(bark, 0.25 + 0.6 * smoothstep(-1.0, 1.0, s.x / thick * toSun)), under(abs(s.x) - thick) * step(u, 1.0));
    float full = inside * step(uYear.z + 0.02, lace + 0.35 * (1.0 - uYear.z));
    lay(c, lit(leaf * (0.55 + 0.7 * lace), 0.15 + 0.8 * smoothstep(-0.8, 0.9, crown.x * toSun + crown.y * 0.5)), full);
  }
  vec3 earth = mix(lit(mix(vec3(0.1, 0.15, 0.06), leaf * 0.6, 0.45) * (0.7 + 0.6 * rag), 0.4), white * (0.8 + 0.2 * clamp(y / max(bank, 0.001), 0.0, 1.0)), uYear.x * smoothstep(0.001, 0.004, y));
  lay(c, earth, under(y - bank));
  // Rounded granite boulders lie along the water, lit from above, dark and wet at the waterline.
  for (int j = -1; j < 2; j++) {
    float cell = floor(x / 0.03) + float(j), g = hash(vec2(cell, 21.0)), big = g * g;
    float cx = (cell + 0.5 + (hash(vec2(cell, 22.0)) - 0.5) * 0.7) * 0.03, r = 0.004 + 0.014 * big;
    if (g < 0.4 || cx > 0.33 || cx < -0.5) continue;
    vec2 k = vec2(x - cx, y + r * (0.15 + 0.3 * hash(vec2(cell, 24.0)))) / vec2(r, r * (0.5 + 0.2 * g));
    float lump = length(k) - 1.0 + 0.07 * sin(atan(k.y, k.x) * 4.0 + g * 30.0) + 0.05 * (rag - 0.5);
    // Granite: grey with a little pink, lighter on top and toward the sun, dark underneath.
    float face = clamp(k.y * 0.6 + k.x * toSun * 0.45 + 0.2, 0.0, 1.0);
    vec3 rock = lit(vec3(0.4, 0.37, 0.36) * (0.7 + 0.4 * hash(vec2(cell, 23.0))) * (0.8 + 0.35 * rag) * (0.55 + 0.45 * face), 0.1 + 0.85 * face);
    rock = mix(rock * mix(0.55, 1.0, smoothstep(0.0, 0.0025, y)), white, uYear.x * smoothstep(0.1, 0.35, k.y) * 0.9);
    lay(c, rock, under(lump * r * 0.6));
  }
  return c;
}`;

/** Reeds at the viewer's feet, in the right corner. */
const REEDS = `vec4 reeds(vec2 p) {
  vec4 c = vec4(0.0);
  float far = (bed - p.x * uWide) / K;
  if (p.y > 0.25 * K || far > 0.62 || far < -0.36 || uLand.y == 0.0) return c;
  vec3 straw = mix(mix(vec3(0.16, 0.24, 0.08), vec3(0.62, 0.44, 0.18), max(uYear.y, uYear.z)), vec3(0.7, 0.62, 0.52), uYear.x * 0.6);
  for (int i = 0; i < 3; i++) {
    float n = float(i), many = 46.0 - 9.0 * n;
    float x = far * many + n * 0.37, y = p.y / K;
    for (int j = -1; j < 2; j++) {
      float cell = floor(x) + float(j), h = hash(vec2(cell, n + 11.0));
      float tall = (0.07 + 0.15 * h) * (1.0 - smoothstep(0.12, 0.6, cell / many + 0.16 * h)) * smoothstep(-0.36, -0.06, cell / many + 0.1 * h) * (0.72 + 0.14 * n) * uLand.y;
      float t = y / max(tall, 0.001);
      if (t > 1.0 || tall < 0.025) continue;
      // Each reed stands its own way in a calm. Wind lays them over, gust by gust, and sets them
      // swaying, and in a gale they shiver.
      float push = gustAt(bed - cell / many * K + n * 0.13);
      float lean = (h - 0.45) * 1.1 * (1.0 - 0.5 * min(1.0, push)) - uFall.w * push * 0.95
        + (smoothstep(0.0, 0.1, uFall.z) * (0.08 + 0.22 * push) * sin(uTime * (0.8 + 1.2 * uFall.z) + cell * 0.35 + h * 3.0)
        + push * push * 0.1 * sin(uTime * 9.0 + cell * 1.9)) * (1.0 - uYear.x * 0.6);
      lean = clamp(lean, -1.45, 1.45);
      float off = abs(x - cell - 0.5 - lean * t * t) / many;
      float head = step(0.62, h) * smoothstep(0.74, 0.78, t) * (1.0 - smoothstep(0.93, 0.97, t)) * 0.0022;
      float on = 1.0 - smoothstep(0.0, uPixel / K * 1.3, off - 0.0013 * (1.0 - t) - head);
      lay(c, lit(head > 0.0 ? vec3(0.16, 0.09, 0.05) : straw * (0.4 + 0.25 * n) * (1.0 + uYear.x), 0.3 + 0.2 * t), on);
    }
  }
  return c;
}`;

/** Puts the parts together: the lake with its wind, ice and ski track, the near point and its mirror
 *  image, and the sun's path as a bead for every hour and the light it leaves behind. */
// The last of every picture: darker toward its edges, and a little grain against bands in the sky.
const LAST = `  vec2 v = vAt - 0.5;
  c *= 1.0 - dot(v, v) * 0.32;
  c += (hash(vAt * 771.0 + fract(uTime)) - 0.5) / 170.0;
  oColour = vec4(clamp(c, 0.0, 1.0), 1.0);
`;
/** The light of the hour, which every part of the picture is drawn in. */
const LIGHT = `void light() {
  struck = strikeNow();
  a = sunAt(uMinute);
  sun = vec2(onScreen(sunTurn(uMinute)), heightOf(a));
  K = clamp(uWide * 0.55, 0.8, 1.2);
  cape = onScreen(CAPE) * uWide;
  bed = onScreen(BED) * uWide;
  day = smoothstep(-7.0, 4.0, a);
  dark = 1.0 - smoothstep(-17.0, -7.0, a);
  lights = (1.0 - smoothstep(-12.0, -5.0, a)) * uLand.z;
  // The lights colour the land under them: green, and redder in a storm.
  vec3 green = mix(vec3(0.05, 0.34, 0.2), vec3(0.24, 0.14, 0.22), uOval.z * 0.35) * uOval.z * uOval.w * lights;
  top = mix(zenith(a) + uNight * vec3(0.03, 0.045, 0.085) * dark, vec3(0.42, 0.52, 0.72), uAir.x * uAir.x * 0.45 * day);
  low = rim(a) + vec3(-0.02, 0.0, 0.05) * uYear.x * day + uNight * 0.09 * dark;
  key = mix(uDusk * vec3(1.15, 0.8, 0.62), vec3(1.0, 0.97, 0.88), smoothstep(0.0, 22.0, a)) * smoothstep(-3.0, 12.0, a) * (1.0 - 0.45 * uAir.x);
  amb = mix(top, low, 0.4) * 0.72 + (uNight * (0.07 + 0.24 * uLuna.z) + green * 0.5) * dark;
  // Under a low cover the light comes from everywhere and has little colour.
  veil = smoothstep(0.6, 1.0, uDeck.x);
  vec3 lead = mix(dot(mix(top, low, 0.5), vec3(0.34)) * vec3(0.90, 0.98, 1.14), vec3(0.50, 0.58, 0.70) * (0.12 + 0.88 * day), 0.5) * (1.0 - 0.18 * max(uFall.x, uFall.y));
  top = mix(top, lead * 0.92, veil * 0.85);
  low = mix(low, lead * 1.1, veil * 0.75);
  key *= (1.0 - 0.65 * veil) * (1.0 - hidden);
  amb = mix(amb, lead * 0.72 + uNight * 0.07 * dark, veil * 0.8);
  white = lit(vec3(1.25), 0.45);
  white = mix(vec3(dot(white, vec3(0.34))), white, mix(0.62, 0.85, dark)) * vec3(0.97, 1.0, 1.05);
  leaf = mix(mix(mix(vec3(0.15, 0.27, 0.09), vec3(0.34, 0.46, 0.12), uYear.w), vec3(0.86, 0.4, 0.07), uYear.y), vec3(0.22, 0.17, 0.15), uYear.z);
}
`;
const ALL = `void main() {
  hidden = textureLod(uSky, vec2(0.5, SHORE - 0.025), 0.0).a;
  light();
  vec2 p = vAt;
  // Across in picture heights, fixed to the world as the camera turns: the water's patterns go with the land.
  float wx = p.x * uWide + uLook;
  vec3 c;
  float wave = 0.0, deep = 0.0, mirror = 1.0;
  // The sky is a picture of its own, read here for the point itself or for its mirror image in the lake.
  bool water = p.y < SHORE;
  vec2 eye = p;
  float soft = 0.06, swell = 0.0, wind = 0.0, crust = 0.0, drift = 0.0, dust = 0.0, crack = 0.0, open = 1.0 - uLand.x;
  float blow = uFall.z, way = uFall.w < 0.0 ? -1.0 : 1.0, ruffle = 0.0, gusty = 0.0, rough = 0.0, broken = 0.0;
  float fine = 1.0, lap = 0.0, gust = 0.5, row_ = 0.0, tilt = 0.0, unseen = 0.0, crest = 0.0;
  vec2 lake = vec2(0.0);
  vec3 bolt = strike();
  if (water) {
    deep = (SHORE - p.y) / SHORE;
    // The lake as from above, for what lies on it and gets smaller with distance.
    float out_ = 1.0 / (deep + 0.25);
    lake = onLayer(p.x, out_) * 1.7;
    swell = (noise(vec2(lake.x * 1.9 + uDeck.w * 0.2, lake.y * 1.9 - uTime * 0.2)) - 0.5) * smoothstep(0.0, 0.05, deep);
    // Rain rings are laid on across the picture, smaller toward the far shore.
    fine = mix(150.0, 26.0, sqrt(deep)) * (1.2 - 0.4 * blow);
    // The wind comes down on the water in gusts that wander over it. A light breeze ruffles it in
    // patches, cat's paws, and leaves the rest a mirror. A fresh wind ruffles all of it.
    vec2 g = lake * 0.9 + vec2(uDeck.w * 0.1, uTime * 0.02);
    gust = noise(g) * 0.65 + noise(g * 2.9 + 7.0) * 0.35;
    ruffle = smoothstep(0.02, 0.2, blow) * smoothstep(0.66 - 0.75 * blow, 0.80 - 0.75 * blow, gust) * open;
    gusty = blow * (0.55 + 0.9 * gust);
    // Foam is drawn out in long thin lines along the wind.
    float cross_ = sqrt(max(0.0, 1.0 - uFall.w * uFall.w));
    row_ = noise(vec2((lake.x * uFall.w + lake.y * cross_) * 0.5 + uDeck.w * 0.04 * way, (lake.y * uFall.w - lake.x * cross_) * 6.0)) - 0.5;
    float far = 1.0 / (deep + 0.09);
    vec2 floe = onLayer(p.x, far) * 1.25;
    if (uLand.x > 0.0) {
      wind = smoothstep(0.35, 0.7, noise(vec2(wx * 1.4 + uTime * 0.02, deep * 5.0 + 3.0))) * mix(0.4, 1.0, day);
      floe = mat2(0.94, -0.34, 0.34, 0.94) * floe;
      drift = noise(floe * vec2(2.6, 6.5));
      crust = noise(floe * 1.3 + 3.0) * 0.48 + drift * 0.34 + noise(floe * vec2(9.0, 24.0)) * 0.18;
      float cover = crust + uLand.x * 0.68 + 0.2 * exp(-deep * 9.0);
      crust = smoothstep(0.795, 0.835, cover);
      // Round the snow lies a thin dusting, and the wind has drawn streaks of it over the bare ice.
      dust = max(smoothstep(0.72, 0.80, cover) * 0.55, smoothstep(0.5, 0.85, noise(floe * vec2(0.9, 13.0) + 5.0)) * 0.3);
      // Snow that falls on the ice lies there.
      dust = max(dust, uFall.y * 0.45 * smoothstep(0.25, 0.7, drift));
      // Cracks run through the ice, a pixel or two wide wherever they are.
      float one_ = noise(floe * vec2(1.3, 2.6) + 11.0) - 0.5, two = noise(floe * vec2(3.1, 6.4) + 3.0) - 0.47;
      crack = max(1.0 - smoothstep(0.0, fwidth(one_) * 2.2, abs(one_)), 0.55 * (1.0 - smoothstep(0.0, fwidth(two) * 1.6, abs(two)))) * smoothstep(0.02, 0.2, deep);
    }
    mirror = 1.0 - smoothstep(0.0, 0.7, crust);
    wind = mix(ruffle, wind, uLand.x);
    // A calm lake is a mirror. Wind and rain break it up, and draw what is mirrored out in streaks.
    rough = (0.05 + ruffle * (0.45 + 2.2 * gusty) + 0.5 * uFall.x) * open;
    // The waves lie on the lake itself and not across the picture, so they get their shape from
    // how one sees the lake: far off they are drawn together into long fine lines, and at one's feet
    // each is a broad lens. P is the place on the lake and grow how much of it a step up the picture
    // covers. The waves near the far shore are not as small as they would really be, or nothing of
    // them would show: up the picture they are as far apart as apart says.
    // The steps out over the water are taken longer the farther out, so a wave is many times as long
    // as it is broad wherever it lies: a lens at one's feet and a hairline far off.
    float dist = 1.0 / (deep + 0.014), grow = 1.5 * sqrt(dist) * dist * dist / SHORE;
    vec2 P = onLayer(p.x, dist * sqrt(dist) - 0.8);
    float apart = max(mix(0.002, 0.0068, deep) * (0.85 + 0.9 * blow), 1.3 * uPixel), f = 1.0 / (apart * grow);
    // Smaller waves ride on them and overtake them, and the whole lake heaves slowly under both.
    float small = smoothstep(0.8, 1.6, apart / 2.3 / uPixel);
    // Each kind lies its own way on the lake, so the rows the noise is made in never all lie level at once.
    wave = ripple(mat2(0.83, 0.56, -0.56, 0.83) * (P - uWave), f, 0.0);
    lap = ripple(mat2(0.36, -0.93, 0.93, 0.36) * (P - uWave * 1.7), f * 2.3, 41.0) * small;
    float heave = ripple(P - uWave * 0.6, f / 4.0, 83.0);
    float high = min(1.5, rough) * smoothstep(0.0, 0.04, deep);
    // tilt: how much the water leans toward the eye here, as how far up the sky it mirrors.
    tilt = ((wave * 0.65 + lap * 0.4) * high * 0.06 + heave * (0.004 + 0.008 * high)) * (0.3 + 0.7 * deep);
    crest = wave + 0.4 * lap + 0.25 * heave;
    // Waves too small to see mirror a wide piece of sky, from above the place the calm lake would.
    unseen = high * (1.0 - 0.6 * small) * (1.0 - smoothstep(0.1, 0.5, deep));
    eye = vec2(p.x + (heave + 0.5 * wave) * high * 0.03 * (0.25 + deep) / uWide, max(SHORE + 0.003, SHORE + (SHORE - p.y) * 1.2 + tilt + unseen * 0.03));
    soft = 0.5 + 0.5 * min(1.0, rough * 0.7) + 0.2 * min(1.0, unseen);
  }
  // How wide a line of foam is, and how far the waves change from one pixel to the next.
  float thin_ = fwidth(row_), fuzz = max(fwidth(crest), 1e-4);
  // The mirror image is softer than the sky, more so on rough water.
  c = textureLod(uSky, eye, water ? 1.0 + (soft - 0.5) * 4.0 : 0.0).rgb;
  if (eye.y - SHORE < 0.14) edge = uPixel * (1.0 + soft * 4.0);
  shimmer = vec3(0.0);
  if (water && lights > 0.0) {
    shimmer = textureLod(uGlow, eye, 0.0).rgb;
    shimmer *= shimmer * lights * (1.0 - veil);
  }
  if (water) {
    c *= mix(0.86, 0.6, deep);
    vec3 body = mix(top * 0.45, vec3(0.05, 0.2, 0.3) * (0.4 + key), 0.4 * day);
    c = mix(c, body, (0.14 + 0.34 * deep) * (0.7 + 0.5 * wind));
    // Ruffled water mirrors nothing clearly. It takes the colour of the sky higher up, darker than
    // the mirror round it, and where a gust is it is darker still, so one sees them come over the lake in bands.
    vec3 matte = mix(mix(top, low, 0.3 + 0.25 * (1.0 - deep)) * 0.64, body, 0.35);
    broken = ruffle * (0.5 + 0.42 * min(1.0, gusty * 1.3));
    c = mix(c, matte * (1.0 + 0.3 * swell) * (1.0 - 0.7 * blow * (gust - 0.4)), broken * 0.9);
    // Every wave is drawn with two strokes of the brush: a dark one for the side that faces the eye,
    // where one sees down into the water, and a thin light one for the side that faces away and
    // mirrors the bright sky low down. Few and far between in light air, many when it blows.
    float stir = min(1.0, rough * 0.8) * open * smoothstep(0.0, 0.05, deep);
    float dim = mix(0.24, 0.03, stir), lit_ = mix(0.3, 0.15, stir);
    float shade = smoothstep(dim - fuzz, dim + fuzz, crest), shine_ = smoothstep(lit_ - fuzz, lit_ + fuzz, -crest);
    c *= 1.0 - 0.3 * shade * sqrt(stir);
    c += mix(low, vec3(dot(low, vec3(0.34))), 0.3) * shine_ * sqrt(stir) * (0.07 + 0.15 * day) * (1.0 - 0.5 * veil);
    if (uFall.x > 0.0) {
      // Rain dulls the lake to the grey of the sky, and every drop leaves a ring that widens and goes.
      float wet_ = uFall.x * open;
      c = mix(c, mix(top, low, 0.5) * 0.8, wet_ * 0.6);
      // A ring is gone before the camera has turned far, so the rings can be laid on across the picture.
      vec2 q = vec2(p.x * uWide * fine * 1.1, p.y * fine * 5.5);
      float h1 = hash(floor(q)), age = fract(uTime * 1.4 + h1 * 7.0);
      float ring = bell((length(fract(q) - 0.5 - (vec2(h1, fract(h1 * 17.0)) - 0.5) * 0.3) - 0.32 * age) / 0.09) * (1.0 - age) * step(1.0 - 0.75 * uFall.x, fract(h1 * 41.0 + floor(uTime * 1.4 + h1 * 7.0) * 0.37));
      c += low * ring * wet_ * 0.22 * smoothstep(0.03, 0.4, deep);
    }
    // The sun in the lake. Calm water shows it once, where its mirror image is. Every wave that
    // leans the right way shows it again, so wind draws it out to a road of glints toward the eye:
    // close and whole down its middle, fewer and apart at its edges.
    vec3 gold = mix(uDusk * vec3(1.2, 0.8, 0.55), mix(uDay, vec3(1.0), 0.45), smoothstep(0.0, 12.0, a)) * smoothstep(-4.0, 0.5, a) * (1.0 - hidden) * (1.0 - 0.35 * uAir.x) * (1.0 - 0.7 * veil);
    vec3 silver = (uNight * 0.4 + 0.45) * uLuna.z * (1.0 - day) * 0.8;
    float glint = crest;
    for (int i = 0; i < 2; i++) {
      vec2 lamp = i == 0 ? sun : uLuna.xy;
      vec3 glow = i == 0 ? gold : silver;
      if (glow.r + glow.g + glow.b < 0.004) continue;
      // How far this is from the mirror image, toward the eye, as a part of the lake's height in the picture.
      float near = (SHORE - (lamp.y - SHORE) / 1.2 - p.y) / SHORE;
      float along = mix(max(exp(-abs(near) / 0.05), 0.32 * exp(-abs(near) * 0.5)), 0.5 + 0.5 * exp(-abs(near) * 1.3), stir);
      float across = bell((p.x - lamp.x) * uWide / (0.035 + 0.1 * deep + (0.02 + 0.1 * deep) * stir));
      float road = across * along, from = mix(0.36, -0.02, road);
      float many = mix(smoothstep(from - fuzz, from + fuzz, glint), 0.5, unseen * 0.6);
      // The brightest of them are the tops of the waves.
      float top_ = smoothstep(from + 0.14 - fuzz, from + 0.14 + fuzz, glint);
      c += glow * road * mix(1.0, 0.15 + 1.0 * many + 1.0 * top_, stir) * (1.0 - 0.4 * deep);
    }
    // Under a high sun the ruffled water glitters all over, a glint on a wave here and there.
    c += key * day * open * smoothstep(0.34 - fuzz, 0.34 + fuzz, glint) * wind * 0.3 * smoothstep(8.0, 30.0, a) * (1.0 - smoothstep(0.4, 0.8, gusty)) * (1.0 - 0.6 * unseen);
    // Lightning leaves a short streak of light on the water under where it strikes.
    if (bolt.x > 0.0) c += vec3(0.78, 0.84, 1.0) * bolt.x * bell(((vAt.x - 0.5) * uWide - bolt.y) / (0.025 + 0.09 * deep + 0.03 * min(rough, 2.0)))
      * (0.35 + 0.9 * smoothstep(0.0, 0.3, wave + swell * 0.5)) * (0.5 - 0.3 * deep);
    // In a hard wind the waves break white where the gusts are, more of them far out on the open lake.
    float cap = smoothstep(0.45, 1.0, gusty), brink = mix(0.52, 0.3, cap);
    c = mix(c, white, open * smoothstep(brink - fuzz, brink + fuzz, crest + swell * 0.3) * min(1.0, cap * 4.0) * (1.0 - 0.45 * deep) * smoothstep(0.0, 0.05, deep));
    c = mix(c, white * 0.85, open * (1.0 - smoothstep(0.0, thin_ * 1.8, abs(row_))) * smoothstep(0.6, 1.0, gusty) * 0.3 * smoothstep(0.03, 0.15, deep));
    float lane = (cape + 0.36 * K + 0.5 * pow(deep, 1.25) + 0.03 * sin(deep * 8.0) * deep - p.x * uWide) / (0.004 + 0.03 * deep);
    float track = bell((abs(lane) - 0.45) * 5.0) * smoothstep(0.1, 0.16, deep) * step(0.5, uLand.x);
    float facing = exp(-abs(p.x - sun.x) * uWide * 1.5) * smoothstep(-5.0, 1.0, a) * (1.0 - smoothstep(14.0, 30.0, a));
    vec3 shadow = mix(white, top * 1.15, 0.55);
    vec3 snow = mix(mix(shadow, white, smoothstep(0.15, 0.75, drift) * (1.0 - 0.35 * deep)), low * 1.06, facing * (0.55 - 0.35 * deep));
    snow = mix(snow, shadow * 0.82, track * 0.6);
    // Bare ice is dark glass: it mirrors the sky far off, and close by one sees down into it.
    vec3 ice = mix(c * mix(1.0, 0.78, uLand.x), vec3(0.20, 0.40, 0.54) * dot(amb * 1.5 + key * 0.3, vec3(0.34)), uLand.x * (0.4 + 0.45 * deep));
    ice = mix(ice, mix(shadow, white, 0.4), min(1.0, crack * 0.6 + dust * 0.6) * uLand.x);
    // The lights are bright enough to show in the lake: clear in water and ice, a wash of colour on snow.
    ice += shimmer * (0.45 - 0.2 * deep);
    // Snow mirrors nothing, but it takes the colour of what stands over it, most where one looks
    // along it toward the lights, and the glow moves slowly as they do.
    vec3 wash = mix(vec3(0.08, 0.72, 0.42), vec3(0.55, 0.22, 0.36), smoothstep(0.45, 1.05, uOval.z) * 0.3) * uOval.z * uOval.z * 1.3 * uOval.w * lights * (1.0 - veil) * (0.3 + 0.7 * uShape.x);
    snow += wash * (0.07 + 0.42 * exp(-deep * 3.2)) * (0.65 + 0.7 * noise(vec2(wx * 2.4 + uTime * 0.04, deep * 3.0 - uTime * 0.02)));
    // Packed snow has a little sheen, so the brightest folds show in it faintly, drawn out toward the eye.
    snow += shimmer * (0.2 - 0.12 * deep);
    c = mix(ice, snow, crust * 0.96);
  }
  // An islet stands a little nearer than the far shore, so its foot is a little under the far shore's
  // waterline. The far shores' picture holds it there too, with how much of the pixel it covers.
  if (water && p.y > SHORE - 0.012) {
    vec4 isle = textureLod(uSky, p, 0.0);
    c = mix(c, isle.rgb, isle.a);
  }
  float up = (p.y - BASE) / K;
  vec2 s = vec2((p.x * uWide - cape) / K, abs(up));
  if (s.x < 0.5 && s.x > -0.65 && s.y < 0.27) {
    float wet = step(up, 0.0);
    // The mirror image of the point is still in a calm, and broken and drawn out toward the eye in a wind.
    s.y /= 1.0 + wet * 0.2 * min(rough, 2.0);
    s += wet * vec2(wave * 0.012 * (0.3 + s.y * 9.0), wave * 0.03 * s.y * 8.0) * min(0.15 + 0.75 * rough, 1.8) * (1.0 - uLand.x);
    vec4 land = shore(s, wet);
    land *= mix(1.0, mirror * 0.85 * (1.0 - 0.5 * broken - 0.35 * uFall.x * open), wet);
    // Against the flash the trees are black.
    land.rgb *= 1.0 - 0.6 * bolt.x;
    c = c * (1.0 - land.a) + land.rgb * mix(1.0, 0.82, wet);
  }
  vec4 front = reeds(p);
  front.rgb *= 1.0 - 0.6 * bolt.x;
  c = mix(c, front.rgb, front.a);
  // The sun's path, by the way one looks: the minute the sun stands that way, worked out backward
  // from its bearing. In the tropics it can stand the same way twice in a day, so both answers are tried.
  float al = (turnAt(vAt.x) - 0.5) * TAU, sa = sin(al), ca = cos(al), slant = uDec.x / uDec.y * uLat.y;
  float R = max(length(vec2(ca, sa * uLat.x)), 1e-5), th = atan(sa * uLat.x, ca), k = -sa * slant / R, as_ = asin(clamp(k, -1.0, 1.0));
  float line = 0.0, trail = 0.0;
  for (int i = 0; i < 2; i++) {
    float H = i == 0 ? th + as_ : th + 3.1415927 - as_;
    // The other answer has the sun the opposite way.
    float ok = step(abs(k), 1.0) * step(0.999, cos(atan(sin(H), uLat.x * cos(H) - slant) - al));
    float m = mod(uNoon + H / TAU * 1440.0, 1440.0), h = heightOf(sunAt(m));
    float tilt = dFdx(h) / uPixel, off = abs(vAt.y - h) / uPixel / sqrt(1.0 + tilt * tilt);
    float hour = floor(m / 60.0 + 0.5) * 60.0, bead = heightOf(sunAt(hour));
    float ring = length(vec2((vAt.x - onScreen(sunTurn(hour))) * uWide, vAt.y - bead)) / uPixel;
    float gone = uMinute - m, behind = step(0.0, gone) * exp(-gone / 260.0) * smoothstep(-2.0, 0.0, a);
    float mark = (1.0 - smoothstep(0.5, 1.5, off)) * (0.22 + 0.6 * behind) + exp(-off * 0.32) * 0.28 * behind;
    mark = ok * max(mark * smoothstep(SHORE - 0.002, SHORE + 0.004, h), (1.0 - smoothstep(1.3, 2.3, ring)) * 0.85 * smoothstep(SHORE, SHORE + 0.004, bead));
    trail = mix(trail, behind, step(line, mark));
    line = max(line, mark);
  }
  float clear = smoothstep(0.036, 0.06, length((vAt - sun) * vec2(uWide, 1.0)));
  c = mix(c, mix(vec3(1.0), uDay + 0.1, 0.35 * trail), line * clear * uPath);

  // On a day with fog, rain or snow that is laid over the picture after this, and finishes it.
  if (uOver > 0.5) { oColour = vec4(c, 1.0); return; }
${LAST}}`;

/** The same shore every day of the year, seen by a camera that turns to follow the sun. Across is
 *  the way one looks, north, east, south and west as they are, so the sun stands where it really
 *  does: low in the south in winter, and round in the north at midsummer. The weather, the snow and
 *  the trees are made up; the sun, the moon and the times are not.
 *
 *  The picture is drawn as a few small programs, each to a picture of its own that the next one
 *  reads, and not as one large program. The graphics card takes far longer to build one large
 *  program than the same work in parts, and a browser can draw nothing else meanwhile. */
export const LANDSCAPE = WORLD + LIGHT + POINT + REEDS + ALL;
const SKYLINE = `void main() {
  // Under the horizon there is no sky.
  if (vAt.y < SHORE - 0.03) { oColour = vec4(0.0, 0.0, 0.0, 1.0); return; }
  light();
  oColour = vec4(HALF(vAt, 0.06), 1.0);
}
`;
/** The sky behind the clouds, as the clouds' program reads it from `uBack`. */
export const BACK = WORLD + BEYOND + BEHIND + LIGHT + SKYLINE.replace("HALF", "behind");
/** The whole sky with its clouds, as the far shores' program reads it from `uClear`. */
export const HEAVENS = WORLD + CLOUDS + BEYOND + AHEAD + LIGHT + SKYLINE.replace("HALF", "sky");
/** The sky with the far shores in front of it, as the picture reads it from `uSky`. Over the hills
 *  the sky is only copied. */
export const FAR = WORLD + BEYOND + SHORES + LIGHT + `void main() {
  if (vAt.y < SHORE - 0.03) { oColour = vec4(0.0); return; }
  if (vAt.y > SHORE + 0.14) { oColour = vec4(textureLod(uClear, vAt, 0.0).rgb, 0.0); return; }
  light();
  vec3 c = far(vAt, 0.06);
  // Under the waterline, where no islet is, it keeps how much of the sun the hills hide.
  oColour = vec4(c, vAt.y < SHORE - 0.015 ? hidden : isle_);
}
`;
/** The northern lights alone, as the sky reads them from `uGlow`, on the nights that have them. Dim
 *  light is stored finer than bright. */
export const LIGHTS = WORLD + CURTAINS + `void main() { oColour = vec4(sqrt(clamp(curtains(vAt), 0.0, 1.0)), 1.0); }
`;
/** Fog, rain, snow and lightning, laid over the finished picture that it reads from `uScene`, on
 *  the days that have them. */
export const FALLING = WORLD + LIGHT + FALL + `void main() {
  light();
  vec3 c = falling(texture(uScene, vAt).rgb);
${LAST}}
`;
