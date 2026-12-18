import { INKS, NOISE, SKY, SUN } from "./gl.js";
import { CURTAINS } from "./lights.js";
import { REACH } from "./scene-moon.js";

/** uYear: snow, autumn, bare trees, fresh leaves. uLand: ice, how tall trees grow, how much of the northern lights gets here,
 *  and 1 where it is warm all year, for broadleaves and palms.
 *  uAir: cloud, where the clouds are (two values), how fast the days go by. uLuna: the moon across,
 *  up, its light and its age. uFall: rain, falling snow and wind, 0 to 1, and which way the wind goes
 *  across. uDeck: low, middle and high clouds, and how far the wind has carried them. uGround is the moon's ground, once uLunar.w says it is painted, uTurn how
 *  its near side is turned and uLunar.xyz the way from it to the sun. `row` is a line of spruces
 *  against the sky, as a height. */
const WORLD = `${INKS}${NOISE}${SKY}${SUN}
in vec2 vAt; out vec4 oColour;
uniform float uMinute, uTime, uWide, uTop, uPath, uPixel, uCeil;
uniform vec4 uYear, uAir, uLuna, uLand, uLunar, uFall, uDeck;
uniform sampler2D uGround; uniform mat3 uTurn;
const float SHORE = 0.36, BASE = 0.325;
vec3 top, low, amb, key, leaf, white, shimmer;
float a, day, dark, lights, K, edge, veil;
vec2 sun;

float heightOf(float a) { return SHORE + (a + 0.833) / uTop * (uCeil - SHORE); }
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
vec3 lit(vec3 stuff, float direct) { return stuff * (amb + key * direct); }
float under(float d) { return 1.0 - smoothstep(-edge, edge, d); }
float bell(float x) { return exp(-x * x); }
void lay(inout vec4 c, vec3 ink, float on) { c = mix(c, vec4(ink, 1.0), on); }`;

/** The sky, the sun and the moon, and the far shores. Called once for a pixel, also for the lake's
 *  mirror. Light is laid on as a screen, so it never burns out to a flat white patch. Thin clouds
 *  catch the light and thick ones stand against it, but none hides the sun: it is what the picture
 *  tells. Mist lies on the lake in the morning, when the water is warmer than the air. */
