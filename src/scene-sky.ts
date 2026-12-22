import { REACH } from "./scene-moon.js";
import { GROWN_TREES } from "./trees.js";

/** The sky, the sun and the moon, and the far shores. Drawn as a picture of its
 *  own in two halves, which the lake reads for its mirror. Light is laid on as a screen, so it never burns out to a flat white patch. Thin clouds
 *  catch the light and thick ones stand against it, but none hides the sun: it is what the picture
 *  tells. Mist lies on the lake in the morning, when the water is warmer than the air. */
export const BEYOND = `// One layer of stars: few bright and many faint, some bluish and some yellow, and they twinkle
// more the lower they stand, where there is more air to look through.
vec3 starry(vec2 p, float size, float lowness) {
  vec2 g = p * size, i = floor(g);
  float h = hash(i), k = hash(i + 3.1), big = max(0.0, h - 0.86) * 7.0;
  float d = length(fract(g) - 0.5 - (vec2(k, fract(k * 17.0)) - 0.5) * 0.7);
  vec3 hue = mix(vec3(1.0), mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.82, 0.62), smoothstep(0.35, 0.8, fract(k * 57.0))), 0.6);
  float blink = 1.0 - (0.10 + 0.55 * lowness) * (0.5 + 0.5 * sin(inTime(1.0 + 3.0 * fract(k * 31.0)) + h * 90.0));
  return hue * step(0.86, h) * (1.0 - smoothstep(0.02, 0.085 + 0.06 * big, d)) * (0.4 + 0.6 * big * big) * blink;
}
float grey(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
vec3 screen_(vec3 c, vec3 l) { return 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(l, 0.0, 1.0)); }
`;
// What both halves of the sky start from: the air of the hour, and where the moon is.
const AIR = `  float e = clamp((p.y - SHORE) / (1.0 - SHORE), 0.0, 1.0);
  // q goes with the world as the camera turns, d is how far from the sun on the picture.
  vec2 q = vec2(p.x * uWide + uLook, p.y), d = (p - sun) * vec2(uWide, 1.0);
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
  float glowing = smoothstep(-12.0, -2.0, a) * (1.0 - smoothstep(2.0, 10.0, a)) * thin;
  c = screen_(c, vec3(1.0, 0.50, 0.38) * exp(-e * 4.2) * (0.25 + 0.75 * sunside) * 0.34 * glowing);
  c = screen_(c, vec3(1.0, 0.62, 0.20) * exp(-e * 9.0) * (0.2 + 0.8 * sunside) * 0.56 * glowing);
  c = screen_(c, vec3(1.0, 0.86, 0.42) * exp(-e * 22.0) * sunside * sunside * 0.45 * glowing);
  // The afterglow. When the sun is gone an arch of light stands where it went down, wide and yellow
  // at first, then lower and redder, and over it the high air has a rose light for a while. The
  // last of it lies along the horizon until the sun is 15 degrees under.
  float after = smoothstep(-15.0, -5.0, a) * (1.0 - smoothstep(-3.0, 1.0, a)) * thin;
  if (after > 0.0) {
    float sink = 1.0 - smoothstep(-13.0, -1.0, a), arch = length(vec2(d.x * mix(0.55, 0.42, sink), e * mix(1.7, 3.6, sink)));
    // Laid over the sky and not added to it: added, it would only turn the pale horizon white.
    c = mix(c, mix(vec3(1.0, 0.56, 0.24), vec3(0.50, 0.17, 0.13), sink), exp(-arch * arch * 7.0) * 0.72 * after);
    c = mix(c, mix(vec3(1.0, 0.74, 0.36), vec3(0.72, 0.30, 0.14), sink), exp(-e * 15.0 - d.x * d.x * 0.6) * 0.75 * after);
    c = screen_(c, vec3(0.86, 0.34, 0.50) * bell((arch - 0.62) / 0.34) * exp(-d.x * d.x * 0.5) * 0.34 * after * smoothstep(-10.0, -5.0, a));
  }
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
  float beams = 0.6 * broken * smoothstep(-8.0, -1.0, a) * (1.0 - smoothstep(6.0, 15.0, a)) * thin * exp(-r0 * 1.5) * smoothstep(0.03, 0.16, r0);
  if (beams > 0.003) {
    vec2 way = d / max(r0, 1e-4);
    float fan = noise(way * 3.4 + vec2(uDeck.w * 0.004, uAir.z)) * 0.65 + noise(way * 7.5 + vec2(7.0 - uDeck.w * 0.006, 3.0)) * 0.35;
    float beam = smoothstep(0.40, 0.66, fan);
    c = screen_(c, mix(uDusk, vec3(1.0, 0.95, 0.82), smoothstep(0.0, 14.0, a)) * beam * beams * 0.24);
    c *= 1.0 - 0.13 * beams * (1.0 - beam);
  }
  vec3 air = c;

  // The moon looks larger low down, where the air presses it flat as it does the sun. s is the place on its
  // face, 1 at its edge. It hides the stars behind it, also the part of it that is in shadow.
  vec2 l = (p - uLuna.xy) * vec2(uWide, 1.0);
  float moonUp = (uLuna.y - SHORE) / (uCeil - SHORE) * uTop, lr = length(l), face = mix(0.042, 0.036, smoothstep(2.0, 24.0, moonUp));
  vec2 s = l / face * vec2(1.0, mix(1.2, 1.0, smoothstep(0.0, 7.0, moonUp)));
  float on = (1.0 - smoothstep(1.0 - uPixel * 1.6 / face, 1.0, length(s))) * smoothstep(0.0, 0.02, p.y - SHORE) * (1.0 - uAir.w);
  // Its light comes from the part that is lit: share is how much that is, and off_ how far this is from it.
  float share = 0.5 + 0.5 * uLunar.z, moony = uLuna.z * (1.0 - day);
  float gr = length(l - uLunar.xy / max(1e-4, length(uLunar.xy)) * face * 0.85 * (1.0 - share)), off_ = max(0.0, gr - face * share);
  // Through much air its light goes from white through gold to copper, its lower edge first.
  float lift = moonUp + clamp(l.y, -face, face) * 70.0;
  vec3 tint = mix(mix(vec3(0.98, 0.46, 0.20), vec3(1.0, 0.76, 0.48), smoothstep(-1.0, 8.0, lift)), vec3(1.0, 0.985, 0.95), smoothstep(6.0, 24.0, lift));
`;
/** The sky behind the clouds: the air, the stars, the northern lights and the moon. */
export const BEHIND = `vec3 behind(vec2 p, float soft) {
${AIR}  shimmer = vec3(0.0);
  if (dark > 0.0) {
    // The Milky Way is a faint band with a dark lane in it, seen only when there is no moon,
    // no twilight and dry air.
    // Once round the horizon it comes again; it is never in the picture where the ends meet.
    float across = (q.y - 0.40 - (mod(q.x + 2.0, ROUND) - 2.0) * 0.22) * 5.4, cloudy = fbm(q * 2.6 + 3.0);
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
    vec3 glow = vec3(0.0);
    if (lights > 0.0) {
      glow = textureLod(uGlow, p, 0.0).rgb;
      glow *= glow * lights;
    }
    shimmer = glow * thin;
    far *= 1.0 - clamp(max(glow.g, glow.r) * 1.3, 0.0, 0.85);
    c += (far * dark * (1.0 - 0.55 * uLuna.z) + glow * (1.0 - 0.3 * uLuna.z)) * thin;
  }
  // Its light in the air: a bright rim close to it, and a wide faint one that the night takes its colour from.
  vec3 cool = mix(uNight * 0.6 + 0.4, vec3(0.74, 0.85, 1.0), 0.6) * mix(tint, vec3(1.0), 0.35);
  c = screen_(c, moony * (mix(cool, tint, 0.85) * (exp(-off_ * 60.0) * 0.20 + exp(-off_ * 22.0) * 0.24) + cool * (exp(-off_ * 8.0) * 0.19 + exp(-off_ * 2.4) * 0.15)));
  if (on > 0.0) {
    float r = min(length(s), 1.0);
    vec3 n = vec3(s, sqrt(max(0.0, 1.0 - r * r)));
    float flat_ = dot(n, uLunar.xyz);
    vec3 stone = vec3(1.0, 0.97, 0.9) * (0.86 + 0.14 * smoothstep(0.2, 0.7, noise(s * 2.2 + 7.0)));
    float light = 0.95 * smoothstep(-0.05, 0.07, flat_);
    if (uLunar.w > 0.5) {
      // The ground as it is: its seas and craters, and every edge shown where the light is low.
      vec3 m = uTurn * n;
      vec4 g = texture(uGround, m.xy / sqrt(2.0 * max(0.05, 1.0 + m.z)) / ${REACH} * 0.5 + 0.5);
      vec3 lean = ((g.xyz - 0.5) / 0.30) * uTurn;
      vec3 bumpy = normalize(n - lean * mix(0.62, 0.2, smoothstep(0.0, 0.6, flat_)) * smoothstep(0.0, 0.30, n.z));
      // Dust throws light back the way it came, so a full moon is nearly as bright at its edge as in the
      // middle. It is taken a little darker there than it is: that is what makes it a ball and not a coin.
      float up = max(0.0, dot(bumpy, uLunar.xyz)), see = max(0.06, n.z);
      light = mix(up * 1.15, 1.62 * up / (up + see), 0.45) * 1.5 * smoothstep(-0.06, 0.10, flat_) * mix(0.80, 1.0, smoothstep(0.0, 0.7, n.z)) * mix(1.7, 1.0, smoothstep(0.0, 0.6, share));
      stone = mix(vec3(0.80, 0.83, 0.90), vec3(1.0, 0.97, 0.91), smoothstep(0.25, 0.72, g.a)) * pow(g.a, 1.45) * 1.12;
    }
    // By night the eye is open to the dark, so its bright ground is all but white.
    vec3 lamp = stone * light * tint * mix(0.72, 1.0, smoothstep(0.0, 14.0, moonUp));
    lamp = 1.0 - exp(-lamp * 2.8);
    // Around new moon the Earth lights the rest.
    float shine = (1.0 - smoothstep(0.05, 0.62, share)) * (1.0 - smoothstep(-0.12, 0.10, flat_));
    lamp += stone * vec3(0.55, 0.68, 0.92) * tint * 0.13 * shine * (0.45 + 0.55 * n.z) * (1.0 - day);
    // Its light is laid on the sky's. By night the part in shadow is sky, by day the seas are too.
    // A thin moon stands close to the sun, and by day the bright sky there drowns it.
    c = mix(c, mix(1.0 - (1.0 - min(c, 1.0) * mix(1.0, 0.5, min(1.0, lamp.g * 2.0))) * (1.0 - min(lamp, 1.0)), c + lamp * 0.45, day), on * mix(1.0, smoothstep(0.1, 0.42, share), day));
  }
  return c;
}
`;
/** The clouds, the sun and the far shores, over the sky behind them that is read from `uBack`. */
export const AHEAD = `vec3 sky(vec2 p, float soft) {
${AIR}  c = textureLod(uBack, p, 0.0).rgb;
  vec3 back = c;
  c = clouds(c, p, q, e, near, golden, side, thin);
  // The moon behind the clouds. They are lit by it already: wool is what they give of their own light here, and
  // bare is how much of the sky behind them shows. The eye sees less of a cloud's light close to a lamp as bright as
  // the moon, so there it is held back, and the moon's face stands out from it.
  if (moony > 0.003) {
    float bare = 1.0 - shut, near_ = moony * exp(-off_ * 9.0);
    vec3 wool = max(c - back * bare, 0.0);
    wool *= mix(vec3(1.0), tint, 0.7 * near_) / (1.0 + 2.2 * near_ * grey(wool) * (1.0 - 0.83 * shut));
    // The moon is far brighter than a cloud, so a thin one hardly dims it, and little is seen of that cloud against
    // it. As the cloud gets thicker its own light takes over, so the disc is never darker than what is round it.
    float straight = 1.0 - shut * shut;
    // bright is where its lit face is: the part in shadow is sky, and has all of the cloud over it. Cloud that
    // drifts across the face is lit right through, so it is white there and not blue as the rest. A thick one hides
    // the face, edge and all.
    float bright = on * smoothstep(0.45, 0.7, grey(back)) * (1.0 - smoothstep(0.5, 0.95, shut));
    wool = mix(wool, tint * grey(wool) * 1.2, 0.75 * bright);
    c = max(wool * (1.0 - 0.8 * bright * straight) + back * (bare + bright * max(straight - bare, 0.0)), wool + back * bare * (1.0 - 0.19 * bright));
    // Behind more cloud it has no edge: a bright core that melts into the light round it, still with its phase. It
    // shows where the cloud lets most light through, and the thick middle of a heap hides it. The streaks of the cloud
    // count for more here than in its own light, so that they are seen to go across it.
    float lets = min(pow(grey(wool) / max(shut, 0.05) / 0.45, 2.6), 1.3), rim_ = length(s);
    vec3 n = vec3(s, sqrt(max(0.0, 1.0 - min(rim_ * rim_, 1.0))));
    float ghost = exp(-rim_ * rim_ * 1.5) * smoothstep(-0.5, 0.5, dot(n, uLunar.xyz));
    c = screen_(c, moony * vec3(0.82, 0.88, 1.0) * tint * smoothstep(0.35, 0.95, shut) * lets * (ghost * 0.78 + exp(-off_ * 18.0) * 0.24 + exp(-off_ * 6.0) * 0.24));
  }
  float r = length(d), size = mix(0.034, 0.014, smoothstep(3.0, 26.0, a));
  // Ice crystals in thin high cloud bend the light into a ring 22 degrees from the sun or the moon:
  // sharp and a little red on the inside, fading outward, and broken where the cloud is.
  float icy = smoothstep(0.15, 0.5, uDeck.z) * (1.0 - smoothstep(0.25, 0.6, uDeck.x)) * (1.0 - smoothstep(0.4, 0.8, uDeck.y)) * (1.0 - wet);
  if (icy > 0.003) {
    float ring = 22.0 / uTop * (uCeil - SHORE), patchy = 0.45 + 0.55 * smoothstep(0.25, 0.7, noise(q * 2.4 + vec2(uDeck.w * 0.01, 5.0)));
    float off = (r - ring) / ring, far_ = (lr - ring) / ring;
    float sunny = smoothstep(2.0, 10.0, a) * 0.11;
    c = screen_(c, mix(vec3(1.0, 0.80, 0.66), vec3(0.90, 0.95, 1.0), smoothstep(-0.03, 0.06, off)) * (off < 0.0 ? bell(off / 0.035) : bell(off / 0.16)) * sunny * icy * patchy);
    c *= 1.0 - 0.03 * icy * sunny / 0.11 * (1.0 - smoothstep(-0.35, -0.02, off)) * smoothstep(-0.9, -0.4, off);
    c = screen_(c, (uNight * 0.4 + 0.5) * (far_ < 0.0 ? bell(far_ / 0.03) : bell(far_ / 0.13)) * 0.07 * uLuna.z * (1.0 - day) * icy * patchy);
  }
  // Low down the air squeezes the sun flat, reddens it, and its edge is darker than its middle.
  float flat_ = length(d * vec2(1.0, mix(1.22, 1.0, smoothstep(0.0, 5.0, a)))) / size;
  // The sun is behind the clouds. A thin one dims it, a thick one hides it, and what light gets
  // through lights the cloud round it in a soft spot.
  // A whole cover has no holes in it that the bare sun could shine through, only thinner places, so
  // there every place hides most of it.
  float hide = mix(shut, 0.74 + 0.26 * shut, veil), open_ = 1.0 - smoothstep(0.05, mix(0.85, 1.0, veil), hide);
  // Rain hangs before it too, and takes the edge from it and much of its light.
  vec3 bare_ = c; float pour = smoothstep(0.0, 0.5, uFall.x);
  hide = max(hide, 0.5 * pour); open_ *= 1.0 - 0.6 * pour * (1.0 - veil);
  // Behind a low cover it is a pale spot with no edge.
  // High up it is too bright to have an edge: a white middle that goes over into its glare.
  float high = smoothstep(4.0, 26.0, a) * thin;
  float blur = soft + veil * 0.55 + high * 0.75 + 0.35 * smoothstep(0.1, 0.8, hide) * (1.0 - veil);
  float disc = (1.0 - smoothstep(-blur, blur, flat_ - 1.0)) * smoothstep(-2.5, -0.5, a) * (1.0 - 0.45 * veil);
  disc *= open_;
  // However low it is, it is the brightest thing there: never an orange coin darker than its own glow.
  vec3 hot = mix(mix(uDusk / max(uDusk.r, 0.05), vec3(1.0, 0.86, 0.50), 0.88), vec3(1.0, 0.95, 0.80), smoothstep(0.0, 6.0, a));
  hot = mix(hot, vec3(1.0, 0.995, 0.97), smoothstep(7.0, 24.0, a)) * (1.0 - 0.14 * min(flat_ * flat_, 1.0) * (1.0 - smoothstep(2.0, 8.0, a)));
  vec3 halo = mix(mix(uDusk, uDay, 0.6), vec3(1.0, 0.97, 0.88), smoothstep(0.0, 18.0, a)) * mix(vec3(1.0), vec3(1.0, 0.80, 0.62), smoothstep(0.0, 5.0, a) * (1.0 - smoothstep(9.0, 24.0, a)));
  // The holes in a whole cover have cloud behind them too: near the sun they fill with its light, and
  // none of them stands out as a patch with an edge.
  c = mix(c, mix(low, top, 0.35) * 1.12, veil * (1.0 - shut) * 0.8 * exp(-r * 1.6));
  // The glow close round it is as flat as the disc, so that behind a hill no ring of it stands over
  // the ridge where the disc is not.
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(halo, 0.0, 1.0) * (exp(-max(0.0, flat_ - 1.0) * size * 17.0) * mix(mix(0.4, 0.46, smoothstep(0.0, 14.0, a)), 0.14, high) + exp(-r * 5.0) * mix(0.4, 0.24, smoothstep(3.0, 20.0, a))) * smoothstep(-5.0, 1.0, a) * (1.0 - 0.6 * veil) * (1.0 - 0.6 * hide));
  float out_ = max(0.0, r - size * 0.8);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - vec3(1.0, 0.99, 0.96) * (exp(-out_ * 48.0) * 0.62 * open_ + exp(-out_ * 15.0) * 0.27 * (1.0 - 0.8 * hide) + exp(-out_ * 4.0) * 0.12) * high);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - mix(hot, vec3(1.0, 0.98, 0.94), 0.5) * (exp(-r * 22.0) * mix(0.46, 0.66, veil) + exp(-r * 7.0) * 0.27 + exp(-r * 2.6) * 0.30 * veil) * hide * (1.0 - open_ * 0.5) * (1.0 - 0.15 * shut * veil) * smoothstep(-2.0, 2.0, a));
  c = min(mix(c, mix(hot, vec3(1.0, 0.985, 0.96), max(veil * 0.7, high)), disc), 1.0);
  return mix(c, bare_, 0.3 * pour);
}`;

