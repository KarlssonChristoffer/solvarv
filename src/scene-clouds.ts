/** The clouds, laid over the sky `c` at `p`. Part of the picture of a day: it needs what `WORLD` in
 *  scene-day.ts sets up (the noise, the light of the hour, uDeck, uKind, uAir, uFall), and is called
 *  from `sky`, once for a pixel, also for the lake's mirror. `q` is p with x in picture heights, `e`
 *  how high over the shore, 0 to 1, `near` the colour of the sky low down, `golden` how near sunrise
 *  or sunset it is, `side` how near the sun's side of the sky, `thin` 1 less the overcast.
 *
 *  A cloud has a lit side and a shaded one. The light comes from where the sun stands in the
 *  picture, by night from the moon, so every swell is bright toward it and grey away from it. */
export const CLOUDS = `
// The round swells along the top of a heap.
float swells(float u) { return 0.44 + 0.56 * max(arc(u * 2.3), max(0.85 * arc(u * 3.9 + 0.4), 0.6 * arc(u * 7.3 + 0.1))); }
// A line in straight pieces with a bend at every whole number: the path of lightning.
float kink(float x, float s) { float i = floor(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), x - i) - 0.5; }

vec3 clouds(vec3 c, vec2 p, vec2 q, float e, vec3 near, float golden, float side, float thin) {
  float X = (p.x - 0.5) * uWide;
  // The way to the light from here. By day the sun is high whatever its place in the picture, so
  // the light falls from above and leans to its side. Low, it shines from the side. By night it is
  // the moon, or the sky straight up.
  vec2 ray = (sun - p) * vec2(uWide, 1.0);
  vec2 sunward = normalize(normalize(ray + vec2(0.0, 1e-3)) + vec2(0.0, 0.3 + 1.5 * smoothstep(2.0, 35.0, a)));
  vec2 moonward = normalize((uLuna.xy - p) * vec2(uWide, 1.0) + vec2(0.0, 0.25));
  vec2 l = normalize(mix(sunward, mix(vec2(0.0, 1.0), moonward, min(1.0, uLuna.z * 2.0)), dark) + vec2(0.0, 1e-3));
  float glare = exp(-dot(ray, ray) * 3.5) * smoothstep(-6.0, 2.0, a);

  // High clouds are thin streaks, and the middle ones fill them out to a sheet.
  float sheet = max(uDeck.z, uDeck.y * 0.8);
  vec2 w = vec2(q.x * 0.9 + uDeck.w * 0.006, pow(e, 0.75) * 4.6) + uAir.yz;
  float thick = fbm(w * vec2(1.3, 1.6) + (noise(w * vec2(2.0, 3.0) + 4.0) * 0.66 + noise(w * vec2(4.1, 6.2)) * 0.3) * 0.8);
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
  vec3 fire = mix(mix(top, low, 0.4) * 0.8, mix(uDusk * vec3(1.15, 0.72, 0.62), uDay, smoothstep(0.0, 12.0, a)), golden * (0.35 + 0.65 * side));
  vec3 plain = mix(mix(near, top, 0.35), vec3(1.0, 0.99, 0.97), smoothstep(6.0, 25.0, a) * 0.85 * thin);
  vec3 wool = mix(plain, fire, golden * thin);
  vec3 under_ = mix(top, low, 0.45) * mix(mix(0.62, 0.86, smoothstep(5.0, 30.0, a)), 0.9, veil);
  wool = mix(wool, under_, core * (0.35 + 0.5 * sheet));
  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  c = mix(c, wool, cloud * mix(0.74, 0.92, sheet) * lit_);

  // Middle clouds that do not cover the sky are small round ones in rows, seen from below: a
  // mackerel sky. Far off they are small and close, and the rows bend like ripples in sand.
  if (uKind.z > 0.01 && uAir.w < 0.99) {
    float off = 1.0 / (e + 0.22);
    vec2 m = vec2(X * off * 1.6 + uDeck.w * 0.01, off * 3.2) + uAir.zy * 2.0;
    float tiny = smoothstep(0.15, 0.5, fwidth(m.y) * 3.6);
    vec2 g = vec2(m.x * 8.5 + 1.3 * noise(m * vec2(0.6, 1.3) + 8.0), m.y * 3.6 + 1.3 * noise(m * vec2(1.1, 0.5) + 4.0) + 0.3 * sin(m.x * 2.3));
    vec2 id = floor(g), f = g - id;
    // Where the layer is thick the cloudlets are large and grow together, and at its edge they
    // are small and few.
    float patch_ = smoothstep(0.34, 0.62, noise(m * 0.16 + 13.0));
    float field = 0.0;
    vec2 toward = vec2(0.0);
    for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) {
      vec2 cell = vec2(float(i), float(j)), at = id + cell;
      float h = hash(at + 11.0);
      vec2 o = (cell + 0.5 + (vec2(hash(at + 3.7), hash(at + 8.3)) - 0.5) * 0.7 - f) / vec2(1.0, 0.7);
      float v = max(0.0, 1.0 - dot(o, o) / (mix(0.16, 0.56, h) * (0.35 + 0.65 * patch_)));
      field += v * v;
      toward += o * v * v;
    }
    float flock = mix(smoothstep(0.0, 0.6, field), 0.45, tiny) * patch_ * smoothstep(0.08, 0.3, e);
    // Each is lit on its sun side and grey in its thick middle.
    float lobe = -dot(vec2(toward.x, -toward.y) / max(length(toward), 1e-3), l) * (1.0 - smoothstep(0.25, 0.9, field));
    float pale = clamp(0.78 + 0.3 * lobe - 0.25 * smoothstep(0.3, 1.1, field), 0.0, 1.0);
    c = mix(c, mix(under_, wool, mix(pale, 0.7, tiny)), flock * uKind.z * 0.85 * lit_ * (1.0 - uAir.w));
  }
  if ((uDeck.x > 0.02 || uKind.y > 0.01) && uAir.w < 0.99) {
    vec3 sunny = mix(plain, fire * 1.08, golden * 0.8 * thin);
    vec3 dull = mix(under_, vec3(dot(under_, vec3(0.34))), 0.45) * mix(0.9, 1.0, veil);
    // The moon and the northern lights on a cloud by night.
    vec3 pale_ = (uNight * 0.5 + 0.28) * uLuna.z * 0.22, green = vec3(0.08, 0.5, 0.32) * lights * uOval.z * uOval.w * 0.3;
    // Low clouds are heaps, seen from the side: a flat grey base, all at one height, and a top of
    // round swells. Those far off stand low over the horizon, small, pale and close together. With
    // more of the sky covered they grow into one another. By night there are fewer to see, and
    // they are soft.
    float loose = 1.0 - smoothstep(0.6, 0.95, uDeck.x), from_ = mix(0.8, 0.22, uDeck.x) + 0.08 * dark;
    for (int i = 0; i < 5; i++) {
      float k = float(i), ey = 0.07 + 0.075 * k + 0.016 * k * k, big = 0.22 + ey * 1.05;
      float rel0 = e - ey;
      if (rel0 < -0.03 * big || rel0 > big * (0.62 + 0.75 * uKind.x)) continue;
      float x = (X + uDeck.w * 0.012 * big) / (0.5 * big) + uAir.z * 3.0 + k * 17.3;
      // Each heap is a dome: steep at its ends and round over the middle.
      float cover = smoothstep(from_, from_ + 0.4, noise(vec2(x * 1.1, k * 5.0 + uAir.y)));
      // Most of the sky has no heap in it, and the rest of this is not worked out there.
      if (cover <= (dark > 0.0 ? 0.0 : 0.14)) continue;
      float n1 = noise(vec2(x * 0.6 + 9.0, k));
      float heap = mix(sqrt(max(0.0, cover - 0.14) / 0.86) * (0.6 + 0.4 * cover), pow(cover, 0.45), dark) * big * 0.27 * (0.45 + n1) * (1.0 + 0.8 * dark * (1.0 - uKind.x));
      // Where the air rises hard, the largest heaps grow into towers.
      heap *= 1.0 + 1.3 * uKind.x * (1.0 - 0.6 * dark) * smoothstep(0.42, 0.75, n1);
      // Nor over its top.
      if (rel0 > 1.5 * heap + 0.02 * big) continue;
      // No two swells are as wide either.
      float u = x + 0.35 * noise(vec2(x * 1.7, k + 3.0));
      float rel = rel0 - 0.035 * big * (noise(vec2(x * 0.5, k + 7.0)) - 0.5);
      // Smaller lumps on the swells, and the same lumps a step toward the light, to tell which
      // side of each is lit.
      vec2 P = vec2(x, rel / (0.5 * big)) * 2.4 + vec2(0.0, k * 9.0);
      float b = noise(P), b2 = noise(P + l * 0.45);
      float prof = mix(swells(u), 0.78, 0.4 * dark);
      float tall = heap * prof + (b - 0.5) * (0.5 + 0.5 * dark) * heap, fuzz = 0.011 * big * (1.0 + 5.0 * dark);
      float body = smoothstep(0.0, fuzz, rel) * (1.0 - smoothstep(tall - fuzz, tall, rel)) * step(1e-4, heap);
      if (body < 0.002) continue;
      // How the top slopes here, and so how much of the light its surface meets.
      float slope = heap * (swells(u + 0.07) - swells(u - 0.07)) / (0.07 * big);
      float facing = dot(normalize(vec2(-slope, 1.0)), l);
      float t = clamp(rel / max(tall, 1e-4), 0.0, 1.0), depth = tall - rel;
      float light = facing * exp(-depth / (0.4 * heap + 1e-4)) * 0.7 + (b - b2) * 2.2 + l.y * (t - 0.42) * 0.9;
      // Lower rows of swells stand in front, each with a bright crown and the shadow it throws
      // on the one behind.
      float f1 = heap * (0.64 * (0.3 + 0.7 * max(arc(u * 3.1 + 0.6), 0.7 * arc(u * 5.7))) + (b - 0.5) * 0.3);
      float f2 = heap * (0.36 * (0.3 + 0.7 * max(arc(u * 4.3 + 0.2), 0.7 * arc(u * 6.9 + 0.5))) + (b - 0.5) * 0.22);
      float crisp = (1.0 - dark) * (1.0 - 0.5 * golden), wide_ = 5.0 * fuzz;
      light -= crisp * (0.42 * step(f1, rel) * (1.0 - smoothstep(f1, f1 + wide_, rel)) + 0.34 * step(f2, rel) * (1.0 - smoothstep(f2, f2 + wide_, rel)));
      light += crisp * max(l.y, 0.0) * (0.3 * step(rel, f1) * (1.0 - smoothstep(0.0, wide_, f1 - rel)) + 0.25 * step(rel, f2) * (1.0 - smoothstep(0.0, wide_, f2 - rel)));
      float bright = smoothstep(-0.72, 0.55, light);
      // The base is flat and in its own shade, unless the light comes from below the horizon.
      bright *= 1.0 - 0.62 * (1.0 - smoothstep(0.0, 0.34, t)) * smoothstep(-0.3, 0.25, l.y);
      // A cloud in front of the sun is dark with a bright lining.
      float lining = exp(-depth / (0.035 * big)) * glare;
      bright = bright * (1.0 - 0.3 * glare * (1.0 - golden)) + lining * 0.6 + golden * 0.35 * exp(-depth / (0.03 * big)) * max(facing, 0.0);
      // Far off there is more air in the way: paler, bluer and with less shade.
      float far_ = 1.0 - smoothstep(0.05, 0.42, ey);
      bright = mix(bright, 0.66, 0.4 * far_);
      vec3 puff = mix(mix(mix(dull, sunny, 0.3 * (1.0 - golden) * (1.0 - dark)), top, 0.3 * golden) * mix(1.0, 0.74, golden), sunny, clamp(bright, 0.0, 1.0));
      puff = mix(puff, mix(low, top, 0.2), 0.5 * far_);
      // By night a cloud is a dim shape with a soft edge. What lights there are fall on it from
      // the moon's side, and from the northern lights far above it.
      puff = mix(puff, mix(top, low, 0.5) * (0.85 + 0.5 * uLuna.z), 0.6 * dark);
      puff += (pale_ * (0.25 + 1.2 * bright) + green * smoothstep(0.3, 1.0, t)) * dark;
      float seen = mix(1.0, smoothstep(0.5, 2.5, k), dark);
      c = mix(c, puff, body * mix(mix(0.55, 0.96, lit_), 0.82, dark) * loose * seen * (1.0 - uAir.w));
    }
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
        c = mix(c, min(storm, 1.0), mass * uKind.y * mix(mix(0.6, 0.97, lit_), 0.99, dark));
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
    // A full cover is one layer seen from below: dark bellies with lighter gaps between them.
    float off = 1.0 / (e + 0.17);
    vec2 h = vec2(X * off * 1.1 + uDeck.w * 0.014, off * 2.1) + uAir.zy;
    float heap = fbm(h + (noise(h * 2.6 + 9.0) - 0.5) * 0.5);
    float base = mix(0.76, 0.24, uDeck.x);
    float body = smoothstep(base, base + 0.09, heap) * smoothstep(0.0, 0.05, e) * (1.0 - uAir.w) * smoothstep(0.5, 0.85, uDeck.x);
    float belly = smoothstep(base + 0.03, base + 0.36, heap);
    // Great rolls of it are thicker and darker, and far off under the edge it is lighter.
    float roll = smoothstep(0.3, 0.72, noise(h * vec2(0.45, 0.8) + 21.0));
    vec3 grey = dull * mix(1.0, 0.76, roll) * mix(1.12, 1.0, smoothstep(0.0, 0.3, e));
    c = mix(c, mix(sunny * mix(1.0, 1.08, veil), grey, belly * mix(0.66, 0.84, veil)), body * mix(0.55, 0.96, lit_));
  }
  return c;
}
`;