const BEYOND = `vec3 sky(vec2 p, float soft) {
  float e = clamp((p.y - SHORE) / (1.0 - SHORE), 0.0, 1.0);
  vec2 q = vec2(p.x * uWide, p.y), d = (p - sun) * vec2(uWide, 1.0);
  float rise = smoothstep(-13.0, -1.0, a), golden = rise * (1.0 - smoothstep(9.0, 30.0, a));
  float side = exp(-d.x * d.x * 0.8);
  vec3 near = mix(low, mix(low, top, 0.55), golden * (1.0 - side) * 0.85);
  vec3 c = mix(near, top, pow(e, mix(0.62, 0.42, golden * (1.0 - side))));
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(uDusk, uDay, smoothstep(-3.0, 10.0, a)) * exp(-length(d * vec2(0.62, 1.0)) * 3.1) * mix(0.85, 0.28, smoothstep(5.0, 30.0, a)) * rise);

  // The moon hides the stars behind it, also the part of it that is in shadow.
  vec2 l = (p - uLuna.xy) * vec2(uWide, 1.0);
  float lr = length(l), face = 0.03;
  float on = (1.0 - smoothstep(face - uPixel * 1.4, face, lr)) * smoothstep(0.0, 0.02, p.y - SHORE) * (1.0 - uAir.w);
  float thin = 1.0 - veil;
  shimmer = vec3(0.0);
  if (dark > 0.0) {
    float milk = fbm(q * 2.6 + 3.0) * bell((q.y - 0.36 - q.x * 0.22) * 3.6);
    vec3 far = uNight * milk * 0.34;
    far += (stars(q, 26.0, uTime) * 0.9 + stars(q + 5.0, 46.0, uTime) * 0.6 + stars(q + 9.0, 80.0, uTime) * 0.35) * smoothstep(0.02, 0.3, e) * mix(vec3(1.0), uNight + 0.35, 0.4) * (1.0 - soft) * (1.0 - on);
    // The northern lights, where the ring of them can be seen from here. They put out the stars behind them.
    vec3 glow = lights > 0.0 ? curtains(p) * lights : vec3(0.0);
    shimmer = glow * thin;
    far *= 1.0 - clamp(max(glow.g, glow.r) * 1.3, 0.0, 0.85);
    c += (far * dark * (1.0 - 0.55 * uLuna.z) + glow * (1.0 - 0.3 * uLuna.z)) * thin;
  }
  // Its light in the air lies round the part that is lit, not round the whole disc.
  float share = 0.5 + 0.5 * uLunar.z;
  float gr = length(l - uLunar.xy / max(1e-4, length(uLunar.xy)) * face * 0.85 * (1.0 - share));
  c += (uNight * 0.5 + 0.28) * uLuna.z * (exp(-gr * mix(16.0, 7.0, veil)) * 0.36 + exp(-gr * 3.4) * 0.22) * (1.0 - day);
  if (on > 0.0) {
    vec2 s = l / face;
    float r = length(s);
    vec3 n = vec3(s, sqrt(max(0.0, 1.0 - r * r)));
    float flat_ = dot(n, uLunar.xyz);
    vec3 stone = vec3(1.0, 0.97, 0.9) * (0.86 + 0.14 * smoothstep(0.2, 0.7, noise(s * 2.2 + 7.0)));
    float light = 0.95 * smoothstep(-0.05, 0.07, flat_);
    if (uLunar.w > 0.5) {
      // The ground as it is: its seas and craters, and every edge shown where the light is low.
      vec3 m = uTurn * n;
      vec4 g = texture(uGround, m.xy / sqrt(2.0 * max(0.05, 1.0 + m.z)) / ${REACH} * 0.5 + 0.5);
      vec3 lean = ((g.xyz - 0.5) / 0.30) * uTurn;
      vec3 bumpy = normalize(n - lean * mix(0.42, 0.14, smoothstep(0.0, 0.7, flat_)) * smoothstep(0.0, 0.30, n.z));
      // Dust throws light back the way it came, so a full moon is as bright at its edge as in the middle.
      float up = max(0.0, dot(bumpy, uLunar.xyz)), see = max(0.06, n.z);
      light = mix(up * 1.15, 1.62 * up / (up + see), 0.62) * 1.42 * smoothstep(-0.05, 0.07, flat_);
      stone = mix(vec3(0.82, 0.83, 0.88), vec3(1.0, 0.965, 0.90), smoothstep(0.22, 0.75, g.a)) * pow(g.a, 1.18);
    }
    vec3 lamp = stone * light;
    lamp /= 1.0 + max(0.0, max(lamp.r, lamp.g) - 0.75) * 0.55;
    // Around new moon the Earth lights the rest.
    float shine = smoothstep(0.42, 0.0, share) * (1.0 - smoothstep(-0.12, 0.10, flat_));
    lamp += stone * vec3(0.62, 0.68, 0.80) * 0.07 * shine * shine * (0.55 + 0.45 * n.z) * (1.0 - day);
    // Its light is laid on the sky's. By night the part in shadow is sky, by day the seas are too.
    // A thin moon stands close to the sun, and by day the bright sky there drowns it.
    c = mix(c, mix(1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(lamp, 1.0)), c + lamp * 0.5, day), on * (1.0 - 0.8 * veil) * mix(1.0, smoothstep(0.1, 0.42, share), day));
  }
  // High clouds are thin streaks, and the middle ones fill them out to a sheet.
  float sheet = max(uDeck.z, uDeck.y * 0.8);
  vec2 w = vec2(q.x * 0.9 + uDeck.w * 0.006, pow(e, 0.75) * 4.6) + uAir.yz;
  float thick = fbm(w * vec2(1.3, 1.6) + (noise(w * vec2(2.0, 3.0) + 4.0) * 0.66 + noise(w * vec2(4.1, 6.2)) * 0.3) * 0.8);
  float from = mix(0.7, 0.33, sheet);
  float cloud = smoothstep(from, from + 0.3, thick) * smoothstep(0.0, 0.16, e) * (1.0 - smoothstep(0.55, 1.0, e) * (1.0 - sheet));
  cloud = mix(cloud, uAir.x * 0.5, uAir.w);
  float core = smoothstep(from + 0.12, from + 0.46, thick);
  vec3 fire = mix(mix(top, low, 0.4) * 0.8, mix(uDusk * vec3(1.15, 0.72, 0.62), uDay, smoothstep(0.0, 12.0, a)), golden * (0.35 + 0.65 * side));
  vec3 plain = mix(mix(near, top, 0.35), vec3(1.0, 0.99, 0.97), smoothstep(6.0, 25.0, a) * 0.85 * thin);
  vec3 wool = mix(plain, fire, golden * thin);
  vec3 under_ = mix(top, low, 0.45) * mix(mix(0.62, 0.86, smoothstep(5.0, 30.0, a)), 0.9, veil);
  wool = mix(wool, under_, core * (0.35 + 0.5 * sheet));
  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  c = mix(c, wool, cloud * mix(0.74, 0.92, sheet) * lit_);
  if (uDeck.x > 0.02 && uAir.w < 0.99) {
    vec3 sunny = mix(plain, fire, golden * 0.7 * thin);
    vec3 dull = mix(under_, vec3(dot(under_, vec3(0.34))), 0.45) * mix(0.9, 1.0, veil);
    // Low clouds are heaps, seen from the side: a flat grey base, all at one height, and a top of
    // round swells. Those far off stand low over the horizon, small and close together. With more
    // of the sky covered they grow into one another.
    float loose = 1.0 - smoothstep(0.6, 0.95, uDeck.x), from_ = mix(0.8, 0.22, uDeck.x);
    for (int i = 0; i < 5; i++) {
      float k = float(i), ey = 0.07 + 0.075 * k + 0.016 * k * k, big = 0.22 + ey * 1.05;
      float x = ((p.x - 0.5) * uWide + uDeck.w * 0.012 * big) / (0.5 * big) + uAir.z * 3.0 + k * 17.3;
      // No two swells are as wide either.
      float u = x + 0.35 * noise(vec2(x * 1.7, k + 3.0));
      float heap = pow(smoothstep(from_, from_ + 0.27, noise(vec2(x * 1.45, k * 5.0 + uAir.y))), 0.8) * big * 0.28 * (0.45 + 1.0 * noise(vec2(x * 0.6 + 9.0, k)));
      float tall = heap * (0.3 + 0.7 * max(arc(u * 2.3), max(0.85 * arc(u * 3.9 + 0.4), 0.6 * arc(u * 7.3 + 0.1))));
      float rel = e - ey - 0.035 * big * (noise(vec2(x * 0.5, k + 7.0)) - 0.5), fuzz = 0.011 * big;
      float body = smoothstep(0.0, fuzz, rel) * (1.0 - smoothstep(tall - fuzz, tall, rel)) * step(1e-4, heap);
      // A lower row of swells stands in front, with the shadow it throws on those behind.
      float front = heap * 0.6 * (0.25 + 0.75 * max(arc(u * 3.1 + 0.6), 0.7 * arc(u * 5.7)));
      float bright = 0.24 + 0.76 * smoothstep(0.0, 0.55, rel / max(tall, 1e-4)) - 0.14 * step(front, rel) * (1.0 - smoothstep(front, front + 3.5 * fuzz, rel));
      vec3 puff = mix(mix(dull, sunny, bright * mix(1.0, 0.72, golden)), low, 0.42 * (1.0 - smoothstep(0.0, 0.5, ey)));
      c = mix(c, puff, body * mix(0.55, 0.96, lit_) * loose * (1.0 - uAir.w));
    }
    // A full cover is one layer seen from below, lighter and darker in patches.
    float off = 1.0 / (e + 0.17);
    vec2 h = vec2((p.x - 0.5) * uWide * off * 1.1 + uDeck.w * 0.014, off * 2.1) + uAir.zy;
    float heap = fbm(h + (noise(h * 2.6 + 9.0) - 0.5) * 0.5);
    float base = mix(0.76, 0.24, uDeck.x);
    float body = smoothstep(base, base + 0.09, heap) * smoothstep(0.0, 0.05, e) * (1.0 - uAir.w) * smoothstep(0.5, 0.85, uDeck.x);
    float belly = smoothstep(base + 0.03, base + 0.36, heap);
    c = mix(c, mix(sunny, dull, belly * mix(0.62, 0.7, veil)), body * mix(0.55, 0.96, lit_));
  }
  float r = length(d), size = mix(0.034, 0.027, smoothstep(0.0, 20.0, a));
  // Low down the air squeezes the sun flat, reddens it, and its edge is darker than its middle.
  float flat_ = length(d * vec2(1.0, mix(1.22, 1.0, smoothstep(0.0, 5.0, a)))) / size;
  // Behind a low cover it is a pale spot with no edge.
  // High up it is too bright to have an edge: a white middle that goes over into its glare.
  float high = smoothstep(4.0, 26.0, a) * thin;
  float blur = soft + veil * 0.9 + high * 0.3;
  float disc = (1.0 - smoothstep(-blur, blur, flat_ - 1.0)) * smoothstep(-2.5, -0.5, a) * (1.0 - 0.45 * veil);
  vec3 hot = mix(mix(uDusk, vec3(1.0, 0.58, 0.26), 0.45) * 1.12, vec3(1.0, 0.95, 0.80), smoothstep(0.5, 7.0, a));
  hot = mix(hot, vec3(1.0, 0.995, 0.97), smoothstep(7.0, 24.0, a)) * (1.0 - 0.14 * flat_ * flat_ * (1.0 - smoothstep(2.0, 8.0, a)));
  vec3 halo = mix(mix(uDusk, uDay, 0.6), vec3(1.0, 0.97, 0.88), smoothstep(0.0, 18.0, a));
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(halo, 0.0, 1.0) * (exp(-max(0.0, r - size) * 17.0) * mix(0.4, 0.62, smoothstep(0.0, 14.0, a)) + exp(-r * 5.0) * mix(0.4, 0.24, smoothstep(3.0, 20.0, a))) * smoothstep(-5.0, 1.0, a) * (1.0 - 0.6 * veil));
  float out_ = max(0.0, r - size * 0.8);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - vec3(1.0, 0.99, 0.96) * (exp(-out_ * 55.0) * 0.9 + exp(-out_ * 16.0) * 0.3) * high);
  c = min(mix(c, mix(hot, vec3(1.0, 0.985, 0.96), max(veil * 0.7, high)), disc), 1.0);
  float y = p.y - SHORE;
  if (y < 0.14) {
    edge = uPixel * (1.0 + soft * 4.0);
    float x = q.x / K, back = 1.0 - smoothstep(0.05, 0.75, x);
    vec3 haze = mix(low, top, 0.25);
    vec3 pine = mix(mix(vec3(0.13, 0.2, 0.15), vec3(0.09, 0.22, 0.09), uLand.w), vec3(0.74, 0.8, 0.88), uYear.x * 0.55);
    float wood = noise(vec2(x * 130.0, y * 160.0));
    float low_ = (uCeil - SHORE) / 0.57; // where the sun goes lower, so do the hills it sets behind
    float sunward = sign(sun.x - p.x) * smoothstep(-4.0, 6.0, a);
    // The farthest ridge is almost the colour of the air in front of it.
    float h0 = (0.02 + (0.032 + 0.06 * back) * hill(x * 1.25 + 40.0)) * low_;
    c = mix(c, mix(lit(pine, 0.5), haze, 0.82), under(y - h0));
    float at1 = x * 2.1 + 3.0, h1 = (0.018 + (0.034 + 0.055 * back) * hill(at1)) * low_;
    // A slope that faces the sun is lighter, and the forest on it is not all one colour.
    float slope = (hill(at1 + 0.03) - hill(at1 - 0.03)) * 9.0;
    float facing = clamp(0.5 - slope * sunward, 0.0, 1.0);
    float patch_ = noise(vec2(x * 46.0, y * 150.0 + x * 9.0)) * 0.6 + wood * 0.4;
    float h2 = 0.004 + 0.044 * low_ * hill(x * 2.9 + 21.0) * (0.45 + 1.5 * abs(p.x - 0.5)) + 0.005 * uLand.y * tops(x * 150.0);
    float h3 = 0.003 + 0.01 * one(x * 3.0 + 2.0) + 0.015 * uLand.y * (0.35 + 0.75 * max(tops(x * 148.0), tops(x * 97.0 + 0.5))) * (0.35 + 0.9 * one(x * 11.0));
    vec3 snowy = mix(lit(pine * (0.55 + 0.9 * patch_), 0.2 + 0.6 * facing), white * (0.85 + 0.15 * facing), uYear.x * smoothstep(0.35, 0.65, one(x * 13.0 + y * 90.0)));
    // The air lies thickest in the valleys, so every ridge fades toward its foot.
    c = mix(c, mix(snowy, haze, 0.52 + 0.34 * (1.0 - clamp(y / max(h1, 0.001), 0.0, 1.0))), under(y - h1));
    vec3 mixed = mix(pine, leaf, smoothstep(0.45, 0.75, wood) * (1.0 - uYear.x * 0.7) * uLand.y * (1.0 - uLand.w));
    c = mix(c, mix(lit(mixed * 0.8, 0.5), haze, 0.30 + 0.34 * (1.0 - clamp(y / max(h2, 0.001), 0.0, 1.0))), under(y - h2));
    vec3 bank = mix(lit(mix(mixed, leaf, uYear.y * 0.3) * 0.5, 0.35), white, uYear.x * (1.0 - smoothstep(0.002, 0.006, y)) * 0.8);
    c = mix(c, mix(bank, haze, 0.07), under(y - h3));
    float mist = smoothstep(-9.0, 0.0, a) * (1.0 - smoothstep(6.0, 18.0, a)) * step(uMinute, uNoon) * (1.0 - uYear.x);
    c = mix(c, mix(low, vec3(1.0), 0.25) * 0.92, mist * 0.65 * exp(-y * 34.0));
    // A sun just behind the hills still shines over them.
    float behind = smoothstep(-2.0, 0.3, a) * (1.0 - smoothstep(3.0, 8.0, a)) * under(heightOf(a) - SHORE - h1 - 0.004);
    float r = length(d);
    c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(uDusk, vec3(1.0, 0.78, 0.5), 0.5) * behind * (exp(-r * 34.0) * 0.95 + exp(-r * 9.0) * 0.24));
  }
  return c;
}`;

