import { INKS, NOISE } from "./gl.js";

const SPHERE = `
const float PI = 3.14159265;
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0, 1);
  return mix(mix(mix(hash3(i), hash3(i + o.yxx), f.x), mix(hash3(i + o.xyx), hash3(i + o.yyx), f.x), f.y),
             mix(mix(hash3(i + o.xxy), hash3(i + o.yxy), f.x), mix(hash3(i + o.xyy), hash3(i + o.yyy), f.x), f.y), f.z);
}
float fbm3(vec3 p) { p += 40.0; float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise3(p); p = p * 2.07 + 11.3; a *= 0.5; } return s; }
vec3 ball(vec2 at) { vec2 a = (at - 0.5) * vec2(2.0 * PI, PI); return vec3(cos(a.y) * cos(a.x), cos(a.y) * sin(a.x), sin(a.y)); }`;

type Four = [number, number, number, number];
const list = (name: string, all: Four[]) =>
  `const vec4 ${name}[${all.length}] = vec4[](${all.map((v) => `vec4(${v.map((n) => n.toFixed(1)).join(",")})`).join(",")});`;

// East, north, and how far it reaches each way, in degrees.
const SAND = list("SAND", [
  [10, 23, 27, 8], [-6, 22, 11, 8], [46, 23, 11, 9], [58, 36, 9, 7], [83, 39, 8, 3], [104, 43, 11, 4], [71, 27, 4, 4], [129, -25, 15, 8],
  [19, -24, 6, 6], [-69, -22, 2.5, 8], [-69, -44, 3.5, 7], [-112, 34, 7, 6], [-104, 28, 4, 5], [46, 7, 5, 6], [65, 45, 13, 4],
]);
const WOODS = list("WOODS", [
  [-62, -5, 13, 10], [20, 0, 10, 6], [110, 1, 17, 9], [102, 17, 7, 8], [-5, 6.5, 9, 3], [-86, 14, 8, 5], [-81, 37, 9, 9], [12, 52, 18, 8],
  [-50, -25, 7, 6], [141, -5, 9, 4], [113, 27, 9, 6], [137, 37, 6, 7], [-124, 47, 4, 8], [172, -42, 6, 6], [-73, -42, 3, 6], [79, 18, 7, 9], [35, -10, 9, 9],
]);
const ICE = list("ICE", [[-42, 73, 15, 9], [-41, 64, 5, 5], [-18, 64.6, 3, 0.9], [88, 33.5, 3, 1.5], [-76, 75, 11, 5]]);
// From one place to another.
const PEAKS = list("PEAKS", [
  [74, 35, 84, 29], [84, 29, 97, 28], [80, 35, 96, 35], [-75, 7, -79, -4], [-79, -4, -70, -16], [-70, -16, -70, -35], [-70, -35, -73, -50],
  [-106, 35, -115, 49], [-115, 49, -132, 60], [-135, 60, -152, 63], [6, 45, 14, 47], [40, 43.5, 48, 41], [70, 41, 88, 43], [88, 48, 98, 51],
  [7, 61, 18, 68.5], [60, 52, 62, 67], [38, 8, 39, 13], [46, 36, 55, 29], [-6, 32, 6, 35.5], [168, -45, 173, -41.5],
  [130, 65, 150, 62], [100, 27, 104, 33], [-121, 37, -121, 49],
]);

