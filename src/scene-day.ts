import { INKS, NOISE, SKY, SUN, SWING } from "./gl.js";
import { CURTAINS } from "./lights.js";
import { CLOUDS } from "./scene-clouds.js";
import { FALL, FLAKES } from "./scene-fall.js";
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
${SWING}
uniform vec4 uYear, uAir, uLuna, uLand, uLunar, uFall, uDeck, uKind, uOval, uShape, uRoam;
uniform vec3 uGusts; uniform float uFlakes[${FLAKES.length}]; // how far sideways the gusts in what falls, the curtains of rain and the swirls of snow have gone, and the snowflakes at each depth
uniform vec4 uWaves; // how far the swell, first, and the gusts over the land, last, have run. The waves lie on the lake and follow uWave
uniform sampler2D uGround, uGlow, uBack, uClear, uSky, uNear, uHome, uCamp, uFront, uScene, uFowl; uniform mat3 uTurn;
uniform float uOver;
const float SHORE = 0.36;
// The camp on the headland, to the north-north-east by the inlet: how far along the horizon from
// north the first of its two pines stands, how far apart they are, and how far under the horizon
// their feet are in the picture, which is how near they stand.
const float CAMP_X = 0.33, CAMP_SPAN = 0.23, CAMP_DEEP = 0.085;
// Its fire and its chair stand nearer than the pines: how far under the horizon, and where along it.
const float HEARTH_DEEP = 0.1, HEARTH_X = 0.5, SEAT_X = 0.61;
// A place on the headland's ground in metres from the eye, across and away, that is seen X along the
// horizon from north and deep under it. The eye is 1.7 m over the ground.
vec2 afoot(float X, float deep) { return vec2(X * 1.7, 1.73) / max(deep, 1e-3); }
// The eye moves a little with the pointer, as when one moves one's head: uHead is how far, -1 to 1,
// to the right and up. What is far off stays where it is, and what is near moves the other way, the
// more the nearer it is, so the picture has depth. On level ground how near a thing is shows in how
// far under the horizon it stands: d, in picture heights. asideOf is how far a thing there moves
// across, in picture heights, and HEAD_UP how much further under the horizon it stands with the head up.
uniform vec2 uHead;
const float HEAD_UP = 0.065;
float asideOf(float d) { return uHead.x * 0.22 * d; }
// How far under the horizon the near point's waterline is, and where in the picture that puts it.
const float POINT_DEEP = 0.035;
float BASE = 0.325;
float baseNow() { return SHORE - POINT_DEEP * (1.0 + uHead.y * HEAD_UP); }
// How far the lake's surface at this pixel is moved across by the head, for what is drawn in rows on it.
float pan = 0.0;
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
void lay(inout vec4 c, vec3 ink, float on) { c = mix(c, vec4(ink, 1.0), on); }
// The light of the camp fire just now, where pines grow to camp under: it flickers, burns lower in
// rain, and is little against daylight. Asked for after the light of the hour is known.
vec3 hearth() {
  return vec3(1.0, 0.45, 0.14) * (1.0 - 0.5 * uFall.x) * (0.82 + 0.18 * sin(inTime(11.0)) * sin(inTime(7.3) + 1.0)) * (1.0 - 0.85 * day) * step(0.5, uLand.y * (1.0 - uLand.w));
}
// How much land there is at a place along the near point, in its own size from its foot. It runs out
// into the lake on the right and sinks into the water on the left, and a sound all but cuts it
// through, so its far end is a skerry.
float landAt(float x) { return (1.0 - smoothstep(0.22, 0.37, x)) * smoothstep(-0.62, -0.38, x) * (0.03 + 0.97 * smoothstep(0.018, 0.075, abs(x + 0.2))); }`;

/** The wind at a place, for what stands in it: the trees on the near point and the reeds. */
const GUSTS = `// How hard it blows just now at a place across the picture, in picture heights from the left: the
// gusts come one after another and travel with the wind. Nothing in a calm, 1 and over in a gale.
float gustAt(float x) {
  // As one(), but it comes round every 256 steps, as the count of how far the gusts have run does.
  float at = (x + uLook) * 3.0 - uWaves.w + 31.0, i = floor(at), f = at - i; f = f * f * (3.0 - 2.0 * f);
  return uFall.z * (0.3 + 1.2 * mix(hash(vec2(mod(i, 256.0), 7.0)), hash(vec2(mod(i + 1.0, 256.0), 7.0)), f));
}
// How far over a stem that stands at x is pushed. All of it is the wind's doing, and all of it goes
// the wind's way: a gust bends the stem over, and as it passes the stem springs back toward upright
// and is bent again by the next. The gusts travel across the picture with the wind, so trees side by
// side go over one after another, like a wave through them, and never toward each other. Only the
// little shiver in a hard wind is each one's own.
float bent(float x, float h) {
  float push = gustAt(x), way = uFall.w < 0.0 ? -1.0 : 1.0;
  // Wind that blows toward or away from the eye still moves them a little to the side.
  float across = way * max(abs(uFall.w), 0.35);
  float wave = sin((x + uLook) * 7.0 - way * inTime(1.5 + 1.5 * uFall.z) + h * 1.2);
  return across * push * (1.0 + 0.55 * wave) + push * push * 0.1 * sin(inTime(7.0 + 4.0 * h) + h * 90.0);
}`;

/** The near point: spruces in tiers that narrow upward, and two birches that show the
 *  season. Returns light and cover. At 0, 0 is the left edge
 *  and the water. */
const POINT = `// The ground rises to a knoll where the big trees stand.
float knoll(float x) { return 0.012 * bell((x - 0.06) / 0.2); }
// Low growth, one plant to a place and some places bare: a young spruce or a round juniper, no two
// as tall or as wide, and none quite in the middle of its place.
float sprig(float x, float s) {
  float i = floor(x), h = hash(vec2(i, s)), g = hash(vec2(i, s + 1.0));
  float d = abs(fract(x) - 0.5 - (h - 0.5) * 0.36) / (0.13 + 0.18 * g);
  return step(0.36, fract(h * 7.3)) * (0.25 + 0.75 * h * h) * (g > 0.6 ? 0.5 * sqrt(max(0.0, 1.0 - d * d)) : max(0.0, 1.0 - d));
}
vec4 shore(vec2 p, float soft) {
  edge = uPixel / K * (0.8 + soft * 3.0);
  float x = p.x, y = p.y;
  // The camera looks toward the sun, so the point is seen against the light: side is how far round
  // to one side the sun stands from here, 0 right behind and 1 or -1 straight out to the right or
  // the left. Only the edge toward the sun is lit, a thin rim when the sun is behind and more the
  // further round it is. A high sun lights the tops as well.
  float side = sin(clamp((sun.x * uWide - cape - x * K) / ROUND * TAU, -1.57, 1.57));
  float toSun = clamp(side * 6.0, -1.0, 1.0), behind = 1.0 - abs(side), high = smoothstep(12.0, 45.0, a);
  // Light that comes through from behind is stronger than light thrown back: the rim glows.
  float glow = 1.0 + 1.6 * behind * (1.0 - high);
  // How far round the sun is, for which edge of a tree is the lit one and for how much of its side is.
  float round_ = smoothstep(0.0, 0.25, abs(side)), aside = smoothstep(0.1, 0.5, abs(side));
  vec3 air_ = mix(low, top, 0.4);
  vec4 c = vec4(0.0);
  float land = landAt(x);
  // Grass and heather stand up along its top, where snow does not lie over them.
  float bank = (0.012 + 0.010 * one(x * 17.0) + 0.004 * one(x * 61.0) + knoll(x) + 0.0035 * row(x * 190.0) * (1.0 - uYear.x)) * land - 0.0015;
  // Snow in shade has the colour of the sky over it, as on the lake. The camera looks toward the
  // sun, so most of the snow one sees on the point is in shade.
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  // The boughs shiver in a gust.
  float here = gustAt(cape + x * K);
  float rag = noise(p * vec2(260.0, 420.0) + vec2(here * here * 0.5 * sin(inTime(9.0) + y * 70.0), 0.0));
  // Low growth under the trees, young spruce and juniper, so the point is a wood and not a row of trees.
  // It grows in thickets with open ground between them, thickest under the big trees.
  float thicket = max(smoothstep(0.3, 0.65, one(x * 9.0 + 3.0)), bell((x - 0.1) / 0.14));
  float brush = (0.006 + 0.011 * one(x * 37.0) + knoll(x) + 0.05 * max(sprig(x * 46.0, 41.0), 0.6 * sprig(x * 97.0 + 0.3, 47.0)) * (0.25 + 0.75 * thicket))
    * (1.0 - smoothstep(0.19, 0.31, x)) * smoothstep(0.02, 0.3, land) * uLand.y * (1.0 - uLand.w);
  for (int i = 0; i < 12; i++) {
    float n = float(i), h = hash(vec2(n, 5.0));
    float back = step(n, 4.5);
    float at = back > 0.0 ? n * 0.052 + 0.026 * h : (n - 5.0) * 0.04 - 0.012 + 0.016 * h;
    float tall = (back > 0.0 ? 0.15 + 0.07 * h : (0.12 + 0.14 * hash(vec2(n, 9.0))) * (1.0 - 0.07 * (n - 5.0))) * uLand.y;
    float t = (y - 0.006 - knoll(at)) / max(tall, 0.001);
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
    // No spruce is quite straight, no two of its boughs are as long, and those on one side are not level with those on the other.
    off -= tall * 0.05 * (hash(vec2(n, 21.0)) - 0.5) * sin(t * 2.4 + h * 6.0);
    float foot = max(tall, 0.001) * (0.17 + 0.07 * h);
    if (abs(off) > foot * 1.25 + 0.004) continue;
    // The boughs stand in whorls up the stem and droop outward, those toward the eye as much as those
    // to the sides, so a whorl is a skirt and not a roof. Its hem is not even: it hangs in sprays, some
    // longer than others.
    float ax = off / foot, many = 13.0 + 5.0 * h, st = sqrt(t);
    float level = t * st * many + 1.15 * sqrt(ax * ax + 0.08) + (0.35 + 0.5 * h) * smoothstep(-0.2, 0.2, ax);
    float swell = 0.5 + 0.5 * sin(ax * 7.3 - level * 1.7 + h * 3.0);
    float whorl = level + (0.2 + 0.5 * swell) * abs(sin(ax * 14.0 + level * 1.2 + h * 9.0)), tier = fract(whorl);
    float long_ = 0.74 + 0.46 * hash(vec2(floor(whorl) + n * 13.0, 31.0 + step(0.0, off) * 3.0));
    // How much of a whorl one pixel is: what is finer than that is evened out, and does not flicker.
    float fine = clamp(edge * 2.5 * (1.5 * st * many / max(tall, 0.001) + 0.6 / foot), 0.04, 0.5);
    // The lowest boughs have died off, so the stem shows at the foot.
    float wide = foot * (1.0 - t) * (1.0 + 0.3 * t) * (1.0 - 0.42 * tier * (1.0 - smoothstep(1.0 - fine, 1.0, tier))) * long_ * mix(0.3, 1.0, smoothstep(0.02, 0.09 + 0.07 * h, t)) + 0.001;
    float across = off / wide;
    float sunward = mix(abs(across), across * toSun, round_);
    float facing = smoothstep(0.82 - 1.5 * abs(side), 1.0, sunward);
    // Each spruce has a green of its own, some bluer, some more yellow. The hem of a whorl is out in
    // the light of the sky; up under the whorl above it is dark, and so it is in by the stem and low down.
    vec3 needle = mix(vec3(0.065, 0.15, 0.12), vec3(0.1, 0.165, 0.07), hash(vec2(n, 13.0))) * (0.75 + 0.45 * h);
    float tip = smoothstep(0.3, 0.95, abs(across));
    float open = (1.0 - smoothstep(0.3, 0.95, tier)) * smoothstep(0.0, fine, tier);
    float form = (0.4 + 0.85 * open) * (0.66 + 0.34 * smoothstep(0.05, 0.85, abs(across))) * (0.55 + 0.45 * smoothstep(0.0, 0.45, t)) * (0.88 + 0.24 * swell);
    // The sun lights the edge it stands behind, the tops of the whorls when it is high, and when it is
    // low the ends of the sprays on its side.
    float ends = (1.0 - smoothstep(0.0, 0.35, tier)) * smoothstep(0.3, 0.9, sunward) * (1.0 - high);
    // With the sun well round to one side, the whole of that side of the tree is in its light.
    float flank = smoothstep(-0.3, 0.8, across * toSun) * aside;
    float rim = max(0.85 * facing * (0.5 + 0.5 * tip), 0.7 * ends) * glow;
    // Needles let a little light through, yellow green, where the sun is behind them.
    vec3 bough = lit(needle * form, max(max(rim, 0.5 * flank * (0.3 + 0.7 * open)), 0.55 * high * open * (0.4 + 0.6 * t))) + key * vec3(0.07, 0.08, 0.02) * rim * behind;
    // Snow lies on top of a bough: a pad along each whorl, thick on some sprays and slid off others,
    // with the needles dark under its edge and the dark of the whorl above over it.
    float heap = 0.58 + 0.32 * swell, lying = smoothstep(0.1, heap, tier);
    float pad = smoothstep(0.03, 0.03 + fine, tier) * (1.0 - smoothstep(heap, heap + fine, tier));
    vec3 snow_ = mix(shade_ * (1.0 - 0.24 * behind * (1.0 - high)) * (0.8 + 0.28 * lying), white * (1.0 + 0.25 * (glow - 1.0)), max(max(0.12 + 0.88 * facing * (0.4 + 0.6 * tip), 0.6 * high * lying), 0.6 * flank * (0.5 + 0.5 * lying)));
    bough = mix(bough, snow_, uYear.x * pad * 0.92);
    // The trees at the back are seen through more air than those in front.
    float far_ = back * (0.14 + 0.1 * h) + (1.0 - back) * 0.07 * fract(h * 7.3);
    lay(c, mix(lit(vec3(0.17, 0.12, 0.1), 0.2 + 0.4 * facing), air_, far_), under(abs(off) - tall * (0.008 + 0.008 * (1.0 - t))) * step(t, 0.35));
    lay(c, mix(bough, air_, far_), under(abs(off) - wide));
  }
  // The low growth stands in front of the stems. Each plant is lighter at its top, where the sky
  // reaches it, and snow lies on top of every one of them.
  float grown = y / max(brush, 0.001);
  float capped = uYear.x * smoothstep(0.35, 0.8, grown + (rag - 0.5) * 0.5);
  vec3 scrub = mix(vec3(0.05, 0.11, 0.085), vec3(0.085, 0.14, 0.06), one(x * 61.0 + 9.0)) * (0.5 + 0.6 * smoothstep(0.1, 1.0, grown)) * (0.9 + 0.2 * rag);
  lay(c, mix(lit(scrub, 0.2 + 0.45 * high * grown + 0.5 * behind * (1.0 - high) * smoothstep(0.7, 1.0, grown)), mix(shade_, white, 0.3) * 0.92, capped * 0.85), under(y - brush));
  for (int i = 0; i < 2; i++) {
    if (uLand.w <= 0.5) break;
    // Palms that lean out over the water, their fronds hanging from the top.
    float n = float(i), tall = 0.15 - 0.035 * n, lean = 0.05 + 0.03 * n;
    vec2 foot = vec2(0.255 + 0.05 * n, 0.008), crown = foot + vec2(lean, tall);
    float u = clamp((y - foot.y) / tall, 0.0, 1.0);
    float trunk = under(abs(x - foot.x - lean * u * u) - 0.0028 * (1.3 - 0.5 * u)) * step(foot.y, y) * step(y, crown.y);
    lay(c, lit(vec3(0.32, 0.25, 0.18) * (0.8 + 0.3 * step(0.5, fract(u * 34.0))), 0.4), trunk);
    for (int j = 0; j < 7; j++) {
      float th = float(j) / 7.0 * 6.2832 + n * 0.7 + 0.14 * here * sin(inTime(0.7 + 1.5 * uFall.z) + float(j)), long_ = 0.055 + 0.012 * hash(vec2(float(j), n));
      vec2 r = vec2(x, y) - crown, dir = vec2(cos(th), sin(th) * 0.3 + 0.12), way = normalize(dir);
      float along = dot(r, way) / long_, side = dot(r, vec2(-way.y, way.x)) + along * along * long_ * 0.9;
      float frond = under(abs(side) - 0.009 * sin(3.1416 * clamp(along, 0.0, 1.0)) * (0.75 + 0.25 * sin(along * 60.0))) * step(0.0, along) * step(along, 1.0);
      lay(c, lit(vec3(0.08, 0.2, 0.07) * (0.85 + 0.3 * hash(vec2(float(j), 3.0))), 0.2 + 0.6 * smoothstep(-0.5, 1.0, dir.x * toSun + dir.y)), frond);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (uLand.w > 0.5) break;
    float n = float(i), at = 0.262 + 0.043 * n, tall = (0.125 - 0.03 * n) * uLand.y, tall_ = max(tall, 0.001);
    // A birch gives more than a spruce, and its leaves flutter.
    float up = clamp((y - 0.008) / tall_, 0.0, 1.3);
    vec2 s = vec2(x - at - 0.004 * sin(y * 40.0 + n * 2.0) - tall * 0.1 * bent(cape + at * K, 0.3 + 0.4 * n) * up * up, y - 0.008);
    if (abs(s.x) > 0.05 || s.y < 0.0 || s.y > tall * 1.3) continue;
    float u = s.y / tall_, thick = 0.0022 * (1.3 - u);
    // The crown is an egg, fuller below than above, made of masses of leaves that hang from the
    // boughs with sky between them. Its hem hangs in strands.
    vec2 crown = (s - vec2(0.0, tall * 0.72)) / vec2(0.03 - 0.005 * n, tall_ * 0.46);
    crown.x *= 1.0 + 0.3 * crown.y;
    float flutter = here * 0.5 * sin(inTime(2.6) + s.y * 60.0 + n);
    float mass = noise(s * 95.0 + n * 7.0 + flutter * 0.4), lace = noise(s * 260.0 + flutter), strand = abs(sin(s.x * 520.0 + 2.0 * sin(s.x * 170.0 + n)));
    float out_ = length(vec2(crown.x, crown.y / (1.0 + 0.16 * strand * step(crown.y, 0.0)))) + 0.45 * (mass - 0.5) + 0.22 * (lace - 0.5);
    // Leaves let the light through: against the sun the whole crown glows, yellower than it is.
    float through = behind * (1.0 - 0.6 * high) * smoothstep(0.0, 6.0, a);
    // Bare, the crown is fine hanging twigs, brown with a hint of purple, thickest along the boughs
    // and white with rime in the cold.
    float hang = noise(vec2(s.x * 420.0 + flutter * 2.0, s.y * 70.0));
    float twigs = (1.0 - smoothstep(0.4, 1.05, out_)) * (0.25 + 0.6 * smoothstep(0.25, 0.7, hang)) * (0.6 + 0.8 * mass);
    lay(c, mix(lit(vec3(0.27, 0.18, 0.17), 0.3 + 0.5 * through), shade_, 0.4 * uYear.x * smoothstep(0.45, 0.8, hang)), twigs * uYear.z);
    // Boughs go up from the stem at a steep angle, and arch over toward their ends.
    float bough = 0.0;
    for (int j = 0; j < 5; j++) {
      float m = float(j), sd = mod(m + n, 2.0) * 2.0 - 1.0, long_ = tall_ * (0.24 - 0.028 * m);
      vec2 r = vec2(s.x * sd, s.y - tall * (0.34 + 0.115 * m));
      float along = clamp(r.x / long_, 0.0, 1.0);
      bough = max(bough, under(abs(r.y - long_ * (2.0 * along - along * along)) - 0.002 * (1.0 - 0.7 * along)) * step(0.0, r.x) * step(r.x, long_) * (1.0 - 0.4 * along));
    }
    lay(c, lit(vec3(0.3, 0.24, 0.23), 0.35), bough * (0.5 + 0.5 * uYear.z));
    // White bark with black marks across it, dark and rough at the foot, rounder in the light.
    float mark = step(0.74, hash(vec2(floor(s.y * 460.0), n + 4.0))) * step(s.x * sign(hash(vec2(floor(s.y * 460.0), n + 7.0)) - 0.5), thick * 0.4);
    vec3 bark = mix(vec3(0.84, 0.82, 0.78), vec3(0.08, 0.07, 0.07), max(mark * 0.85, 1.0 - smoothstep(0.03, 0.15, u)));
    lay(c, lit(bark, 0.12 + 0.75 * smoothstep(0.3 - 1.3 * abs(side), 1.0, s.x / thick * toSun)), under(abs(s.x) - thick) * step(u, 1.0));
    // There is more sky between the masses out toward the edge, and more and more of it as the leaves fall.
    float gap = 0.1 + 0.25 * crown.x * crown.x + 0.06 * out_ * out_ + uYear.z;
    float full = (1.0 - smoothstep(0.9, 0.98, out_)) * smoothstep(gap - 0.04, gap + 0.04, mass + 0.4 * (lace - 0.5));
    // A mass of leaves is light on top and dark under, and so is the crown as a whole.
    float body = 0.45 + 0.7 * mass + 0.2 * crown.y + 0.35 * (lace - 0.5);
    lay(c, lit(mix(leaf, leaf * vec3(1.25, 1.15, 0.55), 0.6 * through) * body, max(0.15 + 0.8 * smoothstep(-0.8, 0.9, crown.x * toSun + crown.y * 0.5) * (1.0 - 0.5 * behind), through * (0.4 + 0.9 * mass))), full);
  }
  // Snow on the ground is in shade at the foot of the bank and catches the light on its top.
  // The bank faces the eye and not the sun: its top catches the light, the rest only when the sun is high or well round to the side.
  float crest = smoothstep(0.55, 1.0, y / max(bank, 0.001));
  vec3 earth = mix(lit(mix(vec3(0.1, 0.15, 0.06), leaf * 0.6, 0.45) * (0.7 + 0.6 * rag) * (0.82 + 0.36 * one(x * 29.0 + 4.0)), 0.12 + 0.3 * max(high, abs(side)) + 0.4 * crest), mix(shade_, white, 0.1 + 0.25 * max(high, abs(side)) + 0.55 * crest), uYear.x);
  // Where there is no land there is no shoreline either.
  lay(c, earth, under(y - bank) * smoothstep(-0.0015, 0.0, bank));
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
    // In winter a boulder is a mound of snow, and nothing of it is wet.
    rock = mix(rock * mix(0.55, 1.0, max(smoothstep(0.0, 0.0025, y), uYear.x)), mix(shade_, white, 0.15 + 0.7 * face), uYear.x * smoothstep(-0.25, 0.1, k.y));
    lay(c, rock, under(lump * r * 0.6));
  }
  return c;
}`;

/** The headland one stands on. Its tip points south, so the lake lies open that way, and the land
 *  is behind one, to the north: ground from one's feet to a spruce forest, pines on the way there
 *  and out along both shores, and due north a gap in the forest where an inlet runs in, so the
 *  midnight sun and the low northern sky are seen through it. Returns light and cover. */
const HOME = `// How far round from north a way is, in turns: -0.5 to 0.5, with east above 0.
float northOf(float t) { return fract(t + 0.5) - 0.5; }
// Foliage grows in tufts: a spray of needles, a bunch of leaves. The tuft nearest to a place, of two
// sets that lie in between one another, each tuft a little off its spot: xy is the way from the
// tuft's middle to the place, z how far out in the tuft that is, 1 at its edge and over between
// tufts, and w a number of the tuft's own.
vec4 tuftAt(vec2 q) {
  vec2 i1 = floor(q), i2 = floor(q + 0.5);
  vec4 r1 = texelFetch(uHash, ivec2(i1) & 255, 0), r2 = texelFetch(uHash, (ivec2(i2) + 97) & 255, 0);
  vec2 v1 = q - i1 - 0.5 - (r1.xy - 0.5) * 0.5, v2 = q - i2 - (r2.xy - 0.5) * 0.5;
  bool first = dot(v1, v1) < dot(v2, v2);
  vec2 v = first ? v1 : v2;
  return vec4(v, length(v) / 0.44, first ? r1.z : r2.z);
}
// How high in the picture the headland's ground reaches, u turns from north and X picture heights
// along the horizon from it. To the north it goes to the horizon. Out along the shores the
// waterline comes nearer, until at last the lake is at one's feet.
float groundAt(float u, float X) {
  float out_ = smoothstep(0.095, 0.21, u);
  return (SHORE + 0.004 + 0.004 * one(X * 5.0 + 2.0)) * (1.0 - pow(out_, 1.5)) - out_ * (1.0 - out_) * 4.0 * (0.012 * one(X * 11.0) + 0.04 * one(X * 5.3 + 5.0) + 0.07 * one(X * 2.2 + 1.0));
}
//<front
// A tuft of pine needles is a spray: needles that stand out from the end of a shoot, the longest
// of them upward. Of a tuft from tuftAt, seen from a pine that is fine_ large enough for its needles
// to be told apart: x is how far out in the spray a place is, 1 where its needles end, y how light
// the spray is there, on its top and on the side the sun is on, z how much it is between two sprays,
// and w how dark or light the spray and the needle are in themselves.
vec4 pineSpray(vec4 tf, float toSun, float fine_) {
  float needle = 0.5 + 0.5 * cos(atan(tf.y, tf.x + 1e-5) * 11.0 + tf.w * 40.0);
  float z = tf.z * (1.0 + fine_ * (0.6 * (1.0 - needle * needle) - 0.55 * tf.y)), gap = smoothstep(0.5, 1.1, z);
  return vec4(z, clamp(0.5 + tf.y * 1.4 + tf.x * toSun, 0.0, 1.0), gap, (0.82 + 0.24 * tf.w) * (1.0 - 0.3 * gap) * (1.0 - 0.3 * fine_ * (1.0 - needle) * tf.z));
}
// A pine that stands at a place along the horizon, with its foot at a height in the picture. The
// stem is bare most of the way up: grey bark in plates at the foot, thin and red higher up, wider
// where the roots go out, with a dead stub or two left of the boughs it has shed. The crown is open:
// a few crooked red limbs that go out and up, each ending in a flat pad of needle sprays, some pads
// behind the stem and some in front of it, with the sky seen between and through them.
void pine(inout vec4 c, float X, float y, float at, float foot, float tall, float h, float g2, float toSun, float rag, vec3 shade_) {
  float t = (y - foot) / tall;
  if (t < -0.05 || t > 1.08) return;
  // No pine is quite straight, and its top sways.
  // The wind is asked once for the tree and once more for its boughs, which do not all go with the stem.
  float bend = bent(at - uLook, h), bough = bent(at - uLook + 0.37, g2);
  float tt = max(t, 0.0), off = X - at - tall * (0.06 * (g2 - 0.5) * sin(tt * 2.6 + h * 6.0) + 0.034 * bend * tt * tt);
  if (abs(off) > tall * 0.36) return;
  // The stem widens where it goes into the ground, and its roots go out over the rock: a few
  // ridges that reach further down and out than the hollows between them. In the crown it gives
  // its wood to the limbs and is soon thin.
  float base = tall * 0.017, rootward = exp(-tt * 42.0), halfw = base * (1.0 - 0.5 * tt) * (1.0 - 0.8 * smoothstep(0.64, 0.95, tt)) * (1.0 + 1.0 * rootward * rootward + 0.35 * rootward), nx = off / halfw;
  // One sees the foot from above, so its near side is lowest in the picture, and the roots at the sides end in points on the ground.
  float ridge = 0.5 + 0.5 * cos(nx * 5.0 + h * 6.0 + 1.5 * sin(nx * 2.0 + g2 * 5.0)), toe = base * 1.1 * sqrt(max(0.0, 1.0 - nx * nx)) * (0.7 + 0.3 * ridge);
  // What stands on the ground darkens it close by.
  if (t < 0.06) lay(c, vec3(0.0), 0.5 * exp(-(off * off / (base * base * 22.0) + (y - foot) * (y - foot) / (base * base * 2.5))));
  float high = smoothstep(8.0, 40.0, a), stemOn = 0.0;
  if (abs(nx) < 1.3 && t < 0.95) {
    // Bark in long plates with dark furrows between them near the ground, and thin, red and flaking higher up.
    float yy = y / tall, plate = noise(vec2(nx * 2.6 + h * 7.0, yy * 16.0)), furrow = smoothstep(0.0, 0.16, abs(noise(vec2(nx * 3.4 + h * 3.0, yy * 11.0)) - 0.5));
    float flake = noise(vec2(nx * 2.0 + h * 3.0, yy * 150.0)), grainy = noise(vec2(nx * 9.0, yy * 60.0));
    vec3 old = vec3(0.3, 0.25, 0.23) * (0.7 + 0.5 * plate) * (0.45 + 0.55 * furrow) * (0.85 + 0.3 * grainy);
    // The thin bark comes off in papery flakes, and where one has gone it is pale.
    vec3 young = mix(vec3(0.6, 0.31, 0.15), vec3(0.74, 0.47, 0.25), smoothstep(0.45, 0.7, flake)) * (0.85 + 0.25 * grainy);
    young = mix(young, vec3(0.8, 0.6, 0.4), 0.4 * smoothstep(0.55, 0.8, plate));
    vec3 bark = mix(young, old, 1.0 - smoothstep(0.2, 0.52, t + (plate - 0.5) * 0.12));
    // Between the roots it is dark, and moss grows up the foot.
    bark *= 1.0 - 0.45 * (1.0 - ridge) * rootward;
    bark = mix(bark, vec3(0.1, 0.17, 0.06) * (0.7 + 0.6 * grainy), (1.0 - uYear.x) * smoothstep(0.03, -0.01, t + (plate - 0.5) * 0.04) * 0.55);
    // Round: darker toward both edges, and lit on the side the sun is on. With a low sun behind it,
    // both its edges catch the light.
    float round_ = sqrt(max(0.0, 1.0 - nx * nx * 0.92));
    vec3 stem = lit(bark * (0.4 + 0.6 * round_), 0.06 + 1.1 * smoothstep(-0.1, 1.0, nx * toSun) * round_ + 0.55 * (1.0 - abs(toSun)) * (1.0 - high) * smoothstep(0.45, 1.0, abs(nx)));
    // Driven snow sticks to one side of it, and lies heaped at its foot.
    float snowy = max(smoothstep(0.35, 0.9, nx * (h > 0.5 ? 1.0 : -1.0)) * smoothstep(0.3, 0.55, plate) * 0.8, smoothstep(0.03, 0.0, t + (plate - 0.5) * 0.03));
    stem = mix(stem, mix(shade_, white, 0.45), uYear.x * snowy);
    stemOn = under(abs(off) - halfw) * step(t, 0.93);
    lay(c, stem, stemOn * under(foot - toe - y));
  }
  if (t < 0.0) return;
  for (int j = 0; j < 2; j++) {
    float m = float(j), sd = fract(h * 9.0 + m * 0.5) > 0.5 ? 1.0 : -1.0, long_ = tall * (0.018 + 0.022 * fract(g2 * 7.0 + m));
    vec2 r = vec2(off * sd, y - foot - tall * (0.42 + 0.12 * m + 0.1 * fract(h * (5.0 + m))));
    float along = clamp(r.x / long_, 0.0, 1.0);
    lay(c, lit(vec3(0.2, 0.17, 0.16), 0.2), under(abs(r.y - r.x * 0.45) - tall * 0.003 * (1.0 - 0.8 * along)) * step(0.0, r.x) * step(r.x, long_));
  }
  if (t < 0.5) return;
  vec2 q = vec2(off, y - foot);
  // Needles stand in sprays, so the edge of the crown is made of them, with sky between. A spray
  // is lit on top and on the side the sun is on, and dark underneath. The pads behind the stem have
  // sprays of their own, smaller as they are further off, and move less than the near ones with the head.
  float lumpy = noise(q * (26.0 / tall) + h * 5.0), aside = uHead.x * tall * 0.012, cell = 0.007 + 0.007 * tall, fine_ = smoothstep(0.8, 2.0, cell * 0.15 / uPixel);
  float wisp = noise(q * (61.0 / tall) + h * 11.0);
  vec2 warp = vec2(lumpy - 0.5, 0.5 * sin(q.x * (13.0 / tall) + h * 20.0)) * 0.6;
  vec4 tf = tuftAt(q / cell + h * 9.0 + warp), near_ = pineSpray(tf, toSun, fine_);
  tf = tuftAt(vec2(q.x - aside, q.y) * (1.25 / cell) + h * 5.0 + 17.0 - warp);
  vec4 far_ = pineSpray(tf, toSun, fine_);
  // Against a low sun the needles at the edge of the crown catch its light.
  vec3 glow = key * vec3(1.0, 0.86, 0.55) * 0.3 * (1.0 - high) * (0.25 + 0.75 * (1.0 - abs(toSun)));
  for (int j = 0; j < 7; j++) {
    float m = float(j), a1 = hash(vec2(h * 91.0 + m, 3.0)), a2 = hash(vec2(g2 * 57.0 + m, 4.0)), sd = mod(m, 2.0) * 2.0 - 1.0, back = step(m, 2.5);
    // First the three pads behind the stem, close in to it, and then the four in front: of these
    // the lowest reach furthest out, and the top is one small pad.
    float lift = mix((m - 3.0) / 3.0, (m + 0.6) / 3.3, back), reach = tall * (0.03 + 0.17 * a1) * (1.0 - 0.8 * lift * lift) * (1.0 - 0.45 * back);
    // A pad rides on the end of its limb: it nods and swings in the wind, the outer ones the most.
    float out_ = reach / (tall * 0.2), nod = tall * 0.011 * mix(bend, bough, a1) * (0.35 + out_);
    vec2 pc = vec2(sd * reach, tall * (0.66 + 0.3 * lift + 0.03 * (a2 - 0.5)) - sd * nod * 0.7);
    vec2 rr = tall * vec2(0.085 + 0.065 * a2, 0.04 + 0.025 * a1) * (0.76 + 0.9 * lift * (1.0 - lift) + 0.12 * back) * vec2(1.0, 0.85 + 0.45 * lift);
    // The limb goes out from the stem and bends up to its pad, and it is crooked. It is round, lit from above.
    float xs = q.x * sd, along = clamp(xs / max(reach, 1e-4), 0.0, 1.0), th = tall * 0.0055 * (1.0 - 0.6 * along);
    float dy = q.y - mix(pc.y - reach * 0.6 - rr.y, pc.y - rr.y * 0.4, along * (2.0 - along)) - tall * 0.03 * sin(along * 7.0 + a2 * 30.0) * along * (1.0 - along);
    lay(c, lit(vec3(0.52, 0.29, 0.15) * (0.75 + 0.35 * clamp(dy / th, -1.0, 1.0)), 0.12 + 0.5 * smoothstep(0.0, 1.0, sd * toSun)), under(abs(dy) - th) * step(0.0, xs) * step(xs, reach));
    vec2 k = (q - pc - vec2(back * aside + nod * 0.8, 0.0)) / rr;
    // It tilts up toward its outer end, one more and one less.
    k.y -= sd * k.x * (a1 - 0.25) * 0.45;
    // Under a pad it is dark: on the stem, the limbs and the pads below it.
    c.rgb *= 1.0 - 0.38 * (1.0 - smoothstep(0.5, 1.5, length(k + vec2(0.0, 0.9))));
    vec4 sp = mix(near_, far_, back);
    // Flat underneath and heaped on top. A pad is made of whole sprays: where the middle of a
    // spray is in it, the spray is there, smaller the nearer the rim it stands, so the rim is
    // bristly and nothing floats free of it. Here and there the sky is seen through a pad.
    k.y *= k.y < 0.0 ? 1.45 : 1.0;
    // The outline is smooth and its own: heaps and hollows a few sprays wide, a hole to the sky here
    // and there. Only at the very rim do the sprays show, as needles that stand out of it.
    float d = length(k) - 1.0 + (lumpy - 0.5) * 0.5 + (wisp - 0.5) * 0.18 + 0.8 * smoothstep(0.64, 0.86, lumpy) * (1.0 - smoothstep(0.45, 0.8, length(k)));
    d += 0.34 * max(0.0, sp.x - 0.5) * smoothstep(-0.5, 0.0, d);
    // A pad is light on top and toward the sun, and dark underneath and in between its sprays.
    float topl = smoothstep(-0.6, 0.7, k.y + (lumpy - 0.5) * 0.6), rim = smoothstep(-0.3, 0.9, k.x * toSun);
    vec3 needle = mix(vec3(0.05, 0.105, 0.075), vec3(0.135, 0.215, 0.1), sp.y * (0.35 + 0.65 * topl)) * sp.w * (1.0 - 0.3 * back);
    vec3 pad = lit(needle * (0.32 + 0.78 * topl), 0.07 + (0.5 * topl * high + 0.9 * rim * (0.4 + 0.6 * topl)) * (0.3 + 1.0 * sp.y));
    pad += glow * smoothstep(-0.3, 0.0, d) * (0.5 + 0.5 * sp.y) * (0.35 + 0.65 * topl);
    // Snow lies on top of a pad, deepest in the middle of each spray, and the needles at the rim stand out of it.
    pad = mix(pad, mix(shade_, white, 0.25 + 0.5 * topl + 0.15 * (sp.y - 0.5)), uYear.x * smoothstep(0.0, 0.25, k.y + (lumpy - 0.5) * 0.5 - 0.2 * (sp.x - 0.6) - 0.05) * smoothstep(-0.02, -0.14, d) * 0.94);
    // The stem stands in front of the pads behind it.
    lay(c, pad, under(d * min(rr.x, rr.y) * 0.6) * (1.0 - 0.92 * back * stemOn * (1.0 - smoothstep(0.8, 0.9, t))));
  }
}
//front>
//<back
// A row of spruce tops, no two as tall: here and there one stands well over the rest, and here and
// there one is missing, so the sky shows down to the lower wood behind. A spruce is slim at its top
// and broad at its foot, and its boughs make steps in its outline. x: how tall it is here, y: a
// number of the tree's own, z: which side of its top this is, -1 to 1.
vec3 spires(float x, float s) {
  float i = floor(x), h = hash(vec2(i, s)), g = hash(vec2(i, s + 1.0));
  float dx = (fract(x) - 0.5 - (h - 0.5) * 0.3) / (0.3 + 0.2 * fract(g * 5.0)), r = max(0.0, 1.0 - abs(dx));
  float saw = fract(r * (5.0 + 3.0 * h) + g * 3.0), step_ = min(saw / 0.8, (1.0 - saw) / 0.2);
  float tall = (0.3 + 0.45 * h + 0.3 * step(0.8, g)) * step(0.1, fract(h * 7.0 + g * 3.0));
  return vec3(tall * r * (0.5 + 0.5 * r) * (1.0 + 0.1 * (step_ - 0.5) * smoothstep(0.0, 0.3, r)), g, clamp(dx, -1.0, 1.0));
}
//back>
// A row of spruces, one to a place cw wide. Only the three nearest can reach this pixel. Their feet
// are drop.x to drop.x + drop.y under the horizon, they are size.x to size.x + size.y tall, and they
// stand where u, in turns from north, is within the window. The one whose foot is lowest in the
// picture stands nearest and hides the others, and its shadow lies on the one behind it along its edge.
void spruces(inout vec4 c, float X, float y, float cw, float salt, vec2 drop, vec2 size, vec4 window, float trees, float toSun, float rag, vec3 shade_, vec3 air_, float haze) {
  float cell = floor(X / cw), best = -1.0, mine = -1.0, front = -1.0, by = -1.0, byDeep = 0.0;
  float facing = 0.0, tier = 0.0, kind = 0.0, longB = 1.0, stem_ = 0.0, deep_ = 0.0, tallB = 1.0, offB = 0.0, tB = 0.0, wideB = 0.001;
  // The wind is asked once for the row here, not once for each tree: that is far less to build.
  float bendS = bent(X - uLook, fract(salt * 0.37));
  for (int k = -1; k < 2; k++) {
    float nn = cell + float(k), h = hash(vec2(nn, salt)), g2 = hash(vec2(nn, salt + 1.0));
    float at = (nn + 0.5 + (h - 0.5) * 0.6) * cw, ua = abs(at) / ROUND;
    float there = smoothstep(window.x, window.y, ua) * (1.0 - smoothstep(window.z, window.w, ua));
    // Out on the open ground they are few.
    if (haze == 0.0 && there < 0.25 + 0.6 * hash(vec2(nn, salt + 2.0))) continue;
    float tall = (size.x + size.y * g2) * (haze == 0.0 ? 1.0 : there) * trees, deep_t = drop.x + drop.y * h;
    // At the ends of the row the spruces dwindle to nothing, and one of no height is not drawn.
    if (tall < 0.004) continue;
    float t = (y - SHORE + deep_t * (1.0 + uHead.y * HEAD_UP)) / tall;
    if (t < 0.0 || t > 1.0) continue;
    // A spruce bends from the foot in the wind, its top the most, and its boughs lift and sink at their ends.
    float off = X - at + asideOf(deep_t) - tall * 0.035 * bendS * (0.6 + 0.8 * h) * t * t, right = step(0.0, off), reach = abs(off) / tall;
    // Boughs in whorls that hang down and out, wider and further apart toward the ground. No two
    // boughs are as long, and those on one side are not level with those on the other. A bough
    // hangs steepest near the stem and levels out toward its end, it is not straight, and the sprays
    // that hang from it end in points, one beside another. Each bough is widest where its sprays
    // hang lowest, and the one over it is cut in above it.
    float whorl = t * sqrt(t) * (10.0 + 5.0 * h) + reach * (5.2 - 6.0 * reach) + right * (0.3 + 0.4 * h)
      + 0.2 * sin(reach * 33.0 + h * 40.0 + right * 2.0 + t * 7.0) + 0.3 * abs(fract(reach * 62.0 + h * 7.0) - 0.5)
      + 0.5 * reach * bendS * (right * 2.0 - 1.0) * (0.6 + 0.4 * sin(h * 30.0 + t * 9.0)), layer = fract(whorl);
    float long_ = 0.62 + 0.56 * hash(vec2(floor(whorl) + nn * 7.0, salt + right * 3.0));
    float wide = tall * (0.15 + 0.06 * h) * (1.0 - t) * (1.0 - 0.5 * sqrt(layer)) * long_ * mix(0.3, 1.0, smoothstep(0.03, 0.12, t)) + 0.001;
    float bole = t < 0.2 ? tall * 0.012 - abs(off) : -1.0, inside = max(wide - abs(off), bole);
    best = max(best, inside);
    if (inside > -edge) {
      if (deep_t > front) { front = deep_t; mine = inside; facing = smoothstep(-0.3, 0.9, off / wide * toSun); tier = layer; kind = h; stem_ = step(wide - abs(off), bole); deep_ = clamp(1.0 - abs(off) / wide, 0.0, 1.0); tallB = tall; offB = off; tB = t; wideB = wide; longB = long_; }
    } else if (inside > by) { by = inside; byDeep = deep_t; }
  }
  if (front < 0.0) return;
  // The needles hang in sprays from the boughs, longer than they are wide and in lines that go down
  // and out as the boughs do: each is light on top, where the sky and the sun reach it, and dark
  // underneath, and at the ends of the boughs the sprays stand out one by one.
  vec4 tf = tuftAt(vec2(offB / tallB * 110.0, (tB + abs(offB) / tallB * 0.45) * 48.0) + kind * 9.0);
  float ball = clamp(0.5 + tf.y * 1.5 + tf.x * toSun * 0.8, 0.0, 1.0), gap = smoothstep(0.55, 1.1, tf.z), tip = 1.0 - deep_;
  // A bough is in the shade of the one over it where it comes out from under it, and takes the light
  // where it hangs out lowest.
  float under_ = smoothstep(0.5, 1.0, tier), out_ = 1.0 - smoothstep(0.0, 0.6, tier);
  float lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  // Dark in under the boughs and near the stem, lighter at the tips and on the side the sun is on.
  vec3 needle = mix(vec3(0.04, 0.085, 0.07), vec3(0.1, 0.17, 0.09), ball * (0.3 + 0.7 * tip) * (1.0 - 0.6 * under_)) * (0.8 + 0.4 * kind) * (0.86 + 0.28 * tf.w);
  // A low sun is warm on the side it reaches.
  needle = mix(needle, needle * vec3(1.55, 1.2, 0.7), lowSun * facing * (0.4 + 0.6 * ball));
  vec3 bough = lit(needle * (1.0 - 0.55 * under_) * (0.7 + 0.3 * tip) * (1.0 - 0.25 * gap), 0.07 + (0.75 * facing * (0.35 + 0.65 * out_) + 0.3 * smoothstep(10.0, 40.0, a) * out_) * (0.35 + 0.9 * ball));
  // Against a low sun the sprays at the edge catch its light.
  bough += key * vec3(1.0, 0.84, 0.52) * 0.22 * lowSun * (1.0 - abs(toSun)) * smoothstep(0.7, 1.0, tip) * ball * (1.0 - gap);
  bough = mix(bough, lit(vec3(0.2, 0.15, 0.12), 0.15), stem_);
  // Snow lies along the top of every bough. The sprays hang dark under it, and it is dark in under the bough above.
  float snowy = smoothstep(0.06, 0.2, tier + 0.12 * (tf.w - 0.5)) * (1.0 - smoothstep(0.55, 0.85, tier + 0.2 * (tf.w - 0.5))) * (0.55 + 0.45 * tip) * smoothstep(0.45, 0.95, longB);
  bough = mix(bough, mix(shade_, white, 0.25 + 0.5 * facing + 0.2 * ball), uYear.x * (1.0 - stem_) * snowy * (1.0 - 0.6 * gap) * 0.92);
  // In behind the nearest one it is dark: there the one behind shows, in its shadow.
  vec3 dim = mix(lit(vec3(0.03, 0.06, 0.05) * (0.8 + 0.4 * kind), 0.05), shade_ * 0.42, uYear.x * 0.5);
  // The edge is made of sprays, not cut straight. They are bitten out of the outer half of a bough
  // only, so nothing comes loose of the tree.
  float bite = max(0.0, tf.z - 0.45) * min(tallB * 0.014, wideB * 0.35) * (1.0 - stem_) * smoothstep(0.0, 0.1, 1.0 - tB);
  float on = under(bite - mine), all_ = max(on, under(bite - best));
  vec3 ink = mix(dim, bough, on / max(all_, 1e-3));
  if (byDeep > front) ink = mix(ink, dim, smoothstep(-tallB * 0.035, -edge, by));
  // The further off one stands in its row, the more air there is in front of it.
  lay(c, mix(ink, air_, haze + 0.08 * (1.0 - clamp((front - drop.x) / max(drop.y, 1e-4), 0.0, 1.0))), all_);
}
//<front
// Birches at the forest's edge: thin white stems with dark marks, and a light crown that is green,
// yellow in autumn and bare twigs in winter.
void birches(inout vec4 c, float X, float y, float trees, float toSun, vec3 shade_, vec3 air_) {
  float cw = 0.16, cell = floor(X / cw);
  for (int k = -1; k < 2; k++) {
    float nn = cell + float(k), h = hash(vec2(nn, 91.0)), g2 = hash(vec2(nn, 92.0));
    float at = (nn + 0.5 + (h - 0.5) * 0.7) * cw, ua = abs(at) / ROUND;
    if (smoothstep(0.04, 0.06, ua) * (1.0 - smoothstep(0.1, 0.15, ua)) * trees < 0.35 + 0.6 * g2) continue;
    float tall = (0.24 + 0.16 * h) * trees, deep_t = 0.022 + 0.02 * g2, t = (y - SHORE + deep_t * (1.0 + uHead.y * HEAD_UP)) / tall;
    if (t < 0.0 || t > 1.05) continue;
    float off = X - at + asideOf(deep_t) - tall * 0.07 * (g2 - 0.5) * sin(t * 3.0 + h * 5.0) - tall * 0.06 * bent(at - uLook, h) * t * t;
    if (abs(off) > tall * 0.3) continue;
    // The leaves hang in small bunches, each longer than it is wide and narrower toward its end,
    // and the bunches gather in clumps on the boughs, with sky between the clumps. A clump is there
    // whole or not at all, and so is a bunch, by where its middle is: the edge of a clump is made of
    // bunches, and none of them hangs loose in the air.
    vec2 o = vec2(off / tall, t), q = o * vec2(62.0, 27.0) + h * 9.0, wC = vec2(0.13 + 0.05 * g2, 0.36);
    vec4 big = tuftAt(o * vec2(13.0, 7.5) + vec2(h, g2) * 9.0);
    // Birch leaves are never still: each clump's bunches shiver in what wind there is.
    q.x += 0.3 * sin(inTime(2.2 + 2.0 * big.w) + big.w * 30.0) * min(1.0, uFall.z * 3.0);
    vec4 tf = tuftAt(q);
    // The crown is an oval that is widest low down. k2 is the place in it, and kc the place of the clump's middle.
    vec2 k2 = vec2(o.x, t - 0.64) / wC, kc = k2 - big.xy / (vec2(13.0, 7.5) * wC);
    k2.x /= 1.0 - 0.22 * k2.y;
    // From the clump's middle to the bunch's. The clumps are large and close in the middle of the
    // crown, and smaller and apart toward its edge.
    vec2 v = big.xy - tf.xy * vec2(13.0 / 62.0, 7.5 / 27.0);
    // A clump has a soft outline of its own, smaller toward the edge of the crown, and the bunches
    // only notch its rim, so no leaf is cut square and none hangs loose.
    float in_ = length(k2), far_ = max(big.z - mix(1.2, 0.7, smoothstep(0.25, 0.95, in_)) - 0.25 * fract(big.w * 11.0), (in_ - 0.95) * 1.5);
    far_ += 0.4 * max(0.0, tf.z - 0.5) * smoothstep(-0.45, 0.0, far_);
    float bunch = step(fract(big.w * 3.0), 0.86) * under(far_ * tall * 0.06);
    float ball = clamp(0.5 + tf.y * 1.4 + tf.x * toSun, 0.0, 1.0), topl = clamp(0.5 + v.y * 1.7 + v.x * toSun * 0.9, 0.0, 1.0);
    // Leaves let the light through: with the sun behind it the crown glows, yellower than it is.
    float through = (1.0 - abs(toSun)) * smoothstep(0.0, 6.0, a) * (1.0 - smoothstep(20.0, 45.0, a));
    // A clump is light on top and on the sun's side and dark underneath, and so is each bunch in it.
    vec3 green = mix(mix(leaf, vec3(0.34, 0.5, 0.16), uYear.w * 0.6), vec3(0.85, 0.62, 0.12), uYear.y) * (0.8 + 0.35 * big.w) * (0.85 + 0.3 * tf.w) * (0.3 + 0.6 * topl + 0.35 * ball);
    green = mix(green, green * vec3(1.3, 1.18, 0.55), 0.55 * through);
    float lightly = 0.1 + (0.6 * smoothstep(-0.6, 0.8, k2.y) * smoothstep(4.0, 35.0, a) + 0.4 * smoothstep(0.0, 1.0, k2.x * toSun) * smoothstep(0.0, 12.0, a)) * (0.3 + 0.5 * ball + 0.6 * topl) + through * (0.35 + 0.5 * tf.w);
    // The boughs show between the clumps. In winter only they are left, and the thin twigs that hang from them.
    float limb = (1.0 - smoothstep(0.02, 0.05 + 0.04 * (1.0 - length(k2)), abs(fract((t - abs(o.x) * (1.6 + h)) * 7.0 + step(0.0, off) * 0.4 + h) - 0.5))) * (1.0 - smoothstep(0.5, 0.7, length(k2))) * step(0.3, t);
    float twig = 0.45 * (1.0 - smoothstep(0.08, 0.3, abs(fract(q.x * 0.9 + tf.w * 5.0 + 0.2 * sin(q.y * 0.8 + tf.w * 9.0)) - 0.5))) * step(in_, 0.9) * step(far_, 0.06);
    float leaves = bunch * (1.0 - uYear.z);
    lay(c, mix(mix(lit(vec3(0.2, 0.15, 0.14), 0.2), lit(green, lightly), leaves), air_, 0.1), max(leaves, max(0.85 * limb, twig * uYear.z)));
    // The stem goes up through the crown, white where no bunch hangs in front of it.
    float halfw = tall * 0.011 * (1.0 - 0.75 * t) + 0.0008, nx = off / halfw;
    float mark = step(0.72, noise(vec2(nx * 1.5 + h * 9.0, t * 55.0))) + (1.0 - smoothstep(0.0, 0.12, t));
    vec3 stem = lit(mix(vec3(0.86, 0.85, 0.8), vec3(0.1, 0.09, 0.08), min(mark, 1.0)) * (0.55 + 0.45 * sqrt(max(0.0, 1.0 - nx * nx))), 0.15 + 0.8 * smoothstep(-0.2, 1.0, nx * toSun));
    lay(c, mix(stem, air_, 0.1), under(abs(off) - halfw) * step(t, 0.9) * (1.0 - 0.92 * leaves * step(0.45, fract(big.w * 7.0))));
  }
}
//front>
vec4 home(vec2 p) {
  float n = northOf(turnAt(p.x)), u = abs(n), X = n * ROUND, y = p.y, up = y - SHORE, inl = max(0.0, -up);
  // As the head moves, the ground slides under the eye, most at one's feet, and what stands on it
  // goes with the ground at its foot. Xs and ys are where the pixel is in the picture, which is what a
  // tree is drawn by, moved as a whole. X, y and the rest are the place on the ground seen there.
  float Xs = X, ys = y, e_ = uHead.y * HEAD_UP;
  if (up < 0.0) {
    inl /= 1.0 + e_;
    X += asideOf(inl); n = X / ROUND; u = abs(n); y = SHORE - inl; up = -inl;
  }
  float px = p.x + (X - Xs) / uWide;
  vec4 c = vec4(0.0);
  edge = uPixel * 0.9;
  float trees = uLand.y * (1.0 - uLand.w);
  // The forest stands thick on both sides of the gap and thins out along the shores.
  float dense = smoothstep(0.028, 0.045, u) * (1.0 - smoothstep(0.1, 0.15, u)) * trees;
  float toSun = clamp((sun.x - p.x) * uWide * 3.0, -1.0, 1.0);
  vec3 shade_ = mix(white, top * 1.15, 0.55), air_ = mix(low, top, 0.35);
  float rag = noise(vec2(X * 190.0, y * 300.0));
  float lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  //<back
  // The forest behind: two rows of spruce tops, the one behind lower and paler with the air in
  // front of it. Each tree is of its own tone, lighter on the side the sun is on and darker down
  // between the trees. The wood ends where the headland's ground leaves the horizon.
  float thick = dense * (1.0 - smoothstep(0.088, 0.104, u));
  if (thick > 0.0 && up > -0.012) {
    vec3 s1 = spires(X * 38.0, 71.0), s2 = spires(X * 61.0 + 0.4, 73.0), s3 = spires(X * 21.0 + 0.4, 77.0), s4 = spires(X * 33.0, 79.0);
    if (0.8 * s2.x > s1.x) s1 = vec3(0.8 * s2.x, s2.yz);
    if (0.75 * s4.x > s3.x) s3 = vec3(0.75 * s4.x, s4.yz);
    float top1 = thick * (0.035 + 0.03 * one(X * 3.0) + 0.11 * s1.x), top3 = thick * (0.04 + 0.05 * one(X * 2.3 + 7.0) + 0.19 * s3.x);
    float in1 = clamp((top1 - up) / 0.05, 0.0, 1.0), in3 = clamp((top3 - up) / 0.08, 0.0, 1.0);
    vec3 wall = vec3(0.05, 0.1, 0.08), frost = mix(shade_, white, 0.25);
    vec3 w1 = lit(mix(wall * (0.8 + 0.4 * s1.y), frost, uYear.x * (0.3 + 0.3 * s1.y) * (1.0 - 0.5 * in1)) * (1.0 - 0.25 * in1), 0.12 + 0.5 * lowSun * smoothstep(-0.2, 0.8, s1.z * toSun) * (1.0 - in1));
    lay(c, mix(w1, air_, 0.5), under(up - top1));
    vec3 w3 = lit(mix(wall * (0.62 + 0.4 * s3.y), frost, uYear.x * (0.3 + 0.35 * s3.y) * (1.0 - 0.5 * in3)) * (1.0 - 0.35 * in3), 0.1 + 0.6 * lowSun * smoothstep(-0.2, 0.8, s3.z * toSun) * (1.0 - in3));
    lay(c, mix(w3, air_, 0.32), under(up - top3));
  }
  // Over the horizon there is no ground, and none of it is worked out there.
  if (up < 0.03) {
  // The ground, with the inlet cut into it. In the gap the ground stops short of the horizon, so
  // the lake beyond shows as a strip there, and the inlet runs out into it.
  float gy = groundAt(u, X) - (1.0 - smoothstep(0.022, 0.04, u)) * 0.011 * (0.7 + 0.6 * one(X * 9.0 + 4.0));
  // The waterline is uneven, the more so the nearer it is.
  gy += (0.001 + 0.045 * (SHORE - gy)) * (noise(vec2(X * 0.6 / (SHORE - gy + 0.02), 3.0)) - 0.5) * smoothstep(0.08, 0.11, u);
  // Its two shores run straight away from one, so in the picture they meet toward the horizon, and
  // its near end is round. The shores are uneven, in large and in small.
  float jag = noise(vec2(X * 9.0 / (inl + 0.03), inl * 160.0)) - 0.5;
  float wIn = (0.015 + 0.4 * inl) * sqrt(clamp((0.115 - inl) / 0.03, 0.0, 1.0)) * (0.9 + 0.2 * one(y * 70.0 + step(0.0, n) * 7.0) + 0.22 * jag);
  float inlet = under((u - wIn) * ROUND) * step(1e-4, wIn);
  // Where it is warm all year this shore is not drawn: its forest is one of spruce and pine.
  float land = under(y - gy) * (1.0 - inlet) * (1.0 - uLand.w);
  // The banks stand a little over the water and are dark in it.
  if (inlet > 0.0 && uLand.w < 0.5) lay(c, lit(vec3(0.05, 0.06, 0.05), 0.1), 0.6 * inlet * (1.0 - smoothstep(0.0, 0.004 + 0.07 * inl, (wIn - u) * ROUND)) * step(y, gy) * (1.0 - uLand.x));
  if (land > 0.0) {
    // Rock that the ice wore smooth, with moss, heather and blueberry in its hollows, seen along the ground.
    float far_ = 1.0 / (inl + 0.045);
    vec2 g = onLayer(px, far_);
    float patch_ = noise(g * 1.3) * 0.6 + noise(g * 4.1 + 3.0) * 0.4, fine_ = noise(g * 23.0), grain = noise(g * 70.0);
    // It is uneven: what leans toward a low sun is lit, and what leans away is in shade.
    vec2 toward = vec2(sin(uLook / ROUND * TAU + (sun.x - 0.5) * uWide / ROUND * TAU), cos(uLook / ROUND * TAU + (sun.x - 0.5) * uWide / ROUND * TAU));
    float lean = (noise(g * 5.0 + toward * 0.09) - noise(g * 5.0 - toward * 0.09)) * 2.2 + (noise(g * 17.0 + toward * 0.03) - noise(g * 17.0 - toward * 0.03)) * 1.1;
    // Along the water the rock is bare, and wet and dark at the very edge.
    float brink = max(1.0 - smoothstep(0.0, 0.03 + 0.5 * (SHORE - gy), gy - y), (1.0 - smoothstep(0.0, 0.004 + 0.1 * inl, (u - wIn) * ROUND)) * step(1e-4, wIn)) * step(0.001, max(SHORE - gy, wIn));
    float rock = max(smoothstep(0.4, 0.62, patch_), brink * (0.55 + 0.45 * fine_));
    // In autumn the blueberry turns red.
    vec3 green = mix(mix(vec3(0.08, 0.14, 0.05), leaf * 0.5, 0.35), vec3(0.3, 0.1, 0.04), uYear.y * 0.6 * smoothstep(0.35, 0.65, fine_)) * (0.55 + 0.7 * fine_) * (0.7 + 0.6 * grain);
    // Lichen makes the rock pale in patches.
    vec3 stone = mix(vec3(0.3, 0.27, 0.26), vec3(0.47, 0.47, 0.42), smoothstep(0.5, 0.75, noise(g * 9.0 + 11.0))) * (0.75 + 0.35 * fine_) * (0.85 + 0.3 * grain);
    vec3 soil = mix(green, stone, rock) * (1.0 - 0.5 * smoothstep(0.8, 1.0, brink) * (1.0 - uYear.x));
    // Under the trees the light comes down between the crowns in patches, which move a little.
    float dapple = smoothstep(0.035, 0.07, u) * trees * (1.0 - veil) * smoothstep(1.0, 12.0, a) * (1.0 - hidden);
    float sunny = smoothstep(0.38, 0.62, noise(g * 2.6 + toward * 0.4 + 0.05 * vec2(sin(inTime(0.5)), cos(inTime(0.37)))));
    float direct = (0.3 + 0.45 * smoothstep(8.0, 40.0, a)) * (1.0 + lean * (0.5 + 1.3 * lowSun)) * mix(1.0, 0.45 + 1.15 * sunny, dapple);
    vec3 snow_ = mix(shade_, white, clamp(0.3 + 0.4 * smoothstep(0.3, 0.7, patch_) + lean * (0.35 + 0.5 * lowSun) + dapple * (sunny - 0.55) * 0.5, 0.0, 1.0));
    // When the lake is frozen and no snow has come, there is rime on the ground, most on what stands up.
    float rime = uLand.x * (0.25 + 0.5 * smoothstep(0.35, 0.7, fine_ * 0.6 + grain * 0.4 + lean * 0.3));
    vec3 ground = mix(lit(soil, max(direct, 0.0)), snow_, max(uYear.x, rime));
    // Under the forest's edge it is dark, and far off the air is in front of it.
    ground *= 1.0 - 0.45 * dense * (1.0 - smoothstep(0.0, 0.07, inl));
    lay(c, mix(ground, air_, 0.22 * (1.0 - smoothstep(0.0, 0.05, inl))), land);
  }
  // Where the lake meets the rock. The rock goes on down under the water and is seen through it a
  // little way out; small waves come in along it, one after another, and each leaves a line of
  // foam where it stops. Just over the water the rock is wet.
  if (u > 0.08 && uLand.w < 0.5 && uLand.x < 0.95) {
    float nr = SHORE - gy, band = 0.006 + 0.11 * nr, out_ = (y - gy) / band, along = X / (nr + 0.03);
    float open_ = 1.0 - uLand.x, wave = 0.35 + 0.65 * smoothstep(0.0, 0.5, uFall.z);
    if (out_ > 0.0 && out_ < 3.0) {
      float see = exp(-out_ * 2.2), bed = noise(vec2(along * 4.0, out_ * 3.0 + 9.0));
      lay(c, lit(vec3(0.13, 0.12, 0.09) * (0.6 + 0.8 * bed), 0.25 + 0.3 * smoothstep(8.0, 40.0, a)), 0.85 * see * open_);
      // Each wave is a bright line that moves in and fades, and it is not straight.
      float wob = noise(vec2(along * 2.5, steadily(25.0))) - 0.5, ph = out_ * 2.2 + uTime * (0.45 + 0.35 * wave) + wob * 1.6;
      float crest = pow(0.5 + 0.5 * sin(ph * TAU / 1.4), 10.0) * exp(-out_ * 1.1) * (0.5 + 0.5 * noise(vec2(along * 9.0, ph)));
      // Foam where the water stops, a line that comes and goes along the shore.
      float swash = 0.24 + 0.17 * sin(inTime(0.8) + along * 3.0 + wob * 4.0), foam = (1.0 - smoothstep(0.0, swash, out_)) * (0.45 + 0.55 * noise(vec2(along * 30.0, out_ * 9.0 - steadily(60.0))));
      lay(c, lit(vec3(0.82, 0.86, 0.88), 0.35 + 0.5 * smoothstep(0.0, 30.0, a)), clamp(0.75 * crest * wave + 0.85 * foam * (0.55 + 0.45 * wave), 0.0, 0.9) * open_);
    } else if (out_ <= 0.0 && out_ > -1.2 && c.a > 0.5) {
      c.rgb *= 1.0 - 0.42 * (1.0 - smoothstep(0.25, 1.1, -out_ + 0.25 * (noise(vec2(along * 6.0, 2.0)) - 0.5))) * open_ * (1.0 - uYear.x);
    }
  }
  // Stones along the waterline, larger the nearer they lie. Only the three nearest can reach this pixel.
  if (u > 0.08 && uLand.w < 0.5) {
    float cw = 0.04, cell = floor(X / cw);
    for (int k = -1; k < 2; k++) {
      float nn = cell + float(k), h = hash(vec2(nn, 41.0)), g2 = hash(vec2(nn, 42.0));
      float at = (nn + 0.5 + (h - 0.5) * 0.8) * cw, ua = abs(at) / ROUND, wy = groundAt(ua, at), nearness = SHORE - wy;
      if (nearness < 0.004 || h < 0.55) continue;
      vec2 rr = (0.003 + 0.05 * nearness) * (0.35 + 1.0 * g2 * g2) * vec2(1.3 + 0.8 * h, 1.0);
      vec2 k2 = vec2(X - at, y - wy - rr.y * (0.5 * h - 0.2)) / rr;
      // Round on top and flat where it sits.
      k2.y *= k2.y < 0.0 ? 1.8 : 1.0;
      float d = length(k2 + vec2(0.25 * (g2 - 0.5) * k2.y, 0.0)) - 1.0;
      if (d > 0.3) continue;
      float tex = noise(vec2(X, y) * (3.0 / rr.y) + h * 7.0);
      vec3 st = lit(vec3(0.33, 0.3, 0.29) * (0.75 + 0.4 * tex), 0.2 + 0.6 * smoothstep(-0.3, 0.9, k2.y) * smoothstep(4.0, 40.0, a) + 0.7 * lowSun * smoothstep(0.0, 1.0, k2.x * toSun + 0.3 * k2.y));
      // Wet and dark where it stands in the water, and with a cap of snow in winter.
      st *= 0.55 + 0.45 * smoothstep(-0.9, -0.3, k2.y);
      st = mix(st, mix(shade_, white, 0.25 + 0.6 * smoothstep(0.0, 0.8, k2.y)), max(uYear.x, 0.5 * uLand.x) * smoothstep(-0.2, 0.15, k2.y + (tex - 0.5) * 0.4));
      lay(c, st, under(d * rr.y));
    }
  }
  }
  // Spruces at the forest's edge, and nearer ones that stand out on the open ground in front of it.
  if (u < 0.17 && up < 0.9 && up > -0.1) {
    spruces(c, Xs, ys, 0.105, 51.0, vec2(0.006, 0.02), vec2(0.2, 0.22), vec4(0.03, 0.045, 0.09, 0.125), trees, toSun, rag, shade_, air_, 0.2);
  }
  //back>
  //<front
  // The birches and the nearer spruces are drawn with what stands in front, so that no one program is too much to build.
  if (u < 0.17 && up < 0.9 && up > -0.1) {
    if (up < 0.45 && up > -0.05) birches(c, Xs, ys, trees, toSun, shade_, air_);
    spruces(c, Xs, ys, 0.21, 55.0, vec2(0.03, 0.055), vec2(0.42, 0.4), vec4(0.045, 0.07, 0.1, 0.16), trees, toSun, rag, shade_, air_, 0.0);
  }
  //front>
  // Pines, far ones among the spruces first and then the near ones on the open ground, which are
  // far taller in the picture: the nearer one stands, the lower its foot is in the picture and the
  // larger it is. They stand apart, fewer of them the further out along the shore, and none in the gap.
  // A crown is wider than the place its pine has, so the five nearest of the near ones are looked at.
  //<front
  // The camp fire, which lights the two pines it burns between.
  vec3 ember = hearth();
  //front>
  for (int i = 0; i < 8; i++) {
    bool far_ = i < 3;
    // The far ones do not reach high in the picture.
    if (far_ && (up > 0.42 || up < -0.06)) continue;
    float cw = far_ ? 0.15 : 0.27, salt = far_ ? 81.0 : 61.0;
    float nn = floor(Xs / cw) + float(far_ ? i - 1 : i - 5), h = hash(vec2(nn, salt));
    float at = (nn + 0.5 + (h - 0.5) * 0.7) * cw, ua = abs(at) / ROUND;
    // The two the hammock hangs between stand where the camp is, straight and about as tall.
    bool camp_ = !far_ && (nn == 1.0 || nn == 2.0);
    if (camp_) { at = CAMP_X + CAMP_SPAN * (nn - 1.0); ua = at / ROUND; h = 0.42 + 0.2 * (nn - 1.0); }
    // A near one is no taller than its place allows, so most are known at once to be out of reach.
    // Only its shadow, when the sun is low, goes further over the ground.
    float out_ = smoothstep(0.095, 0.21, ua), most = (SHORE - 0.5 * max(0.0, SHORE * (1.0 - pow(out_, 1.5)) - 0.5 * out_ * (1.0 - out_))) * 6.5;
    if (!far_ && abs(Xs - at) > 0.36 * most + 0.13 && (lowSun < 0.01 || up > 0.0)) continue;
    float g2 = camp_ ? 0.47 + 0.06 * (nn - 1.0) : hash(vec2(nn, salt + 1.0)), g3 = hash(vec2(nn, salt + 2.0));
    float there = smoothstep(0.03, 0.05, ua) * (1.0 - smoothstep(far_ ? 0.1 : 0.12, far_ ? 0.16 : 0.2, ua)) * trees;
    if (camp_ ? trees < 0.5 : there < (far_ ? 0.45 + 0.5 * g3 : 0.2 + 0.6 * g3)) continue;
    float foot = far_ ? SHORE - 0.018 - 0.03 * g2 : camp_ ? SHORE - CAMP_DEEP : min(groundAt(ua, at) * (0.5 + 0.4 * g2), SHORE - 0.045);
    // No two are as tall, and the crowns of most are in the picture.
    float tall = (SHORE - foot) * (far_ ? 5.5 + 2.5 * h : 3.9 + 2.6 * h) * trees;
    //<back
    // Its shadow lies along the ground, straight away from the sun: in the picture that is along a
    // line from the place on the horizon under the sun, and it grows wider the nearer it comes.
    float deep = SHORE - foot, grow = inl / deep, reach = deep / max(1.0 - tall / max(tan(radians(max(a, 0.5))), 0.02) * 0.5, 0.02);
    if (!far_ && grow > 1.0 && inl < reach && c.a > 0.5) {
      float xs = northOf(turnAt(sun.x)) * ROUND, across = abs((X - xs) / grow - (at - xs)) / (tall * 0.017);
      // Only the nearest pines are looked at, so a shadow that goes far to the side fades out.
      c.rgb *= 1.0 - 0.5 * lowSun * (1.0 - smoothstep(0.75, 1.2, across)) * (1.0 - smoothstep(0.6, 1.0, inl / reach)) * (1.0 - smoothstep(1.3, 1.9, abs(X - at) / cw));
    }
    //back>
    //<front
    vec4 was = c;
    pine(c, Xs + asideOf(SHORE - foot), ys + e_ * (SHORE - foot), at, foot, tall, h, g2, toSun, rag, shade_);
    if (camp_) {
      // The fire lights the two it burns between: most low on the stem and on the side that faces
      // it, less up in the crown. m is the place in metres from the pine's foot.
      vec2 m = vec2(Xs + asideOf(CAMP_DEEP) - at, ys + e_ * CAMP_DEEP - foot) * 1.7 / CAMP_DEEP, away = afoot(at, CAMP_DEEP) - afoot(HEARTH_X, HEARTH_DEEP);
      vec3 d3 = abs(c.rgb - was.rgb);
      float drawn = max(was.a < 0.98 ? (c.a - was.a) / (1.0 - was.a) : 0.0, smoothstep(0.0, 0.004, d3.r + d3.g + d3.b));
      float facing = smoothstep(-1.1, 0.9, -m.x / 0.13 * sign(away.x));
      c.rgb += drawn * ember * vec3(0.42, 0.3, 0.22) * (0.06 + 0.94 * facing * facing) * 3.4 / (1.0 + dot(away, away) / 6.0 + (m.y - 0.4) * (m.y - 0.4) / 1.1);
    }
    //front>
  }
  //<front
  // Grass at one's feet, nearest of all and a little out of focus: broad blades, and finer ones of
  // which some carry a seed head on a thin straw. They sway, and stand dry and few through the snow
  // in winter.
  if (ys < 0.27 && uLand.w < 0.5) {
    edge = uPixel * 2.4;
    float thin = 1.0 - 0.55 * uYear.x, dry = max(uYear.x, max(uYear.y * 0.7, uLand.x * 0.6));
    // They stand at one's feet, so they move the most of all. Grass grows in tussocks, and the
    // blades of one lean out from its middle, the more the higher up.
    float Xf = Xs + asideOf(0.37), yf = ys + e_ * 0.37;
    Xf += 0.9 * sin(Xf * 9.0 + 1.0) * (yf + 0.01) * (yf + 0.01);
    for (int i = 0; i < 6; i++) {
      // Besides, the broad ones bend over to one side and the fine ones to the other, none further
      // than two places, so those of three places are all that can be here.
      bool fine_ = i > 2;
      float cw = fine_ ? 0.016 : 0.027, nn = floor(Xf / cw) + float(fine_ ? i - 3 : i - 2), h = hash(vec2(nn, fine_ ? 21.0 : 23.0)), g2 = hash(vec2(nn, fine_ ? 22.0 : 24.0));
      if (g2 < 0.12 + 0.5 * uYear.x) continue;
      float seed = fine_ && fract(h * 13.0) > 0.66 ? 1.0 : 0.0;
      float tall = (fine_ ? 0.06 + 0.08 * h : 0.1 + 0.12 * h) * thin * (1.0 + 0.3 * seed), s = (yf + 0.01) / tall;
      if (s > 1.0) continue;
      float at = (nn + 0.5 + (g2 - 0.5) * 0.7) * cw, lean = cw * (fine_ ? -1.0 : 1.0) * (0.1 + 1.45 * fract(h * 7.0) * (1.0 - 0.6 * seed) + 0.35 * bent(at * 3.0 - uLook, h));
      // A blade is narrow where it comes out of the ground, widest a little way up and ends in a point.
      float off = Xf - at - lean * s * s, halfw = (0.0026 + 0.003 * g2) * (0.45 + 0.55 * smoothstep(0.0, 0.3, s)) * (1.0 - s * s) + 0.0004;
      // The head is a soft spike at the top of the straw.
      float hs = clamp((s - 0.62) / 0.38, 0.0, 1.0), head = seed * smoothstep(0.6, 0.66, s);
      halfw = mix(halfw, 0.0007 + 0.0024 * hs * (1.0 - hs) * 4.0, seed);
      // No two are as green, some have gone yellow, and the tips dry first. A blade is folded
      // along its middle, so one half of it is in the light.
      vec3 green = mix(mix(vec3(0.1, 0.19, 0.06), leaf * 0.7, 0.4) * (0.8 + 0.4 * fract(h * 5.0)), vec3(0.42, 0.34, 0.18), max(dry, 0.55 * smoothstep(0.7, 1.0, fract(h * 3.0) + 0.3 * s)));
      green = mix(green, mix(vec3(0.33, 0.27, 0.17), vec3(0.5, 0.4, 0.22), dry), head);
      vec3 blade = lit(green * (0.55 + 0.6 * s) * (0.88 + 0.24 * clamp(off / halfw * toSun, -1.0, 1.0)), 0.12 + 0.5 * s * smoothstep(4.0, 35.0, a) + 0.8 * lowSun * s);
      // A blade stands whole or not at all, by where its own foot is: they thin out toward the end of
      // the headland, and none is cut off at the line where the ground behind it ends.
      lay(c, blade, under(abs(off) - halfw) * 0.95 * (1.0 - smoothstep(0.15, 0.19, abs(at) / ROUND)));
    }
    edge = uPixel * 0.9;
  }
  //front>
  // Out along the shores the headland's rock goes down under the water. It thins out there, and
  // does not end at a line where it is no longer drawn.
  return c * (1.0 - smoothstep(0.215, 0.28, abs(northOf(turnAt(p.x)))));
}`;

/** Reeds at the viewer's feet, in the right corner. */
const REEDS = `vec4 reeds(vec2 p) {
  vec4 c = vec4(0.0);
  // With the head up one looks down on them, and they stand lower in the picture.
  float far = (bed - p.x * uWide) / K, ry = p.y + uHead.y * HEAD_UP * 0.3;
  if (ry > 0.25 * K || far > 0.62 || far < -0.36 || uLand.y == 0.0) return c;
  vec3 straw = mix(mix(vec3(0.16, 0.24, 0.08), vec3(0.62, 0.44, 0.18), max(uYear.y, uYear.z)), vec3(0.7, 0.62, 0.52), uYear.x * 0.6);
  for (int i = 0; i < 3; i++) {
    float n = float(i), many = 46.0 - 9.0 * n;
    float x = far * many + n * 0.37, y = ry / K;
    for (int j = -1; j < 2; j++) {
      float cell = floor(x) + float(j), h = hash(vec2(cell, n + 11.0));
      float tall = (0.07 + 0.15 * h) * (1.0 - smoothstep(0.12, 0.6, cell / many + 0.16 * h)) * smoothstep(-0.36, -0.06, cell / many + 0.1 * h) * (0.72 + 0.14 * n) * uLand.y;
      float t = y / max(tall, 0.001);
      if (t > 1.0 || tall < 0.025) continue;
      // Each reed stands its own way in a calm. Wind lays them over, gust by gust, and sets them
      // swaying, and in a gale they shiver.
      float push = gustAt(bed - cell / many * K + n * 0.13);
      float lean = (h - 0.45) * 1.1 * (1.0 - 0.5 * min(1.0, push)) - uFall.w * push * 0.95
        + (smoothstep(0.0, 0.1, uFall.z) * (0.08 + 0.22 * push) * sin(inTime(0.8 + 1.2 * uFall.z) + cell * 0.35 + h * 3.0)
        + push * push * 0.1 * sin(inTime(9.0) + cell * 1.9)) * (1.0 - uYear.x * 0.6);
      lean = clamp(lean, -1.45, 1.45);
      float off = abs(x - cell - 0.5 - lean * t * t) / many;
      float head = step(0.62, h) * smoothstep(0.74, 0.78, t) * (1.0 - smoothstep(0.93, 0.97, t)) * 0.0022;
      float on = 1.0 - smoothstep(0.0, uPixel / K * 1.3, off - 0.0013 * (1.0 - t) - head);
      lay(c, lit(head > 0.0 ? vec3(0.16, 0.09, 0.05) : straw * (0.4 + 0.25 * n) * (1.0 + uYear.x), 0.3 + 0.2 * t), on);
    }
  }
  return c;
}`;

/** The birds in the air, which the day view works out and hands over: for each, where it is in the
 *  picture, how wide its wings are in picture heights and where they are in their beat, and then how it
 *  banks, what kind it is, how pale, and how much of it shows. */
const BIRDS = `uniform vec4 uBird[16], uWing[16];
uniform float uBirds;
// A bird is a pair of wings a few pixels wide: a line that bends with the wingbeat, thickest at the
// body. A goose has straight wings, a swift a sickle, a gull a kink at the wrist. Returns light and
// cover at a place in the picture.
vec4 flock(vec2 at) {
  vec4 c = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uBirds) break;
    vec4 b = uBird[i], w = uWing[i];
    vec2 q = vec2((at.x - b.x) * uWide, at.y - b.y);
    if (abs(q.x) > b.z || abs(q.y) > b.z) continue;
    float half_ = b.z * 0.5;
    q = vec2(q.x * w.x + q.y * w.y, q.y * w.x - q.x * w.y) / half_;
    float kind = floor(w.z), x = abs(q.x);
    float swift = step(0.5, kind) * step(kind, 1.5), gull = step(1.5, kind);
    float line = b.w * x * (0.35 + 0.3 * x) + (0.04 + 0.14 * gull) * sin(3.1416 * min(x, 1.0)) - (0.1 + 0.45 * swift + 0.14 * gull) * x * x;
    float thick = (0.1 - 0.03 * swift - 0.015 * gull) * pow(max(0.0, 1.0 - x), 0.7);
    // Smaller than a pixel it covers a part of the pixel, and so it fades with distance and does not flicker.
    float e = uPixel / half_ * 0.6, dy = q.y - line;
    float wings = clamp((min(dy + e, thick) - max(dy - e, -thick)) / (2.0 * e), 0.0, 1.0) * (1.0 - smoothstep(1.0 - e, 1.0 + e, x));
    float r = 0.13 - 0.03 * swift;
    float body = (1.0 - smoothstep(-e, e, length(q * vec2(1.0, 1.25)) - r)) * min(1.0, r / e);
    // The camera looks toward the sun, so every bird has the light behind it: black, or grey if it is a white gull.
    lay(c, mix(lit(vec3(0.05, 0.05, 0.06), 0.15), lit(vec3(0.36, 0.37, 0.4), 0.2), fract(w.z) * 2.0), max(wings, body) * w.w);
  }
  return c;
}
`;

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
  BASE = baseNow();
  cape = onScreen(CAPE) * uWide - asideOf(POINT_DEEP);
  // The reeds are at one's feet, and move the most.
  bed = onScreen(BED) * uWide - asideOf(0.3);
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
/** The sun's light in the air, where there is something in the air to show it. */
const RAYS = `// How much there is in the air for the light to show in, 0 to 1: fog, the mist of a still morning,
// falling snow or rain, and a little always. Only a low sun that is not behind the hills or a cover
// of cloud draws rays.
float murk() {
  float mist = smoothstep(-9.0, 0.0, a) * (1.0 - smoothstep(6.0, 18.0, a)) * (1.0 - smoothstep(uNoon - 150.0, uNoon + 30.0, uMinute)) * (1.0 - uYear.x);
  float low_ = smoothstep(-1.5, 1.5, a) * (1.0 - smoothstep(14.0, 30.0, a));
  return clamp(0.14 + 0.8 * uKind.w + 0.55 * mist + 0.5 * uFall.y + 0.3 * uFall.x, 0.0, 1.0) * low_ * (1.0 - 0.8 * veil);
}
// The air between the eye and the near point glows round a low sun, less where the point's trees
// stand between it and the sun: open_ is how much of the way to the sun is clear, m how much there
// is in the air.
vec3 shafts(vec3 c, float open_, float m) {
  float r = length((vAt - sun) * vec2(uWide, 1.0)), halo = exp(-r * 3.0);
  vec3 gold = mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.95, 0.84), smoothstep(0.0, 14.0, a));
  c *= 1.0 - 0.28 * m * halo * (1.0 - open_);
  return c + gold * m * halo * 0.32 * open_ * open_;
}
`;
const ALL = `// How much of the way from a place in the picture to the sun is clear of the near point. Light goes
// straight in the picture too, so the air in front of the point is in its shadow wherever the point
// lies between that place and the sun there. Only the part of the way that is as high as the point
// is looked at, a little differently for each pixel so that few readings do.
float openTo(vec2 p, float m) {
  // Toward the north it is the trees of the headland that stand in the way: all that is over the
  // horizon there, from where one looks to the sun.
  bool north = min(abs(fract(turnAt(p.x) + 0.5) - 0.5), abs(fract(turnAt(sun.x) + 0.5) - 0.5)) < 0.29;
  float lo = max(min(p.y, sun.y), north ? SHORE + 0.012 : BASE), hi = min(max(p.y, sun.y), north ? 1.0 : BASE + 0.31 * K), dy = sun.y - p.y;
  if (m < 0.01 || hi <= lo || abs(dy) < 1e-4) return 1.0;
  float t0 = (lo - p.y) / dy, t1 = (hi - p.y) / dy;
  float x0 = (mix(p.x, sun.x, t0) * uWide - cape) / K, x1 = (mix(p.x, sun.x, t1) * uWide - cape) / K;
  if (!north && (min(x0, x1) > 0.5 || max(x0, x1) < -0.65)) return 1.0;
  // Where each pixel starts differs evenly from its neighbours, which shows less than at random.
  float got = 0.0, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < 18; i++) {
    vec2 at = mix(p, sun, mix(t0, t1, (float(i) + jit) / 18.0));
    got += north ? max(textureLod(uHome, at, 0.0).a, textureLod(uFront, at, 0.0).a) : textureLod(uNear, at, 0.0).a;
  }
  // Far from the point only a little of the way is behind it.
  return 1.0 - got / 18.0 * sqrt(abs(t1 - t0));
}
// How much of a lamp in the sky, the sun or the moon, the near point hides from a place on the lake
// in front of it. Light goes straight in the picture too: what stands between the place and the lamp
// there shades it, where the line between them is as far off as the point is. A shadow's edge is
// softer the further it has fallen: four readings round the place, further apart far from the point.
float castBy(vec2 lamp, vec2 p) {
  float over_ = lamp.y - SHORE, d = SHORE - p.y;
  if (over_ < 0.002 || p.y > BASE) return 0.0;
  float ty = BASE + over_ * (1.0 - (SHORE - BASE) / d);
  float tx = p.x + (lamp.x - p.x) * (ty - p.y) / (lamp.y - p.y);
  vec2 w = (uPixel + 0.012 * (BASE - p.y)) * vec2(1.0 / uWide, 0.6);
  float cover = textureLod(uNear, vec2(tx - w.x, ty - w.y * 0.5), 0.0).a + textureLod(uNear, vec2(tx + w.x, ty + w.y * 0.5), 0.0).a
    + textureLod(uNear, vec2(tx - w.x * 0.4, ty + w.y), 0.0).a + textureLod(uNear, vec2(tx + w.x * 0.4, ty - w.y), 0.0).a;
  float along = (tx * uWide - cape) / K;
  return cover * 0.25 * smoothstep(0.002, 0.02, over_) * step(-0.65, along) * step(along, 0.5);
}
void main() {
  hidden = textureLod(uSky, vec2(0.5, SHORE - 0.025), 0.0).a;
  light();
  vec2 p = vAt;
  // The place on the lake's surface that is seen at this pixel. With the head in the middle it is
  // the pixel itself. As the head moves, the surface slides under the eye, most at one's feet and
  // not at all at the horizon. What lies on the lake is drawn there: waves, ice, snow and the ski
  // track. What the lake mirrors is not, as a mirror image of the sky stays where the sky is.
  float under_ = max(0.0, SHORE - p.y) / (1.0 + uHead.y * HEAD_UP);
  pan = asideOf(under_);
  vec2 w = vec2(p.x + pan / uWide, p.y < SHORE ? SHORE - under_ : p.y);
  // Across in picture heights, fixed to the world as the camera turns: the water's patterns go with the land.
  float wx = w.x * uWide + uLook;
  vec3 c;
  float wave = 0.0, deep = 0.0, mirror = 1.0;
  // The sky is a picture of its own, read here for the point itself or for its mirror image in the lake.
  bool water = p.y < SHORE;
  vec2 eye = p;
  float soft = 0.06, swell = 0.0, wind = 0.0, crust = 0.0, drift = 0.0, dust = 0.0, crack = 0.0, open = 1.0 - uLand.x;
  float blow = uFall.z, way = uFall.w < 0.0 ? -1.0 : 1.0, ruffle = 0.0, gusty = 0.0, rough = 0.0, broken = 0.0;
  float fine = 1.0, lap = 0.0, gust = 0.5, row_ = 0.0, bump_ = 0.0, tilt = 0.0, unseen = 0.0, crest = 0.0;
  vec2 lake = vec2(0.0);
  vec3 bolt = strike();
  float sunless = 0.0, moonless = 0.0;
  if (water) {
    deep = (SHORE - w.y) / SHORE;
    sunless = castBy(sun, p) * smoothstep(-0.5, 3.0, a) * (1.0 - 0.9 * veil) * (1.0 - hidden);
    moonless = castBy(uLuna.xy, p) * min(1.0, uLuna.z * 1.6) * (1.0 - day) * (1.0 - 0.9 * veil);
    // The lake as from above, for what lies on it and gets smaller with distance.
    float out_ = 1.0 / (deep + 0.25);
    lake = onLayer(w.x, out_) * 1.7;
    swell = (noise(vec2(lake.x * 1.9 + uDeck.w * 0.2, lake.y * 1.9 - uWaves.x)) - 0.5) * smoothstep(0.0, 0.05, deep);
    // Rain rings are laid on across the picture, smaller toward the far shore.
    fine = mix(150.0, 26.0, sqrt(deep)) * (1.2 - 0.4 * blow);
    // The wind comes down on the water in gusts that wander over it. A light breeze ruffles it in
    // patches, cat's paws, and leaves the rest a mirror. A fresh wind ruffles all of it.
    // The finer noise drifts 2.9 times as fast, in whole steps of its own, so it too starts over unseen.
    vec2 g = lake * 0.9 + vec2(uDeck.w * 0.1, 0.0);
    gust = noise(g + vec2(0.0, slowly(10.0))) * 0.65 + noise(g * 2.9 + 7.0 + vec2(0.0, slowly(29.0))) * 0.35;
    ruffle = smoothstep(0.02, 0.2, blow) * smoothstep(0.66 - 0.75 * blow, 0.80 - 0.75 * blow, gust) * open;
    gusty = blow * (0.55 + 0.9 * gust);
    // Foam is drawn out in long thin lines along the wind.
    float cross_ = sqrt(max(0.0, 1.0 - uFall.w * uFall.w));
    row_ = noise(vec2((lake.x * uFall.w + lake.y * cross_) * 0.5 + uDeck.w * 0.04 * way, (lake.y * uFall.w - lake.x * cross_) * 6.0)) - 0.5;
    float far = 1.0 / (deep + 0.09);
    vec2 floe = onLayer(w.x, far) * 1.25;
    if (uLand.x > 0.0) {
      wind = smoothstep(0.35, 0.7, noise(vec2(wx * 1.4 + slowly(10.0), deep * 5.0 + 3.0))) * mix(0.4, 1.0, day);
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
      // Ice is not quite level: where it rises and falls, slowly, it throws the light a little to one side.
      bump_ = (drift - 0.5) * 1.6 + one_ * 2.0;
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
    vec2 P = onLayer(w.x, dist * sqrt(dist) - 0.8);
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
  // Birds fly in front of the sky and the far shore, and still water mirrors them. They are a picture
  // of their own, which is empty when none are in sight.
  vec4 fowl = textureLod(uFowl, eye, 0.0) * (water ? 0.7 * mirror * (1.0 - 0.7 * ruffle) : 1.0) * step(abs(eye.y - 0.5), 0.5);
  c = c * (1.0 - fowl.a) + fowl.rgb;
  shimmer = vec3(0.0);
  if (water && lights > 0.0) {
    shimmer = textureLod(uGlow, eye, 0.0).rgb;
    shimmer *= shimmer * lights * (1.0 - veil);
  }
  if (water) {
    c *= mix(0.86, 0.6, deep);
    vec3 body = mix(top * 0.45, vec3(0.05, 0.2, 0.3) * (0.4 + key), 0.4 * day);
    // Water mirrors most where one looks along it. With the head up one looks more steeply down at the
    // lake and sees further into it, and with the head down it is more of a mirror.
    float into_ = 1.0 + 0.55 * uHead.y;
    c = mix(c, body, (0.14 + 0.34 * deep) * (0.7 + 0.5 * wind) * into_);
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
      vec2 q = vec2(w.x * uWide * fine * 1.1, w.y * fine * 5.5);
      float h1 = hash(floor(q)), age = fract(uTime * 1.4 + h1 * 7.0);
      float ring = bell((length(fract(q) - 0.5 - (vec2(h1, fract(h1 * 17.0)) - 0.5) * 0.3) - 0.32 * age) / 0.09) * (1.0 - age) * step(1.0 - 0.75 * uFall.x, fract(h1 * 41.0 + floor(uTime * 1.4 + h1 * 7.0) * 0.375));
      c += low * ring * wet_ * 0.22 * smoothstep(0.03, 0.4, deep);
    }
    // In the point's shadow the water has no glitter, and one sees a little way down into it.
    float shaded = max(sunless, moonless);
    c *= 1.0 - shaded * (0.1 + 0.3 * broken);
    // The sun in the lake. Calm water shows it once, where its mirror image is. Every wave that
    // leans the right way shows it again, so wind draws it out to a road of glints toward the eye:
    // close and whole down its middle, fewer and apart at its edges. The road stays under the sun or
    // the moon as the head moves, as a mirror image does, while the water or the ice slides along
    // under it. There is none in the point's shadow.
    vec3 gold = mix(uDusk * vec3(1.2, 0.8, 0.55), mix(uDay, vec3(1.0), 0.45), smoothstep(0.0, 12.0, a)) * smoothstep(-4.0, 0.5, a) * (1.0 - hidden) * (1.0 - 0.35 * uAir.x) * (1.0 - 0.7 * veil) * (1.0 - sunless);
    vec3 silver = (uNight * 0.4 + 0.45) * uLuna.z * (1.0 - day) * 0.8 * (1.0 - moonless);
    float glint = crest;
    // Ice has no waves to break the road up. Its sides are broken by the swells of the ice, which is still.
    float rag = max(0.5, 1.0 + bump_ * uLand.x * smoothstep(0.02, 0.2, deep));
    for (int i = 0; i < 2; i++) {
      vec2 lamp = i == 0 ? sun : uLuna.xy;
      vec3 glow = i == 0 ? gold : silver;
      if (glow.r + glow.g + glow.b < 0.004) continue;
      // How far this is from the mirror image, toward the eye, as a part of the lake's height in the picture.
      float near = (SHORE - (lamp.y - SHORE) / 1.2 - p.y) / SHORE;
      float along = mix(max(exp(-abs(near) / 0.05), 0.32 * exp(-abs(near) * 0.5)), 0.5 + 0.5 * exp(-abs(near) * 1.3), stir);
      float across = bell((p.x - lamp.x) * uWide * rag / (0.035 + 0.1 * deep + (0.02 + 0.1 * deep) * stir));
      float road = across * along, from = mix(0.36, -0.02, road);
      float many = mix(smoothstep(from - fuzz, from + fuzz, glint), 0.5, unseen * 0.6);
      // The brightest of them are the tops of the waves.
      float top_ = smoothstep(from + 0.14 - fuzz, from + 0.14 + fuzz, glint);
      c += glow * road * mix(1.0, 0.15 + 1.0 * many + 1.0 * top_, stir) * (1.0 - 0.4 * deep) * (1.25 - 0.25 * into_);
    }
    // Under a high sun the ruffled water glitters all over, a glint on a wave here and there.
    c += key * day * open * smoothstep(0.34 - fuzz, 0.34 + fuzz, glint) * wind * 0.3 * smoothstep(8.0, 30.0, a) * (1.0 - smoothstep(0.4, 0.8, gusty)) * (1.0 - 0.6 * unseen) * (1.0 - sunless);
    // Lightning leaves a short streak of light on the water under where it strikes.
    if (bolt.x > 0.0) c += vec3(0.78, 0.84, 1.0) * bolt.x * bell(((vAt.x - 0.5) * uWide - bolt.y) / (0.025 + 0.09 * deep + 0.03 * min(rough, 2.0)))
      * (0.35 + 0.9 * smoothstep(0.0, 0.3, wave + swell * 0.5)) * (0.5 - 0.3 * deep);
    // In a hard wind the waves break white where the gusts are, more of them far out on the open lake.
    float cap = smoothstep(0.45, 1.0, gusty), brink = mix(0.52, 0.3, cap);
    c = mix(c, white, open * smoothstep(brink - fuzz, brink + fuzz, crest + swell * 0.3) * min(1.0, cap * 4.0) * (1.0 - 0.45 * deep) * smoothstep(0.0, 0.05, deep));
    c = mix(c, white * 0.85, open * (1.0 - smoothstep(0.0, thin_ * 1.8, abs(row_))) * smoothstep(0.6, 1.0, gusty) * 0.3 * smoothstep(0.03, 0.15, deep));
    float lane = (cape + asideOf(POINT_DEEP) + 0.36 * K + 0.5 * pow(deep, 1.25) + 0.03 * sin(deep * 8.0) * deep - w.x * uWide) / (0.004 + 0.03 * deep);
    float track = bell((abs(lane) - 0.45) * 5.0) * smoothstep(0.1, 0.16, deep) * step(0.5, uLand.x);
    float facing = exp(-abs(p.x - sun.x) * uWide * 1.5) * smoothstep(-5.0, 1.0, a) * (1.0 - smoothstep(14.0, 30.0, a));
    vec3 shadow = mix(white, top * 1.15, 0.55);
    vec3 snow = mix(mix(shadow, white, smoothstep(0.15, 0.75, drift) * (1.0 - 0.35 * deep)), low * 1.06, facing * (0.55 - 0.35 * deep));
    snow = mix(snow, shadow * 0.82, track * 0.6);
    // On snow a shadow is plain to see: blue from the sky by day, and by moonlight only darker.
    snow = mix(snow, shadow * mix(0.9, 0.72, moonless * (1.0 - sunless)), shaded * 0.9);
    // Bare ice is dark glass: it mirrors the sky far off, and close by one sees down into it.
    vec3 ice = mix(c * mix(1.0, 0.78, uLand.x), vec3(0.20, 0.40, 0.54) * dot(amb * 1.5 + key * 0.3, vec3(0.34)), min(1.0, uLand.x * (0.4 + 0.45 * deep) * (0.4 + 0.6 * into_)));
    ice = mix(ice, mix(shadow, white, 0.4 * (1.0 - shaded)), min(1.0, crack * 0.6 + dust * 0.6) * uLand.x);
    // The lights are bright enough to show in the lake: clear in water and ice, a wash of colour on snow.
    ice += shimmer * (0.45 - 0.2 * deep);
    // Snow mirrors nothing, but it takes the colour of what stands over it, most where one looks
    // along it toward the lights, and the glow moves slowly as they do.
    vec3 wash = mix(vec3(0.08, 0.72, 0.42), vec3(0.55, 0.22, 0.36), smoothstep(0.45, 1.05, uOval.z) * 0.3) * uOval.z * uOval.z * 1.3 * uOval.w * lights * (1.0 - veil) * (0.3 + 0.7 * uShape.x);
    snow += wash * (0.07 + 0.42 * exp(-deep * 3.2)) * (0.65 + 0.7 * noise(vec2(wx * 2.4 + slowly(20.0), deep * 3.0 - slowly(10.0))));
    // Packed snow has a little sheen, so the brightest folds show in it faintly, drawn out toward the eye.
    snow += shimmer * (0.2 - 0.12 * deep);
    // Snow glitters: each crystal throws the sun or the moon back one way only, so it is lit from one
    // place and dark from the next, and as the head moves others light up. By themselves they come and
    // go slowly. They lie on the lake, one to a cell, in rows that close up toward the far shore: a few
    // large ones, and finer ones between them.
    vec3 sparks = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float rows = i == 0 ? 13.0 : 31.0, away = log2(deep + 0.06) * rows, line_ = floor(away);
      // How large a cell is in the picture. It is as wide as its row is high.
      float cell = exp2((line_ + 0.5) / rows) * SHORE * 0.693 / rows;
      vec2 u = vec2(wx / cell + 97.0 * noise(vec2(line_, 5.0)), away), id = floor(u) + float(i) * 59.0;
      float h = noise(id), k = noise(id + vec2(37.0, 91.0)), l = fract(h * 13.7 + k * 7.1);
      float turned = h + dot(uHead, vec2(1.9, 1.3)) * (1.5 + 3.0 * k);
      float flash = pow(max(0.0, cos(TAU * turned + inTime(0.21) * floor(1.0 + 3.0 * l))), 14.0);
      // Most are faint, and only a few flare up, with a little light round them.
      float power = 0.12 + l * l * l * l, size = max(0.75 * uPixel, 0.0009) * (0.7 + 0.8 * power);
      float off = length(fract(u) - 0.5 - (vec2(k, fract(h * 29.0 + k)) - 0.5) * 0.6) * cell;
      float spot = bell(off / size) + (i == 0 ? 0.16 * power * exp(-off / (size * 2.2)) : 0.0);
      // Ice splits the light, so each has a touch of a colour of its own.
      sparks += spot * flash * power * mix(vec3(1.0), 0.6 + 0.6 * cos(TAU * (k + vec3(0.0, 0.33, 0.67))), 0.3) * step(0.45, fract(k * 31.0 + h * 3.0));
    }
    sparks *= smoothstep(0.03, 0.22, deep) * (0.4 + 0.9 * smoothstep(0.3, 0.65, drift));
    // Nearly all of them are where one looks along the snow toward the lamp.
    snow += sparks * (1.0 - shaded) * (key * (0.14 + 3.0 * exp(-abs(p.x - sun.x) * uWide * 2.6)) * smoothstep(-1.0, 4.0, a) * (1.0 - hidden)
      + (uNight * 0.5 + 0.5) * uLuna.z * (1.0 - day) * (0.08 + 1.7 * exp(-abs(p.x - uLuna.x) * uWide * 3.0)));
    // Snow that the wind has packed has a sheen. The crests of the drifts throw a low sun or the moon
    // back to the eye from under it, and as the head moves the drifts slide along under that light.
    snow += smoothstep(0.35, 0.8, drift) * (1.0 - shaded) * (1.0 - 0.4 * deep) * (key * 0.24 * bell((p.x - sun.x) * uWide / (0.07 + 0.2 * deep)) * smoothstep(-1.0, 3.0, a) * (1.0 - smoothstep(12.0, 26.0, a)) * (1.0 - hidden)
      + (uNight * 0.5 + 0.5) * 0.16 * uLuna.z * (1.0 - day) * bell((p.x - uLuna.x) * uWide / (0.06 + 0.17 * deep)));
    c = mix(ice, snow, crust * 0.96);
  }
  // An islet stands a little nearer than the far shore, so its foot is a little under the far shore's
  // waterline. The far shores' picture holds it there too, with how much of the pixel it covers.
  if (water && p.y > SHORE - 0.012) {
    vec4 isle = textureLod(uSky, p, 0.0);
    c = mix(c, isle.rgb, isle.a);
  }
  // A low sun behind trees burns through between them, and its glare lies in the air in front of them.
  float near_ = length((vAt - sun) * vec2(uWide, 1.0));
  vec3 burn = mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a))
    * (0.75 * exp(-near_ * 26.0) + 0.1 * exp(-near_ * 5.0)) * smoothstep(-1.5, 1.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  // The light of a low sun, or of the moon, comes round the edges of what stands in front of it: the
  // side of a trunk or a crown that faces the lamp in the picture is lit, more the nearer the lamp it
  // stands. As the head moves and a tree goes past the sun, the light goes from its one side to its other.
  bool bySun = a > -1.5;
  vec2 lamp_ = bySun ? sun : uLuna.xy;
  float from_ = length((vAt - lamp_) * vec2(uWide, 1.0));
  float rimmed = max(0.0, (bySun ? smoothstep(-1.5, 1.0, a) * (1.0 - smoothstep(14.0, 28.0, a)) * (1.0 - hidden)
    : 0.5 * min(1.0, uLuna.z * 1.6) * (1.0 - smoothstep(-6.0, -1.5, a)) * smoothstep(SHORE, SHORE + 0.03, uLuna.y)) * (1.0 - veil) * exp(-from_ * 4.5) - 0.06) * 1.2 * smoothstep(SHORE - 0.008, SHORE + 0.02, vAt.y);
  vec3 rim_ = (bySun ? mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a)) : uNight * 0.5 + 0.5) * rimmed;
  // A few pixels toward the lamp from here, and a few more: the light is strongest at the very edge.
  // Right in front of the lamp it comes round both sides, so there the second place is the other way.
  vec2 sunward = (lamp_ - vAt) / max(from_, 1e-3) * uPixel * 3.0;
  float more_ = from_ < 0.04 ? -1.0 : 2.7;
  float up = (p.y - BASE) / K;
  vec2 s = vec2((p.x * uWide - cape) / K, 0.0);
  // Water lies level, but snow drifts up against a shore, higher in some places than in others.
  up += uYear.x * crust * 0.005 * (one(s.x * 29.0 + 3.0) - 0.35);
  s.y = abs(up);
  if (s.x < 0.5 && s.x > -0.65 && s.y < 0.27) {
    float wet = step(up, 0.0);
    // The land shades what lies at its foot, snow most of all, so it stands on the lake and not over it.
    c *= 1.0 - wet * (0.2 + 0.25 * crust) * landAt(s.x) * exp(-s.y / 0.007);
    // The mirror image of the point is still in a calm, and broken and drawn out toward the eye in a wind.
    s.y /= 1.0 + wet * 0.2 * min(rough, 2.0);
    s += wet * vec2(wave * 0.012 * (0.3 + s.y * 9.0), wave * 0.03 * s.y * 8.0) * min(0.15 + 0.75 * rough, 1.8) * (1.0 - uLand.x);
    // The point is a picture of its own. Its mirror image is read from it too, a little blurred.
    vec2 at_ = vec2((cape + s.x * K) / uWide, BASE + s.y * K), blur = wet * uPixel * (1.2 + 1.5 * min(rough, 1.5)) * vec2(1.0 / uWide, 1.0);
    vec4 land = 0.5 * (textureLod(uNear, at_ - blur, 0.0) + textureLod(uNear, at_ + blur, 0.0));
    land *= mix(1.0, mirror * 0.85 * (1.0 - 0.5 * broken - 0.35 * uFall.x * open), wet);
    // Against the flash the trees are black.
    land.rgb *= 1.0 - 0.6 * bolt.x;
    land.rgb += land.a * (1.0 - wet) * burn;
    if (rimmed > 0.0 && wet < 0.5) land.rgb += rim_ * land.a * (1.0 - 0.6 * textureLod(uNear, at_ + sunward, 0.0).a - 0.4 * textureLod(uNear, at_ + sunward * more_, 0.0).a);
    c = c * (1.0 - land.a) + land.rgb * mix(1.0, 0.82, wet);
  }
  // The headland one stands on, to the north, is in front of all of it.
  if (abs(fract(turnAt(p.x) + 0.5) - 0.5) < 0.29) {
    vec4 home_ = textureLod(uHome, p, 0.0);
    // The trees by the inlet stand mirrored in it, upside down under the horizon and broken by the ripples.
    if (p.y < SHORE && p.y > SHORE - 0.13 && home_.a < 0.97 && abs(fract(turnAt(p.x) + 0.5) - 0.5) < 0.075) {
      float down = SHORE - p.y, shake = (0.0005 + 0.003 * uFall.z) * sin(down * 420.0 - inTime(1.2 + 2.0 * uFall.z)) * smoothstep(0.0, 0.02, down);
      vec4 over_ = textureLod(uHome, vec2(p.x + shake, SHORE + down * 1.05 + 0.004), 0.0), fore2 = textureLod(uFront, vec2(p.x + shake, SHORE + down * 1.05 + 0.004), 0.0);
      over_ = over_ * (1.0 - fore2.a) + fore2;
      float glass = (1.0 - uLand.x) * (1.0 - 0.5 * smoothstep(0.0, 0.6, uFall.z)) * 0.9;
      c = c * (1.0 - glass * over_.a) + glass * 0.75 * over_.rgb;
    }
    // The pines and the grass are a picture of their own, in front of the rest of the headland.
    vec4 fore_ = textureLod(uFront, p, 0.0), camp_ = textureLod(uCamp, p, 0.0);
    // The camp fire lights the ground round it, by how far from the fire a place on the ground is.
    // The two pines it burns between and the chair throw their shadows straight away from it, and
    // the hammock keeps the top of the flame from the ground far behind it.
    vec3 fire_ = hearth();
    float under_h = (SHORE - p.y) / (1.0 + uHead.y * HEAD_UP);
    if (fire_.r > 0.001 && under_h > 0.004) {
      // Seen this flat along the ground the pool would be a thin line, so the way in is counted as shorter than it is.
      vec2 squat = vec2(1.0, 0.4), hearth_ = afoot(HEARTH_X, HEARTH_DEEP);
      float Xh = (fract(turnAt(p.x) + 0.5) - 0.5) * ROUND + asideOf(under_h);
      vec2 from_ = (afoot(Xh, under_h) - hearth_) * squat;
      float pool = 1.0 / (1.0 + dot(from_, from_) / 4.0);
      for (int i = 0; i < 3; i++) {
        // A stem is narrow and its shadow dark. The chair is wider, and the fire is seen under and through it.
        bool seat = i == 2;
        vec2 stem = ((seat ? afoot(SEAT_X, HEARTH_DEEP) : afoot(CAMP_X + CAMP_SPAN * float(i), CAMP_DEEP)) - hearth_) * squat;
        float along = dot(from_, stem) / dot(stem, stem), aside = abs(from_.x * stem.y - from_.y * stem.x) / length(stem);
        pool *= 1.0 - (seat ? 0.7 : 0.8) * smoothstep(1.0, seat ? 1.2 : 1.05, along) * (1.0 - smoothstep((seat ? 0.12 : 0.09) * along, (seat ? 0.34 : 0.2) * along, aside));
      }
      // The line from the fire to the place crosses under the hammock: how far along it, and where between its ends.
      vec2 hung = (afoot(CAMP_X, CAMP_DEEP) - hearth_) * squat;
      float past = from_.y / hung.y, cross_ = from_.x / max(past, 1e-3) - hung.x, long_ = CAMP_SPAN * 1.7 / CAMP_DEEP;
      pool *= 1.0 - 0.5 * smoothstep(1.15, 2.2, past) * smoothstep(0.5, 1.1, cross_) * (1.0 - smoothstep(long_ - 1.1, long_ - 0.5, cross_));
      // What the ground is in itself, from how it looks in the light of the hour.
      home_.rgb += min(home_.rgb / (dot(amb + key * 0.3, vec3(0.33)) + 0.02), vec3(0.85)) * fire_ * pool * 1.5;
      // On the inlet the fire shows as a path of glints toward one, broken by the ripples and wider
      // in a wind. On ice it is a dull glow. The land is laid over this, so only water takes it.
      float nearer = under_h - HEARTH_DEEP + 0.012, calm = 1.0 - uLand.x;
      float glint = pow(0.5 + 0.5 * sin(under_h * 800.0 - inTime(1.6 + 2.0 * uFall.z) + 2.5 * sin(Xh * 31.0 + inTime(0.7))), mix(1.0, 3.0, calm));
      // Each ripple catches it only here and there along its length.
      glint *= mix(1.0, smoothstep(0.38, 0.7, noise(vec2(Xh * 70.0 - steadily(35.0), under_h * 260.0))), calm);
      c += fire_ * (0.25 + 0.75 * calm) * 1.9 * glint * bell((Xh - HEARTH_X) / (0.3 + 0.1 * uFall.z)) * smoothstep(0.0, 0.012, nearer) * exp(-nearer / 0.07) * step(p.y, SHORE);
    }
    // A little of it reaches the trees that stand behind the camp, most low down.
    if (fire_.r > 0.001) {
      vec2 off_ = vec2((fract(turnAt(p.x) + 0.5) - 0.5) * ROUND - HEARTH_X, p.y - SHORE + HEARTH_DEEP) * 1.7 / HEARTH_DEEP;
      fore_.rgb += min(fore_.rgb / (dot(amb + key * 0.3, vec3(0.33)) + 0.02), vec3(0.6)) * fire_ * 0.4 * step(0.0, off_.y) / (1.0 + dot(off_, off_) / 3.5);
    }
    home_ = home_ * (1.0 - fore_.a) + fore_;
    if (rimmed > 0.0) home_.rgb += rim_ * home_.a * (0.6 * (1.0 - textureLod(uHome, p + sunward, 0.0).a) * (1.0 - textureLod(uFront, p + sunward, 0.0).a)
      + 0.4 * (1.0 - textureLod(uHome, p + sunward * more_, 0.0).a) * (1.0 - textureLod(uFront, p + sunward * more_, 0.0).a));
    c = c * (1.0 - home_.a) + (home_.rgb + home_.a * burn * 0.45 * smoothstep(SHORE - 0.07, SHORE + 0.02, p.y)) * (1.0 - 0.6 * bolt.x);
    // The camp stands nearer than the birches and spruces at the forest's edge, so it is in front
    // of them. Only the grass at one's feet, low in the picture, is nearer still.
    camp_ *= 1.0 - fore_.a * (1.0 - smoothstep(0.225, 0.24, p.y));
    c = c * (1.0 - camp_.a) + camp_.rgb * (1.0 - 0.6 * bolt.x);
  }
  vec4 front = reeds(p);
  front.rgb *= 1.0 - 0.6 * bolt.x;
  c = mix(c, front.rgb, front.a);
  float m = murk() * (1.0 - hidden), open_ = openTo(p, m);
  // With fog, rain or snow to come over the picture, the rays are laid on after that.
  if (uOver < 0.5) c = shafts(c, open_, m);
  // What is in the air of a still summer's evening or morning lights up against a low sun, the more
  // the nearer to it one looks: down from seeds that drifts by, and swarms of midges over the shore.
  float glint = smoothstep(-1.0, 2.0, a) * (1.0 - smoothstep(9.0, 20.0, a)) * (1.0 - hidden) * (1.0 - veil) * (1.0 - uYear.x) * (1.0 - uLand.x) * (1.0 - uKind.w) * open_
    * exp(-length((p - sun) * vec2(uWide, 1.0)) * 2.4);
  if (glint > 0.01) {
    vec2 w = vec2(p.x * uWide + uLook, p.y);
    float lit = 0.0;
    for (int i = 0; i < 2; i++) {
      // A tuft of down is a few fine hairs. It goes with the wind and turns over as it goes, so it is a
      // wisp one moment and a thread the next, and flashes when it lies right to the sun.
      float n = float(i), cells = 15.0 - 8.0 * n;
      vec2 f = w * cells - vec2(uGusts.x, 0.0);
      f += 0.4 * vec2(sin(inTime(0.31) + f.y * 1.3), sin(inTime(0.23) + f.x * 0.9 + n));
      vec2 id = vec2(mod(floor(f.x), 256.0), floor(f.y) + 40.0 * n);
      float h = hash(id), k = fract(h * 57.3), l = fract(h * 311.7);
      if (h < 0.8) continue;
      float spin = inTime(0.17) * floor(1.0 + 3.0 * k) + l * TAU, over = abs(sin(inTime(0.29) * floor(1.0 + 2.0 * l) + k * TAU));
      vec2 at = fract(f) - 0.5 - (vec2(k, l) - 0.5) * 0.5;
      at = vec2(dot(at, vec2(cos(spin), sin(spin))), dot(at, vec2(-sin(spin), cos(spin))));
      float long_ = 0.05 + 0.05 * l, thin = max(long_ * (0.1 + 0.5 * over), 0.7 * uPixel * cells);
      at.y += at.x * at.x * 5.0 * (k - 0.5);
      lit += exp(-dot(at / vec2(long_, thin), at / vec2(long_, thin)) * 1.6) * (0.12 + 0.88 * pow(over, 6.0)) * (0.75 - 0.4 * n);
    }
    // The midges dance up and down in the same place, each a short bright stroke along the way it goes.
    // They are out while the leaves are, and not in a wind.
    float nest = floor(w.x / 0.6), s = hash(vec2(nest, 71.0)), still_ = (1.0 - smoothstep(0.35, 0.6, uFall.z)) * (1.0 - uYear.z);
    vec2 o = w - vec2((nest + 0.35 + 0.3 * s) * 0.6 + 0.012 * sin(inTime(0.21) + s * TAU), SHORE - 0.075 + 0.06 * fract(s * 7.0) + 0.01 * sin(inTime(0.34) + s * 40.0));
    float within = exp(-dot(o / vec2(0.055, 0.06), o / vec2(0.055, 0.06))) * step(0.3, s) * still_;
    if (within > 0.03) for (int i = 0; i < 2; i++) {
      float n = float(i), cells = 58.0 + 31.0 * n;
      vec2 f = o * cells + 0.5 * n, id = floor(f);
      float h = hash(id + nest * 3.0 + 19.0 * n), k = fract(h * 91.7), go = inTime(0.85) * floor(1.0 + 3.0 * k) + h * TAU;
      vec2 at = fract(f) - 0.5 - 0.3 * vec2(sin(go + k * 9.0), sin(2.0 * go)), way_ = 0.09 * vec2(0.4 * cos(go + k * 9.0), cos(2.0 * go));
      at -= way_ * clamp(dot(at, way_) / max(dot(way_, way_), 1e-4), -1.0, 1.0);
      float r = max(0.055, 0.8 * uPixel * cells);
      lit += (1.0 - smoothstep(r * 0.2, r, length(at))) * smoothstep(1.0 - within, 1.15 - within, k * 0.5 + fract(h * 13.0) * 0.5) * (0.55 - 0.2 * n);
    }
    c += mix(uDusk * vec3(1.25, 0.9, 0.55), vec3(1.0, 0.93, 0.74), smoothstep(0.0, 12.0, a)) * glint * lit;
  }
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
  // It is told how clear the way to the sun is, in 32 steps, and how much of the sun the hills hide, in 8.
  if (uOver > 0.5) { oColour = vec4(c, (floor(open_ * 31.0 + 0.5) * 8.0 + floor((1.0 - hidden) * 7.0 + 0.5)) / 255.0); return; }
