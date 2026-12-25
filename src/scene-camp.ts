/** The camp on the headland to the north-north-east, by the inlet, and what grows round it. It is two
 *  small programs. The first has the camp as solid things that a ray from the eye is followed to, so
 *  that the fire can light them, and the ground and the trees round them, and everything throws its
 *  shadow away from it. The second has the undergrowth, the flames, the sparks and the smoke, and puts
 *  the first in among them. Both need WORLD, LIGHT and GUSTS from the day's scene before them. */

import { part } from "./parts.js";

/** Where things are, for both programs. Places are in metres: across, up, and away from the eye. */
const PLACES = `const vec3 FIRE = vec3(HEARTH_X * 1.7, 0.0, 1.73) / HEARTH_DEEP, PINE_A = vec3(CAMP_X * 1.7, 0.0, 1.73) / CAMP_DEEP, PINE_B = vec3((CAMP_X + CAMP_SPAN) * 1.7, 0.0, 1.73) / CAMP_DEEP;
// How strong the fire's light is that far from it, in metres.
float band(float x, float n) { float q = x * n, f = fract(q); return (floor(q) + smoothstep(0.42, 0.58, f)) / n; }
float reach(float d) { return 4.4 / (1.0 + d * d / 4.6); }
// Light from the fire is never cut off at white: it only comes nearer and nearer to it.
vec3 soft(vec3 c) { return 1.0 - exp(-c * 1.15); }
`;

/** The camp, drawn by two programs, as one took over a second to build. `LIT` has the light that the fire throws on the ground and the trees, and
 *  `CAMP` the things themselves, laid over it. Both look along the way to the fire for what throws a shadow.
 *
 *  It is a ring of stones with a fire in it, a log to sit on, a chair, a kettle, a boulder, and between
 *  the two pines a hammock: olive cloth gathered at both ends, a black net over it that hangs from a
 *  line, and a rain fly over both, with a corner on each side pulled out to a peg. Light and cover, but where nothing of the
 *  camp is it has the light that the fire throws there, with no cover, to be laid on what is there. */