/** The near point: spruces in tiers that narrow upward, two birches that show the season,
 *  and a jetty. Returns light and cover. At 0, 0 is the left edge
 *  and the water. */
const POINT = `vec4 shore(vec2 p, float soft) {
  edge = uPixel / K * (0.8 + soft * 3.0);
  float x = p.x, y = p.y;
  float toSun = sign(sun.x * uWide - x * K);
  vec4 c = vec4(0.0);
  float bank = (0.016 + 0.012 * one(x * 17.0)) * (1.0 - smoothstep(0.22, 0.37, x)) - 0.0015;
  float rag = noise(p * vec2(260.0, 420.0));
  for (int i = 0; i < 12; i++) {
    float n = float(i), h = hash(vec2(n, 5.0));
    float back = step(n, 4.5);
    float at = back > 0.0 ? n * 0.052 + 0.026 * h : (n - 5.0) * 0.04 - 0.012 + 0.016 * h;
    float tall = (back > 0.0 ? 0.12 + 0.05 * h : (0.12 + 0.14 * hash(vec2(n, 9.0))) * (1.0 - 0.07 * (n - 5.0))) * uLand.y;
    float t = (y - 0.012) / max(tall, 0.001);
    if (t < 0.0 || t > 1.0) continue;
    float off = x - at;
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
    float wide = tall * (0.17 + 0.07 * h) * (1.0 - t) * (1.0 - 0.4 * tier) * (0.72 + 0.5 * rag) + 0.001;
    float facing = smoothstep(-0.6, 1.0, off * toSun / wide);
    vec3 bough = lit(vec3(0.08, 0.15, 0.1) * (0.7 + 0.5 * h) * (1.25 - 0.7 * tier), 0.75 * facing);
    bough = mix(bough, white * (0.62 + 0.38 * facing), uYear.x * smoothstep(0.3, 0.6, rag * 0.6 + 0.5 - 0.5 * tier) * 0.85);
    lay(c, mix(bough, mix(low, top, 0.4), back * 0.16), under(abs(off) - wide));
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
      float th = float(j) / 7.0 * 6.2832 + n * 0.7 + 0.05 * sin(uTime * 0.7 + float(j)), long_ = 0.055 + 0.012 * hash(vec2(float(j), n));
      vec2 r = vec2(x, y) - crown, dir = vec2(cos(th), sin(th) * 0.3 + 0.12);
      float along = dot(r, normalize(dir)) / long_, side = dot(r, vec2(-normalize(dir).y, normalize(dir).x)) + along * along * long_ * 0.9;
      float frond = under(abs(side) - 0.009 * sin(3.1416 * clamp(along, 0.0, 1.0)) * (0.75 + 0.25 * sin(along * 60.0))) * step(0.0, along) * step(along, 1.0);
      lay(c, lit(vec3(0.08, 0.2, 0.07) * (0.85 + 0.3 * hash(vec2(float(j), 3.0))), 0.2 + 0.6 * smoothstep(-0.5, 1.0, dir.x * toSun + dir.y)), frond);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (uLand.w > 0.5) break;
    float n = float(i), at = 0.262 + 0.043 * n, tall = (0.115 - 0.03 * n) * uLand.y;
    vec2 s = vec2(x - at - 0.004 * sin(y * 40.0 + n * 2.0), y - 0.008);
    if (abs(s.x) > 0.05 || s.y < 0.0 || s.y > tall * 1.3) continue;
    float trunk = under(abs(s.x) - 0.0016 * (1.2 - s.y / tall));
    vec2 crown = (s - vec2(0.0, tall * 0.68)) / vec2(0.03 - 0.005 * n, tall * 0.5);
    float lace = noise(s * 260.0) * 0.6 + noise(s * 110.0 + n) * 0.6;
    float full = 1.0 - smoothstep(0.55, 1.0, length(crown) + (lace - 0.6) * 0.7);
    full *= max(0.45 * uYear.z * smoothstep(0.3, 0.8, lace), step(uYear.z + 0.02, lace + 0.35 * (1.0 - uYear.z)));
    lay(c, lit(vec3(0.7), 0.5), trunk * step(s.y, tall));
    lay(c, lit(leaf * (0.55 + 0.7 * lace), 0.15 + 0.8 * smoothstep(-0.8, 0.9, crown.x * toSun + crown.y * 0.5)), full);
  }
  vec3 earth = mix(lit(mix(vec3(0.1, 0.15, 0.06), leaf * 0.6, 0.45) * (0.7 + 0.6 * rag), 0.4), white * (0.8 + 0.2 * clamp(y / max(bank, 0.001), 0.0, 1.0)), uYear.x * smoothstep(0.001, 0.004, y));
  lay(c, earth, under(y - bank));
  float plankY = abs(y - 0.0105) - 0.0016, pier = step(0.31, x) * step(x, 0.435);
  float post = step(abs(fract((x - 0.318) / 0.037) - 0.5), 0.035) * step(y, 0.0105);
  lay(c, mix(lit(vec3(0.24, 0.2, 0.18), 0.4), white, uYear.x * step(0.0105, y)), pier * max(post, under(plankY)));
  return c;
}`;

