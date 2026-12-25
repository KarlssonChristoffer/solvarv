/** As many animals are drawn at once at most. */
export const WILDS = 28;

/** In three parts, in the order that `wildlife.ts` and `insects.ts` have them, each in front of those before it: `ground`, the owls and the squirrels, `birds` and `insects`.
 *  The animals in the trees: squirrels, small birds, crows, a woodpecker and an owl, as `wildlife.ts`
 *  places them, and the insects, as `insects.ts` does. Each is a few soft shapes in its own colours, drawn in its own measure: the nose along
 *  +x, the back along +y, its feet at 0, 0, and about 1 long.
 *  uWildA: across and up in the picture, both in picture heights, how long it is, and which way its nose points.
 *  uWildB: what it is, which side its back is, its limbs, and how much it flies or sits up.
 *  uWildC: how far the wind moves what it sits on, where that stands, that tree's own number, and how much of it shows.
 *  uWildD: the stem it is behind, from it to the stem's middle and half as wide as that, or instead of the
 *  latter, below 0, how far under the horizon the ground is where it goes among the plants, how it holds its head or tail, and its coat. */
export const WILD = `uniform vec4 uWildA[${WILDS}], uWildB[${WILDS}], uWildC[${WILDS}], uWildD[${WILDS}];
uniform float uWilds;
float lap;  // a pixel, in the animal's own measure
float skin; // how far this place is from the nearest edge of what is drawn so far, below 0 inside
// A limb or a body: round at both ends, as thick as ends says there.
float rod(vec2 q, vec2 a, vec2 b, vec2 ends) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0);
  return length(w - v * t) - mix(ends.x, ends.y, t);
}
// A wing, from the shoulder to its tip and as broad as that: straight in front, rounded behind and at
// the tip. Returns how far off its edge is, how far out along it, 0 to 1, and how far behind its front edge.
vec3 wing(vec2 q, vec2 a, vec2 b, float broad) {
  vec2 v = b - a, w = q - a;
  float far_ = max(length(v), 0.05), u = dot(w, v) / (far_ * far_), back_ = -(w.x * v.y - w.y * v.x) / far_ * (v.y < 0.0 ? -1.0 : 1.0) + 0.05;
  float here = broad * sqrt(max(0.0, 1.0 - pow(clamp(u, 0.0, 1.0), 3.0)));
  return vec3(max(max(back_ - here, broad * 0.35 * u * u - back_), max(-u, u - 1.0) * far_), u, back_);
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void ink(inout vec4 c, vec3 stuff, float d) { skin = min(skin, d); lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0)); }
// A mark on what is drawn already: it colours that and covers no more.
void mark(inout vec4 c, vec3 stuff, float d) { c.rgb = mix(c.rgb, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * c.a); }

//<ground
void squirrel(inout vec4 c, vec2 q, float run, float sits, float look) {
  // Red in summer, and greyer in its winter coat.
  vec3 fur = mix(vec3(0.56, 0.235, 0.085), vec3(0.42, 0.265, 0.18), uYear.x), dun = fur * 0.62;
  float hair = noise(q * vec2(34.0, 46.0)) - 0.5;
  // The tail: a plume that streams out behind it as it runs, and stands up along its back as it sits.
  vec2 t0 = mix(vec2(-0.27, 0.17), vec2(-0.2, 0.08), sits), t1 = mix(vec2(-0.55, 0.2 + 0.07 * run), vec2(-0.42, 0.26), sits);
  vec2 t2 = mix(vec2(-0.82, 0.27 + 0.1 * look), vec2(-0.36, 0.56 + 0.03 * look), sits), t3 = mix(vec2(-1.0, 0.33 + 0.2 * look), vec2(-0.47 - 0.06 * look, 0.74), sits);
  float tail = min(rod(q, t0, t1, vec2(0.06, 0.125)), min(rod(q, t1, t2, vec2(0.125, 0.145)), rod(q, t2, t3, vec2(0.145, 0.05))));
  ink(c, fur * (0.8 + 0.5 * hair), tail + 0.05 * hair);
  mark(c, dun, tail + 0.095);
  vec2 rump = mix(vec2(-0.17, 0.17), vec2(-0.05, 0.16), sits), chest = mix(vec2(0.17, 0.2), vec2(0.05, 0.4), sits), head = mix(vec2(0.37, 0.29), vec2(0.13, 0.57), sits);
  // The legs on the far side go the other way from those on the near side.
  ink(c, dun, rod(q, chest - vec2(0.0, 0.05), mix(vec2(0.24 - 0.17 * run, 0.0), head + vec2(0.1, -0.13), sits), vec2(0.045, 0.02)));
  ink(c, dun, rod(q, rump - vec2(0.0, 0.06), vec2(mix(-0.14 + 0.17 * run, 0.1, sits), 0.0), vec2(0.06, 0.022)));
  float body = min(rod(q, rump, chest, vec2(0.155, 0.11)), rod(q, chest, head, vec2(0.1, 0.09)));
  ink(c, fur * (1.0 + 0.3 * hair), body);
  // The belly and the throat are white.
  vec2 under_ = mix(vec2(0.02, -0.105), vec2(0.105, -0.01), sits);
  mark(c, vec3(0.86, 0.8, 0.7), rod(q, rump + under_ * 1.3, chest + under_, vec2(0.035, 0.055)));
  ink(c, fur, rod(q, rump - vec2(0.02, 0.05), vec2(mix(-0.24 - 0.17 * run, 0.06, sits), 0.01), vec2(0.085, 0.025)));
  ink(c, fur, rod(q, chest - vec2(0.0, 0.04), mix(vec2(0.3 + 0.17 * run, 0.0), head + vec2(0.13, -0.1), sits), vec2(0.045, 0.02)));
  mark(c, dun, abs(blob(q, rump + vec2(0.01, -0.03), vec2(0.13, 0.12))) - 0.008);
  // Its round head, with a short nose and the tufts on its ears.
  ink(c, fur * 1.05, min(blob(q, head, vec2(0.12, 0.112)), rod(q, head, head + vec2(0.105, -0.035), vec2(0.08, 0.042))));
  ink(c, dun, min(rod(q, head + vec2(-0.045, 0.08), head + vec2(-0.06, 0.145), vec2(0.036, 0.024)), rod(q, head + vec2(-0.06, 0.145), head + vec2(-0.075, 0.205), vec2(0.014, 0.004))));
  if (sits > 0.5) ink(c, vec3(0.3, 0.17, 0.08), blob(q, head + vec2(0.17, -0.09), vec2(0.045, 0.055)));
  mark(c, vec3(0.02), blob(q, head + vec2(0.045, 0.02), vec2(0.026)));
}
//ground>
//<birds

void songbird(inout vec4 c, vec2 q, float beat, float flies, float look, float coat, float pecks) {
  // Seen from the side as it flies by, or from behind and before as it goes away or comes, by look: then it is short, with a wing out to each side.
  float end_ = flies * look;
  vec2 w_ = q;
  q.x /= 1.0 - 0.6 * end_;
  vec3 back_ = vec3(0.3, 0.36, 0.2), front_ = vec3(0.86, 0.72, 0.16), cap = vec3(0.04, 0.04, 0.06), wing_ = vec3(0.24, 0.31, 0.38), cheek = vec3(0.9), bar = vec3(0.8);
  if (coat > 0.5) { back_ = vec3(0.42, 0.45, 0.5); front_ = vec3(0.86, 0.24, 0.16); wing_ = vec3(0.07, 0.07, 0.1); cheek = front_; }
  if (coat > 1.5) { back_ = vec3(0.4, 0.26, 0.17); front_ = vec3(0.74, 0.42, 0.3); cap = vec3(0.34, 0.43, 0.52); wing_ = vec3(0.13, 0.1, 0.09); cheek = front_; bar = vec3(0.92); }
  // The crow of the north is grey, with a black head, wings and tail.
  if (coat > 2.5) { back_ = front_ = vec3(0.36, 0.36, 0.38); cap = wing_ = cheek = bar = vec3(0.035, 0.035, 0.05); }
  if (pecks > 0.5) { back_ = vec3(0.04, 0.04, 0.05); front_ = vec3(0.82, 0.77, 0.68); cap = back_; wing_ = back_; cheek = vec3(0.92); bar = vec3(0.92); }
  float up = 0.02 * look;
  vec2 rump = mix(vec2(-0.13, 0.24), vec2(-0.2, 0.0), flies), breast = mix(vec2(0.07, 0.31), vec2(0.1, 0.0), flies), head = mix(vec2(0.17, 0.5 + up), vec2(0.31, 0.04), flies);
  vec2 tip = mix(vec2(-0.55, 0.06), vec2(-0.62, 0.0), flies), nose = head + vec2(0.11 + 0.012 * look, 0.0), bill = nose + vec2(0.1, -0.025);
  // A woodpecker holds on to the bark with its tail against it, and strikes with its whole head.
  if (pecks > 0.5 && flies < 0.5) {
    float strike = 0.04 * look;
    rump = vec2(-0.2, 0.17); breast = vec2(0.1, 0.23); head = vec2(0.33, 0.24 - strike); tip = vec2(-0.55, 0.0); nose = head + vec2(0.04, -0.08); bill = head + vec2(0.06, -0.22);
  } else if (flies < 0.5) {
    ink(c, vec3(0.2, 0.14, 0.12), min(rod(q, vec2(-0.02, 0.18), vec2(0.0), vec2(0.012)), rod(q, vec2(0.05, 0.18), vec2(0.06, 0.0), vec2(0.012))));
  }
  // A wing is as long all through its beat. One looks up at it a little, so the near one hangs lower and the far one higher.
  vec2 arm = vec2(0.08 - 0.06 * end_, 0.05);
  float level = sqrt(1.0 - 0.8 * beat * beat), out_ = 0.72 * level * end_, hang = 0.26 * level * (1.0 - end_), back2 = -0.17 * (1.0 - end_);
  float broad = (coat > 2.5 ? 0.32 : 0.27) * (1.0 - 0.62 * end_);
  if (flies > 0.5) ink(c, wing_ * 0.7, wing(w_, arm, arm + vec2(back2 + 0.1 * (1.0 - end_) - out_, 0.64 * beat + hang), broad).x);
  ink(c, wing_, rod(q, rump, tip, vec2(0.065, 0.045)));
  float body = min(rod(q, rump, breast, vec2(0.12, 0.155)), rod(q, breast, head, vec2(0.13, 0.115)));
  ink(c, back_, body);
  // Its front, from the throat down under the belly.
  vec2 down = flies > 0.5 || pecks > 0.5 ? vec2(0.02, -0.1) : vec2(0.075, -0.06);
  mark(c, front_, rod(q, rump + down, breast + down, vec2(0.08, 0.13)));
  if (coat < 0.5 && pecks < 0.5) mark(c, cap, rod(q, rump + down * 1.5, breast + down * 1.6, vec2(0.02, 0.035)));
  if (pecks > 0.5) mark(c, vec3(0.8, 0.08, 0.06), blob(q, rump + vec2(-0.05, -0.05), vec2(0.11, 0.09)));
  ink(c, cap, blob(q, head, vec2(0.13, 0.12)));
  mark(c, cheek, blob(q, head + vec2(0.0, -0.045), vec2(0.075, 0.05)));
  if (pecks > 0.5) mark(c, vec3(0.8, 0.08, 0.06), blob(q, head + vec2(-0.05, 0.1), vec2(0.07, 0.045)));
  ink(c, vec3(0.13, 0.12, 0.12), rod(q, nose, bill, vec2(0.035, 0.008)));
  if (flies > 0.5) {
    vec3 near_ = wing(w_, arm, arm + vec2(back2 + out_, 0.64 * beat - hang), broad);
    ink(c, wing_, near_.x);
    mark(c, bar, max(near_.x, abs(near_.z - 0.13) - (coat > 2.5 ? 0.0 : 0.02)));
  } else {
    vec2 fold = mix(rump, breast, 0.6) + vec2(-0.03, 0.04), end = mix(rump, tip, 0.45);
    mark(c, wing_, rod(q, fold, end, vec2(0.085, 0.03)));
    mark(c, bar, rod(q, fold + vec2(-0.05, 0.05), fold + vec2(0.01, -0.07), vec2(pecks > 0.5 ? 0.045 : 0.02)));
  }
  mark(c, vec3(0.01), blob(q, head + vec2(0.045, 0.02), vec2(0.022)));
}
//birds>
//<ground

// Returns how much of it is an eye that catches the light.
float owl(inout vec4 c, vec2 q, float beat, float flies, float look) {
  vec3 bark = vec3(0.4, 0.29, 0.18), pale_ = vec3(0.74, 0.56, 0.34), dun = vec3(0.12, 0.085, 0.06);
  float fleck = noise(q * vec2(40.0, 15.0));
  if (flies > 0.5) {
    // Long broad wings, pale under, with a dark mark at the wrist and dark bars toward the tip.
    vec2 arm = vec2(0.06, 0.05);
    ink(c, bark * 0.6, wing(q, arm, arm + vec2(0.16 - 0.3 * (1.0 - abs(beat)), 0.86 * beat + 0.1), 0.38 * (0.3 + 0.7 * abs(beat))).x);
    ink(c, bark, rod(q, vec2(-0.2, 0.0), vec2(-0.44, -0.02), vec2(0.115, 0.05)));
    ink(c, mix(bark, pale_, fleck), rod(q, vec2(-0.2, 0.0), vec2(0.14, 0.03), vec2(0.1, 0.165)));
    vec3 near_ = wing(q, arm - vec2(0.03, 0.0), arm + vec2(-0.16 - 0.45 * (1.0 - abs(beat)), 0.92 * beat + 0.04), 0.42 * (0.3 + 0.7 * abs(beat)));
    ink(c, mix(bark, pale_, 0.55) * (1.0 - 0.6 * smoothstep(0.55, 0.7, near_.y) * smoothstep(-0.1, 0.5, sin(near_.y * 34.0))), near_.x);
    mark(c, bark * 0.7, max(near_.x, abs(near_.z - 0.02) - 0.03));
    mark(c, dun, blob(near_.yz, vec2(0.5, 0.02), vec2(0.09, 0.07)));
    ink(c, bark, blob(q, vec2(0.27, 0.07), vec2(0.17, 0.165)));
    mark(c, pale_, blob(q, vec2(0.37, 0.055), vec2(0.075, 0.125)));
    float eye = blob(q, vec2(0.37, 0.09), vec2(0.03, 0.034));
    mark(c, vec3(1.0, 0.45, 0.04), eye);
    return clamp(0.5 - eye / lap, 0.0, 1.0);
  }
  // It sits upright and looks this way: a slim body, streaked, under a round face with two long ears.
  ink(c, bark * 0.75, rod(q, vec2(0.0, 0.15), vec2(0.0, -0.12), vec2(0.09, 0.06)));
  ink(c, bark, blob(q, vec2(0.0, 0.36), vec2(0.235, 0.4)));
  mark(c, mix(pale_, dun, smoothstep(0.55, 0.75, fleck)), blob(q, vec2(0.0, 0.34), vec2(0.15, 0.34)));
  ink(c, pale_ * 0.8, min(blob(q, vec2(-0.07, 0.015), vec2(0.045, 0.03)), blob(q, vec2(0.07, 0.015), vec2(0.045, 0.03))));
  float turn = 0.075 * look, lean = 0.03 * look;
  vec2 f = q - vec2(turn * 0.4, 0.74);
  f = vec2(f.x + f.y * lean * 2.0, f.y);
  ink(c, bark * 0.8, min(rod(f, vec2(-0.09, 0.1), vec2(-0.14, 0.32), vec2(0.05, 0.012)), rod(f, vec2(0.09, 0.1), vec2(0.14, 0.32), vec2(0.05, 0.012))));
  ink(c, bark, blob(f, vec2(0.0), vec2(0.205, 0.18)));
  // Its face is two discs, each with a dark rim, and between the eyes a pale cross.
  vec2 g = vec2(abs(f.x - turn) - 0.078, f.y);
  float disc = blob(g, vec2(0.0), vec2(0.092, 0.135));
  mark(c, dun, disc - 0.018);
  mark(c, vec3(0.8, 0.5, 0.24), disc);
  mark(c, vec3(0.88, 0.82, 0.72), rod(vec2(abs(f.x - turn), f.y), vec2(0.01, -0.05), vec2(0.045, 0.09), vec2(0.015)));
  mark(c, dun, rod(f - vec2(turn, 0.0), vec2(0.0, -0.01), vec2(0.0, -0.065), vec2(0.018, 0.008)));
  float open_ = 1.0 - 0.9 * beat, eye = blob(g, vec2(0.004, 0.012), vec2(0.045, 0.045 * open_));
  mark(c, dun, eye - 0.012);
  mark(c, vec3(1.0, 0.42, 0.03), eye);
  float dot_ = blob(g, vec2(0.004, 0.012), vec2(0.021, 0.021 * open_));
  mark(c, vec3(0.0), dot_);
  return clamp(0.5 - eye / lap, 0.0, 1.0) * clamp(0.5 + dot_ / lap, 0.0, 1.0);
}

//ground>
//<insects
// Something thin that one sees through, as an insect's wing.
void veiled(inout vec4 c, vec3 stuff, float d, float on) { lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * on); }
void insect(inout vec4 c, vec2 q, float kind, float beat, float coat) {
  if (kind < 4.5) {
    // A butterfly or a moth, from behind: two pairs of wings that open and shut, dark round the edge.
    vec3 ink_ = vec3(0.92, 0.88, 0.2), rim_ = vec3(0.75, 0.68, 0.12), spot_ = vec3(0.95, 0.5, 0.08);
    if (coat > 0.5) { ink_ = vec3(0.9, 0.36, 0.06); rim_ = vec3(0.1, 0.06, 0.05); spot_ = vec3(0.08, 0.05, 0.04); }
    if (coat > 1.5) { ink_ = vec3(0.32, 0.5, 0.95); rim_ = vec3(0.85, 0.88, 0.95); spot_ = ink_; }
    if (coat > 2.5) { ink_ = vec3(0.6, 0.5, 0.38); rim_ = vec3(0.36, 0.28, 0.2); spot_ = rim_; }
    float open_ = 0.16 + 0.84 * beat;
    vec2 g = vec2(abs(q.x) / open_, q.y - 0.12 * (1.0 - open_));
    float d = min(rod(g, vec2(0.02, 0.04), vec2(0.36, 0.25), vec2(0.05, 0.16)), rod(g, vec2(0.02, -0.02), vec2(0.2, -0.2), vec2(0.06, 0.15))) * mix(open_, 1.0, 0.4);
    ink(c, rim_, d);
    mark(c, ink_, d + 0.04);
    mark(c, spot_, min(blob(g, vec2(0.36, 0.33), vec2(0.045, 0.04)), min(blob(g, vec2(0.22, 0.22), vec2(0.04, 0.035)), blob(g, vec2(0.08, -0.08), vec2(0.07, 0.06)))));
    ink(c, vec3(0.12, 0.09, 0.07), rod(q, vec2(0.0, -0.2), vec2(0.0, 0.2), vec2(0.025, 0.04)));
  } else if (kind < 5.5) {
    // A dragonfly: a long thin body in rings, a head that is all eyes, and four clear wings that whirr.
    vec3 body = coat < 0.5 ? vec3(0.1, 0.42, 0.8) : vec3(0.72, 0.2, 0.06);
    vec3 clear_ = vec3(0.75, 0.82, 0.86);
    veiled(c, clear_, min(rod(q, vec2(0.1, 0.03), vec2(0.16, 0.4 * beat + 0.12), vec2(0.03, 0.06)), rod(q, vec2(0.0, 0.03), vec2(-0.1, -0.38 * beat + 0.12), vec2(0.03, 0.065))), 0.35);
    ink(c, body * (0.55 + 0.45 * step(0.0, sin(q.x * 62.0))), rod(q, vec2(0.05, 0.0), vec2(-0.55, -0.02), vec2(0.035, 0.026)));
    ink(c, body * 0.55, blob(q, vec2(0.1, 0.0), vec2(0.11, 0.075)));
    ink(c, mix(body, vec3(0.2, 0.4, 0.15), 0.5), blob(q, vec2(0.24, 0.0), vec2(0.055, 0.06)));
    veiled(c, clear_, min(rod(q, vec2(0.1, 0.03), vec2(0.05, 0.42 * beat + 0.1), vec2(0.03, 0.06)), rod(q, vec2(0.02, 0.03), vec2(-0.2, -0.4 * beat + 0.1), vec2(0.03, 0.065))), 0.5);
  } else if (kind < 6.5) {
    // A bumblebee: round and furry, black with a yellow collar and belt and a white end.
    float d = blob(q, vec2(0.0), vec2(0.42, 0.3)) + 0.05 * (noise(q * 24.0) - 0.5);
    vec3 fur = mix(vec3(0.05, 0.04, 0.04), vec3(0.95, 0.68, 0.08), max(step(abs(q.x - 0.2), 0.08), step(abs(q.x + 0.1), 0.07)));
    ink(c, mix(fur, vec3(0.9), step(q.x, -0.27)), d);
    veiled(c, vec3(0.75, 0.8, 0.84), rod(q, vec2(0.06, 0.24), vec2(-0.14, 0.42 + 0.2 * beat), vec2(0.05, 0.12)), 0.5);
  }
}
//insects>
void main() {
  vec4 c = vec4(0.0);
  bool known = false;
  for (int i = 0; i < ${WILDS}; i++) {
    if (float(i) >= uWilds) break;
    vec4 A = uWildA[i], C = uWildC[i];
    //<ground
    if (abs(uWildB[i].x - 1.5) > 1.0) continue;
    //ground>
    //<birds
    if (abs(uWildB[i].x - 1.5) < 1.0 || uWildB[i].x > 3.5) continue;
    //birds>
    //<insects
    if (uWildB[i].x < 3.5) continue;
    //insects>
    vec2 r = vec2(vAt.x * uWide, vAt.y) - A.xy;
    // Most of the picture is none of them: nothing is worked out there, not even the light.
    if (max(abs(r.x), abs(r.y)) > A.z * 1.25 + C.x * 1.6) continue;
    if (!known) { hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a; light(); known = true; }
    vec4 B = uWildB[i], D = uWildD[i];
    if (C.x > 0.0) r.x -= C.x * bent(C.y, C.z);
    float s = sin(A.w), o = cos(A.w);
    vec2 q = vec2(r.x * o + r.y * s, (r.y * o - r.x * s) * B.y) / A.z;
    lap = uPixel / A.z * 1.2; skin = 1.0;
    vec4 one_ = vec4(0.0);
    float eye = 0.0;
    //<insects
    if (B.x > 6.5) {
      // A glow-worm is only its light: a small green point, and what that lights in the grass round it.
      float far_ = length(q);
      lay(c, vec3(0.62, 1.0, 0.28), (exp(-far_ * far_ * 160.0) * 0.95 + exp(-far_ * 5.5) * 0.3 * smoothstep(1.0, 0.4, far_)) * B.z * C.w);
      continue;
    }
    insect(one_, q, B.x, B.z, D.w);
    //insects>
    //<ground
    if (B.x < 1.5) squirrel(one_, q, B.z, B.w, D.z);
    else eye = owl(one_, q, B.z, B.w, D.z);
    //ground>
    //<birds
    songbird(one_, q, B.z, B.w, D.z, D.w, step(2.5, B.x));
    //birds>
    if (one_.a < 0.004) continue;
    // Behind a stem it is seen only to the sides of it.
    float show = C.w * (D.y > 0.0 ? smoothstep(-0.7, 0.7, (abs(r.x - D.x) - D.y) / uPixel) : 1.0);
    if (D.y < 0.0) {
      // Down among the plants, those that stand nearer than it are in front of it.
      float e_ = 1.0 + uHead.y * HEAD_UP, down = SHORE - vAt.y, inl = down / e_, nearest = rowOf(-D.y), cover = 0.0;
      float Xg = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND;
      if (uYear.x < 0.5 && inl > 0.0) for (int k = 1; k < 3; k++) {
        vec4 g_;
        float row_ = rowOf(inl) + float(k);
        if (row_ > nearest) cover = max(cover, smoothstep(-1.0, 1.0, growth(Xg, down, row_, g_) / uPixel));
      }
      // Of the ferns and the bushes by the camp, those are in front of it that go on below its feet.
      vec2 foot_ = vec2(vAt.x, SHORE + D.y * (e_ + 0.1));
      cover = max(cover, smoothstep(0.75, 1.0, textureLod(uGrove, HERE(vAt), 0.0).a) * smoothstep(0.75, 1.0, textureLod(uGrove, foot_.y > uFrame.y ? HERE(foot_) : WHOLE(foot_), 0.0).a));
      // They reach to its belly. Its head and its back are over them, or one would see only bits of it.
      show *= 1.0 - cover * (1.0 - smoothstep(0.16, 0.26, q.y));
    }
    // The sun, and at night the moon, is in front of the camera: what one sees is in shade, with a bright edge toward the light.
    vec2 toSun = (dark > 0.5 ? vec2(uLuna.x * uWide, uLuna.y) : vec2(sun.x * uWide, sun.y)) - A.xy;
    float far_ = length(toSun), facing = dot(r, toSun / max(far_, 0.001)) / A.z;
    float edge_ = smoothstep(-0.075, -0.01, skin) * smoothstep(-0.1, 0.3, facing);
    vec3 stuff = one_.rgb / max(one_.a, 0.001);
    vec3 col = lit(stuff, 0.16 + 0.4 * smoothstep(-0.25, 0.45, facing)) + (stuff * 0.7 + 0.12) * key * edge_ * (0.5 + 0.9 * exp(-far_ * 1.5));
    // By night the camp fire lights those that are near it, from below, and the moon a little.
    float X = (fract(turnAt(A.x / uWide) + 0.5) - 0.5) * ROUND;
    vec2 toFire = vec2(HEARTH_X - asideOf(HEARTH_DEEP) - X, SHORE - HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP) - A.y);
    float near_ = exp(-dot(toFire, toFire) / 0.075);
    vec3 fire = hearth() * near_;
    col += stuff * fire * (0.75 + 0.5 * smoothstep(-0.5, 0.5, dot(r, normalize(toFire)) / A.z));
    col += stuff * uNight * dark * (0.5 + 0.6 * uLuna.z) * (0.5 + edge_);
    // Eyes throw back what light there is.
    col += eye * dark * vec3(1.0, 0.5, 0.08) * (0.2 + 0.5 * near_);
    lay(c, col, one_.a * show);
  }
  oColour = c;
}
`;
