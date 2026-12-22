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
 *  The low clouds stand up from their plane as well: see the rows in `clouds`. */
export const CLOUDS = `
// The round swells along the top of a heap.
float swells(float u) { return 0.44 + 0.56 * max(arc(u * 2.3), max(0.85 * arc(u * 3.9 + 0.4), 0.6 * arc(u * 7.3 + 0.1))); }
// Smooth noise as noise() gives it, and in y and z how fast it rises across and up.
vec3 slope(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  vec4 h = texelFetch(uHash, ivec2(i) & 255, 0);
  vec2 m = mix(h.xz, h.yw, u.x);
  return vec3(mix(m.x, m.y, u.y), d * vec2(mix(h.y - h.x, h.w - h.z, u.y), m.y - m.x));
}
// Round lumps on round lumps with a crease where two meet, as on a heap cloud: about 0 on the whole,
// less in a crease, with the slope in y and z. Each size is turned a little, so that they do not line
// up. soft_ is how round the creases are,
// and how little the small ones count for. The small ones count for less in the slope, as light is spread inside a cloud and little of
// their shade is left. foot is how much of p one pixel covers: lumps smaller than that are left out.
vec3 lumps(vec2 p, float foot, float soft_) {
  vec3 s = vec3(0.0); float amp = 0.47, lean = 1.0; mat2 turn_ = mat2(1.0);
  for (int i = 0; i < 4; i++) {
    float on = amp * (1.0 - smoothstep(0.2, 0.7, foot));
    if (on < 0.01) break;
    vec3 n = slope(p); n.x = n.x * 2.0 - 1.0;
    float r = sqrt(n.x * n.x + soft_);
    s += on * vec3(r - 0.42, (n.yz * turn_) * n.x * 2.0 / r * lean);
    p = mat2(1.7, 1.25, -1.25, 1.7) * p + 11.7; turn_ = mat2(1.7, 1.25, -1.25, 1.7) * turn_;
    amp *= 0.64 - soft_ * 1.8; foot *= 2.1; lean *= 0.55;
  }
  return s;
}
// How thick the low layer is at a place, before what is left clear is taken away. It grows, shrinks
// and parts as it goes: the smaller of its two sizes moves through the larger, and is pulled out of
// shape by it, so no heap is a plain blob.
vec3 mass(vec2 p) {
  vec3 s = slope(p), t = slope(p * 2.03 + s.yz * 0.4 + vec2(17.1, 5.3 + uRoam.z * 0.6));
  return vec3(s.x * 0.66 + t.x * 0.34, s.yz * 0.66 + t.yz * 0.69);
}
// A line in straight pieces with a bend at every whole number: the path of lightning.
float kink(float x, float s) { float i = floor(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), x - i) - 0.5; }

// How much of what lies behind the clouds they hide here, 0 to 1: the sun is drawn behind them.
float shut;
void lay_(inout vec3 c, vec3 cloud, float on) { on = clamp(on, 0.0, 1.0); c = mix(c, cloud, on); shut = 1.0 - (1.0 - shut) * (1.0 - on); }


vec3 clouds(vec3 c, vec2 p, vec2 q, float e, vec3 near, float golden, float side, float thin) {
  shut = 0.0;
  float X = (p.x - 0.5) * uWide;
  // The way to the light from here. By day the sun is high whatever its place in the picture, so
  // the light falls from above and leans to its side. Low, it shines from the side. By night it is
  // the moon, or the sky straight up.
  vec2 ray = (sun - p) * vec2(uWide, 1.0), moonray = (uLuna.xy - p) * vec2(uWide, 1.0);
  // Straight over a sun that is some way up, the way to it and the lean upward cancel. There the
  // light is left short instead of stretched to full length, so it falls flat on the clouds: at
  // full length it would turn from one side to the other in a thin strip, a line up from the sun.
  vec2 sunward = normalize(ray + vec2(0.0, 1e-3)) + vec2(0.0, 0.3 + 1.5 * smoothstep(2.0, 35.0, a));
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
  vec3 violet = mix(near, top, 0.45) * vec3(0.80, 0.72, 0.88);
  slate = mix(slate, violet, 0.85 * twilit);
  // High clouds keep the sun a good while after it has set for the lake, low ones a little while.
  float hi = smoothstep(-9.5, 0.5, late), dusk_ = golden * thin;
  // Drops throw most light on the way it was going. So what comes through a cloud is strongest close
  // round the lamp, and fades away from it. These are the sun's and the moon's before any is lost.
  float dSun = length(ray), dMoon = length(moonray);
  vec3 through = mix(beam, vec3(1.0, 0.97, 0.9), 0.35 * side) * (exp(-dSun * 9.0) * 0.55 + exp(-dSun * 2.6) * mix(0.45, 0.6, veil)) * smoothstep(-6.0, 1.0, a);
  vec3 silver = (uNight * 0.45 + vec3(0.38, 0.41, 0.46)) * moonlit;
  through += silver * (exp(-dMoon * 9.0) * 1.3 + exp(-dMoon * 2.8) * 1.3) * (1.0 + veil);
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
  // By night the moon is what falls on them.
  dull += silver * 0.07; sunlit = mix(sunlit, dull + silver * 0.42, dark);
  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  // The low clouds are worked out first, though they are laid on last: where they hide all, the
  // layers over them are left out.
  vec3 heap = vec3(0.0); float full = 0.0;
  if (uDeck.x > 0.02 && uAir.w < 0.99) {
    // Seen from below, in perspective: R is how far off the pixel is on the plane of their bases,
    // counted in how high up that is, near enough. The plane is bent a little, so that no row is a ruled line.
    float turn_ = (uLook / ROUND + (p.x - 0.5) * uWide / ROUND) * TAU, off = 1.0 / (e + 0.14), R = pow(off, 1.15);
    R *= 1.0 + 0.05 * sin(turn_ * 3.0 + 4.0 * log(R)) + 0.02 * sin(turn_ * 11.0 - 3.0 * log(R));
    vec2 out_ = onLayer(p.x, 1.0), over_ = vec2(out_.y, -out_.x);
    vec2 drift = vec2(uDeck.w * 0.014 + uRoam.x, uRoam.x * -0.12) * 1.5 + uAir.zy;
    float foot = R * off * 1.8 * uPixel;
    float base = 0.72 - 0.42 * uDeck.x - 0.2 * uDeck.x * uDeck.x * uDeck.x - 0.1 * veil;
    float there = (1.0 - uAir.w) * smoothstep(0.02, 0.15, uDeck.x), air_ = 1.0 - exp(-R * 0.09);
    vec3 haze = mix(low, top, 0.2);
    // The underside, nearest to us.
    vec2 P = out_ * R * 1.5 + drift;
    vec3 M = mass(P);
    float T = M.x - base, amp = mix(0.32, 0.52, veil), far_ = 0.0;
    // A whole cover has room for more: great heavy banks with thinner places between them, and the
    // shade that the bank on the way to the lamp throws on the next one.
    if (veil > 0.0) {
      T += (noise(P * 0.42 + 31.0) - 0.45) * 0.3 * veil;
      far_ = (M.x - mass(P + lampward * 0.4).x) * veil;
    }
    if (T > -0.6 * amp || veil > 0.0) {
      vec3 n = lumps((P - out_ * R * max(T, 0.0) * mix(0.25, 0.5, veil)) * 1.9 + 3.0, foot * 2.9, mix(0.015, 0.09, veil));
      T += n.x * amp;
      // A whole cover gets thin in places, but no hole is cut in it.
      float shut_ = smoothstep(0.25, 0.8, veil);
      T = mix(T, 0.5 * (T + sqrt(T * T + 0.04)), shut_);
      vec2 g = M.yz + n.yz * amp * 1.9;
      float on = 1.0 - exp(-max(T, 0.0) * 26.0);
      on *= smoothstep(0.0, 0.05, T);
      float face = -dot(g, lampward) * 0.5 + far_ * 0.9, deep_ = exp(-max(T, 0.0) * mix(7.0, 3.6, veil));
      float day_ = 0.75 * deep_ * deep_ + face * mix(0.2, 0.45, veil);
      float eve = mix(0.75, 0.3 + 0.5 * deep_, side) + face * 0.8;
      vec3 k = mix(dull * mix(0.7 - 0.12 * veil, 0.95 + 0.2 * veil, deep_), sunlit, clamp(mix(day_, eve, reach_), 0.0, 1.0) * mix(1.0, 0.5, veil));
      k += through * exp(-max(T, 0.0) * mix(9.0, 1.6, shut_)) * (1.0 + face * (1.0 - 0.6 * veil)) * mix(mix(0.8, 1.5, dark), 0.95, veil);
      k = mix(k, haze, air_ * 0.6);
      heap = k * on; full = on;
    }
    // Their sides. A heap that is some way off is seen standing: a flat base, and over it lumps that
    // rise to a round top. They stand in rows, rings on the plane with us in the middle, and
    // how high a heap is in its row is the thickness there. Every row cuts through the same field, so
    // heaps drift along it, grow and join. A row comes into the picture where its base does and is
    // gone where nothing is as tall, so none can jump. cap sees to that: three rows are all there is time for.
    float k0 = floor(log(R) / 0.19), tall = (0.75 + 0.3 * uKind.x) * (1.0 - veil);
    for (int i = 1; i < 4; i++) {
      if (full > 0.98 || tall < 0.02) break;
      float Rk = exp((k0 + float(i)) * 0.19), h = Rk / R - 1.0, high_ = tall * smoothstep(0.95, 1.8, Rk);
      if (h > tall + 0.3) break;
      vec2 Pk = out_ * Rk * 1.5 + drift;
      float H = high_ * (1.0 - exp(-max(mass(Pk).x - base, 0.0) * 4.5));
      float swing = 0.5 * min(H * 5.0, 1.0), cap = max(h - 0.55, 0.0) * 2.5;
      if (H + 0.6 * swing < h + cap) continue;
      vec3 n = lumps((Pk + out_ * h) * 1.9 + 3.0, foot * 0.9, 0.015);
      float D = H + n.x * swing - h - cap;
      if (D < 0.0) continue;
      float on = smoothstep(0.0, 0.09, D) * smoothstep(0.0, 0.02, h) * smoothstep(0.0, 0.25, tall) * (1.0 - full);
      vec2 g = -vec2(dot(n.yz, over_), dot(n.yz, out_));
      float up_ = clamp(h / max(H, 0.05), 0.0, 1.0), face = dot(g, l) * 0.35;
      float day_ = 0.12 + 0.3 * up_ + 0.9 * exp(-D * 4.5) + face, eve = mix(0.75, 0.2, side) + 0.35 * exp(-D * 6.0) + face * 1.4;
      vec3 k = mix(dull * 0.85, sunlit, clamp(mix(day_, eve, reach_), 0.0, 1.0));
      k += through * exp(-D * 11.0) * mix(1.2, 2.4, dark);
      k = mix(k, haze, (1.0 - exp(-Rk * 0.09)) * 0.6);
      heap += k * on; full += on;
    }
    float seen = there * smoothstep(0.0, 0.04, e);
    heap *= seen; full *= seen;
  }
  // While the days rush by no cloud keeps its shape, and all there is of them is an even veil.
  vec3 fire = mix(slate, beam * 0.95, hi), wool = mix(plain, fire, dusk_), veil_ = under_;
  if (uAir.w > 0.0) lay_(c, wool, uAir.x * 0.5 * uAir.w * 0.8 * lit_);
  if (full < 0.985 && uAir.w < 0.99) {
    // High clouds are ice: fine strands that the wind has drawn out and bent. They lie on a plane of
    // their own, higher up, so they come closer together slower toward the horizon.
    float offH = 1.0 / (e + 0.27);
    // uRoam: how far the hours that have gone by have carried the low clouds and the high ones, which
    // go in a wind of their own, and how far they have changed shape meanwhile.
    vec2 w = onLayer(p.x, offH) * 1.2 + vec2(uDeck.w * 0.006 + uRoam.y, uRoam.y * 0.15) + uAir.yz;
    float footH = offH * offH * 1.9 * uPixel;
    wool = mix(wool, veil_ + silver * 0.5, dark); veil_ = mix(veil_, veil_ + silver * 0.12, dark);
    if (uDeck.z > 0.01) {
      float bend_ = noise(w * 0.8 + 5.0), much = noise(w * vec2(0.7, 1.1) + vec2(3.0, uRoam.z * 0.5));
      vec2 f = mat2(0.95, 0.3, -0.3, 0.95) * w; f.y += bend_ * 0.35 + much * 0.3;
      float strand = noise(f * vec2(1.3, 6.0)) * 0.5 + noise(f * vec2(2.7, 14.0) + 9.0) * 0.32 + noise(f * vec2(5.7, 33.0) + 4.0) * 0.18;
      float from = mix(0.75, 0.25, uDeck.z);
      float tau = max(0.0, much * 0.85 + strand * 0.65 - from - 0.28) * 2.0;
      float on = (1.0 - exp(-tau * 2.2)) * smoothstep(0.0, 0.2, e);
      vec3 k = wool + through * 0.5 * exp(-tau);
      lay_(c, k, on * smoothstep(0.01, 0.1, uDeck.z) * (1.0 - uAir.w) * 0.8);
    }
    // The middle clouds are a sheet of soft lumps, thin here and thick there.
    float sheet = uDeck.y * (1.0 - 0.8 * uKind.z);
    if (sheet > 0.02) {
      vec2 m = w * 1.5 + 7.0;
      vec3 M = mass(m * vec2(0.8, 1.1) + 40.0);
      float base = mix(0.78, 0.1, sheet);
      if (M.x > base - 0.28) {
        vec3 n = lumps(m * 2.2, footH * 4.0, 0.03);
        float T = M.x - base + n.x * 0.4;
        vec2 g = M.yz * 0.9 + n.yz * 0.8;
        float t = max(T, 0.0), on = 1.0 - exp(-t * 9.0), face = -dot(g, lampward) * 0.4;
        vec3 k = mix(veil_, wool, clamp(0.15 + 0.8 * exp(-t * 3.0) + face * mix(0.4, 0.9, dusk_), 0.0, 1.0));
        k += through * exp(-t * 4.0) * mix(0.8, 1.3, dark);
        lay_(c, k, on * smoothstep(0.02, 0.12, sheet) * smoothstep(0.0, 0.05, T) * smoothstep(0.0, 0.14, e) * (1.0 - uAir.w) * 0.95);
      }
    }
    // Middle clouds that do not cover the sky are small round ones in rows, seen from below: a
    // mackerel sky. Far off they are small and close, and the rows bend like ripples in sand.
    if (uKind.z > 0.01) {
      float off = 1.0 / (e + 0.22);
      // Squeezed one way here so that each cloudlet below comes out round on the layer, whichever way one looks.
      vec2 m = onLayer(p.x, pow(off, 1.3)) * vec2(1.2, 2.85) + vec2(uDeck.w * 0.01 + uRoam.y * 1.4, 0.0) + uAir.zy * 2.0;
      float tiny = smoothstep(0.15, 0.5, pow(off, 2.3) * 2.0 * 2.0 * uPixel * 3.6);
      vec2 g = vec2(m.x * 8.5 + 1.3 * noise(m * vec2(0.6, 1.3) + 8.0), m.y * 3.6 + 1.3 * noise(m * vec2(1.1, 0.5) + 4.0) + 0.3 * sin(m.x * 2.3));
      // The rows wander. Left straight, one of them points right at the eye wherever one looks along
      // them, due west for one, and its cloudlets stand in a line straight up the picture.
      g += (vec2(noise(g * 0.19 + 71.0), noise(g * 0.16 + 53.0)) - 0.5) * 1.9;
      // Wool has no straight side: every cloudlet is pulled a little out of shape.
      float lump = noise(g * 2.3 + 31.0), lump2 = noise(g * 5.9 + 17.0);
      g += (vec2(lump, noise(g * 1.9 + 47.0)) - 0.5) * 0.34;
      vec2 id = floor(g), f = g - id;
      // Where the layer is thick the cloudlets are large and grow together, and at its edge they
      // are small and few.
      float patch_ = smoothstep(0.34, 0.62, noise(m * 0.16 + 13.0));
      // Each is a dome, and where two meet there is a fold between them.
      float field = 0.0;
      vec2 toward = vec2(0.0);
      for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) {
        vec2 cell = vec2(float(i), float(j)), at = id + cell;
        float h = hash(at + 11.0);
        vec2 o = (cell + 0.5 + (vec2(hash(at + 3.7), hash(at + 8.3)) - 0.5) * 0.7 - f) / vec2(1.0, 0.7);
        float R = mix(0.16, 0.56, h) * (0.35 + 0.65 * patch_);
        float v = max(0.0, 1.0 - dot(o, o) / R);
        field += v * v;
        toward += o / R * smoothstep(0.0, 0.2, v);
      }
      // Their edges are loose and thin.
      field *= 0.1 + 0.95 * lump + 0.9 * lump2;
      float flock = mix(1.0 - exp(-max(field - 0.05, 0.0) * 1.9), 0.45, tiny) * patch_ * smoothstep(0.08, 0.3, e);
      // Light is lost in the thick middle, and what is thin glows round the lamp.
      float deep_ = mix(exp(-field * 0.9), 0.55, tiny), face = dot(vec2(-toward.x, toward.y), l) * 0.16 + (lump2 - 0.5) * 0.4;
      float pale = clamp(mix(0.25 + 0.75 * deep_, 0.6, 0.6 * dusk_) + face * mix(0.7, 1.3, dusk_), 0.0, 1.0);
      vec3 k = mix(mix(veil_, c * 0.8, 0.4), wool, pale) + through * deep_ * mix(0.7, 1.5, dark);
      lay_(c, k, flock * uKind.z * 0.92 * (1.0 - uAir.w));
    }
  }
  {
    // The moon on it by night.
    vec3 pale_ = (uNight * 0.5 + 0.28) * moonlit * 0.22;
    // A thunderhead: a tower of many swells with younger towers on its flank, a dark flat base
    // with a ragged shelf, and on top the anvil, ice that the wind draws out far ahead of it.
    if (uKind.y > 0.01) {
      float Xs = X - stormAt(), wd = uFall.w < 0.0 ? -1.0 : 1.0, D = Xs * wd;
      // Y is how high over its base, in picture heights, and D how far downwind of its middle.
      float base0 = 0.17, Y = (e - base0) * 0.64;
      vec3 bolt = strike();
      if (abs(D) < 1.5 && Y > -0.04 && Y < 0.56) {
        vec2 Pn = vec2(Xs, Y) * 9.0 + 3.0;
        // Its lumps, as on the heaps: they tear its outline and give it its form in the light.
        vec3 n3 = lumps(Pn * 1.7, uPixel * 15.0, 0.09);
        float b = 0.5 + n3.x * 0.9, curl = -dot(n3.yz, l) * 0.16, lean = 0.07;
        // Under it all the shelf: a low dark slab.
        float inner = smoothstep(0.0, 0.012, 0.06 * (1.0 - pow(abs(D - 0.04) / 0.37, 2.0)) - Y + (b - 0.5) * 0.05);
        float dim = mix(0.22, 1.0, smoothstep(0.0, 0.17, Y)), mass = inner, sd = mod(uSeed, 31.0);
        vec3 storm = dull * 0.55;
        float form = 0.3;
        // The tower is row on row of round swells, the tallest behind and each lower one in
        // front, no two with the same middle. Each has a lit crown and throws its shade on the
        // one behind. The lowest stand out on the side the wind comes from.
        for (int i = 0; i < 7; i++) {
          float n = float(i), hj = 0.41 * pow(1.0 - n / 7.6, 0.85), r1 = hash(vec2(n, 3.0 + sd)), r2 = hash(vec2(n, 7.0 + sd));
          float wj = 0.15 + 0.027 * n + 0.04 * r1, cj = lean * hj * hj * 5.0 + (r2 - 0.5) * 0.13 - 0.01 * n;
          float sj = (D + (b - 0.5) * 0.16 - cj) / wj;
          if (abs(sj) >= 1.0) continue;
          float topj = hj * pow(1.0 - sj * sj, 0.5) * (0.7 + 0.3 * swells(D * (4.0 + 0.8 * n) + 3.7 * n + sd)) + (b - 0.5) * 0.08;
          float depth = topj - Y;
          float shade = 1.0 - 0.2 * step(depth, 0.0) * (1.0 - smoothstep(0.0, 0.06, -depth)) * (1.0 - sj * sj) * (1.0 - sj * sj);
          storm *= shade;
          form *= shade * shade;
          float lightj = 0.62 + 0.38 * exp(-max(depth, 0.0) / 0.05) * (0.4 + 0.6 * max(l.y, 0.0)) * (1.0 - sj * sj * sj * sj) + sj * l.x * wd * 0.3 + curl;
          float in_ = smoothstep(0.0, 0.022, depth);
          storm = mix(storm, mix(dull * 0.55, sunny, clamp(lightj, 0.0, 1.0) * dim), in_);
          form = mix(form, clamp(lightj, 0.0, 1.0) * dim, in_);
          mass = max(mass, in_);
        }
        // The anvil is ice, thin and smooth: a wedge that is thickest over the tower, which
        // goes up into it and is in its shade there.
        float Dc = D - lean, reach = Dc > 0.0 ? 0.7 + 0.45 * uFall.z : 0.42, along = abs(Dc) / reach;
        float hair = noise(vec2(D * 2.6 + 5.0, Y * 40.0));
        float aTop = 0.455 + 0.008 * (b - 0.5), aBot = mix(0.29, aTop - 0.015, pow(min(along, 1.0), 1.4)) + (hair - 0.5) * 0.05 * along;
        float ice = smoothstep(0.0, 0.02, min(min(aTop - Y, Y - aBot), (1.0 - along) * 0.2 + (hair - 0.6) * 0.07));
        float crown = smoothstep(0.0, 1.0, (Y - aBot) / max(aTop - aBot, 0.02));
        storm *= 1.0 - 0.2 * smoothstep(0.16, 0.3, Y) * (1.0 - smoothstep(0.5, 1.0, along));
        storm = mix(storm, mix(mix(dull, sunny, 0.5), sunny, smoothstep(0.05, 0.6, crown) * (0.8 + 0.2 * hair)), ice);
        mass = max(mass, ice);
        form = mix(form, 0.6, ice);
        // Its underside hangs in rags.
        mass *= smoothstep(0.0, 0.008, Y + 0.014 - 0.026 * noise(vec2(Xs * 9.0, 2.0)) - 0.009 * noise(vec2(Xs * 31.0, 5.0)));
        storm += pale_ * 0.7 * dark;
        // Lightning lights it from inside, most round where it strikes.
        float bx = X - bolt.y, inside = exp(-bx * bx * 8.0) * exp(-(Y - 0.1) * (Y - 0.1) * 30.0);
        storm += vec3(0.72, 0.78, 1.0) * bolt.x * (0.1 + inside * (0.3 + 0.8 * b)) * (0.35 + 1.1 * form);
        lay_(c, min(storm, 1.0), mass * uKind.y * mix(mix(0.6, 0.97, lit_), 0.99, dark));
      }
      // The bolt itself, from the base down to the far shore: a thin bent line with branches
      // that end in the air, there only while the flash is bright.
      if (bolt.x > 0.05 && e < base0 + 0.03) {
        float s = bolt.z * 61.0, hold = smoothstep(0.0, 0.04, e);
        float path = bolt.y + (kink(e * 46.0 + s, 1.0) * 0.024 + kink(e * 130.0 + s, 2.0) * 0.009) * hold + (e - 0.02) * (bolt.z - 0.5) * 0.5;
        float fine = uPixel * 1.1, dx = abs(X - path);
        float line = (1.0 - smoothstep(fine * 0.5, fine * 1.7, dx)) + 0.35 * exp(-dx * 240.0);
        for (int j = 0; j < 2; j++) {
          float n = float(j), e0 = base0 * (0.45 + 0.4 * hash(vec2(bolt.z, n + 2.0))), way = hash(vec2(bolt.z, n + 6.0)) < 0.5 ? -1.0 : 1.0;
          float from0 = bolt.y + kink(e0 * 46.0 + s, 1.0) * 0.024 + kink(e0 * 130.0 + s, 2.0) * 0.009 + (e0 - 0.02) * (bolt.z - 0.5) * 0.5;
          float down = (e0 - e) / 0.075;
          float twig = abs(X - from0 - way * (e0 - e) * 1.1 - kink(e * 90.0 + s + n * 13.0, 3.0) * 0.016 * min(1.0, down * 4.0));
          line += step(0.0, down) * (1.0 - smoothstep(0.6, 1.0, down)) * 0.6 * ((1.0 - smoothstep(fine * 0.4, fine * 1.4, twig)) + 0.2 * exp(-twig * 260.0));
        }
        c += vec3(0.86, 0.9, 1.0) * min(line, 1.0) * smoothstep(0.08, 0.4, bolt.x) * uKind.y * (1.0 - smoothstep(base0 - 0.01, base0 + 0.02, e));
      }
    }
  }
  // The low clouds, in front of all the others.
  if (full > 0.002) lay_(c, heap / full, full);
  // A rainbow stands where it does in the sky: a ring 42 degrees out from the point right opposite
  // the sun, red on the outside. uRoam.w is how much there is of it, with rain falling and the sun
  // out and low. It is strongest near the ground, where the rain is, and paler over clouds.
  if (uRoam.w > 0.003) {
    float az = (p.x - sun.x) * uWide / ROUND * TAU, el = radians((p.y - SHORE) / max(uCeil - SHORE, 0.01) * uTop - 0.833), sa = radians(a);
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
`;