const THERE = `${PLACES}
mat2 turned(float r) { float s = sin(r), c = cos(r); return mat2(c, -s, s, c); }
float seg(vec3 p, vec3 a, vec3 b) { vec3 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float slab(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
// Ropes and legs are thinner than a pixel from here, and are drawn no thinner than one.
float fine = 0.01;
// And they are too thin to throw a shadow one would see: then they are put this much further off.
float gone = 0.0;
const mat2 CHAIR_TURN = mat2(0.79, 0.613, -0.613, 0.79), LOG_TURN = mat2(0.82, -0.572, 0.572, 0.82);
vec3 onLog(vec3 p) { p -= FIRE + vec3(-1.45, 0.2, 0.75); p.xz = LOG_TURN * p.xz; return p; }
// A piece of split wood: a wedge out of a round one, its bark on the round side. x: how far, y: how far out from the heart, z: how far along.
vec3 billet(vec3 q, float yaw, float roll) {
  q.xz = turned(yaw) * q.xz;
  q.yz = turned(roll) * q.yz;
  q.y += 0.065;
  float out_ = length(q.yz);
  return vec3(max(max(out_ - 0.15, dot(vec2(abs(q.z), q.y), vec2(0.77, -0.64))), abs(q.x) - 0.23), out_, abs(q.x));
}
// Two on the ground and one on top of them, by the place they lie at.
vec3 woodpile(vec3 q) {
  vec3 a = billet(q - vec3(-0.17, 0.065, -0.05), -1.3, 0.1), b = billet(q - vec3(0.17, 0.065, 0.08), -1.1, -0.35), c = billet(q - vec3(0.0, 0.2, 0.02), -1.6, 0.05);
  if (b.x < a.x) a = b;
  return c.x < a.x ? c : a;
}
// The hammock by metres from the first pine: along it, up, and away. It hangs from END to END from
// the other pine, as high as LINE, which the net's line is drawn at. It swings a little in a wind.
const float END = 0.85, LINE = 1.5, SPAN = CAMP_SPAN * 1.7 / CAMP_DEEP;
vec3 inHammock(vec3 p) { p -= PINE_A; p.z -= 0.09 * uFall.z * sin(inTime(1.3)) * clamp((LINE - p.y) / 0.8, 0.0, 1.0); return p; }
// Along it, 0 to 1 between its ends, and how full it is there. x: the edge of the cloth, y: how low it hangs, deepest a little past the middle.
float along(float x) { return clamp((x - END) / (SPAN - 2.0 * END), 0.0, 1.0); }
vec2 cloth(float u) { float arch = sin(3.1416 * u); return LINE - vec2(0.25 * arch + 0.05 * sin(6.2832 * u), 0.84 * pow(max(arch, 0.0), 1.2) * (1.12 - 0.3 * u) + 0.02); }
// The rain fly: how high its ridge is, how steeply it falls, and how far out its edge is, cut in a curve to the corner.
const float FLY = 1.78, PEAK = 0.45;
float flyOut(float x) { float v = (x - 0.4) / (SPAN - 0.8); return 1.2 * pow(max(0.0, 1.0 - abs(v - PEAK) / (v < PEAK ? PEAK : 1.0 - PEAK)), 1.35); }
// How far it is from a place to the nearest thing, and what that is.
vec2 camp(vec3 p) {
  vec3 f = p - FIRE, q;
  vec2 r = vec2(100.0, 0.0);
  float d;
  // Far from a group of things it is enough to know how far off the group is.
  // Nothing by the fire is higher than the chair's back.
  float by = max(length(vec2(f.x - 0.2, f.z)) - 2.6, f.y - 1.1);
  // The ring: nine stones, no two alike.
  if (by > 0.2) r.x = by;
  else {
    // Of each thing it is first asked whether it can be nearer than what has been found: most cannot.
    if (length(f - vec3(0.0, 0.2, 0.0)) - 0.9 < r.x) {
    float t = atan(f.z, f.x) / 6.28319 * 9.0, i = floor(t), h = hash(vec2(i, 3.0)), g = hash(vec2(i, 8.0)), b = (i + 0.5 + 0.1 * (h - 0.5)) / 9.0 * 6.28319;
    q = f - vec3(cos(b), 0.0, sin(b)) * (0.55 + 0.06 * g) - vec3(0.0, 0.07, 0.0);
    q.xz = turned(-b) * q.xz;
    vec3 s = vec3(0.12, 0.1 + 0.05 * h, 0.13 + 0.035 * g);
    d = (length(q / s) - 1.0) * 0.1;
    // Broken faces: each stone is cut flat on top and toward one side, no two the same way.
    d = max(d, max(dot(q, vec3(h - 0.5, 0.9, g - 0.5)) - 0.6 * s.y, dot(q, vec3(0.9 * cos(g * 9.0), 0.35, 0.9 * sin(g * 9.0))) - 0.085));
    if (d < r.x) r = vec2(d, 1.0);
    // The wood on the fire, leaned together, and one piece across.
    d = seg(f, vec3(-0.34, 0.05, -0.12), vec3(0.1, 0.42, 0.04));
    d = min(d, seg(f, vec3(0.32, 0.05, -0.16), vec3(-0.08, 0.46, 0.02)));
    d = min(d, seg(f, vec3(0.12, 0.05, 0.34), vec3(-0.02, 0.44, -0.06))) - 0.045;
    if (d < r.x) r = vec2(d, 2.0);
    }
    // A kettle that keeps warm on a flat stone by it.
    q = f - vec3(0.78, 0.0, -0.42);
    if (length(q - vec3(0.0, 0.12, 0.0)) - 0.36 < r.x) {
    d = (length((q - vec3(0.0, 0.03, 0.0)) / vec3(0.2, 0.06, 0.17)) - 1.0) * 0.06;
    if (d < r.x) r = vec2(d, 1.0);
    // Squat, with a lid and its knob, a spout, and a bail over the top.
    q.y -= 0.17;
    d = max((length(q * vec3(1.0, 1.4, 1.0)) - 0.145) * 0.72, -q.y - 0.08);
    d = min(d, max(length(q.xz) - 0.07, abs(q.y - 0.105) - 0.012));
    d = min(d, seg(q, vec3(-0.11, -0.03, 0.0), vec3(-0.235, 0.095, 0.0)) - 0.022);
    d = min(d, length(q - vec3(0.0, 0.135, 0.0)) - 0.025);
    d = min(d, max(length(vec2(length(q.xy - vec2(0.0, 0.07)) - 0.14, q.z)) - max(0.009, fine), 0.06 - q.y));
    if (d < r.x) r = vec2(d, 6.0);
    }
    // Split wood, ready to burn.
    q = f - vec3(-0.95, 0.0, -0.85);
    if (length(q - vec3(0.0, 0.12, 0.0)) - 0.65 < r.x) {
    d = woodpile(q).x;
    if (d < r.x) r = vec2(d, 11.0);
    }
    // A log to sit on, sawn off square.
    q = onLog(p);
    if (length(q) - 0.95 < r.x) {
    vec2 e = vec2(length(q.yz) - 0.2 - 0.012 * sin(q.x * 9.0 + 2.0), abs(q.x) - 0.82);
    d = min(max(e.x, e.y), 0.0) + length(max(e, 0.0)) - 0.01;
    if (d < r.x) r = vec2(d, 3.0);
    }
    // A low chair of canvas on a wooden frame, turned to the fire.
    q = f - vec3(1.85, 0.0, 0.35);
    q.xz = CHAIR_TURN * q.xz;
    if (length(q - vec3(0.1, 0.5, 0.0)) - 0.8 < r.x) {
    vec3 m = vec3(q.xy, abs(q.z));
    d = min(seg(m, vec3(-0.3, 0.0, 0.29), vec3(0.3, 0.5, 0.29)), seg(m, vec3(0.34, 0.0, 0.29), vec3(-0.28, 0.5, 0.29)));
    d = min(d, seg(m, vec3(0.12, 0.3, 0.27), vec3(0.42, 1.0, 0.27)) );
    d = min(d, slab(m - vec3(0.0, 0.53, 0.29), vec3(0.33, 0.012, 0.035))) - 0.017;
    if (d < r.x) r = vec2(d, 4.0);
    // The canvas hangs in it: a seat, and a back that leans.
    vec2 c1 = q.xy - vec2(-0.27, 0.42), c2 = vec2(0.46, -0.1), c3 = q.xy - vec2(0.19, 0.32), c4 = vec2(0.22, 0.64);
    float t1 = clamp(dot(c1, c2) / dot(c2, c2), 0.0, 1.0), t2 = clamp(dot(c3, c4) / dot(c4, c4), 0.0, 1.0), slack = max(1.0 - q.z * q.z * 14.0, 0.0);
    // It sags most in the middle, where one has sat.
    d = min(length(c1 - c2 * t1 + vec2(0.0, 0.28 * t1 * (1.0 - t1) * slack)), length(c3 - c4 * t2 - vec2(0.2 * t2 * (1.0 - t2) * slack, 0.0)));
    d = max(d - 0.018, abs(q.z) - 0.26) * 0.85;
    if (d < r.x) r = vec2(d, 5.0);
    }
  }
  // The hammock, gathered at both ends, with its webbing, its ropes and its fly.
  q = inHammock(p);
  by = max(max(abs(q.z) - 2.1, p.y - FLY - 0.15), abs(p.x - PINE_A.x - 0.5 * SPAN) - 0.5 * SPAN - 0.9);
  // Its lines throw no shadow, and nothing else of it hangs this low, so the light along the ground goes under it.
  if (gone > 1.0) by = max(by, 0.5 - p.y);
  if (by > 0.2) r.x = min(r.x, by);
  else {
    float u = along(q.x), arch = max(sin(3.1416 * u), 0.0), w = 0.04 + 0.36 * sqrt(arch);
    vec2 lip = cloth(u);
    float tall = max(lip.x - lip.y, 0.03);
    d = (length(vec2(q.z / w, (q.y - lip.x) / tall)) - 1.0) * min(w, tall) * 0.7;
    d = max(max(d, q.y - lip.x), max(END - q.x, q.x - SPAN + END));
    if (d < r.x) r = vec2(d, 7.0);
    // Everything about it is the same at both ends.
    vec3 m = p - PINE_A;
    m.x = min(m.x, SPAN - m.x);
    d = min(seg(m, vec3(0.1, 1.9, -0.1), vec3(END, LINE, 0.0)), seg(m, vec3(END, LINE, 0.0), vec3(SPAN * 0.5, LINE, 0.0)));
    d = min(d, seg(m, vec3(0.1, 1.93, -0.1), vec3(0.42, FLY, 0.0)));
    // From the fly's corners a line goes out to a peg.
    vec3 o = vec3(p.x - PINE_A.x, p.y, abs(p.z - PINE_A.z));
    vec3 corner = vec3(0.4 + (SPAN - 0.8) * PEAK, FLY - 0.48, 1.2);
    d = min(d, seg(o, corner, vec3(corner.x - 1.15, 0.0, 2.1))) - max(0.01, fine) + gone;
    if (d < r.x) r = vec2(d, 8.0);
    // Webbing round each pine.
    d = max(length(m.xz) - 0.175, abs(m.y - 1.9) - 0.045);
    if (d < r.x) r = vec2(d, 12.0);
    // The fly shivers in a gust.
    float out_ = flyOut(o.x), edge_ = o.z - out_;
    d = abs((o.y - FLY + 0.03 * uFall.z * sin(inTime(6.0) + o.x * 5.0) * o.z) * 0.928 + o.z * 0.371 + 0.06 * clamp(out_, 0.0, 1.0) * sin(3.1416 * clamp(o.z / max(out_, 0.1), 0.0, 1.0))) - 0.012;
    d = max(max(d, edge_ * 0.6), max(0.4 - o.x, o.x - SPAN + 0.4));
    if (d < r.x) r = vec2(d, 9.0);
  }
  // A boulder that the ice left.
  q = p - FIRE - vec3(-3.35, 0.12, -0.35);
  if (length(q) - 1.05 > r.x) return r;
  d = (length(q / vec3(0.8, 0.62, 0.6)) - 1.0) * 0.55 + 0.07 * sin(q.x * 5.0 + 1.0) * sin(q.y * 6.0 + q.z * 4.0);
  // Split by the frost along a few flat faces.
  float cut = max(max(dot(q, vec3(0.62, 0.3, -0.72)) - 0.63, dot(q, vec3(-0.25, 0.93, -0.27)) - 0.5), dot(q, vec3(-0.7, 0.2, -0.685)) - 0.65), soft_ = max(0.1 - abs(d - cut), 0.0);
  d = max(d, cut) + soft_ * soft_ * 2.5;
  if (d < r.x) r = vec2(d, 10.0);
  return r;
}
// The way from a place to the fire: what stands in it throws a shadow, soft since a flame is wide. How open it is so far, how far along it one
// has come, and which way and how far it is.
float open_ = 1.0, t = 0.03, far_ = 1.0;
vec3 toLamp = vec3(0.0, 1.0, 0.0);
// Takes a step on, where the nearest thing is that far from the place one has come to. True when there is no more to find.
bool shaded(vec3 q, float d) {
  d = min(d, min(length(q.xz - PINE_A.xz), length(q.xz - PINE_B.xz)) - 0.15);
  open_ = min(open_, 0.5 + 0.5 * d / (0.17 * t / far_ + 0.012));
  t += clamp(d, 0.14, 1.5);
  // The ring and the wood are too near the flames to be in their way.
  return open_ < 0.02 || t > far_ - 0.62;
}
float bright(vec4 c) { return dot(c.rgb, vec3(0.33)); }
void main() {
  oColour = vec4(0.0);
  // Where no pines grow there is nothing to hang a hammock from.
  if (uLand.y * (1.0 - uLand.w) < 0.5) return;
  float X = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND;
  if (X < -0.35 || X > 1.25) return;
  // Open sky with nothing of the camp in front of it is known at once, before any light is worked out.
  bool near_camp = X > 0.18 && X < 0.72 && vAt.y > 0.2 && vAt.y < SHORE + 0.018;
  vec4 home_ = textureLod(uHome, HERE(vAt), 0.0), fore_ = textureLod(uFront, HERE(vAt), 0.0);
  if (!near_camp && fore_.a < 0.02 && (vAt.y >= SHORE - 0.004 || home_.a < 0.02)) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  vec3 flame = hearth();
  // Followed from the eye: it goes to the same places as the ground and the trees are drawn at.
  vec3 eye = vec3(uHead.x * 0.374, 1.7 * (1.0 + uHead.y * HEAD_UP), 0.0), way = vec3(X, vAt.y - SHORE, 1.0176);
  float px = uPixel;
  // The flame leans and jumps, and so does where its light comes from: the shadows are never still.
  vec3 lamp = FIRE + vec3(0.14 * (noise(vec2(steadily(420.0), 5.0)) - 0.5) + 0.12 * uFall.w * uFall.z, 0.56 + 0.12 * (noise(vec2(steadily(530.0), 9.0)) - 0.5), 0.1 * (noise(vec2(steadily(360.0), 14.0)) - 0.5));

  vec3 at;
  float close_ = 1.0;
  //<things
  // How far along the way there is something of the camp, and what it comes nearest to on the way.
  float s = 11.6 / way.z, end = 18.9 / way.z, near_ = 9.0, sNear = 0.0, kind = 0.0;
  if (way.y < 0.0) end = min(end, eye.y / -way.y);
  // What it only just goes past covers a part of the pixel.
  float cover = 0.0;
  vec3 slope_ = vec3(0.0);
  // Once that is found, which way its surface faces is asked for by four places close round it, and then what stands between it and the fire is
  // looked for. The same loop does all three: camp() is long, and is written out anew for each place in the program that asks for it.
  // tap: -1 on the way there, 0 to 3 round it, and from 4 on the steps toward the fire.
  int tap = -1;
  if (near_camp) for (int i = 0; i < 98; i++) {
    vec3 e = 0.5773 * (2.0 * vec3(float(((tap + 3) >> 1) & 1), float((tap >> 1) & 1), float(tap & 1)) - 1.0);
    fine = tap > 3 ? 0.012 : 0.55 * px * (tap < 0 ? s : sNear);
    vec3 q = tap > 3 ? at + slope_ * 0.03 + toLamp * t : tap < 0 ? eye + way * s : at + e * 0.012;
    vec2 r = camp(q);
    if (tap > 3) {
      if (shaded(q, r.x) || ++tap > 21) break;
      continue;
    }
    if (tap >= 0) {
      slope_ += e * r.x;
      if (++tap < 4) continue;
      slope_ = normalize(slope_);
      toLamp = lamp - at;
      far_ = length(toLamp);
      toLamp /= far_;
      gone = 9.0;
      // A shadow is only looked for where the light is strong enough for one to be seen.
      if (flame.r * reach(far_) <= 0.2) break;
      continue;
    }
    float off = r.x / (px * s);
    if (off < near_) { near_ = off; sNear = s; kind = r.y; }
    s += max(r.x * 0.94, px * s * 0.5);
    if (off >= 0.3 && s <= end && i < 75) continue;
    cover = off < 0.3 ? 1.0 : clamp(1.0 - near_, 0.0, 1.0);
    if (cover <= 0.02) break;
    at = eye + way * sNear;
    tap = 0;
  }
  bool thing = cover > 0.02;
  //things>

  // What the fire's light falls on: something of the camp, the ground, or the trees round it.
  // What each is in itself, from how it looks in the light of the hour, whatever colour that has.
  vec3 hues = amb + key * 0.3; hues = mix(vec3(dot(hues, vec3(0.33))), hues, 0.85) + 0.012;
  vec3 n = vec3(0.0, 1.0, 0.0), stuff = vec3(0.0), glow = vec3(0.0);
  float wrap = 0.12, sheen = 0.0, onTree = 0.0, rim = 0.0, through = 0.0;
  //<things
  if (thing) n = slope_;
  else
  //things>
  if (vAt.y < SHORE - 0.004 && fore_.a < 0.5) {
    if (home_.a < 0.02) return;
    at = eye + way * (eye.y / -way.y);
  } else {
    if (fore_.a < 0.02) return;
    onTree = 1.0;
    // The two pines are by the fire, and the wood stands behind them.
    at = eye + way * ((PINE_A.z + 0.9) / way.z);
  }
  toLamp = lamp - at;
  far_ = length(toLamp);
  toLamp /= far_;
  // Where next to none of its light comes there is no more to find out, and that is most of the picture.
  float strong = flame.r * reach(far_), seen = smoothstep(0.06, 0.13, strong) * smoothstep(-0.35, 0.1, X) * smoothstep(1.25, 0.95, X);
  //<things
  if (thing) seen = 1.0;
  //things>
  if (seen < 0.004) return;
  float rough = noise(at.xz * 9.0), rougher = noise(at.xz * 26.0 + 5.0);
  //<things
  if (thing) {
    float grain = 0.5, coarse = noise(at.xy * vec2(9.0, 8.0) + at.z * 7.0);
    if (kind < 1.5) {
      stuff = mix(vec3(0.3, 0.27, 0.25), vec3(0.42, 0.4, 0.38), coarse) * (0.7 + 0.5 * grain);
      n = normalize(n + (vec3(grain, coarse, noise(at.zy * 33.0)) - 0.5) * 0.7);
      // Soot on the side the fire is.
      stuff *= 0.55 + 0.45 * smoothstep(0.4, 0.62, length(at.xz - FIRE.xz));
      // No two stones of one rock, speckled, and pale where the edges are worn.
      vec3 f = at - FIRE;
      float which = hash(vec2(floor(atan(f.z, f.x) / 6.28319 * 9.0), 21.0));
      stuff *= mix(vec3(0.75, 0.74, 0.78), vec3(1.35, 1.25, 1.12), which) * (1.0 + 0.25 * smoothstep(0.62, 0.8, noise(at.xy * 70.0 + at.z * 50.0)));
      wrap = 0.3; rim = 0.7;
    } else if (kind < 2.5) {
      // Charred, with embers in the cracks, brightest where the wood burns.
      vec3 f = at - FIRE;
      float crack = smoothstep(0.42, 0.7, noise(vec2(f.x * 26.0 + f.z * 19.0, f.y * 34.0 - steadily(9.0))));
      stuff = vec3(0.075, 0.06, 0.055) * (0.6 + 0.8 * grain);
      glow = vec3(1.0, 0.27, 0.035) * (0.15 + 1.25 * crack) * bell(length(f - vec3(0.0, 0.2, 0.0)) / 0.36) * (0.65 + 0.6 * noise(vec2(f.x * 7.0, steadily(130.0)))) * (1.0 - 0.45 * day);
      wrap = 0.5;
    } else if (kind < 3.5) {
      vec3 q = onLog(at);
      // Bark round it, with furrows along, and rings on the sawn ends.
      float ends = smoothstep(0.8, 0.822, abs(q.x)), rings = 0.5 + 0.5 * sin(length(q.yz * vec2(1.0, 1.12)) * 120.0 + 2.0 * coarse);
      float furrow = noise(vec2(q.x * 5.0, atan(q.y, q.z) * 9.0));
      stuff = mix(vec3(0.25, 0.18, 0.13) * (0.4 + 0.9 * furrow), vec3(0.62, 0.44, 0.26) * (0.62 + 0.38 * rings), ends);
      n = normalize(n + (vec3(0.0, furrow, 1.0 - furrow) - vec3(0.0, 0.5, 0.5)) * (1.0 - ends) * 1.1);
      stuff = mix(stuff, vec3(0.13, 0.2, 0.06) * (0.6 + 0.8 * grain), (1.0 - ends) * smoothstep(0.55, 0.85, n.y * 0.5 + coarse * 0.7) * 0.7);
      // On the sawn end: a ring of bark, a dark heart, and a crack from it.
      float away = length(q.yz);
      stuff = mix(stuff, vec3(0.1, 0.065, 0.045), ends * max(smoothstep(0.165, 0.182, away), max(1.0 - smoothstep(0.015, 0.04, away), 0.8 * (1.0 - smoothstep(0.004, 0.016, abs(q.z - 0.35 * q.y))) * step(q.y, 0.0))));
      glow = stuff * flame * reach(length(lamp - at)) * ends * 0.3;
      rim = 0.7 * (1.0 - ends);
    } else if (kind < 4.5) { stuff = vec3(0.46, 0.29, 0.15) * (0.7 + 0.5 * coarse); sheen = 0.15;
    } else if (kind < 5.5) {
      vec3 q = at - FIRE - vec3(1.85, 0.0, 0.35);
      q.xz = CHAIR_TURN * q.xz;
      // Darker in the hollow of the sag, with a stitched band by each side.
      stuff = vec3(0.5, 0.15, 0.07) * (0.82 + 0.3 * grain) * (0.78 + 3.2 * q.z * q.z) * (1.0 + 0.35 * smoothstep(0.02, 0.008, abs(abs(q.z) - 0.21))); wrap = 0.45; rim = 0.5;
    } else if (kind < 6.5) {
      // Steel, blackened underneath by the fire.
      stuff = vec3(0.24, 0.25, 0.27) * (0.3 + 0.7 * smoothstep(0.1, 0.19, at.y)); sheen = 2.2; rim = 3.0;
    } else if (kind < 7.5) {
      // Olive cloth, in folds that run to where it is gathered. One looks a little down into it, where it is in its own shade.
      vec3 q = inHammock(at);
      float u = along(q.x), full = sin(3.1416 * u);
      vec2 lip = cloth(u);
      float v = (q.y - lip.y) / max(lip.x - lip.y, 0.03), fold = sin(v * 21.0 + 2.0 * sin(q.x * 5.0)) * (1.0 - smoothstep(0.35, 0.9, full)) + 0.5 * sin(v * 9.0 + q.x * 2.3);
      // The cloth is drawn into long folds that sag from end to end, deepest near the gathers, where it is also creased across.
      float phase = v * 17.0 + 1.6 * sin(q.x * 3.1) + 0.8 * sin(q.x * 7.3 + v * 4.0), deep = 0.3 + 0.55 * (1.0 - smoothstep(0.3, 0.95, full));
      n = normalize(n + vec3(0.0, cos(phase) * deep, 0.0) + vec3(0.25 * cos(q.x * 9.0 + v * 7.0) * (1.0 - full), 0.0, 0.0));
      stuff = vec3(0.3, 0.29, 0.15) * (0.93 + 0.12 * grain) * (1.0 + 0.07 * fold + 0.16 * sin(phase) * deep) * (1.0 - 0.6 * smoothstep(0.75, 0.95, n.y));
      // A hem along its edge, and dark cord where it is gathered.
      stuff = mix(stuff, vec3(0.05), max(0.55 * smoothstep(0.86, 0.9, v) * step(0.3, full), 1.0 - smoothstep(0.08, 0.2, full)));
      // The rolled edge above the hem catches the light.
      stuff *= 1.0 + 0.9 * smoothstep(0.045, 0.012, abs(v - 0.945)) * step(0.3, full);
      wrap = 0.5; rim = 0.9;
    } else if (kind < 8.5) { stuff = vec3(0.16, 0.15, 0.12); wrap = 0.6;
    } else if (kind < 9.5) {
      // The fly, of thin green cloth with a seam along its ridge and a hem: a little light comes through it.
      vec3 q = at - PINE_A;
      float hem = smoothstep(0.05, 0.03, flyOut(q.x) - abs(q.z)), seam = smoothstep(0.05, 0.03, abs(q.z));
      stuff = vec3(0.3, 0.33, 0.19) * (0.9 + 0.2 * noise(vec2(q.x * 2.2 + q.z * 3.0, q.z * 1.5 + 4.0))) * (1.0 - 0.28 * max(hem, seam));
      // Creases run from the corner that the line pulls at, and the thin cloth lets the fire through.
      vec2 from = vec2(q.x - 0.4 - (SPAN - 0.8) * PEAK, abs(q.z) - 1.2);
      float spread = atan(from.x, -from.y), crease = sin(spread * 13.0 + 1.5 * sin(spread * 5.0)) * (1.0 - smoothstep(0.3, 1.5, length(from)));
      n = normalize(n + vec3(0.45 * crease, 0.0, 0.0));
      stuff *= 1.0 + 0.16 * crease;
      through = 1.0 - 0.6 * max(hem, seam);
      // The hem is a thin edge that the light catches.
      stuff *= 1.0 + 1.1 * smoothstep(0.022, 0.006, abs(flyOut(q.x) - abs(q.z) - 0.012));
      wrap = 0.8;
    } else if (kind < 10.5) {
      float lichen = smoothstep(0.55, 0.72, noise(at.xy * 14.0 + 3.0));
      n = normalize(n + (vec3(coarse, grain, noise(at.zy * 11.0)) - 0.5) * 0.5);
      stuff = mix(vec3(0.31, 0.28, 0.27), vec3(0.5, 0.5, 0.43), lichen) * (0.65 + 0.6 * grain);
      // A vein of quartz runs across it.
      stuff = mix(stuff, vec3(0.62, 0.58, 0.52), smoothstep(0.035, 0.008, abs(at.y - 0.27 - 0.22 * (at.x - FIRE.x + 3.35) + 0.07 * (coarse - 0.5))) * 0.7);
      stuff = mix(stuff, vec3(0.12, 0.2, 0.05) * (0.6 + 0.9 * grain), smoothstep(0.45, 0.85, n.y + (coarse - 0.5) * 0.8) * (1.0 - uYear.x));
      rim = 1.0;
    } else if (kind > 11.5) {
      // Woven webbing, in ribs.
      stuff = vec3(0.09, 0.085, 0.07) * (1.0 + 0.6 * sin(at.y * 180.0)); wrap = 0.3; rim = 2.0;
    } else {
      // Pale where it was split, with the grain along it, rings on the sawn ends, and dark bark on the round side.
      vec3 w = woodpile(at - FIRE - vec3(-0.95, 0.0, -0.85));
      float ends = smoothstep(0.212, 0.226, w.z), rings = 0.5 + 0.5 * sin(w.y * 150.0 + 2.0 * coarse);
      stuff = mix(vec3(0.66, 0.46, 0.25) * (0.7 + 0.45 * noise(vec2(w.z * 6.0, w.y * 70.0))), vec3(0.15, 0.1, 0.07) * (0.6 + 0.9 * grain), smoothstep(0.132, 0.142, w.y));
      stuff = mix(stuff, vec3(0.72, 0.52, 0.3) * (0.55 + 0.45 * rings), ends * step(w.y, 0.136));
      glow = stuff * flame * reach(length(lamp - at)) * mix(0.1, 0.34, ends * step(w.y, 0.136));
      rim = 0.6;
    }
    // Snow lies on what is level, but not close by the fire.
    float lies = uYear.x * smoothstep(0.35, 0.7, n.y + 0.25 * (coarse - 0.5)) * smoothstep(0.8, 1.3, length(at.xz - FIRE.xz)) * (kind > 3.5 && kind < 6.5 || kind > 6.5 && kind < 8.5 ? 0.0 : 1.0);
    // On the fly it has slid off the steep part and lies along the ridge.
    if (kind > 8.5 && kind < 9.5) lies = uYear.x * step(0.0, n.y) * (1.0 - smoothstep(0.2, 0.5, abs(at.z - PINE_A.z) + 0.3 * coarse));
    stuff = mix(stuff, vec3(0.88, 0.9, 0.94), lies);
    glow *= 1.0 - lies * 0.8;
  }
  //things>
  //<light
  if (onTree < 0.5) {
    // The fire's light rakes over the ground and finds every bump in it.
    float bumps = 1.0 - smoothstep(0.02, 0.09, px * at.z), h2 = noise(at.xz * 9.0 + toLamp.xz * 0.22);
    wrap = 0.3;
    // Here and there a pebble lies on it, light on the side toward the fire and dark behind.
    vec2 peb = at.xz * 3.4, id = floor(peb), o = fract(peb) - 0.5 - 0.5 * (vec2(hash(id), hash(id + 7.0)) - 0.5);
    float big = 0.05 + 0.13 * hash(id + 3.0), stone = (1.0 - smoothstep(big * 0.75, big, length(o))) * step(0.55, hash(id + 11.0)) * bumps * (1.0 - uYear.x);
    n = normalize(vec3(0.0, 1.0, 0.0) + vec3(toLamp.x, 0.0, toLamp.z) * ((rough - h2) * 0.5) * bumps * (1.0 - 0.55 * uYear.x) + vec3(o.x, 0.0, o.y) / big * 1.3 * stone);
    stuff = min(home_.rgb / max(home_.a, 0.05) / hues, vec3(0.9));
    // Trodden bare earth, needles and ash round the fire, and embers in the ring.
    float by = length(at.xz - FIRE.xz + (rough - 0.5) * 0.5);
    stuff = mix(stuff, vec3(0.44, 0.4, 0.37) * (0.7 + 0.5 * rougher), stone * 0.85);
    stuff = mix(stuff, vec3(0.34, 0.23, 0.14) * 1.0, (1.0 - smoothstep(1.3, 2.5, by)) * (1.0 - 0.7 * uYear.x));
    stuff = mix(stuff, vec3(0.05, 0.045, 0.045), 1.0 - smoothstep(0.45, 0.62, by));
    glow = vec3(1.0, 0.24, 0.03) * (1.0 - smoothstep(0.2, 0.5, length(at.xz - FIRE.xz))) * (0.25 + 1.5 * smoothstep(0.4, 0.75, noise(at.xz * 24.0 + steadily(20.0)))) * (1.0 - 0.45 * day);
  }
  //light>

  //<light
  gone = 9.0;
  // A shadow is only looked for where the light is strong enough for one to be seen, and not up in the trees.
  if (strong > (onTree > 0.5 ? 9.0 : 0.2)) for (int i = 0; i < 18; i++) {
    vec3 q = at + n * 0.03 + toLamp * t;
    fine = 0.012;
    float d = camp(q).x;
    if (i == 0) close_ = clamp(d / 0.32, 0.0, 1.0);
    if (shaded(q, d)) break;
  }
  //light>
  open_ = smoothstep(0.0, 1.0, max(open_, 0.0));
  if (far_ < 0.66) open_ = 1.0;
  open_ = mix(1.0, open_, smoothstep(0.2, 0.4, strong));

  float facing = clamp((dot(n, toLamp) + wrap) / (1.0 + wrap), 0.0, 1.0);
  //<things
  if (thing) facing = 0.05 + 0.95 * mix(facing, band(facing, 3.0), 0.25);
  //things>
  vec4 c = vec4(0.0);
  //<things
  if (thing) {
    float side = 0.5 + 0.5 * n.y, sunny = max(dot(n, normalize(vec3(sideOf((sun.x - vAt.x) * uWide), max(sin(radians(a)), 0.0), 0.7))), 0.0);
    vec3 eyeward = normalize(eye - at), shine = pow(max(dot(reflect(-toLamp, n), eyeward), 0.0), 18.0) * sheen * flame;
    vec3 ink = stuff * (amb * (0.35 + 0.65 * side) * (0.55 + 0.45 * smoothstep(0.0, 0.5, at.y)) + key * (0.1 + 0.6 * sunny))
      + soft(stuff * flame * vec3(1.0, 1.05, 1.15) * reach(far_) * facing * open_ * 1.25 + shine * open_ + glow);
    // The fire behind a thing edges it with light, and comes through what is thin.
    float edge = 1.0 - max(dot(n, eyeward), 0.0);
    ink += soft(stuff * flame * reach(far_) * (rim * edge * edge * clamp(dot(n, toLamp) + 0.55, 0.0, 1.0) * (0.3 + 0.7 * open_)
      + through * max(-dot(n, toLamp), 0.0) * 2.2 * vec3(1.15, 1.0, 0.5)));
    // The sky shines a little in what is polished.
    ink += min(sheen, 1.0) * 0.25 * low * pow(1.0 - max(dot(n, eyeward), 0.0), 3.0);
    c = vec4(ink * cover, cover);
  }
  //things>
  //<light
  if (onTree < 0.5) {
    // Only its light, to lay on the ground that is drawn there, and the dark close by what stands on it.
    float shade_ = 0.55 * (1.0 - close_) * smoothstep(2.4, 1.9, length(vec2(at.x - clamp(at.x, FIRE.x - 3.4, FIRE.x + 2.5), (at.z - FIRE.z - 1.0) * 0.6)));
    float pool = reach(far_) * 0.55;
    // Out from the trodden ground it falls on what grows there, in that one's own colours.
    stuff = mix(mix(vec3(0.33, 0.22, 0.13), min(home_.rgb / max(home_.a, 0.05) / hues, vec3(0.6)) * 1.25, smoothstep(2.0, 3.0, length(at.xz - FIRE.xz))), vec3(0.88, 0.9, 0.94), uYear.x);
    vec3 more = stuff * flame * pool * mix(facing, 1.0, 0.12) * (0.06 + 0.94 * open_) * (2.7 - 1.6 * uYear.x);
    c = vec4(soft(more + glow), shade_) * home_.a * (1.0 - fore_.a);
  } else {
    // How a tree takes the light is read from how it is drawn: what is lighter than the place next to
    // it toward the fire stands out from it, and so do the stem and the boughs from the sky.
    vec2 to = normalize(vec2((HEARTH_X - X), SHORE - HEARTH_DEEP * 0.7 - vAt.y)) * uDot;
    vec2 there = vec2(to.x / uWide, to.y);
    vec4 one_ = textureLod(uFront, HERE(vAt + there * 1.6), 0.0), two_ = textureLod(uFront, HERE(vAt + there * 5.0), 0.0);
    float mine = bright(fore_), relief = (mine - bright(one_)) / (mine + bright(one_) + 0.002) * 0.9 + (mine - bright(two_)) / (mine + bright(two_) + 0.002) * 0.8 + 0.35 * (1.0 - two_.a);
    // The pines' stems are round.
    vec2 stems = vec2(at.x - PINE_A.x, at.x - PINE_B.x) * (PINE_A.z / at.z);
    stems = vec2(eye.x + way.x * PINE_A.z / way.z) - vec2(PINE_A.x, PINE_B.x);
    float stem = abs(stems.x) < abs(stems.y) ? stems.x : stems.y, toward = sign(FIRE.x - (abs(stems.x) < abs(stems.y) ? PINE_A.x : PINE_B.x));
    float isStem = fore_.a * (1.0 - smoothstep(0.17, 0.2, abs(stem))) * (1.0 - smoothstep(3.2, 4.4, at.y)), curve = clamp(stem / 0.17, -1.0, 1.0);
    float takes = mix(clamp(0.42 + relief, 0.05, 1.15), clamp(0.25 + 0.55 * sqrt(1.0 - curve * curve) + 0.55 * curve * toward, 0.0, 1.2), isStem);
    vec3 own = min(fore_.rgb / max(fore_.a, 0.05) / hues, vec3(0.75));
    // What is far off is drawn with the evening's air in front of it, which is not the colour of its needles.
    float grey = 1.0 - smoothstep(0.25, 0.5, own.r - own.b) - smoothstep(0.2, 0.32, own.g);
    own = mix(own, dot(own, vec3(0.33)) * vec3(0.95, 1.35, 0.5), clamp(grey, 0.0, 1.0) * (1.0 - isStem) * step(own.r, own.g * 1.12));
    // A crown is seen from below, where the light comes from. High up and further back there is less of it.
    float deepIn = mix(0.7 * fore_.a, 1.0, isStem);
    c.rgb = soft(own * flame * takes * deepIn * reach(max(far_ - 0.8 * (1.0 - isStem), 1.0)) * (0.25 + 0.75 * open_) * 3.4);
  }
  // Far out to the sides, where this is no longer worked out, no light is left.
  c *= seen;
  //light>
  //<things
  // The net hangs from its line down to the edge of the hammock, and one sees through it. The fly is in front of its top.
  float s2 = PINE_A.z / way.z;
  if (!thing || sNear > s2 - 0.02) {
    vec3 q = eye + way * s2 - PINE_A;
    float u = along(q.x), e = px * s2;
    float on = smoothstep(-e, e, LINE - q.y) * smoothstep(-e, e, q.y - cloth(u).x) * step(0.001, u) * step(u, 0.999);
    // It hangs in soft pleats from its line, thicker where one looks through two folds of it, and the
    // threads on the crests catch the fire. It is edged by the cord it hangs from.
    float low_ = cloth(u).x, drop = (LINE - q.y) / max(LINE - low_, 0.02);
    float pleat = sin(q.x * 27.0 + 2.5 * sin(q.x * 6.3) + drop * 2.0 * sin(q.x * 2.0)), crest = smoothstep(0.55, 1.0, pleat);
    float weave = noise(vec2(q.x + q.y, q.x - q.y) * 60.0);
    // It is close enough that what stands behind it is only guessed at, or bits of trunks would seem to lie in the hammock.
    float thick = 0.93 + 0.03 * pleat;
    // Where it turns away at the ends and in the folds, the mesh shows as a pale haze.
    vec3 net = vec3(0.035) * (amb + key * 0.2) + amb * 0.05 * (1.0 + 2.0 * crest)
      + soft(vec3(0.11, 0.095, 0.075) * flame * reach(length(lamp - q - PINE_A)) * (0.45 + 0.25 * crest + 0.15 * weave));
    c = mix(c, vec4(net, 1.0), thick * on);
    cover = max(cover, on);
  }
  c *= mix(seen, 1.0, cover);
  //things>
  oColour = c;
}
`;
export const LIT = part(THERE, "light"), CAMP = part(THERE, "things");

