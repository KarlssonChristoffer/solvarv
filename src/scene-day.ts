import { FRAME } from "./frame.js";
import { INKS, NOISE, SKY, SUN, SWING } from "./gl.js";
import { CURTAINS } from "./lights.js";
import { CAMP as CAMPED, GROVE as GROWN, INLET as BANKED, LIT as FIRELIT } from "./scene-camp.js";
import { FIRE } from "./scene-fire.js";
import { CLOUDS } from "./scene-clouds.js";
import { FALL, FLAKES } from "./scene-fall.js";
import { ISLES, ISLES_AT, ISLES_REACH } from "./scene-islets.js";
import { SWIMMERS } from "./scene-swim.js";
import { FROST } from "./scene-frost.js";
import { part } from "./parts.js";
import { FEN, FEN_AT, FEN_REACH, FEN_TOP, SNAG } from "./scene-fen.js";
import { BRINK, BRINK_AT, BRINK_REACH, BRINK_TOP, METRES } from "./scene-brink.js";
import { AHEAD, BEHIND, BEYOND, SHORES } from "./scene-sky.js";
import { SUNLIGHT } from "./scene-sun.js";
import { WILD as WILDLIFE } from "./scene-wild.js";
import { GROWN_TREES } from "./trees.js";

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
${FRAME}uniform float uMinute, uTime, uWide, uPath, uPixel;
${SWING}
// uShut: how much of the sun the mountains cover, from its middle to the middle of what is left of it, and how much of the moon they
// cover. uAgainst is how much the sun's light comes from behind something tall.
uniform vec4 uShut; uniform float uAgainst;
uniform vec4 uYear, uAir, uLuna, uLand, uLunar, uFall, uDeck, uKind, uOval, uShape, uRoam;
uniform vec3 uGusts; uniform float uFlakes[${FLAKES.length}]; // how far sideways the gusts in what falls, the curtains of rain and the swirls of snow have gone, and the snowflakes at each depth
uniform vec4 uWaves; // how far the swell, first, and the gusts over the land, last, have run. The waves lie on the lake and follow uWave
uniform sampler2D uGround, uGlow, uBack, uClear, uHeap, uStorm, uHills, uWood, uFloor, uSky, uNear, uHome, uCamp, uBlaze, uInlet, uGrove, uFront, uScene, uFowl, uWild, uIsles, uStone, uLake, uBrink, uFen; uniform mat3 uTurn;
uniform float uOver;
const float SHORE = 0.36;
// The far shores' picture keeps two things in its last part under what it draws: how far under the horizon the water's
// edge is there, 1 for WATER_MOST, and how much of the sun is hidden. These are how far under SHORE each is read.
const float WATER_AT = -0.038, WATER_MOST = 0.04, HIDDEN_AT = -0.0525;
// The camp on the headland, to the north-north-east by the inlet: how far along the horizon from
// north the first of its two pines stands, how far apart they are, and how far under the horizon
// their feet are in the picture, which is how near they stand.
const float CAMP_X = 0.3, CAMP_SPAN = 0.28, CAMP_DEEP = 0.105;
// Its fire burns nearer than the pines: how far under the horizon, and where along it.
const float HEARTH_DEEP = 0.125, HEARTH_X = 0.5;
// The eye is 1.7 m over the ground, so a place X along the horizon and deep under it is X * 1.7 / deep
// metres across from the eye and 1.73 / deep away.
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

