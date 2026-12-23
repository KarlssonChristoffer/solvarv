// Draws the star, the hole and the falling page. Lengths are CSS pixels, with y down as on the page.
import { COVER, NOISE, program, type Program } from "../src/gl";
import type { moment } from "./hole";
import type { Shot } from "./hole-page";

const SPACE = `uniform vec2 uSize, uAt; uniform float uFar, uHole, uTime;
const vec3 NIGHT = vec3(0.490, 0.514, 0.933), DUSK = vec3(0.941, 0.592, 0.424), DAY = vec3(0.961, 0.827, 0.569);
const float ROLL = -0.30; // how the disk leans
vec2 roll(vec2 d) { float c = cos(ROLL), s = sin(ROLL); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }
vec2 unroll(vec2 d) { float c = cos(ROLL), s = sin(ROLL); return vec2(d.x * c + d.y * s, -d.x * s + d.y * c); }`;

// One tide takes all of it, the nearest first: the ring before the words beside it, and the corners of the page last.
// What falls starts from rest. Each point has its own time to reach the hole, shorter when it is nearer, so whatever
// is wide is torn and drawn out by itself.
const TIDE = "2.6 * pow(away, 0.9)", TAKES = "0.5 + 1.15 * away"; // seconds, for a distance where 1 is the farthest corner
const FALL = `${SPACE}${NOISE}
out vec2 vUv, vFrom, vNow; out float vGo;
float tide(float away) { return ${TIDE}; }
// pre is the seconds since it let go, less than none before that.
void put(vec2 from, float pre, float takes, float since, float turn) {
  vec2 d = from - uAt;
  float x = clamp(pre / takes, 0.0, 1.0);
  // Before it goes it strains towards the hole, and shakes.
  float strain = smoothstep(-0.7, 0.0, pre) * smoothstep(0.0, 0.3, since) * (1.0 - smoothstep(0.0, 0.25, x));
  d *= 1.0 - 0.045 * strain;
  d += 5.0 * strain * (vec2(noise(from * 0.045 + uTime * 23.0), noise(from * 0.045 - uTime * 19.0)) - 0.5);
  vGo = since > 0.0 ? pre / takes : -9.0;
  float left = pow(1.0 - x * x, 0.6667), a = -turn * (1.0 - left) * (1.0 - left);
  d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d * left;
  // Close in, it settles into the plane of the disk.
  vec2 q = roll(d);
  q.y *= mix(1.0, mix(0.24, 1.0, smoothstep(1.1 * uHole, 6.5 * uHole, length(d))), min(1.0, x * 2.5));
  vNow = uAt + unroll(q);
  vFrom = from;
  gl_Position = vec4(vNow / uSize * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}
vec2 corner(int i) { return vec2((i == 1 || i == 2 || i == 4) ? 1.0 : 0.0, (i == 2 || i == 4 || i == 5) ? 1.0 : 0.0); }`;

