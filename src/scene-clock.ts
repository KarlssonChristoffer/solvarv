import { INKS, NOISE, SUN, SWING } from "./gl.js";

/** How much of the face the sheet with the figures covers, from its middle, where the face ends at 1.12. */
export const FIGURES = 0.8;
/** How far from the middle of the window the horizon is, where the window's own edge is at 1. */
export const HORIZON_AT = 0.9;
/** How far out the window goes, how deep down its sky lies, and where the sky on its floor ends. */
export const PANE = 0.952, DEEP = 0.26, LIP = 1;

/** A puck of thick glass that can lean, all of it a window on the sky over the place as it looks
 *  from the ground: north at the top and the horizon at its edge, with the figures under the glass
 *  and the sky deeper down. The sun goes round the edge of that sky once a day: noon at the top,
 *  midnight at the bottom. The line it runs along is the day's light, and it is as thick as the
 *  sun is high. All that shines on the clock comes from the sun, or at night from the moon. */
export const DIAL = `${INKS}${NOISE}${SUN}
in vec2 vAt; out vec4 oColour;
uniform float uMinute, uTime, uSecond; // uSecond is how far the minute has gone, or under 0 for no second
${SWING}
uniform vec2 uTilt;          // how the clock leans: the slope of its face to the right and upward
uniform sampler2D uSheet;    // red: the figures. green: the stars. blue: how warm each star is
uniform float uFigures;      // 1 when the figures are on the sheet
uniform vec4 uMoonAt;        // the moon on the floor of the window, where the window's edge is at 1: x, y, its height in degrees, how much of it is lit
uniform vec3 uMoonSun;       // the way from the moon to the sun, with z toward the eye
uniform vec3 uGalaxy, uCore; // the pole of the Milky Way and its middle: x west, y north, z up
uniform float uFlare;        // how much the sun spills over what is near it: 1 as the eye sees it, 0 for none
uniform vec2 uCloud;         // how much of the sky is covered, and how sure that is: 0 when it is made up from the date
uniform float uWorn;         // 1 on a watch, where the sun is gone once it has set: there it is no handle to turn the day by
const float EDGE = 0.97, PANE = ${PANE}, TRACK = 0.884;
const float DEEP = ${DEEP}, UNDER = 0.05, THICK = 0.17, MOON = 0.105;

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
float thick(float a) { return 0.0042 + 0.030 * pow(max(0.0, sin(radians(a + 0.8))), 0.62); }

// The sheet is read by hand, as the glass bends the way to it.
vec4 sheet(vec2 at, float blur) { return textureLod(uSheet, vec2(0.5 + at.x * 0.5, 0.5 - at.y * 0.5), blur); }
float figure(vec2 at, float blur) { return sheet(at / ${FIGURES}, blur).r; }

// The way a spot in the window looks: x west, y north, z up.
vec3 look(vec2 z) {
  float r = length(z), up = (1.0 - min(r / ${HORIZON_AT}, 1.7)) * 1.5707963;
  return vec3(z / max(r, 0.0001) * cos(up), sin(up));
}

vec3 sky(vec2 z, vec2 spot, vec2 way, float a, vec3 N, vec3 D, vec3 Y, float px) {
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
  // It fades again in the last of it, so the horizon goes dark and not pale.
  c = mix(c, pale, smoothstep(1.0, 14.0, a) * clamp(0.42 * pow(r, 2.4) * (1.0 - smoothstep(0.62, 0.92, r)) + 0.85 * exp(-d * 5.5) + 0.22 * exp(-d * 1.8), 0.0, 1.0));

  // Clouds. With the weather known they are as many as there are, also at night.
  float known = uCloud.y, cover = uCloud.x;
  // The clouds are noise at many sizes that share no whole round, so their drift cannot start over
  // unseen. It follows the slow clock as it is, which starts over after a day and a half.
  vec2 q = z * (1.7 + 0.5 * r * r) + 30.0 * vec2(hash(vec2(uSeed, 1.0)), hash(vec2(uSeed, 2.0))) + vec2(uDrift * 4.0, 0.0);
  q += (vec2(fbm(q * 1.1), fbm(q * 1.1 + 5.2)) - 0.5) * 0.9;
  float f = fbm(q * 1.5), g = fbm((q + way * 0.10) * 1.5);
  float much = mix(mix(0.58, 0.48, hash(vec2(uSeed, 3.0))), mix(0.80, 0.24, cover), known);
  float cloud = smoothstep(much, much + 0.24, f) * mix(smoothstep(-9.0, -2.0, a), 1.0, known);

  if (night > 0.0) {
    // The Milky Way lies where it does among the stars.
    vec3 h = look(z), side = cross(uGalaxy, uCore);
    vec3 m = vec3(dot(h, uCore), dot(h, side), dot(h, uGalaxy));
    vec2 w = m.xy * 2.2 + vec2(m.z * 1.3, -m.z * 0.7);
    float mf = fbm(w * 1.6 + 3.0), mg = fbm(w * 4.4 + mf * 3.0);
    float off = m.z + (mf - 0.5) * 0.34, wide = mix(0.15, 0.30, smoothstep(-0.2, 1.0, m.x));
    float galaxy = exp(-off * off / (wide * wide)) * (0.40 + 0.60 * smoothstep(-1.0, 0.9, m.x));
    float lane = smoothstep(0.22, 0.66, mg + abs(off) * 2.4);
    c += (mix(N, vec3(0.75, 0.85, 1.0), 0.35) * 0.32 * galaxy + mix(D, vec3(1.0), 0.3) * 0.26 * galaxy * galaxy * mf) * (0.25 + mf) * lane * night * 1.35 * (1.0 - 0.6 * uMoonAt.w * smoothstep(-2.0, 8.0, uMoonAt.z));
    // The stars, each where it stands.
    float size = float(textureSize(uSheet, 0).x);
    vec4 s = sheet(z, log2(max(1.0, px * size * 0.5)));
    float warm = s.b / max(s.g, 0.004);
    float beat = 0.80 + 0.20 * sin(inTime(0.9 + 2.0 * hash(floor(z * 70.0))) + hash(floor(z * 70.0) + 3.0) * 90.0);
    c = add(c, mix(vec3(0.74, 0.84, 1.0), vec3(1.0, 0.74, 0.50), warm) * s.g * 3.4 * beat * night);
  }

  // The moon, where it is in the sky. By day it is a pale shape in the blue.
  float there = smoothstep(-2.5, 1.0, uMoonAt.z);
  vec2 mo = (spot - uMoonAt.xy) / MOON; float md = length(mo);
  if (there > 0.0 && md < 6.0) {
    vec3 n = vec3(mo, sqrt(max(0.0, 1.0 - md * md)));
    float lighted = smoothstep(-0.04, 0.30, dot(n, uMoonSun));
    float seas = smoothstep(0.30, 0.62, fbm(mo * 1.7 + 4.0));
    vec3 stone = mix(N, vec3(1.0), 0.82) * (0.62 + 0.42 * seas) * (0.80 + 0.20 * n.z);
    float in_ = coat((md - 1.0) * MOON, px) * there;
    float dark = 1.0 - day;
    c = add(c, mix(N, vec3(1.0), 0.6) * uMoonAt.w * (0.55 * exp(-max(0.0, md - 1.0) * 2.6) + 0.14 * exp(-md * 0.55)) * dark * there);
    vec3 nightly = mix(deep * 0.6 + N * (0.035 + 0.05 * pow(md, 6.0)), stone, lighted);
    // By day the lit part is chalk on the blue, with its seas, and the rest is the blue itself.
    vec3 daily = mix(c, mix(c, vec3(1.0), 0.88) * (0.84 + 0.16 * seas) * (0.92 + 0.08 * n.z), lighted);
    c = mix(c, mix(daily, nightly, dark), in_);
  }

  // The clouds go in front of it all.
  vec3 shade = mix(deep * 1.15 + N * vec3(0.030, 0.036, 0.052) * (0.7 + 1.6 * uMoonAt.w * there) * known, mix(deep, vec3(0.80, 0.88, 1.0), 0.45), day);
  vec3 fire = mix(D * vec3(1.05, 0.62, 0.50), vec3(1.0, 0.99, 0.97), smoothstep(1.0, 22.0, a));
  fire = mix(shade, fire, mix(smoothstep(1.0, 0.15, d), 1.0, smoothstep(6.0, 22.0, a)) * smoothstep(-9.0, -2.0, a));
  float face = clamp(0.55 + (f - g) * 3.5, 0.0, 1.0);
  // A sky that is all cloud is grey, and darker the thicker it is.
  vec3 grey = mix(shade, fire, face) * mix(1.0, 0.72, known * smoothstep(0.6, 1.0, cover) * day);
  // By night a cloud is known by the moon behind it.
  grey = mix(grey, shade * (0.45 + 1.1 * face), 1.0 - day);
  grey = add(grey, mix(N, vec3(1.0), 0.6) * uMoonAt.w * there * (0.22 + 0.5 * face) * exp(-md * 0.36) * (1.0 - day));
  return mix(c, grey, cloud * mix(0.80, 0.90, known));
}

void main() {
  vec2 at = (vAt * 2.0 - 1.0) * 1.12;
  float px = abs(dFdx(at.x)), a = sunAt(uMinute);
  // The eye is far off and straight ahead. The ray is taken into the clock's own space, where its face
  // is flat at height 0 and its back is THICK under that.
  vec3 out_ = normalize(vec3(uTilt, 1.0)), right = normalize(cross(vec3(0.0, 1.0, 0.0), out_)), top = cross(out_, right);
  vec3 eye = vec3(0.0, 0.0, 9.0), ray = normalize(vec3(at, 0.0) - eye);
  vec3 o = vec3(dot(eye, right), dot(eye, top), dot(eye, out_)), v = vec3(dot(ray, right), dot(ray, top), dot(ray, out_));
  vec2 p = o.xy - v.xy * (o.z / v.z), under = o.xy - v.xy * ((o.z + THICK) / v.z);
  // What is seen of it is all that lies between its face and its back.
  vec2 span = under - p;
  float along = clamp(-dot(p, span) / max(dot(span, span), 1e-9), 0.0, 1.0);
  float body = coat(length(p + span * along) - EDGE, px), onFace = coat(length(p) - EDGE, px);

  float r = length(p);
  vec2 dir = p / max(r, 0.0001);
  vec3 N = lit(uNight), D = lit(uDusk), Y = lit(uDay);
  float here = uMinute / 1440.0 * TAU;
  vec2 sunWay = -vec2(sin(here), cos(here)), sun = sunWay * TRACK;
  float up = smoothstep(-1.3, -0.5, a);
  // All light falls from one lamp: the sun, or after dark the moon where it shows in the window.
  float dark = 1.0 - step(-7.0, a), moonUp = smoothstep(-2.0, 3.0, uMoonAt.z);
  vec2 lamp = mix(sun, uMoonAt.xy * PANE, dark), to = lamp - p;
  vec2 way = normalize(lamp + vec2(0.0, 0.0001));
  float far = length(to);
  vec3 shine = mix(hourLight(max(a, -2.0), N, D, Y) * smoothstep(-7.0, 0.0, a),
    mix(N, vec3(1.0), 0.45) * (0.035 + (0.10 + 0.32 * uMoonAt.w) * moonUp) * smoothstep(-7.0, -11.0, a), dark);
  float facing = max(0.0, dot(dir, way));
  // What the flat of it throws back to the eye, of the bright sky around the lamp. It shows as the clock leans.
  vec3 glare = normalize(vec3(way * 0.8, 0.6));
  float flat_ = pow(max(dot(reflect(v, vec3(0.0, 0.0, 1.0)), glare), 0.0), 12.0);

  // The disc.
  float turn = fract(atan(-p.x, -p.y) / TAU);
  float ha = sunAt(turn * 1440.0), w = thick(ha);
  vec3 band = hourLight(ha, N, D, Y);
  float off = abs(r - TRACK);
  // Smoked glass on a dark page, slate on a light one, so it does not sit there like a hole.
  vec3 c = mix(N * 0.030 + 0.006, N * 0.062 + 0.012, smoothstep(-1.0, 1.0, p.y)) + (N * 0.12 + 0.2) * (1.0 - uDark);
  // Only a hair of the glass shows round the sky: its edge, cut at a slant, catching the lamp.
  float slantOut = pow(max(dot(reflect(v, normalize(vec3(dir, 1.0))), glare), 0.0), 7.0);
  c = add(c, mix(vec3(dot(shine, vec3(0.33))), shine, 0.35) * (0.12 * pow(facing, 4.0) + 0.22 * slantOut) * smoothstep(PANE - 0.004, EDGE - 0.004, r));
  float lum = smoothstep(-8.0, 3.0, ha);
  vec3 spill = band * (lum * (0.10 + 0.45 * smoothstep(0.0, 30.0, ha)) + 0.02) * exp(-max(0.0, off - w) * 30.0);

  // The window. Its top is a low dome, which bends the ray on its way down: first to the figures,
  // just under the glass, then to the sky on the floor of the well.
  float pane = coat(r - PANE, px);
  if (pane > 0.0) {
    vec3 dome = normalize(vec3(p / PANE * 0.42, 1.0));
    vec3 bent = refract(v, dome, 0.667);
    vec2 slide = bent.xy / -bent.z;
    vec2 floor_ = p + slide * DEEP;
    float e = length(floor_) / PANE;
    vec2 fdir = floor_ / max(length(floor_), 0.0001);
    // A lens: the sky is drawn out toward its edge.
    vec2 z = fdir * e * (0.80 + 0.20 * e * e * e);
    vec3 s = sky(z, floor_ / PANE, sunWay, a, N, D, Y, px / PANE);
    float ahead = max(0.0, dot(fdir, way)), back = max(0.0, -dot(fdir, way));
    // Toward the horizon the sky goes darker, so the line of the day reads on it.
    s *= 1.0 - (0.20 * smoothstep(0.50, 0.84, e) + 0.52 * smoothstep(0.84, 1.0, e)) * (1.0 - 0.4 * ahead * smoothstep(-6.0, 4.0, a));

    // The figures stand over the sky, so they shade it on the side away from the lamp.
    if (uFigures > 0.5) {
      float fine = log2(max(1.0, px / ${FIGURES} * float(textureSize(uSheet, 0).x) * 0.5));
      vec2 light = normalize(lamp - floor_ + vec2(0.0, 0.0001));
      float thrown = figure(floor_ + light * (DEEP - UNDER) * 0.075, fine + 3.5);
      float strength = clamp(dot(shine, vec3(0.3)), 0.12, 0.34);
      s *= 1.0 - strength * smoothstep(0.0, 0.6, thrown);
      vec2 spot = p + slide * UNDER;
      s *= 1.0 - 0.30 * figure(spot, fine + 3.6);
      // Each is a body of frosted glass: bright toward the lamp, dim on its far side.
      float ink = figure(spot, fine);
      float rise = figure(spot + light * 0.014, fine + 1.6) - figure(spot - light * 0.014, fine + 1.6);
      // On a small clock they are plain white, to be read.
      float relief = smoothstep(0.014, 0.005, px);
      vec3 frost = vec3(0.955, 0.965, 0.985) * (mix(1.0, 0.90, relief) - 0.30 * rise * relief) + shine * (0.10 + 0.5 * max(0.0, -rise)) * relief;
      s = mix(s, min(frost, 1.0), ink);
    }

    // The wall of the well shows where the clock leans away.
    float wallOf = smoothstep(0.995, 1.05, e);
    s = mix(s, N * 0.022 + 0.004 + shine * (0.02 + 0.30 * pow(back, 2.0)), wallOf);

    // The light goes in at the lamp.
    float eye_ = r / PANE;
    s = add(s, shine * exp(-far * 5.0) * 0.6 * (1.0 - dark));
    // The dome's own rim catches the lamp on the near side only.
    s = add(s, shine * exp(-pow((eye_ - 0.992) / 0.010, 2.0)) * 0.9 * pow(facing, 6.0));
    // The dome throws the bright sky back in a soft patch that slides as the clock leans.
    float mirror = 0.04 + 0.96 * pow(1.0 - max(dot(-v, dome), 0.0), 5.0);
    float patch_ = pow(max(dot(reflect(v, dome), glare), 0.0), 16.0);
    s = add(s, shine * patch_ * mirror * 5.5 * (1.0 - 0.6 * dark));
    if (uSecond >= 0.0) {
      float late = fract(uSecond - atan(p.x, p.y) / TAU);
      float run = exp(-late * 16.0) * 0.55 + exp(-pow(min(late, 1.0 - late) / 0.006, 2.0));
      s = add(s, mix(N, vec3(1.0), 0.75) * run * exp(-pow((r - TRACK + 0.034) / 0.010, 2.0)) * 0.9);
    }
    c = mix(c, s, pane);
  }

  // Hours, fine marks just outside the line of the day. Every sixth is longer.
  float hour = turn * 24.0, close = abs(fract(hour + 0.5) - 0.5) / 24.0 * TAU * r;
  float sixth = step(abs(fract(hour / 6.0 + 0.5) - 0.5), 0.02);
  float tick = clamp((0.0050 + 0.0016 * sixth) / px, 0.0, 1.0) * coat(close - max(0.0024 + 0.0008 * sixth, px * 0.5), px);
  tick *= coat(abs(r - 0.928) - mix(0.006, 0.011, sixth), px);
  c = mix(c, mix(N * 0.5 + 0.35, band, 0.35), tick * (0.40 + 0.30 * sixth));
  // The line of the day, drawn on the sky, and its light on the sky around it.
  float bodyOf = coat(off - max(w, px * 0.6), px);
  float hot = 1.0 - smoothstep(0.0, 1.0, off / max(w, 0.001));
  c = add(c, spill * 0.8);
  // By night the line is the violet of the night, lit enough to be seen among the stars.
  vec3 line = mix(mix(N, vec3(1.0), 0.18) * 0.62, band * (0.84 + 0.16 * hot) + 0.07 * hot * lum, smoothstep(-14.0, -2.0, ha));
  c = mix(c, line, bodyOf * mix(0.80, 0.96, lum));

  // The sun on its track. Under the horizon it is a dark ball with a thin warm edge, still showing the hour.
  const float SIZE = 0.055;
  vec2 toSun = sun - p; float away = length(toSun), md = away / SIZE;
  float disc = coat(away - SIZE, px) * onFace * mix(1.0, up, uWorn);
  vec3 heat = mix(D, Y, smoothstep(-1.0, 12.0, a));
  c = mix(c, heat * 0.55, up * 0.5 * exp(-pow(max(0.0, away - SIZE) / 0.022, 2.0)));
  c = add(c, heat * up * (mix(0.7, 1.6, uFlare) * exp(-max(0.0, away - SIZE) * mix(70.0, 34.0, uFlare)) + 0.45 * uFlare * exp(-away * 7.0)) + up * 0.7 * uFlare * exp(-away * 13.0) * smoothstep(2.0, 14.0, a));
  vec3 star = mix(heat, vec3(1.0, 0.99, 0.95), mix(smoothstep(1.2, 0.2, md) * 0.8, 1.0, smoothstep(1.0, 12.0, a)));
  float ring = exp(-pow((md - 0.86) / 0.10, 2.0));
  vec3 ember = N * 0.045 + 0.008 + mix(N * 0.5, D, smoothstep(-40.0, -4.0, a)) * (0.10 + 0.55 * ring);
  c = mix(c, mix(ember, star, up), disc);

  // Its side, seen where it leans away.
  if (onFace < 1.0 && body > 0.0) {
    float A = dot(span, span), B = dot(p, span), C = dot(p, p) - EDGE * EDGE;
    float down = clamp((-B - sqrt(max(0.0, B * B - A * C))) / max(A, 1e-9), 0.0, 1.0);
    vec2 n = normalize(p + span * down);
    float toLamp = max(0.0, dot(n, normalize(lamp - n * EDGE + vec2(0.0, 0.0001))));
    vec3 side = (N * 0.030 + 0.005) * (1.0 - 0.6 * down) + (N * 0.10 + 0.16) * (1.0 - uDark);
    side = add(side, shine * (0.55 * pow(toLamp, 2.0) * exp(-length(lamp - n * EDGE) * 2.2) + 0.04) * (1.0 - 0.7 * down));
    side = add(side, shine * 0.5 * exp(-down * 26.0) * (0.15 + pow(max(0.0, dot(n, way)), 3.0)));
    c = mix(side, c, onFace);
  }

  // What lies outside: light on a dark wall, a shadow on a light one.
  float solid = max(body, disc), fade = smoothstep(1.12, 0.99, r);
  float fall = smoothstep(0.10, -0.06, length(p + way * 0.035 - uTilt * 0.10) - EDGE);
  vec3 wall = (spill * 0.9 + shine * up * 0.42 * exp(-far * 7.0)) * fade * uDark * uFlare;
  float shadow = fall * fall * fade * mix(0.34, 0.0, uDark);
  c = mix(wall, c, solid);
  // The sun is too bright for the eye: it spills over all that is near it, in a haze and six thin rays.
  float high = up * smoothstep(1.0, 16.0, a);
  float rays = pow(abs(cos(atan(toSun.y, toSun.x) * 3.0 + 0.5)), 90.0) * exp(-away * 6.5) * 0.30;
  c += heat * (0.10 * up * exp(-away * 2.6) + high * rays) * mix(uDark * fade, 1.0, solid) * uFlare;
  c += (hash(gl_FragCoord.xy * 0.37) - 0.5) / 255.0 * solid;
  oColour = vec4(clamp(c, 0.0, 1.0), max(solid, shadow));
}`;