/** Reeds at the viewer's feet, in the right corner. */
const REEDS = `vec4 reeds(vec2 p) {
  vec4 c = vec4(0.0);
  float far = (1.0 - p.x) * uWide / K;
  if (p.y > 0.25 * K || far > 0.62 || uLand.y == 0.0) return c;
  vec3 straw = mix(mix(vec3(0.16, 0.24, 0.08), vec3(0.62, 0.44, 0.18), max(uYear.y, uYear.z)), vec3(0.7, 0.62, 0.52), uYear.x * 0.6);
  for (int i = 0; i < 3; i++) {
    float n = float(i), many = 46.0 - 9.0 * n;
    float x = far * many + n * 0.37, y = p.y / K;
    for (int j = -1; j < 2; j++) {
      float cell = floor(x) + float(j), h = hash(vec2(cell, n + 11.0));
      float tall = (0.07 + 0.15 * h) * (1.0 - smoothstep(0.12, 0.6, cell / many + 0.16 * h)) * (0.72 + 0.14 * n) * uLand.y;
      float t = y / max(tall, 0.001);
      if (t > 1.0 || tall < 0.025) continue;
      float lean = (h - 0.45) * 1.1 - uFall.w * uFall.z * 0.7 + (0.1 + 0.2 * uFall.z) * sin(uTime * (0.6 + 1.6 * uFall.z) + cell * 0.35 + h * 3.0) * (1.0 - uYear.x * 0.6);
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
const ALL = `void main() {
  a = sunAt(uMinute);
  sun = vec2(uMinute / 1440.0, heightOf(a));
  K = clamp(uWide * 0.55, 0.8, 1.2);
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
  key *= 1.0 - 0.65 * veil;
  amb = mix(amb, lead * 0.72 + uNight * 0.07 * dark, veil * 0.8);
  white = lit(vec3(1.25), 0.45);
  white = mix(vec3(dot(white, vec3(0.34))), white, mix(0.62, 0.85, dark)) * vec3(0.97, 1.0, 1.05);
  leaf = mix(mix(mix(vec3(0.15, 0.27, 0.09), vec3(0.34, 0.46, 0.12), uYear.w), vec3(0.86, 0.4, 0.07), uYear.y), vec3(0.22, 0.17, 0.15), uYear.z);

  vec2 p = vAt;
  vec3 c;
  float wave = 0.0, deep = 0.0, mirror = 1.0;
  // The sky is called from one place only, for the point itself or for its mirror image in the lake.
  // Each call is a whole copy of the sky for the graphics driver to prepare, and on Windows that took
  // a second or more for the second copy alone.
  bool water = p.y < SHORE;
  vec2 eye = p;
  float soft = 0.06, swell = 0.0, wind = 0.0, crust = 0.0, drift = 0.0, dust = 0.0, crack = 0.0, open = 1.0 - uLand.x, chop_ = 1.0;
  if (water) {
    deep = (SHORE - p.y) / SHORE;
    float fine = mix(150.0, 26.0, sqrt(deep)) * (0.85 + 0.5 * uFall.z);
    wave = noise(vec2(p.x * uWide * fine * 0.16 + uDeck.w * 0.12, p.y * fine * 2.6 + uTime * 0.7)) - 0.5;
    swell = noise(vec2(p.x * uWide * 3.0 - uTime * 0.1, p.y * 34.0 + uTime * 0.35)) - 0.5;
    wind = smoothstep(0.35, 0.7, noise(vec2(p.x * uWide * 1.4 + uTime * 0.02, deep * 5.0 + 3.0))) * mix(0.4, 1.0, day);
    float far = 1.0 / (deep + 0.09);
    vec2 floe = vec2((p.x - 0.5) * uWide * far, far * 1.6);
    if (uLand.x > 0.0) {
      floe = mat2(0.94, -0.34, 0.34, 0.94) * floe;
      drift = noise(floe * vec2(2.6, 6.5));
      crust = noise(floe * 1.3 + 3.0) * 0.48 + drift * 0.34 + noise(floe * vec2(9.0, 24.0)) * 0.18;
      float cover = crust + uLand.x * 0.68 + 0.2 * exp(-deep * 9.0);
      crust = smoothstep(0.795, 0.835, cover);
      // Round the snow lies a thin dusting, and the wind has drawn streaks of it over the bare ice.
      dust = max(smoothstep(0.72, 0.80, cover) * 0.55, smoothstep(0.5, 0.85, noise(floe * vec2(0.9, 13.0) + 5.0)) * 0.3);
      // Cracks run through the ice, a pixel or two wide wherever they are.
      float one_ = noise(floe * vec2(1.3, 2.6) + 11.0) - 0.5, two = noise(floe * vec2(3.1, 6.4) + 3.0) - 0.47;
      crack = max(1.0 - smoothstep(0.0, fwidth(one_) * 2.2, abs(one_)), 0.55 * (1.0 - smoothstep(0.0, fwidth(two) * 1.6, abs(two)))) * smoothstep(0.02, 0.2, deep);
    }
    mirror = 1.0 - smoothstep(0.0, 0.7, crust);
    // A calm lake is a mirror. Wind and rain break it up.
    float chop = chop_ = 0.4 + 2.0 * uFall.z + 0.6 * uFall.x, rough = (0.45 + 0.9 * wind) * chop * open;
    eye = vec2(p.x + (wave * 0.014 + swell * 0.01) * (0.3 + deep * 1.6) * rough / uWide, SHORE + (SHORE - p.y) * 1.2 + wave * 0.05 * (0.2 + deep) * rough);
    soft = 0.5;
  }
  c = sky(eye, soft);
  if (water) {
    c *= mix(0.86, 0.6, deep);
    vec3 body = mix(top * 0.45, vec3(0.05, 0.2, 0.3) * (0.4 + key), 0.4 * day);
    c = mix(c, body, (0.14 + 0.34 * deep) * (0.7 + 0.5 * wind));
    float road = bell((p.x - sun.x) * uWide / ((0.035 + deep * 0.16 + 0.1 * smoothstep(0.0, 40.0, a)) * (0.6 + 0.4 * chop_))) * smoothstep(-4.0, 0.5, a);
    float pale = bell((p.x - uLuna.x) * uWide / (0.03 + deep * 0.12)) * uLuna.z * (1.0 - day);
    vec3 shine = mix(uDusk * vec3(1.2, 0.8, 0.55), mix(uDay, vec3(1.0), 0.45), smoothstep(0.0, 12.0, a)) * road * (1.0 - 0.35 * uAir.x) * (1.0 - 0.7 * veil) + (uNight * 0.4 + 0.45) * pale * 0.8;
    c += shine * (0.5 + open * (1.15 * smoothstep(0.1, 0.4, wave + swell * 0.5) - 0.4) * min(1.25, chop_)) * (1.0 - 0.5 * deep);
    c += key * day * open * smoothstep(0.36, 0.5, wave) * wind * 0.4 * smoothstep(8.0, 30.0, a);
    // In a hard wind the waves break white.
    c = mix(c, white * 0.9, open * smoothstep(0.30, 0.42, wave + swell * 0.4) * (0.4 + 0.6 * wind) * smoothstep(0.5, 0.9, uFall.z) * 0.75 * (0.3 + 0.7 * deep));
    float lane = (0.36 * K + 0.5 * pow(deep, 1.25) + 0.03 * sin(deep * 8.0) * deep - p.x * uWide) / (0.004 + 0.03 * deep);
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
    vec3 wash = mix(vec3(0.08, 0.72, 0.42), vec3(0.55, 0.22, 0.36), smoothstep(0.45, 1.05, uOval.z) * 0.3) * uOval.z * uOval.z * 1.3 * uOval.w * lights * (1.0 - veil);
    snow += wash * (0.07 + 0.42 * exp(-deep * 3.2)) * (0.65 + 0.7 * noise(vec2(p.x * uWide * 2.4 + uTime * 0.04, deep * 3.0 - uTime * 0.02)));
    // Packed snow has a little sheen, so the brightest folds show in it faintly, drawn out toward the eye.
    snow += shimmer * (0.2 - 0.12 * deep);
    c = mix(ice, snow, crust * 0.96);
  }
  float up = (p.y - BASE) / K;
  vec2 s = vec2(p.x * uWide / K, abs(up));
  if (s.x < 0.5 && s.y < 0.27) {
    float wet = step(up, 0.0);
    s += wet * vec2(wave * 0.012 * (0.3 + s.y * 9.0), wave * 0.03 * s.y * 8.0) * (1.0 - uLand.x);
    vec4 land = shore(s, wet);
    land *= mix(1.0, mirror * 0.85, wet);
    c = c * (1.0 - land.a) + land.rgb * mix(1.0, 0.82, wet);
  }
  vec4 front = reeds(p);
  c = mix(c, front.rgb, front.a);
  float m = vAt.x * 1440.0, h = heightOf(sunAt(m));
  float tilt = dFdx(h) / uPixel, off = abs(vAt.y - h) / uPixel / sqrt(1.0 + tilt * tilt);
  float hour = floor(m / 60.0 + 0.5) * 60.0, bead = heightOf(sunAt(hour));
  float ring = length(vec2((m - hour) / 1440.0 * uWide, vAt.y - bead)) / uPixel;
  float gone = uMinute - m, trail = step(0.0, gone) * exp(-gone / 260.0) * smoothstep(-2.0, 0.0, a);
  float clear = smoothstep(0.036, 0.06, length((vAt - sun) * vec2(uWide, 1.0)));
  float line = (1.0 - smoothstep(0.5, 1.5, off)) * (0.22 + 0.6 * trail) + exp(-off * 0.32) * 0.28 * trail;
  line = max(line * smoothstep(SHORE - 0.002, SHORE + 0.004, h), (1.0 - smoothstep(1.3, 2.3, ring)) * 0.85 * smoothstep(SHORE, SHORE + 0.004, bead));
  c = mix(c, mix(vec3(1.0), uDay + 0.1, 0.35 * trail), line * clear * uPath);

  float falls = max(uFall.x, uFall.y);
  if (falls > 0.001) {
    // What falls hides the far shore first, and greys the rest a little.
    vec3 grey = mix(top, low, 0.5);
    c = mix(c, grey, falls * (0.1 + 0.6 * exp(-abs(vAt.y - SHORE) * 10.0)));
    vec2 g = vec2(vAt.x * uWide, vAt.y);
    vec3 drop = mix(grey, vec3(1.0), 0.45) * (0.35 + 0.65 * day);
    for (int i = 0; i < 3; i++) {
      // Three depths. What is near is larger and falls faster.
      float n = float(i), near = 1.0 + n * 0.8;
      if (uFall.x > 0.0) {
        // Rain falls in streaks that lean with the wind.
        vec2 r = vec2((g.x + g.y * uFall.w * (0.08 + 0.5 * uFall.z)) * 80.0 / near, g.y * 8.0 / near + uTime * (7.0 + 2.0 * n));
        float col = floor(r.x), h = hash(vec2(col, n + 3.0)), along = r.y + h * 7.0;
        float there = step(1.0 - (0.12 + 0.6 * uFall.x), hash(vec2(col + n * 31.0, floor(along))));
        float line = 1.0 - smoothstep(0.02, 0.07, abs(fract(r.x) - 0.5));
        float long_ = smoothstep(0.0, 0.08, fract(along)) * (1.0 - smoothstep(0.3, 0.62, fract(along)));
        c = mix(c, drop, line * long_ * there * (0.10 + 0.05 * n));
      }
      if (uFall.y > 0.0) {
        // Snow falls slowly, and sways.
        vec2 f = g * 30.0 / near;
        f.y += uTime * (0.5 + 0.28 * n);
        f.x += sin(uTime * 0.7 + f.y * 0.8 + n * 2.0) * 0.22 - uFall.w * uFall.z * uTime * (0.6 + 0.3 * n);
        vec2 id = floor(f);
        float h = hash(id + n * 17.0), k = hash(id.yx + n * 5.3 + 2.0);
        float there = step(1.0 - (0.18 + 0.75 * uFall.y), hash(id * 1.7 + n + 0.5));
        float wide = 0.05 + 0.07 * h;
        float flake = 1.0 - smoothstep(wide * 0.35, wide, length(fract(f) - 0.5 - (vec2(h, k) - 0.5) * 0.6));
        c = mix(c, min(white * 1.08, vec3(1.0)), flake * there * (0.5 + 0.16 * n));
      }
    }
  }
  vec2 v = vAt - 0.5;
  c *= 1.0 - dot(v, v) * 0.32;
  c += (hash(vAt * 771.0 + fract(uTime)) - 0.5) / 170.0;
  oColour = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** The same shore every day of the year. Across is the time of day, and the sun follows its real
 *  path. The weather, the snow and the trees are made up; the sun, the moon's shape and the times
 *  are not. */
export const LANDSCAPE = WORLD + CURTAINS + BEYOND + POINT + REEDS + ALL;