${LAST}}`;

/** The same shore every day of the year, seen by a camera that turns to follow the sun. Across is
 *  the way one looks, north, east, south and west as they are, so the sun stands where it really
 *  does: low in the south in winter, and round in the north at midsummer. The weather, the snow and
 *  the trees are made up; the sun, the moon and the times are not.
 *
 *  The picture is drawn as a few small programs, each to a picture of its own that the next one
 *  reads, and not as one large program. The graphics card takes far longer to build one large
 *  program than the same work in parts, and a browser can draw nothing else meanwhile. */
export const LANDSCAPE = WORLD + LIGHT + GUSTS + REEDS + RAYS + ALL;
/** The near point and the headland one stands on, light and cover, as the picture reads them from
 *  `uNear`: the point for itself, for its mirror image, and for the shadow it throws over the lake,
 *  the headland only for itself. Clear where neither is.
 *  Its foot is drawn on a little way under the waterline, so that a blurred reading keeps its edge. */
export const NEAR = WORLD + LIGHT + GUSTS + POINT + `void main() {
  // Most of the picture is not the point: nothing is worked out there, not even the light.
  float k = clamp(uWide * 0.55, 0.8, 1.2);
  BASE = baseNow();
  vec2 s = vec2((vAt.x * uWide - onScreen(CAPE) * uWide + asideOf(POINT_DEEP)) / k, (vAt.y - BASE) / k);
  if (s.x > 0.5 || s.x < -0.65 || s.y > 0.3 || s.y < -0.03) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, vec2(0.5, SHORE - 0.025), 0.0).a;
  light();
  oColour = shore(vec2(s.x, max(s.y, 0.0)), 0.0);
}
`;
/** One half of the headland's code: what is marked for the other half is left out, so each half
 *  is a small program that builds fast. */
const half = (keep: "back" | "front") => HOME.replace(new RegExp(`//<${keep === "back" ? "front" : "back"}[\\s\\S]*?//${keep === "back" ? "front" : "back"}>`, "g"), "");
const HOME_MAIN = `void main() {
  // Away from the north there is no headland: nothing is worked out there, not even the light.
  if (abs(northOf(turnAt(vAt.x))) > 0.29) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, vec2(0.5, SHORE - 0.025), 0.0).a;
  light();
  oColour = home(vAt);
}
`;
/** The headland one stands on, with its ground, its forest and the shadows of its pines, drawn once
 *  a frame for the picture to read from `uHome`. It is a program of its own so that neither it nor
 *  the point's takes long to build. */