/** The shore of the inlet by the camp, for `GROVE` to read and grow its plants over. Apart from them, or it would be one program that takes long to build. */
export const INLET = (ground: string) => `${PLACES}${ground}
// The shore of the inlet: banks that rise and dip, with the turf hanging over their edge, beaches in
// between, stones and sedge, trees that have fallen in, driftwood, reeds and water lilies.
vec3 glow_ = vec3(0.0);
vec3 both(vec3 stuff, float direct) { return lit(stuff, direct) + soft(stuff * glow_); }
// Trees that have fallen in, a pine from the west side, torn up with its roots, and far off a birch from the
// east, and driftwood by the near shore: from where to where each piece lies, and how thick it is at its ends.
const vec4 LIES[10] = vec4[10](
  vec4(-0.362, -0.071, -0.351, -0.044),
  vec4(-0.255, -0.0635, -0.24, -0.047),
  vec4(-0.225, -0.067, -0.233, -0.053),
  vec4(-0.2, -0.0705, -0.186, -0.061),
  vec4(-0.35, -0.058, -0.165, -0.075),
  vec4(0.2, -0.094, 0.19, -0.081),
  vec4(0.255, -0.086, 0.135, -0.1),
  vec4(0.03, -0.172, 0.14, -0.163),
  vec4(0.07, -0.169, 0.083, -0.156),
  vec4(-0.19, -0.155, -0.12, -0.163));
const vec2 THICK[10] = vec2[10](vec2(0.0075, 0.0055), vec2(0.0017, 0.0007), vec2(0.0014, 0.0006), vec2(0.0012, 0.0005), vec2(0.0072, 0.0026), vec2(0.001, 0.0005), vec2(0.0031, 0.0013), vec2(0.0046, 0.003), vec2(0.0013, 0.0006), vec2(0.0022, 0.0012));
// What colour each is, and whether it lies in the water.
const vec4 BARK[10] = vec4[10](
  vec4(0.13, 0.09, 0.06, 0.0),
  vec4(0.36, 0.33, 0.29, 0.0),
  vec4(0.36, 0.33, 0.29, 0.0),
  vec4(0.36, 0.33, 0.29, 0.0),
  vec4(0.3, 0.2, 0.13, 1.0),
  vec4(0.36, 0.33, 0.29, 0.0),
  vec4(0.62, 0.6, 0.55, 1.0),
  vec4(0.36, 0.33, 0.29, 1.0),
  vec4(0.36, 0.33, 0.29, 0.0),
  vec4(0.288, 0.264, 0.232, 1.0));
// None grew quite straight: how far it is bent up there, for its length. Only sticks are straight.
float bend(float t, float r) { return (0.035 * sin(t * 3.1 + r * 900.0) + 0.012 * sin(t * 9.0)) * step(0.002, r); }
// A trunk or a stick from a to b, that thick at its ends, lying in the water with its mirror image under it, but for the end that is on land.
void trunk(inout vec4 c, vec2 p, vec2 a_, vec2 b_, vec2 r_, vec3 bark, float wet) {
  vec2 d = b_ - a_, o = p - a_;
  float t = clamp(dot(o, d) / dot(d, d), 0.0, 1.0), r = mix(r_.x, r_.y, t);
  o -= d * t;
  o.y -= bend(t, r_.x) * length(d);
  if (abs(o.x) > 3.0 * r + 0.004 || abs(o.y) > 5.0 * r + 0.002) return;
  r *= 0.72 + 0.5 * one(t * 13.0 + r_.x * 3000.0);
  // The image begins at the water's edge on it, is darker and a little drawn out, and the ripples shake it.
  float shake = 0.35 * r * sin(o.y / r * 5.0 + p.x * 260.0 + inTime(1.3));
  lay(c, both(bark * 0.3, 0.2), 0.85 * wet * smoothstep(0.24, 0.3, t) * (1.0 - 0.75 * uLand.x) * under(length(vec2(o.x, (o.y + 0.9 * r + shake) * 0.8)) - r));
  // What is under the water is not seen.
  float v = o.y / r, on = under(length(o) - r) * mix(1.0, under(-o.y - 0.45 * r), wet);
  vec3 stuff = bark * (0.4 + 0.5 * crisp(v + 0.45) + 0.45 * crisp(v)) * (0.8 + 0.4 * crisp(noise(vec2(t * length(d) / r * 0.7, v * 2.0 + r_.x * 2000.0))));
  lay(c, both(mix(stuff, vec3(0.88, 0.9, 0.94), uYear.x * crisp(v + 0.3)), 0.35), on);
}
void shoreside(inout vec4 c, float X0, vec3 flame, float gust, float toSun, float lowSun) {
  float inl = (SHORE - vAt.y) / (1.0 + uHead.y * HEAD_UP);
  if (inl < 0.002) return;
  float X = X0 + asideOf(inl), u = abs(X) / ROUND, side = step(0.0, X);
  // The trunk or stick nearest this pixel: from where to where, how thick, its colour, and how far off it is.
  // It is drawn in one place, further down, for all of the shores: drawing a trunk in two places took much longer to build.
  vec2 p = vec2(X, -inl), thick = vec2(0.0012, 0.0006);
  vec4 lies, bark = vec4(0.36, 0.33, 0.29, 0.0);
  float least = 9.0, dry = max(max(uYear.y, uYear.z), uYear.x);
  bool inlet_ = u <= 0.12;
  if (!inlet_) {
    // Out along the lake a pine lies in the water on either side, from the shore and outward.
    float at = 0.93 - 0.17 * side, d_ = SHORE - groundAt(at / ROUND, at * (side * 2.0 - 1.0)), m_ = d_ / 1.7;
    lies = vec4(at - 0.5 * m_, -d_ - 0.25 * m_, at + 2.0 * m_, -d_ + 0.18 * m_);
    p.x = abs(X); thick = vec2(0.11, 0.045) * m_; bark = vec4(0.3, 0.21, 0.14, 1.0);
    glow_ = vec3(0.0); least = 0.0;
  } else if (inl <= 0.21) {
  // m is a metre there, in the picture.
  float wIn = shoreAt(X, inl), m = (inl + 0.012) / 1.7, open_ = 1.0 - uLand.x;
  vec3 shade_ = mix(white, top * 1.15, 0.55);
  glow_ = flame * reach(length(vec2(X * 1.7, 1.73) / (inl + 0.004) - FIRE.xz)) * 0.55;
  vec2 g = vec2(X, inl) / m;
  // How high over the water one sees the bank, in metres, and how high it is.
  float over_ = (u - wIn) / 0.42 / m, foot_ = log2(max(inl + over_ * m, 0.0) + 0.012) * 2.7 + side * 5.0, far_side = 1.0 - smoothstep(0.075, 0.095, inl);
  float rag = noise(g * vec2(3.0, 5.0)), rise = (1.35 - 0.7 * side) * smoothstep(0.25, 0.7, one(foot_ + 1.0)), lip = rise * (0.8 + 0.5 * rag);
  if (over_ > -0.3 && over_ < 1.9 && wIn > 1e-4) {
    float on = under(-over_ * m) * far_side;
    // A low place is a beach of gravel and sand, wet at the water.
    float gravel = crisp(noise(g * 7.0));
    lay(c, both(mix(vec3(0.3, 0.25, 0.18), vec3(0.46, 0.4, 0.31), gravel) * (0.55 + 0.45 * crisp(over_ * 6.0)), 0.35), on * under((over_ - 0.4 + 0.5 * rag) * m) * (1.0 - uYear.x) * (1.0 - smoothstep(0.1, 0.3, rise)));
    // A high one is cut away under: dark earth with roots and stones in it, and the turf hangs over.
    if (rise > 0.1) {
      float roots = crisp(1.25 - 4.0 * abs(noise(vec2(g.x * 2.2 + over_ * 1.5, over_ * 2.0)) - 0.5) - 0.4 * over_);
      vec3 earth = mix(vec3(0.09, 0.065, 0.045), vec3(0.3, 0.2, 0.12), 0.7 * crisp(rag + 0.05)) + vec3(0.1, 0.075, 0.05) * roots * 0.5;
      float turf = crisp((over_ - lip + 0.2 + 0.25 * noise(g * vec2(9.0, 1.5))) * 5.0);
      earth = mix(earth * (0.45 + 0.55 * crisp(over_ * 4.0)), mix(mix(vec3(0.15, 0.26, 0.07), vec3(0.36, 0.29, 0.13), dry), vec3(0.88, 0.9, 0.94), uYear.x), turf);
      lay(c, both(earth, 0.25 + 0.4 * turf), on * under((over_ - lip) * m) * (1.0 - 0.55 * uYear.x));
    }
  }
  float off_ = (wIn - u) * ROUND / m;
  // Water lilies float in the shallows in summer, in patches, a few of them in flower.
  if (open_ > 0.5 && dry < 0.5 && inl > 0.03 && off_ > 0.15 && off_ < 1.3 + 0.8 * smoothstep(0.08, 0.05, inl)) {
    vec2 w = vec2(X * 1.7, 1.73) / (inl + 0.012) * vec2(1.7, 1.1), id = floor(w);
    float h = hash(id + 3.0), there = noise(id * 0.23 + 5.0);
    vec2 o = fract(w) - 0.5 - 0.3 * (vec2(h, fract(h * 17.0)) - 0.5);
    float r = length(o), pad = 0.24 + 0.14 * fract(h * 7.0), notch = step(0.25, abs(atan(o.y, o.x) - 6.0 * h + 3.0));
    if (there > 0.5) {
      lay(c, both(mix(vec3(0.09, 0.19, 0.06), vec3(0.19, 0.31, 0.1), crisp(0.5 + o.x * 2.0)), 0.45), (1.0 - smoothstep(pad - 0.05, pad, r)) * notch * step(0.35, h));
      if (h > 0.86) lay(c, both(vec3(0.85, 0.83, 0.75), 0.6), 1.0 - smoothstep(0.1, 0.14, length(o * vec2(1.0, 0.7))));
    }
  }
    float line_ = floor(log2(inl + 0.012) * 7.0);
    for (int k = -1; k < 3; k++) {
      float i = line_ + float(k), h = hash(vec2(i, 221.0 + side)), g2 = hash(vec2(i, 231.0 + side)), d_ = exp2((i + 0.2 + 0.6 * h) / 7.0) - 0.012;
      if (d_ < 0.003 || d_ > 0.18) continue;
      float size_ = (min(d_, 0.075) + 0.012) * (0.09 + 0.16 * g2 * g2), at = (side * 2.0 - 1.0) * inletAt(d_, side) * ROUND;
      vec2 k2 = vec2(X - at, d_ - inl) / size_;
      if (abs(k2.x) > 3.0 || k2.y < -1.0 || k2.y > 4.0) continue;
      if (fract(h * 17.0) < 0.5) {
        k2.x /= 0.95 + 0.6 * h; k2.y = (k2.y - 0.25) * (k2.y < 0.25 ? 1.8 : 1.0);
        float d = length(k2 + vec2(0.3 * (g2 - 0.5) * k2.y, 0.0)) - 1.0;
        vec3 st = both(vec3(0.33, 0.3, 0.29), 0.2 + 0.55 * crisp(0.5 + 0.6 * k2.y) * smoothstep(4.0, 40.0, a) + 0.7 * lowSun * crisp(0.5 + 0.5 * k2.x * toSun)) * (0.4 + 0.75 * crisp(k2.y * 0.8 + 0.55)) * (0.75 + 0.5 * noise(k2 * 2.3 + h * 40.0));
        // Where it stands in the water it is wet and dark, and in ice only in shade.
        st = mix(shade_ * 0.6, st, mix(1.0, crisp((k2.y + 0.45) * 5.0), uLand.x)) * (0.45 + 0.55 * max(uLand.x, crisp((k2.y + 0.45) * 5.0)));
        lay(c, mix(st, mix(shade_, white, 0.5), max(uYear.x, 0.35 * uLand.x) * crisp(0.3 + 0.55 * uYear.x + k2.y - 0.25 * abs(k2.x))), under(d * size_));
      } else {
        // Its blades go out from one foot, each to its own height.
        vec2 q = vec2(k2.x, k2.y + 0.2) / 3.2; q.x -= 0.12 * q.y * sin(h * 40.0);
        float way = atan(q.x, max(q.y, 1e-3)) * 4.5, b = floor(way + 0.5), long_ = 0.55 + 0.45 * hash(vec2(b, i + 241.0)), r = length(q);
        float blade = 0.026 * (1.0 - r / long_) - abs(way - b) / 4.5 * r;
        if (abs(b) < 4.0 && r < long_ && q.y > 0.0) lay(c, both(mix(vec3(0.2, 0.3, 0.09), vec3(0.5, 0.4, 0.2), max(max(uYear.y, uYear.z), uYear.x)) * (0.5 + 0.7 * r), 0.35), under(-blade * size_ * 3.2));
      }
    }
  // The fallen trees and the driftwood, and last a stick here and there that the water has left on the near shore.
  float i_ = floor(X / 0.07), h_ = hash(vec2(i_, 251.0)), k_ = fract(h_ * 19.0);
  // Only the nearest of them is drawn: that is one trunk to work out, and not eleven.
  vec2 at_ = vec2((i_ + 0.5) * 0.07, -0.158 - 0.01 * h_), way_ = vec2(0.012 + 0.012 * k_, 0.007 * (k_ - 0.5));
  lies = vec4(at_ - way_, at_ + way_);
  least = h_ > 0.3 && uYear.x < 0.5 ? length(p - at_) - 0.02 : 9.0;
  for (int i = 0; i < 10; i++) {
    vec4 l = LIES[i];
    vec2 d = l.zw - l.xy, o = p - l.xy;
    float t = clamp(dot(o, d) / dot(d, d), 0.0, 1.0);
    o -= d * t; o.y -= bend(t, THICK[i].x) * length(d);
    float off = length(o) - mix(THICK[i].x, THICK[i].y, t);
    if (off < least) { least = off; lies = l; thick = THICK[i]; bark = BARK[i]; }
  }
  }
  if (least < 0.02) trunk(c, p, lies.xy, lies.zw, thick, bark.rgb, bark.a);
  // Reeds stand out in the water in two places, green in summer and pale straw all winter.
  if (inlet_ && inl <= 0.21) {
    int k = X < 0.0 ? 0 : 1;
    float base = k == 0 ? 0.066 : 0.078, mid = k == 0 ? -0.265 : 0.25, x = X0 + asideOf(base) - mid, t = (base - inl) / 0.05;
    x -= (0.007 * gust + 0.004) * t * t;
    if (abs(x) < 0.06 && t > -0.3 && t < 1.0) for (int j = 0; j < 2; j++) {
      float cell = x / 0.0034 + 0.5 * float(j), i = floor(cell), h = hash(vec2(i, 261.0 + float(k * 2 + j))), l = (i + 0.5) * 0.0034 / 0.05, low_ = -0.3 * fract(h * 23.0) * (1.0 - l * l);
      float tall = (0.35 + 0.65 * h) * (1.0 - l * l), head_ = smoothstep(0.78, 0.84, t / max(tall, 0.05));
      if (tall < 0.15 || t < low_) continue;
      float d = abs(cell - i - 0.5 - 0.5 * (h - 0.5) - (h - 0.5) * 1.6 * t) * 0.0034 - mix(0.00065 * (1.0 - 0.6 * t), 0.0011, head_ * step(0.4, h));
      vec3 stuff = mix(mix(vec3(0.12, 0.2, 0.06), vec3(0.27, 0.36, 0.12), t), vec3(0.5, 0.4, 0.22) * (0.6 + 0.5 * t), dry);
      lay(c, both(mix(stuff, vec3(0.22, 0.13, 0.09), head_ * 0.8 * step(0.4, h)), 0.4), under(d) * step(t, tall));
    }
  }
}
void main() {
  oColour = vec4(0.0);
  float X0 = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND;
  if (uLand.y * (1.0 - uLand.w) < 0.5 || abs(X0) > 1.35 || vAt.y < 0.07 || vAt.y > SHORE) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  float toSun = clamp(sideOf((sun.x - vAt.x) * uWide) * 3.0, -1.0, 1.0), lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  edge = uPixel * 0.9;
  shoreside(oColour, X0, hearth(), bent(X0 + asideOf(0.1) - uLook, 0.4), toSun, lowSun);
}
`;