const SHEET = [120, 76] as const, TALL = 52; // px. What is taller than this is a headline
const SHEET_V = `${FALL} uniform float uSheet;
void main() {
  int cell = gl_VertexID / 6;
  vec2 at = vec2(cell % ${SHEET[0]}, cell / ${SHEET[0]}), cells = vec2(${SHEET[0]}.0, ${SHEET[1]}.0);
  // It breaks into shards, each with a moment of its own, and the shards into splinters. Space shows in the cracks.
  // A shard is half of a square of three cells by three, cut from corner to corner one way or the other, and every
  // other row is set off.
  vec2 set = vec2(mod(floor(at.y / 3.0), 2.0), 0.0), shard = floor((at + set) / 3.0), in_ = at + set - shard * 3.0, c = corner(gl_VertexID % 6);
  bool other = hash(shard + 77.0) > 0.5;
  if (other) { in_.x = 2.0 - in_.x; c.x = 1.0 - c.x; }
  // The net itself is uneven, so that no two shards have the same shape. Its edges stay where they are.
  vec2 knot = at + c, pin = min(knot, cells - knot);
  knot += (vec2(hash(knot + 0.5), hash(knot + 60.5)) - 0.5) * 0.7 * step(0.5, min(pin.x, pin.y));
  knot += (vec2(noise(knot * 0.23 + 31.0), noise(knot * 0.23 + 87.0)) - 0.5) * 5.0 * smoothstep(0.0, 6.0, min(pin.x, pin.y));
  vUv = knot / cells;
  vec2 p = vUv * uSize, d = p - uAt;
  float a = atan(d.y, d.x);
  // Uneven around the hole, so that it goes in as tongues and not as a shrinking picture.
  float streams = noise(vec2(cos(a), sin(a)) * 2.6 + 5.0) * 0.55 + noise(vec2(cos(a), sin(a)) * 9.0 + 9.0) * 0.24;
  float away = length(d) / uFar * (0.72 + 0.7 * streams);
  float side = in_.x > in_.y ? 0.0 : in_.x < in_.y ? 1.0 : float(gl_VertexID % 6 / 3);
  float luck = hash(shard * 2.0 + side + 11.0), crack = 0.42 * luck + 0.08 * hash(at + 3.0);
  float pre = uSheet - tide(away) - crack, takes = ${TAKES};
  // A shard tumbles about its own middle as it goes.
  vec2 half_ = mix(vec2(2.0, 1.0), vec2(1.0, 2.0), side);
  if (other) half_.x = 3.0 - half_.x;
  vec2 middle = (shard * 3.0 - set + half_) / cells * uSize;
  float spin = (luck - 0.5) * 5.0 * smoothstep(0.0, 0.7, pre / takes);
  p = middle + mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * (p - middle);
  put(p, pre, takes, uSheet, 2.4);
  vFrom = vUv * uSize;
}`;
const THING_V = `${FALL} uniform float uThings; uniform vec2 uAtlas; uniform ivec2 uCut;
layout(location = 0) in vec4 aBox; layout(location = 1) in vec4 aFrom; // its place, then its place on the atlas, when it lets go and how long it takes
void main() {
  int cell = gl_VertexID / 6;
  vec2 c = (vec2(cell % uCut.x, cell / uCut.x) + corner(gl_VertexID % 6)) / vec2(uCut);
  vec2 p = aBox.xy + c * aBox.zw, middle = aBox.xy + 0.5 * aBox.zw;
  vUv = (aFrom.xy + c * aBox.zw) / uAtlas;
  float near = length(p - uAt) / max(40.0, length(middle - uAt));
  // A long word is torn: its far end holds on after the near end has gone.
  float pre = uThings - aFrom.z - 0.6 * max(0.0, tide(length(p - uAt) / uFar) - aFrom.z);
  put(p, pre, aFrom.w * clamp(pow(near, 1.9), 0.3, 3.0), uThings, 2.8);
}`;
const FALL_F = `${SPACE}${NOISE}
in vec2 vUv, vFrom, vNow; in float vGo; uniform sampler2D uImage, uUnlit; uniform float uThings, uSheet, uFront, uAmbient, uFeed, uOld, uFlat, uDent, uShrink, uCool, uDark, uOut; out vec4 oColour;
void main() {
  // The sun in the page's own picture, measured in its own radii. It falls in on itself and its light follows,
  // so sr is where this is seen, and was is where it came from. The ring stays where it is: it is on a picture
  // of its own, taken without the sun, and what the sun adds to that is all that moves.
  vec2 off = (vFrom - uAt) / uOld;
  float sr = length(off), pull = mix(1.0, mix(uShrink, 1.0, smoothstep(uShrink, 2.4, sr)), uFlat), was = sr / pull;
  float disc = (1.0 - smoothstep(0.98, 1.015, was)) * uFlat;
  vec4 c = texture(uImage, vUv);
  vec3 shine = vec3(0.0), body = vec3(0.0);
  if (uFlat > 0.5) {
    // At the first touch its corona gives a little and is drawn in towards it.
    float dent = uDent * smoothstep(1.0, 1.3, sr) * (1.0 - smoothstep(1.4, 2.6, sr));
    vec2 at = vUv + (off * (1.0 / pull - 1.0) + off / max(sr, 0.01) * 0.045 * dent) * uOld / uSize;
    // On a light page the sun is darker than what is behind it, so this can be less than nothing. Where the ring is
    // in front of the sun there is no difference, and nothing of the sun.
    body = texture(uImage, at).rgb;
    shine = body - texture(uUnlit, at).rgb;
    float differs = max(abs(shine.r), max(abs(shine.g), abs(shine.b)));
    disc *= smoothstep(0.02, 0.10, differs);
    shine *= smoothstep(0.004, 0.03, differs) * (1.0 - 0.12 * dent);
    c = texture(uUnlit, vUv);
  }
  // Letters are drawn out so far that one look for each pixel gives their edges teeth.
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  if (uFlat < 0.5 && vGo > -0.3) {
    c = vec4(0.0);
    for (int i = 0; i < 8; i++) {
      vec2 o = vec2(float(i) + 0.5, float((i * 3) & 7) + 0.5) / 8.0 - 0.5;
      c += textureGrad(uImage, vUv + dx * o.x * 1.4 + dy * o.y * 1.4, dx * 0.4, dy * 0.4) / 8.0;
    }
  }
  vec2 rim = min(vUv, 1.0 - vUv) / max(fwidth(vUv), 1e-5);
  c *= mix(1.0, clamp(min(rim.x, rim.y), 0.0, 1.0), uFlat * step(0.001, uSheet));
  // Squeezed, it is hotter: whiter and brighter. At the last its light is stretched red, and then there is none.
  if (disc > 0.0) {
    float hot = 1.0 / uShrink - 1.0;
    vec3 face = mix(body, vec3(0.93, 0.96, 1.0), min(0.7, 0.5 * hot)) * (1.0 + 0.35 * min(hot, 2.0)) * (1.0 - 0.5 * uCool * was * was);
    face *= pow(vec3(0.8), uCool * 14.0 * vec3(0.5, 1.5, 3.0)) * (1.0 - smoothstep(0.5, 1.0, uCool));
    c = mix(c, vec4(face, 1.0), disc);
  }
  // Its corona and the ray to today go out after it.
  c.rgb += shine * (1.0 + 0.5 * min(1.0 / uShrink - 1.0, 2.0) * exp(-max(0.0, was - 1.0) * 2.0)) * (1.0 - uOut) * (1.0 - disc);
  // The day ends from the sun and out, through the same colours as on the ring: day, dusk, night.
  float r = length(vNow - uAt), h = max(clamp((uFront - r / uFar) / 0.5, 0.0, 1.0), clamp((r / uFar - uDark) / 0.45, 0.0, 1.0));
  vec3 light = mix(NIGHT * uAmbient, DUSK * 0.8, smoothstep(0.0, 0.42, h));
  light = mix(light, DAY, smoothstep(0.3, 0.72, h));
  light = mix(light, vec3(1.0), max(disc, smoothstep(0.65, 1.0, h))); // the sun is not lit by the evening
  // A word that has arrived is gone. Bent light would show its last point all the way around the hole.
  c *= max(max(uFlat, step(uThings, 0.0)), smoothstep(0.5 * uHole, 1.4 * uHole, r));
  // Later the disk is the only lamp there is.
  light += mix(DUSK, DAY, 0.4) * uFeed * 0.85 / (1.0 + pow(r / (3.4 * uHole + 1.0), 2.0)) * (1.0 - h);
  c.rgb *= light;
  float hot = uFeed * (1.0 - smoothstep(1.2 * uHole, 4.2 * uHole, r));
  c.rgb *= 1.0 + mix(DUSK, DAY, hot) * hot * 1.6;
  // What is torn loose is hot for a moment.
  c.rgb += c.a * mix(DUSK, DAY, 0.45) * 0.5 * exp(-pow((vGo - 0.06) / 0.09, 2.0));
  // What comes close to the hole loses its light on the way out to us. Words are seen against that.
  c.rgb *= 1.0 - (uFlat - disc) * uOut * (1.0 - h) * 0.85 * (1.0 - smoothstep(1.1 * uHole, 3.4 * uHole, r));
  // Film does not burn out at once either, so the ring keeps its colours.
  c.rgb = mix(1.0 - exp(-1.1 * c.rgb), c.rgb, max(h, disc));
  oColour = c;
}`;

