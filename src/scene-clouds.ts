/** The clouds, laid over the sky `c` at `p`. Part of the picture of a day: it needs what `WORLD` in
 *  scene-day.ts sets up (the noise, the light of the hour, uDeck, uKind, uAir, uFall), and is called
 *  from `sky`, once for a pixel, also for the lake's mirror. `q` is p with x in picture heights, `e`
 *  how high over the shore, 0 to 1, `near` the colour of the sky low down, `golden` how near sunrise
 *  or sunset it is, `side` how near the sun's side of the sky, `thin` 1 less the overcast.
 *
 *  A cloud has a lit side and a shaded one. The light comes from where the sun stands in the
 *  picture, by night from the moon, so every swell is bright toward it and grey away from it.
 *  A heap is a soft mass: the light goes into it, so it is grey where much cloud lies between a
 *  place and the light, and its outline is lumps on lumps. */
export const CLOUDS = `
// The round swells along the top of a heap.
float swells(float u) { return 0.44 + 0.56 * max(arc(u * 2.3), max(0.85 * arc(u * 3.9 + 0.4), 0.6 * arc(u * 7.3 + 0.1))); }
// Round lumps on round lumps with a crease where two meet, as on a heap cloud: 0 in a crease, and
// about a third on the whole. Each size is turned a little, so that they do not line up.
float puffs(vec2 p) {
  float s = 0.0, a = 0.53;
  for (int i = 0; i < 4; i++) { float n = noise(p) * 2.0 - 1.0; s += a * (sqrt(n * n + 0.012) - 0.1); p = mat2(1.7, 1.25, -1.25, 1.7) * p + 11.7; a *= 0.5; }
  return s;
}
// The great swells of a heap alone, without its small lumps: what the light and the shade go by.
float swell(vec2 p) { return noise(p) * 0.67 + noise(p * 2.03 + 17.1) * 0.33; }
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
  vec2 ray = (sun - p) * vec2(uWide, 1.0);
  // Straight over a sun that is some way up, the way to it and the lean upward cancel. There the
  // light is left short instead of stretched to full length, so it falls flat on the clouds: at
  // full length it would turn from one side to the other in a thin strip, a line up from the sun.
  vec2 sunward = normalize(ray + vec2(0.0, 1e-3)) + vec2(0.0, 0.3 + 1.5 * smoothstep(2.0, 35.0, a));
  sunward /= sqrt(dot(sunward, sunward) + 0.12);
  vec2 moonward = normalize((uLuna.xy - p) * vec2(uWide, 1.0) + vec2(0.0, 0.25));
  vec2 l = mix(sunward, mix(vec2(0.0, 1.0), moonward, min(1.0, uLuna.z * 2.0)), dark);
  // The same with depth: a little of the light always falls on the side we see.
  vec3 l3 = normalize(vec3(l, 0.5));
  float glare = exp(-dot(ray, ray) * 3.5) * smoothstep(-6.0, 2.0, a);
  // The light of a low sun on a cloud: the page's dusk colour at full strength, red with the sun on
  // the horizon, gold a little above it and white high up, and pinker the further from the sun.
  // The page's colour is only its hue: a dark dusk ink would make every sunset cloud brown.
  vec3 hue_ = mix(uDusk / max(max(uDusk.r, uDusk.g), max(uDusk.b, 0.02)), vec3(1.0, 0.7, 0.6), 0.3);
  vec3 beam = mix(hue_ * vec3(1.0, 0.84, 0.82), mix(hue_, vec3(1.0, 0.9, 0.72), 0.55), smoothstep(-2.0, 7.0, a));
  beam = mix(beam, vec3(1.0, 0.98, 0.95), smoothstep(7.0, 28.0, a)) * mix(vec3(1.0, 0.86, 0.93), vec3(1.0), side);
  // The shadow of the Earth comes up from behind and goes over the sky toward the sun: overhead
  // the light leaves the clouds first, and low down where the sun went under it stays the longest.
  // So a sunset goes out from one end to the other, and never all at once. \`late\` is the height of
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

  // High clouds are thin streaks, and the middle ones fill them out to a sheet.
  float sheet = max(uDeck.z, uDeck.y * 0.8);
  // uRoam: how far the hours that have gone by have carried the low clouds and the high ones, which
  // go in a wind of their own, and how far they have changed shape meanwhile.
  vec2 w = vec2(q.x * 0.9 + uDeck.w * 0.006 + uRoam.y, pow(e, 0.75) * 4.6 + uRoam.y * 0.15) + uAir.yz;
  float thick = fbm(w * vec2(1.3, 1.6) + (noise(w * vec2(2.0, 3.0) + 4.0) * 0.66 + noise(w * vec2(4.1, 6.2)) * 0.3) * 0.8) + (noise(w * vec2(1.1, 1.4) + vec2(3.0, uRoam.z * 0.7)) - 0.5) * 0.16;
  float from = mix(0.7, 0.33, sheet);
  float cloud = smoothstep(from, from + 0.3, thick) * smoothstep(0.0, 0.16, e) * (1.0 - smoothstep(0.55, 1.0, e) * (1.0 - sheet));
  // High clouds alone are ice: fine strands that the wind has drawn out and bent.
  if (cloud > 0.002 && uDeck.y < 0.5) {
    vec2 fz = vec2(w.x * 1.5 + w.y * 0.5, w.y * 8.0 - w.x * 1.7 + 2.6 * noise(w * vec2(0.7, 0.9) + 5.0));
    float strand = noise(fz) * 0.55 + noise(fz * vec2(1.9, 3.1) + 9.0) * 0.45;
    cloud *= mix(1.0, smoothstep(0.3, 0.7, strand) * 1.2, 1.0 - smoothstep(0.15, 0.5, uDeck.y));
  }
  cloud = mix(min(cloud, 1.0), uAir.x * 0.5, uAir.w);
  float core = smoothstep(from + 0.12, from + 0.46, thick);
  vec3 fire = mix(slate, beam * 0.95, hi);
  vec3 plain = mix(mix(near, top, 0.35), vec3(1.0, 0.99, 0.97), smoothstep(6.0, 25.0, a) * 0.85 * thin);
  vec3 wool = mix(plain, fire, dusk_);
  vec3 under_ = mix(top, low, 0.45) * mix(mix(0.62, 0.86, smoothstep(5.0, 30.0, a)), 0.9, veil);
  under_ = mix(under_, slate * 0.8, dusk_);
  // A low sun shines up into them, so they are not dark in the middle, except toward the sun,
  // where they stand against the light: dark, with a bright edge where they thin out.
  wool = mix(wool, under_, core * (0.35 + 0.5 * sheet) * mix(1.0, 0.25 + 0.75 * side, dusk_ * hi));
  wool = mix(wool, beam + 0.12, glare * (1.0 - core) * 0.6 * dusk_);
  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  lay_(c, wool, cloud * mix(0.74, 0.92, sheet) * lit_);

  // Middle clouds that do not cover the sky are small round ones in rows, seen from below: a
  // mackerel sky. Far off they are small and close, and the rows bend like ripples in sand.
  if (uKind.z > 0.01 && uAir.w < 0.99) {
    float off = 1.0 / (e + 0.22);
    // Squeezed one way here so that each cloudlet below comes out round on the layer, whichever way one looks.
    vec2 m = onLayer(p.x, pow(off, 1.3)) * vec2(1.2, 2.85) + vec2(uDeck.w * 0.01 + uRoam.y * 1.4, 0.0) + uAir.zy * 2.0;
    float tiny = smoothstep(0.15, 0.5, max(fwidth(m.y), fwidth(m.x) * 0.5) * 3.6);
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
    field *= 0.5 + 0.65 * lump + 0.45 * lump2;
    float flock = mix(smoothstep(0.03, 1.0, field), 0.45, tiny) * patch_ * smoothstep(0.08, 0.3, e);
    // We see them from below. A low sun shines on the underside from its own side, so the light
    // goes round each one: bright toward the sun, grey away from it. A high sun shines through
    // from above: the thin edges are bright and the thick middle is grey.
    float round_ = dot(normalize(vec3(-toward.x, toward.y, 2.6)), l3) + (lump2 - noise(g * 5.9 + 17.0 + vec2(l.x, -l.y) * 0.4)) * 0.9;
    float thick_ = smoothstep(0.2, 1.1, field), lowsun = 1.0 - smoothstep(6.0, 28.0, a);
    float pale = mix(1.0 - 0.42 * thick_ + 0.25 * (round_ - l3.z), smoothstep(-0.3, 0.9, round_) - 0.12 * thick_, mix(0.3, 1.0, lowsun));
    // A thin edge has no shade of its own.
    pale = clamp(mix(max(pale, 0.6), pale, smoothstep(0.0, 0.3, field)), 0.0, 1.0);
    // The lit side takes the colour of the light, palest where it is brightest, and the shade
    // that of the sky round it.
    vec3 glow = mix(wool, mix(fire * 1.1, vec3(1.0, 0.9, 0.78), 0.35 * side), 0.6 * golden * thin * pale * pale);
    vec3 shade_ = mix(under_, c * 0.8, 0.4);
    lay_(c, mix(shade_, glow, mix(pale, 0.7, tiny)), flock * uKind.z * 0.9 * lit_ * (1.0 - uAir.w));
  }
  if ((uDeck.x > 0.02 || uKind.y > 0.01) && uAir.w < 0.99) {
    vec3 sunny = mix(plain, beam * 0.88, dusk_);
    vec3 dull = mix(under_, vec3(dot(under_, vec3(0.34))), 0.45 * (1.0 - twilit)) * mix(0.9, 1.0, veil);
    // The moon and the northern lights on a cloud by night.
    vec3 pale_ = (uNight * 0.5 + 0.28) * uLuna.z * 0.22, green = vec3(0.08, 0.5, 0.32) * lights * uOval.z * uOval.w * 0.3;
    // A thunderhead: a tower of many swells with younger towers on its flank, a dark flat base
    // with a ragged shelf, and on top the anvil, ice that the wind draws out far ahead of it.
    if (uKind.y > 0.01) {
      float Xs = X - stormAt(), wd = uFall.w < 0.0 ? -1.0 : 1.0, D = Xs * wd;
      // Y is how high over its base, in picture heights, and D how far downwind of its middle.
      float base0 = 0.17, Y = (e - base0) * 0.64;
      vec3 bolt = strike();
      if (abs(D) < 1.5 && Y > -0.04 && Y < 0.56) {
        vec2 Pn = vec2(Xs, Y) * 9.0 + 3.0;
        float b = noise(Pn), b2 = noise(Pn + l * 0.5), lean = 0.07;
        vec3 L3 = normalize(vec3(l.x * wd, l.y, 0.55));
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
          float sj = (D - cj) / wj;
          if (abs(sj) >= 1.0) continue;
          float topj = hj * pow(1.0 - sj * sj, 0.5) * (0.7 + 0.3 * swells(D * (4.0 + 0.8 * n) + 3.7 * n + sd)) + (b - 0.5) * 0.03;
          float depth = topj - Y;
          float shade = 1.0 - 0.2 * step(depth, 0.0) * (1.0 - smoothstep(0.0, 0.022, -depth)) * (1.0 - sj * sj) * (1.0 - sj * sj);
          storm *= shade;
          form *= shade * shade;
          float lightj = 0.8 + 0.2 * exp(-max(depth, 0.0) / 0.05) * (0.4 + 0.6 * max(l.y, 0.0)) * (1.0 - sj * sj * sj * sj) + sj * l.x * wd * 0.3 + (b - b2) * 1.1;
          float in_ = smoothstep(0.0, 0.008, depth);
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
    // Low clouds are one layer seen from below, in perspective: heaps far apart when little of the
    // sky is covered, grown into one grey roof when all of it is. Their bases are all at one
    // height, so far off they are squeezed into thin flat bands low over the horizon, and the
    // gaps between them close up there.
    float off = 1.0 / (e + 0.17);
    // The distance is taken a little more than as it is, so the heaps flatten faster toward the
    // horizon and lie there in long low rows, the same whichever way one looks.
    vec2 h = onLayer(p.x, pow(off, 1.4)) * mix(1.4, 0.85, veil) + vec2(uDeck.w * 0.014 + uRoam.x, uRoam.x * -0.12) + uAir.zy;
    // Heaps that stand apart are smaller than the rolls of a whole cover.
    vec2 hw = h * mix(1.7, 1.0, veil);
    // Each heap is lumps on lumps, seen from below: its outline is eaten into by the creases between
    // them. Far off they are too small to see, and are left out.
    float fine_ = puffs(hw * 3.1 + 3.0) * (1.0 - smoothstep(0.25, 0.9, fwidth(hw.y) * 3.1));
    // They grow, shrink, join and part as they go: a slow field that moves through them, not with them.
    float heap = fbm(hw) + (fine_ - 0.33) * mix(0.24, 0.1, veil) + (noise(hw * 0.8 + vec2(11.0, uRoam.z)) - 0.5) * mix(0.22, 0.1, veil);
    float base = mix(0.68, 0.24, pow(uDeck.x, 0.7));
    float near_ = smoothstep(0.0, 0.04, e);
    float body = smoothstep(base, base + mix(0.06, 0.09, veil), heap) * near_ * (1.0 - uAir.w) * smoothstep(0.02, 0.15, uDeck.x);
    if (body > 0.002) {
      float belly = smoothstep(base + 0.03, base + 0.36, heap);
      // The edge of each heap that faces the sun is lit, the one away from it in shade. The sun
      // stands ahead, so toward it is toward the horizon, the way the sun is.
      vec2 toSun = onLayer(sun.x, 1.0);
      float lump = clamp((swell(hw) - swell(hw + toSun * 0.22)) * 4.0, -1.0, 1.0);
      // Great rolls of it are thicker and darker, and far off under the edge it is lighter.
      float roll = smoothstep(0.3, 0.72, noise(h * vec2(0.45, 0.8) + 21.0));
      vec3 grey = dull * mix(1.0, 0.76, roll) * mix(1.12, 1.0, smoothstep(0.0, 0.3, e));
      // A low sun shines on their undersides, so then they are not dark there.
      // Low clouds stand a kilometre or two up, so the sun still reaches them for a little while after
      // it has set for the lake, from below and ever redder. Then they are in the shadow of the Earth.
      float risen = smoothstep(-7.5, 1.0, late);
      vec3 sunlit = mix(dull * 1.1, sunny, mix(1.0, risen, golden));
      // A sun on the horizon shines in under them, so away from it their bases glow; toward it
      // they stand against the light, dark, and only their thin edges shine.
      float reach_ = dusk_ * risen;
      float shade = belly * mix(0.72, 0.84, veil) * mix(1.0, 0.55 + 0.45 * side, reach_) - lump * (0.4 + 0.25 * golden) * thin - (fine_ - 0.33) * 0.7 * (1.0 - veil);
      vec3 belly_ = mix(sunlit * mix(1.0, 1.08, veil), grey, clamp(shade, 0.0, 1.0));
      belly_ = mix(belly_, beam * 1.05 + 0.06, (1.0 - belly) * (1.0 - belly) * side * reach_ * 0.7);
      // Far off there is more air in front of them: paler, nearer the colour of the sky low down.
      belly_ = mix(belly_, mix(low, top, 0.2), 0.5 * (1.0 - smoothstep(0.03, 0.4, e)) * (1.0 - veil));
      // By night the moon lights them a little.
      belly_ += pale_ * 0.8 * dark;
      lay_(c, belly_, body * mix(0.55, 0.96, lit_));
    }
  }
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
