import { CLOSE_UP, COAT } from "./scene-coat.js";
/** As many that swim are drawn at once at most. */
export const SWIMS = 12;

/** What the animals on the lake and on its ice share close up: the way one goes, where a part of it is in the picture, and its eyes. */
const BODY = `// Close up the animals are round. face_ is the way one goes: how much of it is to the right, and how much is away from one. body_ puts a place on
// the animal in the picture: so far forward, so far to its right, and so high.
vec2 face_;
vec2 body_(float f, float r, float h) { return vec2(f * face_.x + r * face_.y, h); }
// The way the surface there is turned as the bird itself has it: forward, to its right, and up. head is the way it looks.
vec3 own_(vec2 head) { return vec3(nap_.x * head.x - nap_.z * head.y, nap_.x * head.y + nap_.z * head.x, nap_.y); }
float ink_(float d) { return clamp(0.5 - d / lap, 0.0, 1.0); }
// The eye that is turned to one, at e forward, to the side and up from the middle of the head, which looks toward head.
void gaze(inout vec4 c, vec2 q, vec2 head, vec3 e, float size, vec3 iris, float pupil, inout float glint) {
  float k = abs(head.x) > 0.35 ? sign(head.x) : sign(q.x * head.y + 1e-5);
  vec2 v = q - vec2(e.x * head.x + k * e.y * head.y, e.z);
  float seen_ = k * e.y * head.x - e.x * head.y, d = length(v / vec2(0.45 + 0.55 * abs(head.x), 1.0)), on = smoothstep(0.0, 0.012, seen_) * c.a;
  lay(c, vec3(0.012), ink_(d - size * 1.2) * on);
  lay(c, iris, ink_(d - size) * on);
  lay(c, vec3(0.004), ink_(d - size * pupil) * on);
  glint = max(glint, ink_(length(v - size * vec2(0.25, 0.4)) - size * 0.3) * on);
}
`;
/** The fox on the ice close up, for the program of the frozen lake, which has the first part of SWIMMERS and not the birds themselves. */
export const REYNARD = COAT + BODY + `// The fox close up, in its winter coat: a deep red back, white from its cheeks to its belly, black stockings and ears, and a brush as long as itself
// nearly. In metres from under its middle. gait is how far it is in its stride, and go is 1 while it trots.
void reynard(inout vec4 c, vec2 q, float gait, float go, float down, inout float glint) {
  float o = face_.x, k = step(0.0, o) * 2.0 - 1.0, S_ = 62.0, u = q.x / max(abs(o), 0.35) * k;
  // Its hair lies back along it, and stands out a little at the edge.
  float hair = noise(vec2(u * 30.0 + q.y * 40.0, q.y * 150.0 - u * 26.0)) - 0.5, clump = noise(vec2(u * 9.0 + q.y * 12.0, q.y * 42.0 - u * 8.0)) - 0.5, rough = 0.009 * hair;
  float bob = 0.008 * go * cos(gait * 2.0), dig = down * (1.0 - go) * sin(uTime * 13.0) * step(0.2, fract(uTime * 0.31));
  vec3 red = vec3(0.56, 0.235, 0.085) * (1.0 + 0.5 * hair + 0.2 * clump), white_ = vec3(0.84, 0.81, 0.76) * (1.0 + 0.2 * hair), sock = vec3(0.045, 0.036, 0.034) * (1.0 + 0.6 * hair);
  q.y -= bob;
  // It looks round while it stands, and ahead while it trots. With its nose down it does neither.
  float turn_ = (1.0 - down) * mix(0.9, 0.3, go) * mood_(2.3, 6.0), ho = cos(turn_), hs = sin(turn_);
  vec2 head = vec2(o * ho - face_.y * hs, face_.y * ho + o * hs), h = mix(body_(0.385, 0.0, 0.468), body_(0.44, 0.0, 0.183), down);
  vec2 nod = normalize(vec2(1.0, mix(-0.24, -1.35, down))), snout = vec2(head.x * nod.x, nod.y - 0.12 * max(-head.y, 0.0)), tip = h + snout * 0.15;
  // The brush, straight out behind while it trots and lower while it stands.
  vec2 t0 = body_(-0.26, 0.0, 0.345), t1 = body_(-0.48, 0.02 * sin(gait), mix(0.22, 0.3, go) + 0.012 * sin(gait + 1.0)), t2 = body_(-0.76, 0.05 * sin(gait - 0.8), mix(0.09, 0.27, go) + 0.02 * sin(gait));
  flesh(q, t0, t1, vec2(0.038, 0.076), S_);
  flesh(q, t1, t2, vec2(0.078, 0.022), S_);
  float end_ = smoothstep(-0.61, -0.64, u + 0.05 * hair + 0.03 * clump);
  skin_(c, mix(red * (0.92 - 0.5 * smoothstep(0.25, 0.0, abs(u + 0.4) + 0.4 * clump) * smoothstep(0.32, 0.36, q.y)), white_, end_), S_, rough * 1.8, lap);
  // Four legs, those on the far side first. Those across from each other go together, and a foot on the snow stays where it is while the body goes on.
  for (int j = 0; j < 4; j++) {
    float n = float(j), near_ = step(1.5, n), fore = mod(n, 2.0), way = (near_ * 2.0 - 1.0) * k, phase = gait + 3.1416 * abs(near_ - fore), swing = 0.135 * sin(phase) * go, lift = 0.062 * max(0.0, cos(phase)) * go;
    if (near_ > 0.5 && fore < 0.5) {
      // The body lies between them.
      flesh(q, body_(-0.19, 0.0, 0.35), body_(0.16, 0.0, 0.345 - 0.03 * down), vec2(0.088, 0.1), S_);
      flesh(q, body_(0.17, 0.0, 0.35 - 0.04 * down), h - vec2(0.0, 0.02), vec2(0.105, 0.062), S_);
      // White goes down its throat and over its breast. How far under the middle of its neck a place is says where that begins.
      vec2 neck = along_(q, body_(0.17, 0.0, 0.35 - 0.04 * down), h);
      float low_ = smoothstep(0.31, 0.265, q.y + 0.05 * clump - 0.05 * smoothstep(0.1, 0.3, u)), bib = smoothstep(-0.02, 0.05, neck.x + 0.03 * clump) * smoothstep(-0.004, -0.024, neck.y * k + 0.02 * hair - 0.03 * max(-face_.y, 0.0));
      skin_(c, mix(mix(red, vec3(0.4, 0.3, 0.23) * (1.0 + 0.5 * hair), 0.55 * smoothstep(0.38, 0.3, q.y + 0.06 * clump) * smoothstep(0.2, -0.1, u)), white_, max(low_ * 0.8, bib)), S_, rough, lap);
    }
    vec2 top_ = body_(mix(-0.185, 0.185, fore), 0.045 * way, mix(0.32, 0.29, fore)), foot = body_(mix(-0.2, 0.2, fore) + swing + 0.03 * fore * near_ * dig, 0.045 * way, 0.016 + lift + 0.02 * max(0.0, dig) * fore * near_);
    vec2 knee = mix(top_, foot, mix(0.52, 0.5, fore)) + vec2(o * mix(-0.055, 0.012 + 0.5 * lift, fore), 0.012 + 0.25 * lift);
    flesh(q, top_, knee, mix(vec2(0.068, 0.023), vec2(0.045, 0.021), fore), 90.0);
    flesh(q, knee, foot, vec2(0.018, 0.0145), 90.0);
    flesh(q, foot, foot + vec2(0.024 * o, -0.002), vec2(0.0175, 0.013), 90.0);
    vec4 leg = vec4(0.0);
    vec3 n_ = nap_;
    float black = smoothstep(0.215, 0.165, q.y + 0.05 * hair - 0.4 * lift);
    skin_(leg, mix(red * 0.95, sock, black) * mix(0.62, 1.0, near_), 90.0, rough * 0.5, lap);
    // At the top it goes over into the body, and the foot is a little way down in the snow.
    float on = leg.a * mix(1.0, smoothstep(0.37, 0.27, q.y), near_) * smoothstep(-0.004, 0.012, q.y + bob - 0.5 * lift + 0.012 * hair);
    nap_ = mix(n_, nap_, on);
    lay(c, leg.rgb / max(leg.a, 1e-4), on);
  }
  // Ears that stand up, black behind, with pale hair in them when they are turned to one.
  vec2 up_ = normalize(vec2(-snout.y * k * 0.35, 1.0)), at = h + up_ * 0.036 - head * vec2(0.022, 0.0), side = vec2(head.y * 0.034, 0.0);
  float ear = min(rod(q, at + side, at + side * 1.55 + up_ * 0.085, vec2(0.031, 0.003)), rod(q, at - side, at - side * 1.55 + up_ * 0.085, vec2(0.031, 0.003))) + rough * 0.4;
  float open_ = min(rod(q, at + side + up_ * 0.01, at + side * 1.5 + up_ * 0.066, vec2(0.018, 0.002)), rod(q, at - side + up_ * 0.01, at - side * 1.5 + up_ * 0.066, vec2(0.018, 0.002)));
  float facing = smoothstep(0.35, -0.3, head.y);
  nap_ = mix(nap_, vec3(0.0, 0.35, 0.9), ink_(ear));
  lay(c, mix(sock * 1.2, red * 0.9, facing * 0.65), ink_(ear));
  lay(c, mix(sock, white_ * 0.62, facing), ink_(open_) * facing * c.a);
  // The head: broad over the cheeks, with a narrow muzzle and a black nose.
  flesh(q, h - snout * 0.012, h + snout * 0.03, vec2(0.066, 0.054), 100.0);
  flesh(q, h + snout * 0.035, tip, vec2(0.036, 0.0145), 100.0);
  vec2 a = q - h, across_ = vec2(-snout.y, snout.x) * sign(head.x + 1e-4) / max(length(snout), 0.3);
  float fwd = dot(a, snout) / max(dot(snout, snout), 0.12), rise = dot(a, across_), pale = smoothstep(0.006, -0.008, rise + 0.012 * smoothstep(0.03, 0.12, fwd) - 0.02 * smoothstep(0.0, -0.05, fwd) + 0.012 * hair);
  vec3 stuff = mix(red * (1.02 - 0.25 * smoothstep(0.03, 0.13, fwd)), white_, pale);
  // A dark line from the corner of the eye down to the muzzle, and the mouth under it.
  stuff *= 1.0 - 0.6 * exp(-pow((rise - 0.004 + 0.1 * (fwd - 0.05)) / 0.006, 2.0)) * smoothstep(0.045, 0.06, fwd) * smoothstep(0.12, 0.1, fwd);
  stuff *= 1.0 - 0.75 * exp(-pow((rise + 0.0125) / 0.0024, 2.0)) * smoothstep(0.06, 0.08, fwd);
  skin_(c, stuff, 100.0, rough * 0.5, lap);
  lay(c, vec3(0.014), ink_(blob(q, tip + across_ * 0.004, vec2(0.0145, 0.0125))));
  // Whiskers are too fine to be seen from any further off.
  gaze(c, a, head, vec3(0.044, 0.034, mix(0.014, 0.004, down)), 0.0098, vec3(0.62, 0.33, 0.06), 0.45, glint);
}
`;

