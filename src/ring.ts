// The year in three dimensions. A day is a circle around a tube and the year bends the tube into
// a ring around the sun: noon faces the sun, midnight faces out. The same surface unrolls into a
// flat map. Every colour is worked out from the sun's height, for every pixel. All light comes from
// the sun in the middle: it points at the picked day, reaches its noon and runs on to its midnight.
import type { Inks } from "./element.js";
import { COVER, INKS, NOISE, program, setInks, type GL, type Program } from "./gl.js";

export const RING = 1;
export const TUBE = 0.42;
export const YEAR = 365.2425;
const SUN = 0.27;

export type Vec = [number, number, number];
export type Camera = { eye: Vec; right: Vec; up: Vec; forward: Vec; lens: [number, number] };

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

const FAR = 5.4;
/** `wide` is how much is seen to each side of the sun, `close` is how much nearer than that. */
export function camera(yaw: number, pitch: number, roll: number, aspect: number, wide: number, close: number): Camera {
  const eye: Vec = [Math.cos(yaw) * Math.cos(pitch) * FAR, Math.sin(pitch) * FAR, Math.sin(yaw) * Math.cos(pitch) * FAR];
  const forward = norm([-eye[0], -eye[1], -eye[2]]);
  const side = norm(cross(forward, [0, 1, 0]));
  const top = cross(side, forward);
  const c = Math.cos(roll), s = Math.sin(roll);
  const right = side.map((v, i) => v * c + top[i]! * s) as Vec;
  const up = top.map((v, i) => v * c - side[i]! * s) as Vec;
  const tall = wide * (0.5 + Math.sin(pitch) * 0.34 + Math.abs(Math.sin(roll)) * 0.4);
  const zoom = Math.min((aspect * FAR) / wide, FAR / tall) * close;
  return { eye, right, up, forward, lens: [zoom / aspect, zoom] };
}
/** Where a point lands, -1 to 1 across the canvas, and how far off it is. */
export function project(cam: Camera, p: Vec): Vec {
  const d: Vec = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]];
  const z = dot(d, cam.forward);
  return [(dot(d, cam.right) * cam.lens[0]) / z, (dot(d, cam.up) * cam.lens[1]) / z, z];
}
/** The angle around the ring under a spot on the canvas, or null beside the ring. */
export function hit(cam: Camera, x: number, y: number): number | null {
  const ray = norm(cam.forward.map((f, i) => f + (cam.right[i]! * x) / cam.lens[0] + (cam.up[i]! * y) / cam.lens[1]) as Vec);
  let t = 1;
  for (let i = 0; i < 90 && t < FAR + 2.2; i++) {
    const p = ray.map((v, k) => cam.eye[k]! + v * t) as Vec;
    const d = Math.hypot(Math.hypot(p[0], p[2]) - RING, p[1]) - TUBE;
    if (d < 0.004) return Math.atan2(p[2], p[0]);
    t += d;
  }
  return null;
}

const PLACE = `
uniform sampler2D uDays;      // for each day: sine and cosine of the sun's declination, minute of solar noon, days from a turning point
uniform vec2 uLat;            // sine and cosine
uniform vec2 uSpan;           // first and last day edge on the surface
uniform float uMorph, uTurn, uPull, uFall;
float gone = 0.0; // how far down in the sun the last point that onRing was asked for is
// A sun that has fallen in: how large its shadow is, how far round it light is bent, how much of its own light is left, and
// where the ripple it sent out has got to. Lengths are as in the ring, at the distance of the sun.
uniform vec4 uHole;
uniform vec4 uRect;           // the flat map on the canvas: left, top, right, bottom
uniform vec3 uEye, uRight, uUp, uForward; uniform vec2 uLens;
const float TAU = 6.2831853;
float sunAt(float day, float minute) {
  int last = textureSize(uDays, 0).x - 1;
  float d = clamp(day - 0.5, 0.0, float(last));
  vec3 a = texelFetch(uDays, ivec2(int(d), 0), 0).xyz;
  vec3 b = texelFetch(uDays, ivec2(min(int(d) + 1, last), 0), 0).xyz;
  vec3 s = abs(a.z - b.z) > 20.0 ? (fract(d) < 0.5 ? a : b) : mix(a, b, fract(d));
  float h = (minute - s.z) / 1440.0 * TAU;
  return degrees(asin(clamp(uLat.x * s.x + uLat.y * s.y * cos(h), -1.0, 1.0)));
}
vec3 onRing(float day, float minute, float off) {
  float turn = day / ${YEAR} * TAU + uTurn, spin = -minute / 1440.0 * TAU;
  float out_ = ${RING.toFixed(1)} + (${TUBE} + off) * cos(spin), high = (${TUBE} + off) * sin(spin);
  if (uPull > 0.0) {
    // A sun that falls in on itself drags the ring along: the noons go first, in tongues, and run ahead around it.
    float inner = 0.5 - 0.5 * cos(spin), tide = inner * inner * inner;
    float tongue = 1.0 + 0.13 * sin(turn * 2.0 + 1.0) + 0.05 * sin(turn * 5.0 + 4.0);
    turn -= uPull * (0.5 * inner + 1.5 * tide);
    out_ = out_ * (1.0 - 0.14 * uPull) - 0.33 * uPull * tide * tongue;
    high *= 1.0 - uPull * (0.10 + 0.40 * inner);
    if (uFall > 0.0) {
      // Then it goes down, noon first and midnight last, some days ahead of others, and is wound up on the way.
      float late = 0.60 * (1.0 - inner) + 0.17 + 0.10 * sin(turn * 3.0 + 0.6) + 0.07 * sin(turn * 7.0 + 2.0);
      gone = clamp(uFall * 1.95 - late, 0.0, 1.0);
      float down = gone * gone;
      out_ *= pow(1.0 - down, 0.8);
      high *= (1.0 - gone) * (1.0 - gone);
      turn -= down * (1.6 + 2.6 * down);
    }
  }
  return vec3(out_ * cos(turn), high, out_ * sin(turn));
}
float share(float day) {
  float u = (day - uSpan.x) / (uSpan.y - uSpan.x);
  float m = clamp(uMorph * 1.7 - u * 0.7, 0.0, 1.0);
  return m * m * (3.0 - 2.0 * m);
}
// Light from behind the hole goes round it on the way here, so what is there is seen further out. What is nearer than the hole
// is where it is, and between them the bend grows with the distance. z is how far off it is.
vec2 bent(vec2 at, float z) {
  if (uHole.x <= 0.0) return at;
  vec2 q = at * 5.4 / uLens;
  float b = max(1e-4, length(q)), e = uHole.y * uHole.y * smoothstep(-0.05, 0.55, z - 5.4), ripple = (b - uHole.w) / 0.16;
  float to = 0.5 * (b + sqrt(b * b + 4.0 * e)) + 0.045 * exp(-ripple * ripple) * exp(-uHole.w * 1.1) * step(0.001, uHole.w);
  return q / b * to * uLens / 5.4;
}
// How much is seen of something at a place in the room and in the picture: nothing that is behind the shadow, and nothing that
// has come down to the hole, on this side of it either.
float clearOf(vec3 world, vec2 at, float z) {
  if (uHole.x <= 0.0) return 1.0;
  float down = smoothstep(1.0, 1.45, length(world) / uHole.x);
  return z < 5.4 ? down : down * smoothstep(0.985, 1.03, length(at) / uHole.x);
}
vec4 place(float day, float minute, float off, out vec3 world) {
  world = onRing(day, minute, off);
  vec3 d = world - uEye;
  float z = dot(d, uForward);
  vec3 a = vec3(bent(vec2(dot(d, uRight) * uLens.x, dot(d, uUp) * uLens.y) / z, z), (z - 5.4) / 3.2);
  float u = (day - uSpan.x) / (uSpan.y - uSpan.x);
  vec3 b = vec3(mix(uRect.x, uRect.z, u), mix(uRect.y, uRect.w, minute / 1440.0), 0.1 - off * 0.1);
  float m = share(day);
  vec3 p = mix(a, b, m);
  p.y += sin(m * 3.14159) * 0.16 * sin(u * 5.0 + 1.0);
  return vec4(p, 1.0);
}`;

