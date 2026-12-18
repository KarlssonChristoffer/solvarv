import { INKS, NOISE, SUN } from "./gl.js";

/** A disc of thick dark glass. Its window is the sky, and all that shines on it comes from the sun
 *  or the moon, which goes round it once a day: noon at the top, midnight at the bottom. The band
 *  it runs along is the day's light, and it is as thick as the sun is high. */
export const DIAL = `${INKS}${NOISE}${SUN}
in vec2 vAt; out vec4 oColour;
uniform float uMinute, uTime, uSecond; // uSecond is how far the minute has gone, or under 0 for no second
const float EDGE = 0.97, PANE = 0.755, TRACK = 0.862;

// A colour as light. The inks for a light page are dark, so they get some white first.
vec3 lit(vec3 c) { c = mix(vec3(1.0), c, 0.72 + 0.28 * uDark); return c / max(max(c.r, c.g), max(c.b, 0.001)); }
vec3 add(vec3 c, vec3 l) { return 1.0 - (1.0 - min(c, 1.0)) * exp(-l); }
float coat(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }

// The light of an hour, from the sun's height then.
vec3 hourLight(float a, vec3 N, vec3 D, vec3 Y) {
  vec3 c = mix(N * 0.30, mix(N, D, 0.35) * 0.62, smoothstep(-18.0, -6.0, a));
  c = mix(c, D * vec3(1.0, 0.72, 0.58), smoothstep(-6.0, -0.8, a));
  c = mix(c, mix(D, Y, 0.55), smoothstep(-0.8, 6.0, a));
  return mix(c, mix(Y, vec3(1.0), 0.22), smoothstep(5.0, 32.0, a));
}
float thick(float a) { return 0.0045 + 0.060 * pow(max(0.0, sin(radians(a + 0.8))), 0.62); }

// Stars as a camera sees them with the shutter left open: each draws a bit of its circle.
float trails(vec2 p, float rings, float turn, float px) {
  float r = length(p) * rings, i = floor(r), kind = hash(vec2(i, rings));
  const float CELLS = 30.0;
  float at = fract(atan(p.x, p.y) / TAU - turn + kind) * CELLS, k = floor(at);
  float h = hash(vec2(i + 0.5, k + rings));
  float on = step(1.0 - 0.75 * (i + 0.5) / rings, h);
  float off = (fract(r) - 0.5 - (hash(vec2(k, i + 9.1)) - 0.5) * 0.5) / rings;
  float behind = (0.9 - 0.2 * kind - fract(at)) / CELLS * TAU * length(p);
  float big = hash(vec2(k + 4.7, i)); big *= big * big;
  float wide = max(0.0022 + 0.0035 * big, px * 0.75);
  float head = exp(-(off * off + behind * behind) / (wide * wide));
  float line = exp(-off * off / (wide * wide * 0.4)) * step(0.0, behind) * exp(-behind * 14.0 / max(0.2, length(p)));
  float beat = 0.8 + 0.2 * sin(uTime * (0.7 + h) + h * 90.0);
  return on * (0.25 + 0.9 * big) * (head * 1.5 * beat + line * 0.42);
}

vec3 sky(vec2 z, vec2 way, float a, float turn, vec3 N, vec3 D, vec3 Y, float px) {
  float r = length(z), d = length(z - way * 1.04) * 0.5;
  float day = smoothstep(-3.0, 9.0, a), night = 1.0 - smoothstep(-14.0, -5.0, a);
  vec3 deep = mix(N * vec3(0.022, 0.030, 0.062), N * vec3(0.10, 0.17, 0.31), smoothstep(-17.0, -6.0, a));
  deep = mix(deep, N * vec3(0.22, 0.38, 0.50), smoothstep(-6.0, 1.0, a));
  deep = mix(deep, mix(N, vec3(0.06, 0.40, 0.86), 0.66) * mix(0.62, 0.92, smoothstep(1.0, 0.25, d)), smoothstep(0.0, 14.0, a));
  vec3 c = deep;
  // Low sun: rose, then fire, then gold, the nearer to it the hotter.
  float low = smoothstep(-13.0, -3.0, a) * (1.0 - smoothstep(1.0, 10.0, a));
  c = mix(c, mix(N, D, 0.62) * vec3(0.80, 0.52, 0.78), smoothstep(0.86, 0.30, d) * low * low * mix(0.62, 0.40, day));
  c = mix(c, D * vec3(1.0, 0.66, 0.50), smoothstep(0.60, 0.06, d) * smoothstep(-9.0, -1.0, a) * (1.0 - smoothstep(1.0, 9.0, a)) * 0.9);
  c = mix(c, mix(D, Y, 0.6), smoothstep(0.36, 0.0, d) * smoothstep(-5.0, 1.0, a) * (1.0 - smoothstep(10.0, 30.0, a)) * 0.9);
  // After sunset a cold glow is left where the sun went.
  c = add(c, mix(N, vec3(0.35, 0.85, 1.0), 0.45) * 0.50 * exp(-d * 4.0) * smoothstep(-15.0, -8.0, a) * (1.0 - smoothstep(-7.0, -2.0, a)));
  // High sun: the air whitens toward the edge and toward the sun.
  vec3 pale = mix(vec3(0.72, 0.87, 1.0), Y, 0.12);
  c = mix(c, pale, smoothstep(1.0, 14.0, a) * clamp(0.5 * pow(r, 2.4) + 0.85 * exp(-d * 5.5) + 0.22 * exp(-d * 1.8), 0.0, 1.0));

  if (night < 1.0) {
    vec2 q = z * (1.7 + 0.5 * r * r) + 30.0 * vec2(hash(vec2(uSeed, 1.0)), hash(vec2(uSeed, 2.0))) + vec2(uTime * 0.008, 0.0);
    q += (vec2(fbm(q * 1.1), fbm(q * 1.1 + 5.2)) - 0.5) * 0.9;
    float f = fbm(q * 1.5), g = fbm((q + way * 0.10) * 1.5);
    float much = mix(0.58, 0.48, hash(vec2(uSeed, 3.0)));
    float cloud = smoothstep(much, much + 0.24, f);
    float face = clamp(0.55 + (f - g) * 3.5, 0.0, 1.0);
    vec3 shade = mix(deep * 1.15, mix(deep, vec3(0.80, 0.88, 1.0), 0.45), day);
    vec3 fire = mix(D * vec3(1.05, 0.62, 0.50), vec3(1.0, 0.99, 0.97), smoothstep(1.0, 22.0, a));
    fire = mix(shade, fire, mix(smoothstep(1.0, 0.15, d), 1.0, smoothstep(6.0, 22.0, a)));
    c = mix(c, mix(shade, fire, face), cloud * 0.80 * smoothstep(-9.0, -2.0, a));
  }
  if (night > 0.0) {
    float s = sin(turn * TAU), o = cos(turn * TAU);
    vec2 q = vec2(o * z.x - s * z.y, s * z.x + o * z.y);
    float f = fbm(q * 3.4 + 3.0), g = fbm(q * 9.0 + f * 3.0);
    float off = q.y * 0.94 - q.x * 0.34 - 0.16 + (f - 0.5) * 0.35;
    float galaxy = exp(-off * off * 9.0);
    float lane = smoothstep(0.22, 0.66, g + abs(off) * 0.7);
    c += (mix(N, vec3(0.75, 0.85, 1.0), 0.35) * 0.32 * galaxy + mix(D, vec3(1.0), 0.3) * 0.26 * galaxy * galaxy * f) * (0.25 + f) * lane * night * 0.9;
    float dots = trails(z, 13.0, turn, px) + (trails(z, 24.0, turn, px) * 0.75 + trails(z, 41.0, turn, px) * 0.5) * smoothstep(0.020, 0.008, px);
    c = add(c, mix(N, vec3(1.0), 0.72) * dots * 1.7 * night);
  }
  return c;
}

void main() {
  vec2 p = (vAt * 2.0 - 1.0) * 1.12;
  float px = abs(dFdx(p.x)), r = length(p), a = sunAt(uMinute);
  vec2 dir = p / max(r, 0.0001);
  vec3 N = lit(uNight), D = lit(uDusk), Y = lit(uDay);
  float here = uMinute / 1440.0 * TAU;
  vec2 way = -vec2(sin(here), cos(here)), lamp = way * TRACK, to = lamp - p;
  float far = length(to), up = smoothstep(-1.3, -0.5, a), high = smoothstep(-1.5, -6.0, a);
  float full = 0.5 - 0.5 * cos(uMoon * TAU);
  // All light falls from one lamp: the sun, or whatever the moon gives.
  vec3 shine = mix(mix(N, vec3(1.0), 0.45) * (0.15 + 0.30 * full), hourLight(max(a, -2.0), N, D, Y), smoothstep(-8.0, 0.0, a));
  float facing = max(0.0, dot(dir, way));

  // The disc.
  float turn = fract(atan(-p.x, -p.y) / TAU);
  float ha = sunAt(turn * 1440.0), w = thick(ha);
  vec3 band = hourLight(ha, N, D, Y);
  float off = abs(r - TRACK);
  // Smoked glass on a dark page, slate on a light one, so it does not sit there like a hole.
  vec3 c = mix(N * 0.030 + 0.006, N * 0.062 + 0.012, smoothstep(-1.0, 1.0, p.y)) + (N * 0.12 + 0.2) * (1.0 - uDark);
  float sheen = pow(abs(dot(dir, way)), 14.0);
  c = add(c, shine * (0.50 * exp(-far * 3.2) + sheen * 0.10 + 0.02));
  // Both its edges are cut at a slant. The outer looks out, the inner looks in.
  float outer = smoothstep(EDGE - 0.020 - px, EDGE - 0.020, r), inner = smoothstep(PANE + 0.016 + px, PANE + 0.016, r);
  c = mix(c, N * 0.05 + shine * (0.10 + 0.95 * pow(facing, 3.0) + 0.22 * pow(max(0.0, -dot(dir, way)), 10.0)), outer * 0.8);
  c = mix(c, N * 0.03 + shine * (0.03 + 0.55 * pow(max(0.0, -dot(dir, way)), 4.0)), inner);
  // Hours, cut fine. Every sixth is longer.
  float hour = turn * 24.0, close = abs(fract(hour + 0.5) - 0.5) / 24.0 * TAU * r;
  float sixth = step(abs(fract(hour / 6.0 + 0.5) - 0.5), 0.02);
  float tick = clamp((0.0056 + 0.0016 * sixth) / px, 0.0, 1.0) * coat(close - max(0.0028 + 0.0008 * sixth, px * 0.5), px);
  tick *= coat(abs(r - 0.936) - mix(0.0075, 0.0125, sixth), px);
  c = mix(c, mix(N * 0.42 + 0.16, band, 0.5) + shine * exp(-far * 3.0), tick * (0.65 + 0.35 * sixth));
  // The band of light, and what it throws on the glass around it.
  float lum = smoothstep(-8.0, 3.0, ha);
  float body = coat(off - max(w, px * 0.5), px);
  float hot = 1.0 - smoothstep(0.0, 1.0, off / max(w, 0.001));
  vec3 spill = band * (lum * (0.10 + 0.45 * smoothstep(0.0, 30.0, ha)) + 0.02) * exp(-max(0.0, off - w) * 22.0);
  c = add(c, spill);
  c = mix(c, band * (0.84 + 0.16 * hot) + 0.07 * hot * lum, body * mix(0.75, 0.96, lum));

  // The window, a lens: the sky is drawn out toward its edge, and turned around in the last bit.
  float pane = coat(r - PANE, px);
  if (pane > 0.0) {
    float e = r / PANE, lip = step(0.925, e);
    vec2 z = dir * mix(e * (0.80 + 0.20 * e * e * e), -1.0 + 9.0 * max(0.0, e - 0.925), lip);
    vec3 s = sky(z, way, a, uMinute / 1440.0, N, D, Y, px);
    s *= 1.0 - 0.55 * coat(abs(e - 0.925) - px * 0.6, px * 1.4);
    s *= mix(1.0 - 0.30 * smoothstep(0.55, 0.925, e) * (1.0 - 0.7 * facing), 0.62, lip);
    // The light goes in at the lamp, and gathers on the far side, split a little.
    float back = max(0.0, -dot(dir, way));
    vec3 split = (vec3(0.872, 0.880, 0.890) - e) / 0.030;
    s = add(s, shine * exp(-split * split) * pow(back, 5.0) * 0.55);
    s = add(s, shine * exp(-far * 5.0) * 0.75);
    float glint = exp(-pow((e - 0.968) / 0.012, 2.0));
    s = add(s, shine * glint * (1.5 * pow(facing, 8.0) + 0.5 * pow(back, 24.0)));
    if (uSecond >= 0.0) {
      float late = fract(uSecond - atan(p.x, p.y) / TAU);
      float run = exp(-late * 16.0) * 0.55 + exp(-pow(min(late, 1.0 - late) / 0.006, 2.0));
      s = add(s, mix(N, vec3(1.0), 0.75) * run * exp(-pow((e - 0.962) / 0.016, 2.0)) * 1.1);
    }
    c = mix(c, s, pane);
  }

  // The lamp itself.
  // The moon is drawn larger than the sun, so its phase can be read on a small clock.
  float SIZE = mix(0.07, 0.108, high * (1.0 - up));
  vec2 m = -to / SIZE; float md = length(m);
  float disc = coat(far - SIZE, px);
  vec3 heat = mix(D, Y, smoothstep(-1.0, 12.0, a));
  c = mix(c, heat * 0.55, up * 0.5 * exp(-pow(max(0.0, far - SIZE) / 0.022, 2.0)));
  c = add(c, heat * up * (1.6 * exp(-max(0.0, far - SIZE) * 34.0) + 0.45 * exp(-far * 7.0)) + up * 0.7 * exp(-far * 13.0) * smoothstep(2.0, 14.0, a));
  vec3 star = mix(heat, vec3(1.0, 0.99, 0.95), mix(smoothstep(1.2, 0.2, md) * 0.8, 1.0, smoothstep(1.0, 12.0, a)));
  if (high > 0.0 && far < 0.5) {
    float side = uLat.x < 0.0 ? -1.0 : 1.0, age = uMoon * TAU;
    vec3 n = vec3(m, sqrt(max(0.0, 1.0 - md * md)));
    float lighted = smoothstep(-0.04, 0.30, dot(n, vec3(sin(age) * side, 0.0, -cos(age))));
    vec3 stone = mix(N, vec3(1.0), 0.82) * (0.66 + 0.40 * smoothstep(0.30, 0.62, fbm(m * 1.7 + 4.0)));
    c = add(c, shine * (0.9 * exp(-max(0.0, far - SIZE) * 24.0) + 0.25 * exp(-far * 8.0)) * high);
    c = mix(c, N * 0.02, coat(far - SIZE - 0.012, px) * high * 0.85);
    star = mix(N * (0.17 + 0.42 * pow(md, 7.0)), stone, lighted);
  }
  c = mix(c, star, disc * max(up, high));

  // What lies outside: light on a dark wall, a shadow on a light one.
  float solid = max(coat(r - EDGE, px), disc), fade = smoothstep(1.12, 0.99, r);
  float fall = smoothstep(0.10, -0.06, length(p + way * 0.035) - EDGE);
  vec3 wall = (spill * 0.9 + shine * up * 0.42 * exp(-far * 7.0)) * fade * uDark;
  float shadow = fall * fall * fade * mix(0.34, 0.0, uDark);
  c = mix(wall, c, solid);
  c += (hash(gl_FragCoord.xy * 0.37) - 0.5) / 255.0 * solid;
  oColour = vec4(clamp(c, 0.0, 1.0), max(solid, shadow));
}`;