/** The birds that swim on the lake, as `swimmers.ts` places them, with their mirror images and the waves they leave. All of them are
 *  lower than one's own eyes, so all of it lies under the horizon.
 *  uSwimA: across and up in the picture where it meets the water, in picture heights, how long a metre is there, and the way it swims.
 *  uSwimB: what it is, how far its neck is down or it has gone under, how fast it swims, and how much of it shows.
 *  uSwimC: how long ago it broke the water, in seconds, or for one that never does 99 and more, another number for each. */
export const SWIMMERS = `uniform vec4 uSwimA[${SWIMS}], uSwimB[${SWIMS}];
uniform float uSwimC[${SWIMS}], uSwims;
float lap;
// A part of a bird that is round at both ends, as thick as ends says there.
float rod(vec2 q, vec2 a, vec2 b, vec2 ends) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0);
  return length(w - v * t) - mix(ends.x, ends.y, t);
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void ink(inout vec4 c, vec3 stuff, float d) { lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0)); }
void mark(inout vec4 c, vec3 stuff, float d) { c.rgb = mix(c.rgb, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * c.a); }
// A swan, in metres from the middle of it at the water. o is how much it swims to the right, or below 0 to the left: at 0 it comes
// toward one, or goes away, and is as wide as it is broad. So it turns round without a jump.
void swan(inout vec4 c, vec2 q, float o, float down, float young) {
  vec3 coat = mix(vec3(0.97, 0.965, 0.94), vec3(0.72, 0.69, 0.65), young), shade_ = coat * vec3(0.74, 0.79, 0.88);
  float x = mix(0.45, 1.0, abs(o));
  // The far wing's edge and the tail, which it holds up a little.
  ink(c, shade_, rod(q, vec2(-0.45 * o, 0.17), vec2(-0.76 * o, 0.28), vec2(0.13, 0.025)));
  ink(c, shade_, blob(q, vec2(0.0, 0.1), vec2(0.64 * x, 0.25)));
  // The folded wings, high and full over the back, with the long feathers crossed behind.
  ink(c, coat, blob(q, vec2(-0.08 * o, 0.235), vec2(0.53 * x, 0.2)));
  mark(c, shade_, abs(rod(q, vec2(0.18 * o, 0.2), vec2(-0.42 * o, 0.24), vec2(0.08, 0.05))) - 0.008);
  ink(c, coat, blob(q, vec2(0.42 * o, 0.19), vec2(0.2, 0.19)));
  // The neck goes up from the breast in an S and is held straight, or curves over and down into the water.
  vec2 a = vec2(0.49 * o, 0.24), b = mix(vec2(0.47 * o, 0.52), vec2(0.72 * o, 0.42), down), d = mix(vec2(0.5 * o, 0.82), vec2(0.93 * o, 0.2), down), e = mix(vec2(0.6 * o, 0.9), vec2(0.98 * o, 0.02), down), n = mix(vec2(0.79 * o, 0.85), vec2(1.0 * o, -0.12), down);
  if (young > 0.5) { b.y *= 0.8; d.y *= 0.72; e.y *= 0.7; n.y *= 0.68; }
  ink(c, mix(coat, shade_, 0.3), min(rod(q, a, b, vec2(0.095, 0.06)), rod(q, b, d, vec2(0.06, 0.05))));
  ink(c, coat, rod(q, d, e, vec2(0.052, 0.068)));
  // A yellow bill with a black tip.
  ink(c, mix(vec3(0.04), vec3(0.45, 0.32, 0.3), young), rod(q, e, n, vec2(0.048, 0.018)));
  mark(c, mix(vec3(0.95, 0.72, 0.1), vec3(0.6, 0.45, 0.42), young), rod(q, e + (n - e) * 0.3, e + (n - e) * 0.55, vec2(0.042, 0.022)));
}
// The black-throated diver: long and low, with its back in black and white squares and a grey head on a thick neck.
void diver(inout vec4 c, vec2 q, float o) {
  float x = mix(0.4, 1.0, abs(o));
  ink(c, vec3(0.8), blob(q, vec2(0.02, 0.02), vec2(0.36 * x, 0.1)));
  ink(c, vec3(0.05, 0.05, 0.06), blob(q, vec2(-0.03 * o, 0.065), vec2(0.36 * x, 0.1)));
  vec2 g = fract(vec2(q.x / x * 26.0, q.y * 30.0)) - 0.5;
  mark(c, vec3(0.85), max(blob(q, vec2(0.02 * o, 0.1), vec2(0.17 * x, 0.045)), max(abs(g.x), abs(g.y)) * 0.035 - 0.011));
  ink(c, vec3(0.82), rod(q, vec2(0.27 * o, 0.06), vec2(0.3 * o, 0.2), vec2(0.075, 0.05)));
  mark(c, vec3(0.03), rod(q, vec2(0.33 * o, 0.12), vec2(0.35 * o, 0.23), vec2(0.03, 0.032)));
  ink(c, vec3(0.42, 0.43, 0.46), rod(q, vec2(0.27 * o, 0.16), vec2(0.33 * o, 0.285), vec2(0.045, 0.058)));
  ink(c, vec3(0.03), rod(q, vec2(0.37 * o, 0.285), vec2(0.5 * o, 0.292), vec2(0.022, 0.006)));
}
// A goldeneye: the drake is white with a black back and a large dark head with a white spot, the duck grey with a brown head.
void duck(inout vec4 c, vec2 q, float o, float hen) {
  float x = mix(0.5, 1.0, abs(o));
  ink(c, mix(vec3(0.05), vec3(0.3, 0.31, 0.33), hen), rod(q, vec2(-0.12 * o, 0.07), vec2(-0.27 * o, 0.09), vec2(0.06, 0.015)));
  ink(c, mix(vec3(0.93), vec3(0.42, 0.43, 0.45), hen), blob(q, vec2(0.0, 0.05), vec2(0.22 * x, 0.095)));
  mark(c, mix(vec3(0.04), vec3(0.28, 0.29, 0.31), hen), blob(q, vec2(-0.06 * o, 0.125), vec2(0.17 * x, 0.045)));
  ink(c, mix(vec3(0.03, 0.09, 0.06), vec3(0.3, 0.17, 0.09), hen), min(blob(q, vec2(0.18 * o, 0.2), vec2(0.075, 0.07)), rod(q, vec2(0.15 * o, 0.1), vec2(0.17 * o, 0.18), vec2(0.05, 0.05))));
  mark(c, vec3(0.95), max(blob(q, vec2(0.235 * o, 0.185), vec2(0.022)), hen - 0.5));
  ink(c, vec3(0.05), rod(q, vec2(0.24 * o, 0.19), vec2(0.3 * o, 0.18), vec2(0.022, 0.01)));
}
${CLOSE_UP}vec4 swims(vec2 at) {
  vec4 c = vec4(0.0);
  float closer = close_up();
  if (at.y > SHORE) return c;
  float deep_ = (SHORE - at.y) / (1.0 + uHead.y * HEAD_UP);
  vec3 bright = mix(low, top, 0.18) * 1.12, dull = mix(top, low, 0.2) * 0.5;
  for (int i = 0; i < ${SWIMS}; i++) {
    if (float(i) >= uSwims) break;
    vec4 A = uSwimA[i], B = uSwimB[i];
    vec2 r = vec2(at.x * uWide - A.x, at.y - A.y);
    if (abs(r.x) > 9.0 * A.z || r.y > 1.3 * A.z || r.y < -5.0 * A.z) continue;
    float s = sin(A.w), o = cos(A.w), kind = floor(B.x);
    // The water round it, as metres on the lake: how far to the right of it and how far beyond.
    float mine = A.z * 1.7, away = 1.73 / max(deep_, 1e-3) - 1.73 / mine;
    vec2 m = vec2(r.x / (max(deep_, 1e-3) / 1.7), away);
    float behind = -(m.x * o + m.y * s), side = abs(m.y * o - m.x * s), px = uPixel / A.z, wide = px * 1.73 / mine;
    float size = kind < 0.5 ? 1.0 : kind < 1.5 ? 0.45 : kind < 2.5 ? 0.62 : 0.42;
    // Two waves run out from its breast behind it, each a row of short ones that lie a little across the way.
    if (B.z > 0.02 && behind > -0.4 * size && behind < 9.0) {
      float arm = side - 0.3 * size - 0.34 * behind, fine = 0.05 + 0.03 * behind + 0.35 * wide;
      float wave_ = exp(-arm * arm / (fine * fine * 2.0)) + 0.4 * exp(-pow(arm + 0.34 + 0.05 * behind, 2.0) / (fine * fine * 2.0));
      float row_ = sin((side * 0.8 + behind * 0.35) * 13.0 / (0.55 + 0.45 * size)), power = min(1.0, B.z * 2.6) * exp(-behind / (2.0 + 3.5 * size)) * smoothstep(-0.4, 0.3, behind) * smoothstep(0.9, 0.2, uFall.z) * min(1.0, 0.22 / max(wide, 0.05)) * B.w;
      lay(c, mix(dull, bright, 0.5 + 0.5 * row_), wave_ * power * (0.32 + 0.3 * row_ * row_));
    }
    // Where a diver broke the water, rings go out.
    float age = uSwimC[i];
    if (age < 9.0) {
      float l = length(m), ring_ = 0.0;
      for (int k = 0; k < 3; k++) { float d = l - 0.55 * age - 0.15 + 0.3 * float(k), f = 0.05 + 0.02 * age + 0.3 * wide; ring_ += exp(-d * d / (f * f)) * step(0.0, 0.55 * age + 0.15 - 0.3 * float(k)); }
      lay(c, mix(dull, bright, step(0.0, m.y) * 0.5 + 0.35), min(1.0, ring_) * 0.6 * exp(-age / 3.2) * B.w);
    }
    if (kind > 1.5 && kind < 2.5 && B.y > 0.98) continue;
    // The bird, or under the water's edge its mirror image, that the ripples break up.
    vec2 q = r / A.z;
    bool wet = q.y < 0.0;
    float shake = wet ? (noise(vec2(q.x * 2.0, q.y * 9.0 + steadily(60.0))) - 0.5) * (0.03 + 0.25 * uFall.z) * min(1.0, -q.y * 5.0) : 0.0;
    q = vec2(q.x + shake, abs(q.y));
    float rock = 0.03 * sin(inTime(1.3) + float(i) * 2.0) * (0.3 + 2.0 * uFall.z);
    q.y += rock * q.x;
    if (max(abs(q.x), q.y) > 1.25) continue;
    lap = px * 1.2;
    // The lamp is in front of the camera and shines through the edges and on the back.
    vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day);
    float seen_ = B.w * (wet ? 0.8 * (1.0 - 0.6 * uFall.z) * (1.0 - 0.5 * uFall.x) * (1.0 - 0.5 * smoothstep(0.0, 0.9, q.y)) : 1.0);
    // It tips over and goes under head first.
    float tip = 0.9 * B.y * o, a_ = cos(tip), b_ = sin(tip);
    vec2 w = q + vec2(0.0, 0.16 * B.y);
    w = vec2(w.x * a_ - w.y * b_, w.y * a_ + w.x * b_);
    // Close up it is drawn by a program of its own, see closeSwim.
    if (closer < 1.0) {
      vec4 one_ = vec4(0.0);
      if (kind < 0.5) swan(one_, q, o, B.y, 0.0);
      else if (kind < 1.5) swan(one_, q / 0.42, o, B.y, 1.0);
      else if (kind < 2.5) diver(one_, w, o);
      else duck(one_, q, o, step(0.25, fract(B.x)));
      vec3 stuff = one_.rgb / max(one_.a, 0.004);
      vec3 col = stuff * (amb * 1.15 + key * (0.24 + 0.5 * smoothstep(0.1, 0.5, q.y / size)) + silver * 0.3);
      if (wet) col = mix(col * 0.72, dull, 0.18);
      lay(c, col, one_.a * seen_ * (1.0 - closer));
    }
  }
  return c;
}
`;