const SURFACE_V = `${PLACE}
layout(location = 0) in vec2 aAt;
out vec2 vDay; out vec3 vWorld, vSpot; out float vFlat, vGone;
void main() {
  vDay = vec2(mix(uSpan.x, uSpan.y, aAt.x), aAt.y * 1440.0);
  gl_Position = place(vDay.x, vDay.y, 0.0, vWorld);
  vSpot = vec3(gl_Position.xy * 5.4 / uLens, gl_Position.z * 3.2 + 5.4);
  vFlat = share(vDay.x);
  vGone = gone;
}`;

const SURFACE_F = `${PLACE}${INKS}${NOISE}
in vec2 vDay; in vec3 vWorld, vSpot; in float vFlat, vGone;
uniform sampler2D uCells; uniform vec4 uGrid;  // first day, weeks, cell width and height in px
uniform float uCellsOn, uField, uShown, uPicked, uPickedOn, uBeat, uLit, uGlow;
out vec4 oColour;
vec3 spark(float a) {
  float l = clamp((a + 6.0) / 12.0, 0.0, 1.0);
  vec3 c = l < 0.5 ? mix(uNight, uDusk, l * 2.0) : mix(uDusk, uDay, l * 2.0 - 1.0);
  return c;
}
vec3 high() { return mix(uNight, vec3(0.10, 0.62, 0.92), 0.72); }
// From the sun's colour to the sky's when it climbs, by way of a cool grey, as straight across is olive.
vec3 noon(float a) {
  float k = smoothstep(3.0, 16.0, a) * 0.8;
  vec3 mid = mix(mix(uDusk, uDay, 0.5), high(), 0.6);
  return k < 0.4 ? mix(spark(a), mid, k / 0.4) : mix(mid, high(), (k - 0.4) / 0.4);
}
vec3 glow(float a) {
  vec3 c = mix(uNight * 0.045 + vec3(0.0, 0.0, 0.014), uNight * 0.16, smoothstep(-40.0, -13.0, a));
  c = mix(c, mix(uNight, uDusk, 0.12) * 0.46, smoothstep(-14.0, -6.5, a));
  c = mix(c, mix(uNight, uDusk, 0.62) * vec3(0.86, 0.62, 0.66), smoothstep(-7.5, -3.0, a));
  c = mix(c, uDusk * vec3(1.22, 0.74, 0.46), smoothstep(-3.6, -0.6, a));
  c = mix(c, mix(uDusk, uDay, 0.7) * vec3(1.02, 0.80, 0.50), smoothstep(-0.6, 3.6, a));
  // From gold to blue by way of a pale haze, as over a real horizon. Straight across is olive.
  c = mix(c, mix(uDay, high(), 0.30) * vec3(0.90, 0.82, 0.76), smoothstep(3.0, 8.5, a));
  c = mix(c, high() * vec3(1.20, 0.86, 0.74), smoothstep(7.0, 14.5, a));
  c = mix(c, high() * vec3(0.38, 0.55, 0.63), smoothstep(12.0, 30.0, a));
  return mix(c, high() * vec3(0.24, 0.42, 0.53), smoothstep(28.0, 60.0, a));
}
// How far a day is from the picked one. On the ring the year has no ends.
float away(float day) {
  float d = day - uPicked;
  return abs(uMorph < 0.5 ? mod(d + ${YEAR / 2}, ${YEAR}) - ${YEAR / 2} : d);
}
// The light runs from noon both ways to midnight, again and again.
float run(float minute) {
  float far = abs(minute / 720.0 - 1.0), at = mod(uBeat, 4.5) * 0.75 - 0.12;
  return exp(min(0.0, far - at) * 5.0) * smoothstep(0.1, -0.02, far - at) * (1.0 - smoothstep(1.0, 1.7, at));
}
void main() {
  float u = (vDay.x - uSpan.x) / (uSpan.y - uSpan.x);
  if (u > uShown) discard;
  float a = sunAt(vDay.x, vDay.y);
  float strength = uField / 0.3;
  vec3 c;
  if (uDark > 0.5) c = mix(uSurface, glow(a), min(1.0, 0.35 + 0.65 * strength)) * mix(1.0, strength, 0.45);
  else c = mix(uSurface, noon(a), clamp(uField * (a < 0.0 ? 0.75 + max(a, -40.0) / 110.0 : 0.6 + min(a, 60.0) / 80.0) + 0.35 * exp(-a * a / 5.0), 0.0, 1.0));

  // Every day is a thread in the weave, until they get too fine to see.
  float fine = fwidth(vDay.x);
  float thread = 0.5 + 0.5 * cos((vDay.x) * TAU);
  c *= 1.0 - mix(0.10, 0.26, uDark) * (1.0 - 0.6 * vFlat) * (1.0 - thread) * smoothstep(0.2, 0.07, fine) * (1.0 - uCellsOn);
  // The longest and the shortest day and the two between are scales, with a step for each hour.
  float off = abs(texelFetch(uDays, ivec2(clamp(int(vDay.x), 0, textureSize(uDays, 0).x - 1), 0), 0).w + fract(vDay.x) - 0.5);
  float hour = abs(fract(vDay.y / 60.0 + 0.5) - 0.5) * 60.0, tall = fwidth(vDay.y);
  float name = step(1440.0 - 2700.0 / uGrid.w, vDay.y) * vFlat;
  float scale = (1.0 - name) * max((1.0 - smoothstep(0.0, 1.3 * fine, off)) * 0.75, (1.0 - smoothstep(tall * 0.4, tall * 1.5, hour)) * (1.0 - smoothstep(1.2, 1.2 + fine, off)) * 0.6);
  c = mix(c, uInk, scale * (1.0 - uCellsOn) * 0.6 * step(fine, 2.0));
  // The four quarters of the day.
  float quarter = abs(fract(vDay.y / 360.0 + 0.5) - 0.5) * 360.0;
  c += uInk * 0.09 * (1.0 - smoothstep(0.0, 1.4 * fwidth(vDay.y), quarter)) * (1.0 - uCellsOn);

  if (uCellsOn > 0.001) {
    vec2 g = vec2((vDay.x - uGrid.x) / 7.0, vDay.y / 60.0);
    ivec2 cell = ivec2(clamp(floor(g), vec2(0), vec2(uGrid.y - 1.0, 23.0)));
    float fill = texelFetch(uCells, cell, 0).r;
    float ca = sunAt(uGrid.x + (float(cell.x) + 0.5) * 7.0, (float(cell.y) + 0.5) * 60.0);
    vec2 size = uGrid.zw, q = abs((fract(g) - 0.5) * size) - size * 0.5 + 1.1 + min(3.0, size.x * 0.22);
    float round_ = min(3.0, size.x * 0.22);
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round_;
    float in_ = 1.0 - smoothstep(-0.6, 0.6, edge);
    vec3 low = uDark > 0.5 ? mix(uSurface, glow(ca), 0.34) + uNight * 0.05 : mix(uSurface, noon(ca), 0.16); // the same sky as on the ring, at dusk's strength
    vec3 cc = mix(low, uDark > 0.5 ? spark(ca) : noon(ca), fill);
    if (uDark > 0.5) {
      // A window: the more there is in it, the brighter the lamp inside.
      vec2 in2 = (fract(g) - 0.5) * 2.0;
      float lamp = exp(-dot(in2, in2) * 1.5);
      vec3 hot = mix(spark(ca), vec3(1.0, 0.97, 0.9), 0.34 * lamp * fill * fill);
      cc = low * (1.0 - fill) + hot * fill * fill * (0.40 + 0.68 * lamp) + spark(ca) * fill * 0.17;
      cc += spark(ca) * 0.10 * (1.0 - smoothstep(0.0, 1.6, abs(edge + 1.0))) * (0.4 + fill);
    }
    cc *= 1.0 + 0.5 * uDark * (1.0 - smoothstep(3.0, 4.0, abs(uGrid.x + (float(cell.x) + 0.5) * 7.0 - uPicked)));
    c = mix(c, cc, uCellsOn);
    float alpha = mix(1.0, in_, uCellsOn);
    oColour = vec4(c * alpha, alpha);
    return;
  }

  // On the ring: a thin bright edge of air, and the side away from the eye a little darker.
  float turn = vDay.x / ${YEAR} * TAU + uTurn, spin = -vDay.y / 1440.0 * TAU;
  vec3 n = vec3(cos(spin) * cos(turn), sin(spin), cos(spin) * sin(turn));
  float face = abs(dot(n, normalize(uEye - vWorld)));
  float air = pow(1.0 - face, 3.2) * (1.0 - vFlat);
  float near_ = away(vDay.x), ring = 1.0 - vFlat;
  // Sunlight falls on what faces the sun, most on the day it points at.
  float l = length(vWorld);
  float sunlit = max(0.0, dot(n, -vWorld) / l) / (l * l) * uLit * ring;
  if (uDark > 0.5) {
    c *= mix(0.55 + 0.6 * face, 1.0, vFlat);
    c += mix(uNight, spark(a), smoothstep(-8.0, 4.0, a)) * air * 0.8;
    // Less where it is bright already, or a low winter noon burns out to white.
    float room = 1.0 - 0.7 * smoothstep(0.35, 1.0, max(c.r, max(c.g, c.b)));
    c += mix(uDay, uDusk, 0.25) * min(sunlit, 2.6) * (0.06 + 0.09 * exp(-near_ * 0.07) * uPickedOn) * room;
  } else c = mix(c, spark(a), air * 0.5);

  // The picked day carries that light around.
  float beat = run(vDay.y);
  float line = (1.0 - smoothstep(0.45, 0.45 + 1.4 * fine, near_)) * uPickedOn * ring;
  if (uDark > 0.5) {
    c = mix(c, mix(spark(a), vec3(1.0), 0.35 + 0.65 * beat) * (0.95 + 1.1 * beat), line);
    c += spark(a) * (exp(-near_ * 0.5) * 0.30 * ring + exp(-near_ * (0.22 + 0.4 * vFlat)) * 0.5 * beat) * uPickedOn;
  } else c = mix(c, mix(uInk, uDusk, beat), line);
  // While it is drawn for the first time, the end glows.
  c += mix(uDusk, uDay, 0.5) * 1.0 * exp(-(uShown - u) * 80.0) * step(uShown, 1.0) * uDark;
  // Unrolling, the part that moves catches the light.
  c += spark(a) * vFlat * (1.0 - vFlat) * 1.1 * uDark;
  float cover = 1.0, seen = clearOf(vWorld, vSpot.xy, vSpot.z);
  if (uFall > 0.0) {
    // The weave comes undone: every day is a thread by itself, thinner and hotter the further down it is, with
    // dark between them. The cloth itself fades to nothing, and what glows is light on top of all of it.
    if (vGone > 0.985) discard;
    float own = hash(vec2(floor(vDay.x), 3.0)), loose = smoothstep(0.0, 0.62, vGone);
    float wide = mix(0.52, 0.07 + 0.20 * own * own, loose), x = abs(fract(vDay.x) - 0.5);
    float line = mix(clamp((wide - x) / (fine * 1.4) + 0.5, 0.0, 1.0), min(1.0, 2.0 * wide), smoothstep(0.20, 0.5, fine));
    line = mix(1.0, line, smoothstep(0.0, 0.28, vGone));
    float heat = smoothstep(0.10, 0.75, vGone);
    vec3 hot = mix(uDusk * vec3(1.25, 0.78, 0.50), mix(uDay, vec3(1.0), 0.4), smoothstep(0.35, 0.95, vGone)) * mix(0.55 + 0.9 * own, 1.0, smoothstep(0.20, 0.5, fine));
    // Close in there are so many of them that together they would be nothing but white.
    float crowd = uHole.x > 0.0 ? mix(0.22, 1.0, smoothstep(1.2, 6.0, length(vWorld) / uHole.x)) : 1.0;
    if (uGlow > 0.5) {
      oColour = vec4(mix(c, hot, smoothstep(0.0, 0.5, heat)) * heat * line * (0.42 + 0.3 * uDark) * (1.0 - smoothstep(0.93, 0.985, vGone)) * seen * crowd, 0.0);
      return;
    }
    cover = 1.0 - smoothstep(0.0, 0.8, heat);
    c *= (1.0 + 0.4 * loose) * line * cover;
    // In front of the shadow what has come undone lets black through, and not the page.
    if (length(vSpot.xy) < uHole.x) cover = 1.0;
  }
  oColour = vec4(c, cover);
}`;

