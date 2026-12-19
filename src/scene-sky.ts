import { REACH } from "./scene-moon.js";

/** The sky, the sun and the moon, and the far shores. Called once for a pixel, also for the lake's
 *  mirror. Light is laid on as a screen, so it never burns out to a flat white patch. Thin clouds
 *  catch the light and thick ones stand against it, but none hides the sun: it is what the picture
 *  tells. Mist lies on the lake in the morning, when the water is warmer than the air. */
export const BEYOND = `// One layer of stars: few bright and many faint, some bluish and some yellow, and they twinkle
// more the lower they stand, where there is more air to look through.
vec3 starry(vec2 p, float size, float lowness) {
  vec2 g = p * size, i = floor(g);
  float h = hash(i), k = hash(i + 3.1), big = max(0.0, h - 0.86) * 7.0;
  float d = length(fract(g) - 0.5 - (vec2(k, fract(k * 17.0)) - 0.5) * 0.7);
  vec3 hue = mix(vec3(1.0), mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.82, 0.62), smoothstep(0.35, 0.8, fract(k * 57.0))), 0.6);
  float blink = 1.0 - (0.10 + 0.55 * lowness) * (0.5 + 0.5 * sin(uTime * (1.0 + 3.0 * fract(k * 31.0)) + h * 90.0));
  return hue * step(0.86, h) * (1.0 - smoothstep(0.02, 0.085 + 0.06 * big, d)) * (0.4 + 0.6 * big * big) * blink;
}
float grey(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
vec3 screen_(vec3 c, vec3 l) { return 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(l, 0.0, 1.0)); }
vec3 sky(vec2 p, float soft) {
  float e = clamp((p.y - SHORE) / (1.0 - SHORE), 0.0, 1.0);
  vec2 q = vec2(p.x * uWide, p.y), d = (p - sun) * vec2(uWide, 1.0);
  float rise = smoothstep(-13.0, -1.0, a), golden = rise * (1.0 - smoothstep(9.0, 30.0, a));
  float side = exp(-d.x * d.x * 0.8);
  vec3 near = mix(low, mix(low, top, 0.55), golden * (1.0 - side) * 0.85);
  vec3 c = mix(near, top, pow(e, mix(0.62, 0.42, golden * (1.0 - side))));
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(uDusk, uDay, smoothstep(-3.0, 10.0, a)) * exp(-length(d * vec2(0.62, 1.0)) * 3.1) * mix(0.85, 0.28, smoothstep(5.0, 30.0, a)) * rise);

  float thin = 1.0 - veil, r0 = length(d);
  // How wet the air is: rain, snowfall and fog all put water in it.
  float wet = clamp(max(max(uFall.x, uFall.y * 0.8), uKind.w), 0.0, 1.0);
  // By day the sky is deepest overhead, pale and hazy at the horizon, and darker far from the sun.
  c *= 1.0 - day * thin * (0.13 * e * e + 0.10 * smoothstep(0.35, 1.7, r0));
  c = mix(c, c * vec3(0.86, 0.93, 1.04), e * day * thin * 0.6);
  c = mix(c, mix(low, vec3(1.0), 0.45), exp(-e * 8.0) * day * (0.16 + 0.3 * wet) * (1.0 - 0.5 * golden));
  // Round sunrise and sunset the high air turns blue, and stays so through the blue hour,
  // while the horizon under the sun goes from yellow through orange to pink.
  float away = smoothstep(0.55, 1.35, abs(d.x)) * thin;
  // None of it is there by day or deep in the night.
  if (a < 11.0 && a > -18.0) {
  float dusk = smoothstep(-18.0, -10.0, a) * (1.0 - smoothstep(1.0, 11.0, a)) * thin;
  float sunside = exp(-d.x * d.x * 0.45);
  vec3 blue = mix(vec3(0.17, 0.27, 0.60), vec3(0.30, 0.46, 0.80), smoothstep(-6.0, 4.0, a));
  blue *= grey(c) / grey(blue);
  c = mix(c, blue, dusk * mix(0.8, 0.12 + 0.68 * smoothstep(0.08, 0.6, e), sunside));
  float glowing = smoothstep(-10.0, -3.0, a) * (1.0 - smoothstep(2.0, 10.0, a)) * thin;
  c = screen_(c, vec3(1.0, 0.50, 0.38) * exp(-e * 4.2) * (0.25 + 0.75 * sunside) * 0.34 * glowing);
  c = screen_(c, vec3(1.0, 0.62, 0.20) * exp(-e * 9.0) * (0.2 + 0.8 * sunside) * 0.56 * glowing);
  c = screen_(c, vec3(1.0, 0.86, 0.42) * exp(-e * 22.0) * sunside * sunside * 0.45 * glowing);
  // Away from the sun the shadow of the earth rises dark blue from the horizon as the sun goes
  // down, with a pink belt over it where the last red light still reaches the air.
  float edge_ = clamp((0.6 - a) / uTop * 2.2, 0.0, 0.3), belt = smoothstep(-7.5, -4.0, a) * (1.0 - smoothstep(0.0, 3.0, a)) * away;
  c = screen_(c, vec3(0.95, 0.52, 0.60) * bell((e - edge_ - 0.10) / 0.10) * 0.26 * belt);
  c = mix(c, vec3(0.20, 0.28, 0.46) * grey(c) / 0.35, (1.0 - smoothstep(edge_ - 0.07, edge_ + 0.10, e)) * 0.5 * belt * smoothstep(0.5, 2.5, -a));
  }
  // Under a thunderstorm the sky loses its colour and darkens, most where the storm stands.
  float sx = (p.x - 0.5) * uWide - stormAt();
  float gloom = uKind.y * (0.35 + 0.65 * exp(-sx * sx * 0.9));
  c = mix(c, grey(c) * vec3(0.60, 0.67, 0.80) * mix(1.0, 0.62, gloom), gloom * 0.8);
  c *= 1.0 - 0.10 * veil * uFall.x * e;
  if (uKind.y > 0.01) {
    // A flash lights the air and the cloud round it for a moment.
    vec3 bolt = strike();
    float bx = (p.x - 0.5) * uWide - bolt.y;
    c = screen_(c, vec3(0.62, 0.68, 0.95) * bolt.x * (exp(-bx * bx * 2.2) * 0.42 + 0.08));
  }
  // Light comes through the gaps of a broken cover in beams that fan out from the sun, with the
  // shadows of the clouds between them. They show when the sun is low.
  float broken = max(smoothstep(0.12, 0.35, uDeck.x) * (1.0 - smoothstep(0.75, 0.95, uDeck.x)), uKind.x * 0.7);
  float beams = 0.6 * broken * smoothstep(-5.0, 0.0, a) * (1.0 - smoothstep(6.0, 15.0, a)) * thin * exp(-r0 * 1.5) * smoothstep(0.03, 0.16, r0);
  if (beams > 0.003) {
    vec2 way = d / max(r0, 1e-4);
    float fan = noise(way * 3.4 + vec2(uDeck.w * 0.004, uAir.z)) * 0.65 + noise(way * 7.5 + vec2(7.0 - uDeck.w * 0.006, 3.0)) * 0.35;
    float beam = smoothstep(0.40, 0.66, fan);
    c = screen_(c, mix(uDusk, vec3(1.0, 0.95, 0.82), smoothstep(0.0, 14.0, a)) * beam * beams * 0.24);
    c *= 1.0 - 0.13 * beams * (1.0 - beam);
  }
  vec3 air = c;

  // The moon hides the stars behind it, also the part of it that is in shadow.
  vec2 l = (p - uLuna.xy) * vec2(uWide, 1.0);
  float lr = length(l), face = 0.03;
  float on = (1.0 - smoothstep(face - uPixel * 1.4, face, lr)) * smoothstep(0.0, 0.02, p.y - SHORE) * (1.0 - uAir.w);
  shimmer = vec3(0.0);
  if (dark > 0.0) {
    // The Milky Way is a faint band with a dark lane in it, seen only when there is no moon,
    // no twilight and dry air.
    float across = (q.y - 0.40 - q.x * 0.22) * 5.4, cloudy = fbm(q * 2.6 + 3.0);
    float way = dark * dark * (1.0 - smoothstep(0.04, 0.35, uLuna.z)) * (1.0 - wet);
    float milk = (0.22 + 0.78 * cloudy) * bell(across) * (1.0 - 0.5 * bell(across * 3.4 + (cloudy - 0.3) * 2.2)) * smoothstep(0.0, 0.25, e);
    vec3 far = mix(uNight, vec3(0.80, 0.84, 0.95), 0.55) * milk * (0.04 + 0.17 * way);
    // What can be seen of the stars: the faint ones go first in twilight, moonlight and haze,
    // and all of them fade toward the horizon and close to the moon.
    float lowness = 1.0 - smoothstep(0.0, 0.55, e);
    float see = dark * (1.0 - 0.5 * uLuna.z) * (1.0 - 0.6 * wet) * (1.0 - 0.7 * uLuna.z * exp(-lr * 4.0));
    vec3 lamps = starry(q, 26.0, lowness) * 0.95 + starry(q + 5.0, 46.0, lowness) * 0.62 * smoothstep(0.15, 0.5, see) + starry(q + 9.0, 80.0, lowness) * 0.36 * smoothstep(0.35, 0.75, see);
    far += lamps * smoothstep(0.02, 0.22 + 0.25 * wet, e) * mix(vec3(1.0), uNight + 0.35, 0.3) * (1.0 - soft) * (1.0 - on) * (1.0 - 0.6 * wet) * (1.0 - 0.7 * uLuna.z * exp(-lr * 4.0));
    // The northern lights, where the ring of them can be seen from here. They put out the stars behind them.
#ifdef LIGHTS
    vec3 glow = lights > 0.0 ? curtains(p) * lights : vec3(0.0);
#else
    vec3 glow = vec3(0.0);
#endif
    shimmer = glow * thin;
    far *= 1.0 - clamp(max(glow.g, glow.r) * 1.3, 0.0, 0.85);
    c += (far * dark * (1.0 - 0.55 * uLuna.z) + glow * (1.0 - 0.3 * uLuna.z)) * thin;
  }
  // Its light in the air lies round the part that is lit, not round the whole disc.
  float share = 0.5 + 0.5 * uLunar.z;
  float gr = length(l - uLunar.xy / max(1e-4, length(uLunar.xy)) * face * 0.85 * (1.0 - share));
  c += (uNight * 0.5 + 0.28) * uLuna.z * (exp(-gr * mix(16.0, 7.0, veil)) * 0.36 + exp(-gr * 3.4) * 0.22) * (1.0 - day);
  if (on > 0.0) {
    vec2 s = l / face;
    float r = length(s);
    vec3 n = vec3(s, sqrt(max(0.0, 1.0 - r * r)));
    float flat_ = dot(n, uLunar.xyz);
    vec3 stone = vec3(1.0, 0.97, 0.9) * (0.86 + 0.14 * smoothstep(0.2, 0.7, noise(s * 2.2 + 7.0)));
    float light = 0.95 * smoothstep(-0.05, 0.07, flat_);
    if (uLunar.w > 0.5) {
      // The ground as it is: its seas and craters, and every edge shown where the light is low.
      vec3 m = uTurn * n;
      vec4 g = texture(uGround, m.xy / sqrt(2.0 * max(0.05, 1.0 + m.z)) / ${REACH} * 0.5 + 0.5);
      vec3 lean = ((g.xyz - 0.5) / 0.30) * uTurn;
      vec3 bumpy = normalize(n - lean * mix(0.42, 0.14, smoothstep(0.0, 0.7, flat_)) * smoothstep(0.0, 0.30, n.z));
      // Dust throws light back the way it came, so a full moon is as bright at its edge as in the middle.
      float up = max(0.0, dot(bumpy, uLunar.xyz)), see = max(0.06, n.z);
      light = mix(up * 1.15, 1.62 * up / (up + see), 0.62) * 1.42 * smoothstep(-0.05, 0.07, flat_);
      stone = mix(vec3(0.82, 0.83, 0.88), vec3(1.0, 0.965, 0.90), smoothstep(0.22, 0.75, g.a)) * pow(g.a, 1.18);
    }
    vec3 lamp = stone * light;
    lamp /= 1.0 + max(0.0, max(lamp.r, lamp.g) - 0.75) * 0.55;
    // Around new moon the Earth lights the rest.
    float shine = smoothstep(0.42, 0.0, share) * (1.0 - smoothstep(-0.12, 0.10, flat_));
    lamp += stone * vec3(0.62, 0.68, 0.80) * 0.07 * shine * shine * (0.55 + 0.45 * n.z) * (1.0 - day);
    // Its light is laid on the sky's. By night the part in shadow is sky, by day the seas are too.
    // A thin moon stands close to the sun, and by day the bright sky there drowns it.
    c = mix(c, mix(1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(lamp, 1.0)), c + lamp * 0.5, day), on * (1.0 - 0.8 * veil) * mix(1.0, smoothstep(0.1, 0.42, share), day));
  }
  c = clouds(c, p, q, e, near, golden, side, thin);
  float r = length(d), size = mix(0.034, 0.027, smoothstep(0.0, 20.0, a));
  // Ice crystals in thin high cloud bend the light into a ring 22 degrees from the sun or the moon:
  // sharp and a little red on the inside, fading outward, and broken where the cloud is.
  float icy = smoothstep(0.15, 0.5, uDeck.z) * (1.0 - smoothstep(0.25, 0.6, uDeck.x)) * (1.0 - smoothstep(0.4, 0.8, uDeck.y)) * (1.0 - wet);
  if (icy > 0.003) {
    float ring = 22.0 / uTop * (uCeil - SHORE), patchy = 0.45 + 0.55 * smoothstep(0.25, 0.7, noise(q * 2.4 + vec2(uDeck.w * 0.01, 5.0)));
    float off = (r - ring) / ring, moony = (lr - ring) / ring;
    float sunny = smoothstep(2.0, 10.0, a) * 0.11;
    c = screen_(c, mix(vec3(1.0, 0.80, 0.66), vec3(0.90, 0.95, 1.0), smoothstep(-0.03, 0.06, off)) * (off < 0.0 ? bell(off / 0.035) : bell(off / 0.16)) * sunny * icy * patchy);
    c *= 1.0 - 0.03 * icy * sunny / 0.11 * (1.0 - smoothstep(-0.35, -0.02, off)) * smoothstep(-0.9, -0.4, off);
    c = screen_(c, (uNight * 0.4 + 0.5) * (moony < 0.0 ? bell(moony / 0.035) : bell(moony / 0.16)) * 0.09 * uLuna.z * (1.0 - day) * icy * patchy);
  }
  // Low down the air squeezes the sun flat, reddens it, and its edge is darker than its middle.
  float flat_ = length(d * vec2(1.0, mix(1.22, 1.0, smoothstep(0.0, 5.0, a)))) / size;
  // Behind a low cover it is a pale spot with no edge.
  // High up it is too bright to have an edge: a white middle that goes over into its glare.
  float high = smoothstep(4.0, 26.0, a) * thin;
  float blur = soft + veil * 0.9 + high * 0.3;
  float disc = (1.0 - smoothstep(-blur, blur, flat_ - 1.0)) * smoothstep(-2.5, -0.5, a) * (1.0 - 0.45 * veil);
  // The sun is behind the clouds. A thin one dims it, a thick one hides it, and what light gets
  // through lights the cloud round it in a soft spot.
  float open_ = 1.0 - smoothstep(0.12, 0.9, shut);
  disc *= open_;
  vec3 hot = mix(mix(uDusk, vec3(1.0, 0.58, 0.26), 0.45) * 1.12, vec3(1.0, 0.95, 0.80), smoothstep(0.5, 7.0, a));
  hot = mix(hot, vec3(1.0, 0.995, 0.97), smoothstep(7.0, 24.0, a)) * (1.0 - 0.14 * flat_ * flat_ * (1.0 - smoothstep(2.0, 8.0, a)));
  vec3 halo = mix(mix(uDusk, uDay, 0.6), vec3(1.0, 0.97, 0.88), smoothstep(0.0, 18.0, a));
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(halo, 0.0, 1.0) * (exp(-max(0.0, r - size) * 17.0) * mix(0.4, 0.62, smoothstep(0.0, 14.0, a)) + exp(-r * 5.0) * mix(0.4, 0.24, smoothstep(3.0, 20.0, a))) * smoothstep(-5.0, 1.0, a) * (1.0 - 0.6 * veil) * (1.0 - 0.6 * shut));
  float out_ = max(0.0, r - size * 0.8);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - vec3(1.0, 0.99, 0.96) * (exp(-out_ * 55.0) * 0.9 * open_ + exp(-out_ * 16.0) * 0.3 * (1.0 - 0.5 * shut)) * high);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(hot, vec3(1.0, 0.98, 0.94), 0.5) * (exp(-r * 22.0) * 0.55 + exp(-r * 7.0) * 0.2) * shut * (1.0 - open_ * 0.5) * smoothstep(-2.0, 2.0, a) * (1.0 - 0.4 * veil));
  c = min(mix(c, mix(hot, vec3(1.0, 0.985, 0.96), max(veil * 0.7, high)), disc), 1.0);
  float y = p.y - SHORE;
  if (y < 0.14) {
    edge = uPixel * (1.0 + soft * 4.0);
    float x = q.x / K, back = 1.0 - smoothstep(0.05, 0.75, x);
    // The air between here and the far shores: bluer than the sky's rim by day, thicker when it is wet.
    vec3 haze = mix(mix(low, top, 0.25), air, 0.6);
    haze = mix(haze, grey(haze) * vec3(0.84, 0.97, 1.22), 0.28 * day * (1.0 - golden) * thin);
    float thick = 0.55 * wet + 0.12 * veil;
    vec3 pine = mix(mix(vec3(0.13, 0.2, 0.15), vec3(0.09, 0.22, 0.09), uLand.w), vec3(0.74, 0.8, 0.88), uYear.x * 0.55);
    float wood = noise(vec2(x * 130.0, y * 160.0));
    float low_ = (uCeil - SHORE) / 0.57; // where the sun goes lower, so do the hills it sets behind
    float sunward = sign(sun.x - p.x) * smoothstep(-4.0, 6.0, a);
    // The farthest ridge is almost the colour of the air in front of it.
    float h0 = (0.02 + (0.032 + 0.06 * back) * hill(x * 1.25 + 40.0)) * low_;
    c = mix(c, mix(lit(pine, 0.5), haze, mix(0.84, 0.97, thick)), under(y - h0));
    float at1 = x * 2.1 + 3.0, h1 = (0.018 + (0.034 + 0.055 * back) * hill(at1)) * low_;
    // A slope that faces the sun is lighter, and the forest on it is not all one colour.
    float slope = (hill(at1 + 0.03) - hill(at1 - 0.03)) * 9.0;
    float facing = clamp(0.5 - slope * sunward, 0.0, 1.0);
    float patch_ = noise(vec2(x * 46.0, y * 150.0 + x * 9.0)) * 0.6 + wood * 0.4;
    float h2 = 0.004 + 0.044 * low_ * hill(x * 2.9 + 21.0) * (0.45 + 1.5 * abs(p.x - 0.5)) + 0.005 * uLand.y * tops(x * 150.0);
    float h3 = 0.003 + 0.01 * one(x * 3.0 + 2.0) + 0.015 * uLand.y * (0.35 + 0.75 * max(tops(x * 148.0), tops(x * 97.0 + 0.5))) * (0.35 + 0.9 * one(x * 11.0));
    vec3 snowy = mix(lit(pine * (0.55 + 0.9 * patch_), 0.2 + 0.6 * facing), white * (0.85 + 0.15 * facing), uYear.x * smoothstep(0.35, 0.65, one(x * 13.0 + y * 90.0)));
    // The air lies thickest in the valleys, so every ridge fades toward its foot.
    c = mix(c, mix(snowy, haze, mix(0.52 + 0.34 * (1.0 - clamp(y / max(h1, 0.001), 0.0, 1.0)), 0.95, thick)), under(y - h1));
    // Haze lies in a thin layer in the valley behind the nearer ridge, not quite even along it.
    c = mix(c, mix(haze, vec3(grey(haze)) * 1.08, 0.3), bell((y - 0.016 * low_ - 0.006) / 0.009) * (0.16 + 0.4 * wet) * (0.5 + 0.7 * noise(vec2(x * 7.0 + uTime * 0.01, 4.0))) * step(y, h1));
    vec3 mixed = mix(pine, leaf, smoothstep(0.45, 0.75, wood) * (1.0 - uYear.x * 0.7) * uLand.y * (1.0 - uLand.w));
    c = mix(c, mix(lit(mixed * 0.8, 0.5), haze, mix(0.30 + 0.34 * (1.0 - clamp(y / max(h2, 0.001), 0.0, 1.0)), 0.86, thick)), under(y - h2));
    vec3 bank = mix(lit(mix(mixed, leaf, uYear.y * 0.3) * 0.5, 0.35), white, uYear.x * (1.0 - smoothstep(0.002, 0.006, y)) * 0.8);
    c = mix(c, mix(bank, haze, 0.07 + 0.5 * thick), under(y - h3));
    // The mist thins through the morning and is gone a little after noon: it never goes all at once.
    float mist = smoothstep(-9.0, 0.0, a) * (1.0 - smoothstep(6.0, 18.0, a)) * (1.0 - smoothstep(uNoon - 150.0, uNoon + 30.0, uMinute)) * (1.0 - uYear.x);
    // This part of the sky ends a little way up, so all that is laid on here is gone before it does.
    float top_ = 1.0 - smoothstep(0.07, 0.135, y);
    c = mix(c, mix(low, vec3(1.0), 0.25) * 0.92, mist * 0.65 * exp(-y * 34.0) * top_);
    // A sun just behind the hills still shines over them.
    float behind = smoothstep(-2.0, 0.3, a) * (1.0 - smoothstep(3.0, 8.0, a)) * under(heightOf(a) - SHORE - h1 - 0.004);
    float r = length(d);
    c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(uDusk, vec3(1.0, 0.78, 0.5), 0.5) * behind * top_ * (exp(-r * 34.0) * 0.95 + exp(-r * 9.0) * 0.24));
  }
  return c;
}`;
