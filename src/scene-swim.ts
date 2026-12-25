/** As many that swim are drawn at once at most. */
export const SWIMS = 12;

/** The birds that swim on the lake, as `swimmers.ts` places them, with their mirror images and the waves they leave. All of them are
 *  lower than one's own eyes, so all of it lies under the horizon.
 *  uSwimA: across and up in the picture where it meets the water, in picture heights, how long a metre is there, and the way it swims.
 *  uSwimB: what it is, how far its neck is down or it has gone under, how fast it swims, and how much of it shows.
 *  uSwimC: how long ago it broke the water, in seconds. */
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
vec4 swims(vec2 at) {
  vec4 c = vec4(0.0);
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
    vec4 one_ = vec4(0.0);
    if (kind < 0.5) swan(one_, q, o, B.y, 0.0);
    else if (kind < 1.5) swan(one_, q / 0.42, o, B.y, 1.0);
    else if (kind < 2.5) {
      // It tips over and goes under head first.
      float tip = 0.9 * B.y * o, a_ = cos(tip), b_ = sin(tip);
      vec2 w = q + vec2(0.0, 0.16 * B.y);
      diver(one_, vec2(w.x * a_ - w.y * b_, w.y * a_ + w.x * b_), o);
    } else duck(one_, q, o, step(0.25, fract(B.x)));
    if (one_.a < 0.004) continue;
    vec3 stuff = one_.rgb / one_.a;
    // The lamp is in front of the camera and shines through the edges and on the back.
    vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day);
    vec3 col = stuff * (amb * 1.15 + key * (0.24 + 0.5 * smoothstep(0.1, 0.5, q.y / size)) + silver * 0.3);
    if (wet) col = mix(col * 0.72, dull, 0.18);
    lay(c, col, one_.a * B.w * (wet ? 0.8 * (1.0 - 0.6 * uFall.z) * (1.0 - 0.5 * uFall.x) * (1.0 - 0.5 * smoothstep(0.0, 0.9, q.y)) : 1.0));
  }
  return c;
}
`;