const SPARKS_V = `${PLACE}${INKS}
layout(location = 0) in vec4 aMoment;  // day, minute, place in its pile, chance
uniform float uSize, uGrow, uShown, uTime, uDots, uPicked, uSun; uniform vec2 uRange;
out vec3 vColour; out float vStar, vFade;
void main() {
  float day = aMoment.x;
  float u = (day - uSpan.x) / (uSpan.y - uSpan.x);
  // Born in the sun, out to noon, and around the day to its own minute.
  float born = clamp((uShown - u) * 2.6, 0.0, 1.0), go = smoothstep(0.16, 1.0, born);
  float minute = mix(720.0, aMoment.y, go);
  float a = sunAt(day, minute);
  float pile = 0.34 * (1.0 - exp(-aMoment.z / 11.0)) * (0.62 + 0.38 * cos(minute / 1440.0 * TAU));
  float off = 0.012 + pile * uGrow * go + 0.12 * sin(go * 3.14159) + 0.5 * (1.0 - smoothstep(0.0, 0.3, born)) + 0.006 * sin(uTime * 0.7 + aMoment.w * 40.0);
  vec3 world;
  gl_Position = place(day, minute, off, world);
  // Pulled hard enough each comes loose, some at once and some late, and goes down in the sun in a spiral.
  float drop = clamp((0.62 * uPull + 0.9 * uFall - 1.05 * fract(aMoment.w * 3.7)) / 0.42, 0.0, 1.0);
  if (drop > 0.0) {
    float k = 1.0 - drop * drop, s = -2.6 * drop * drop;
    world = vec3(cos(s) * world.x - sin(s) * world.z, world.y * k, sin(s) * world.x + cos(s) * world.z) * k;
    vec3 e = world - uEye; float ez = dot(e, uForward);
    gl_Position = vec4(bent(vec2(dot(e, uRight) * uLens.x, dot(e, uUp) * uLens.y) / ez, ez), (ez - 5.4) / 3.2, 1.0);
  }
  float m = share(day), loose = m * (1.0 - m) * 0.5;
  gl_Position.xy += loose * vec2(fract(aMoment.w * 17.3) - 0.5, fract(aMoment.w * 5.7));
  vec3 d = world - uEye;
  float z = dot(d, uForward);
  float near_ = mix(5.4 / max(1.0, z), 1.0, m);
  // The sun hides what is behind it.
  float clear = z > 5.4 ? smoothstep(0.92, 1.06, length(vec2(dot(d, uRight), dot(d, uUp))) / z * 5.4 / (${SUN} * uSun)) : 1.0;
  if (uHole.x > 0.0) clear = clearOf(world, gl_Position.xy * 5.4 / uLens, z);
  float l = clamp((a + 6.0) / 12.0, 0.0, 1.0);
  vec3 c = l < 0.5 ? mix(uNight, uDusk, l * 2.0) : mix(uDusk, uDay, l * 2.0 - 1.0);
  float night = smoothstep(2.0, -5.0, a);
  float blink = 1.0 + night * 0.35 * sin(uTime * (1.2 + aMoment.w * 2.5) + aMoment.w * 90.0);
  vColour = uDark > 0.5 ? mix(c, vec3(1.0), 0.22) * 1.02 * blink : mix(c, uInk, 0.15);
  float big = (0.8 + 0.75 * pow(fract(aMoment.w * 7.31), 3.0)) * mix(1.0, 0.86 + 0.14 * cos(minute / 1440.0 * TAU), uGrow);
  vStar = night * step(0.86, aMoment.w) * uDark;
  vColour = mix(vColour, mix(uDay, vec3(1.0), 0.3) * 1.25, uDark * smoothstep(0.0, 0.5, drop));
  vFade = smoothstep(0.0, 0.1, born) * uDots * max(clear, m) * (1.0 - smoothstep(0.90, 1.0, drop));
  float mine = 1.0 - smoothstep(0.5, 0.9, abs(day - uPicked));
  vColour *= (1.0 + 0.5 * mine) * mix(1.0, 0.93 + 0.07 * cos(minute / 1440.0 * TAU), uGrow * uDark);
  gl_PointSize = uSize * near_ * big * (1.0 + vStar * 1.6) * (1.0 + 0.7 * mine + 0.5 * sin(go * 3.14159));
  if (day < uRange.x || day > uRange.y || vFade <= 0.0) gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
}`;
const SPARKS_F = `uniform float uDark; in vec3 vColour; in float vStar, vFade; out vec4 oColour;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p), scale = 1.0 + vStar * 1.6;
  float core = 1.0 - smoothstep(0.26 / scale, 0.42 / scale, d);
  float halo = exp(-d * d * 7.0) * 0.34 * (1.0 - smoothstep(0.7, 1.0, d));
  float rays = vStar * (exp(-abs(p.x) * 34.0) + exp(-abs(p.y) * 34.0)) * pow(max(0.0, 1.0 - d), 2.0) * 0.9;
  float light = core + (halo + rays) * uDark;
  oColour = vec4(vColour * light, core) * vFade;
}`;