// The disk is followed ray by ray around the mass, so its far side shows above and below the shadow as it should.
// The unit is the Schwarzschild radius. The shadow is 2.6 of them wide.
const DISK_F = `${SPACE}${NOISE} in vec2 vAt; uniform float uFeed, uLift; out vec4 oColour;
vec4 matter(vec3 p, vec3 ray, vec3 up) {
  float r = length(p), edge = mix(4.5, 9.2, uFeed);
  if (r < 2.9 || r > edge) return vec4(0.0);
  vec3 way = normalize(cross(up, p));
  float speed = sqrt(0.5 / (r - 1.0)), shift = sqrt(1.0 - 1.5 / r) / (1.0 - speed * dot(way, -ray));
  vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
  float a = atan(dot(p, cross(up, side)), dot(p, side)), grain = 0.0;
  // Inner lanes go faster. Two turns of the pattern take over from each other before either is wound up.
  for (int i = 0; i < 2; i++) {
    float age = fract(uTime / 5.0 + 0.5 * float(i));
    float b = a - (age + 0.35) * 5.0 * 5.2 * pow(r, -1.5) + float(i) * 2.0;
    // Clouds that the turning has drawn out: long the way it turns, and frayed.
    vec2 q = vec2(cos(b), sin(b)), w = q * 2.1 + vec2(r * 1.5, 3.0);
    w += (vec2(noise(w * 1.7 + 11.0), noise(w * 1.7 + 47.0)) - 0.5) * 0.9;
    float n = noise(w * 1.6) * 0.46 + noise(w * 3.9 + 20.0) * 0.36 + noise(w * 8.3 + 50.0) * 0.18;
    grain += n * (1.0 - abs(2.0 * age - 1.0));
  }
  float body = smoothstep(2.9, 3.5, r) * (1.0 - smoothstep(edge * 0.45, edge, r)) * smoothstep(0.0, 0.25, uFeed);
  float heat = shift * pow(3.0 / r, 0.62), bright = pow(shift, 2.8) * pow(3.2 / r, 1.25) * (0.30 + 5.0 * grain * grain * grain) * 2.2;
  vec3 c = mix(mix(NIGHT, DUSK, 0.55) * 0.5, DUSK, smoothstep(0.28, 0.58, heat));
  c = mix(c, DAY, smoothstep(0.6, 0.95, heat));
  c = mix(c, vec3(1.0, 0.975, 0.92), smoothstep(0.9, 1.3, heat));
  float dense = body * (0.55 + 0.45 * smoothstep(0.28, 0.6, grain));
  return vec4(c * bright * dense, dense * 0.85);
}
void main() {
  vec2 b = (vAt * 2.0 - 1.0) * vec2(10.0, 6.0);
  float away = dot(b, b);
  oColour = vec4(0.0);
  if (away > 100.0 || uFeed < 0.002) return;
  vec3 p = vec3(b, sqrt(100.5 - away)), v = vec3(0.0, 0.0, -1.0), up = vec3(0.0, cos(uLift), sin(uLift));
  float side = dot(p, up);
  int seen = 0;
  for (int i = 0; i < 150; i++) {
    float r = length(p), step_ = clamp(0.055 * r, 0.03, 0.6);
    v += -1.5 * away * p / (r * r * r * r * r) * step_;
    vec3 next = p + v * step_;
    float other = dot(next, up);
    if (side * other < 0.0 && seen++ < 2) {
      vec4 m = matter(mix(p, next, side / (side - other)), normalize(v), up);
      oColour += m * (1.0 - oColour.a);
    }
    side = other;
    p = next;
    if (r < 1.1 || (dot(p, p) > 101.0)) break;
  }
}`;