/** The ground, painted once: its colour, and its height in alpha. The coast comes from the map. */
export const PAINT = `${SPHERE}${SAND}${WOODS}${ICE}${PEAKS}
in vec2 vAt; out vec4 oGround;
float within(vec4 b, vec2 p) { return 1.0 - smoothstep(0.45, 1.15, length((p - b.xy) / b.zw)); }
void main() {
  vec3 n = ball(vAt);
  vec2 here = (vAt - 0.5) * vec2(360.0, 180.0);
  vec3 drift = vec3(fbm3(n * 7.0), fbm3(n * 7.0 + 9.0), fbm3(n * 7.0 + 21.0)) - 0.49;
  vec2 p = here + drift.xy * vec2(13.0 / max(0.25, cos(radians(here.y))), 13.0);
  float fine = fbm3(n * 60.0), broad = fbm3(n * 16.0);
  float sand = 0.0, woods = 0.0, ice = 0.0, high = 0.0;
  for (int i = 0; i < SAND.length(); i++) sand = max(sand, within(SAND[i], p));
  for (int i = 0; i < WOODS.length(); i++) woods = max(woods, within(WOODS[i], p));
  for (int i = 0; i < ICE.length(); i++) ice = max(ice, within(ICE[i], here + drift.xy * 5.0));
  float squeeze = cos(radians(here.y));
  for (int i = 0; i < PEAKS.length(); i++) {
    vec2 a = PEAKS[i].xy, b = PEAKS[i].zw, along = (b - a) * vec2(squeeze, 1.0), off = (here + drift.xz * 5.0 - a) * vec2(squeeze, 1.0);
    float d = length(off - along * clamp(dot(off, along) / dot(along, along), 0.0, 1.0));
    high = max(high, exp(-d * d / 5.0));
  }
  float far = abs(p.y);
  vec3 c = mix(vec3(0.15, 0.24, 0.08), vec3(0.40, 0.36, 0.17), smoothstep(4.0, 17.0, far));
  c = mix(c, vec3(0.29, 0.31, 0.14), smoothstep(28.0, 42.0, far));
  c = mix(c, vec3(0.13, 0.20, 0.10), smoothstep(50.0, 58.0, far));
  c = mix(c, vec3(0.35, 0.33, 0.25), smoothstep(64.0, 71.0, far));
  c = mix(c, mix(vec3(0.07, 0.17, 0.05), vec3(0.15, 0.23, 0.09), smoothstep(15.0, 45.0, far)), woods * 0.88);
  c = mix(c, mix(vec3(0.82, 0.64, 0.40), vec3(0.70, 0.46, 0.28), smoothstep(0.40, 0.62, broad)), sand * 0.94);
  if (here.x > 110.0 && here.y < -10.0) c = mix(c, vec3(0.62, 0.34, 0.19), sand * 0.6);
  float ridge = 1.0 - abs(fbm3(n * 46.0) * 2.0 - 1.0);
  float height = clamp(0.10 * fine + high * (0.30 + 0.75 * pow(ridge, 3.0)), 0.0, 1.0);
  c = mix(c, vec3(0.41, 0.34, 0.27), high * 0.55);
  c *= 0.72 + 0.56 * fine;
  ice = max(ice, max(1.0 - smoothstep(-68.0, -64.0, here.y), smoothstep(79.0, 82.0, here.y + drift.x * 6.0)));
  ice = max(ice, smoothstep(0.50, 1.05, height) * smoothstep(0.3, 0.9, high) * smoothstep(24.0, 46.0, far + fine * 14.0));
  c = mix(c, vec3(0.90, 0.94, 0.98) * (0.93 + 0.12 * fine), ice);
  oGround = vec4(clamp(c, 0.0, 1.0), height);
}`;

/** Two layers of clouds, painted once. They slide over each other, so the sky keeps changing. */
export const CLOUDS = `${SPHERE}
in vec2 vAt; out vec4 oClouds;
float layer(vec3 n, float seed) {
  float north = asin(n.z) / PI * 180.0;
  for (int i = 0; i < 3; i++) {
    float s = seed + float(i) * 5.3;
    vec3 q = n * (2.2 + float(i) * 1.9) + s;
    vec3 pull = vec3(noise3(q), noise3(q + 17.0), noise3(q + 31.0)) - 0.5;
    n = normalize(n + cross(n, pull) * (0.25 / (1.0 + float(i))));
  }
  float c = fbm3(n * vec3(4.2, 4.2, 6.5) + seed);
  float wisp = fbm3(n * vec3(15.0, 15.0, 24.0) + seed * 2.0);
  // Cloudy along the equator and where the west winds blow, clear over the deserts.
  float rain = (north - 5.0) / 8.0, dry = (abs(north) - 24.0) / 9.0;
  float belt = 0.10 * exp(-rain * rain) + 0.11 * smoothstep(30.0, 55.0, abs(north)) - 0.09 * exp(-dry * dry);
  return clamp((c + belt - 0.44) * 2.7 + (wisp - 0.5) * 1.25, 0.0, 1.0);
}
void main() { vec3 n = ball(vAt); oClouds = vec4(layer(n, 3.0), layer(n, 47.0), 0.0, 1.0); }`;

