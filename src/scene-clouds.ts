/** The clouds, laid over the sky `c` at `p`. Part of the picture of a day: it needs what `WORLD` in
 *  scene-day.ts sets up (the noise, the light of the hour, uDeck, uKind, uAir, uFall), and is called
 *  from `sky`, once for a pixel, also for the lake's mirror. `q` is p with x in picture heights, `e`
 *  how high over the shore, 0 to 1, `near` the colour of the sky low down, `golden` how near sunrise
 *  or sunset it is, `side` how near the sun's side of the sky, `thin` 1 less the overcast.
 *
 *  Every cloud has a thickness here, and what one sees comes from that alone. How much it hides, and
 *  how much light comes through it, both fall off with the thickness by the same law (Beer's), so a
 *  thin edge glows with the light behind it and a thick middle stands dark. The low clouds are a slab
 *  with a flat base and a bulging top, and the line of sight goes through it in four steps: overhead it
 *  meets the grey base, further off the sides of the heaps. */
export const CLOUDS = `
// The round swells along the top of a heap.
float swells(float u) { return 0.44 + 0.56 * max(arc(u * 2.3), max(0.85 * arc(u * 3.9 + 0.4), 0.6 * arc(u * 7.3 + 0.1))); }
// How much cloud there is over a place, 0 to 1 and a half on the whole: great swells and lesser ones, turned so that they do not line up.
float mass_(vec2 p) { return noise(p) * 0.62 + noise(mat2(1.66, 1.25, -1.25, 1.66) * p + 17.1) * 0.38; }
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

  float lit_ = mix(0.3, 1.0, smoothstep(-12.0, -2.0, a));
  float sheet = max(uDeck.z, uDeck.y * 0.8);
  vec3 fire = mix(slate, beam * 0.95, hi);
  vec3 plain = mix(mix(near, top, 0.35), vec3(1.0, 0.99, 0.97), smoothstep(6.0, 25.0, a) * 0.85 * thin);
  vec3 wool = mix(plain, fire, dusk_);
  vec3 under_ = mix(top, low, 0.45) * mix(mix(0.62, 0.86, smoothstep(5.0, 30.0, a)), 0.9, veil);
  under_ = mix(under_, slate * 0.8, dusk_);
  vec3 sunny = mix(plain, beam * 0.88, dusk_);
  vec3 dull = mix(under_, vec3(dot(under_, vec3(0.34))), 0.45 * (1.0 - twilit)) * mix(0.9, 1.0, veil);

  // Light that goes on through a cloud keeps close to the way it came: seen from here it is strong
  // round the lamp and soon weaker away from it. sunLobe and moonLobe are how much of it comes to
  // the eye here: a narrow part and a wide one.
  float moonR = length((p - uLuna.xy) * vec2(uWide, 1.0)), sunR = length(ray), sunUp = smoothstep(-5.0, 1.0, a);
  float sunLobe = (0.65 * exp(-sunR * 6.0) + mix(0.35, 0.6, veil) * exp(-sunR * mix(2.0, 1.6, veil))) * sunUp;
  float moonLobe = 0.6 * exp(-moonR * 7.0) + 0.4 * exp(-moonR * 2.2);
  // By night the moon is the lamp. Without a moon in the sky there is none.
  float night = 1.0 - day;
  vec3 silver = (uNight * 0.55 + 0.34) * uLuna.z * night;
  // The northern lights on a cloud by night.
  vec3 green = vec3(0.08, 0.5, 0.32) * lights * uOval.z * uOval.w * 0.3 * dark;
  // The light through the clouds near the sun: gold when it is low, else white.
  vec3 gleam = mix(beam, vec3(1.0, 0.97, 0.9), 0.35);
  vec2 toLamp = mix(onLayer(sun.x, 1.0), onLayer(uLuna.x, 1.0), dark);

  // The low clouds are worked out first and laid on last: behind a closed roof nothing else is seen,
  // and need not be worked out.
  vec4 roof = vec4(0.0);
  if (uDeck.x > 0.02 && uAir.w < 0.99) {
    // Seen from below in perspective: far off they are small and close together. The distance is taken
    // a little more than as it is, so they flatten faster toward the horizon. Heaps that
    // stand apart are smaller than the rolls of a whole cover.
    float away = pow(1.0 / (e + 0.17), 1.4) * mix(2.1, 0.85, veil), climb = away * (0.52 + 0.1 * uKind.x);
    // Far off it would step over whole heaps between one height and the next: there it climbs steeper.
    climb /= 1.0 + climb * 0.2;
    vec2 way = onLayer(p.x, 1.0), blown = vec2(uDeck.w * 0.014 + uRoam.x, uRoam.x * -0.12) * 1.4 + uAir.zy;
    // The line of sight goes up through the slab, and further out as it climbs: how high in it each
    // of the four steps is, from the base to the top, and how much cloud there is over that place.
    vec4 up = vec4(0.0, 0.25, 0.55, 0.9), r = away + climb * up;
    vec4 F = vec4(mass_(way * r.x + blown), mass_(way * r.y + blown), mass_(way * r.z + blown), mass_(way * r.w + blown));
    // They grow, shrink, join and part as they go: a slow field that moves through them, not with
    // them. It also gathers them in flocks with open sky between.
    float flock = (noise(way * r.x * 0.45 + blown + vec2(11.0, uRoam.z)) - 0.5) * mix(0.26, 0.3, veil);
    // How much more cloud there is than it takes to reach up to each step: 0 is the cloud's surface.
    vec4 x = F + flock - (0.74 - 0.38 * uDeck.x - 0.34 * veil - 0.17 * veil * veil) - up * mix(0.22, 0.4, veil);
    // Where the line of sight meets the cloud, as a height in the slab. The steps are weighed
    // smoothly against each other, so no edge shows between one and the next.
    vec4 w = smoothstep(-0.16, 0.16, x);
    w.y *= 1.0 - w.x; w.z *= (1.0 - w.x) * (1.0 - w.y); w.w *= (1.0 - w.x) * (1.0 - w.y) * (1.0 - w.z);
    float hits = w.x + w.y + w.z + w.w;
    if (hits > 0.001) {
      float high_ = dot(w, up) / hits, Fm = dot(w, F) / hits;
      // The lumps, taken once, there: up a side they go by height, on the base by the place, so they are
      // round on both. Those too small to see far off are left out.
      vec2 at = way * (away + min(climb, 1.2) * high_) + blown, P = (at - way * high_ * 0.95) * 4.1 + 3.0;
      float fine = away / (e + 0.17) * uPixel * 8.0, s = 0.0, amp = 0.55;
      for (int i = 0; i < 3; i++) {
        s += amp * (abs(noise(P) * 2.0 - 1.0) - 0.36) * (1.0 - smoothstep(0.3, 1.0, fine));
        P = mat2(1.7, 1.3, -1.3, 1.7) * P + 11.7; amp *= 0.55; fine *= 2.1;
      }
      s *= mix(mix(0.14, 0.24, smoothstep(0.0, 0.3, e)), 0.16, veil);
      x += s;
      vec4 deep = max(x, 0.0), pass = exp(-deep * 16.0);
      // Front to back: what each step adds is what the ones before it let through.
      vec4 add = (1.0 - pass) * vec4(1.0, pass.x, pass.x * pass.y, pass.x * pass.y * pass.z);
      float on = dot(add, vec4(1.0));
      // The light from above has the cloud over the place to go through: bright at the crown and the
      // edges, grey on the base where much lies over it. What goes in is also thrown about in there,
      // and comes deeper. The height is the weighed one, so the side of a heap has no terraces.
      float thick = dot(add, deep) / max(on, 1e-3), over = max(0.0, dot(w, x) / hits - s * 0.45 * (1.0 - veil));
      float light = mix(mix(exp(-over * 11.0), exp(-over * 3.0), 0.4 + 0.35 * veil), 1.0, smoothstep(0.0, 0.75, high_) * (1.0 - 0.7 * veil));
      // A side that is turned to the lamp is brighter than one turned from it.
      float turned = clamp((Fm - mass_(at + toLamp * 0.24)) * 3.2 - s * mix(1.8, 3.2, veil), -1.0, 1.0);
      float risen = smoothstep(-7.5, 1.0, late), lowsun = dusk_ * risen;
      // A low sun shines in under them: then the base is lit, by its own relief.
      float l1 = clamp(light + turned * mix(0.22, 0.34, veil), 0.0, 1.0);
      l1 = mix(l1, clamp(0.5 + turned * 0.7 + 0.35 * light - 0.35 * side, 0.0, 1.0), lowsun * 0.8);
      vec3 body = mix(dull * (1.0 - 0.25 * uKind.y) * mix(0.95, 0.52, veil), mix(dull * 1.1, sunny * mix(1.06, 1.3, veil), mix(1.0, risen, golden)), l1);
      // The lamp behind them: thin parts glow, thick ones stand dark against it.
      float glow = exp(-thick * mix(9.0, 2.6, veil));
      body *= 1.0 - 0.3 * sunLobe * (1.0 - glow) * (1.0 - veil);
      body += gleam * sunLobe * glow * mix(0.6, 0.85, veil);
      body = body * mix(1.0, 0.8, dark) + silver * (0.08 + 0.16 * l1 + moonLobe * (0.2 + mix(2.6, 5.5, veil) * glow)) + green * (0.4 + 0.6 * l1);
      // Far off there is more air in front of them: paler, nearer the colour of the sky low down.
      body = mix(body, mix(low, top, 0.2), 0.55 * (1.0 - smoothstep(0.02, 0.3, e)) * (1.0 - 0.6 * veil));
      roof = vec4(body, on * smoothstep(0.0, 0.03, e) * (1.0 - uAir.w) * smoothstep(0.02, 0.12, uDeck.x));
    }
  }

  // The high and the middle clouds.
  if (roof.a < 0.985) {
    // uRoam: how far the hours that have gone by have carried the low clouds and the high ones, which
    // go in a wind of their own, and how far they have changed shape meanwhile. They stand higher
    // than the low ones, so they are smaller and lie flatter.
    vec2 W = onLayer(p.x, pow(1.0 / (e + 0.24), 1.15)) * 1.5 + vec2(uDeck.w * 0.006 + uRoam.y, uRoam.y * 0.15) + uAir.yz;
    float knob = 0.0, knob2 = 0.0, bend = noise(W * 0.7 + vec2(5.0, uRoam.z * 0.5)), ice = 0.0, felt = 0.0;
    // The high ones are ice: fine strands that the wind has drawn out and bent.
    if (uDeck.z > 0.01) {
      vec2 fz = vec2(W.x * 0.8 + W.y * 0.5, W.y * 3.4 - W.x * 2.1 + 3.4 * bend);
      float strand = noise(fz) * 0.5 + noise(fz * vec2(2.1, 3.7) + 9.0) * 0.32 + noise(fz * vec2(4.6, 11.0) + 29.0) * 0.18;
      ice = max(0.0, strand + (bend - 0.5) * 0.5 - mix(0.66, 0.36, uDeck.z)) * 2.4 * smoothstep(0.0, 0.2, uDeck.z);
    }
    // The middle ones are a sheet of felt, thick and thin by turns. Where they are small round ones in rows there is little of it.
    float much = uDeck.y * (1.0 - 0.75 * uKind.z);
    if (much > 0.01) {
      vec2 M = W * 1.5 + bend * 0.8 + 31.0;
      knob = noise(M * 2.1 + 7.0); knob2 = noise(M * 4.6 + 3.0);
      felt = max(0.0, noise(M) * 0.36 + knob * 0.3 + knob2 * 0.2 + noise(M * 9.7 + 19.0) * 0.14 - mix(0.68, 0.3, much)) * 2.6 * smoothstep(0.0, 0.2, much);
    }
    // Its lumps are lit on the side that is turned to the lamp.
    float turned = 0.0;
    if (felt > 0.02) {
      vec2 N = W * 1.5 + bend * 0.8 + 31.0 + toLamp * 0.3;
      turned = clamp((knob - noise(N * 2.1 + 7.0) + (knob2 - noise(N * 4.6 + 3.0)) * 0.6) * 1.1, -1.0, 1.0) * min(1.0, felt * 2.0);
    }
    float rise = smoothstep(0.0, 0.14, e), depth = (ice * mix(0.35, 1.0, smoothstep(0.0, 0.4, e)) + felt * 1.6) * rise;
    float cloud = mix((1.0 - exp(-depth * 1.7)) * 0.95, uAir.x * 0.5, uAir.w);
    float through = exp(-depth * 1.1);
    // Thin they are white, or the colour of the low sun, and thick they are grey. A low sun shines up into
    // them, so they are not dark in the middle, except toward it, where they stand against the light.
    vec3 body = mix(wool, under_, clamp((1.0 - through) * (0.6 + 0.4 * sheet) - turned * 0.5, 0.0, 1.0) * mix(1.0, 0.25 + 0.75 * side, dusk_ * hi));
    body += gleam * sunLobe * through * 0.5 * (0.3 + 0.7 * thin);
    body = body * mix(1.0, 0.8, dark) + silver * (0.08 + 0.14 * through + moonLobe * (0.08 + 1.3 * through)) + green * 0.5;
    lay_(c, body, cloud);
    // Middle clouds that do not cover the sky are small round ones in rows, seen from below: a
    // mackerel sky. Far off they are small and close, and the rows bend like ripples in sand.
    if (uKind.z > 0.01 && uAir.w < 0.99) {
      float off = 1.0 / (e + 0.22);
      // Squeezed one way here so that each cloudlet below comes out round on the layer, whichever way one looks.
      vec2 m = onLayer(p.x, pow(off, 1.3)) * vec2(1.2, 2.85) + vec2(uDeck.w * 0.01 + uRoam.y * 1.4, 0.0) + uAir.zy * 2.0;
      float tiny = smoothstep(0.15, 0.5, 1.3 * pow(off, 2.3) * 2.85 / (1.0 - SHORE) * uPixel * 3.6);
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
      lay_(c, mix(shade_, glow, mix(pale, 0.7, tiny)), flock * uKind.z * 0.9 * lit_ * (1.0 - 0.85 * cloud) * (1.0 - uAir.w));
    }
  }
  if (uKind.y > 0.01 && uAir.w < 0.99) {
    vec3 pale_ = silver * 0.22;
  // A thunderhead: a tower of many swells with younger towers on its flank, a dark flat base
  // with a ragged shelf, and on top the anvil, ice that the wind draws out far ahead of it.
  if (uKind.y > 0.01) {
    float Xs = X - stormAt(), wd = uFall.w < 0.0 ? -1.0 : 1.0, D = Xs * wd;
    // Y is how high over its base, in picture heights, and D how far downwind of its middle.
    float base0 = 0.17, Y = (e - base0) * 0.64;
    vec3 bolt = strike();
    if (abs(D) < 1.5 && Y > -0.04 && Y < 0.56) {
      vec2 Pn = vec2(Xs, Y) * 9.0 + 3.0;
      float b = noise(Pn), b3 = noise(Pn * 3.7 + 5.0) - 0.5, b2 = noise(Pn + l * 0.5), lean = 0.07;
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
        float topj = hj * pow(1.0 - sj * sj, 0.5) * (0.7 + 0.3 * swells(D * (4.0 + 0.8 * n) + 3.7 * n + sd)) + (b - 0.5) * 0.045 + b3 * 0.024;
        float depth = topj - Y;
        float shade = 1.0 - 0.2 * step(depth, 0.0) * (1.0 - smoothstep(0.0, 0.022, -depth)) * (1.0 - sj * sj) * (1.0 - sj * sj);
        storm *= shade;
        form *= shade * shade;
        float lightj = 0.8 + 0.2 * exp(-max(depth, 0.0) / 0.05) * (0.4 + 0.6 * max(l.y, 0.0)) * (1.0 - sj * sj * sj * sj) + sj * l.x * wd * 0.3 + (b - b2) * 1.1 + b3 * 0.3;
        float in_ = smoothstep(0.0, 0.014, depth);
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
  lay_(c, roof.rgb, roof.a);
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