const SKY_F = `${SPACE}${NOISE} in vec2 vAt; out vec4 oColour;
uniform sampler2D uImage, uDisk;
uniform float uStream, uFlash, uRing, uBend, uFeed, uWave, uSwell, uPage, uStars, uShow, uOld, uFront, uDust;
vec3 stars(vec2 p, float wide) {
  vec2 g = p / wide, i = floor(g);
  float h = hash(i + 4.0), size = fract(h * 91.7);
  vec2 spot = 0.2 + 0.6 * vec2(hash(i + 3.1), hash(i + 7.7));
  float d = length(g - i - spot) * wide;
  return mix(NIGHT, vec3(1.0, 0.95, 0.88), fract(h * 37.3)) * step(0.8, h) * (0.18 + 0.82 * size * size) * exp(-d * d * 1.3);
}
// The band of our own galaxy, behind the hole, so that its light has to go around it.
vec3 galaxy(vec2 d) {
  vec2 q = vec2(d.x * 0.80 + d.y * 0.60, -d.x * 0.60 + d.y * 0.80) / 620.0;
  float cloud = fbm(q * vec2(2.2, 4.4) + 40.0), wisp = fbm(q * vec2(6.0, 13.0) + cloud * 2.5 + 12.0);
  float across = q.y + (cloud - 0.5) * 0.34, band = exp(-across * across * 10.0), core = exp(-across * across * 46.0 - q.x * q.x * 0.8);
  float lane = smoothstep(0.40, 0.68, wisp) * exp(-pow((across - 0.03) * 6.0, 2.0));
  vec3 c = mix(NIGHT * vec3(0.16, 0.20, 0.27), NIGHT * vec3(0.46, 0.36, 0.34), smoothstep(0.35, 0.7, cloud)) * band * (0.25 + 0.95 * wisp) + mix(DUSK, DAY, 0.35) * core * 0.15 * (0.4 + wisp);
  return c * (1.0 - 0.85 * lane);
}
vec4 page(vec2 p) { return texture(uImage, vec2(p.x, uSize.y - p.y) / uSize); }
void main() {
  vec2 p = vec2(vAt.x, 1.0 - vAt.y) * uSize, d = p - uAt;
  float r = max(0.5, length(d));
  vec2 way = d / r;
  // Light passing a mass is bent by an angle that falls off with the distance.
  float from = r - 3.6 * uBend / r * (1.0 - smoothstep(0.6 * uFar, uFar, r));
  // Right by the shadow the light comes from just outside where the sun's edge was. Without this the dead sun is
  // seen enlarged there, as a black plate with a hard edge.
  float least = uHole + 0.5 * (r - uHole);
  from = mix(from, 0.5 * (from + least + sqrt((from - least) * (from - least) + 100.0)), smoothstep(0.0, 0.02 * uOld * uOld, uBend));
  from += uSwell * exp(-pow((r - uWave) / 70.0, 2.0)) * sin((r - uWave) / 26.0);
  vec2 seen = uAt + way * from;
  vec3 c = vec3(0.027, 0.031, 0.059);
  if (uStars > 0.0) c += (stars(seen, 34.0) + (stars(seen + 900.0, 19.0) + stars(seen + 500.0, 9.0) * 0.8) * 0.6 * uDust) * uStars;
  if (uDust > 0.002) c += galaxy(seen - uAt) * uDust;
  if (uPage > 0.0) {
    vec4 s = page(clamp(seen, vec2(0.5), uSize - 0.5)) * uPage;
    c = s.rgb + c * (1.0 - s.a);
    if (uStream > 0.002) {
      // What shines is drawn out towards the sun. Its own face is left as it is.
      vec3 run = vec3(0.0);
      float shake = hash(p + fract(uTime));
      for (int i = 0; i < 18; i++) {
        float k = (float(i) + shake) / 18.0;
        vec2 q = p + way * k * k * 0.62 * uFar;
        if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) break;
        vec3 l = page(q).rgb;
        run += l * smoothstep(0.35, 0.95, max(l.r, max(l.g, l.b))) * (1.0 - k);
      }
      float beam = 0.45 + 1.1 * noise(vec2(atan(d.y, d.x) * 26.0, r / 90.0 + uTime * 7.0));
      c = 1.0 - (1.0 - c) * (1.0 - min(run / 18.0 * DAY * beam * uStream * 1.5 * smoothstep(0.95, 1.5, r / uOld), 1.0));
    }
  }

  float px = fwidth(r), lit = smoothstep(uHole - px, uHole + px * 0.5, r);
  if (uHole > 0.3) {
    float unit = uHole / 2.6, ring = r / uHole;
    c *= mix(1.0, lit, smoothstep(0.9, 1.0, uRing)); // by now the sun's face is as dark as this
    vec2 q = roll(d) / unit;
    vec2 at = vec2(q.x, -q.y) / vec2(20.0, 12.0) + 0.5, in_ = step(abs(q), vec2(10.0, 6.0));
    vec4 disk = textureLod(uDisk, at, 0.0) * in_.x * in_.y;
    c = 1.0 - exp(-1.25 * disk.rgb) + c * (1.0 - disk.a);
    // What is too bright spills over, near and far. The smaller copies of the picture are its glow.
    vec3 spill = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(i & 1, i >> 1) - 0.5) * vec2(0.05, 0.0833);
      spill += textureLod(uDisk, at + o * 0.35, 3.5).rgb * 0.08 + textureLod(uDisk, at + o, 5.0).rgb * 0.10;
    }
    vec2 edge = smoothstep(vec2(10.0, 6.0), vec2(5.0, 2.6), abs(q));
    c += (1.0 - c) * (1.0 - exp(-spill * edge.x * edge.y * mix(0.35, 1.0, lit)));
    // The ring of light that has gone around the hole, stronger where the matter comes towards us.
    // It is light and not a drawn line: uneven around the hole, and with a glow outside it.
    float uneven = 0.5 + noise(way * 1.9 + 3.0 + uTime * 0.07) * 0.7 + noise(way * 6.0 - uTime * 0.11) * 0.4;
    float thin = max(0.011, 0.75 * px / uHole) * (0.75 + 0.5 * uneven), lean = (1.0 - 0.38 * roll(way).x) * uneven;
    float line = exp(-pow((ring - 1.018) / thin, 2.0)) + (0.16 + 0.2 * uneven) * exp(-max(0.0, ring - 1.018) * 9.0) * step(1.018, ring);
    c += mix(DAY, vec3(1.0), 0.5) * line * lean * uRing;
    c += DUSK * uFeed * 0.13 * exp(-length(vec2(q.x, q.y * 1.7)) / 5.0) * step(1.0, ring);
  }
  // When the sun lights again it is too bright to look at, for a moment.
  float glare = uFlash * (exp(-pow(r / (1.5 * uOld), 2.0)) + 0.45 * exp(-r / (2.4 * uOld)) * (0.6 + 0.8 * noise(way * 7.0 + uTime * 0.3)));
  vec3 blaze = mix(DUSK * vec3(1.0, 0.55, 0.35), mix(DAY, vec3(1.0), 0.6), smoothstep(0.05, 0.6, glare));
  c = 1.0 - (1.0 - c) * (1.0 - min(blaze * glare, 1.0));
  // The first light goes out as a shell, frayed where it runs ahead.
  if (uFront > 0.0 && uFront < 1.5) {
    float ahead = r / uFar - uFront * 0.95 * (0.93 + 0.14 * noise(way * 1.6 + 3.0));
    float shell = (exp(-ahead * ahead * 3500.0) * 0.55 + exp(min(0.0, ahead) * 9.0) * smoothstep(0.02, -0.02, ahead) * 0.42 * pow(noise(way * 13.0) * 0.6 + noise(way * 37.0) * 0.4, 1.5)) * exp(-uFront * 2.2);
    c = 1.0 - (1.0 - c) * (1.0 - min(mix(DUSK, DAY, 0.4) * shell, 1.0));
  }
  c += (hash(p) - 0.5) / 255.0;
  oColour = vec4(clamp(c, 0.0, 1.0), 1.0) * uShow;
}`;

