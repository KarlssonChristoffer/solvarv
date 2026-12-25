/** The clouds, laid over the sky `c` at `p`. Part of the picture of a day: it needs what `WORLD` in
 *  scene-day.ts sets up (the noise, the light of the hour, uDeck, uKind, uAir, uFall), and is called
 *  from `sky`, once for a pixel, also for the lake's mirror. `q` is p with x in picture heights, `e`
 *  how high over the shore, 0 to 1, `near` the colour of the sky low down, `golden` how near sunrise
 *  or sunset it is, `side` how near the sun's side of the sky, `thin` 1 less the overcast.
 *
 *  Every layer is one field of thickness on a level plane, seen in perspective. All light comes from
 *  that thickness and from the way it slopes. Light is lost on its way through a cloud, so thin
 *  places glow with the sun or the moon behind them and thick ones stand dark. What slopes toward the
 *  lamp is lit and what slopes away is in shade. The noise gives its slope along with its value, so
 *  that costs no more readings.
 *  The low clouds stand up from their plane as well: see the rows in `clouds`. They are the largest part of it and a program of
 *  their own, `heap`, and so is the thunderhead, `storm`; the rest is in `sky`. */
export const CLOUDS = `
// Smooth noise as noise() gives it, and in y and z how fast it rises across and up.
vec3 slope(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  vec4 h = texelFetch(uHash, ivec2(i) & 255, 0);
  vec2 m = mix(h.xz, h.yw, u.x);
  return vec3(mix(m.x, m.y, u.y), d * vec2(mix(h.y - h.x, h.w - h.z, u.y), m.y - m.x));
}
const mat2 by_ = mat2(1.7, 1.25, -1.25, 1.7);
// Round lumps on round lumps with a crease where two meet, as on a heap cloud: about 0 on the whole,
// less in a crease, with the slope in y and z. Each size is turned a little, so that they do not line
// up. The creases are soft, and the small ones count for less in the slope, as light is spread inside
// a cloud and little of their shade is left. foot is how much of p one pixel covers: lumps smaller
// than that are left out.
vec3 lumps(vec2 p, float foot) {
  vec3 s = vec3(0.0); float amp = 0.47, lean = 1.0; mat2 turn_ = mat2(1.0);
  for (int i = 0; i < 4; i++) {
    float on = amp * (1.0 - smoothstep(0.2, 0.7, foot));
    if (on < 0.01) break;
    vec3 n = slope(p); n.x = n.x * 2.0 - 1.0;
    float r = sqrt(n.x * n.x + 0.03);
    s += on * vec3(r - 0.42, (n.yz * turn_) * n.x * 2.0 / r * lean);
    p = by_ * p + 11.7; turn_ = by_ * turn_;
    amp *= 0.61; foot *= 2.1; lean *= 0.55;
  }
  return s;
}
// How thick the low layer is at a place, before what is left clear is taken away. It grows, shrinks
// and parts as it goes: the smaller of its two sizes moves through the larger, and is pulled out of
// shape by it, so no heap is a plain blob.
vec3 mass(vec2 p) {
  vec3 s = slope(p), t = slope(p * 2.03 + s.yz * 0.4 * (1.0 - veil) + vec2(17.1, 5.3 + uRoam.z * 0.6));
  return vec3(s.x * 0.66 + t.x * 0.34, s.yz * 0.66 + t.yz * 0.69);
}
// Soft round lumps side by side, large and small, with gaps between: a sheet of stratocumulus from
// below. Each corner of a square has one, that ends before the next square, so four are enough.
float puffs(vec2 p) {
  vec2 i = floor(p), f = p - i; vec4 h = texelFetch(uHash, ivec2(i) & 255, 0); float s = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = f - vec2(k & 1, k >> 1) + (fract(h[k] * vec2(7.0, 13.0)) - 0.5) * 0.3;
    float d = max(0.0, 1.0 - dot(o, o) / 0.72); s += d * d * (0.45 + h[k]);
  }
  return s;
}
// Round heads of cloud, one before another: how far out, and in y and z which way the surface faces.
vec3 heads(vec2 p) {
  vec4 s = vec4(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 c = floor(p) + vec2(k % 3, k / 3) - 1.0; vec4 h = texelFetch(uHash, ivec2(c) & 255, 0);
    vec2 o = p - c - h.xw; float z = h.z - 0.25 - dot(o, o);
    s += exp(z * 8.0) * vec4(z, o, 1.0);
  }
  return s.xyz / s.w;
}
// A line in straight pieces with a bend at every whole number: the path of lightning.
float kink(float x, float s) { float i = floor(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), x - i) - 0.5; }
float jag(float e, float s) { return kink(e * 46.0 + s, 1.0) * 0.024 + kink(e * 130.0 + s, 2.0) * 0.009; }

// How much of what lies behind the clouds they hide here, 0 to 1: the sun is drawn behind them.
float shut;
void lay_(inout vec3 c, vec3 cloud, float on) { on = clamp(on, 0.0, 1.0); c = mix(c, cloud, on); shut = 1.0 - (1.0 - shut) * (1.0 - on); }


//<heap,storm
vec4 clouds(vec3 c, vec2 p, vec2 q, float e, vec3 near, float golden, float side, float thin) {
//heap,storm>
//<sky
vec3 clouds(vec3 c, vec2 p, vec2 q, float e, vec3 near, float golden, float side, float thin) {
//sky>
  shut = 0.0;
  float calm_ = 1.0 - uAir.w;
  float X = (p.x - 0.5) * uWide;
  // The way to the light from here. By day the sun is high whatever its place in the picture, so
  // the light falls from above and leans to its side. Low, it shines from the side. By night it is
  // the moon, or the sky straight up.
  // From straight behind us it comes from neither side: see sideOf.
  vec2 off_ = vec2(sun.x - p.x, uLuna.x - p.x) * uWide, ray = vec2(sideOf(off_.x), sun.y - p.y), moonray = vec2(sideOf(off_.y), uLuna.y - p.y);
  // Straight over a sun that is some way up, the way to it and the lean upward cancel. There the
  // light is left short instead of stretched to full length, so it falls flat on the clouds: at
  // full length it would turn from one side to the other in a thin strip, a line up from the sun.
  vec2 sunward = (ray + vec2(0.0, 1e-3)) / (length(ray + vec2(0.0, 1e-3)) + 0.5 * smoothstep(2.2, 3.2, abs(off_.x))) + vec2(0.0, 0.3 + 1.5 * smoothstep(2.0, 35.0, a));
  sunward /= sqrt(dot(sunward, sunward) + 0.12);
  // How much light the moon gives: none by day and none from under the horizon.
  float moonlit = uLuna.z * (1.0 - day) * smoothstep(SHORE - 0.01, SHORE + 0.05, uLuna.y);
  vec2 moonward = moonray / (length(moonray) + 0.08);
  vec2 l = mix(sunward, mix(vec2(0.0, 1.0), moonward, min(1.0, moonlit * 2.0)), dark);
  // The way to the lamp on a level layer, as east and north.
  vec2 lampward = mix(onLayer(sun.x, 1.0), onLayer(uLuna.x, 1.0), dark);
  // The light of a low sun on a cloud: the page's dusk colour at full strength, red with the sun on
  // the horizon, gold a little above it and white high up, and pinker the further from the sun.
  // The page's colour is only its hue: a dark dusk ink would make every sunset cloud brown.
  vec3 hue_ = mix(uDusk / max(max(uDusk.r, uDusk.g), max(uDusk.b, 0.02)), vec3(1.0, 0.7, 0.6), 0.3);
  vec3 beam = mix(hue_ * vec3(1.0, 0.84, 0.82), mix(hue_, vec3(1.0, 0.9, 0.72), 0.55), smoothstep(-2.0, 7.0, a));
  beam = mix(beam, vec3(1.0, 0.98, 0.95), smoothstep(7.0, 28.0, a)) * mix(vec3(1.0, 0.86, 0.93), vec3(1.0), side);
  // The shadow of the Earth comes up from behind and goes over the sky toward the sun: overhead
  // the light leaves the clouds first, and low down where the sun went under it stays the longest.
  // So a sunset goes out from one end to the other, and never all at once. late is the height of
  // the sun as the clouds just here have it.
  float ahead = side * (1.0 - smoothstep(0.0, 0.85, e)), late = a + 4.2 * ahead;
  // On its way out the light goes from orange through red to violet.
  beam = mix(beam, vec3(0.98, 0.40, 0.33), 0.8 * (1.0 - smoothstep(-3.5, 0.5, late)));
  beam = mix(beam, vec3(0.60, 0.29, 0.46), 0.9 * (1.0 - smoothstep(-8.0, -3.0, late)));
  // What the light does not reach is the blue grey of the sky overhead, not the orange low down.
  vec3 slate = mix(top, low, 0.2);
  slate = mix(slate, vec3(dot(slate, vec3(0.3, 0.55, 0.15))), 0.35) * 0.85;
  // In the twilight that sky is violet, and the clouds are only a little darker than it.
  float twilit = smoothstep(-16.0, -9.0, a) * (1.0 - smoothstep(-2.0, 4.0, a)) * thin;
  slate = mix(slate, mix(near, top, 0.45) * vec3(0.80, 0.72, 0.88), 0.85 * twilit);
  // High clouds keep the sun a good while after it has set for the lake, low ones a little while.
  float hi = smoothstep(-9.5, 0.5, late), dusk_ = golden * thin;
  // Drops throw most light on the way it was going. So what comes through a cloud is strongest close
  // round the lamp, and fades away from it. These are the sun's and the moon's before any is lost.
  float dSun = length(vec2(off_.x, ray.y)), dMoon = length(vec3(off_.y, moonray.y, 0.115 * thin)); // not at its strongest on the moon's own face
  vec3 through = mix(beam, vec3(1.0, 0.97, 0.9), 0.35 * side) * (exp(-dSun * 9.0) * 0.55 + exp(-dSun * 2.6) * mix(0.45, 0.55, veil)) * smoothstep(-6.0, 1.0, a);
  vec3 silver = (uNight * 0.45 + vec3(0.38, 0.41, 0.46)) * moonlit;
  through += silver * (exp(-dMoon * mix(8.0, 5.5, veil)) * mix(2.1, 1.1, veil) + exp(-dMoon * 3.3) * mix(1.15, 0.9, veil)) * (1.0 + veil);
  // What the light falls on is sunny, and the rest is dull: the grey of the sky all round.
  vec3 plain = mix(mix(near, top, 0.35), vec3(1.0, 0.99, 0.97), smoothstep(6.0, 25.0, a) * 0.85 * thin);
  vec3 under_ = mix(top, low, 0.45) * mix(mix(0.62, 0.86, smoothstep(5.0, 30.0, a)), 0.9, veil);
  under_ = mix(under_, slate * 0.8, dusk_);
  float risen = smoothstep(-7.5, 1.0, late);
  vec3 dull = mix(under_, vec3(dot(under_, vec3(0.34))), 0.45 * (1.0 - twilit)) * mix(vec3(0.9), vec3(0.95, 1.0, 1.07) * mix(1.0, 1.15, smoothstep(10.0, 35.0, a)), veil);
  // Low clouds stand a kilometre or two up, so the sun still reaches them for a little while after
  // it has set for the lake, from below and ever redder. Then they are in the shadow of the Earth.
  vec3 sunny = mix(plain, beam * 0.92, dusk_), sunlit = mix(dull * 1.1, sunny, mix(1.0, risen, golden));
  // A sun on the horizon shines in under the clouds.
  float reach_ = dusk_ * risen;
  // Then what is in the shade of a cloud has its light from the clouds and the sky round it, and they burn. Nothing up there is grey.
  dull = mix(dull, dull * 0.62 + beam * mix(0.36, 0.26, side), reach_ * 0.62 * (1.0 - 0.7 * veil));
  // Under a thunderstorm the day is darker.
  dull *= 1.0 - 0.3 * uKind.y; sunlit *= 1.0 - 0.22 * uKind.y;
  // By night the moon is what falls on them.
  dull += silver * 0.07; sunlit = mix(sunlit, dull + silver * 0.42, dark);
  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  //<heap
  vec3 heap = vec3(0.0); float full = 0.0;
  if (uDeck.x > 0.03 && uAir.w < 0.99) {
    // Seen from below, in perspective: R is how far off the pixel is on the plane of their bases,
    // counted in how high up that is, near enough. The plane is bent a little, so that no row is a ruled line.
    float turn_ = (uLook + X) / ROUND * TAU, off = 1.0 / (e + 0.14), R = pow(off, 1.15);
    R *= 1.0 + 0.05 * sin(turn_ * 3.0 + 4.0 * log(R));
    vec2 out_ = onLayer(p.x, 1.0), over_ = vec2(out_.y, -out_.x);
    vec2 drift = vec2(uDeck.w * 0.014 + uRoam.x, uRoam.x * -0.12) * 1.5 + uAir.zy;
    float foot = R * off * 1.8 * uPixel;
    // None of them stands before a thunderhead.
    float tow = X - stormAt(), base = 0.72 - 0.42 * uDeck.x - 0.2 * uDeck.x * uDeck.x * uDeck.x - 0.1 * veil + 0.08 * (1.0 - smoothstep(0.03, 0.2, uDeck.x)) + uKind.y * (0.3 + 0.5 * exp(-tow * tow * 8.0));
    vec3 haze = mix(c, mix(low, top, 0.2), max(dark, veil));
    // The underside, nearest to us.
    vec2 P = out_ * R * 1.5 + drift;
    vec3 M = mass(P);
    // Far off a heap's base is seen nearly edge on: a plain, narrow, dark band under it.
    float edgeOn = smoothstep(1.9, 3.2, R) * (1.0 - veil);
    float lace = dark * (1.0 - smoothstep(0.1, 0.4, uDeck.x));
    // It is a little smaller than what stands on it, or its end would stick out like a beak.
    float T = M.x - base - 0.45 * edgeOn - 0.15 + 0.15 * veil, amp = 0.32 - 0.2 * veil;
    // A whole cover has thicker and thinner places, wide ones.
    T += ((noise(P * 0.42 + 31.0) - 0.45) * 0.42 - (M.x - 0.5) * 0.6) * veil;
    float melt = min(1.0, veil * mix(1.2, 4.0, dark));
    if (T > -0.2 || veil > 0.0) {
      vec3 n = lumps((P - out_ * R * max(T, 0.0) * 0.25 * (1.0 - veil)) * 1.9 + 3.0, foot * 2.9);
      T += n.x * amp;
      if (veil > 0.0) {
        vec2 u = P * vec2(1.7, 2.1) + n.yz * 0.12;
        T += (mix(puffs(u) + 0.45 * puffs(by_ * u + 5.0), 0.9, smoothstep(0.05, 0.4, foot * 2.0)) - 0.8) * 0.75 * veil;
      }
      // A whole cover gets thin in places, but no hole is cut in it.
      T = mix(T, 0.5 * (T + sqrt(T * T + 0.14)), melt);
      vec2 g = (M.yz + n.yz * amp) * (1.0 - 0.6 * veil);
      float t = max(T, 0.0), on = (1.0 - exp(-t * 26.0)) * smoothstep(0.0, 0.05 + 0.2 * melt, T);
      on = max(on, smoothstep(0.5, 1.0, veil));
      float face = -dot(g, lampward) * 0.5, deep_ = exp(-t * mix(5.0, 3.6, veil));
      // Far off the base is a part of the side one sees, and as dark.
      vec3 k = mix(dull * mix(0.7 - 0.3 * veil, 0.95 + 0.1 * veil, deep_), sunlit, clamp(mix(0.85 * deep_ * mix(deep_, 1.0, 0.45 * (1.0 - veil)) + face * 0.45, (mix(0.75, 0.3 + 0.5 * deep_, side) + face * 0.8) * (1.0 - 0.6 * edgeOn * side), reach_), 0.0, 1.0) * (1.0 - 0.5 * veil));
      // Under a whole cover some of it comes through also where the cloud is thick, so the lightest
      // place is always where the lamp is.
      k += through * mix(exp(-t * mix(9.0, 1.6, max(veil, lace))), 0.62, 0.6 * veil) * (1.0 + face) * mix(mix(0.8, 1.5, max(dark, reach_)), 0.95, veil) * (1.0 - 0.8 * edgeOn * reach_);
      k = mix(k, haze, 0.6 - 0.6 * exp(-R * 0.09));
      on *= 1.0 - 0.6 * lace; heap = k * on; full = on;
    }
    // Their sides. A heap that is some way off is seen standing: a flat base, and over it lumps that
    // rise to a round top. They stand in rows, rings on the plane with us in the middle, and
    // how high a heap is in its row is the thickness there. Every row cuts through the same field, so
    // heaps drift along it, grow and join. A row comes into the picture where its base does and is
    // gone where nothing is as tall, so none can jump. cap sees to that: three rows are all there is time for.
    // Under a thunderhead they are low, and leave the sky to it. Under a whole cover there are none. By
    // night a lone one is thin, and the moon shines through it: a thick one looks like a hole in the sky.
    float k0 = floor(log(R) / 0.19), tall = (0.95 + 0.3 * uKind.x) * (1.0 - 0.6 * uKind.y) * (1.0 - melt);
    for (int i = 1; i < 4; i++) {
      if (full > 0.98 || tall < 0.02) break;
      float Rk = exp((k0 + float(i)) * 0.19), h = Rk / R - 1.0, high_ = tall * smoothstep(0.95, 1.8, Rk) * (1.0 - 0.45 * smoothstep(4.0, 8.0, Rk));
      if (h > tall + 0.3) break;
      vec2 Pk = out_ * Rk * 1.5 + drift;
      vec3 Mk = mass(Pk);
      float thin_ = exp(-max(Mk.x - base, 0.0) * 6.0), H = high_ * (1.0 - thin_);
      float swing = 0.45 * min(H * 5.0, 1.0), cap = max(h - 0.55, 0.0) * 2.5;
      if (H + 0.6 * swing < h + cap) continue;
      vec3 n = lumps((Pk + out_ * h * 1.2) * 1.8 + 3.0, foot * 0.85);
      float D = H + n.x * swing - h - cap - exp(-h * 9.0) * 0.5 / Rk;
      if (D < 0.0) continue;
      // How deep in the cloud this is, straight in from its surface and not down from its top, and
      // the way the surface faces: so it is as soft all round, and its swells are round.
      vec2 g = vec2(dot(Mk.yz, over_) * 6.0 * high_ * thin_ + dot(n.yz, over_) * 1.8 * swing, dot(n.yz, out_) * 2.2 * swing - 1.0);
      float len = length(vec3(g, 0.5));
      D /= len;
      float on = smoothstep(0.0, 0.08 + 0.1 * max(reach_, uKind.y) + 0.25 * lace, D) * smoothstep(0.0, max(0.03, 0.16 - n.x * 0.35), h) * (1.0 - full) * (1.0 - 0.45 * lace);
      float up_ = min(h / max(H, 0.05), 1.0), face = -dot(g, l) / len * 0.42;
      vec3 k = mix(mix(dull * 0.85, haze, 0.6 * reach_), sunlit, clamp(mix(0.72 * up_, mix(0.62, 0.42, side) + 0.42 * (1.0 - up_) * side + 0.22 * up_ * (1.0 - side), reach_) + 0.45 * exp(-D * 7.0) + face, 0.0, 1.0));
      // Near the lamp a heap stands dark, with a burning edge.
      k *= 1.0 - 0.3 * reach_ * exp(-dSun * 2.0) * (1.0 - exp(-D * 9.0));
      k += through * exp(-D * mix(13.0, 3.0, lace)) * mix(1.2, 3.2, max(dark, reach_));
      // Its edge takes fire all the way round, the more the nearer the sun it stands.
      k += beam * reach_ * exp(-D * 16.0) * (0.16 + 0.5 * exp(-dSun * 1.5));
      k = mix(k, haze, (1.0 - exp(-Rk * 0.17)) * mix(0.4, 0.9, reach_));
      heap += k * on; full += on;
    }
    float seen = calm_ * smoothstep(0.03, 0.055, uDeck.x) * smoothstep(0.0, 0.04, e);
    heap *= seen; full *= seen;
  }
  return vec4(heap, full);
}
  //heap>
  //<sky
  // The low clouds are a picture of their own, though they are laid on last: where they hide all, the
  // layers over them are left out.
  vec4 low_ = textureLod(uHeap, HERE(p), 0.0);
  vec3 heap = low_.rgb; float full = low_.a;
  // While the days rush by no cloud keeps its shape, and all there is of them is an even veil.
  vec3 fire = mix(slate, beam * 0.95, hi), wool = mix(plain, fire, dusk_), veil_ = under_;
  if (uAir.w > 0.0) lay_(c, wool, uAir.x * uAir.w * 0.4 * lit_);
  if (full < 0.985 && uAir.w < 0.99) {
    // High clouds are ice: fine strands that the wind has drawn out and bent. They lie
    // higher up, so they come closer together slower toward the horizon.
    float offH = 1.0 / (e + 0.27);
    // uRoam: how far the hours that have gone by have carried the low clouds and the high ones, which
    // go in a wind of their own, and how far they have changed shape meanwhile.
    vec2 w = onLayer(p.x, offH) * 1.2 + vec2(uDeck.w * 0.006 + uRoam.y, uRoam.y * 0.15) + uAir.yz;
    float footH = offH * offH * 1.9 * uPixel;
    wool = mix(wool, veil_ + silver * 0.5, dark); veil_ += silver * 0.12;
    if (uDeck.z > 0.01) {
      float bend_ = noise(w * 0.5 + 5.0), much = noise(w * vec2(0.7, 1.1) + vec2(3.0, uRoam.z * 0.5));
      vec2 f = mat2(0.95, 0.3, -0.3, 0.95) * w; f.y += (bend_ - 0.5) * 0.75 + (much - 0.5) * 0.12;
      // Where there is ice at all, and in it the hair-thin threads. The threads count for the most
      // where there is little of it, so that every streak frays out to nothing.
      float bank = much * 0.7 + noise(f * vec2(0.8, 4.4)) * 0.4 + noise(f * vec2(1.7, 13.0) + 9.0) * 0.27;
      float hairs = noise(f * vec2(2.3, 37.0) + 4.0) * 0.6 + noise(f * vec2(4.1, 83.0) + 21.0) * 0.4;
      hairs = mix(smoothstep(0.22, 0.75, hairs), 0.5, smoothstep(0.2, 0.7, footH * 37.0));
      float tau = max(0.0, bank - mix(0.75, 0.25, uDeck.z) - 0.33) * 2.6;
      tau *= mix(hairs * hairs * 2.0, 0.45 + 1.1 * hairs, smoothstep(0.1, 0.9, tau));
      float on = (1.0 - exp(-tau * 2.2)) * smoothstep(0.0, 0.2, e);
      vec3 k = wool + through * 0.5 * exp(-tau);
      lay_(c, k, on * smoothstep(0.01, 0.1, uDeck.z) * calm_ * 0.8);
    }
    // The middle clouds are a sheet of soft lumps, thin here and thick there.
    float sheet = uDeck.y * (1.0 - 0.8 * uKind.z);
    if (sheet > 0.02) {
      vec2 m = w * 1.5 + 7.0;
      vec3 M = mass(m * vec2(0.8, 1.1) + 40.0);
      float base = mix(0.78, 0.1, sheet);
      if (M.x > base - 0.28) {
        vec3 n = lumps(m * 2.2, footH * 4.0);
        float T = M.x - base + n.x * 0.4;
        vec2 g = M.yz * 0.9 + n.yz * 0.8;
        float t = max(T, 0.0), on = 1.0 - exp(-t * 9.0), face = -dot(g, lampward) * 0.4;
        vec3 k = mix(veil_, wool, clamp(0.15 + 0.8 * exp(-t * 3.0) + face * mix(0.4, 0.9, dusk_), 0.0, 1.0));
        k += through * exp(-t * 4.0) * mix(0.8, 1.3, dark);
        lay_(c, k, on * smoothstep(0.02, 0.12, sheet) * smoothstep(0.0, 0.14, e) * calm_ * 0.95);
      }
    }
    // Middle clouds that do not cover the sky are small round ones in rows, seen from below: a
    // mackerel sky. Far off they are small and close, and the rows bend like ripples in sand.
    if (uKind.z > 0.01) {
      float off = 1.0 / (e + 0.22);
      // Squeezed one way here so that each cloudlet below comes out round on the layer, whichever way one looks.
      vec2 m = onLayer(p.x, pow(off, 1.3)) * vec2(1.2, 2.85) + vec2(uDeck.w * 0.01 + uRoam.y * 1.4, 0.0) + uAir.zy * 2.0;
      float tiny = smoothstep(0.15, 0.5, pow(off, 2.3) * 14.4 * uPixel);
      vec2 g = vec2(m.x * 8.5 + 1.3 * noise(m * vec2(0.6, 1.3) + 8.0), m.y * 3.6 + 1.3 * noise(m * vec2(1.1, 0.5) + 4.0) + 0.3 * sin(m.x * 2.3));
      // The rows wander. Left straight, one of them points right at the eye wherever one looks along
      // them, due west for one, and its cloudlets stand in a line straight up the picture.
      g += (vec2(noise(g * 0.19 + 71.0), noise(g * 0.16 + 53.0)) - 0.5) * 1.9;
      // Wool has no straight side: every cloudlet is pulled a little out of shape.
      float lump = noise(g * 2.3 + 31.0), lump2 = noise(g * 5.9 + 17.0);
      g += (vec2(lump, noise(g * 1.9 + 47.0)) - 0.5) * 0.26;
      vec2 id = floor(g), f = g - id;
      // Where the layer is thick the cloudlets are large and grow together, and at its edge they
      // are small and few.
      float patch_ = smoothstep(0.34, 0.62, noise(m * 0.16 + 13.0));
      // Each is a dome, and where two meet there is a fold between them.
      float field = 0.0;
      vec2 toward = vec2(0.0);
      for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) {
        vec2 cell = vec2(i, j), at = id + cell;
        float h = hash(at + 11.0);
        vec2 o = (cell + 0.5 + (vec2(hash(at + 3.7), hash(at + 8.3)) - 0.5) * 0.7 - f) / vec2(1.0, 0.7);
        float R = mix(0.34, 0.72, h) * (0.4 + 0.6 * patch_);
        float v = max(0.0, 1.0 - dot(o, o) / R);
        field += v * v;
        toward += o / R * smoothstep(0.0, 0.2, v);
      }
      // Their edges are loose and thin.
      field *= 0.35 + 0.6 * lump + 0.7 * lump2;
      float flock = mix(1.0 - exp(-field * field * 1.7 / (field + 0.5)), 0.45, tiny);
      // A thin haze of the same cloud lies between them and holds them together.
      flock = max(flock, 0.22 * (0.5 + lump)) * patch_ * smoothstep(0.08, 0.3, e);
      // Light is lost in the thick middle, and what is thin glows round the lamp.
      float deep_ = mix(exp(-field * 0.6), 0.6, tiny), face = dot(vec2(-toward.x, toward.y), l) * 0.16 + (lump2 - 0.5) * 0.4;
      vec3 k = mix(mix(veil_, c * 0.8, 0.4), wool, clamp(mix(0.25 + 0.75 * deep_, 0.6, 0.6 * dusk_) + face * mix(0.7, 1.3, dusk_), 0.0, 1.0)) + through * deep_ * mix(0.7, 1.5, dark);
      lay_(c, k, flock * uKind.z * 0.92 * calm_);
    }
  }
  //sky>
  //<storm
  vec4 all_ = vec4(0.0);
  {
    // A thunderhead: a tower of many swells with younger towers on its flank, a dark ragged
    // base, and on top the anvil, ice that the wind draws out far ahead of it.
    if (uKind.y > 0.01) {
      float Xs = X - stormAt(), wd = sign(uFall.w + 1e-4), D = Xs * wd;
      // Y is how high over its base, in picture heights, and D how far downwind of its middle.
      float base0 = 0.17, Y = (e - base0) * 0.64;
      vec3 bolt = strike();
      if (abs(D) < 1.5 && abs(Y - 0.26) < 0.3) {
        // It boils up in great round billows with small ones on them.
        vec2 u = vec2(Xs, Y) * 6.3 + mod(uSeed, 31.0);
        float big = noise(u) - 0.5; vec3 b = vec3(0.0);
        u += 0.2 * noise(u * 4.3);
        if (abs(D) < 0.55) b = heads(u) + 0.45 * heads(u * 2.7);
        float lump = big * 0.7 + b.x + 0.1;
        // The tower stands on a broad foot, draws in toward its neck and leans with the wind, and a
        // younger one stands at its side that the wind comes from. in_ is how far inside its
        // outline a place is, in picture heights: the lumps push the outline out and in.
        float C = D - 0.4 * Y * Y;
        float wide_ = (0.25 - 0.13 * Y) * sqrt(max(0.0, 1.0 - Y * Y * Y * Y * 22.0)), young = 0.17 - length(vec2((D + 0.2) * 0.8, Y));
        float in_ = max(wide_ - abs(C) - max(Y - 0.42, 0.0) * 4.0, young) + lump * 0.13;
        float tower = smoothstep(0.0, 0.035, in_), deep = max(in_, 0.0);
        // Each billow is lit on the side toward the light, and there is less light in the creases and
        // deep in the shade of the whole.
        float form = clamp(0.5 + dot(b.yz, l) * 0.45 + C * l.x * wd * 0.7 + lump * 0.6 + 0.3 * exp(-deep * 22.), 0.0, 1.0) * mix(0.1, 1.0, smoothstep(0.0, 0.28, Y));
        vec3 storm = mix(dull * 0.75, sunlit, form);
        storm += through * exp(-deep * 40.0) * 0.8;
        // The anvil is ice, thin and smooth: a wedge that is thickest over the tower, which
        // goes up into it. Its top bends down toward the ends, and they run out in strands.
        float along = D > 0.07 ? (D - 0.07) / (0.72 + 0.45 * uFall.z) : (0.07 - D) * 2.5;
        float hair = noise(vec2(D * 3.1 + 5.0, Y * 13.0 + D * 2.0)) * 0.6 + big * 0.4 + 0.2;
        float aTop = 0.462 - 0.035 * along * along + big * 0.03, aBot = mix(0.3, 0.43, pow(min(along, 1.0), 0.8)) + (hair - 0.5) * 0.06;
        float ice = (1.0 - exp(-max(min(aTop - Y, Y - aBot), 0.0) * 42.0)) * smoothstep(0.0, 0.5, 1.0 - along + (hair - 0.6) * 0.5);
        float crown = smoothstep(0.0, 1.0, (Y - aBot) / max(aTop - aBot, 0.02));
        storm = mix(storm, mix(mix(dull, sunlit, 0.45), sunlit, crown * (0.6 + 0.4 * hair)) + through * 0.4 * (1.0 - ice), 1.0 - tower + tower * ice * (0.4 + 0.6 * crown));
        storm += silver * 0.12;
        // Lightning lights it from inside, most round where it strikes.
        float bx = X - bolt.y;
        storm += vec3(0.72, 0.78, 1.0) * bolt.x * (0.1 + exp(-bx * bx * 8.0 - (Y - 0.1) * (Y - 0.1) * 30.0) * 0.9) * (0.35 + 1.1 * form);
        // Its underside hangs in rags.
        lay(all_, min(storm, 1.0), clamp(max(tower, ice) * smoothstep(0.0, 0.03, Y + 0.02 - 0.026 * noise(vec2(Xs * 9.0, 2.0))) * uKind.y * mix(0.6, 0.98, max(lit_, dark)), 0.0, 1.0));
      }
      // The bolt itself, from the base down to the far shore: a thin bent line with branches
      // that end in the air, there only while the flash is bright.
      if (bolt.x > 0.05 && e < base0 + 0.03) {
        float s = bolt.z * 61.0, lean = (bolt.z - 0.5) * 0.5;
        float path = bolt.y + jag(e, s) * smoothstep(0.0, 0.04, e) + (e - 0.02) * lean;
        float fine = uPixel * 1.1, dx = abs(X - path);
        float line = (1.0 - smoothstep(fine * 0.5, fine * 1.7, dx)) + 0.35 * exp(-dx * 240.0);
        for (int j = 0; j < 2; j++) {
          float n = float(j), e0 = base0 * (0.45 + 0.4 * hash(vec2(bolt.z, n + 2.0))), way = hash(vec2(bolt.z, n + 6.0)) < 0.5 ? -1.0 : 1.0;
          float from0 = bolt.y + jag(e0, s) + (e0 - 0.02) * lean;
          float down = (e0 - e) / 0.075;
          float twig = abs(X - from0 - way * (e0 - e) * 1.1 - kink(e * 90.0 + s + n * 13.0, 3.0) * 0.016 * min(1.0, down * 4.0));
          line += step(0.0, down) * (1.0 - smoothstep(0.6, 1.0, down)) * 0.6 * ((1.0 - smoothstep(fine * 0.4, fine * 1.4, twig)) + 0.2 * exp(-twig * 260.0));
        }
        all_.rgb += vec3(0.86, 0.9, 1.0) * min(line, 1.0) * smoothstep(0.08, 0.4, bolt.x) * uKind.y * (1.0 - smoothstep(base0 - 0.01, base0 + 0.02, e));
      }
    }
  }
  return all_;
}
  //storm>
  //<sky
  // The thunderhead with its lightning is a program of its own, for the days that have one.
  vec4 storm_ = textureLod(uStorm, HERE(p), 0.0);
  c = c * (1.0 - storm_.a) + storm_.rgb;
  shut = 1.0 - (1.0 - shut) * (1.0 - storm_.a);
  // The low clouds, in front of all the others.
  if (full > 0.002) lay_(c, heap / full, full);
  // A rainbow stands where it does in the sky: a ring 42 degrees out from the point right opposite
  // the sun, red on the outside. uRoam.w is how much there is of it, with rain falling and the sun
  // out and low. It is strongest near the ground, where the rain is, and paler over clouds.
  if (uRoam.w > 0.003) {
    float az = (p.x - sun.x) * uWide / ROUND * TAU, el = radians(degreesAt(p.y) - 0.833), sa = radians(a);
    float away = degrees(acos(clamp(-sin(el) * sin(sa) - cos(el) * cos(sa) * cos(az), -1.0, 1.0)));
    float t = (away - 40.2) / 2.3;
    if (t > -6.0 && t < 1.4) {
      vec3 hue = clamp(abs(fract(mix(0.76, 0.0, clamp(t, 0.0, 1.0)) + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
      float band = smoothstep(-0.3, 0.15, t) * (1.0 - smoothstep(0.85, 1.25, t));
      float much = uRoam.w * mix(1.0, 0.4, smoothstep(0.0, 0.5, el)) * (1.0 - 0.45 * shut) * smoothstep(-0.01, 0.03, el);
      // Inside the bow the sky is a little lighter than outside it.
      c += (hue * band * 0.3 + vec3(0.035) * (1.0 - smoothstep(-6.0, 0.0, t)) * (1.0 - band)) * much;
    }
  }
  return c;
}
//sky>
`;