// Once round the horizon is ROUND picture heights, and a degree up is as far as a degree to the side: DEGREE. So everything in
// the sky stands as high over the shore as it does out of doors.
const float ROUND = 6.4, DEGREE = ROUND / 360.0;
float heightOf(float a) { return SHORE + (a + 0.833) * DEGREE; }
// How many degrees over the horizon a height in the picture is.
float degreesAt(float y) { return (y - SHORE) / DEGREE; }
// The camera turns to follow the sun. uLook is the way it faces, in picture heights round the
// horizon from north through east, and it goes on past a whole turn instead of starting again at 0, so
// what drifts (water, clouds, rain) never jumps.
uniform float uLook;
// How far the wind has carried the waves over the lake, east and north.
uniform vec2 uWave;
// The way one looks at x across the picture, 0 to 1 round the horizon from north through east.
float turnAt(float x) { return fract(uLook / ROUND + (x - 0.5) * uWide / ROUND); }
// Where across the picture, 0 to 1, a thing is that stands that way, the nearest way round.
float onScreen(float turn) { return 0.5 + (fract(turn - uLook / ROUND + 0.5) - 0.5) * ROUND / uWide; }
// How far to the side a lamp is that stands d picture heights along from here. The nearest way round, and once it is far behind the
// camera less and less, to nothing straight behind. Its light would leap from the one side of everything to the other there.
float sideOf(float d) { float n = d - ROUND * floor(d / ROUND + 0.5); return n * (1.0 - smoothstep(2.2, 3.2, abs(n))); }
// A place on something flat and level, the lake or the underside of the clouds, seen at x across the
// picture and r away: as east and north on that plane, so it stays where it is as the camera turns.
// Drawn on this plane a pattern keeps its perspective whichever way one looks. Laid on across the
// picture instead, and moved along as the camera turns, every row would move by its own amount, and
// the pattern would tear into streaks.
vec2 onLayer(float x, float r) { float b = (uLook / ROUND + (x - 0.5) * uWide / ROUND) * TAU; return r * vec2(sin(b), cos(b)); }
// The waves on the lake at P: how steeply the water rises to the east and to the north there, and how high it
// stands. The smallest are f to each step out over the water, and there are three sizes over them, each twice as
// large as the one before and less steep, by fall. f may be any number and change from place to place: a size fades out as
// the next fades in, so nothing is torn apart. Each size goes its own way and at its own pace, large waves faster, so they run
// through each other and what glints on them comes and goes.
// chop is how the smallest ones alone lean.
vec2 chop = vec2(0.0);
vec3 waves(vec2 P, float f, float fall) {
  float t = log2(max(f, 1e-4)), k = floor(t), w = t - k;
  vec3 got = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float n = k + 1.0 - float(i), s = exp2(n), b = n * 2.4, o = 0.45 * sin(n * 1.7), size = float(i) + w, on = min(1.0, size) * min(1.0, 4.0 - size) * exp2(1.1 - fall * size);
    mat2 turned = mat2(cos(b), sin(b), -sin(b), cos(b));
    vec2 q = turned * (P - 0.5 * exp2(-0.3 * n) * mat2(cos(o), sin(o), -sin(o), cos(o)) * uWave) * s + 17.0 * n, j = floor(q), u = q - j, v = u * u * (3.0 - 2.0 * u);
    vec4 h = texelFetch(uHash, ivec2(j) & 255, 0);
    vec2 m = mix(h.xz, h.yw, v.x);
    vec2 g = vec2(mix(h.y - h.x, h.w - h.z, v.y), m.y - m.x) * 6.0 * u * (1.0 - u) * turned;
    got += on * vec3(g, mix(m.x, m.y, v.y) - 0.5);
    chop += g * (i == 0 ? w : i == 1 ? 1.0 - w : 0.0);
  }
  return got * vec3(1.0, 1.0, 0.6);
}
// The way to the sun at a minute, 0 to 1 round from north through east.
float sunTurn(float minute) {
  float h = (minute - uNoon) / 1440.0 * TAU;
  return fract(0.5 + atan(sin(h), uLat.x * cos(h) - uLat.y * uDec.x / uDec.y) / TAU);
}
// The near point stands to the southeast: this is the way to its foot, and cape how far that is from the picture's left edge.
const float CAPE = 0.336;
// The two long points on the far shore: one to the north-west, where the sun sets at midsummer just to its right, and one
// to the north-east, where it rises.
const float ISLE_A = 0.83, ISLE_B = 0.14;
float cape;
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
// The picture is drawn, not photographed: light turns to shade at an edge one can see, as with a brush.
float crisp(float x) { return smoothstep(0.42, 0.58, x); }
void lay(inout vec4 c, vec3 ink, float on) { c = mix(c, vec4(ink, 1.0), on); }
// The light of the camp fire just now, where pines grow to camp under: it flickers, burns lower in
// rain, and is little against daylight. Asked for after the light of the hour is known.
vec3 hearth() {
  return vec3(1.0, 0.46, 0.14) * (1.0 - 0.4 * uFall.x) * (0.72 + 0.3 * noise(vec2(steadily(330.0), 3.0)) + 0.14 * noise(vec2(steadily(910.0), 7.0))) * (1.0 - 0.85 * day) * step(0.5, uLand.y * (1.0 - uLand.w));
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

/** Where the sun reaches what grows on the headland, which its ground, its bushes and its ferns all go by. */
const SUNFALL = `// A place on the headland, in metres east and north of the eye, by where it is along the horizon and how far under it.
vec2 onGround(float X, float deep) { float b = X / ROUND * TAU; return 1.73 / deep * vec2(sin(b), cos(b)); }
// The way to the sun along the ground from where one stands.
vec2 sunward() { float b = turnAt(sun.x) * TAU; return vec2(sin(b), cos(b)); }
// How much of the sun comes down between the crowns at a place, 0 to 1. A high sun makes round patches, and a low one long
// bars of light and shade that run straight away from it. The crowns move a little.
float sunfall(vec2 P) {
  vec2 s = sunward();
  vec2 q = vec2(dot(P, vec2(s.y, -s.x)), dot(P, s) * mix(0.13, 1.0, smoothstep(3.0, 40.0, a))) + 0.05 * vec2(sin(inTime(0.5)), cos(inTime(0.37)));
  return smoothstep(0.3, 0.52, 0.72 * noise(q * 0.8 + 40.0) + 0.28 * noise(q * 2.3 + 9.0));
}
// How much the sun lights something that faces n: across to the right, up, and toward the eye. A leaf also lets
// it through from behind, by thin.
float facing(vec3 n, float X, float thin) {
  float b = turnAt(sun.x) * TAU - X / ROUND * TAU, e = radians(max(a, 1.0));
  vec3 s = vec3(sin(b) * cos(e), sin(e), -cos(b) * cos(e));
  return min(smoothstep(-0.05, 0.75, dot(normalize(n), s)) + thin * max(-s.z, 0.0), 1.3);
}
`;

const FLOOR = `// Lingonberry and blueberry cover the ground, knee high, in low mounds, row in front of row. This is row r
// at a place Xs along the horizon and under it in the picture. A mound stands up from the ground, so as the head
// moves the whole of it slides as far as its foot. Returns how far inside a mound that is, in picture heights,
// and in g how far up it is, its leaves there, if it is blueberry, and how tall the row is. mid_ is how far off its middle is.
float mid_;
float rowOf(float inl) { return floor(log2(inl + 0.02) * 6.0); }
float growth(float Xs, float under, float r, out vec4 g) {
  float near_ = exp2(r / 6.0), foot_ = near_ - 0.02, X = Xs + asideOf(foot_), inl = under - foot_ * uHead.y * HEAD_UP, tall = 0.2 * near_, wide_ = 1.6 * tall;
  float cell = X / wide_ + 7.3 * hash(vec2(r, 201.0)), i = floor(cell), h = hash(vec2(i, r + 211.0)), aside = cell - i - 0.5;
  mid_ = -aside * wide_;
  vec2 foot = vec2(mid_ + X, 1.0) * vec2(1.7, 1.73) / near_;
  g = vec4(0.0);
  // Not where rock lies bare, and not where one walks by the fire.
  float bare = noise(foot * 0.45 + 3.0) - 0.3 - 0.12 * h;
  if (bare < 0.0 || length(foot - vec2(HEARTH_X * 1.7, 1.73) / HEARTH_DEEP) < 2.7) return -1.0;
  float leaf_ = noise(vec2(X / tall * 11.0, inl / tall * 13.0) + h * 20.0), v = (near_ - 0.02 - inl) / tall - 0.25 * fract(h * 31.0);
  // Each is ragged with leaves above, and rounded in under itself at the foot.
  // It comes all the way down at its sides, or it would be cut off straight where the next one is missing or lower.
  float dome = (0.55 + 0.3 * h) * (1.0 - 4.2 * aside * aside) + (leaf_ - 0.5) * 0.35;
  g = vec4(v / max(dome, 0.2), leaf_, step(0.5, noise(foot * 0.2 + 20.0)), tall);
  return min(dome - v, v + 0.25 - 1.3 * aside * aside + (leaf_ - 0.5) * 0.3) * tall;
}
`;

/** The near point: spruces in tiers that narrow upward, and two birches that show the
 *  season. Returns light and cover. At 0, 0 is the left edge
 *  and the water. */
const POINT = `${GROWN_TREES}// The ground rises to a knoll where the big trees stand.
float knoll(float x) { return 0.012 * bell((x - 0.06) / 0.2); }
// Low growth, one plant to a place and some places bare: a young spruce in tiers or a low ragged juniper, no two
// as tall or as wide, and none quite in the middle of its place.
float sprig(float x, float s) {
  float i = floor(x), h = hash(vec2(i, s)), g = hash(vec2(i, s + 1.0));
  float d = abs(fract(x) - 0.5 - (h - 0.5) * 0.36) / (0.13 + 0.18 * g);
  return step(0.36, fract(h * 7.3)) * (0.25 + 0.75 * h * h) * (g > 0.6 ? 0.24 * sqrt(max(0.0, 1.0 - d * d)) * (0.6 + 0.4 * fract(d * 4.0 + h * 9.0)) : max(0.0, 1.0 - d + 0.2 * (fract(d * 6.0) - 0.7) * step(0.05, d)));
}
vec4 shore(vec2 p, float soft) {
  edge = uPixel / K * (0.8 + soft * 3.0);
  float x = p.x, y = p.y;
  // The camera looks toward the sun, so the point is seen against the light: side is how far round
  // to one side the sun stands from here, 0 right behind and 1 or -1 straight out to the right or
  // the left. Only the edge toward the sun is lit, a thin rim when the sun is behind and more the
  // further round it is. A high sun lights the tops as well.
  float side = sin(clamp(sideOf(sun.x * uWide - cape - x * K) / ROUND * TAU, -1.57, 1.57));
  float toSun = clamp(side * 6.0, -1.0, 1.0), behind = 1.0 - abs(side), high = smoothstep(12.0, 45.0, a);
  // Light that comes through from behind is stronger than light thrown back: the rim glows.
  float glow = 1.0 + 1.6 * behind * (1.0 - high);
  // How far round the sun is, for which edge of a tree is the lit one and for how much of its side is.
  float round_ = smoothstep(0.0, 0.25, abs(side)), aside = smoothstep(0.1, 0.5, abs(side));
  vec3 air_ = mix(low, top, 0.4);
  vec4 c = vec4(0.0);
  float land = landAt(x);
  // Grass and heather stand up along its top, where snow does not lie over them.
  float bank = (0.006 + 0.016 * one(x * 14.0 + 2.0) + 0.006 * one(x * 47.0) + knoll(x) + 0.0035 * row(x * 190.0) * (1.0 - uYear.x)) * land - 0.0015;
  // Snow in shade has the colour of the sky over it, as on the lake. The camera looks toward the
  // sun, so most of the snow one sees on the point is in shade.
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  // The boughs shiver in a gust.
  float here = gustAt(cape + x * K);
  float rag = noise(p * vec2(260.0, 420.0) + vec2(here * here * 0.5 * sin(inTime(9.0) + y * 70.0), 0.0));
  // Low growth under the trees, young spruce and juniper, so the point is a wood and not a row of trees.
  // It grows in thickets with open ground between them, thickest under the big trees.
  float thicket = max(smoothstep(0.3, 0.65, one(x * 9.0 + 3.0)), bell((x - 0.1) / 0.14));
  float brush = (0.006 + 0.011 * one(x * 37.0) + knoll(x) + 0.026 * max(sprig(x * 46.0, 41.0), 0.6 * sprig(x * 97.0 + 0.3, 47.0)) * (0.25 + 0.75 * thicket))
    * (1.0 - smoothstep(0.19, 0.31, x)) * smoothstep(0.02, 0.3, land) * uLand.y * (1.0 - uLand.w);
  //<trees
  for (int i = 0; i < 12; i++) {
    float n = float(i), h = hash(vec2(n, 5.0));
    float back = step(n, 4.5);
    float at = back > 0.0 ? n * 0.052 + 0.026 * h : (n - 5.0) * 0.04 - 0.012 + 0.016 * h;
    float tall = (back > 0.0 ? 0.13 + 0.09 * h : (0.09 + 0.18 * hash(vec2(n, 9.0))) * (1.0 - 0.07 * (n - 5.0))) * uLand.y;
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
    // No spruce is quite straight. The trees at the back are seen through more air than those in front.
    off -= tall * 0.05 * (hash(vec2(n, 21.0)) - 0.5) * sin(t * 2.4 + h * 6.0);
    float turned = fract(h * 13.0) < 0.5 ? -1.0 : 1.0;
    grown(c, vec2(off * turned / (tall * (0.85 + 0.3 * fract(h * 7.0))), t), SPRUCE, floor(fract(h * 5.0) * 3.0), uPixel / (K * max(tall, 0.001)), toSun * aside * turned, behind, shade_, air_, back * (0.14 + 0.1 * h) + (1.0 - back) * 0.07 * fract(h * 7.3), h);
  }
  //trees>
  //<front
  // The low growth stands in front of the stems. Each plant is lighter at its top, where the sky
  // reaches it, and snow lies on top of every one of them.
  float grew = y / max(brush, 0.001);
  float capped = uYear.x * smoothstep(0.35, 0.8, grew + (rag - 0.5) * 0.5);
  vec3 scrub = mix(vec3(0.05, 0.11, 0.085), vec3(0.085, 0.14, 0.06), one(x * 61.0 + 9.0)) * (0.5 + 0.6 * smoothstep(0.1, 1.0, grew)) * (0.9 + 0.2 * rag);
  lay(c, mix(lit(scrub, 0.2 + 0.45 * high * grew + 0.5 * behind * (1.0 - high) * smoothstep(0.7, 1.0, grew)), mix(shade_, white, 0.3) * 0.92, capped * 0.85), under(y - brush) * smoothstep(0.0, 0.0015, brush));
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
    vec2 s = vec2(x - at - tall * 0.1 * bent(cape + at * K, 0.3 + 0.4 * n) * up * up, y - 0.008) / tall_;
    if (s.y < 0.0 || s.y > 1.05 || tall < 0.002) continue;
    s += 0.0016 * min(1.0, uFall.z * 3.0) * sin(inTime(3.1) + s.yx * 110.0) * smoothstep(0.3, 0.45, s.y);
    float turned = n * 2.0 - 1.0;
    grown(c, vec2(s.x * turned, s.y), BIRCH, n, uPixel / (K * tall_), toSun * aside * turned, behind, shade_, air_, 0.0, 0.3 + 0.4 * n);
  }
  // Snow on the ground is in shade at the foot of the bank and catches the light on its top.
  // The bank faces the eye and not the sun: its top catches the light, the rest only when the sun is high or well round to the side.
  float crest = smoothstep(0.55, 1.0, y / max(bank, 0.001));
  vec3 earth = mix(lit(mix(vec3(0.1, 0.15, 0.06), leaf * 0.6, 0.45) * (0.7 + 0.6 * rag) * (0.82 + 0.36 * one(x * 29.0 + 4.0)), 0.12 + 0.3 * max(high, abs(side)) + 0.4 * crest), mix(shade_, white, 0.1 + 0.25 * max(high, abs(side)) + 0.55 * crest), uYear.x);
  // Where there is no land there is no shoreline either.
  lay(c, earth, under(y - bank) * smoothstep(-0.0015, 0.0, bank));
  // In places the bank is cut away, and the rock under it shows in ledges, wet at the water. In others the turf goes all the way down.
  if (uLand.w < 0.5 && y < bank) {
    float bare = crisp(one(x * 12.0 + 6.0) * 1.3 - 0.05), upto = bank * (0.35 + 0.5 * one(x * 31.0 + 8.0));
    float slab_ = crisp(noise(vec2(x * 60.0 + 9.0, y * 330.0 + 2.0 * one(x * 40.0)) + 3.0));
    vec3 ledge = lit(mix(vec3(0.17, 0.15, 0.14), vec3(0.44, 0.4, 0.38), slab_) * mix(0.45, 1.0, smoothstep(0.0005, 0.003, y)), 0.12 + 0.45 * max(high, abs(side)));
    ledge = mix(ledge, mix(shade_, white, 0.35), uYear.x * (0.25 + 0.6 * slab_));
    lay(c, ledge, under(y - upto) * bare * smoothstep(-0.0015, 0.001, bank));
    lay(c, lit(vec3(0.05, 0.04, 0.03), 0.1), 0.6 * (1.0 - bare) * (1.0 - uYear.x) * under(y - 0.003 - 0.002 * one(x * 90.0)) * smoothstep(-0.0015, 0.001, bank));
  }
  // A dead birch has fallen out over the water from the end of it, and reeds stand in the sound.
  if (uLand.w < 0.5 && uLand.y > 0.0) {
    vec2 l0 = vec2(0.3, 0.012), l1 = vec2(0.405, 0.001), ld = l1 - l0, lo = vec2(x, y) - l0;
    float lt = clamp(dot(lo, ld) / dot(ld, ld), 0.0, 1.0);
    lo -= ld * lt; lo.y -= 0.004 * sin(lt * 3.1);
    float twig_ = abs(x - 0.352 - (y - 0.0095) * 0.7) + 9.0 * max(0.0, max(0.008 - y, y - 0.021)), lr = mix(0.0024, 0.001, lt);
    float log_ = min(length(lo) - lr, twig_ - 0.0006);
    lay(c, mix(lit(vec3(0.5, 0.47, 0.43) * (0.55 + 0.5 * crisp(0.5 + lo.y / lr)), 0.35), white * 0.9, uYear.x * step(0.0, lo.y)), under(log_));
    float rx = (x + 0.2) / 0.0032 + 0.6 * here * sin(inTime(1.1) + x * 60.0) * y * 20.0, ri = floor(rx), rh = hash(vec2(ri, 271.0)), rl = (ri + 0.5) * 0.0032 / 0.055;
    if (abs(rl) < 1.0) lay(c, lit(mix(vec3(0.2, 0.28, 0.09), vec3(0.5, 0.4, 0.22), max(max(uYear.y, uYear.z), uYear.x)), 0.35), under(abs(rx - ri - 0.5 - (rh - 0.5) * (0.6 + 30.0 * y)) * 0.0032 - 0.0005) * step(y, (0.01 + 0.018 * rh) * (1.0 - rl * rl)));
  }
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
  //front>
  return c;
}`;

const GROUND_AT = `// How high in the picture the headland's ground reaches, u turns from north and X picture heights
// along the horizon from it. To the north it goes to the horizon. Out along the shores the
// waterline comes nearer, until at last the lake is at one's feet.
float groundAt(float u, float X) {
  float out_ = smoothstep(0.095, 0.21, u);
  return (SHORE + 0.004 + 0.004 * one(X * 5.0 + 2.0)) * (1.0 - pow(out_, 1.5)) - out_ * (1.0 - out_) * 4.0 * (0.012 * one(X * 11.0) + 0.04 * one(X * 5.3 + 5.0) + 0.07 * one(X * 2.2 + 1.0)
    // Small bays and points, or the shore would be drawn with a ruler.
    + 0.085 * (one(X * 11.0 + 3.0) - 0.5) + 0.03 * (one(X * 27.0) - 0.5) + 0.01 * (one(X * 71.0) - 0.5));
}
// How far out from north the inlet's shore is, that far under the horizon, on its west side (0) and its
// east side (1). Each has bays and points of its own, that close up toward the horizon as they should.
float inletAt(float d, float side) {
  float z = log2(d + 0.012) * 2.2 + side * 13.0;
  return mix(mix(0.05, 0.034, smoothstep(0.1, 0.14, d)), mix(0.1, 0.03, smoothstep(0.04, 0.092, d)), side) * sqrt(clamp((0.185 - d) / 0.04, 0.0, 1.0)) * (0.76 + 0.24 * one(z + 2.0) + 0.1 * one(z * 3.1 + 9.0));
}
// If a tree whose foot is that far under the horizon would stand out in it.
bool drowned(float at, float d) { return abs(at) < ROUND * (at < 0.0 ? mix(0.052, 0.036, smoothstep(0.1, 0.14, d)) : mix(0.106, 0.034, smoothstep(0.04, 0.092, d))) && d < 0.185; }
// The same at a place across. The near end winds in and out too, and is ragged with what grows there.
float shoreAt(float X, float d) {
  return inletAt(d + (0.046 * (one(X * 9.0 + 5.0) - 0.5) + 0.014 * (one(X * 31.0 + 2.0) - 0.5) + 0.003 * (one(X * 150.0) - 0.5)) * smoothstep(0.11, 0.165, d), step(0.0, X));
}
`;
/** The headland one stands on. Its tip points south, so the lake lies open that way, and the land
 *  is behind one, to the north: ground from one's feet to a spruce forest, pines on the way there
 *  and out along both shores, and due north a gap in the forest where an inlet runs in, so the
 *  midnight sun and the low northern sky are seen through it. Returns light and cover. */
const HOME = `// How far round from north a way is, in turns: -0.5 to 0.5, with east above 0.
float northOf(float t) { return fract(t + 0.5) - 0.5; }
${GROWN_TREES}${GROUND_AT}//<floor
// Where along the shore there is a beach, 0 to 1.
float beachAt(float X) { return smoothstep(0.7, 0.82, one(X * 4.3 + 12.0)); }
${FLOOR}//floor>
//<front
// A pine that stands at a place along the horizon, with its foot at a height in the picture. The
// stem is bare most of the way up: grey bark in plates at the foot, thin and red higher up, wider
// where the roots go out, with a dead stub or two left of the boughs it has shed. The crown is open:
// a few crooked red limbs that go out and up, each ending in a flat pad of needle sprays, some pads
// behind the stem and some in front of it, with the sky seen between and through them.
// Of those that are grown, which_ stands here.
void pine(inout vec4 c, float X, float y, float at, float foot, float tall, float h, float g2, float which_, float toSun, vec3 shade_) {
  float t = (y - foot) / tall;
  if (t < -0.05 || t > 1.08) return;
  // No pine is quite straight, and its top sways.
  // The wind is asked once for the tree and once more for its boughs, which do not all go with the stem.
  float bend = bent(at - uLook, h), bough = bent(at - uLook + 0.37, g2);
  float tt = max(t, 0.0), off = X - at - tall * ((g2 - 0.5) * (0.1 * sin(tt * 2.6 + h * 6.0) + 0.12 * tt) + 0.034 * bend * tt * tt);
  if (abs(off) > tall * 0.39) return;
  // The stem widens where it goes into the ground, and its roots go out over the rock: a few
  // ridges that reach further down and out than the hollows between them. In the crown it gives
  // its wood to the limbs and is soon thin.
  float base = tall * 0.017, rootward = exp(-tt * 42.0) * (0.75 + 0.5 * sin(sign(off) * 1.9 + h * 17.0)) * (1.0 - 0.75 * uYear.x), halfw = base * (1.0 - 0.5 * tt) * (1.0 - 0.8 * smoothstep(0.64, 0.95, tt)) * (1.0 + 0.8 * rootward * rootward + 0.3 * rootward), nx = off / halfw;
  // One sees the foot from above, so its near side is lowest in the picture, and the roots at the sides end in points on the ground.
  float ridge = 0.5 + 0.5 * cos(nx * 7.0 + h * 6.0 + 1.8 * sin(nx * 2.0 + g2 * 5.0)), toe = base * 1.25 * sqrt(max(0.0, 1.0 - 0.8 * nx * nx)) * (0.1 + 0.9 * ridge * (0.6 + 0.4 * sin(nx * 3.0 + h * 9.0)));
  // Grass stands up in front of it.
  float blades = base * (0.9 * noise(vec2(off / base * 1.3, h * 9.0)) + 1.5 * row(off / base * 1.9 + h * 50.0) * noise(vec2(off / base * 1.1 + 7.0, h * 5.0)));
  // What stands on the ground darkens it close by.
  if (t < 0.06) lay(c, vec3(0.0), (0.5 - 0.32 * uYear.x) * exp(-(off * off / (base * base * 22.0) + (y - foot) * (y - foot) / (base * base * 2.5))));
  float high = smoothstep(8.0, 40.0, a), stemOn = 0.0;
  // The dead stubs of boughs it has shed, grey and broken off, come out from behind its edge.
  for (int j = 0; j < 2; j++) {
    float m = float(j), sd = fract(h * 9.0 + m * 0.5) > 0.5 ? 1.0 : -1.0, long_ = tall * (0.018 + 0.022 * fract(g2 * 7.0 + m));
    vec2 r = vec2(off * sd, y - foot - tall * (0.42 + 0.12 * m + 0.1 * fract(h * (5.0 + m))));
    float along = clamp(r.x / long_, 0.0, 1.0);
    float mid = r.y - r.x * 0.38;
    lay(c, lit(vec3(0.36, 0.25, 0.19), 0.3), under(abs(mid) - tall * 0.0027 * (1.0 - 0.45 * along)) * step(0.0, r.x) * under(r.x + 1.6 * mid - long_ * (0.8 + 0.2 * step(0.0, mid))));
  }
  if (abs(nx) < 1.3 && t < 0.7) {
    // Bark in thick plates near the ground, taller than wide and with dark cracks round each, and thin, red and flaking higher up.
    // They lie in columns round the stem, so they are narrower toward its edges, and each column is shifted against the next.
    float yy = y / tall, plate = noise(vec2(nx * 2.6 + h * 7.0, yy * 16.0)), round2 = asin(clamp(nx, -1.0, 1.0)) * 1.9 + 0.28 * sin(yy * 21.0 + h * 9.0) + 0.5 * plate;
    float column = floor(round2), long2 = yy * 19.0 * (0.8 + 0.5 * hash(vec2(column, h * 40.0))) + 7.0 * hash(vec2(column, 3.0)) + 0.9 * plate;
    vec2 in_ = abs(vec2(fract(round2), fract(long2)) - 0.5);
    float wide_ = 0.06 + 1.6 * uPixel / halfw, flake = noise(vec2(nx * 2.0 + h * 3.0, yy * 60.0));
    float furrow = smoothstep(0.5, 0.5 - 2.0 * wide_, in_.x) * smoothstep(0.5, 0.42, in_.y), slab_ = hash(vec2(column, floor(long2)));
    // Each plate is lighter along the edge that is toward the light.
    vec3 old = mix(vec3(0.24, 0.185, 0.165), vec3(0.45, 0.36, 0.31), slab_) * (0.22 + 0.78 * furrow) * (0.8 + 0.4 * noise(vec2(nx * 9.0, yy * 90.0)));
    old *= 1.0 + 0.45 * smoothstep(0.2, 0.4, (fract(round2) - 0.5) * toSun) * furrow;
    // The thin bark comes off in papery flakes, and where one has gone it is pale.
    vec3 young = mix(vec3(0.6, 0.31, 0.15), vec3(0.8, 0.52, 0.29), 0.6 * smoothstep(0.58, 0.66, flake));
    // Grey scales of the old bark hold on here and there, fewer the higher up, each with its shadow under it.
    float scale_ = noise(vec2(nx * 4.2 + h * 11.0, yy * 66.0)), hold = 0.5 + 0.34 * smoothstep(0.3, 0.68, t);
    young = mix(young * (1.0 - 0.4 * smoothstep(hold - 0.09, hold, scale_)), vec3(0.45, 0.28, 0.19), 0.6 * smoothstep(hold, hold + 0.05, scale_));
    vec3 bark = mix(young, old, 1.0 - smoothstep(0.2, 0.52, t + (plate - 0.5) * 0.06 + (scale_ - 0.5) * 0.2));
    // Between the roots it is dark, and moss grows up the foot.
    bark *= 1.0 - 0.45 * (1.0 - ridge) * rootward;
    bark = mix(bark, vec3(0.1, 0.17, 0.06), (1.0 - uYear.x) * smoothstep(0.03, -0.01, t + (plate - 0.5) * 0.04) * 0.55);
    // Round: darker toward both edges, and lit on the side the sun is on. With a low sun behind it,
    // both its edges catch the light.
    float round_ = 0.45 + 0.5 * crisp(1.3 - abs(nx - 0.25 * toSun));
    // With a low sun behind it most of it is in shade, and only a narrow edge toward the sun is bright.
    float back_ = exp(-1.2 * abs((sun.x - vAt.x) * uWide)) * (1.0 - high) * smoothstep(-2.0, 3.0, a), lit_ = mix(smoothstep(-0.1, 1.0, nx * toSun), 1.3 * smoothstep(0.5, 0.95, nx * toSun), back_);
    bark *= 1.0 - 0.6 * back_ * (1.0 - min(lit_, 1.0));
    vec3 stem = lit(bark * (0.4 + 0.6 * round_), 0.06 + 1.1 * lit_ * round_ + 0.55 * (1.0 - abs(toSun)) * (1.0 - high) * smoothstep(0.45, 1.0, abs(nx)));
    // The camp fire lights the side toward it of those that stand further off. The two by it have their light from there.
    if (abs(at - HEARTH_X) > 0.3 && t < 0.5) stem += bark * vec3(2.3, 1.06, 0.32) * (1.0 - 0.85 * day) * smoothstep(0.35, 0.95, nx * sign(HEARTH_X - at)) * exp(-1.6 * abs(at - HEARTH_X)) * (1.0 - smoothstep(0.1, 0.45, t));
    // In snow it goes down behind the drift that is laid over it below, and close over that it is in blue shade.
    stem = mix(stem, shade_ * 0.5, 0.5 * uYear.x * (1.0 - smoothstep(base * 0.4, base * 2.4, y - foot)));
    lay(c, stem, under(abs(off) - halfw) * step(t, 0.7) * mix(under(foot - toe - y + blades), under(foot - y), uYear.x));
  }
  // Snow lies heaped against its foot, higher on one side, and runs out over the ground.
  if (uYear.x > 0.01 && t < 0.06) {
    float m = off / base, up_ = h > 0.5 ? 1.0 : -1.0, lump = noise(vec2(m * 1.7 + h * 20.0, 2.0));
    float heap = base * ((1.0 + 0.3 * up_ * clamp(m, -1.5, 1.5) + 0.7 * lump) * exp(-m * m * 0.14) - 0.12), up = y - foot;
    lay(c, mix(shade_ * 0.92, mix(shade_, white, 0.28), smoothstep(-0.7, 0.0, (up - heap) / base)), uYear.x * under(up - heap) * smoothstep(-1.4, -0.1, up / base) * smoothstep(4.2, 2.0, abs(m)));
  }
  if (t < 0.44) return;
  // The crown gives in the wind, its outer parts the most, and they nod as they go.
  vec2 q = vec2(off / tall, t);
  float give = 0.011 * mix(bend, bough, 0.5 + 0.5 * sin(q.y * 9.0 + h * 20.0)) * (0.35 + abs(q.x) * 5.0) * smoothstep(0.2, 0.6, t), turned = g2 < 0.5 ? -1.0 : 1.0;
  q += give * vec2(-0.8, 0.7 * clamp(q.x * 20.0, -1.0, 1.0)) + 0.0007 * min(1.0, uFall.z * 3.0) * sin(inTime(2.3) + q.yx * 90.0) * smoothstep(0.1, 0.3, t);
  grown(c, vec2(q.x * turned / mix(1.0, 0.92 + 0.2 * fract(h * 5.0), smoothstep(0.012, 0.06, abs(q.x))), q.y), PINE, which_, uPixel / tall, turned * toSun, exp(-1.2 * abs((sun.x - vAt.x) * uWide)), shade_, mix(low, top, 0.35), 0.0, fract(h * 11.0));
}
//front>
//<trees,wood
// A row of spruces, one to a place cw wide. Only the three nearest can reach this pixel. Their feet
// are drop.x to drop.x + drop.y under the horizon, they are size.x to size.x + size.y tall, and they
// stand where u, in turns from north, is within the window. They are drawn from the furthest off to the nearest.
void spruces(inout vec4 c, float X, float y, float cw, float salt, vec2 drop, vec2 size, vec4 window, float trees, float toSun, vec3 shade_, vec3 air_, float haze) {
  float cell = floor(X / cw), last = -1.0;
  // The wind is asked once for the row here, not once for each tree: that is far less to build.
  float bendS = bent(X - uLook, fract(salt * 0.37));
  for (int j = 0; j < 3; j++) {
    float nn = 0.0, h = 2.0;
    for (int k = -1; k < 2; k++) {
      float m = cell + float(k), h_ = hash(vec2(m, salt));
      if (h_ > last && h_ < h) { h = h_; nn = m; }
    }
    last = h;
    if (h > 1.5) break;
    float g2 = hash(vec2(nn, salt + 1.0)), at = (nn + 0.5 + (h - 0.5) * 0.6) * cw, ua = abs(at) / ROUND;
    float there = smoothstep(window.x, window.y, ua) * (1.0 - smoothstep(window.z, window.w, ua));
    // Out on the open ground they are few.
    if (haze == 0.0 && there < 0.25 + 0.6 * hash(vec2(nn, salt + 2.0))) continue;
    float tall = (size.x + size.y * g2) * (haze == 0.0 ? (at < 0.0 && size.x > 0.1 ? 0.8 : 1.0) : there) * trees, /* the birds' perches in wildlife.ts are as high */ deep_t = drop.x + drop.y * h;
    if (drowned(at, deep_t)) continue;
    // At the ends of the row the spruces dwindle to nothing, and one of no height is not drawn.
    if (tall < 0.004) continue;
    float t = (y - SHORE + deep_t * (1.0 + uHead.y * HEAD_UP)) / tall;
    if (t < -0.04 || t > 1.02) continue;
    // A spruce bends from the foot in the wind, its top the most, and its boughs lift and sink at their ends.
    float off = (X - at + asideOf(deep_t)) / tall - 0.035 * bendS * (0.6 + 0.8 * h) * t * t, turned = fract(g2 * 7.0) < 0.5 ? -1.0 : 1.0;
    // A small one that has come up in the open is broad for its height.
    grown(c, vec2(off * turned / ((0.9 + 0.25 * fract(h * 9.0)) * (size.x < 0.05 ? 1.35 + 0.5 * g2 : 1.0)), t + 0.05 * abs(off) * bendS), SPRUCE, floor(fract(h * 5.0 + g2) * 3.0), uPixel / tall, toSun * turned, exp(-1.2 * abs((sun.x - vAt.x) * uWide)), shade_, air_, haze + (haze == 0.0 ? 0.07 : 0.2) * (1.0 - h), h);
  }
}
//trees,wood>
//<wood
// Birches at the forest's edge, green, yellow in autumn, and in winter bare, and in front of them young pines of all
// heights. Both go through one loop, as every place that draws a tree is much to build.
void birches(inout vec4 c, float X, float y, float trees, float toSun, vec3 shade_, vec3 air_) {
  for (int k = 0; k < 6; k++) {
    bool birch = k < 3;
    float cw = birch ? 0.16 : 0.15, salt = birch ? 91.0 : 81.0, nn = floor(X / cw) + float(birch ? k - 1 : k - 4), h = hash(vec2(nn, salt)), g2 = hash(vec2(nn, salt + 1.0));
    float at = (nn + 0.5 + (h - 0.5) * 0.7) * cw, ua = abs(at) / ROUND;
    if (smoothstep(birch ? 0.04 : 0.03, birch ? 0.06 : 0.05, ua) * (1.0 - smoothstep(0.1, birch ? 0.15 : 0.16, ua)) * trees < (birch ? 0.35 + 0.6 * g2 : 0.45 + 0.5 * hash(vec2(nn, 83.0)))) continue;
    float deep_t = birch ? 0.022 + 0.02 * g2 : 0.018 + 0.03 * g2, tall = (birch ? 0.27 + 0.18 * h : deep_t * (3.4 + 4.6 * h * h)) * trees, t = (y - SHORE + deep_t * (1.0 + uHead.y * HEAD_UP)) / tall;
    if (t < -0.03 || t > 1.05 || drowned(at, deep_t)) continue;
    float off = (X - at + asideOf(deep_t)) / tall - (birch ? 0.06 : 0.03) * bent(at - uLook, h) * t * t, turned = g2 < 0.5 ? -1.0 : 1.0;
    // A birch's leaves are never still: they shiver in what wind there is.
    vec2 q = vec2(off * turned, t) + (birch ? 0.0016 : 0.0005) * min(1.0, uFall.z * 3.0) * sin(inTime(3.1) + vec2(t, off) * 110.0) * smoothstep(0.3, 0.45, t);
    grown(c, q, birch ? BIRCH : YOUNG, step(0.5, h), uPixel / tall, toSun * turned, exp(-1.2 * abs((sun.x - vAt.x) * uWide)), shade_, air_, 0.09, g2);
  }
}
//wood>
// How much of this place the rock to the west-south-west covers, 0 to 1. What is only seen under the water there counts for nothing.
float rockyAt(vec2 p) { return smoothstep(0.9, 1.0, textureLod(uBrink, HERE(p), 0.0).a); }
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
  float dense = (X < 0.0 ? smoothstep(0.05, 0.062, u) : smoothstep(0.098, 0.11, u)) * (1.0 - smoothstep(0.1, 0.15, u)) * trees;
  float toSun = clamp(sideOf((sun.x - p.x) * uWide) * 3.0, -1.0, 1.0);
  vec3 shade_ = mix(white, top * 1.15, 0.55), air_ = mix(low, top, 0.35);
  float rag = noise(vec2(X * 190.0, y * 300.0));
  float lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  //<trees
  c = textureLod(uFloor, HERE(p), 0.0);
  //trees>
  //<floor
  // The forest behind: far in it one sees only the dark between the trees, paler with the air in front of
  // it. The wood ends where the headland's ground leaves the horizon.
  float thick = dense * (1.0 - smoothstep(0.088, 0.104, u));
  if (thick > 0.0 && up > -0.012) {
    float top_ = thick * (0.03 + 0.03 * one(X * 3.0) + 0.012 * noise(vec2(X * 160.0, 3.0)));
    lay(c, mix(lit(mix(vec3(0.035, 0.07, 0.056), mix(shade_, white, 0.25), 0.3 * uYear.x), 0.12), air_, 0.45), under(up - top_));
  }
  // The ground, with the inlet cut into it. In the gap the ground stops short of the horizon, so
  // the lake beyond shows as a strip there, and the inlet runs out into it.
  // Out along the shores the line runs nearly straight at the eye, so what winds along the horizon hardly shows in it. There it winds
  // to the sides as well, half a metre in and out, in small bays and points with a ragged edge.
  float along_ = log2(inl + 0.02) * 3.4 + 9.0 * step(0.0, X), Xw = X + inl * smoothstep(0.1, 0.14, u) * smoothstep(0.0, 0.03, inl) * (0.62 * (noise(vec2(along_, 7.0)) - 0.5) + 0.26 * (noise(vec2(along_ * 3.7, 19.0)) - 0.5) + 0.1 * (noise(vec2(along_ * 13.0, 31.0)) - 0.5));
  float gy = groundAt(abs(Xw) / ROUND, Xw) - (1.0 - smoothstep(0.022, 0.04, u)) * 0.011 * (0.7 + 0.6 * one(X * 9.0 + 4.0));
  // The waterline is uneven, the more so the nearer it is.
  gy += (0.001 + 0.075 * (SHORE - gy)) * (noise(vec2(X * 0.6 / (SHORE - gy + 0.02), 3.0)) - 0.5) * smoothstep(0.08, 0.11, u);
  // How steeply the waterline runs in the picture. It has to be asked for where every pixel has a waterline: next to one
  // that has none the answer is anything at all, and it showed as a dark line along the whole picture. So there is no
  // branch round all this for what is under the horizon. That also took a good deal longer to build. Each part has its own.
  float steep = dFdx(gy) / uPixel;
  // Its two shores run away from one, so in the picture they meet toward the horizon, and its near end is round.
  float wIn = shoreAt(X, inl);
  float inlet = under((u - wIn) * ROUND) * step(1e-4, wIn);
  // Where it is warm all year this shore is not drawn: its forest is one of spruce and pine.
  // How far out from the waterline this is, in metres on the ground, and less than 0 up on land. A metre is as wide
  // in the picture as on a shore that runs slantwise from one. By the slope of the line right here it would stand in stripes.
  float metre_ = length(vec2(inl * inl / 1.73, inl * 0.35)) + uPixel, open_ = 1.0 - uLand.x, wave = open_ * smoothstep(0.02, 0.4, uFall.z);
  vec2 G = vec2(X * 1.7, 1.73) / (inl + 0.02);
  // The water laps in and out along it when it blows, and lies still in a calm.
  // Snow lies out over the edge in lobes.
  float lap = wave * (0.1 * sin(inTime(1.3) + 9.0 * noise(G * 0.4)) + 0.05 * sin(inTime(2.9) + 14.0 * noise(G * 0.9 + 5.0))) + 0.6 * uYear.x * smoothstep(0.1, 0.22, inl) * (noise(G * vec2(2.2, 1.0)) - 0.5), out_ = u > 0.08 ? (y - gy) / metre_ - lap : -9.0;
  float land = under((y - gy - lap * metre_) / sqrt(1.0 + steep * steep)) * (1.0 - inlet) * (1.0 - uLand.w);
  // In stretches there is a little beach, and between them the turf goes out to the edge.
  // Far along the shore one no longer tells them apart.
  float close_ = smoothstep(0.07, 0.14, inl), sandy = beachAt(X) * close_, pebble = noise(G * vec2(13.0, 2.6));
  // To the west-south-west the bank meets bare rock and not the lake. There is no water over the rock, so nothing of it is laid there.
  float bare_ = up < 0.0 ? rockyAt(p) : 0.0, lake_ = open_ * (1.0 - bare_);
  // Moss and turf creep out over the rock, ragged, where the bank ends on it.
  land *= mix(1.0, smoothstep(0.0, 0.16, -out_ - 0.5 * noise(G * 2.3 + 4.0) - 0.25 * (1.0 - uYear.x) * noise(G * 7.0)), bare_);
  // It is laid in a little under the land too, or the bright lake would shine through at the very edge.
  if (up < 0.0 && bare_ < 1.0 && out_ > -0.3 && out_ < 7.0 && uLand.w < 0.5) {
    // Everything in it is broken up by the small waves, which lie level.
    float chop = noise(vec2(X * 60.0 + steadily(30.0), inl * 230.0 - steadily(110.0))) - 0.5, off_ = max(out_ + chop * (0.12 + 0.3 * wave), 0.0);
    // Close in one sees the bottom through the sky's own mirror image, brown as tea and never lighter than the lake, a long way
    // out from a beach and a short way from a bank.
    float down = off_ / mix(0.3, 0.8, sandy);
    vec3 bed = mix(vec3(0.17, 0.14, 0.08), vec3(0.3, 0.27, 0.19), sandy) * (0.6 + 0.8 * pebble), mirror_ = mix(low, top, 0.6);
    lay(c, 0.3 * lit(bed, 0.1) + mirror_ * vec3(0.36, 0.35, 0.31), mix(0.35, 0.65, smoothstep(0.04, 0.2, inl)) * exp(-down) * lake_);
    // The turf that hangs over the edge stands mirrored close under it, dark green and as uneven. Snow stands mirrored as pale as it is in the shade, and ice mirrors nothing.
    lay(c, mix(lit(vec3(0.03, 0.055, 0.015), 0.1) + mirror_ * 0.08, mix(mirror_, shade_, 0.6) * 0.9, uYear.x), 0.7 * lake_ * (1.0 - sandy) * (1.0 - smoothstep(-0.1, 0.34, off_ + 0.6 * chop - 0.16 * noise(G * 3.1 + 7.0))));
    // Small waves run in over the shallows, one after another, and are gone at the edge.
    float comes = sin(out_ * 13.0 + inTime(4.2) + 4.0 * noise(G * 0.6 + 2.0) + 5.0 * chop), near_ = wave * (1.0 - bare_) * close_ * exp(-1.1 * max(out_, 0.0)) * smoothstep(0.0, 0.15, out_) * smoothstep(0.35, 0.65, noise(vec2(X * 34.0 - steadily(40.0), inl * 60.0 + steadily(30.0))));
    lay(c, mirror_ * 1.08, 0.34 * near_ * smoothstep(0.3, 1.0, comes));
    lay(c, mirror_ * 0.35, 0.26 * near_ * smoothstep(0.2, 1.0, -comes));
    // The waterline: a thin dark wet edge, and here and there a fine line of light where the water stands against it.
    lay(c, lit(vec3(0.05, 0.04, 0.03), 0.1), 0.7 * lake_ * bell(out_ / 0.03));
    lay(c, mirror_, 0.45 * lake_ * bell((out_ - 0.05) / 0.015) * crisp(2.0 * noise(G * 5.0 + 0.6 * lap) - 0.7));
  }
  // The banks stand a little over the water and are dark in it.
  if (inlet > 0.0 && uLand.w < 0.5) {
    float off_ = (wIn - u) * ROUND / (0.012 + inl), wet_ = inlet * step(y, gy);
    // Close in one sees the brown bottom, then the bank's own dark mirror image.
    lay(c, lit(vec3(0.05, 0.06, 0.045), 0.1), mix(0.75, 0.3, smoothstep(0.07, 0.13, inl)) * wet_ * (1.0 - smoothstep(0.1, 0.75, off_)) * (1.0 - uLand.x));
    lay(c, lit(vec3(0.2, 0.15, 0.08), 0.2), mix(0.7, 0.45, smoothstep(0.07, 0.13, inl)) * wet_ * (1.0 - smoothstep(0.0, 0.22, off_)) * (1.0 - uLand.x));
    // Ice is white and broken where it has frozen to the land.
    lay(c, mix(shade_, white, 0.3), 0.6 * uLand.x * wet_ * (1.0 - crisp(off_ * 2.2 + 0.5 * noise(vec2(X, inl * 3.0) * 9.0 / (inl + 0.03)) - 0.1)));
  }
  // What grows at the edge hangs out over the water, so a little of the ground's cover is asked for outside it too, and more
  // where the shore is steep in the picture, or a bush would be cut off along it.
  if (land > 0.0 || (out_ > 0.0 && y - gy < 0.22 * (inl + 0.02) * (1.0 + abs(steep)) && uLand.w < 0.5)) {
    // Rock that the ice wore smooth, with moss, heather and blueberry in its hollows, seen along the ground.
    float far_ = 1.0 / (inl + 0.045);
    vec2 g = onLayer(px, far_);
    float patch_ = noise(g * 1.3) * 0.6 + noise(g * 4.1 + 3.0) * 0.4, fine_ = 0.5 + 0.35 * (noise(g * 6.0) - 0.5);
    // It is uneven: what leans toward a low sun is lit, and what leans away is in shade.
    vec2 toward = vec2(sin(uLook / ROUND * TAU + (sun.x - 0.5) * uWide / ROUND * TAU), cos(uLook / ROUND * TAU + (sun.x - 0.5) * uWide / ROUND * TAU));
    float lean = (noise(g * 5.0 + toward * 0.09) - noise(g * 5.0 - toward * 0.09)) * 2.2 ;
    // Along the water the rock is bare, and wet and dark at the very edge.
    float brink = max((1.0 - smoothstep(0.1, 0.8, -out_)) * smoothstep(0.55, 0.7, pebble) * close_, (1.0 - smoothstep(0.0, 0.004 + 0.1 * inl, (u - wIn) * ROUND)) * step(1e-4, wIn));
    float rock = max(smoothstep(0.47, 0.53, patch_) * 0.75, brink * (0.55 + 0.45 * fine_));
    // In autumn the blueberry turns red.
    vec3 green = mix(mix(vec3(0.12, 0.19, 0.07), leaf * 0.5, 0.35), vec3(0.3, 0.1, 0.04), uYear.y * 0.6 * smoothstep(0.35, 0.65, fine_)) * (0.55 + 0.7 * fine_);
    // Lichen makes the rock pale in patches.
    vec3 stone = mix(vec3(0.3, 0.27, 0.26), vec3(0.47, 0.47, 0.42), smoothstep(0.5, 0.75, noise(g * 9.0 + 11.0))) * (0.75 + 0.35 * fine_);
    vec3 soil = mix(green, stone, rock) * (1.0 - 0.5 * smoothstep(0.8, 1.0, brink) * (1.0 - uYear.x));
    // The forest floor is covered by lingonberry and blueberry, knee high, in low mounds: row in front
    // of row, each of them light on top and dark in at the foot. Each kind keeps to its own patches.
    // Down between them it is dark.
    soil = mix(soil, vec3(0.03, 0.05, 0.025), 0.85 * crisp((noise(vec2(X * 1.7, 1.73) / (inl + 0.02) * 0.45 + 3.0) - 0.36) * 4.0 + 0.5) * smoothstep(2.6, 3.0, length(vec2(X * 1.7, 1.73) / (inl + 0.02) - vec2(HEARTH_X * 1.7, 1.73) / HEARTH_DEEP)) * smoothstep(0.2, 1.0, -out_));
    // At the edge: sand and gravel on a beach, and all of it wet and dark by the water.
    float sand = sandy * (1.0 - smoothstep(0.5, 0.9, 0.7 * (pebble - 0.5) - out_));
    soil = mix(soil, mix(vec3(0.2, 0.17, 0.12), vec3(0.36, 0.31, 0.23), crisp(pebble)), sand);
    soil *= 1.0 - 0.35 * (1.0 - smoothstep(0.05, 0.25, -out_));
    float tips = 0.0, line_ = rowOf(inl), over_ = 0.0, face_ = 0.6;
    for (int k = 1; k < 3; k++) {
      vec4 g_;
      float r = line_ + float(k), foot_ = exp2(r / 6.0) - 0.02, Xb = Xs + asideOf(foot_), grew = growth(Xs, SHORE - ys, r, g_);
      // It grows where its foot is on land, and by its middle whole or not at all where a beach begins. The waterline is asked for at its
      // foot too, by the slope of it here, or the edge of a mound would bend as the head moves.
      float on = smoothstep(-1.0, 1.0, (grew - g_.w * (1.0 - smoothstep(-0.1, 0.3, (gy + steep * (Xb - X) - SHORE + foot_) / metre_ - 0.8 * close_ * beachAt(Xb + mid_) + 9.0 * step(u, 0.08)))) / uPixel);
      // None grows on the bare rock, or its top would lie there alone like something dropped.
      if (bare_ > 0.0) on *= 1.0 - bare_ * rockyAt(vec2(p.x, SHORE - foot_ * (1.0 + e_)));
      if (on < 0.01) continue;
      float light_ = 0.4 * crisp(g_.x + (g_.y - 0.5) * 0.5 + 0.1) + 0.6 * crisp(g_.x + (g_.y - 0.5) * 0.9 - 0.2), blue = g_.z;
      // Lingonberry is green all the year. Blueberry turns red, and then only its green twigs are left.
      vec3 bush = mix(mix(vec3(0.035, 0.085, 0.035), vec3(0.12, 0.23, 0.08), light_),
        mix(mix(mix(vec3(0.05, 0.11, 0.03), vec3(0.19, 0.34, 0.09), light_), mix(vec3(0.16, 0.035, 0.025), vec3(0.45, 0.11, 0.045), light_), uYear.y), mix(vec3(0.07, 0.065, 0.03), vec3(0.23, 0.21, 0.09), light_), uYear.z), blue);
      // The berries, red on the one and blue on the other, from late in the summer.
      vec2 b = vec2(Xb, SHORE - ys - foot_ * e_) / g_.w * 6.0, ib = floor(b);
      float ripe = max(smoothstep(0.02, 0.2, uYear.y), uYear.z * (1.0 - blue)), few = hash(ib + r);
      bush = mix(bush, mix(vec3(0.7, 0.04, 0.03), vec3(0.09, 0.11, 0.3), blue), ripe * step(0.8, few) * (1.0 - smoothstep(0.2, 0.32, length(fract(b) - 0.5 - 0.3 * (few * 5.0 - 4.5)))));
      // Each mound is round, with leaves that turn this way and that. Against the sun its middle is dark and the leaves along its top shine.
      float side_ = -mid_ / (1.6 * g_.w);
      face_ = mix(face_, facing(vec3(2.6 * side_ + 1.1 * (g_.y - 0.5), 1.1 * g_.x + 0.9 * (g_.y - 0.5), 0.75), X, 1.15 * smoothstep(0.55, 0.95, g_.x + 0.5 * (g_.y - 0.5) + 0.5 * side_ * side_)), on);
      soil = mix(soil, bush, on); tips = mix(tips, light_, on); over_ = max(over_, on);
    }
    // Under the trees the light comes down between the crowns in patches, which move a little.
    float dapple = smoothstep(0.035, 0.07, u) * trees * (1.0 - veil) * smoothstep(-0.5, 3.0, a) * (1.0 - hidden);
    float sunny = sunfall(onGround(X, max(inl, 0.01)));
    float direct = (0.3 + 0.3 * lowSun + 0.45 * smoothstep(8.0, 40.0, a)) * (1.0 + lean * (0.5 + 1.3 * lowSun)) * mix(1.0, 0.35 + 1.25 * sunny, dapple) * mix(1.0, 0.35 + 1.15 * face_, over_ * (1.0 - veil) * smoothstep(-0.5, 3.0, a) * (1.0 - hidden));
    direct = min(mix(direct, 0.4, 0.7 * sand), 1.25);
    vec3 snow_ = mix(shade_, white, clamp(0.3 + 0.4 * smoothstep(0.3, 0.7, patch_) + lean * (0.35 + 0.5 * lowSun) + dapple * (sunny - 0.55) * 0.5, 0.0, 1.0));
    // When the lake is frozen and no snow has come, there is rime on the ground, most on what stands up.
    float rime = uLand.x * (0.1 + 0.22 * tips);
    vec3 ground = mix(lit(soil, max(direct, 0.0)), snow_, max(uYear.x, rime));
    // A low sun lights the moss from behind where it reaches it, so the ground is not black against it.
    ground *= 1.0 + 0.8 * lowSun * (1.0 - uYear.x) * mix(1.0, sunny * mix(1.0, 0.15 + min(face_, 0.95), over_), dapple);
    // Under the forest's edge it is dark, and far off the air is in front of it.
    ground *= 1.0 - 0.45 * dense * (1.0 - smoothstep(0.0, 0.07, inl));
    lay(c, mix(ground, air_, 0.22 * (1.0 - smoothstep(0.0, 0.05, inl))), max(land, over_ * step(0.08, u) * (1.0 - uYear.x) * (1.0 - bare_ * smoothstep(0.12, 0.3, out_))));
  }
  // Stones and sedge along the waterline, some on land and some out in the shallows. Only the three nearest can reach this pixel.
  if (u > 0.08 && up < 0.03 && uLand.w < 0.5) {
    float cw = 0.04, cell = floor(X / cw);
    for (int k = -1; k < 2; k++) {
      float nn = cell + float(k), h = hash(vec2(nn, 41.0)), g2 = hash(vec2(nn, 42.0)), g3 = fract(h * 37.0);
      float at = (nn + 0.5 + (h - 0.5) * 0.8) * cw, near_ = SHORE - groundAt(abs(at) / ROUND, at), beach = beachAt(at);
      if (near_ < 0.004 || g3 < 0.08) continue;
      // How far out it stands, in metres, and so how near the eye. It moves with the head as one thing, by where its foot is.
      // In snow they all stand up on land, as the snow lies out over the edge.
      float deep_ = near_ - (g2 - 0.35 - 1.2 * uYear.x) * 0.9 * near_ * near_ / 1.73, size_ = min(0.003 + 0.2 * near_, 0.038), wet_ = step(0.0, out_) * step(0.35 + uYear.x, g2) * open_;
      vec2 o = vec2(Xs - at + asideOf(deep_), ys - SHORE + deep_ * (1.0 + e_)) / size_;
      // None stands in the water where there is rock instead: it goes by its foot, whole or not at all.
      if (rockyAt(p - o * size_ / vec2(uWide, 1.0)) > 0.5) continue;
      // What stands in the water stands on its own mirror image, darker, shorter and broken by the ripples.
      float glass = wet_ * step(o.y, 0.0), dim = 1.0 - 0.6 * glass;
      o.x += glass * (0.03 + 0.1 * wave) * sin(o.y * 40.0 + inTime(1.6));
      if (h > mix(0.33, 0.65, beach)) {
        // Sedge and grass: blades from one foot that bend over, each to its own length.
        if (o.y < 0.0 && glass < 0.5) continue;
        vec2 q = vec2(o.x - 0.2 * abs(o.y) * sin(h * 40.0), abs(o.y) * (1.0 + 0.5 * glass)) / (0.55 + 0.6 * g3); q.y += 0.75 * q.x * q.x;
        float way = atan(q.x, max(q.y, 1e-3)) * 6.5, b = floor(way + 0.5), own = hash(vec2(b, nn + 43.0)), long_ = 0.4 + 0.6 * own, r = length(q);
        if (r < long_ && abs(b) < 7.0) lay(c, lit(mix(mix(vec3(0.1, 0.19, 0.05), vec3(0.26, 0.34, 0.11), own), vec3(0.5, 0.4, 0.2), max(max(uYear.y, uYear.z), uYear.x)) * (0.3 + 0.9 * r) * dim, 0.35 + 0.3 * lowSun), under((abs(way - b - 0.6 * (own - 0.5)) / 6.5 * r - 0.03 * (1.0 - r / long_)) * size_) * (1.0 - 0.45 * glass));
        continue;
      }
      // Flat stones, cut off level by the water, or sunk a little into the ground.
      vec2 rr = (0.2 + 0.5 * g3 * g3) * vec2(1.0 + 0.6 * g2, 0.85), k2 = o / rr;
      k2.y *= k2.y < 0.0 ? mix(3.0, 1.2, glass) : 1.0;
      float d = length(k2 + vec2(0.35 * (g2 - 0.5) * k2.y, 0.0)) - 1.0 + 0.1 * sin(k2.x * 5.0 + h * 40.0);
      if (d > 0.3) continue;
      vec3 st = lit(vec3(0.35, 0.32, 0.3) * (0.7 + 0.5 * noise(k2 * 2.2 + h * 90.0)), 0.15 + 0.5 * crisp(0.2 + abs(k2.y)) * smoothstep(4.0, 40.0, a) + 0.7 * lowSun * smoothstep(0.0, 1.0, k2.x * toSun + 0.3 * k2.y));
      // Wet and dark just over the water, and with a cap of snow in winter.
      st *= (0.4 + 0.6 * smoothstep(0.1, 0.3, abs(k2.y))) * dim;
      st = mix(st, mix(shade_, white, 0.25 + 0.6 * smoothstep(0.0, 0.8, k2.y)), max(uYear.x, 0.5 * uLand.x) * smoothstep(-0.5 + 0.5 * wet_, 0.3, k2.y));
      lay(c, st, under(d * rr.y * size_) * (1.0 - 0.4 * glass));
    }
  }
  //floor>
  //<trees
  // Spruces at the forest's edge, and nearer ones that stand out on the open ground in front of it.
  if (u < 0.17 && up < 0.9 && up > -0.1) {
    // Two rows of the forest behind, each paler, and then the edge of it.
    for (int i = 0; i < 3; i++) {
      float r = float(i), last = step(1.5, r);
      spruces(c, Xs, ys, 0.05 + 0.02 * r + 0.015 * last, 71.0 + 3.0 * r - 26.0 * last, vec2(0.001 + 0.0025 * r, 0.004 + 0.008 * r), vec2(0.07 + 0.045 * r + 0.04 * last, 0.1 + 0.05 * r + 0.02 * last),
        vec4(0.03, 0.045, 0.09, 0.105 + 0.02 * last), trees, toSun, shade_, air_, 0.44 - 0.17 * r);
    }
  }
  //trees>
  //<wood
  // The birches and the nearer spruces are drawn by a program of their own, over which the pines and the grass are laid.
  if (u < 0.17 && up < 0.9 && up > -0.1) {
    if (up < 0.45 && up > -0.05) birches(c, Xs, ys, trees, toSun, shade_, air_);
    // The nearer spruces, and small ones that have come up by themselves on the open ground.
    for (int i = 0; i < 2; i++) {
      float r = float(i);
      spruces(c, Xs, ys, 0.21 - 0.04 * r, 55.0 + 30.0 * r, vec2(0.03 + 0.01 * r, 0.055 - 0.02 * r), vec2(0.42 - 0.385 * r, 0.4 - 0.33 * r), vec4(0.045, 0.07, 0.1, 0.16), trees, toSun, shade_, air_, 0.0);
    }
  }
  //wood>
  //<trees,front
  // The old pines on the open ground, which are far taller in the picture than all the others: the nearer one stands, the lower its foot is in the picture and the
  // larger it is. They stand apart, fewer of them the further out along the shore, and none in the gap.
  // A crown is wider than the place its pine has, so the five nearest of the near ones are looked at.
  //<front
  bool casts = false;
  //front>
  //<trees
  // Here the pines only cast their shadows, on the ground and while the sun is low. Otherwise none of them is looked at.
  bool casts = lowSun > 0.0 && up <= 0.0;
  if (casts)
  //trees>
  for (int i = 0; i < 5; i++) {
    float cw = 0.27, salt = 61.0;
    float nn = floor(Xs / cw) + float(i - 2), h = hash(vec2(nn, salt));
    float at = (nn + 0.5 + (h - 0.5) * 0.7) * cw, ua = abs(at) / ROUND;
    // The two the hammock hangs between stand where the camp is, straight and about as tall.
    bool camp_ = nn == 1.0 || nn == 2.0;
    if (camp_) { at = CAMP_X + CAMP_SPAN * (nn - 1.0); ua = at / ROUND; h = 0.42 + 0.2 * (nn - 1.0); }
    // A near one is no taller than its place allows, so most are known at once to be out of reach.
    // Only its shadow, when the sun is low, goes further over the ground.
    float out_ = smoothstep(0.095, 0.21, ua), most = (SHORE - 0.5 * max(0.0, SHORE * (1.0 - pow(out_, 1.5)) - 0.5 * out_ * (1.0 - out_))) * 6.5;
    if (abs(Xs - at) > 0.39 * most + 0.13 && !casts) continue;
    float g2 = camp_ ? 0.47 + 0.06 * (nn - 1.0) : hash(vec2(nn, salt + 1.0)), g3 = hash(vec2(nn, salt + 2.0));
    float there = smoothstep(0.03, 0.05, ua) * (1.0 - smoothstep(0.12, 0.2, ua)) * trees;
    if (camp_ ? trees < 0.5 : there < 0.2 + 0.6 * g3) continue;
    float foot = camp_ ? SHORE - CAMP_DEEP : min(groundAt(ua, at) * (0.5 + 0.4 * g2), SHORE - 0.045);
    // No two are as tall, and the crowns of most are in the picture.
    float tall = (SHORE - foot) * (3.9 + 2.6 * h) * trees;
    //<trees
    // Its shadow lies along the ground, straight away from the sun: in the picture that is along a
    // line from the place on the horizon under the sun, and it grows wider the nearer it comes.
    float deep = SHORE - foot, grow = inl / deep, reach = deep / max(1.0 - tall / max(tan(radians(max(a, 0.5))), 0.02) * 0.5, 0.02);
    if (grow > 1.0 && inl < reach && c.a > 0.5) {
      float xs = northOf(turnAt(sun.x)) * ROUND, across = abs((X - xs) / grow - (at - xs)) / (tall * 0.017);
      // That is so with the sun before us. From behind us it would throw them away from us, out of sight behind the trunks.
      float before = 1.0 - smoothstep(0.9, 1.5, abs(fract((xs - at) / ROUND + 0.5) - 0.5) * ROUND);
      // Only the nearest pines are looked at, so a shadow that goes far to the side fades out.
      c.rgb *= 1.0 - 0.5 * lowSun * before * (1.0 - smoothstep(0.75, 1.2, across)) * (1.0 - smoothstep(0.6, 1.0, inl / reach)) * (1.0 - smoothstep(1.3, 1.9, abs(X - at) / cw));
    }
    //trees>
    //<front
    pine(c, Xs + asideOf(SHORE - foot), ys + e_ * (SHORE - foot), at, foot, tall, h, g2, nn + (nn < 0.0 ? 4.0 : 2.0), toSun, shade_);
    //front>
  }
  //trees,front>
  //<front
  // Grass at one's feet, nearest of all and a little out of focus: broad blades, and finer ones of
  // which some carry a seed head on a thin straw. They sway, and stand dry and few through the snow
  // in winter.
  if (ys < 0.27 && uLand.w < 0.5) {
    edge = uPixel * 2.4;
    float thin = 1.0 - 0.55 * uYear.x, dry = max(uYear.x, max(max(uYear.y * 0.8, uYear.z), uLand.x * 0.6));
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
      float at = (nn + 0.5 + (g2 - 0.5) * 0.7) * cw;
      // Near its foot a blade has not leaned far, so most are known to be out of reach before the wind is asked.
      if (abs(Xf - at) > cw * (1.6 + 1.2 * uFall.z) * s * s + 0.0065 + edge || abs(at) > 0.165 * ROUND) continue;
      float lean = cw * (fine_ ? -1.0 : 1.0) * (0.1 + 1.45 * fract(h * 7.0) * (1.0 - 0.6 * seed) + 0.35 * bent(at * 3.0 - uLook, h));
      // A blade is narrow where it comes out of the ground, widest a little way up and ends in a point.
      float off = Xf - at - lean * s * s, halfw = (0.0026 + 0.003 * g2) * (0.45 + 0.55 * smoothstep(0.0, 0.3, s)) * (1.0 - s * s) + 0.0004;
      // The head is a soft spike at the top of the straw.
      float hs = clamp((s - 0.62) / 0.38, 0.0, 1.0), head = seed * smoothstep(0.6, 0.66, s);
      halfw = mix(halfw, 0.0007 + 0.0024 * hs * (1.0 - hs) * 4.0, seed);
      // No two are as green, some have gone yellow, and the tips dry first. A blade is folded
      // along its middle, so one half of it is in the light.
      vec3 green = mix(mix(vec3(0.1, 0.19, 0.06), leaf * 0.7, 0.4) * (0.8 + 0.4 * fract(h * 5.0)), vec3(0.42, 0.34, 0.18), max(dry, 0.55 * smoothstep(0.7, 1.0, fract(h * 3.0) + 0.3 * s)));
      green = mix(green, mix(vec3(0.33, 0.27, 0.17), vec3(0.5, 0.4, 0.22), dry), head);
      vec3 blade = lit(green * (0.65 + 0.4 * s) * (off * (toSun < 0.0 ? -1.0 : 1.0) > 0.0 ? 1.15 : 0.8), 0.12 + 0.5 * s * smoothstep(4.0, 35.0, a) + 0.8 * lowSun * s);
      // A blade stands whole or not at all, by where its own foot is, and only where there is land behind it: alone over
      // the lake it would look like a streak on the glass.
      lay(c, blade, under(abs(off) - halfw) * 0.95);
    }
    edge = uPixel * 0.9;
  }
  //front>
  //<floor
  return c;
  //floor>
  //<trees,wood,front
  // Out along the shores the headland's rock goes down under the water. It thins out there, and
  // does not end at a line where it is no longer drawn.
  return c * (1.0 - smoothstep(0.215, 0.28, abs(northOf(turnAt(p.x)))));
  //trees,wood,front>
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
// The last of every picture, by the place on the screen: darker toward its edges, and a little grain against bands in the sky.
const LAST = `  vec2 on_ = (vAt - uFrame.xy) / (1.0 + uFrame.zw), v = on_ - 0.5;
  c *= 1.0 - dot(v, v) * 0.32;
  c += (hash(on_ * 771.0 + fract(uTime)) - 0.5) / 170.0;
  oColour = vec4(clamp(c, 0.0, 1.0), 1.0);
`;
/** The light of the hour, which every part of the picture is drawn in. All of it that is the same over the whole picture is worked out once, by
 *  `lightOf`, and given to the programs: a, day, dark and lights in uHour, and veil in uVeil.x. */
const LIGHT = `uniform vec3 uHigh, uLow, uKey, uAmb, uLeaf; uniform vec4 uHour; uniform vec2 uVeil, uSun;
void light() {
  struck = strikeNow();
  sun = uSun;
  K = clamp(uWide * 0.55, 0.8, 1.2);
  BASE = baseNow();
  cape = onScreen(CAPE) * uWide - asideOf(POINT_DEEP);
  a = uHour.x; day = uHour.y; dark = uHour.z; lights = uHour.w; veil = uVeil.x;
  top = uHigh; low = uLow; leaf = uLeaf;
  key = uKey * (1.0 - hidden);
  // In the shadow of a mountain the sun still shines on all the sky over it. The ground lies in that light: it comes from
  // everywhere, cool from overhead and warm from where the sun is, and nothing there is black.
  float shadow_ = hidden * uVeil.y;
  amb = uAmb + shadow_ * (0.85 * uAmb + 0.2 * mix(top, vec3(dot(top, vec3(0.34))), 0.3) + 0.12 * mix(low, uDusk, 0.4));
  white = lit(vec3(1.25), 0.45);
  white = mix(vec3(dot(white, vec3(0.34))), white, mix(0.62, 0.85, dark)) * vec3(0.97, 1.0, 1.05);
}
`;
const ALL = `//<lake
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
  float cover = textureLod(uNear, WHOLE(vec2(tx - w.x, ty - w.y * 0.5)), 0.0).a + textureLod(uNear, WHOLE(vec2(tx + w.x, ty + w.y * 0.5)), 0.0).a
    + textureLod(uNear, WHOLE(vec2(tx - w.x * 0.4, ty + w.y)), 0.0).a + textureLod(uNear, WHOLE(vec2(tx + w.x * 0.4, ty - w.y)), 0.0).a;
  float along = (tx * uWide - cape) / K;
  return cover * 0.25 * smoothstep(0.002, 0.02, over_) * step(-0.65, along) * step(along, 0.5);
}
// What the eye sees where a lamp in the sky stands: its light past the clouds and the hills in front of it. One
// that stands outside the picture is taken to shine.
vec3 seenAt(vec2 lamp) {
  vec2 at_ = onSheet(lamp);
  float in_ = (1.0 - smoothstep(0.47, 0.5, abs(at_.x - 0.5))) * (1.0 - smoothstep(0.96, 0.99, at_.y));
  return in_ <= 0.0 ? vec3(1.0) : mix(vec3(1.0), textureLod(uSky, WHOLE(lamp), 4.0 - uFar).rgb, in_);
}
//lake>
//<front
// How open a place is, past what stands on the headland.
float openAt(vec2 p) { return (1.0 - textureLod(uHome, HERE(p), 0.0).a) * (1.0 - textureLod(uFront, HERE(p), 0.0).a); }
//front>
void main() {
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  vec2 p = vAt;
  vec3 c, bolt = strike();
  bool water = p.y < SHORE;
  //<lake
  // The place on the lake's surface that is seen at this pixel. With the head in the middle it is
  // the pixel itself. As the head moves, the surface slides under the eye, most at one's feet and
  // not at all at the horizon. What lies on the lake is drawn there: waves, ice, snow and the ski
  // track. What the lake mirrors is not, as a mirror image of the sky stays where the sky is.
  float under_ = max(0.0, SHORE - p.y) / (1.0 + uHead.y * HEAD_UP);
  // What stands on the far shore is mirrored from the water's edge down and not from the horizon, and the sky from the horizon.
  // That shore is too far off to slide, so at its edge the water does not either. It has caught up where the islets begin.
  float down_ = SHORE - p.y, edge_ = down_ > 0.0 ? textureLod(uSky, WHOLE(vec2(p.x, SHORE + WATER_AT)), 0.0).a * WATER_MOST : 0.0;
  pan = asideOf(under_) * smoothstep(edge_, max(edge_ + 0.003, 0.033), down_);
  vec2 w = vec2(p.x + pan / uWide, p.y < SHORE ? SHORE - under_ : p.y);
  // Across in picture heights, fixed to the world as the camera turns: the water's patterns go with the land.
  float wx = w.x * uWide + uLook;
  float wave = 0.0, deep = 0.0, mirror = 1.0;
  // The sky is a picture of its own, read here for the point itself or for its mirror image in the lake.
  vec2 eye = p;
  float soft = 0.06, far_ = 0.0, swell = 0.0, wind = 0.0, crust = 0.0, drift = 0.0, dust = 0.0, crack = 0.0, open = 1.0 - uLand.x;
  // The bay in the north lies in the lee of the headland and the mountains: there it is calm when the lake is not.
  float blow = uFall.z * mix(0.4, 1.0, smoothstep(0.07, 0.16, abs(fract(turnAt(w.x) + 0.5) - 0.5))), way = uFall.w < 0.0 ? -1.0 : 1.0, ruffle = 0.0, gusty = 0.0, rough = 0.0, broken = 0.0;
  float gust = 0.5, row_ = 0.0, bump_ = 0.0, steep = 0.0, facing_ = 0.0, keen = 0.0, gale = 0.0;
  // The place in the sky that the water at this pixel mirrors to the eye, in picture heights from the left and from below, and
  // where it looks for the sun and the moon: from the left, and from the height that level water mirrors.
  // Above the lake they are what the horizon's own water has. Were they nothing there, the first row of water would differ from
  // its neighbour by a whole picture, and be blurred to the sky's mean colour: a pale line along the horizon.
  vec2 thrown = vec2(p.x * uWide, SHORE), lean = vec2(0.0), shown = vec2(p.x * uWide, 0.0);
  vec2 lake = vec2(0.0);
  float sunless = 0.0, moonless = 0.0;
  if (water) {
    deep = (SHORE - w.y) / SHORE;
    // Close under the far shore the water lies in its lee, and keeps its mirror image.
    float lee = smoothstep(0.0, 0.09, down_ - edge_);
    sunless = castBy(sun, p) * smoothstep(-0.5, 3.0, a) * (1.0 - 0.9 * veil) * (1.0 - hidden);
    moonless = castBy(uLuna.xy, p) * min(1.0, uLuna.z * 1.6) * (1.0 - day) * (1.0 - 0.9 * veil);
    // The lake as from above, for what lies on it and gets smaller with distance.
    float out_ = 1.0 / (deep + 0.25);
    lake = onLayer(w.x, out_) * 1.7;
    swell = (noise(vec2(lake.x * 1.9 + uDeck.w * 0.2, lake.y * 1.9 - uWaves.x)) - 0.5) * smoothstep(0.0, 0.05, deep);
    // The wind comes down on the water in gusts that wander over it. A light breeze ruffles it in
    // patches, cat's paws, and leaves the rest a mirror. A fresh wind ruffles all of it.
    // The finer noise drifts 2.9 times as fast, in whole steps of its own, so it too starts over unseen.
    vec2 g = lake * 0.9 + vec2(uDeck.w * 0.1, 0.0);
    gust = noise(g + vec2(0.0, slowly(10.0))) * 0.65 + noise(g * 2.9 + 7.0 + vec2(0.0, slowly(29.0))) * 0.35;
    ruffle = smoothstep(0.02, 0.2, blow) * smoothstep(0.66 - 0.75 * blow, 0.80 - 0.75 * blow, gust) * open * lee;
    gusty = blow * (0.55 + 0.9 * gust);
    // Foam is drawn out in long thin lines along the wind.
    float cross_ = sqrt(max(0.0, 1.0 - uFall.w * uFall.w));
    row_ = noise(vec2((lake.x * uFall.w + lake.y * cross_) * 0.5 - uWaves.x, (lake.y * uFall.w - lake.x * cross_) * 6.0)) - 0.5;
    float far = 1.0 / (deep + 0.09);
    vec2 floe = onLayer(w.x, far) * 1.25;
    if (uLand.x > 0.0) {
      wind = smoothstep(0.35, 0.7, noise(vec2(wx * 1.4 + slowly(10.0), deep * 5.0 + 3.0))) * mix(0.4, 1.0, day);
      floe = mat2(0.94, -0.34, 0.34, 0.94) * floe;
      drift = noise(floe * vec2(2.6, 6.5));
      crust = noise(floe * 1.3 + 3.0) * 0.48 + drift * 0.34 + noise(floe * vec2(9.0, 24.0)) * 0.18;
      // In a winter without snow the wind has swept it bare, but for a patch here and there.
      float cover = crust + uLand.x * mix(0.45, 0.72, uYear.x) + 0.2 * exp(-deep * 9.0) * uYear.x;
      crust = smoothstep(0.795, 0.835, cover);
      // Round the snow lies a thin dusting, and the wind has drawn streaks of it over the bare ice.
      dust = max(smoothstep(0.72, 0.80, cover) * 0.55, smoothstep(0.5, 0.85, noise(floe * vec2(0.9, 13.0) + 5.0)) * 0.3);
      dust *= mix(0.35, 1.0, uYear.x);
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
    // The waves lie on the lake itself, as seen from over it: far off they are drawn together into long fine lines, and
    // at one's feet each is a short arc. One sees waves of every size, and at each distance the smallest there is room
    // for are the steepest: apart is how far up the picture one of them reaches, and grow how much of the lake that is.
    float dist = 1.0 / (deep + 0.014), grow = dist * dist / SHORE;
    vec2 ahead = onLayer(w.x, 1.0);
    // In a hard wind the large ones are steep too, and the small ones ride on them.
    gale = smoothstep(0.45, 1.0, blow) * open;
    vec3 sea = waves(ahead * dist, 1.0 / (max(mix(0.0018, 0.0085, deep) * (0.85 + 0.2 * blow), 1.5 * uPixel) * grow), mix(0.75, 0.3, gale));
    wave = sea.z;
    // How much the water leans toward the eye here, and to the side. It is all the wind's and the rain's doing: without them
    // the lake is a whole mirror with hardly a ripple in it.
    float small_ = (0.15 + 0.85 * lee) * (0.6 + 0.4 * smoothstep(0.0, 0.4, deep));
    steep = (0.003 + 0.04 * smoothstep(0.03, 0.25, blow) + 0.125 * clamp(rough - 0.05, 0.0, 2.0)) * open * small_;
    lean = vec2(dot(sea.xy, ahead), dot(sea.xy, vec2(ahead.y, -ahead.x)));
    // The sun and the moon are so bright that the few steep ripples show them which are too few to break the rest of the
    // mirror image. So for them the same waves count as steeper, in a calm most of all.
    keen = 0.045 * (0.4 + 0.6 * lee) + 0.8 * steep;
    shown = vec2(p.x * uWide - 2.0 * keen * lean.y * (0.05 + max(0.0, down_ + keen * lean.x)), 2.0 * keen * lean.x);
    lean *= steep;
    // A wave is a mirror that leans: it shows the eye a place in the sky further up, or lower down, by twice as much. To
    // the side it throws the light far where one looks down on it and hardly at all where one looks along it, which
    // is why the sun's road is broad at one's feet and narrow far out. All light on the water comes from here.
    facing_ = max(0.0, down_ + lean.x);
    thrown = vec2(p.x * uWide - 2.0 * lean.y * facing_, down_ * 1.2 + 2.0 * lean.x);
    // A wave that leans away more than this is hidden behind the one before it, so of the lowest sky, and of what stands
    // on the shore, one sees the less the steeper the waves are.
    float least = steep * (0.1 + 0.6 * smoothstep(0.03, 0.12, down_));
    thrown.y = SHORE + 0.5 * (thrown.y + sqrt(thrown.y * thrown.y + 4.0 * least * least));
    eye = vec2(thrown.x / uWide, min(thrown.y, 0.97));
    eye.y = max(SHORE - edge_ + 0.002, eye.y - 2.2 * edge_ * (1.0 - smoothstep(0.04, 0.17, down_)));
    soft = 0.5 + 0.35 * min(1.0, rough);
  }
  // How wide a line of foam is, and how far the waves, and what they mirror, change from one pixel to the next.
  float thin_ = fwidth(row_), fuzz = max(fwidth(wave), 1e-4), apart_ = length(fwidth(thrown)), spread_ = length(fwidth(shown));
  // The mirror image is softer than the sky, more so on rough water, and where a pixel mirrors much of the sky at once.
  vec3 look_ = water ? mirrored(eye) : vec3(HERE(eye), 0.0);
  vec4 seen_ = textureLod(uSky, look_.xy, water ? max(1.0 + (soft - 0.5) * 4.0, log2(apart_ / uPixel)) - look_.z : 0.0);
  c = seen_.rgb;
  if (!water) far_ = seen_.a;
  if (eye.y - SHORE < 0.14) edge = uPixel * (1.0 + soft * 4.0);
  // Birds fly in front of the sky and the far shore, and still water mirrors them. They are a picture
  // of their own, which is empty when none are in sight.
  vec4 fowl = textureLod(uFowl, look_.xy, 0.0) * (water ? 0.7 * mirror * (1.0 - 0.7 * ruffle) : 1.0) * step(0.0, eye.y);
  c = c * (1.0 - fowl.a) + fowl.rgb;
  shimmer = vec3(0.0);
  if (water && lights > 0.0) {
    shimmer = textureLod(uGlow, look_.xy, 0.0).rgb;
    shimmer *= shimmer * lights * (1.0 - veil);
  }
  if (water) {
    // The moon is so much brighter than the night that its mirror image is bright too.
    c += max(c - 0.45, 0.0) * 1.1 * uLuna.z * (1.0 - day);
    // Under northern lights still water gives back more, or the snow and the waterfall in it would be lost.
    c *= mix(0.86, 0.6, deep) * (1.0 + 0.3 * lights);
    // Far out the ripples that the wind leaves lie in long pale bands under the far shore.
    c = mix(c, mix(low, top, 0.3), 0.42 * open * smoothstep(0.004, 0.03, SHORE - p.y - edge_) * (1.0 - smoothstep(0.02, 0.17, deep)) * smoothstep(0.42, 0.6, noise(vec2(wx * 1.4 + uDeck.w * 0.1, deep * 95.0))));
    vec3 body = mix(top * 0.45, vec3(0.05, 0.2, 0.3) * (0.4 + key), 0.4 * day);
    // Water mirrors most where one looks along it. With the head up one looks more steeply down at the
    // lake and sees further into it, and with the head down it is more of a mirror.
    float into_ = 1.0 + 0.55 * uHead.y;
    // So the side of a wave that faces the eye is dark, and the side that faces away is bright with low sky.
    c = mix(c, body, min(0.9, (0.14 + 0.95 * mix(down_, facing_, open)) * (0.7 + 0.5 * wind) * into_));
    // Ruffled water mirrors nothing clearly. It takes the colour of the sky higher up, darker than
    // the mirror round it, and where a gust is it is darker still, so one sees them come over the lake in bands.
    vec3 matte = mix(mix(top, low, 0.3 + 0.25 * (1.0 - deep)) * 0.64, body, 0.35);
    broken = ruffle * (0.5 + 0.42 * min(1.0, gusty * 1.3));
    c = mix(c, matte * (1.0 + 0.3 * swell) * (1.0 - 0.7 * blow * (gust - 0.4)), broken * 0.4);
    // The troughs between high waves are dark.
    c *= 1.0 - 0.5 * gale * (1.0 - smoothstep(-0.3, 0.1, wave)) * smoothstep(0.0, 0.05, deep);
    if (uFall.x > 0.0) {
      // Rain dulls the lake to the grey of the sky, and every drop leaves a ring that widens and goes.
      float wet_ = uFall.x * open;
      c = mix(c, mix(top, low, 0.5) * 0.8, wet_ * 0.6);
      // The rings lie in rows that close up toward the far shore. All in a row are as large, so none is torn as the
      // rows go with the land when the camera turns.
      float rows = log(deep + 0.21) * 30.0;
      vec2 q = vec2(wx * 28.0 * exp(-(floor(rows) + 0.5) / 30.0), rows);
      float h1 = hash(floor(q)), age = fract(uTime * 1.4 + h1 * 7.0);
      float ring = bell((length(fract(q) - 0.5 - (vec2(h1, fract(h1 * 17.0)) - 0.5) * 0.3) - 0.32 * age) / 0.09) * (1.0 - age) * step(1.0 - 0.75 * uFall.x, fract(h1 * 41.0 + floor(uTime * 1.4 + h1 * 7.0) * 0.375));
      c += low * ring * wet_ * 0.4 * smoothstep(0.03, 0.4, deep);
    }
    // In the point's shadow the water has no glitter, and one sees a little way down into it.
    float shaded = max(sunless, moonless);
    c *= 1.0 - shaded * (0.1 + 0.3 * broken);
    // The sun and the moon in the lake. Where a wave mirrors the place where the lamp stands, it shines. Calm water does
    // so once, at the mirror image. In a wind waves far from there do it too, the fewer the further it is, and that is
    // the road of light: it stays under the lamp as the head moves, while the waves slide along under it and each
    // swells and fades as it goes through. There is none in the point's shadow.
    vec3 gold = mix(uDusk * vec3(1.2, 0.8, 0.55), mix(uDay, vec3(1.0), 0.45), smoothstep(0.0, 12.0, a)) * smoothstep(-4.0, 0.5, a) * (1.0 - hidden * (0.4 + 0.6 * hidden)) * (1.0 - 0.35 * uAir.x) * (1.0 - 0.7 * veil) * (1.0 - sunless);
    // As much light lies on the lake as there is of the lamp in the sky: a cloud that goes in front of it
    // puts the road out with it, and a moon that is gold low down lays gold.
    float sunny = 1.0, moony = uLuna.z * (1.0 - day);
    vec3 pale = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65);
    if (day > 0.0) { vec3 at_ = seenAt(sun); sunny = mix(1.0, 0.2 + 0.8 * smoothstep(0.74, 0.97, max(at_.r, at_.g)), smoothstep(0.5, 3.0, a)); }
    if (moony > 0.003) {
      // A thin moon shines from its lit edge.
      vec3 at_ = seenAt(uLuna.xy + uLunar.xy / max(1e-4, length(uLunar.xy)) * 0.031 * (0.5 - 0.5 * uLunar.z) / vec2(uWide, 1.0));
      float most = max(at_.r, max(at_.g, at_.b));
      moony *= 0.35 + 0.65 * smoothstep(0.15, 0.7, most);
      pale *= mix(vec3(1.0), at_ / max(most, 0.05), smoothstep(0.3, 0.7, most)) * 1.1;
    }
    // Rain dims the sun, and its drops break up the waves that would show it.
    gold *= sunny * (1.0 - 0.75 * smoothstep(0.0, 0.5, uFall.x));
    vec3 silver = pale * moony * 0.8 * (1.0 - moonless);
    // Ice has no waves. It shows the lamp as a pillar whose sides are broken by the swells of the ice, which is still.
    float rag = max(0.5, 1.0 + bump_ * smoothstep(0.02, 0.2, deep));
    for (int i = 0; i < 2; i++) {
      vec2 lamp = i == 0 ? sun : uLuna.xy;
      vec3 glow = i == 0 ? gold : silver * 1.35;
      if (glow.r + glow.g + glow.b < 0.004) continue;
      // How far the mirror image of the lamp is from here, and how far what this wave mirrors is from the lamp. Up and
      // down the picture a wave never has to lean more than the steep ones do, or the road would end short of the shore
      // under a high lamp: it goes on there, only fainter.
      vec2 past_ = vec2((p.x - lamp.x) * uWide, SHORE + down_ * 1.2 - lamp.y), miss = shown + vec2(-lamp.x * uWide, past_.y / (1.0 + abs(past_.y) / (0.03 + 1.3 * keen)));
      // The lamp is as large as it is drawn. A wave narrower than a pixel gives its light to the whole of it.
      float size = 0.024 + 0.6 * spread_, glint = exp(-dot(miss, miss) / (size * size)) * min(1.2, 0.055 / size);
      // Here and there one of the smallest leans just right by itself, a little way off the road too, and is a spark.
      miss += 3.0 * keen * chop * vec2(0.3, 1.0);
      float fine = 0.012 + 0.6 * spread_, spark = exp(-dot(miss, miss) / (fine * fine)) * min(1.2, 0.045 / fine) * smoothstep(0.02, 0.08, steep);
      // On every wave there are others too small to see. Together they lay a sheen where many of them lean the right way.
      vec2 wide_ = vec2(0.05 + 2.4 * keen * (down_ + 0.05), 0.12 + 2.4 * keen);
      float sheen = bell(length(past_ / wide_)), pillar = bell(past_.x * rag / (0.035 + 0.1 * deep)) * 0.32 * exp(-abs(past_.y) * 1.2);
      // In still water the mirror image shows the lamp itself, and the glints round it are faint. What is bright already
      // takes less, so the road keeps its colour and does not burn out.
      float much = 0.25 * sheen + (glint * mix(0.45, 1.0, smoothstep(0.0, 0.05, steep)) + spark) * (1.0 - 0.35 * deep) * exp(-abs(past_.y) * 0.8);
      c += glow * mix(pillar, much, open) * max(vec3(0.0), 1.0 - 0.5 * c);
    }
    // Lightning leaves a short streak of light on the water under where it strikes.
    if (bolt.x > 0.0) c += vec3(0.78, 0.84, 1.0) * bolt.x * bell(((vAt.x - 0.5) * uWide - bolt.y) / (0.025 + 0.09 * deep + 0.03 * min(rough, 2.0)))
      * (0.35 + 0.9 * smoothstep(0.0, 0.3, wave + swell * 0.5)) * (0.5 - 0.3 * deep);
    // In a hard wind the waves break white where the gusts are, more of them far out on the open lake.
    float cap = smoothstep(0.45, 1.0, gusty), brink = mix(0.5, 0.24, cap);
    // The small waves tear it. Far off it lies in streaks along the wind, which the waves break.
    c = mix(c, white, open * smoothstep(brink - fuzz, brink + fuzz + 0.2, wave + swell * 0.3 + 0.35 * (chop.x + chop.y)) * smoothstep(-0.3, 0.5, lean.x / max(steep, 0.01)) * min(1.0, cap * 4.0) * (0.85 - 0.4 * deep) * smoothstep(0.0, 0.05, deep));
    c = mix(c, white * 0.85, open * (1.0 - smoothstep(0.0, thin_ * 3.0, abs(row_))) * smoothstep(0.6, 1.0, gusty) * 0.5 * smoothstep(-0.05, 0.2, wave) * smoothstep(0.03, 0.12, deep) * (1.0 - smoothstep(0.25, 0.7, deep)));
    float lane = (cape + asideOf(POINT_DEEP) + 0.36 * K + 0.5 * pow(deep, 1.25) + 0.03 * sin(deep * 8.0) * deep - w.x * uWide) / (0.004 + 0.03 * deep);
    float track = bell((abs(lane) - 0.45) * 5.0) * smoothstep(0.1, 0.16, deep) * step(0.5, uLand.x);
    float facing = exp(-abs(p.x - sun.x) * uWide * 1.5) * smoothstep(-5.0, 1.0, a) * (1.0 - smoothstep(14.0, 30.0, a));
    vec3 shadow = mix(white, top * 1.15, 0.55);
    vec3 snow = mix(mix(shadow, white, smoothstep(0.15, 0.75, drift) * (1.0 - 0.35 * deep)), low * 1.06, facing * (0.55 - 0.35 * deep));
    snow = mix(snow, shadow * 0.82, track * 0.6);
    // On snow a shadow is plain to see: blue from the sky by day, and by moonlight only darker.
    snow = mix(snow, shadow * mix(0.9, 0.72, moonless * (1.0 - sunless)), shaded * 0.9);
    // Bare ice is dark glass: it mirrors the sky far off, and close by one sees down into it.
    vec3 ice = mix(c * mix(1.0, 0.78, uLand.x), vec3(0.09, 0.17, 0.21) * dot(amb * 1.3 + key * 0.3, vec3(0.34)), min(1.0, uLand.x * (0.4 + 0.45 * deep) * (0.4 + 0.6 * into_)));
    ice = mix(ice, mix(shadow, white, 0.4 * (1.0 - shaded)), min(1.0, crack * 0.6 + dust * 0.6) * uLand.x);
    // The lights are bright enough to show in the lake: clear in water and ice, a wash of colour on snow.
    ice += shimmer * (0.45 - 0.2 * deep);
    // Snow mirrors nothing, but it takes the colour of what stands over it, most where one looks
    // along it toward the lights, and the glow moves slowly as they do.
    vec3 wash = mix(vec3(0.08, 0.72, 0.42), vec3(0.55, 0.22, 0.36), smoothstep(0.45, 1.05, uOval.z) * 0.3) * uOval.z * uOval.z * 1.3 * uOval.w * lights * (1.0 - veil) * (0.3 + 0.7 * uShape.x);
    snow += wash * (0.07 + 0.13 * exp(-deep * 3.2)) * (0.65 + 0.7 * noise(vec2(wx * 2.4 + slowly(20.0), deep * 3.0 - slowly(10.0))));
    // Packed snow has a little sheen, so the brightest folds show in it faintly, drawn out toward the eye.
    snow += shimmer * (0.2 - 0.12 * deep);
    // Under the moon it is silver, not blue: most toward the moon and far out, where one looks along it.
    float toMoon = moony * exp(-abs(p.x - uLuna.x) * uWide * 1.7) * (1.0 - 0.7 * shaded);
    snow = mix(snow, dot(snow, vec3(0.34)) * pale * 1.35, 0.6 * toMoon) + pale * 0.13 * toMoon * (1.0 - 0.55 * deep) * (0.6 + 0.8 * drift);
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
    snow += sparks * (1.0 - shaded) * (key * (0.14 + 3.0 * exp(-abs(p.x - sun.x) * uWide * 2.6)) * smoothstep(-1.0, 4.0, a) * (1.0 - hidden) * sunny
      + (pale + 0.05) * moony * (0.08 + 1.7 * exp(-abs(p.x - uLuna.x) * uWide * 3.0)));
    // Snow that the wind has packed has a sheen. The crests of the drifts throw a low sun or the moon
    // back to the eye from under it, and as the head moves the drifts slide along under that light.
    snow += smoothstep(0.35, 0.8, drift) * (1.0 - shaded) * (1.0 - 0.4 * deep) * (key * 0.24 * bell((p.x - sun.x) * uWide / (0.07 + 0.2 * deep)) * smoothstep(-1.0, 3.0, a) * (1.0 - smoothstep(12.0, 26.0, a)) * (1.0 - hidden) * sunny
      + (pale + 0.05) * 0.22 * moony * bell((p.x - uLuna.x) * uWide / (0.06 + 0.17 * deep)));
    c = mix(ice, snow, crust * 0.96);
  }
  // The far shore comes down over the lake to its own waterline. Its picture holds it there too, with how much of the
  // pixel it covers.
  if (water && p.y > SHORE + WATER_AT + 0.007) {
    vec4 isle = textureLod(uSky, HERE(p), 0.0);
    c = mix(c, isle.rgb, isle.a);
    far_ = isle.a;
  }
  // The bare islets to the south stand nearer than the far shore and further off than the near point.
  vec4 rocks = textureLod(uIsles, HERE(p), 0.0);
  c = c * (1.0 - rocks.a) + rocks.rgb * (1.0 - 0.6 * bolt.x);
  //lake>
  // The light of a low sun, or of the moon, comes round the edges of what stands in front of it: the
  // side of a trunk or a crown that faces the lamp in the picture is lit, more the nearer the lamp it
  // stands. As the head moves and a tree goes past the sun, the light goes from its one side to its other.
  bool bySun = a > -1.5;
  vec2 lamp_ = bySun ? sun : uLuna.xy;
  float from_ = length((vAt - lamp_) * vec2(uWide, 1.0));
  float rimmed = max(0.0, (bySun ? smoothstep(-1.5, 1.0, a) * (1.0 - smoothstep(14.0, 28.0, a)) * (1.0 - hidden) * (1.0 - uAgainst)
    : 0.5 * min(1.0, uLuna.z * 1.6) * (1.0 - smoothstep(-6.0, -1.5, a)) * smoothstep(SHORE, SHORE + 0.03, uLuna.y)) * (1.0 - veil) * exp(-from_ * 4.5) - 0.06) * 1.2 * smoothstep(SHORE - 0.008, SHORE + 0.02, vAt.y);
  vec3 rim_ = (bySun ? mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a)) : uNight * 0.5 + 0.5) * rimmed;
  // A few pixels toward the lamp from here, and a few more: the light is strongest at the very edge.
  // Right in front of the lamp it comes round both sides, so toward it more and more of the light is from a place the
  // other way. It goes over little by little: where it changed at once, one saw a circle round the sun on the trunks.
  // In the middle of the lamp there is no way toward it, so there it is to the side.
  vec2 toward_ = (lamp_ - vAt) / max(from_, 1e-3), sunward = mix(vec2(toward_.x < 0.0 ? -1.0 : 1.0, 0.0) / uWide, toward_, smoothstep(0.0, 0.05, from_)) * uPixel * 3.0;
  float round_ = 1.0 - smoothstep(0.0, 0.16, from_);
  //<lake
  // How much of this pixel is hidden by something that stands up between the eye and the sky, for the sun's light to go round.
  // The far trees too are in the way of the sun's light, which comes between them in rays. So is the rock of the islets, also
  // under the horizon, or the sun's light on the water would lie on it: only their mirror image is never quite solid.
  float stands = max(0.75 * far_, max(smoothstep(0.92, 0.99, rocks.a), rocks.a * smoothstep(SHORE, SHORE + 0.006, p.y)));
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
    vec4 land = 0.5 * (textureLod(uNear, wet > 0.5 ? mirrored(at_ - blur).xy : HERE(at_ - blur), 0.0) + textureLod(uNear, wet > 0.5 ? mirrored(at_ + blur).xy : HERE(at_ + blur), 0.0));
    land *= mix(1.0, mirror * 0.85 * (1.0 - 0.5 * broken - 0.35 * uFall.x * open), wet);
    // Against the flash the trees are black.
    land.rgb *= 1.0 - 0.6 * bolt.x;
    stands = land.a * (1.0 - wet) * smoothstep(0.0, 0.012, s.y);
    if (rimmed > 0.0 && wet < 0.5) land.rgb += rim_ * land.a * (1.0 - (0.6 - 0.1 * round_) * textureLod(uNear, HERE(at_ + sunward), 0.0).a
      - 0.4 * (1.0 - round_) * textureLod(uNear, HERE(at_ + sunward * 2.7), 0.0).a - 0.5 * round_ * textureLod(uNear, HERE(at_ - sunward), 0.0).a);
    c = c * (1.0 - land.a) + land.rgb * mix(1.0, 0.82, wet);
  }
  oColour = vec4(c, stands);
  //lake>
  //<front
  vec4 lake_ = textureLod(uLake, HERE(p), 0.0);
  c = lake_.rgb;
  float stands = lake_.a;
  // The birds that swim are nearer than the islets and the near point. They have the part of the birds' picture that lies under the horizon.
  if (water) {
    vec4 swim_ = textureLod(uFowl, HERE(p), 0.0);
    c = c * (1.0 - swim_.a) + swim_.rgb * (1.0 - 0.6 * bolt.x);
  }
  // The shore at one's feet to the west-south-west, with its rock, its fallen pine and its reeds.
  vec4 brink_ = textureLod(uBrink, HERE(p), 0.0);
  c = c * (1.0 - brink_.a) + brink_.rgb * (1.0 - 0.6 * bolt.x);
  stands = max(stands, brink_.a * smoothstep(SHORE, SHORE + 0.006, p.y));
  // And the marsh to the east. Its mist is not in the way of the sun.
  vec4 fen_ = textureLod(uFen, HERE(p), 0.0);
  c = c * (1.0 - fen_.a) + fen_.rgb * (1.0 - 0.6 * bolt.x);
  stands = max(stands, smoothstep(0.5, 0.9, fen_.a) * smoothstep(SHORE, SHORE + 0.006, p.y));
  // The headland one stands on, to the north, is in front of all of it.
  if (abs(fract(turnAt(p.x) + 0.5) - 0.5) < 0.29) {
    vec4 home_ = textureLod(uHome, HERE(p), 0.0);
    // The trees by the inlet stand mirrored in it, upside down under the horizon and broken by the ripples.
    if (p.y < SHORE && p.y > SHORE - 0.2 && home_.a < 0.97 && abs(fract(turnAt(p.x) + 0.5) - 0.5) < 0.12) {
      float down = SHORE - p.y, shake = (0.0005 + 0.003 * uFall.z) * sin(down * 420.0 - inTime(1.2 + 2.0 * uFall.z)) * smoothstep(0.0, 0.02, down);
      vec2 back_ = mirrored(vec2(p.x + shake, SHORE + down * 1.05 + 0.004)).xy;
      vec4 over_ = textureLod(uHome, back_, 0.0), fore2 = textureLod(uFront, back_, 0.0);
      over_ = over_ * (1.0 - fore2.a) + fore2;
      float glass = (1.0 - uLand.x) * (1.0 - 0.5 * smoothstep(0.0, 0.6, uFall.z)) * 0.9;
      c = c * (1.0 - glass * over_.a) + glass * 0.75 * over_.rgb;
    }
    // The pines and the grass are a picture of their own, in front of the rest of the headland.
    vec4 fore_ = textureLod(uFront, HERE(p), 0.0), camp_ = textureLod(uGrove, HERE(p), 0.0);
    vec3 fire_ = hearth();
    float under_h = (SHORE - p.y) / (1.0 + uHead.y * HEAD_UP);
    if (fire_.r > 0.001 && under_h > 0.004) {
      float Xh = (fract(turnAt(p.x) + 0.5) - 0.5) * ROUND + asideOf(under_h);
      // On the inlet the fire shows as a path of glints toward one, broken by the ripples and wider
      // in a wind. On ice it is a dull glow. The land is laid over this, so only water takes it.
      float nearer = under_h - HEARTH_DEEP + 0.012, calm = 1.0 - uLand.x;
      float glint = pow(0.5 + 0.5 * sin(under_h * 800.0 - inTime(1.6 + 2.0 * uFall.z) + 2.5 * sin(Xh * 31.0 + inTime(0.7))), mix(1.0, 3.0, calm));
      // Each ripple catches it only here and there along its length.
      glint *= mix(1.0, smoothstep(0.38, 0.7, noise(vec2(Xh * 70.0 - steadily(35.0), under_h * 260.0))), calm);
      c += fire_ * (0.25 + 0.75 * calm) * 1.9 * glint * bell((Xh - HEARTH_X) / (0.3 + 0.1 * uFall.z)) * smoothstep(0.0, 0.012, nearer) * exp(-nearer / 0.07) * step(p.y, SHORE);
    }
    home_ = home_ * (1.0 - fore_.a) + fore_;
    if (rimmed > 0.0) home_.rgb += rim_ * home_.a * ((0.6 - 0.1 * round_) * openAt(p + sunward) + 0.4 * (1.0 - round_) * openAt(p + sunward * 2.7) + (round_ > 0.0 ? 0.5 * round_ * openAt(p - sunward) : 0.0));
    c = c * (1.0 - home_.a) + home_.rgb * (1.0 - 0.6 * bolt.x);
    // The camp stands nearer than the birches and spruces at the forest's edge, so it is in front
    // of them. Only the grass at one's feet, low in the picture, is nearer still.
    // And so are the pines further out to both sides, which stand dark against the light.
    float aside_ = abs((fract(turnAt(p.x) + 0.5) - 0.5) * ROUND - 0.3);
    camp_ *= 1.0 - fore_.a * max(1.0 - smoothstep(0.225, 0.24, p.y), smoothstep(0.53, 0.57, aside_));
    c = c * (1.0 - camp_.a) + camp_.rgb * (1.0 - 0.6 * bolt.x);
    // Under the horizon the ground is not in the way of anything, but what stands on it is.
    stands = max(stands, max(mix(max(fore_.a, camp_.a) * smoothstep(0.215, 0.25, p.y), home_.a, smoothstep(SHORE + 0.004, SHORE + 0.02, p.y)), 0.0));
  }
  // The animals sit in front of the trees they are in.
  vec4 wild_ = textureLod(uWild, HERE(p), 0.0);
  c = c * (1.0 - wild_.a) + wild_.rgb * (1.0 - 0.6 * bolt.x);
  stands = max(stands, wild_.a);
  // The sun's path. Round the sky's pole the sun keeps the same distance all day, so a place in the sky is on its path when it is as
  // far from there. That holds where the path is level and where it goes straight up, as it does on the equator. The hour angle
  // of the place says when the sun is there, or nearest to it.
  float az_ = turnAt(vAt.x) * TAU, el_ = radians(degreesAt(vAt.y) - 0.833), flat_ = cos(el_) * cos(az_);
  float from_path = uLat.x * sin(el_) + uLat.y * flat_ - uDec.x;
  vec2 grows = vec2(dFdx(from_path) / dFdx(vAt.x * uWide), dFdy(from_path) / dFdy(vAt.y));
  float off = abs(from_path) / max(length(grows), 1e-5) / uPixel;
  float m = mod(uNoon + atan(-cos(el_) * sin(az_), uLat.y * sin(el_) - uLat.x * flat_) / TAU * 1440.0, 1440.0);
  float hour = floor(m / 60.0 + 0.5) * 60.0, bead = heightOf(sunAt(hour));
  float ring = length(vec2((vAt.x - onScreen(sunTurn(hour))) * uWide, vAt.y - bead)) / uPixel;
  float gone = uMinute - m, trail = step(0.0, gone) * exp(-gone / 260.0) * smoothstep(-2.0, 0.0, a);
  float line = (1.0 - smoothstep(0.5, 1.5, off)) * (0.22 + 0.6 * trail) + exp(-off * 0.32) * 0.28 * trail;
  // Straight up is the end of the sky: over it the same path would come once more, seen from behind.
  line *= 1.0 - smoothstep(-0.5, 0.5, (el_ - 1.5707963) / fwidth(el_));
  line = max(line * smoothstep(SHORE - 0.002, SHORE + 0.004, vAt.y), (1.0 - smoothstep(1.3, 2.3, ring)) * 0.85 * smoothstep(SHORE, SHORE + 0.004, bead));
  float clear = smoothstep(0.036, 0.06, length((vAt - sun) * vec2(uWide, 1.0)));
  c = mix(c, mix(vec3(1.0), uDay + 0.1, 0.35 * trail), line * clear * uPath);

  // By day, and with fog, rain or snow, something is laid over the picture after this and finishes it.
  // It is told what stands between the eye and the sky.
  if (uOver > 0.5) { oColour = vec4(c, stands); return; }