export class Scene {
  #gl: WebGL2RenderingContext;
  #canvas: HTMLCanvasElement;
  #programs: Record<"sheet" | "things" | "disk" | "sky", Program>;
  #sheet: WebGLTexture;
  #unlit: WebGLTexture;
  #things: WebGLTexture;
  #view: { tex: WebGLTexture; frame: WebGLFramebuffer };
  #disk: { tex: WebGLTexture; frame: WebGLFramebuffer };
  #fine: { frame: WebGLFramebuffer; pixels: WebGLRenderbuffer; samples: number }; // for even edges on what falls
  #boxes: WebGLVertexArrayObject;
  #bare: WebGLVertexArrayObject;
  #words: WebGLBuffer;
  #headlines = 0;
  #fed = false;
  #deep: boolean;
  #wide = 0; // how many pixels the disk has across
  #count = 0;
  #atlas = [1, 1];
  #size = [1, 1] as [number, number];
  #at: [number, number];
  /** From the hole to the farthest corner. */
  readonly far: number;

  constructor(canvas: HTMLCanvasElement, at: { x: number; y: number }) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("solvarv: no WebGL 2");
    this.#gl = gl;
    this.#canvas = canvas;
    this.#size = [innerWidth, innerHeight];
    this.#at = [at.x, at.y];
    this.far = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
    this.#programs = {
      sheet: program(gl, SHEET_V, FALL_F), things: program(gl, THING_V, FALL_F),
      disk: program(gl, COVER, DISK_F), sky: program(gl, COVER, SKY_F),
    };
    this.#deep = !!gl.getExtension("EXT_color_buffer_float");
    this.#sheet = this.#texture();
    this.#unlit = this.#texture();
    this.#things = this.#texture();
    this.#view = this.#target(1, 1);
    this.#disk = this.#target(1, 1);
    this.#fine = { frame: gl.createFramebuffer()!, pixels: gl.createRenderbuffer()!, samples: Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES) as Int32Array | null)?.[0] ?? 0) };
    this.#boxes = gl.createVertexArray()!;
    this.#bare = gl.createVertexArray()!;
    this.#words = gl.createBuffer()!;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  get ready() { return Object.values(this.#programs).every((p) => p.ready()); }
  get lost() { return this.#gl.isContextLost(); }

  #texture(): WebGLTexture {
    const gl = this.#gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  #target(w: number, h: number) {
    const gl = this.#gl, tex = this.#texture(), frame = gl.createFramebuffer()!;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, frame };
  }

  /** Canvas pixels for each CSS pixel. */
  sharpness(scale: number) {
    const gl = this.#gl, [w, h] = this.#size.map((v) => Math.round(v * scale)) as [number, number];
    this.#canvas.width = w;
    this.#canvas.height = h;
    gl.bindTexture(gl.TEXTURE_2D, this.#view.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.#fine.pixels);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.#fine.samples, gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#fine.frame);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.#fine.pixels);
    // The disk is the dearest to draw, so it has its own size. It keeps what is brighter than white, for its glow.
    this.#wide = Math.round(Math.min(1000, 800 * scale) / 20) * 20;
    gl.bindTexture(gl.TEXTURE_2D, this.#disk.tex);
    if (this.#deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.#wide, this.#wide * 0.6, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.#wide, this.#wide * 0.6, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.#fed = true;
  }

  #upload(texture: WebGLTexture, image: HTMLCanvasElement) {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fine = gl.getExtension("EXT_texture_filter_anisotropic");
    if (fine) gl.texParameteri(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  setSheet(shot: Shot) { this.#upload(this.#sheet, shot.sheet); }
  setUnlit(shot: Shot) { this.#upload(this.#unlit, shot.unlit); }
  /** Each lets go when the tide reaches its nearest corner, a headline as soon as a full stop. */
  setThings({ things, pieces }: Shot, sharp: number) {
    const gl = this.#gl;
    this.#upload(this.#things, things);
    this.#atlas = [things.width / sharp, things.height / sharp];
    this.#count = pieces.length;
    this.#headlines = pieces.filter((p) => p.h > TALL).length; // the tallest come first
    const data = new Float32Array(pieces.flatMap((p) => {
      const [x, y] = this.#at, away = Math.min(1, Math.hypot(Math.max(p.x - x, 0, x - p.x - p.w), Math.max(p.y - y, 0, y - p.y - p.h)) / this.far);
      return [p.x, p.y, p.w, p.h, p.u, p.v, 2.6 * away ** 0.9 + 0.12 * Math.random(), 0.5 + 1.15 * away]; // the tide, as in FALL
    }));
    gl.bindVertexArray(this.#boxes);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#words);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
  }
  /** Some of the pieces, each cut into a net that can be bent. A coarse one gives large letters teeth. */
  #drop(first: number, count: number, across: number, rows: number) {
    if (count < 1) return;
    const gl = this.#gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#words);
    for (const i of [0, 1]) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, first * 32 + i * 16);
    gl.uniform2i(this.#programs.things.at("uCut"), across, rows);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, across * rows * 6, count);
  }

  draw(m: ReturnType<typeof moment>, oldSun: number) {
    const gl = this.#gl, { sheet, things, disk, sky } = this.#programs;
    const use = (p: Program) => {
      p.use();
      for (const [k, v] of Object.entries(m)) gl.uniform1f(p.at(k), v);
      gl.uniform2fv(p.at("uSize"), this.#size);
      gl.uniform2fv(p.at("uAt"), this.#at);
      gl.uniform1f(p.at("uFar"), this.far);
      gl.uniform1f(p.at("uOld"), oldSun);
    };
    const onto = (frame: WebGLFramebuffer | null, w: number, h: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };
    const { width, height } = this.#canvas;
    gl.activeTexture(gl.TEXTURE0);
    if (m.uPage > 0) {
      onto(this.#fine.frame, width, height);
      use(sheet);
      gl.uniform1f(sheet.at("uFlat"), 1);
      gl.bindVertexArray(this.#bare);
      gl.uniform1i(sheet.at("uUnlit"), 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.#unlit);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.#sheet);
      gl.drawArrays(gl.TRIANGLES, 0, SHEET[0] * SHEET[1] * 6);
      use(things);
      gl.uniform1f(things.at("uFlat"), 0);
      gl.uniform2fv(things.at("uAtlas"), this.#atlas);
      gl.bindVertexArray(this.#boxes);
      gl.bindTexture(gl.TEXTURE_2D, this.#things);
      const big = this.#headlines, small = this.#count - big;
      this.#drop(0, big, 96, 28);
      // The fewer they are, the finer each can be cut.
      this.#drop(big, small, Math.round(Math.min(96, Math.max(14, 8000 / (small || 1)))), 6);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#fine.frame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.#view.frame);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindVertexArray(this.#bare);
    if (m.uFeed > 0 || this.#fed) {
      this.#fed = m.uFeed > 0; // once more when it is empty, so that nothing of it is left
      onto(this.#disk.frame, this.#wide, this.#wide * 0.6);
      use(disk);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, this.#disk.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    onto(null, width, height);
    use(sky);
    gl.uniform1i(sky.at("uDisk"), 1);
    gl.bindTexture(gl.TEXTURE_2D, this.#view.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.#disk.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Gives the context back, but not before the last picture has faded out. */
  end() { setTimeout(() => this.#gl.getExtension("WEBGL_lose_context")?.loseContext(), 500); }
}