const SUN_V = `${PLACE} uniform float uWide; out vec2 vAt;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vAt = q * uWide;
  float z = dot(-uEye, uForward);
  gl_Position = vec4(q * uWide * uLens / z, (z - 5.4) / 3.2, 1.0);
}`;
const SUN_F = `${INKS}${NOISE}
in vec2 vAt; uniform float uTime, uMorph, uLit, uWide, uSun, uFall; uniform vec4 uHole; out vec4 oColour;
const float TURN = 6.2831853;
float wrap(float a) { return mod(a + 3.1415927, TURN) - 3.1415927; }
// Noise on the ball itself, so what is on it can turn without a seam or smearing.
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Smooth noise in a room, from the grid that noise reads: each floor is the grid moved a little.
float noise3(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  ivec2 at = ivec2(i.xy) + ivec2(37, 17) * int(i.z);
  vec4 h = mix(texelFetch(uHash, at & 255, 0), texelFetch(uHash, (at + ivec2(37, 17)) & 255, 0), f.z);
  vec2 m = mix(h.xz, h.yw, f.x);
  return mix(m.x, m.y, f.y);
}
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
// Granules: bright cells that slowly churn, with dark lanes between them.
float granules(vec3 p, float t) {
  vec3 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z), o = vec3(hash3(i + g), hash3(i + g + 19.19), hash3(i + g + 41.7));
    o = 0.5 + 0.4 * sin(t + TURN * o);
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return smoothstep(0.0, 0.55, b - a);
}
// A loop of gas that stands on the edge, rises and falls back over some twenty seconds.
float prominence(float ang, float h, float t, float k) {
  float run = t / (17.0 + 6.0 * k) + k * 0.41, ph = fract(run), turn = floor(run);
  float at = hash(vec2(turn, k * 7.1)) * TURN + t * 0.012;
  float life = smoothstep(0.0, 0.22, ph) * (1.0 - smoothstep(0.62, 1.0, ph));
  float w = 0.10 + 0.16 * hash(vec2(k, turn + 3.0)), tall = (0.10 + 0.2 * hash(vec2(turn, k + 1.0))) * (0.55 + 0.6 * ph);
  vec2 q = vec2(wrap(ang - at) * (1.0 + h), h);
  q += (vec2(fbm(q * 9.0 + vec2(k * 3.0, -t * 0.35)), fbm(q * 9.0 + vec2(-t * 0.3, k + 4.0))) - 0.5) * 0.07;
  float d = abs(length(vec2(q.x / w, q.y / tall)) - 1.0) * min(w, tall);
  float strand = 0.5 + 0.7 * noise(vec2(atan(q.y, q.x) * 14.0, d * 60.0 - t * 0.9));
  return (exp(-d * d * 1400.0) * strand + exp(-d * d * 160.0) * 0.22) * life * step(-0.02, q.y);
}
// Now and then a flare throws a plume out into space. Its root flashes as it goes.
float eruption(float ang, float h, float t, out float flash) {
  float run = t / 13.0, ph = fract(run), turn = floor(run);
  float go = step(0.3, hash(vec2(turn, 2.7)));
  float x = wrap(ang - hash(vec2(turn, 5.3)) * TURN) * (1.0 + h);
  float reach = 0.04 + 1.5 * ph * (0.6 + 0.4 * ph);
  vec2 q = vec2(x, h) + (fbm(vec2(x, h) * 6.0 - vec2(0.0, t * 0.7)) - 0.5) * 0.14;
  float width = 0.03 + 0.24 * clamp(h / max(reach, 0.01), 0.0, 1.0);
  float trail = exp(-pow(q.x / width, 2.0)) * smoothstep(reach + 0.05, reach - 0.3, h) * 0.45;
  float head = exp(-dot(vec2(q.x / (width * 1.4), (q.y - reach) / 0.1), vec2(q.x / (width * 1.4), (q.y - reach) / 0.1)));
  float life = smoothstep(0.0, 0.04, ph) * (1.0 - smoothstep(0.35, 0.85, ph)) * go;
  flash = exp(-ph * 22.0) * exp(-x * x * 40.0) * go;
  return (trail + head) * (0.45 + 0.75 * fbm(q * 14.0 - t * 0.6)) * life * exp(-h * 1.4);
}
void main() {
  float r = length(vAt), on = (1.0 - smoothstep(0.0, 0.45, uMorph)) * min(1.0, uLit);
  float size = ${SUN} * uSun * (0.3 + 0.7 * on), edge = r / size, t = uTime;
  float out_ = max(0.0, r - size), disc = 1.0 - smoothstep(0.98, 1.015, edge), corona = 0.0, heat = 0.0, flame = 0.0, dim = 1.0;
  if (edge < 1.02) {
    // A point on the ball, with its pole leaned a little towards the eye and to the side.
    vec2 q = vAt / size; float mu = sqrt(max(0.0, 1.0 - dot(q, q)));
    vec3 p = vec3(q, mu);
    p.yz = mat2(0.97, 0.24, -0.24, 0.97) * p.yz; p.xy = mat2(0.99, -0.12, 0.12, 0.99) * p.xy;
    float lat = asin(clamp(p.y, -1.0, 1.0)), spin = t * 0.12;
    // It turns, and what is on it turns along. A turn takes about fifty seconds.
    vec3 ball = vec3(p.x * cos(spin) + p.z * sin(spin), p.y, p.z * cos(spin) - p.x * sin(spin));
    float boil = fbm3(ball * 4.0 + vec3(0.0, t * 0.02, 0.0) + fbm3(ball * 9.0 - t * 0.03) * 0.9);
    float grain = mix(0.55, granules(ball * 22.0 + boil * 1.5, t * 0.5), smoothstep(0.05, 0.45, mu));
    // Spots gather in a few active regions in two belts on each side of the middle, and change slowly.
    float belts = smoothstep(0.08, 0.2, abs(lat)) * (1.0 - smoothstep(0.5, 0.65, abs(lat)));
    float act = smoothstep(0.55, 0.78, noise3(ball * 3.0 + vec3(t * 0.004, 5.0, 0.0))) * belts;
    float pore = noise3(ball * 15.0 + (fbm3(ball * 24.0) - 0.5) * 0.7);
    float region = pore * act;
    float shade = smoothstep(0.48, 0.56, region), umbra = smoothstep(0.62, 0.7, region);
    float bright = act * smoothstep(0.25, 0.5, pore) * (1.0 - shade) * (0.3 + pow(1.0 - mu, 1.2));
    // A flare: a ribbon by a spot lights up for a moment.
    float burst = fract(t / 9.0); float ribbon = act * smoothstep(0.38, 0.47, region) * (1.0 - shade) * noise3(ball * 30.0 + floor(t / 9.0) * 7.0);
    float flare = ribbon * smoothstep(0.0, 0.03, burst) * exp(-burst * 7.0) * 2.2;
    float limb = 1.0 - 0.6 * (1.0 - mu) - 0.25 * (1.0 - mu) * (1.0 - mu);
    heat = clamp(limb * 0.72 + (boil - 0.5) * 0.45 + (grain - 0.5) * 0.14 + bright * 0.5 + flare - shade * 0.3 - umbra * 0.35, 0.0, 1.0);
    dim = 1.0 - shade * 0.3 - umbra * 0.35;
  }
  if (edge > 0.97) {
    float ang = atan(vAt.y, vAt.x), h = out_ / size, slow = ang + t * 0.01;
    vec2 way = vec2(cos(slow), sin(slow));
    float rays = fbm(way * 4.5 + t * 0.02) * 0.65 + noise(way * 15.0 - t * 0.04 + r * 1.5) * 0.35;
    float lick = noise(vec2(ang * 40.0, r * 30.0 - t * 1.2)) * 0.5 + noise(way * 9.0 + vec2(r * 9.0 - t * 0.5)) * 0.5;
    // Streamers: wide at the foot, drawn out thin, with dark between them.
    float comb = noise(way * 34.0 + t * 0.03) * 0.5 + noise(way * 71.0 - t * 0.02) * 0.5;
    float stream = pow(smoothstep(0.22, 0.86, rays), 1.7) * (0.55 + 0.9 * comb);
    corona = exp(-out_ * 26.0) * (0.35 + 0.65 * lick) + exp(-out_ * 6.0) * 0.75 * stream + exp(-out_ * 11.0) * 0.16;
    float flash;
    flame = prominence(ang, h, t, 0.0) + prominence(ang, h, t, 1.0) + prominence(ang, h, t, 2.0) * 0.8 + eruption(ang, h, t, flash);
    corona += flash * exp(-h * 9.0) * 1.5;
    float fade = (1.0 - smoothstep(uWide * 0.5, uWide, r)) * uLit;
    corona *= fade; flame *= fade * (1.0 - disc);
  }
  if (uDark > 0.5) {
    vec3 body = mix(uDusk * vec3(0.95, 0.36, 0.12), mix(uDusk, uDay, 0.5) * vec3(1.14, 0.88, 0.48), smoothstep(0.0, 0.55, heat));
    body = mix(body, mix(uDay, vec3(1.0), 0.4) * 1.1, smoothstep(0.45, 1.0, heat)) * max(1.0, uLit) * dim;
    body = mix(body, vec3(1.15, 1.2, 1.3), min(0.8, 0.5 / uSun - 0.5)); // squeezed, it is hotter
    vec3 air = mix(mix(uDay, uDusk, smoothstep(0.0, 0.16, out_) * 0.75), mix(uNight, uDusk, 0.45), smoothstep(0.10, 0.42, out_)) * corona;
    air += mix(uDusk * vec3(1.2, 0.45, 0.22), mix(uDusk, uDay, 0.7), smoothstep(0.6, 1.6, flame)) * flame * 1.4;
    oColour = vec4(mix(air, body, disc), disc) * on;
  } else {
    vec3 paint = mix(mix(uDusk, vec3(1.0, 0.45, 0.12), 0.5), vec3(1.0, 0.83, 0.38), smoothstep(0.08, 0.86, heat)) * mix(0.75, 1.0, dim);
    float glow = min(1.0, corona * 0.7 + flame * 0.8), al = max(disc, glow) * on;
    vec3 air = mix(vec3(1.0, 0.66, 0.28), vec3(0.95, 0.38, 0.14), min(1.0, flame * 1.5));
    oColour = vec4(mix(air, paint, disc) * al, al);
  }
  if (uHole.x > 0.0) {
    // What is left of it. Seen from here it never gets all the way in: its light goes redder and out, first in the middle, where
    // it falls the fastest, and last at the rim, where light has gone round it more than once.
    float x = r / uHole.x, px = fwidth(r) / uHole.x, in_ = 1.0 - smoothstep(1.0 - px, 1.0 + px, x), depth = sqrt(max(0.0, 1.0 - x * x));
    vec2 way = vAt / max(r, 1e-4);
    float grain = noise(way * 2.3 + 5.0 + t * 0.4) * 0.6 + noise(way * 7.0 - t * 0.7) * 0.4;
    float patch_ = noise(vAt / uHole.x * 2.6 + vec2(t * 0.8, 3.0));
    float left = clamp(uHole.z * (1.55 - 0.55 * depth) - (1.0 - uHole.z) * (0.75 * depth + 0.9 * grain + 0.5 * patch_ - 0.1), 0.0, 1.0);
    vec3 ember = mix(uDusk * vec3(0.55, 0.12, 0.05), uDusk * vec3(1.3, 0.62, 0.3), smoothstep(0.08, 0.4, left));
    ember = mix(ember, mix(uDay, vec3(1.0), 0.6) * 1.7, smoothstep(0.4, 0.95, left)) * smoothstep(0.0, 0.12, left);
    // Then the rim lives on what goes by: faint at first, and brighter with all that comes down. It is stronger on the side
    // where that comes towards us, and never even.
    float fed = smoothstep(0.02, 0.55, uFall), beam = mix(1.0 - 0.55 * way.x, 0.12 + 1.1 * pow(0.5 - 0.5 * way.x, 2.0), fed), round_ = max(0.0, x - 1.0);
    float rim = exp(-pow((x - 1.012) / (0.012 + px), 2.0)) * (0.2 + 1.1 * grain) + 0.35 * exp(-round_ * 7.0) * step(1.0, x) * grain;
    vec3 fire = mix(uDusk * vec3(1.2, 0.6, 0.35), mix(uDay, vec3(1.0), 0.45), smoothstep(0.1, 0.7, max(fed, uHole.z))) * rim * beam * max(0.9 * uHole.z, 0.12 + 0.95 * fed);
    // The gas of its outer parts missed the hole, and goes round it in a torn swirl, near the plane that the ring will fall in to.
    // What is on this side of the hole goes in front of it.
    vec2 q = vec2(vAt.x * 0.955 - vAt.y * 0.296, (vAt.x * 0.296 + vAt.y * 0.955) / 0.40) / uHole.x;
    float far_ = length(q), turn = atan(q.y, q.x) + 2.6 * log(max(far_, 0.5)) + 2.8 * t;
    vec2 arm = vec2(cos(turn), sin(turn));
    float torn = pow(noise(arm * 1.5 + 9.0) * 0.6 + noise(arm * 4.1 + far_ * 0.9) * 0.4, 2.2), fine_ = 0.35 + 1.1 * noise(vec2(far_ * 6.5 + 1.8 * sin(turn), 7.0 + arm.x));
    float gas = smoothstep(1.15, 1.7, far_) * exp(-max(0.0, far_ - 1.6) * 0.62) * torn * fine_ * smoothstep(0.0, 0.45, 1.0 - uHole.z) * (1.0 - fed) * (1.0 - in_ * step(0.0, q.y));
    fire += mix(uDusk * vec3(1.3, 0.55, 0.28), mix(uDay, vec3(1.0), 0.4), smoothstep(0.1, 0.55, gas)) * gas * 4.2 * (1.0 - 0.45 * way.x);
    oColour = vec4(mix(oColour.rgb, ember, in_) + fire, max(oColour.a, in_));
  }
}`;