// Close up: the birds, and how each is asked for.
const COB = `// A whooper swan, or one of its young. In metres from the middle of it at the water.
void cob(inout vec4 c, vec2 q, float down, float young, float salt, inout float glint) {
  float o = face_.x, k = step(0.0, o) * 2.0 - 1.0, S_ = 52.0, fine_ = smoothstep(0.03, 0.011, lap) * (1.0 - young), up_ = 1.0 - smoothstep(0.0, 0.3, down);
  float ruffle = now_(29.0, salt, 0.4, 0.08) * sin(uTime * 31.0), wag = 0.02 * now_(13.0, salt + 2.0, 0.5, 0.14) * sin(uTime * 21.0), fuzz = young * 0.012 * (noise(q * vec2(70.0, 55.0)) - 0.5);
  vec3 coat = mix(vec3(0.9, 0.895, 0.875), vec3(0.6, 0.57, 0.53), young), deep_ = coat * mix(vec3(0.66, 0.7, 0.78), vec3(0.75), young);
  // The neck goes up from the breast in an S, or curves over and down into the water. The head turns on it.
  vec2 b = mix(body_(0.43, 0.0, 0.5), body_(0.7, 0.0, 0.44), down), d = mix(body_(0.47, 0.0, 0.8), body_(0.92, 0.0, 0.22), down), e = mix(body_(0.52, 0.0, 0.89), body_(0.97, 0.0, 0.03), down);
  float squat = mix(vec3(0.8, 0.72, 0.7), vec3(1.0), 1.0 - young).x, turn_ = up_ * (0.75 * mood_(5.3, salt) + 0.35 * mood_(1.9, salt + 7.0)), ho = cos(turn_), hs = sin(turn_);
  b.y *= squat; d.y *= mix(1.0, 0.72, young); e.y *= mix(1.0, 0.7, young);
  vec2 head = vec2(o * ho - face_.y * hs, face_.y * ho + o * hs), nod = vec2(1.0, mix(-0.2 + 0.12 * mood_(3.1, salt + 4.0), -2.6, smoothstep(0.0, 1.0, down)));
  nod /= length(nod);
  vec2 bill = vec2(head.x * nod.x, nod.y + 0.22 * max(-head.y, 0.0) * up_ * -1.0), crown = mix(e + bill * 0.03, e, down);
  float ball = mix(0.058, 0.078, young);
  // Body, breast and tail.
  vec4 low_ = vec4(0.0), wing = vec4(0.0);
  flesh(q, body_(-0.34, 0.0, 0.15), body_(0.28, 0.0, 0.14), vec2(0.16, 0.19), S_);
  flesh(q, body_(-0.38, 0.0, 0.2), body_(-0.64, 0.0, 0.265 + wag), vec2(0.12, 0.034), S_);
  flesh(q, body_(0.36, 0.0, 0.15), body_(0.41, 0.0, 0.2), vec2(0.18, 0.15), S_);
  flesh(q, body_(0.44, 0.0, 0.26), b, vec2(0.1, 0.058), S_);
  flesh(q, b, d, vec2(0.056, 0.046), S_);
  flesh(q, d, e, vec2(0.045, 0.05), S_);
  flesh(q, e, crown, vec2(ball), S_);
  float t = dot(q - crown, bill) / max(dot(bill, bill), 0.03), v = (q.y - crown.y - bill.y * t) * mix(1.0, abs(head.x), 0.0);
  float beak = rod(q, crown, crown + bill * mix(0.19, 0.17, young), vec2(ball * 0.66, 0.013));
  // A yellow wedge from the eye to past the nostril, and the rest black. The young have it dull pink with a dark tip.
  vec3 horn = mix(vec3(0.93, 0.68, 0.07), vec3(0.03), smoothstep(-0.006, 0.006, t - 0.135 + 2.2 * abs(v + 0.006)));
  horn = mix(horn, mix(vec3(0.52, 0.36, 0.34), vec3(0.09, 0.07, 0.07), smoothstep(0.1, 0.13, t)), young);
  horn *= 0.75 + 0.25 * smoothstep(-0.02, 0.02, v) - 0.35 * exp(-pow((v + 0.007) / 0.003, 2.0)) * smoothstep(0.05, 0.08, t);
  float hind = smoothstep(0.15, 0.4, head.y);
  lay(low_, horn, ink_(beak) * hind);
  float grain = noise(q * vec2(46.0, 60.0)) - 0.5;
  skin_(low_, coat * (1.0 + mix(0.04, 0.16, young) * grain) * mix(vec3(1.0), vec3(1.0, 0.955, 0.86), (1.0 - young) * smoothstep(0.55, 0.85, q.y)), S_, fuzz, lap);
  if (ink_(beak) * (1.0 - hind) > 0.0) nap_ = mix(nap_, normalize(vec3(bill.x * 0.1, v * 26.0, 0.8)), ink_(beak) * (1.0 - hind));
  lay(low_, horn, ink_(beak) * (1.0 - hind));
  gaze(low_, q - crown, head, vec3(0.034, ball * 0.8, 0.014), mix(0.0095, 0.0125, young), vec3(0.03, 0.02, 0.015), 0.6, glint);
  vec3 n = nap_;
  // The folded wings, arched over the back, with the long feathers crossed over the tail.
  float full = mix(1.0, 0.6, young), open_ = 0.012 * abs(ruffle);
  q.y -= 0.01 * ruffle * smoothstep(0.0, -0.4, q.x * k);
  flesh(q, body_(0.17, 0.09 * k, 0.225), body_(-0.12, 0.095 * k, 0.262), vec2(0.115, 0.155) * full + open_, S_);
  flesh(q, body_(-0.12, 0.095 * k, 0.262), body_(-0.36, 0.08 * k, 0.28), vec2(0.15, 0.1) * full + open_, S_);
  flesh(q, body_(-0.36, 0.09 * k, 0.28), body_(-0.7, 0.02 * k, 0.315), vec2(0.098, 0.014) * full, S_);
  flesh(q, body_(0.14, -0.095 * k, 0.25), body_(-0.4, -0.08 * k, 0.29), vec2(0.15, 0.1) * full + open_, S_);
  vec3 plumes = coat * (1.0 + mix(0.04, 0.16, young) * grain);
  if (fine_ > 0.0) {
    // From the shoulder small round feathers lie row over row, and further back long ones, each row longer than the one before.
    float side = smoothstep(0.2, 0.55, abs(o)), u = mix(0.44 - q.y, (0.32 * o - q.x) * k / max(abs(o), 0.45), side), w = mix(q.x, q.y - 0.17 - 0.16 * u, side), far_ = smoothstep(0.2, 0.42, u);
    vec4 small = plume(vec2(u * 17.0 + 3.0 * w, w * 21.0)), tall = plume(vec2(u * 4.6 - 1.1 + 2.6 * w, w * 24.0));
    float near_ = 0.62 + 0.38 * small.w * smoothstep(0.0, 0.2, small.x) + 0.05 * (small.z - 0.5), back = (0.25 + 0.75 * tall.w) * (0.55 + 0.45 * smoothstep(0.0, 0.05 + 9.0 * lap, tall.x)) + 0.12 * (tall.z - 0.5) + 0.08 * tall.y - 0.12 * exp(-tall.y * tall.y * 90.0);
    plumes = mix(plumes, mix(deep_, coat * 1.02, mix(near_, back, far_)), fine_ * (1.0 - 0.5 * smoothstep(0.007, 0.013, lap)) * smoothstep(0.02, 0.2, u));
  }
  float rim = skin_(wing, plumes, S_, fuzz, lap), join = smoothstep(0.33, 0.2, q.x * k / max(abs(o), 0.3) + 0.35 * (0.3 - q.y)), ahead = smoothstep(-0.84, -0.95, face_.y);
  // The wing keeps the light from the flank below it.
  low_.rgb *= 1.0 - 0.3 * smoothstep(0.07, 0.0, rim) * smoothstep(0.34, 0.2, q.y) * (1.0 - ahead) * join;
  // From in front the breast and the neck are before the wings, and else the wings are before them.
  // Where the wing begins at the shoulder it goes over into the breast without an edge.
  float a_ = wing.a * mix(join, 1.0, smoothstep(0.8, 0.95, abs(face_.y)));
  vec3 white_ = low_.rgb / max(low_.a, 1e-4), quill = wing.rgb / max(wing.a, 1e-4), w_ = nap_;
  wing.rgb *= 1.0 - 0.38 * ahead * smoothstep(0.34, 0.16, length((q - vec2(0.0, 0.17)) * vec2(1.0, 0.9)));
  lay(wing, white_, low_.a);
  lay(low_, quill, a_);
  c = mix(low_, wing, ahead); nap_ = mix(mix(n, w_, a_), mix(w_, n, clamp(low_.a, 0.0, 1.0)), ahead);
}
`;
const FOWL = `// The black-throated diver close up: a black back with windows of white, a pale grey hood, a black throat, and fine stripes down its neck.
void loon(inout vec4 c, vec2 q, float salt, inout float glint) {
  float o = face_.x, S_ = 95.0, peer = now_(9.0, salt, 0.45, 0.4), turn_ = 0.8 * mood_(3.3, salt) * (1.0 - peer), ho = cos(turn_), hs = sin(turn_);
  vec2 head = vec2(o * ho - face_.y * hs, face_.y * ho + o * hs), h = mix(body_(0.32, 0.0, 0.28), body_(0.41, 0.0, 0.12), peer);
  vec2 nod = vec2(1.0, mix(0.1, -0.9, peer)), bill = vec2(head.x * nod.x, nod.y - 0.3 * max(-head.y, 0.0)) / length(nod);
  float hind = smoothstep(0.15, 0.4, head.y), beak = rod(q, h + bill * 0.03, h + bill * 0.155, vec2(0.02, 0.0035));
  vec3 horn = vec3(0.035, 0.037, 0.045);
  lay(c, horn, ink_(beak) * hind);
  flesh(q, body_(-0.26, 0.0, 0.015), body_(0.2, 0.0, 0.025), vec2(0.105, 0.125), S_);
  flesh(q, body_(-0.26, 0.0, 0.03), body_(-0.38, 0.0, 0.02), vec2(0.075, 0.012), S_);
  flesh(q, body_(0.25, 0.0, 0.04), body_(0.285, 0.0, 0.13), vec2(0.082, 0.052), S_);
  flesh(q, body_(0.285, 0.0, 0.13), h - vec2(head.x * 0.012, 0.01), vec2(0.05, 0.043), S_);
  flesh(q, h - vec2(head.x * 0.016, 0.0), h + vec2(head.x * 0.034, 0.0), vec2(0.049, 0.03), S_);
  float grain = noise(q * vec2(90.0, 120.0)) - 0.5;
  float whole = ink_(skin_(c, vec3(0.86), S_, 0.0, lap));
  vec3 t = own_(face_), g = own_(head);
  // How far up the neck, and whether it is neck at all and not back.
  float y = mix(q.y, 0.05 + 0.16 * (length(q - body_(0.26, 0.0, 0.05)) / 0.2), peer), front = smoothstep(0.13 * abs(o) - 0.02, 0.17 * abs(o), q.x * sign(o + 1e-4)), nape = max(front, smoothstep(0.13, 0.15, q.y));
  vec3 stuff = vec3(0.86);
  // Its back.
  float u = q.x / max(abs(o), 0.35) * (step(0.0, o) * 2.0 - 1.0), back = smoothstep(0.035, 0.045, q.y + 0.02 * smoothstep(-0.1, 0.2, u) - 0.02 * smoothstep(-0.2, -0.3, u));
  vec2 cell = vec2(u * 34.0, asin(clamp(q.y / 0.155, 0.0, 1.0)) * 7.5), w = abs(fract(cell) - 0.5);
  float panes = smoothstep(0.34, 0.28, max(w.x, w.y * 0.95)) * step(0.075, q.y) * max(step(abs(u - 0.09), 0.105 - 0.4 * (0.14 - q.y)), 0.0) * smoothstep(0.02, 0.01, lap);
  float dots = smoothstep(0.3, 0.2, length(fract(vec2(u * 60.0, q.y * 62.0)) - 0.5)) * step(abs(u + 0.13), 0.09) * step(0.06, q.y) * smoothstep(0.012, 0.006, lap);
  vec3 black = vec3(0.028, 0.03, 0.036) * (1.0 + 0.5 * grain) + 0.02 * smoothstep(0.35, 0.5, abs(fract(u * 16.0 + 0.6 * sin(q.y * 60.0)) - 0.5));
  stuff = mix(stuff, mix(black, vec3(0.85), max(panes, dots * 0.6)), back * (1.0 - nape));
  // Stripes run down the side of the neck, from the throat to the breast.
  float round_ = atan(t.x, abs(t.y) + 1e-3), line = smoothstep(-0.25, 0.25, sin(round_ * 13.0)), sides = smoothstep(0.95, 0.75, round_) * smoothstep(-0.75, -0.6, round_) * smoothstep(0.03, 0.06, y);
  vec3 throat = mix(vec3(0.86), vec3(0.03), line * sides * smoothstep(0.016, 0.005, lap) + 0.45 * sides * smoothstep(0.005, 0.016, lap));
  vec3 hood = vec3(0.43, 0.445, 0.475) * (1.0 + 0.12 * grain) * (1.0 - 0.45 * smoothstep(0.35, 0.9, g.x) * smoothstep(0.24, 0.27, y));
  throat = mix(throat, hood, max(smoothstep(-0.5, -0.65, round_), smoothstep(0.225, 0.245, y + 0.02 * t.x)));
  throat = mix(throat, vec3(0.018, 0.015, 0.03), smoothstep(0.32, 0.42, round_) * smoothstep(0.115, 0.13, y) * smoothstep(0.262, 0.25, y));
  stuff = mix(stuff, throat, nape);
  c.rgb = mix(c.rgb, stuff * c.a, whole);
  lay(c, horn + 0.05 * smoothstep(0.0, 0.01, q.y - h.y - bill.y * 0.08), ink_(beak) * (1.0 - hind));
  gaze(c, q - h, head, vec3(0.03, 0.036, 0.012 - 0.012 * peer), 0.0088, vec3(0.3, 0.025, 0.02), 0.5, glint);
}
// A goldeneye close up: the drake with a peaked head that shines green, a round white spot by the bill and black lines over its white side, and
// the duck brown and grey with a white collar. In spring the drake throws its head back over its tail.
void golden(inout vec4 c, vec2 q, float hen, float salt, inout float glint) {
  float o = face_.x, S_ = 120.0, k = step(0.0, o) * 2.0 - 1.0, show_ = (1.0 - hen) * smoothstep(0.1, 0.4, uYear.w) * now_(12.0, salt, 0.6, 0.22), wag = 0.012 * now_(10.0, salt + 2.0, 0.5, 0.15) * sin(uTime * 23.0);
  float turn_ = 0.8 * mood_(3.7, salt) * (1.0 - show_), ho = cos(turn_), hs = sin(turn_);
  vec2 head = vec2(o * ho - face_.y * hs, face_.y * ho + o * hs), h = mix(body_(0.17, 0.0, 0.195), body_(-0.03, 0.0, 0.215), show_);
  vec2 nod = vec2(1.0, mix(-0.12, 3.0, show_)), bill = vec2(head.x * nod.x, nod.y - 0.3 * max(-head.y, 0.0) * (1.0 - show_)) / length(nod);
  float hind = smoothstep(0.15, 0.4, head.y), beak = rod(q, h + bill * 0.04, h + bill * 0.118, vec2(0.023, 0.0105)), at_ = dot(q - h, bill);
  vec3 horn = mix(vec3(0.03), mix(vec3(0.05), vec3(0.75, 0.42, 0.1), smoothstep(0.092, 0.097, at_) * smoothstep(0.114, 0.111, at_)), hen);
  lay(c, horn, ink_(beak) * hind);
  flesh(q, body_(-0.12, 0.0, 0.04), body_(0.09, 0.0, 0.045), vec2(0.088, 0.1), S_);
  flesh(q, body_(-0.13, 0.0, 0.065), body_(-0.27, 0.0, 0.085 + wag), vec2(0.055, 0.01), S_);
  flesh(q, body_(-0.06, 0.0, 0.07), body_(0.02, 0.0, 0.075), vec2(0.082, 0.085), S_);
  flesh(q, body_(0.12, 0.0, 0.05), body_(0.15, 0.0, 0.1), vec2(0.082, 0.056), S_);
  flesh(q, body_(0.14, 0.0, 0.1), h, vec2(0.05, 0.045), S_);
  flesh(q, h + vec2(-0.012 * head.x, -0.008), h + vec2(0.014 * head.x, -0.008), vec2(0.058, 0.05), S_);
  flesh(q, h + vec2(-0.012 * head.x, 0.0), h + vec2(0.006 * head.x, 0.038), vec2(0.058, 0.034), S_);
  float whole = ink_(skin_(c, vec3(0.9), S_, 0.0, lap));
  float grain = noise(q * vec2(95.0, 120.0)) - 0.5, u = q.x * k / max(abs(o), 0.4), near_ = smoothstep(0.02, 0.008, lap);
  vec4 scale_ = plume(vec2((0.13 - u) * 24.0 + 8.0 * q.y, q.y * 32.0));
  // The body: white with a black back, or grey with paler edges to its feathers.
  float back = smoothstep(0.104, 0.112, q.y - 0.1 * max(-u - 0.06, 0.0) + 0.075 * smoothstep(-0.13, -0.2, u)), bars = smoothstep(0.1, 0.3, abs(fract((u + 0.75 * q.y) * 27.0) - 0.5)) ;
  vec3 drake = mix(vec3(0.88, 0.88, 0.86) * (1.0 + 0.08 * grain), vec3(0.025, 0.026, 0.03) * (1.0 + grain), max(back, (1.0 - bars) * smoothstep(0.072, 0.082, q.y) * step(-0.14, u) * step(u, 0.07) * near_));
  vec3 duck_ = mix(vec3(0.36, 0.365, 0.375), vec3(0.25, 0.25, 0.26), smoothstep(0.08, 0.13, q.y)) * mix(1.0, (0.65 + 0.35 * scale_.w) * (0.9 + 0.2 * scale_.z) + 0.35 * smoothstep(0.22, 0.05, scale_.x), near_);
  duck_ = mix(duck_, vec3(0.82), 0.9 * smoothstep(0.35, 0.6, abs(o)) * ink_(blob(vec2(u, q.y), vec2(-0.06, 0.084 + 0.004 * sin(u * 160.0)), vec2(0.062, 0.0095))));
  vec3 stuff = mix(drake, duck_, hen);
  // The neck and the head.
  float far_ = length((q - h) / vec2(1.0, 1.15)), neck_ = q.y - mix(0.0, 0.1, show_);
  float up_ = smoothstep(0.088, 0.076, far_) * smoothstep(0.128, 0.138, mix(q.y, 0.2, show_));
  vec3 g = own_(head), dark_ = mix(vec3(0.012, 0.03, 0.024), vec3(0.02, 0.15, 0.09), smoothstep(0.1, 0.8, g.z) * (0.5 + 0.5 * g.x)) + vec3(0.03, 0.01, 0.05) * smoothstep(0.2, -0.5, g.z), brown = vec3(0.21, 0.115, 0.065) * (1.0 + 0.35 * grain);
  stuff = mix(stuff, vec3(0.84), hen * smoothstep(0.1, 0.112, q.y) * max(smoothstep(0.075, 0.09, u), smoothstep(0.7, 0.4, abs(o)) * step(face_.y, 0.0)) * (1.0 - show_));
  stuff = mix(stuff, mix(dark_, brown, hen), up_);
  float spot = k * step(0.35, abs(head.x)) * sign(head.x) * k + (1.0 - step(0.35, abs(head.x))) * sign((q.x - h.x) * head.y + 1e-5);
  vec2 at = q - h - vec2(0.041 * head.x + spot * 0.036 * head.y, -0.016);
  stuff = mix(stuff, vec3(0.93), (1.0 - hen) * (1.0 - show_) * ink_(length(at / vec2(0.5 + 0.5 * abs(head.x), 1.15)) - 0.0145) * smoothstep(0.0, 0.01, spot * 0.036 * head.x - 0.041 * head.y));
  c.rgb = mix(c.rgb, stuff * c.a, whole);
  lay(c, horn, ink_(beak) * (1.0 - hind));
  gaze(c, q - h, head, vec3(0.024, 0.044, 0.016 + 0.01 * show_), 0.0078, mix(vec3(0.95, 0.7, 0.1), vec3(0.88, 0.8, 0.5), hen), 0.42, glint);
}
`;
const SWANS_ = `float of_ = mix(1.0, 0.42, young); lap /= of_; cob(one_, q / of_, B.y, young, salt, glint); lap *= of_;`;
const FOWL_ = `// It tips over and goes under head first.
    float tip = 0.9 * B.y * o, a_ = cos(tip), b_ = sin(tip);
    vec2 w = q + vec2(0.0, 0.16 * B.y);
    w = vec2(w.x * a_ - w.y * b_, w.y * a_ + w.x * b_);
    if (kind < 2.5) loon(one_, w, salt, glint);
    else golden(one_, q, step(0.25, fract(B.x)), salt, glint);`;