/** The Earth as it is lit right now. As seen, x is right, y is up and z is toward us. */
export const EARTH = `${INKS}${NOISE}
in vec2 vAt; out vec4 oColour;
uniform sampler2D uGround, uClouds, uMap;  // the map: land in red, city lights in green
uniform mat3 uFace;                        // from what we see to the Earth's own axes
uniform vec3 uSun;                         // the way to the sun, from the Earth
uniform float uSize, uTime, uPixel, uReady, uWinter;
const float PI = 3.14159265;
void main() {
  vec2 p = (vAt * 2.0 - 1.0) / uSize;
  float px = uPixel * 2.0 / uSize, r = length(p);
  float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, r);
  vec3 sunHere = uSun * uFace;
  vec3 c = vec3(0.0);
  vec3 blue = mix(uNight, vec3(0.30, 0.60, 1.0), 0.72);
  if (r < 1.0 + px) {
    vec3 n = r > 1.0 ? vec3(p / r, 0.0) : vec3(p, sqrt(1.0 - r * r));
    vec3 e = uFace * n;
    float north_ = asin(clamp(e.z, -1.0, 1.0));
    vec2 at = vec2(atan(e.y, e.x) / (2.0 * PI) + 0.5, north_ / PI + 0.5);
    float wide = px / (2.0 * PI) / max(n.z, 0.12), size = float(textureSize(uMap, 0).x);
    float lodMap = max(0.0, log2(wide * size)), lod = max(0.0, log2(wide * 2048.0));
    vec3 map = textureLod(uMap, at, lodMap).rgb * uReady;
    float soft = clamp(wide * size * 0.5, 0.14, 0.5);
    float land = smoothstep(0.5 - soft, 0.5 + soft, map.r);
    float shelf = textureLod(uMap, at, log2(size / 220.0)).r * uReady;

    vec4 ground = textureLod(uGround, at, lod);
    vec3 east = normalize(vec3(-e.y, e.x, 1e-5)), north = cross(e, east);
    float s = dot(e, uSun);
    vec2 lit = vec2(dot(uSun, east), dot(uSun, north));
    float stride = exp2(lod) / 2048.0;
    float rise = textureLod(uGround, at + lit * vec2(stride, stride * 2.0), lod).a - ground.a;
    float relief = clamp(1.0 - rise * 5.0 * smoothstep(-0.05, 0.15, s), 0.45, 1.6);

    float way = degrees(north_);
    float rough = noise(at * vec2(90.0, 45.0)) * 9.0 + noise(at * vec2(420.0, 210.0)) * 1.8;
    float line = way > 0.0 ? mix(74.0, 49.0, smoothstep(-0.7, 1.0, uWinter)) : mix(74.0, 52.0, smoothstep(-0.7, 1.0, -uWinter));
    // The sea keeps western Europe mild.
    float west = (at.x - 0.5) * 360.0 / 14.0;
    line += 8.0 * exp(-west * west) * step(0.0, way);
    // High ground holds snow in its winter; in summer only the highest peaks keep a little.
    float cold = smoothstep(-0.7, 1.0, way > 0.0 ? uWinter : -uWinter);
    float snow = smoothstep(line - 7.0, line + 9.0, abs(way) + rough - 6.0 + ground.a * mix(7.0, 16.0, cold));
    vec3 dry = mix(ground.rgb, vec3(0.86, 0.90, 0.95), snow * 0.86) * relief;

    vec3 sea = mix(vec3(0.010, 0.045, 0.125), vec3(0.030, 0.170, 0.250), smoothstep(0.02, 0.60, shelf));
    float pack = clamp(smoothstep(77.0, 83.0, way + rough * 0.6 + uWinter * 4.0) + smoothstep(64.0, 70.0, -way + rough * 0.5 - uWinter * 3.0), 0.0, 1.0);
    sea = mix(sea, vec3(0.72, 0.80, 0.88), pack * 0.9);

    // Whole turns an hour, as that is when uTime starts over.
    float turn = uTime / 3600.0;
    vec2 a1 = at + vec2(turn, 0.0), a2 = at + vec2(turn * 2.0 + 0.37, 0.0);
    float cloud = textureLod(uClouds, a1, lod).r, other = textureLod(uClouds, a2, lod).g;
    cloud = smoothstep(0.06, 0.95, max(cloud * 0.95, other * 0.8 * (0.35 + cloud)));
    float over = smoothstep(0.1, 0.95, textureLod(uClouds, a1 + lit * vec2(0.0024, 0.0048), lod + 1.0).r * 0.95);

    float day = smoothstep(-0.10, 0.16, s), up = max(0.0, s);
    vec3 beam = mix(mix(uDusk, vec3(1.0, 0.62, 0.42), 0.6), vec3(1.0, 0.985, 0.95), smoothstep(-0.04, 0.09, s));
    vec3 light = beam * (0.035 + 1.36 * pow(up + 1e-4, 0.92)) * day;
    float mirror = max(1e-4, dot(e, normalize(uSun + uFace[2] + 1e-5)));
    float shine = (pow(mirror, 420.0) * 0.7 + pow(mirror, 60.0) * 0.22 + pow(mirror, 12.0) * 0.05) * (1.0 - cloud * 0.8);
    vec3 body = mix(sea, dry, land) * light * (1.0 - over * 0.42 * day);
    body += beam * shine * (1.0 - land) * (1.0 - pack) * day;

    // The night side: a trace of moonlight, and where the people are.
    float dark = 1.0 - smoothstep(-0.16, 0.05, s);
    body += blue * 0.045 * smoothstep(-0.14, -0.01, s) * (1.0 - day);
    body += mix(sea * 0.5, dry * 0.3, land) * mix(uNight, vec3(0.4, 0.55, 0.9), 0.6) * 0.62 * dark;
    float lamps = map.g * smoothstep(0.02, 0.5, map.r);
    float glow = textureLod(uMap, at, lodMap + 2.5).g * uReady;
    // Lone lamps fade; where many are together they run into one glow, as towns do.
    float crowd = smoothstep(0.03, 0.3, glow);
    body += (mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.93, 0.74), smoothstep(0.35, 1.0, lamps)) * pow(lamps + 1e-5, 0.85) * 1.5 * (0.3 + 0.7 * crowd)
      + vec3(1.0, 0.55, 0.2) * glow * 1.05) * dark * (1.0 - cloud * 0.75);
    vec3 white = vec3(0.97, 0.98, 1.0) * light * 0.80 + vec3(0.10, 0.13, 0.22) * 0.32 * dark;
    c = mix(body, white, cloud * 0.92);

    // The air is thicker toward the edge, and only glows where the sun reaches it.
    float edge = pow(1.0 - n.z + 1e-4, 2.6), reach = smoothstep(-0.28, 0.45, s), low = (s + 0.005) / 0.045;
    c = mix(c, blue * (0.25 + 0.85 * smoothstep(-0.1, 0.6, s)) * reach, clamp(0.05 * reach + edge * 0.78 * reach, 0.0, 0.85));
    // Dusk colours the air at the rim and the tops of the clouds, not the ground.
    c += mix(uDusk, vec3(1.0, 0.5, 0.35), 0.5) * exp(-low * low) * (edge * 0.24 + cloud * 0.03);
    c = c / (1.0 + max(0.0, max(c.r, max(c.g, c.b)) - 0.72) * 0.6);
    c += (hash(vAt * 771.0) - 0.5) / 255.0;
  }
  float out_ = max(0.0, r - 1.0);
  float side = smoothstep(-0.45, 0.75, dot(p / max(r, 1e-4), sunHere.xy) + sunHere.z * 0.35);
  float air = (exp(-out_ * 42.0) * 0.75 + exp(-out_ * 11.0) * 0.26) * side * (1.0 - smoothstep(0.86, 1.0, r * uSize)) * (1.0 - disc);
  vec3 halo = mix(blue, vec3(0.62, 0.82, 1.0), exp(-out_ * 42.0) * 0.5) * air;
  // On a light page the air has to cover what is behind it to be seen.
  oColour = vec4(max(vec3(0.0), clamp(c, 0.0, 1.0) * disc + halo), disc + air * (1.0 - uDark));
}`;