// The ray from the sun to the noon of the picked day.
const RAY_V = `${PLACE} uniform float uPicked; out vec2 vAt; out vec3 vSeen;
vec3 seen(vec3 w) { vec3 d = w - uEye; float z = dot(d, uForward); return vec3(vec2(dot(d, uRight), dot(d, uUp)) / z * 5.4 / ${SUN}, z); }
void main() {
  vAt = vec2(gl_VertexID >> 1, float(gl_VertexID & 1) * 2.0 - 1.0);
  vec3 w; vec4 a = place(uPicked, 720.0, ${(RING - TUBE - SUN * 0.9).toFixed(3)}, w); vec3 from = seen(w);
  vec4 b = place(uPicked, 720.0, 0.0, w); vSeen = mix(from, seen(w), vAt.x);
  vec2 shape = vec2(uLens.y / uLens.x, 1.0), along = (b.xy - a.xy) * shape;
  gl_Position = mix(a, b, vAt.x);
  gl_Position.xy += normalize(vec2(-along.y, along.x) + 1e-6) / shape * vAt.y * 0.07 * uLens.y / 3.2;
}`;
const RAY_F = `${INKS} in vec2 vAt; in vec3 vSeen; uniform float uBeat, uPickedOn, uMorph, uLit, uPull; out vec4 oColour;
void main() {
  float across = 0.5 * exp(-vAt.y * vAt.y * 6.0) + exp(-vAt.y * vAt.y * 160.0);
  float beat = exp(-pow((vAt.x - mod(uBeat, 4.5) * 6.0) * 2.2, 2.0));
  float light = across * (1.0 - vAt.y * vAt.y) * (1.0 - 0.45 * vAt.x) * (0.75 + 1.2 * beat) * uPickedOn * min(1.0, uLit) * max(0.0, 1.0 - uMorph * 5.0) * max(0.0, 1.0 - uPull * 4.0);
  // On its way to a day on the far side it starts behind the sun.
  if (vSeen.z > 5.4) light *= smoothstep(0.97, 1.12, length(vSeen.xy));
  oColour = vec4(mix(uDay, vec3(1.0), 0.35) * light, (1.0 - uDark) * light * 0.5);
}`;