const SHAPES = `uniform vec4 uSwimA[${SWIMS}], uSwimB[${SWIMS}];
uniform float uSwimC[${SWIMS}], uSwims;
float lap;
// A part of a bird that is round at both ends, as thick as ends says there.
float rod(vec2 q, vec2 a, vec2 b, vec2 ends) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0);
  return length(w - v * t) - mix(ends.x, ends.y, t);
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void ink(inout vec4 c, vec3 stuff, float d) { lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0)); }
void mark(inout vec4 c, vec3 stuff, float d) { c.rgb = mix(c.rgb, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * c.a); }
`;
/** The program for the swans and their young, or else for the diver and the goldeneyes. It lays them over the simple picture of the rest, which it
 *  reads from uFowl. */
export const closeSwim = (swans: boolean) => SHAPES + COAT + BODY + (swans ? COB : FOWL) + `void main() {
  vec4 c = texelFetch(uFowl, ivec2(gl_FragCoord.xy), 0);
  vec2 at = vAt;
  float closer = close_up();
  oColour = c;
  if (at.y > SHORE || closer <= 0.0) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  float deep_ = (SHORE - at.y) / (1.0 + uHead.y * HEAD_UP);
  vec3 bright = mix(low, top, 0.18) * 1.12, dull = mix(top, low, 0.2) * 0.5;
  for (int i = 0; i < ${SWIMS}; i++) {
    if (float(i) >= uSwims) break;
    vec4 A = uSwimA[i], B = uSwimB[i];
    vec2 r = vec2(at.x * uWide - A.x, at.y - A.y);
    if (max(abs(r.x), abs(r.y)) > 1.3 * A.z) continue;
    float s = sin(A.w), o = cos(A.w), kind = floor(B.x);
    if (kind < 1.5 ? ${swans ? "false" : "true"} : ${swans ? "true" : "false"}) continue;
    float px = uPixel / A.z;
    float size = kind < 0.5 ? 1.0 : kind < 1.5 ? 0.45 : kind < 2.5 ? 0.62 : 0.42;
    if (kind > 1.5 && kind < 2.5 && B.y > 0.98) continue;
    // The bird, or under the water's edge its mirror image, that the ripples break up.
    vec2 q = r / A.z;
    bool wet = q.y < 0.0;
    float shake = wet ? (noise(vec2(q.x * 2.0, q.y * 9.0 + steadily(60.0))) - 0.5) * (0.03 + 0.25 * uFall.z) * min(1.0, -q.y * 5.0) : 0.0;
    q = vec2(q.x + shake, abs(q.y));
    float rock = 0.03 * sin(inTime(1.3) + float(i) * 2.0) * (0.3 + 2.0 * uFall.z);
    q.y += rock * q.x;
    if (max(abs(q.x), q.y) > 1.25) continue;
    lap = px * 1.2;
    // The lamp is in front of the camera and shines through the edges and on the back.
    vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day);
    float seen_ = B.w * (wet ? 0.8 * (1.0 - 0.6 * uFall.z) * (1.0 - 0.5 * uFall.x) * (1.0 - 0.5 * smoothstep(0.0, 0.9, q.y)) : 1.0);
    vec4 one_ = vec4(0.0);
    float glint = 0.0, young = step(0.5, kind) * step(kind, 1.5), salt = kind > 1.5 && kind < 2.5 ? 21.0 : uSwimC[i];
    face_ = vec2(o, s); nap_ = vec3(0.0, 0.0, 1.0);
    ${swans ? SWANS_ : FOWL_}
    if (one_.a < 0.004) continue;
    vec3 stuff = one_.rgb / one_.a, n = normalize(nap_);
    // Light comes from the sun or the moon, from the sky above, and up from the bright water.
    vec2 lamp = (dark > 0.5 ? vec2(uLuna.x * uWide, uLuna.y) : vec2(sun.x * uWide, sun.y)) - A.xy;
    float far_ = length(lamp), side = dot(n.xy, vec2(sideOf(lamp.x), lamp.y) / max(far_, 1e-3)), behind_ = smoothstep(1.0, 2.6, abs(lamp.x)), wash = smoothstep(0.0, -0.8, n.y);
    vec3 col = stuff * (amb * (0.84 + 0.3 * n.y) + dull * 0.3 * wash + key * (0.06 + 0.5 * smoothstep(-0.3, 1.0, side) + 0.4 * behind_ * max(n.z, 0.0)) + silver * (0.16 + 0.3 * max(side, 0.0)));
    col += (stuff * 0.7 + 0.04) * (key + silver * 0.4) * smoothstep(0.5, 0.95, 1.0 - n.z) * smoothstep(0.0, 0.8, side) * 0.35 * (1.0 - behind_);
    // It is wet and dark where the water reaches up on it.
    col *= 0.7 + 0.3 * smoothstep(0.0, 0.05 * size, q.y - 0.02 * size + 0.04 * size * noise(vec2(q.x * 11.0 / size + inTime(0.6), 9.0)));
    col = mix(col, low * 0.85 + amb * 0.6 + key * 0.35, min(glint, 1.0) * 0.9);
    if (wet) col = mix(col * 0.72, dull, 0.18);
    lay(c, col, one_.a * seen_ * closer);
    // A thin bright line lies on the water along its side.
    if (wet) lay(c, bright, 0.4 * one_.a * B.w * closer * exp(-pow((q.y - 0.008 * size * (0.3 + 1.6 * noise(vec2(q.x * 17.0 + inTime(0.7), 4.0)))) / (0.005 * size + lap * 0.4), 2.0)));
  }
  oColour = c;
}
`;