/** The far shores, over the sky with its clouds that is read from `uClear`: three ridges of hills,
 *  each hazier than the one in front, and along the water a forest edge of spruce spires with
 *  round crowns of birch among them, clearings, and rocks at the water. A pass of its own, so the
 *  clouds' program stays small. */
export const SHORES = `${GROWN_TREES}// The far shores go once round the lake and meet where they began. Each of these is the plain kind
// at t * n + o, where t goes 0 to 1 round the horizon and n is how many steps there are on the way
// round, made a whole number so that the two ends meet.
const float SPAN = ROUND / 1.15;
float steps_(float f) { return floor(f * SPAN + 0.5); }
float oneR(float t, float f, float o) {
  float n = steps_(f), x = t * n + o, i = floor(x), u = x - i;
  u = u * u * (3.0 - 2.0 * u);
  return mix(hash(vec2(mod(i, n), 7.0)), hash(vec2(mod(i + 1.0, n), 7.0)), u);
}
float hillR(float t, float f, float o) { return oneR(t, f, o) * 0.55 + oneR(t, f * 2.3, o * 2.3 + 5.0) * 0.28 + oneR(t, f * 5.1, o * 5.1 + 9.0) * 0.17; }
// Smooth noise over the plane that comes round to itself across: its corners are read for the
// left and the right column apart, so the last column can take the first one's values.
float noiseR(float t, float f, float o, float y) {
  float n = steps_(f);
  vec2 p = vec2(t * n + o, y), i = floor(p), u = p - i;
  u = u * u * (3.0 - 2.0 * u);
  vec4 h = texelFetch(uHash, ivec2(int(mod(i.x, n)), int(i.y)) & 255, 0), g = texelFetch(uHash, ivec2(int(mod(i.x + 1.0, n)), int(i.y)) & 255, 0);
  vec2 m = mix(h.xz, g.xz, u.x);
  return mix(m.x, m.y, u.y);
}
// The tops of a far forest: spires where spruce grows, round crowns where it is warm all year.
float topsR(float t, float f, float o) {
  if (uLand.w < 0.5) {
    float n = steps_(f), x = t * n + o, i = floor(x), h = hash(vec2(mod(i, n), 3.0));
    return (0.3 + 0.7 * h) * max(0.0, 1.0 - abs(fract(x) - 0.35 - 0.3 * h) * 2.9);
  }
  float n = steps_(f * 0.55), x = t * n + o * 0.55, i = floor(x), k = fract(x) * 2.0 - 1.0;
  return (0.3 + 0.7 * hash(vec2(mod(i, n), 3.0))) * sqrt(max(0.0, 1.0 - k * k));
}
// How high over the far shore the three ridges stand that way, the farthest first, without the trees on them. They are
// long and low all round: the sun goes down behind them, in the north in summer and in the south in winter, and so
// does the moon, and a hill as tall as a finger's width would take the last hour of the day away. What the sun is
// hidden by is asked here too, so the two can't come apart.
vec3 ridges(float t) {
  return vec3(0.003 + 0.0145 * smoothstep(0.22, 0.8, hillR(t, 1.25, 40.0)), 0.002 + 0.0125 * smoothstep(0.22, 0.8, hillR(t, 2.1, 3.0)), 0.0015 + 0.0085 * smoothstep(0.25, 0.8, hillR(t, 2.9, 21.0))) * (uCeil - SHORE) / 0.57;
}
// The only mountains stand due north, under the northern lights: a wide valley, round in the bottom, between two fells that
// are not alike. Nothing but the midnight sun ever gets there, so this is how high they may be: as high as looks well where
// the sun never comes, and further north lower than its path on midsummer's day, 27 degrees from north where the taller one
// has its top. Between the two, where it sets among them in June, there are none, and none by the far south's low noon sun.
// Where palms grow they are low.
float fells() {
  float lat = degrees(asin(uLat.x)), one_ = (uCeil - SHORE) / 0.57;
  float path = (degrees((0.3978 - uLat.y * 0.891) / max(uLat.x, 0.1)) + 0.833) / uTop * (uCeil - SHORE) - 0.0105;
  float far_ = 0.09 * one_ * (1.0 - smoothstep(60.2, 61.4, lat)) * smoothstep(-60.0, -56.0, lat);
  return max(far_, clamp(path, 0.0, 0.05 * one_) * step(62.0, lat)) * (1.0 - 0.6 * uLand.w);
}
// How high they stand that way. The rough of the tops only takes away, so that nothing is higher than it may be.
float fell(float t, float tall) {
  float n = (fract(t + 0.5) - 0.5) * 360.0, x = abs(n), west = step(n, 0.0);
  if (x > 33.0 || tall < 0.001) return 0.0;
  // From the camp the near trees leave a gap toward north, and the valley stands in it with both its tops. Where the sun
  // comes round there in summer they stand far apart, out over the lake on both sides, and it goes by between them.
  float wide = step(62.0, degrees(asin(uLat.x))), peak = mix(mix(5.2, 6.4, west), mix(22.5, 27.0, west), wide), floor_ = mix(0.7, 4.0, wide);
  // The wall of the valley curves up like the side of a bowl; away from the valley the ground falls in a long back.
  float wall = pow(clamp((x - floor_) / (peak - floor_), 0.0, 1.0), mix(1.7, 2.2, west));
  float back = pow(clamp((33.0 - x) / (33.0 - peak), 0.0, 1.0), mix(1.6, mix(0.8, 1.25, west), wide));
  float rough = (0.55 * oneR(t, 47.0, 2.0) + 0.45 * abs(2.0 * oneR(t, 150.0, 5.0) - 1.0)) * (1.0 - 0.7 * uLand.w);
  // The two meet in a worn shoulder and not in an edge.
  float d = max(0.22 - abs(wall - back), 0.0);
  return tall * mix(0.76, 1.0, west) * (min(wall, back) - d * d * 1.14) * (1.0 - 0.2 * rough);
}
// The range behind, which closes the valley far off.
float beyond(float t, float tall) {
  float x = abs((fract(t + 0.5) - 0.5) * 360.0);
  return tall * 0.31 * (1.0 - smoothstep(14.0, 30.0, x)) * (0.45 + 0.55 * oneR(t, 9.0, 6.0)) * (1.0 - 0.12 * oneR(t, 47.0, 1.0));
}
// A far forest edge, across in tree widths: spires of uneven height with a gap here and there,
// and where broad is more than 0, as many round crowns of broadleaves among them. Returns how tall
// the trees are at x, 0 to 1, 1 where the tallest one there is a round crown, and which side of
// it x is on, -1 to 1.
vec3 forest(float t, float f, float o, float broad) {
  float steps = steps_(f), x = t * steps + o, i = floor(x), tall = 0.0, round_ = 0.0, side = 1.0;
  for (int k = -1; k < 2; k++) {
    float n = i + float(k), w = mod(n, steps), h = hash(vec2(w, 3.0)), g = hash(vec2(w, 8.0));
    float off = x - n - 0.5 - (g - 0.5) * 0.6, dx = abs(off), size = (0.25 + 0.75 * h * h) * step(0.07, fract(h * 13.0));
    float leafy = step(hash(vec2(w, 12.0)), broad);
    // A birch is a round crown, lower and broader than a spruce, which is a spire with a broad foot.
    float r = dx / (0.42 + 0.2 * g);
    float top_ = leafy > 0.5 ? (0.25 + 0.4 * size) * sqrt(max(0.0, 1.0 - r * r)) : size * (1.0 - pow(min(1.0, dx / (0.3 + 0.3 * size)), 0.75));
    if (top_ > tall) { tall = top_; round_ = leafy; side = clamp(off * 3.5, -1.0, 1.0); }
  }
  return vec3(tall, round_, side);
}
// How much of this pixel an islet covers, for the part of it under the far shore's waterline, which
// the lake takes from here.
float isle_ = 0.0;
/** An islet of granite out on the lake with a few spruces on it, in the middle distance to the
 *  north-west or the north-east, where the near point and the reeds are not. It stands a little
 *  nearer than the far shore, so its foot is a little below it. Only the one nearer the way one looks
 *  at this pixel is drawn, so two cost what one does. t is the way one looks, y the height over the
 *  far shore's waterline. */
// Where each spruce stands on it, how tall it is, and its own number.
const vec3 ISLED[6] = vec3[6](vec3(0.022, 0.1, 0.1), vec3(-0.058, 0.165, 0.9), vec3(-0.012, 0.135, 0.4), vec3(0.09, 0.13, 0.6), vec3(-0.1, 0.11, 0.2), vec3(0.004, 0.21, 0.75));
vec3 islet(vec3 c, vec2 p, float t, float y, vec3 haze, float thick) {
  float b = step(abs(fract(t - ISLE_B + 0.5) - 0.5), abs(fract(t - ISLE_A + 0.5) - 0.5));
  float Ki = K * mix(0.42, 0.3, b);
  // Across from its middle and up from its waterline, in its own size.
  float x = (fract(t - mix(ISLE_A, ISLE_B, b) + 0.5) - 0.5) * ROUND / Ki, v = (y + 0.006 - 0.002 * b) / Ki;
  if (abs(x) > 0.3 || v > 0.27 || v < 0.0) return c;
  edge = uPixel / Ki * 1.1;
  float seed = b * 17.0, toSun = sign(sun.x - p.x);
  // The rock: a low hump, steeper on one side, rounded smooth by the ice long ago.
  float u = x / 0.24 - 0.12 * (b - 0.5);
  float rock = max(0.0, 1.0 - u * u) * (0.026 + 0.012 * u * (b - 0.5)) * (0.85 + 0.3 * one(x * 30.0 + seed)) - 0.0015;
  float rag = noise(vec2(x * 240.0, v * 380.0) + seed);
  // A few spruces, the tallest to one side, two close together and one by itself.
  // Only the one that is seen here is worked out: the one this place is furthest inside the outline of.
  vec4 isle = vec4(0.0), it = vec4(0.0);
  float most = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 one_ = ISLED[i];
    float at = one_.x * (1.0 - 2.0 * b), tall = one_.y * uLand.y + 1e-4, s = (v + 0.002 - max(0.0, 1.0 - at * at * 17.4) * 0.022) / tall;
    // Too far off to see it sway, but a strong wind leans it over.
    float off = (x - at) / tall - 0.03 * uFall.w * uFall.z * s * s;
    float within = (0.02 + 0.25 * (1.0 - s) - abs(off)) * tall;
    if (s > -0.04 && within > most) { most = within; it = vec4(off, s, tall, one_.z); }
  }
  if (it.z > 1e-3) grown(isle, vec2(it.w < 0.5 ? -it.x : it.x, it.y), SPRUCE, floor(it.w * 3.0), edge / it.z, it.w < 0.5 ? -toSun : toSun, exp(-1.2 * abs((sun.x - p.x) * uWide)), mix(white, top * 1.15, 0.55), haze, 0.1 * it.w, it.w);
  // Granite, grey and a little pink. The camera looks toward the sun, so the side one sees is in
  // shade: only its top takes the light, and its edge on the sun's side.
  float face = clamp((v / max(rock, 0.002)) * 0.7 + 0.25 * smoothstep(0.3, 1.0, u * toSun), 0.0, 1.0);
  vec3 stone = lit(vec3(0.42, 0.38, 0.37) * (0.75 + 0.4 * rag) * (0.55 + 0.45 * face), 0.04 + 0.4 * face * face);
  stone = mix(stone * mix(0.5, 1.0, smoothstep(0.0, 0.004, v)), white * 0.95, uYear.x * smoothstep(0.003, 0.008, v));
  float on = under(v - rock);
  lay(isle, stone, on);
  isle_ = isle.a;
  // It is a long way off: the air lies between, more of it when the air is wet.
  return c * (1.0 - isle_) + mix(isle.rgb, haze * isle_, 0.14 + 0.08 * b + 0.45 * thick);
}
vec3 far(vec2 p, float soft) {
${AIR}  c = textureLod(uClear, p, 0.0).rgb;
  float y = p.y - SHORE;
  edge = uPixel * (1.0 + soft * 4.0);
  // t is the way one looks, for the shores, which stay where they are. fx goes with the world too,
  // for what drifts over them.
  float t = turnAt(p.x), fx = q.x / K;
  // The air between here and the far shores: bluer than the sky's rim by day, thicker when it is wet.
  vec3 haze = mix(mix(low, top, 0.25), air, 0.6);
  haze = mix(haze, grey(haze) * vec3(0.84, 0.97, 1.22), 0.28 * day * (1.0 - golden) * thin);
  float thick = 0.55 * wet + 0.12 * veil;
  vec3 pine = mix(mix(vec3(0.13, 0.2, 0.15), vec3(0.09, 0.22, 0.09), uLand.w), vec3(0.74, 0.8, 0.88), uYear.x * 0.55);
  float wood = noiseR(t, 130.0, 0.0, y * 160.0) * 0.55 + noiseR(t, 390.0, 0.0, y * 520.0) * 0.45;
  vec3 hills = ridges(t);
  float sunward = sign(sun.x - p.x) * smoothstep(-4.0, 6.0, a);
  // Where a broken cover lets the sun through, the shadows of the clouds lie in patches on the hills.
  float patchy = smoothstep(0.08, 0.3, uDeck.x) * (1.0 - smoothstep(0.7, 0.95, uDeck.x)) * smoothstep(2.0, 12.0, a);
  float shade = 1.0 - 0.32 * patchy * smoothstep(0.42, 0.68, noise(vec2(fx * 2.3 - uDeck.w * 0.03, 1.7)));
  // The mountains in the north, behind every hill.
  float tall = fells(), m0 = 0.0;
  if (tall > 0.001 && y < tall + 0.004 && abs(fract(t + 0.5) - 0.5) < 0.0925) {
    float mb = beyond(t, tall), k = clamp(y / tall, 0.0, 1.0);
    m0 = fell(t, tall);
    // Snow comes to the tops in autumn, long before it lies down here, and stays there until summer.
    float cold = max(uYear.x, max(0.45 * uYear.y, max(0.6 * uYear.z, 0.5 * uYear.w))) * (1.0 - uLand.w);
    c = mix(c, mix(mix(lit(vec3(0.36, 0.37, 0.4), 0.4), white, 0.25 + 0.6 * cold), haze, mix(0.74, 0.96, thick)), under(y - mb));
    // Gullies run down from the tops, along the fall of each side. The light comes from the sun, or by night from the moon:
    // from behind one it falls on all of it, from in front only on the sides that lean that way.
    // The noise is folded, so that each gully is a sharp cut with a rib on either side of it.
    float side = fract(t + 0.5) < 0.5 ? 1.0 : -1.0, down = m0 - y, bend = side * down * 30.0;
    float broken = noiseR(t, 260.0, 0.0, y * 260.0);
    float rib = abs(2.0 * noiseR(t, 62.0, bend, down * 16.0) - 1.0) * 0.6 + abs(2.0 * noiseR(t, 150.0, bend * 2.4, down * 45.0) - 1.0) * 0.4;
    float next = abs(2.0 * noiseR(t + 0.0007, 62.0, bend, down * 16.0) - 1.0) * 0.6 + abs(2.0 * noiseR(t + 0.0007, 150.0, bend * 2.4, down * 45.0) - 1.0) * 0.4;
    rib = mix(rib, broken, 0.25);
    next = mix(next, broken, 0.25);
    float lamp = mix(sign(uLuna.x - p.x), sign(sun.x - p.x), day), from_ = 0.5 - 0.5 * cos((t - sunTurn(uMinute)) * TAU);
    float face = clamp(0.5 + (rib - next) * 2.4 * lamp - 0.16 * side * lamp + 0.2 * from_ * day, 0.0, 1.0) * mix(1.0, 0.25 + 0.75 * from_, day);
    // Forest to the tree line, heath over it, then bare rock; palms go all the way up.
    float wild = k + 0.26 * (rib - 0.5), bareRock = smoothstep(0.42, 0.62, wild) * (1.0 - uLand.w);
    vec3 heath = mix(vec3(0.27, 0.27, 0.17), vec3(0.42, 0.25, 0.13), uYear.y);
    vec3 ground = mix(mix(pine * 0.9, heath, smoothstep(0.2, 0.34, wild) * (1.0 - uLand.w)), vec3(0.36, 0.34, 0.34) * (0.7 + 0.6 * rib), bareRock);
    float snows = max(smoothstep(1.02 - 1.05 * cold, 1.2 - 1.05 * cold, k + 0.5 * (0.55 - rib)) * step(0.02, cold), uYear.x * smoothstep(0.1, 0.36, wild) * (0.72 + 0.28 * smoothstep(0.3, 0.6, 1.0 - rib)));
    vec3 stone = mix(lit(ground, (0.15 + 0.75 * face) * shade), white * (0.38 + 0.67 * face), snows * (1.0 - uLand.w));
    // Snow takes the colour of the northern lights over it.
    stone += snows * (0.35 + 0.65 * face) * vec3(0.03, 0.17, 0.11) * uOval.z * uOval.w * lights;
    c = mix(c, mix(stone, haze, mix(0.3 + 0.36 * (1.0 - k), 0.94, thick)), under(y - m0));
    m0 = max(m0, mb);
  }
  // The farthest ridge is almost the colour of the air in front of it, a little lighter where it faces the sun.
  float h0 = hills.x;
  float lean0 = clamp(0.5 - (hillR(t, 1.25, 40.03) - hillR(t, 1.25, 39.97)) * 7.0 * sunward, 0.0, 1.0);
  c = mix(c, mix(lit(pine, 0.3 + 0.4 * lean0), haze, mix(0.82, 0.97, thick)), under(y - h0));
  // The nearer ridge has forest on it, so its line is rough with treetops, finer the farther off.
  float h1 = hills.y + 0.0018 * uLand.y * (0.6 * oneR(t, 470.0, 0.0) + 0.4 * topsR(t, 290.0, 3.0)) * (0.3 + 0.9 * oneR(t, 31.0, 0.0));
  // A slope that faces the sun is lighter, gullies run down it, and the forest on it is not all one colour.
  float slope = (hillR(t, 2.1, 3.03) - hillR(t, 2.1, 2.97)) * 9.0;
  float facing = clamp(0.5 - slope * sunward, 0.0, 1.0);
  float patch_ = noiseR(t, 46.0, 0.0, y * 150.0 + 4.0 * sin(t * TAU * 13.0)) * 0.6 + wood * 0.4;
  float gully = smoothstep(0.3, 0.75, noiseR(t, 38.0, y * 40.0 * sunward, y * 9.0 + 2.0));
  vec3 snowy = mix(lit(pine * (0.55 + 0.9 * patch_) * (1.0 - 0.25 * gully), (0.2 + 0.6 * facing) * shade), white * (0.85 + 0.15 * facing) * mix(1.0, 0.8, 1.0 - shade), uYear.x * smoothstep(0.35, 0.65, oneR(t, 13.0, y * 90.0)));
  // The air lies thickest in the valleys, so every ridge fades toward its foot.
  c = mix(c, mix(snowy, haze, mix(0.5 + 0.34 * (1.0 - clamp(y / max(h1, 0.001), 0.0, 1.0)), 0.95, thick)), under(y - h1));
  // Haze lies in a thin layer in the valley behind the nearer ridge, not quite even along it.
  c = mix(c, mix(haze, vec3(grey(haze)) * 1.08, 0.3), bell((y - 0.0055) / 0.0035) * (0.16 + 0.4 * wet) * (0.5 + 0.7 * noise(vec2(fx * 7.0 + slowly(5.0), 4.0))) * step(y, h1));
  // Birches stand among the spruces, and in autumn they are the yellow in the far forest.
  float broad = uLand.w > 0.5 ? 1.0 : 0.24 * uLand.y;
  vec3 birch = mix(leaf, vec3(0.24, 0.19, 0.2), uYear.z);
  vec3 mixed = mix(pine, leaf, 0.7 * smoothstep(0.4, 0.7, wood) * (1.0 - uYear.x * 0.7) * uLand.y * (1.0 - uLand.w));
  // The hills near the shore, with forest along their tops.
  vec3 t2 = forest(t, 170.0, 0.0, broad);
  float h2 = hills.z + uLand.y * (0.0008 + 0.0032 * t2.x) * (0.35 + 0.8 * oneR(t, 19.0, 4.0));
  vec3 ridge = mix(mixed, birch, t2.y * smoothstep(h2 - 0.004, h2 - 0.001, y)) * (0.8 + 0.2 * facing);
  c = mix(c, mix(lit(ridge * 0.8, 0.5 * shade), haze, mix(0.28 + 0.34 * (1.0 - clamp(y / max(h2, 0.001), 0.0, 1.0)), 0.86, thick)), under(y - h2));
  // The forest along the water: thick in some stretches and thin in others, with clearings, in two
  // rows, the one behind smaller and hazier.
  // The shore is not level: it comes toward one in low points and draws back in bays between them.
  float dip = max(0.0, 0.0075 * oneR(t, 13.0, 3.0) * oneR(t, 5.0, 8.0) + 0.0018 * oneR(t, 57.0, 6.0) - 0.0012), y0 = y;
  y += dip;
  // Boughs make the flanks of the trees ragged.
  float tr = t + (noise(vec2(t * 2600.0, y * 900.0)) - 0.5) * 0.3 / steps_(132.0);
  float stand = (0.45 + 0.7 * oneR(t, 11.0, 0.0)) * smoothstep(0.1, 0.3, oneR(t, 4.7, 17.0)) * uLand.y;
  float floor_ = 0.002 + 0.0022 * oneR(t, 3.0, 2.0) + 0.0012 * oneR(t, 61.0, 0.0);
  vec3 t3 = forest(tr, 205.0, 0.5, broad);
  float h3 = floor_ + stand * (0.0015 + 0.006 * t3.x);
  vec3 bank = lit(mix(mixed, leaf, uYear.y * 0.3) * 0.5, 0.35);
  // A bare birch far off is a haze of twigs the sky shows through.
  float see3 = t3.y * uYear.z * 0.7;
  c = mix(c, mix(lit(mix(pine, birch, t3.y) * 0.75, 0.45), haze, 0.42 + 0.45 * thick), under(y - h3) * (1.0 - see3));
  vec3 t4 = forest(tr, 132.0, 0.0, broad);
  float see4 = t4.y * uYear.z * 0.7;
  float h4 = floor_ * 0.8 + stand * (0.0015 + 0.0095 * t4.x * (0.55 + 0.6 * oneR(t, 23.0, 5.0)));
  // Each tree is a little lighter or darker than the next, lighter at its top than down between
  // the trees, and lighter on the side toward the sun, most when the sun is low and warm.
  float own = hash(vec2(floor(t * steps_(132.0)), 9.0)), down = clamp((h4 - y) / 0.007, 0.0, 1.0);
  float warm = (1.0 - smoothstep(4.0, 25.0, a)) * smoothstep(-1.0, 3.0, a) * (1.0 - 0.8 * veil);
  float tone = (0.8 + 0.4 * own) * (1.08 - 0.22 * down) + (0.16 + 0.2 * warm) * sunward * t4.z * (1.0 - down);
  vec3 trees = lit(mix(pine * 0.72, birch * 0.7, t4.y) * tone, 0.4 + 0.45 * warm * max(0.0, sunward * t4.z) * (1.0 - down));
  // Snow lies on them in patches, more toward their tops, and on some more than on others.
  trees = mix(trees, white, uYear.x * (1.0 - t4.y) * smoothstep(0.4, 0.7, noiseR(t, 900.0, 0.0, y * 1400.0) + 0.2 * (own - 0.5) + 0.12 - 0.3 * down) * 0.6);
  c = mix(c, mix(trees, haze, 0.17 + 0.48 * thick), under(y - h4) * (1.0 - see4));
  // The foot of the forest is in its own shadow, and where it is open the bank shows.
  c = mix(c, mix(bank * 0.8, haze, 0.06 + 0.5 * thick), under(y - floor_ * 0.55) * (1.0 - smoothstep(0.0, floor_, y)) * 0.6);
  // Reeds and sedge stand in the bays, a pale strip along the water.
  float reedy = smoothstep(0.45, 0.6, oneR(t, 29.0, 4.0)) * (1.0 - uYear.x) * uLand.y * (1.0 - uLand.w);
  c = mix(c, mix(lit(mix(vec3(0.2, 0.27, 0.1), vec3(0.45, 0.36, 0.18), max(uYear.y, uYear.z)), 0.45), haze, 0.25 + 0.45 * thick), 0.8 * reedy * under(y - 0.0013 - 0.0016 * oneR(t, 700.0, 0.0)));
  // Rocks lie along the water in stretches, pale against the dark forest; in winter all of it is snow.
  float rocky = smoothstep(0.5, 0.68, oneR(t, 47.0, 9.0)) * (1.0 - uYear.x);
  float stone = under(y - 0.0024 * smoothstep(0.35, 0.85, oneR(t, 420.0, 0.0))) * rocky;
  c = mix(c, mix(lit(vec3(0.38, 0.36, 0.35), 0.6), haze, 0.3 + 0.4 * thick), stone * 0.85);
  c = mix(c, mix(white, haze, 0.1 + 0.4 * thick), uYear.x * under(y - 0.0012 - 0.0014 * oneR(t, 90.0, 0.0)) * 0.85);
  float ashore = y0 < 0.0 ? under(-y) : 0.0;
  y = y0;
  // The mist thins through the morning and is gone a little after noon: it never goes all at once.
  float mist = smoothstep(-9.0, 0.0, a) * (1.0 - smoothstep(6.0, 18.0, a)) * (1.0 - smoothstep(uNoon - 150.0, uNoon + 30.0, uMinute)) * (1.0 - uYear.x);
  c = mix(c, mix(low, vec3(1.0), 0.25) * 0.92, mist * 0.65 * exp(-y * 34.0));
  // A sun just behind the hills. Whether it is behind them is told by the two ridges where the sun
  // stands, without their treetops, the same for every pixel: told by the ridge under each pixel,
  // the treetops switched the glow on and off from one column to the next. sunk is how far its
  // middle is under them.
  float ts = sunTurn(uMinute);
  vec3 there = ridges(ts);
  float sunk = SHORE + 0.002 + max(max(there.x, fell(ts, tall)), max(there.y, there.z)) - sun.y;
  float lowSun = smoothstep(-1.7, -0.2, a) * (1.0 - smoothstep(3.0, 8.0, a));
  float behind = lowSun * smoothstep(-0.006, 0.006, sunk) * (1.0 - 0.6 * veil);
  hidden = smoothstep(0.0, 0.028, sunk);
  float r = length(d);
  // The hill stands dark against it. The sky over the ridge glows, brightest and palest just over
  // the sun and fading up and to the sides, and over the hill there is only a faint glare in the
  // air in front of it, more of it when the air is wet. It is gone before the top of this picture,
  // where the sky is only copied.
  float line_ = max(max(max(max(h0, m0), h1), max(h2, h3)), h4), open_ = 1.0 - under(y - line_);
  vec3 glare = mix(uDusk, vec3(1.0, 0.78, 0.5), 0.5), hot = vec3(1.0, 0.9, 0.72);
  vec3 glow = (glare * mix(exp(-r * 9.0) * (0.05 + 0.22 * thick), exp(-r * 34.0) * 0.95 + exp(-r * 9.0) * 0.24, open_) + hot * exp(-r * 42.0) * 0.6 * open_) * behind * (1.0 - smoothstep(0.07, 0.14, y));
  // Where the ridge crosses the sun or lies just over it, the treetops are lit from behind in a
  // thin bright edge, and the light gets through the gaps between them in specks that change as the
  // sun goes along behind. It starts as the ridge reaches the sun and is gone once it has sunk a
  // little further. What still shows of the sun over the ridge is blinding, not a dim disc.
  float crossing = smoothstep(-2.0, 0.3, a) * smoothstep(-0.034, -0.012, sunk) * (1.0 - smoothstep(0.016, 0.032, sunk)) * (1.0 - veil);
  float across = length(vec2(d.x, SHORE + line_ - sun.y)) / 0.032;
  float specks = 0.55 + 0.9 * smoothstep(0.35, 0.8, noise(vec2(t * steps_(290.0) * 0.7, ts * 900.0 + (sun.y - SHORE) * 300.0)));
  float rim = exp(-abs(y - line_) / (edge * 1.2)) * exp(-max(0.0, across - 0.8) * 2.2) * specks;
  float sliver = (1.0 - smoothstep(0.9, 1.08, length(d * vec2(1.0, mix(1.22, 1.0, smoothstep(0.0, 5.0, a)))) / mix(0.034, 0.027, smoothstep(0.0, 20.0, a)))) * open_ * smoothstep(-0.014, 0.004, sunk);
  c = screen_(c, glow + hot * (rim * 1.3 + sliver * 0.6) * crossing);
  c = islet(c, p, t, y, haze, thick);
  // What of it lies under the far waterline the lake takes from here too.
  isle_ = max(isle_, ashore);
  return c;
}`;