// Far stars. They stand still while the eye moves around the sun.
const FAR_V = `${PLACE}${INKS}${NOISE} uniform float uTime, uLit; uniform vec2 uStar; out vec3 vColour;
void main() {
  float i = float(gl_VertexID);
  vec3 h = fract(sin(i * vec3(12.9898, 78.233, 39.425) + 1.0) * 43758.5453);
  float y = h.x * 2.0 - 1.0, t = h.y * TAU;
  vec3 d = vec3(cos(t) * sqrt(1.0 - y * y), y, sin(t) * sqrt(1.0 - y * y));
  float z = dot(d, uForward), big = pow(fract(i * 0.6180339), 9.0);
  vec2 p = vec2(dot(d, uRight) * uLens.x, dot(d, uUp) * uLens.y) / max(z, 0.01) * 0.55;
  gl_Position = vec4(z > 0.05 ? p : vec2(9.0), 0.0, 1.0);
  gl_PointSize = uStar.x * (1.9 + 2.6 * big);
  vec2 rim = 1.0 - smoothstep(0.82, 1.0, abs(p));
  vColour = mix(uNight, mix(uDay, vec3(1.0), 0.5), h.z) * (0.14 + 0.75 * big + 0.34 * h.y * h.y) * rim.x * rim.y * uStar.y * (0.85 + 0.15 * sin(uTime * (0.4 + h.x) + i));
}`;
const FAR_F = `in vec3 vColour; out vec4 oColour;
void main() { float d = length(gl_PointCoord * 2.0 - 1.0); oColour = vec4(vColour * (1.0 - smoothstep(0.3, 1.0, d)), 0.0); }`;