${LAST}  //front>
}`;

/** The same shore every day of the year, seen by a camera that turns to follow the sun. Across is
 *  the way one looks, north, east, south and west as they are, so the sun stands where it really
 *  does: low in the south in winter, and round in the north at midsummer. The weather, the snow and
 *  the trees are made up; the sun, the moon and the times are not.
 *
 *  The picture is drawn as a few small programs, each to a picture of its own that the next one
 *  reads, and not as one large program. The graphics card takes far longer to build one large
 *  program than the same work in parts, and a browser can draw nothing else meanwhile. */
export const LANDSCAPE = WORLD + LIGHT + part(ALL, "front");
/** The sky, the lake with all it mirrors, the islets and the near point, which stand behind all the rest, as the picture reads them from `uLake`, with how much
 *  of each pixel something hides the sky for. */
export const LAKE = WORLD + LIGHT + part(ALL, "lake");
const KNOLL = (one: string) => WORLD + LIGHT + GUSTS + part(POINT, one) + `void main() {
  // Most of the picture is not the point: nothing is worked out there, not even the light.
  float k = clamp(uWide * 0.55, 0.8, 1.2);
  BASE = baseNow();
  vec2 s = vec2((vAt.x * uWide - onScreen(CAPE) * uWide + asideOf(POINT_DEEP)) / k, (vAt.y - BASE) / k);
  if (s.x > 0.5 || s.x < -0.65 || s.y > 0.3 || s.y < -0.03) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = shore(vec2(s.x, max(s.y, 0.0)), 0.0);
}
`;
/** The near point and the headland one stands on, light and cover, as the picture reads them from
 *  `uNear`: the point for itself, for its mirror image, and for the shadow it throws over the lake,
 *  the headland only for itself. Clear where neither is.
 *  Its foot is drawn on a little way under the waterline, so that a blurred reading keeps its edge. Its spruces are one program, and
 *  what stands in front of them, the low growth, the birches, the bank and the stones, is another. */
export const NEAR = KNOLL("trees");
export const BANK = KNOLL("front");
const HOME_MAIN = `void main() {
  // Away from the north there is no headland: nothing is worked out there, not even the light.
  if (abs(northOf(turnAt(vAt.x))) > 0.29) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = home(vAt);
}
`;
/** The ground of the headland one stands on, with what is on it and the dark of the forest behind, as `HOMELAND` reads it from `uFloor`. */
export const GROUND = WORLD + LIGHT + GUSTS + SUNFALL + part(HOME, "floor") + HOME_MAIN;
/** The headland, with its forest's edge and the shadows of its pines over the ground, drawn once a frame for the picture to read from
 *  `uHome`. */
export const HOMELAND = WORLD + LIGHT + GUSTS + part(HOME, "trees") + HOME_MAIN;
/** What stands in front on the headland, for the picture to read from `uFront` and lay over `uHome`: the birches and the nearer spruces, and
 *  over them `HOMEFRONT`, the pines and the grass at one's feet. */
export const HOMEWOOD = WORLD + LIGHT + GUSTS + part(HOME, "wood") + HOME_MAIN;
export const HOMEFRONT = WORLD + LIGHT + GUSTS + part(HOME, "front") + HOME_MAIN;
/** The light the camp's fire throws on what is round it, and the camp on the headland, for `GROVE` to read
 *  from `uCamp`. Clear where neither is. */
export const LIT = WORLD + LIGHT + FIRELIT;
export const CAMP = WORLD + LIGHT + CAMPED;
/** The camp's fire alone, as `GROVE` reads it from `uBlaze`. */
export const BLAZE = WORLD + LIGHT + GUSTS + FIRE;
/** The shore of the inlet by the camp, as `GROVE` reads it from `uInlet`. */
export const INLET = WORLD + LIGHT + GUSTS + BANKED(GROUND_AT);
/** What grows round the camp, with the camp and its fire in among it, as the picture reads it from `uGrove`. */
export const GROVE = WORLD + LIGHT + GUSTS + SUNFALL + GROWN(GROUND_AT);
const BLACK = "vec4(0.0, 0.0, 0.0, 1.0)";
/** A picture of the sky, made by `what`, with `none` under the horizon, where there is no sky. */
const SKYLINE = (what: string, none: string) => `void main() {
  if (vAt.y < SHORE - 0.03) { oColour = ${none}; return; }
  light();
  oColour = ${what};
}
`;
/** The sky behind the clouds, as the clouds' program reads it from `uBack`. */
export const BACK = WORLD + BEYOND + BEHIND + LIGHT + SKYLINE("vec4(behind(vAt, 0.06), 1.0)", BLACK);
/** The low clouds alone, their light and how much of the sky they cover, as the program of the sky reads them from `uHeap`. */
export const HEAPS = WORLD + part(CLOUDS, "heap") + BEYOND + part(AHEAD, "heap") + LIGHT + SKYLINE("heaps(vAt)", "vec4(0.0)");
/** The thunderhead and its lightning alone, as the program of the sky reads them from `uStorm` on the days that have one. */
export const STORM = WORLD + part(CLOUDS, "storm") + BEYOND + part(AHEAD, "storm") + LIGHT + SKYLINE("heaps(vAt)", "vec4(0.0)");
/** The whole sky with its clouds, as the far shores' program reads it from `uClear`. */
export const HEAVENS = WORLD + part(CLOUDS, "sky") + BEYOND + part(AHEAD, "sky") + LIGHT + SKYLINE("vec4(sky(vAt, 0.06), 1.0)", BLACK);
/** The sky with the mountains before it, as `FAR` reads it from `uHills`, with how much they cover. High up, away from them, the sky is only copied. */
export const HILLS = WORLD + BEYOND + part(SHORES, "peaks") + LIGHT + `void main() {
  if (vAt.y < SHORE - 0.06) { oColour = vec4(0.0); return; }
  vec4 rock = rocksAt(turnAt(vAt.x), vAt.y - SHORE, max(0.0, log2(uPixel * PEAK_FINE)));
  if (vAt.y > SHORE + 0.14 && rock.a < 0.002 && uAgainst + uShut.w < 0.002) { oColour = vec4(textureLod(uClear, HERE(vAt), 0.0).rgb, 0.0); return; }
  light();
  oColour = far(vAt, rock);
}
`;
/** The wood and the stones on the far shore alone, light and cover, as `FAR` reads them from `uWood`. */
export const WOOD = WORLD + BEYOND + part(SHORES, "wood") + LIGHT + `void main() {
  if (vAt.y < SHORE - 0.06 || vAt.y > SHORE + 0.05) { oColour = vec4(0.0); return; }
  light();
  oColour = far(vAt);
}
`;
/** The sky with the far shores in front of it, as the picture reads it from `uSky`. High up it is only copied. */
export const FAR = WORLD + BEYOND + part(SHORES, "sky") + LIGHT + `void main() {
  if (vAt.y < SHORE - 0.06) { oColour = vec4(0.0); return; }
  if (vAt.y > SHORE + 0.14) { oColour = vec4(textureLod(uHills, HERE(vAt), 0.0).rgb, 0.0); return; }
  light();
  vec3 c = far(vAt);
  oColour = vec4(c, vAt.y < SHORE + HIDDEN_AT + 0.007 ? hidden : vAt.y < SHORE + WATER_AT + 0.006 ? line_ / WATER_MOST : isle_);
}
`;
/** The bare islets to the south with their mirror images, as the picture reads them from `uIsles`. */
export const SKERRIES = WORLD + LIGHT.replace(/struck\s*=\s*strikeNow\(\);/, "") + ISLES + `void main() {
  // Away from the south, and high or low in the picture, there are none: nothing is worked out there, not even the light.
  if (vAt.y > SHORE + 0.1 || vAt.y < SHORE - 0.2 || abs(fract(turnAt(vAt.x) - ${ISLES_AT} + 0.5) - 0.5) > ${ISLES_REACH}) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  edge = uPixel * 0.8;
  oColour = isles(vAt);
}
`;
const SHELF = (one: string) => WORLD + LIGHT.replace(/struck\s*=\s*strikeNow\(\);/, "") + GUSTS + METRES + part(BRINK, one) + `void main() {
  // Nowhere else is there anything: nothing is worked out there, not even the light.
  if (vAt.y > SHORE + ${BRINK_TOP} || abs(fract(turnAt(vAt.x) - ${BRINK_AT} + 0.5) - 0.5) > ${BRINK_REACH}) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = brink(vAt);
}
`;
/** The rock of the shore at one's feet to the west-south-west alone, as the two programs that draw that shore read it from `uStone`. */
export const STONE = SHELF("stone");
/** That shore with its mirror image, as the picture reads it from `uBrink`: first the reeds and what is on the water, and over that the
 *  water lilies, the rock and the fallen pine. */
export const LEDGE = SHELF("reeds");
export const PINED = SHELF("pine");
const BOG = (one: string) => WORLD + LIGHT.replace(/struck\s*=\s*strikeNow\(\);/, "") + GUSTS + METRES + part(FEN, one) + `void main() {
  // Nowhere else is there anything. High up there is only the dead pine.
  float off_ = fract(turnAt(vAt.x) - ${FEN_AT} + 0.5) - 0.5;
  if (vAt.y > SHORE + ${FEN_TOP} || abs(off_) > ${FEN_REACH} || vAt.y > SHORE + 0.17 && abs(off_ - ${(Math.atan2(SNAG.x, SNAG.z) / (2 * Math.PI)).toFixed(5)}) > 0.013) { oColour = vec4(0.0); return; }
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = fen(vAt);
}
`;
/** The marsh to the east with its mirror image and its mist, as the picture reads it from `uFen`: first the dead pines and the
 *  beds of sedge, and over that the tussocks one has close by. */
export const MARSH = BOG("far");
export const TUFTS = BOG("near");
/** The northern lights alone, as the sky reads them from `uGlow`, on the nights that have them. Dim
 *  light is stored finer than bright. */
export const LIGHTS = WORLD + CURTAINS + `void main() { oColour = vec4(sqrt(clamp(curtains(vAt), 0.0, 1.0)), 1.0); }
`;
/** The birds alone, as the picture reads them from `uFowl`, while any are in sight: their light, and
 *  how much of each pixel they cover. Over the horizon are those that fly, and under it those that swim. */
export const FLOCK = WORLD + LIGHT + BIRDS + SWIMMERS + `void main() {
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = vAt.y > SHORE ? flock(vAt) : swims(vAt);
}
`;
/** The same when the lake is frozen: the birds that fly, and under the horizon what lies on the ice, and the fox. */
export const FROZEN = WORLD + LIGHT.replace(/struck\s*=\s*strikeNow\(\);/, "") + BIRDS + SWIMMERS.slice(0, SWIMMERS.indexOf("void swan(")) + METRES + FROST + `void main() {
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  oColour = vAt.y > SHORE ? flock(vAt) : frost(vAt);
}
`;
/** The animals in the trees alone, as the picture reads them from `uWild`, while any are in sight: the owls and the squirrels, over them the other birds, and last the insects. */
export const WILD = WORLD + LIGHT + GUSTS + FLOOR + part(WILDLIFE, "ground");
export const SONGS = WORLD + LIGHT + GUSTS + FLOOR + part(WILDLIFE, "birds");
export const BUGS = WORLD + LIGHT + GUSTS + FLOOR + part(WILDLIFE, "insects");
/** The sun's light in the air and in the eye, laid over the finished picture that it reads from `uScene`, by day. */
export const SUNNY = WORLD + LIGHT + SUNLIGHT + `void main() {
  light();
  vec3 c = sunlight(textureLod(uScene, HERE(vAt), 0.0).rgb);
${LAST}}
`;
/** Fog, rain, snow and lightning, laid over the finished picture that it reads from `uScene`, on
 *  the days that have them. */
export const FALLING = WORLD + LIGHT + FALL + `void main() {
  light();
  vec4 scene = textureLod(uScene, HERE(vAt), 0.0);
  vec3 c = falling(scene.rgb);
  if (uOver > 0.5) { oColour = vec4(c, scene.a); return; }
${LAST}}
`;