/** What grows round the camp, and the fire. Ferns, bilberry and grass stand in rows, the
 *  furthest first; the camp is laid in between those that are behind it and those that are in front.
 *  The last is the fire itself, the sparks and the smoke. */
export const GROVE = (ground: string) => `${PLACES}${ground}
// A plant at q, in its own heights from its foot. x: how far inside its outline that is, in the same,
// y: how far out toward a tip it is, z: a number of the leaf's own, w: which side of the leaf, -1 to 1.
vec4 plant(vec2 q, float kind, float h) {
  // Fronds, blades or leafy twigs that go out from the foot and bend over: with the bend taken out they
  // are straight, each in its own direction. A fern's has leaflets along it, that get shorter outward.
  float fern = step(kind, 0.5), twig = step(1.5, kind), many = twig > 0.5 ? 7.0 : fern > 0.5 ? 4.0 : 6.0, fan = twig > 0.5 ? 1.7 : fern > 0.5 ? 1.5 : 0.8;
  // No two lean or arch alike.
  vec2 k = vec2(q.x - q.y * (fract(h * 23.0) - 0.5) * 0.55, q.y + (0.5 + fern * (0.25 + 0.8 * fract(h * 41.0))) * q.x * q.x + 0.02);
  float r = length(k), s = atan(k.x, k.y) / fan * many + h * 7.0, i = floor(s + 0.5), g = hash(vec2(i, h * 91.0)), g2 = fract(g * 37.0);
  float side = sin((s - i - (g - 0.5) * 0.45) * fan / many) * r, t = r / (0.5 + 0.58 * g2);
  if (t > 1.0 || abs(i - h * 7.0) > many) return vec4(-1.0);
  float leaflet = abs(fract(r * mix(12.0, 5.5, twig) - abs(side) * 9.0 * (1.0 - 0.5 * twig) + 0.5 * twig * step(0.0, side)) - 0.5) * 2.0;
  float wide = twig > 0.5 ? 0.008 + 0.095 * sqrt(max(0.0, 1.0 - leaflet * leaflet * 1.4)) * smoothstep(0.1, 0.25, t)
    : fern > 0.5 ? 0.009 * (1.0 - t) + 0.42 * (1.0 - t) * sqrt(t) * smoothstep(0.1, 0.4, t) * smoothstep(0.1, 0.9, leaflet) : 0.03 * (1.0 - t * t) + 0.002;
  return vec4(wide - abs(side), t, g, clamp(side / max(wide, 1e-3), -1.0, 1.0));
}
void main() {
  vec4 camp_ = textureLod(uCamp, HERE(vAt), 0.0);
  oColour = camp_;
  if (uLand.y * (1.0 - uLand.w) < 0.5) return;
  float X0 = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND;
  if (abs(X0) > 1.35 || vAt.y < 0.07) return;
  // The fire, by the place in metres from the middle of it. Above the plants and away from it there is nothing to add.
  float metre = HEARTH_DEEP / 1.7;
  vec2 f = vec2(X0 + asideOf(HEARTH_DEEP) - HEARTH_X, vAt.y - SHORE + HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP)) / metre;
  bool by_fire = abs(f.x) < 5.0 && f.y > -2.5 && f.y < 7.0;
  if (vAt.y >= SHORE + 0.05 && !by_fire) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  vec3 flame = hearth();
  float toSun = clamp(sideOf((sun.x - vAt.x) * uWide) * 3.0, -1.0, 1.0), lowSun = (1.0 - smoothstep(4.0, 30.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - hidden) * (1.0 - 0.8 * veil);
  // The wind is asked for by where they stand, or they would sway as the head moves.
  float gust = bent(X0 + asideOf(0.1) - uLook, 0.4);
  vec4 c = vec4(0.0);
  edge = uPixel * 0.9;
  // Under all that grows here lies the shore of the inlet, a picture of its own.
  c = textureLod(uInlet, HERE(vAt), 0.0);
  bool laid = false;
  // The sun: how much of it there is, which way it stands, and how long a shadow is for one metre up. What is under this pixel is
  // a place on the ground, and a shadow there is looked for toward the sun from it.
  float inl0 = (SHORE - vAt.y) / (1.0 + uHead.y * HEAD_UP), Xg = X0 + asideOf(max(inl0, 0.0));
  vec2 sunward_ = sunward(), place = onGround(Xg, max(inl0, 0.02));
  float sunlit = smoothstep(-0.5, 2.5, a) * (1.0 - hidden) * (1.0 - veil), long_ = 1.0 / tan(radians(clamp(a, 2.5, 80.0))), reaches = length(place), against = dot(sunward_, place / reaches);
  // They lie on land only, which the headland's own picture knows.
  float casts = inl0 > 0.045 ? sunlit * textureLod(uHome, HERE(vAt), 0.0).a : 0.0;
  // First the shadows of all the rows, and then the rows themselves, by the same code: written twice it would take twice as long to build.
  if (vAt.y < SHORE + 0.05) for (int j_ = 0; j_ < 16; j_++) {
    // Each row is nearer than the one before.
    bool shadow = j_ < 8;
    // The loop always starts at 0: where it began at 8 without shadows, Windows' compiler cut the tops off all the plants.
    if (shadow && casts < 0.02) continue;
    int j = shadow ? j_ : j_ - 8;
    float n = float(j), row_ = j < 4 ? 0.058 + 0.015 * n : 0.138 + 0.021 * (n - 4.0);
    if (j_ == 12) {
      // What the camp's picture has where nothing of the camp is, is light on the ground, and not on what grows in front of that.
      c = vec4(c.rgb * (1.0 - camp_.a) + camp_.rgb * mix(1.0 - c.a, 1.0, smoothstep(0.56, 0.75, camp_.a)), 1.0 - (1.0 - c.a) * (1.0 - camp_.a));
      laid = true;
    }
    float X = X0 + asideOf(row_), y = vAt.y - SHORE + row_ * (1.0 + uHead.y * HEAD_UP), m = row_ / 1.7;
    // None is taller than this, in metres.
    if (shadow) {
      float off_ = 1.73 / row_ - reaches;
      if (abs(off_) > 5.0) continue;
      vec2 from_ = place + sunward_ * clamp(off_ * against / (against * against + 0.05) + 0.9 * (1.0 - against * against), 0.0, 5.0);
      X = atan(from_.x, from_.y) / TAU * ROUND;
    } else if (y < -0.2 * m || y > 1.1 * m) continue;
    float cw = (j < 4 ? 0.85 : 0.7) * m, cell = floor(X / cw);
    for (int k = -1; k < 2; k++) {
      float i = cell + float(k), h = hash(vec2(i, n + 31.0)), at = (i + 0.5 + (h - 0.5) * 0.7) * cw;
      // Most are known at once to be out of reach.
      if (!shadow && abs(X - at) > 1.05 * m) continue;
      float g = hash(vec2(i, n + 47.0)), e = hash(vec2(i, n + 63.0)), deep = row_ + 0.009 * (e - 0.5), ua = abs(at) / ROUND;
      // They stand on dry land, and not where one sits, lies or walks.
      if (ua > 0.2 || drowned(at, deep) || (deep < 0.185 && ua < 0.032)) continue;
      vec2 foot = vec2(at * 1.7, 1.73) / deep, off = foot - FIRE.xz;
      float clear_ = min(length(off) - 2.3, length(off - vec2(1.9, 0.4)) - 1.0);
      clear_ = min(clear_, max(abs(foot.x - 0.5 * (PINE_A.x + PINE_B.x)) - 2.1, abs(foot.y - PINE_A.z) - 0.75));
      if (clear_ < 0.0) continue;
      // They grow in thickets, with open ground in between, thickest round the edge of the camp.
      float thick = noise(foot * 0.55 + 7.0) + 0.28 * bell((clear_ - 0.6) / 1.4);
      if (thick < 0.26 + 0.42 * g) continue;
      float sort = fract(h * 13.0 + noise(foot * 0.3) * 1.4), kind = sort < 0.42 ? 0.0 : sort < 0.62 ? 1.0 : 2.0;
      // Nothing tall between the eye and the fire.
      if (j > 3 && abs(at - HEARTH_X) < 0.13) kind = 2.0;
      // Under snow the ferns and the bushes are gone, and a few straws stand up through it.
      if (uYear.x > 0.5) {
        if (g > 0.34) continue;
        kind = 1.0;
      }
      float tall = (kind < 0.5 ? 0.45 + 0.65 * e * e : kind < 1.5 ? 0.42 + 0.35 * e : 0.34 + 0.24 * e) * (1.0 - 0.35 * uYear.x) * deep / 1.7;
      vec2 q = vec2(X0 + asideOf(deep) - at, vAt.y - SHORE + deep * (1.0 + uHead.y * HEAD_UP)) / tall, stands_ = onGround(at, deep);
      float dark_ = 0.0;
      if (shadow) {
        // How far along its shadow this is, 0 at the foot and 1 at the end, and how far to the side, in its own heights. It is ragged as the leaves are, and softer the further out.
        vec2 to_ = (place - stands_) / (tall * 1.7 / deep);
        float t = -dot(to_, sunward_) / min(long_, 5.0 / (tall * 1.7 / deep)), aside = dot(to_, vec2(sunward_.y, -sunward_.x));
        if (t < -0.15 || t > 1.0 || abs(aside) > 1.1) continue;
        float ragged = noise(vec2(aside * 7.0 + h * 50.0, t * 5.0));
        dark_ = (1.0 - smoothstep(0.55 - 0.3 * t, 0.75 + 0.25 * t, abs(aside) / (kind == 1.0 ? 0.5 : 0.95) + 0.7 * (ragged - 0.5))) * smoothstep(-0.15, 0.05, t) * (1.0 - smoothstep(0.4, 1.0, t));
        if (dark_ < 0.01) continue;
      } else if (abs(q.x) > 1.4 || q.y > 1.12 || q.y < -0.2) continue;
      // Where the shore is takes long to find out, so it is asked last.
      if (deep < SHORE - groundAt(ua, at) + 0.012) continue;
      // In under a crown no sun comes, and then it throws no shadow either.
      float falls = sunfall(stands_);
      if (shadow) { c = mix(c, vec4(amb * 0.04, 1.0), 0.62 * casts * dark_ * (0.25 + 0.75 * falls) * (1.0 - 0.45 * uYear.x)); continue; }
      // It is dark on the ground under it.
      c = mix(c, vec4(0.0, 0.0, 0.0, 1.0), 0.4 * bell(length(vec2(q.x / 0.75, q.y / 0.13))) * (1.0 - 0.5 * uYear.x));
      q.x -= 0.2 * gust * q.y * q.y * (0.7 + 0.6 * h);
      vec4 l = plant(q, kind, h);
      float on = smoothstep(-0.7, 0.7, l.x * tall / uPixel);
      if (on < 0.01) continue;
      vec3 stuff;
      // Ferns turn gold and then brown, bilberry turns red, and grass goes to straw.
      float dry = max(uYear.y, uYear.z), old = clamp(dry * 1.3 - 0.3 * fract(h * 9.0), 0.0, 1.0);
      if (kind < 0.5) stuff = mix(mix(vec3(0.1, 0.24, 0.05), vec3(0.2, 0.36, 0.08), l.z), mix(vec3(0.62, 0.36, 0.07), vec3(0.34, 0.17, 0.06), l.z), old);
      else if (kind < 1.5) stuff = mix(mix(vec3(0.12, 0.2, 0.06), vec3(0.3, 0.33, 0.13), l.z), mix(vec3(0.55, 0.43, 0.22), vec3(0.4, 0.35, 0.27), uYear.x) * (0.75 + 0.4 * l.z), max(old, uYear.x));
      else stuff = mix(mix(vec3(0.05, 0.12, 0.04), vec3(0.14, 0.25, 0.07), l.z), mix(vec3(0.24, 0.05, 0.03), vec3(0.5, 0.13, 0.05), l.z), old);
      l.z = 0.5; l.y = band(clamp(l.y, 0.0, 1.0), 2.0);
      // Dark in at the foot, light out at the tips.
      float out_ = 0.3 + 0.7 * l.y;
      if (kind > 1.5) {
        float cap = smoothstep(0.35, 0.75, l.y);
        stuff = mix(stuff, vec3(0.9), uYear.x * cap * 0.93);
        out_ = mix(out_, 0.8, uYear.x * cap);
      }
      // The fire: from behind it shines through the leaves, and from the front it lights them.
      vec3 to = vec3(-off.x, 0.45 - q.y * tall / deep * 1.7, -off.y);
      float far_ = length(to), beyond = smoothstep(-1.0, 1.5, off.y), sideways = clamp(0.62 + 0.38 * sign(-off.x) * (kind > 1.5 ? clamp(q.x * 1.6 + 0.4 * l.w, -1.0, 1.0) : -l.w * 0.6), 0.0, 1.0);
      if (kind > 1.5 && uYear.x < 0.5) {
        // Red berries late in the summer, small white flowers early in it.
        vec2 b = q * vec2(9.0, 10.0) + h * 20.0, ib = floor(b);
        float dotted = (1.0 - smoothstep(0.1, 0.2, length(fract(b) - 0.5 - 0.4 * (vec2(hash(ib), hash(ib + 5.0)) - 0.5)))) * step(0.8, hash(ib + 9.0)) * step(0.02, l.x);
        stuff = mix(stuff, mix(vec3(0.8, 0.8, 0.72), vec3(0.75, 0.05, 0.03), smoothstep(0.02, 0.2, uYear.y)), dotted * step(0.45, fract(h * 5.0)));
      }
      vec3 through = mix(stuff, stuff * vec3(1.5, 1.35, 0.6), 1.0 - beyond);
      float takes = mix(kind < 1.5 ? 0.8 : 0.5, 1.0, beyond) * sideways * out_ * (0.75 + 0.5 * l.z);
      // The sun lights the side it is on. Against it a plant is dark, and only its thin tips let the light through.
      float gets = mix(1.0, 0.12 + 1.05 * falls, sunlit), face_ = facing(vec3(1.3 * q.x + 0.5 * l.w, 0.25 + 0.9 * q.y, 0.8), at, 1.5 * smoothstep(0.2, 0.8, l.y) * smoothstep(0.05, 0.6, q.y) * (0.55 + 0.45 * abs(l.w)));
      vec3 ink = stuff * out_ * (amb * (0.85 + 0.6 * l.y) * mix(1.0, 0.85, sunlit) + key * gets * (0.12 + mix(0.5 * l.y, 0.85 * face_, sunlit) * smoothstep(4.0, 35.0, a)))
        + (stuff * vec3(1.3, 1.0, 0.55) + vec3(0.1, 0.085, 0.01) * smoothstep(0.7, 1.3, face_) * (1.0 - uYear.x)) * key * lowSun * gets * (0.05 + 1.35 * face_)
        + soft(through * flame * reach(far_) * (1.0 - 0.7 * smoothstep(4.0, 11.0, far_)) * (takes * 2.1 + (1.0 - beyond) * (2.6 - 1.8 * uYear.x) * (1.0 - smoothstep(0.0, kind < 2.5 ? 0.03 : 0.14, l.x)) * (0.3 + l.z) * smoothstep(0.3, 0.8, l.y)));
      c = mix(c, vec4(ink, 1.0), on);
    }
  }
  if (!laid) c = vec4(c.rgb * (1.0 - camp_.a) + camp_.rgb, 1.0 - (1.0 - c.a) * (1.0 - camp_.a));

  if (by_fire) {
    vec4 fire_ = textureLod(uBlaze, HERE(vAt), 0.0);
    // Close up the grains its thin gas is worked out with would show, so there it is read over a few pixels.
    if (uFrame.z < 0.0) {
      vec2 e_ = 1.6 * uPixel * vec2(1.0 / uWide, 1.0), l_ = vec2(-e_.x, e_.y);
      vec4 wide_ = textureLod(uBlaze, HERE(vAt + e_), 0.0) + textureLod(uBlaze, HERE(vAt - e_), 0.0) + textureLod(uBlaze, HERE(vAt + l_), 0.0) + textureLod(uBlaze, HERE(vAt - l_), 0.0);
      fire_ = mix(fire_, wide_ * 0.2 + fire_ * 0.2, min(1.0, -2.0 * uFrame.z));
    }
    c = vec4(c.rgb * (1.0 - fire_.a) + fire_.rgb, 1.0 - (1.0 - c.a) * (1.0 - fire_.a));
  }
  oColour = c;
}
`;