const PICK_F = `in vec2 vAt; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; out vec4 oColour;
void main() {
  vec4 s = vec4(0.0);
  if (uFirst > 0.5) {
    for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) {
      vec4 t = texture(uFrom, vAt + (vec2(x, y) * 2.0 - 1.0) * uStep);
      float m = max(t.r, max(t.g, t.b));
      s += vec4(t.rgb * smoothstep(0.42, 1.05, m), 0.0) * 0.25;
    }
  } else {
    float w[5] = float[5](0.227, 0.1945, 0.1216, 0.054, 0.0162);
    s = texture(uFrom, vAt) * w[0];
    for (int i = 1; i < 5; i++) s += (texture(uFrom, vAt + uStep * float(i)) + texture(uFrom, vAt - uStep * float(i))) * w[i];
  }
  oColour = s;
}`;
const FINISH_F = `${NOISE} in vec2 vAt; uniform sampler2D uScene, uNear, uWideGlow; uniform float uBloom, uTime; out vec4 oColour;
void main() {
  vec4 c = texture(uScene, vAt);
  vec3 b = texture(uNear, vAt).rgb * 0.6 + texture(uWideGlow, vAt).rgb * 0.46;
  vec2 e = smoothstep(vec2(0.0), vec2(0.07), vAt) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - vAt);
  vec3 rgb = c.rgb + b * uBloom * e.x * e.y;
  rgb = mix(rgb, 1.0 - exp(-rgb * 1.35), 0.45 * step(0.001, uBloom));
  rgb += (hash(vAt * 913.0 + fract(uTime)) - 0.5) / 255.0 * step(0.004, rgb.r + rgb.g + rgb.b);
  oColour = vec4(clamp(rgb, 0.0, 1.0), c.a);
}`;

export type Frame = {
  camera: Camera; inks: Inks; dark: boolean; time: number; scale: number;
  lat: number; span: [number, number]; range: [number, number]; turn: number; rect: [number, number, number, number];
  morph: number; cells: number; shown: number; field: number; dot: number;
  /** Seconds since the day was picked. Its light runs by this. */
  beat: number;
  /** How bright the sun is: 0 before it is lit, 1 as it stays. */
  lit: number;
  /** How large the sun is, of what it should be, how hard it pulls at the ring, 0 as it should be and 1 at the most,
   *  and how much of the ring has gone down in it. */
  sun: number; pull: number; fall: number;
  /** The hole it leaves, see `uHole`: all 0 while there is none. */
  hole: readonly [number, number, number, number];
  /** And how bright the far stars are, 0 to 1. */
  stars: number;
  picked: number; pickedOn: number; grid: [number, number, number, number];
};
type Target = { frame: WebGLFramebuffer; texture: WebGLTexture; w: number; h: number };

const ALONG = 360, AROUND = 72;

/** What every ring drawn with one context has in common: the programs, which take long to prepare, and the tube. */
type Kit = {
  surface: Program; sparks: Program; sun: Program; ray: Program; far: Program; pick: Program; finish: Program;
  mesh: WebGLVertexArrayObject; none: WebGLVertexArrayObject;
};
const kits = new WeakMap<GL, Kit>();