export const HOMELAND = WORLD + LIGHT + GUSTS + half("back") + HOME_MAIN;
/** What stands in front on the headland, the pines and the grass at one's feet, for the picture to
 *  read from `uFront` and lay over `uHome`. Apart from the rest for the same reason. */
export const HOMEFRONT = WORLD + LIGHT + GUSTS + half("front") + HOME_MAIN;
/** A camp on the headland, as the picture reads it from `uCamp`: a hammock under its rain fly
 *  between two pines by the inlet, and nearer, a fire and a chair. Clear where there is no camp.
 *  It is a small program of its own, so that no other takes longer to build for it. Inside it a
 *  place is counted in metres from the foot of what stands there. The light the fire throws on the
 *  ground and on the pines is laid on where those are drawn. */
export const CAMP = WORLD + LIGHT + GUSTS + `// How far it is to a straight line from a to b: a rope, a pole, a log.
float rope(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
void main() {
  oColour = vec4(0.0);
  // Where no pines grow there is nothing to hang a hammock from.
  if (uLand.y * (1.0 - uLand.w) < 0.5) return;
  float X = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND, lift = uHead.y * HEAD_UP;
  if (X < 0.2 || X > 0.8 || vAt.y < 0.15 || vAt.y > 0.6) return;
  hidden = textureLod(uSky, vec2(0.5, SHORE - 0.025), 0.0).a;
  light();
  vec4 c = vec4(0.0);
  float toSun = clamp((sun.x - vAt.x) * uWide * 3.0, -1.0, 1.0);
  vec3 flame = hearth();
  float burn = 1.0 - 0.5 * uFall.x, flick = 0.82 + 0.18 * sin(inTime(11.0)) * sin(inTime(7.3) + 1.0), gust = gustAt(CAMP_X - uLook);
  // f is the place in metres from the middle of the fire, p from the foot of the first pine.
  float metre = HEARTH_DEEP / 1.7, far_ = CAMP_DEEP / 1.7, span = CAMP_SPAN / far_;
  vec2 f = vec2(X + asideOf(HEARTH_DEEP) - HEARTH_X, vAt.y + lift * HEARTH_DEEP - SHORE + HEARTH_DEEP) / metre;
  vec2 p = vec2(X + asideOf(CAMP_DEEP) - CAMP_X, vAt.y + lift * CAMP_DEEP - SHORE + CAMP_DEEP) / far_;
  // The fire burns in front of the hammock: how its light falls on what hangs at p, and on what stands by the fire.
  vec2 gap = afoot(CAMP_X, CAMP_DEEP) - afoot(HEARTH_X, HEARTH_DEEP);
  vec3 warm = flame * 2.4 / (1.0 + ((p.x + gap.x) * (p.x + gap.x) + gap.y * gap.y + (p.y - 0.4) * (p.y - 0.4)) / 6.0);
  vec3 heat = flame * 2.4 / (1.0 + dot(f - vec2(0.0, 0.4), f - vec2(0.0, 0.4)) / 3.0);

  edge = uPixel / far_;
  float thin = max(0.018, edge * 0.7);
  // It is dark on the ground under the hammock.
  lay(c, vec3(0.0), 0.3 * bell(length(vec2((p.x - span * 0.5) / 1.5, (p.y + 0.03) / 0.13))));
  // Webbing round each pine, and from it a rope down to the hammock's end. Between the ends a
  // line is drawn tight, which the net hangs from.
  vec2 endA = vec2(0.85, 1.5), endB = vec2(span - 0.85, 1.5);
  float strap = max(abs(abs(p.x - span * 0.5) - span * 0.5) - 0.17, abs(p.y - 1.9 + 0.12 * (abs(p.x - span * 0.5) - span * 0.5)) - 0.045);
  lay(c, vec3(0.05) * (amb + key * 0.3 + warm), under(strap));
  lay(c, vec3(0.07) * (amb + key * 0.3 + warm), under(min(rope(p, vec2(0.12, 1.9), endA), rope(p, vec2(span - 0.12, 1.9), endB)) - thin));
  // The hammock: olive cloth gathered to a point at each end and deepest a little past the middle,
  // with a black net over it up to the line. It swings a little in a wind.
  float ridge = endA.y, hx = p.x - 0.05 * gust * sin(inTime(1.3)) * clamp((ridge - p.y) / 0.8, 0.0, 1.0);
  float u = (hx - endA.x) / (endB.x - endA.x), on = step(0.0, u) * step(u, 1.0), arch = sin(3.1416 * clamp(u, 0.0, 1.0));
  float lip = ridge - 0.25 * arch - 0.05 * sin(6.2832 * clamp(u, 0.0, 1.0)), belly = ridge - 0.84 * pow(arch, 1.2) * (1.12 - 0.3 * u);
  lay(c, vec3(0.03) * (amb + key * 0.2 + warm * 0.5), under(p.y - ridge) * under(lip - p.y) * on * 0.72);
  // It is round: lightest along its side, dark under it, and in folds where it is gathered.
  float round_ = clamp((p.y - belly) / max(lip - belly, 1e-3), 0.0, 1.0);
  vec2 knot = u < 0.5 ? endA : endB;
  float fold = 0.9 + 0.1 * sin(atan(p.y - knot.y, abs(hx - knot.x) + 1e-3) * 34.0) * (1.0 - smoothstep(0.35, 0.8, arch));
  vec3 cloth = vec3(0.21, 0.18, 0.105) * (0.5 + 0.62 * sin(3.1416 * (0.12 + 0.7 * round_))) * fold;
  cloth = mix(vec3(0.03), cloth, smoothstep(0.1, 0.26, arch));
  // The fire is in front of it and lower, so it lights it most from under.
  lay(c, cloth * (amb + key * 0.55 + warm * (1.45 - 0.8 * round_)), under(p.y - lip) * under(belly - p.y) * on);
  // The rain fly over it, pitched from the ropes: the side toward one hangs down to a corner that
  // is pulled out to a peg, its edges cut in a curve, and it shivers in a gust.
  float v = (p.x - 0.4) / (span - 0.8), peak = 0.45, corner = max(0.0, 1.0 - abs(v - peak) / (v < peak ? peak : 1.0 - peak));
  float top_ = ridge + 0.16, eave = top_ + 0.02 - 0.5 * pow(corner, 1.35) + 0.035 * gust * corner * sin(inTime(6.0) + v * 21.0);
  float down = clamp((top_ - p.y) / 0.5, 0.0, 1.0);
  vec3 fly = vec3(0.27, 0.29, 0.18) * (0.78 + 0.22 * down) * (1.0 + 0.2 * (1.0 - smoothstep(0.0, 0.035, p.y - eave)) - 0.25 * (1.0 - smoothstep(0.0, 0.03, top_ - p.y)));
  fly *= amb + key * (0.4 + 0.35 * smoothstep(-1.0, 1.0, (v - peak) * toSun * 4.0)) + warm * (0.55 + 0.9 * down);
  // Snow lies on it where it is flat, and has slid off the steep part.
  fly = mix(fly, white * 0.92, uYear.x * (1.0 - smoothstep(0.1, 0.3, down)) * 0.85);
  lay(c, fly, under(p.y - top_ - 0.03) * under(eave - p.y) * step(0.0, v) * step(v, 1.0));
  vec2 peg = vec2(0.4 + (span - 0.8) * peak, top_ - 0.47);
  lay(c, vec3(0.06) * (amb + key * 0.3 + warm), under(rope(p, peg, peg + vec2(-0.5, -1.6)) - thin) * 0.85);

  // Nearer, a camp chair that faces the fire: a sling of red cloth on crossed legs, the far pair
  // of legs a little to the side of the near one.
  edge = uPixel / metre;
  vec2 q = vec2((SEAT_X - HEARTH_X) / metre - f.x, f.y);
  lay(c, vec3(0.0), 0.3 * bell(length(vec2(q.x / 0.5, (q.y + 0.02) / 0.07))));
  float legs = min(min(rope(q, vec2(-0.3, 0.0), vec2(0.3, 0.42)), rope(q, vec2(0.3, 0.0), vec2(-0.3, 0.42))), min(rope(q, vec2(-0.2, 0.05), vec2(0.38, 0.45)), rope(q, vec2(0.38, 0.05), vec2(-0.2, 0.45))));
  lay(c, vec3(0.07) * (amb + key * 0.3 + heat), under(legs - 0.028));
  // The fire is in front of the seat, so the cloth is lightest where it faces it.
  float sling = min(rope(q, vec2(0.36, 0.46), vec2(-0.15, 0.33)), rope(q, vec2(-0.15, 0.33), vec2(-0.44, 0.98)));
  lay(c, vec3(0.5, 0.13, 0.08) * (amb + key * 0.5 + heat * (0.7 + 0.5 * smoothstep(-0.1, 0.1, q.x + 0.15 + 0.3 * (q.y - 0.33)))), under(sling - 0.055));
  // Smoke rises from the fire and goes with the wind, lit from under by the flame.
  float rise = f.y / 3.75, wisp = f.x - uFall.w * uFall.z * 3.0 * rise * rise - 0.2 * rise * sin(rise * 9.0 - inTime(0.8));
  lay(c, lit(vec3(0.62), 0.5) + flame * 0.5 * (1.0 - smoothstep(0.1, 0.5, rise)), bell(wisp / (0.1 + 0.55 * rise)) * smoothstep(0.12, 0.3, rise) * (1.0 - smoothstep(0.45, 1.0, rise)) * (0.2 + 0.1 * sin(rise * 14.0 - inTime(1.6))) * burn);
  // A ring of stones, two logs laid across each other, and the flame over them.
  lay(c, vec3(0.0), 0.35 * bell(length(vec2(f.x / 0.75, (f.y - 0.02) / 0.09))));
  vec2 ring = vec2(abs(f.x) - 0.5, f.y - 0.06), near_ = vec2(abs(f.x) - 0.24, f.y + 0.03);
  lay(c, vec3(0.4, 0.37, 0.36) * (amb + key * 0.6 + heat * (0.35 + 0.65 * smoothstep(0.1, -0.1, ring.x))), under(length(ring / vec2(1.0, 0.75)) - 0.15));
  lay(c, vec3(0.1, 0.07, 0.05) * (amb + key * 0.3) + vec3(0.9, 0.25, 0.04) * (flame.r) * (0.25 + 0.2 * sin(f.x * 31.0 + inTime(3.0))), under(min(rope(f, vec2(-0.36, 0.05), vec2(0.36, 0.17)), rope(f, vec2(0.36, 0.05), vec2(-0.36, 0.17))) - 0.06));
  // The stones on this side of it are dark against it.
  lay(c, vec3(0.3, 0.28, 0.27) * (amb + key * 0.5 + heat * 0.12), under(length(near_ / vec2(1.0, 0.7)) - 0.13));
  // Two tongues of flame that lick up by turns, lighter at the heart.
  float tallest = 0.9 * burn * flick, h = f.y / tallest, h2 = f.y / (tallest * (0.62 + 0.2 * sin(inTime(5.3))));
  float lean = uFall.w * gustAt(HEARTH_X - uLook) * 0.25;
  float lick = f.x - 0.1 * h * sin(inTime(8.0) + h * 5.0) - lean * h * h, lick2 = f.x + 0.16 - 0.12 * h2 * sin(inTime(6.1) + h2 * 4.0 + 2.0) - lean * h2 * h2;
  float wide = 0.4 * (1.0 - h) * sqrt(max(h, 0.0) + 0.08), wide2 = 0.26 * (1.0 - h2) * sqrt(max(h2, 0.0) + 0.08);
  float in1 = max(h, abs(lick) / max(wide, 1e-4)), in2 = max(h2, abs(lick2) / max(wide2, 1e-4));
  vec3 fire = mix(vec3(1.25, 1.05, 0.6), vec3(1.0, 0.3, 0.04), smoothstep(0.1, 1.0, min(in1, in2)));
  lay(c, fire, max(under(abs(lick) - wide) * step(0.0, h) * step(h, 1.0), under(abs(lick2) - wide2) * step(0.0, h2) * step(h2, 1.0)) * step(0.5, uLand.y));
  // Sparks go up from it and die.
  for (int i = 0; i < 3; i++) {
    float n = float(i), age = fract(uTime * (0.3 + 0.07 * n) + n * 0.37);
    vec2 at = vec2(0.22 * sin(n * 5.0 + age * 5.0) + lean * 4.0 * age * age, 0.5 + 2.1 * age);
    c.rgb += vec3(1.0, 0.55, 0.15) * flame.r * 1.6 * (1.0 - age) * bell(length(f - at) / 0.025);
  }
  // The air round the flame glows.
  c.rgb += flame * 0.4 * bell(length(f - vec2(0.0, 0.3)) / 0.75);
  oColour = c;
}
`;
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
/** The birds alone, as the picture reads them from `uFowl`, while any are in sight: their light, and
 *  how much of each pixel they cover. */
export const FLOCK = WORLD + LIGHT + BIRDS + `void main() {
  light();
  oColour = flock(vAt);
}
`;
/** Fog, rain, snow and lightning, laid over the finished picture that it reads from `uScene`, on
 *  the days that have them. */
export const FALLING = WORLD + LIGHT + RAYS + FALL + `void main() {
  light();
  vec4 scene = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);
  vec3 c = falling(scene.rgb);
  // The rays are in the fog and the snowfall, not behind them.
  float told = floor(scene.a * 255.0 + 0.5);
  c = shafts(c, floor(told / 8.0) / 31.0, murk() * mod(told, 8.0) / 7.0);
${LAST}}
`;