function kit(gl: GL): Kit {
  const had = kits.get(gl);
  if (had) return had;
  const mesh = gl.createVertexArray()!;
  gl.bindVertexArray(mesh);
  const at = new Float32Array((ALONG + 1) * (AROUND + 1) * 2);
  for (let x = 0, i = 0; x <= ALONG; x++) for (let y = 0; y <= AROUND; y++) { at[i++] = x / ALONG; at[i++] = y / AROUND; }
  const order = new Uint32Array(ALONG * AROUND * 6);
  for (let x = 0, i = 0; x < ALONG; x++) for (let y = 0; y < AROUND; y++) {
    const a = x * (AROUND + 1) + y, b = a + AROUND + 1;
    order.set([a, b, a + 1, a + 1, b, b + 1], i);
    i += 6;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const made: Kit = {
    surface: program(gl, SURFACE_V, SURFACE_F), sparks: program(gl, SPARKS_V, SPARKS_F), sun: program(gl, SUN_V, SUN_F),
    ray: program(gl, RAY_V, RAY_F), far: program(gl, FAR_V, FAR_F), pick: program(gl, COVER, PICK_F), finish: program(gl, COVER, FINISH_F),
    mesh, none: gl.createVertexArray()!,
  };
  kits.set(gl, made);
  // A context that comes back has nothing of what was made in it.
  gl.canvas.addEventListener("webglcontextlost", () => kits.delete(gl), { once: true });
  return made;
}

export class Ring {
  #gl: GL;
  #surface: Program; #sparks: Program; #sun: Program; #ray: Program; #far: Program; #pick: Program; #finish: Program;
  #mesh: WebGLVertexArrayObject; #dots: WebGLVertexArrayObject; #none: WebGLVertexArrayObject;
  #dotData: WebGLBuffer;
  #days: WebGLTexture; #cells: WebGLTexture;
  #count = 0;
  #targets: { w: number; h: number; many: WebGLFramebuffer; scene: Target; glow: Target[] } | null = null;
  #buffers: WebGLRenderbuffer[] = [];
  #deep: boolean;
  #samples = -1;

  /** Rings made with the same context share their programs, so only the first one waits for them. */
  constructor(gl: GL) {
    this.#gl = gl;
    this.#deep = !!gl.getExtension("EXT_color_buffer_float");
    const k = kit(gl);
    this.#surface = k.surface; this.#sparks = k.sparks; this.#sun = k.sun; this.#ray = k.ray;
    this.#far = k.far; this.#pick = k.pick; this.#finish = k.finish;
    this.#mesh = k.mesh; this.#none = k.none;

    this.#dots = gl.createVertexArray()!;
    gl.bindVertexArray(this.#dots);
    this.#dotData = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#dotData);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.#days = this.#table();
    this.#cells = this.#table();
    this.setCells(new Float32Array(24), 1);
  }

  /** If every program is prepared, so that drawing does not hold up the page while the graphics card compiles them. */
  ready() {
    return [this.#surface, this.#sparks, this.#sun, this.#ray, this.#far, this.#pick, this.#finish].every((p) => p.ready());
  }

  #table() {
    const gl = this.#gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  /** Three numbers a day, see `uDays`, padded to four. */
  setDays(data: Float32Array) {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#days);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, data.length / 4, 1, 0, gl.RGBA, gl.FLOAT, data);
  }
  /** How full each hour of each week is, 0 to 1, a row of weeks for each hour. */
  setCells(data: Float32Array, weeks: number) {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#cells);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, weeks, 24, 0, gl.RED, gl.FLOAT, data);
  }
  setMoments(data: Float32Array) {
    const gl = this.#gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#dotData);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.#count = data.length / 4;
  }

  #target(w: number, h: number): Target {
    const gl = this.#gl, texture = gl.createTexture()!, frame = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (this.#deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { frame, texture, w, h };
  }
  #resize(w: number, h: number) {
    const gl = this.#gl, old = this.#targets;
    if (old?.w === w && old.h === h) return old;
    if (old) {
      for (const t of [old.scene, ...old.glow]) { gl.deleteFramebuffer(t.frame); gl.deleteTexture(t.texture); }
      gl.deleteFramebuffer(old.many);
      this.#buffers.forEach((b) => gl.deleteRenderbuffer(b));
    }
    const format = this.#deep ? gl.RGBA16F : gl.RGBA8;
    if (this.#samples < 0) this.#samples = Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array | null)?.[0] ?? 0);
    const samples = this.#samples;
    const many = gl.createFramebuffer()!;
    this.#buffers = ([[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([kind, slot]) => {
      const b = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, kind, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, many);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, b);
      return b;
    });
    const size = (d: number) => [Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d))] as const;
    const glow = [4, 4, 14, 14].map((d) => this.#target(...size(d)));
    return (this.#targets = { w, h, many, scene: this.#target(w, h), glow });
  }

  #common(p: Program, f: Frame) {
    const gl = this.#gl, c = f.camera;
    p.use();
    setInks(gl, p, f.inks);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#days);
    gl.uniform1i(p.at("uDays"), 0);
    gl.uniform2f(p.at("uLat"), Math.sin((f.lat * Math.PI) / 180), Math.cos((f.lat * Math.PI) / 180));
    gl.uniform2fv(p.at("uSpan"), f.span);
    gl.uniform1f(p.at("uMorph"), f.morph);
    gl.uniform1f(p.at("uTurn"), f.turn);
    gl.uniform4fv(p.at("uRect"), f.rect);
    gl.uniform3fv(p.at("uEye"), c.eye);
    gl.uniform3fv(p.at("uRight"), c.right);
    gl.uniform3fv(p.at("uUp"), c.up);
    gl.uniform3fv(p.at("uForward"), c.forward);
    gl.uniform2fv(p.at("uLens"), c.lens);
    gl.uniform1f(p.at("uShown"), f.shown);
    gl.uniform1f(p.at("uTime"), f.time);
    gl.uniform1f(p.at("uPicked"), f.picked);
    gl.uniform1f(p.at("uPickedOn"), f.pickedOn);
    gl.uniform1f(p.at("uBeat"), f.beat);
    gl.uniform1f(p.at("uLit"), f.lit);
    gl.uniform1f(p.at("uSun"), f.sun);
    gl.uniform1f(p.at("uPull"), f.pull);
    gl.uniform1f(p.at("uFall"), f.fall);
    gl.uniform4fv(p.at("uHole"), f.hole);
  }

  /** Draws to the lower left corner of the canvas, `w` by `h` pixels, or to all of it. */
  draw(f: Frame, w = this.#gl.drawingBufferWidth, h = this.#gl.drawingBufferHeight) {
    const gl = this.#gl;
    const t = this.#resize(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.many);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    if (f.dark && f.morph < 1) {
      const p = this.#far;
      this.#common(p, f);
      gl.uniform2f(p.at("uStar"), f.scale, (1 - f.morph) * f.stars);
      gl.depthMask(false);
      gl.bindVertexArray(this.#none);
      gl.drawArrays(gl.POINTS, 0, 2400);
      gl.depthMask(true);
    }
    const s = this.#surface;
    this.#common(s, f);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.#cells);
    gl.uniform1i(s.at("uCells"), 1);
    gl.uniform4fv(s.at("uGrid"), f.grid);
    gl.uniform1f(s.at("uCellsOn"), f.cells);
    gl.uniform1f(s.at("uField"), f.field);
    gl.bindVertexArray(this.#mesh);
    const cloth = () => gl.drawElements(gl.TRIANGLES, ALONG * AROUND * 6, gl.UNSIGNED_INT, 0);
    gl.uniform1f(s.at("uGlow"), 0);
    if (f.fall <= 0) cloth();
    else if (f.fall < 1) {
      gl.disable(gl.BLEND);
      cloth();
      gl.enable(gl.BLEND);
    }

    gl.depthMask(false);
    if (f.morph < 0.5) {
      this.#common(this.#sun, f);
      gl.uniform1f(this.#sun.at("uWide"), 1.7);
      gl.bindVertexArray(this.#none);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (f.fall > 0 && f.fall < 1) {
        // The light of the threads. Nothing is in its way but the hole, and what is on this side of that goes in front of it.
        s.use();
        gl.bindVertexArray(this.#mesh);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1f(s.at("uGlow"), 1);
        cloth();
        gl.enable(gl.DEPTH_TEST);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(this.#none);
      }
      this.#common(this.#ray, f);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (this.#count && f.cells < 1) {
      const p = this.#sparks;
      this.#common(p, f);
      gl.uniform1f(p.at("uSize"), (f.dot * 2 * f.scale) / 0.34);
      gl.uniform1f(p.at("uGrow"), 1 - f.morph);
      gl.uniform1f(p.at("uDots"), 1 - f.cells);
      gl.uniform2fv(p.at("uRange"), f.range);
      gl.bindVertexArray(this.#dots);
      gl.drawArrays(gl.POINTS, 0, this.#count);
    }
    gl.bindVertexArray(this.#none);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.many);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.scene.frame);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    // What is bright spills over: a tight glow and a wide one.
    const pass = (from: Target, to: Target, dx: number, dy: number, first = 0) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(this.#pick.at("uStep"), dx, dy);
      gl.uniform1f(this.#pick.at("uFirst"), first);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.activeTexture(gl.TEXTURE0);
    if (f.dark) {
      this.#pick.use();
      gl.uniform1i(this.#pick.at("uFrom"), 0);
      const [a, b, c, d] = t.glow as [Target, Target, Target, Target];
      pass(t.scene, a, 1 / w, 1 / h, 1);
      pass(a, b, 1.3 / a.w, 0);
      pass(b, a, 0, 1.3 / a.h);
      pass(a, c, 1.5 / c.w, 0);
      pass(c, d, 0, 1.5 / c.h);
      pass(d, c, 2.2 / c.w, 0);
      pass(c, d, 0, 2.2 / c.h);
    }
    const p = this.#finish;
    p.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    [t.scene, t.glow[0]!, t.glow[3]!].forEach((x, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, x.texture);
    });
    gl.uniform1i(p.at("uScene"), 0);
    gl.uniform1i(p.at("uNear"), 1);
    gl.uniform1i(p.at("uWideGlow"), 2);
    gl.uniform1f(p.at("uBloom"), f.dark ? 0.8 - 0.25 * f.cells : 0);
    gl.uniform1f(p.at("uTime"), f.time % 10);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
