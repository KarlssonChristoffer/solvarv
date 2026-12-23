/** How much low cloud there is, 0 to 1, when nothing of the sun's light comes through. */
export const OVERCAST = 0.88;

/** The sun's height in degrees from where there are no beams and no glow round what is dark, so that the picture is not read blurred. */
export const HIGH = 30;

/** If the sun's light in the air is to be drawn, by the sun's height in degrees and how much low cloud there is.
 *  What is not known yet counts as a clear day. The light has faded to nothing before it is left out. */
export const sunlit = (altitude: number, low: number) => !(altitude <= -4) && !(low >= OVERCAST);

/** The sun's light in the air between the eye and the picture, and in the eye itself: beams between the trees and
 *  their shadows, mist and dust that light up in them, warm light on the ground, sparkles on the lake, and the glare
 *  of the sun. Laid over the finished colour `c` of the pixel at vAt. It needs what `WORLD` in scene-day.ts sets up,
 *  the light of the hour, and the finished picture with its smaller copies in `uScene`, whose fourth part is how much of each
 *  pixel is hidden by what stands up in front of the sky. */
export const SUNLIGHT = `
// Evenly spread over the pixels, 0 to 1: where each pixel starts its readings, which shows less than at random.
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
// How much of the sun is seen: past the hills and the clouds, past what stands nearer, and how much there is round it
// for the light to break on. All are read wide and blurred, so that they glide as the sun goes by a trunk or a twig.
// A high sun has nothing round it for the light to break on, and one reading tells if something is in front of it.
vec3 seenSun(float low_) {
  vec3 got = vec3(0.0);
  float all = 0.0;
  int many = low_ > 0.0 ? 14 : 7;
  for (int i = 0; i < many; i++) {
    float t = float(i) * 2.4, k = sqrt(float(i));
    vec2 to = vec2(cos(t), sin(t)) / vec2(uWide, 1.0);
    if (i < 7) got.x += smoothstep(0.62, 0.95, dot(textureLod(uSky, sun + to * 0.0115 * k * (1.0 - 0.8 * uShut.x), 0.0).rgb, vec3(0.5, 0.4, 0.1))) / 7.0;
    if (low_ <= 0.0 && i > 0) continue;
    float w = exp(-k * k * 0.12);
    got.y += w * (1.0 - textureLod(uScene, sun + to * 0.0095 * k, 3.0).a);
    if (low_ > 0.0) got.z += textureLod(uScene, sun + to * 0.045 * k, 5.0).a / 14.0;
    all += w;
  }
  return vec3(got.x, got.y / all, smoothstep(0.02, 0.4, got.z)) * step(abs(sun.x - 0.5), 0.5) * step(sun.y, 1.0);
}
vec3 sunlight(vec3 c) {
  hidden = textureLod(uSky, vec2(0.5, SHORE + HIDDEN_AT), 0.0).a;
  // Nothing of it comes through a whole cover of low cloud, and then this is not drawn at all.
  float up_ = smoothstep(-3.0, 0.5, a) * (1.0 - smoothstep(0.6, ${OVERCAST}, uDeck.x));
  // When the last of the sun has gone behind the hills its rays go out in a few minutes: only the sky is lit after that.
  up_ *= smoothstep(-1.5, -0.8, a);
  if (up_ < 0.004) return c;
  float low_ = 1.0 - smoothstep(9.0, ${HIGH}.0, a);
  // Where the mountains have a part of it, its light comes from the middle of what is left.
  float left_ = pow(1.0 - uShut.x, 0.6);
  sun += uShut.yz / vec2(uWide, 1.0);
  vec2 off = (vAt - sun) * vec2(uWide, 1.0);
  float r = length(off), stands = textureLod(uScene, vAt, 0.0).a;
  vec3 gold = mix(uDusk * vec3(1.25, 0.82, 0.5), vec3(1.0, 0.93, 0.78), smoothstep(-2.0, 13.0, a));
  vec3 hot = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.97, 0.9), smoothstep(-0.5, 7.0, a));
  vec3 past = seenSun(low_);
  float point_ = past.x * past.y * uShut.x * uShut.x * smoothstep(0.0, 0.08, 1.0 - uShut.x);
  past.x *= left_; past.z *= 1.0 - uShut.x * uShut.x;
  // Rain before the sun takes its glare.
  past.x *= 1.0 - 0.85 * smoothstep(0.0, 0.5, uFall.x);
  float size = mix(0.034, 0.027, smoothstep(0.0, 20.0, a)) * left_;

  // Light goes straight in the picture too, so a beam is the way from the sun to here with nothing on it, and a tree
  // throws its shadow through the air, and over the ground, straight away from the sun.
  float open_ = 1.0, clear_ = 1.0;
  if (low_ > 0.0) {
    // Each reading is as wide as the step to the next, so that nothing falls between them.
    float got = 0.0, all = 0.0, jit = 0.5 + 0.3 * (grain() - 0.5), lod = clamp(log2(r / uPixel / 36.0) + 0.6, 0.5, 5.0);
    for (int i = 0; i < 36; i++) {
      float t = (float(i) + jit) / 36.0;
      vec2 at = mix(vAt, sun, t);
      float w = 0.6 + 0.8 * t;
      got += w * textureLod(uScene, at, lod).a * step(abs(at.x - 0.5), 0.5) * step(at.y, 1.0);
      all += w;
    }
    open_ = 1.0 - got / all;
    clear_ = smoothstep(0.35, 0.95, open_);
  }

  // What stands near by has little air in front of it, and the camp stands as near as its pines. Where nothing of the
  // camp is, its picture has only the shade on the ground, which is never more than about half.
  float nearer = low_ > 0.0 ? max(textureLod(uFront, vAt, 0.0).a, smoothstep(0.56, 0.9, textureLod(uGrove, vAt, 0.0).a)) : 0.0;
  // What there is in the air to show it: always a little, more on a still morning and in the evening's damp, and
  // much in fog, rain and snowfall. It lies in drifts, which go slowly by.
  float north = smoothstep(0.0, 0.03, 0.29 - abs(fract(turnAt(vAt.x) + 0.5) - 0.5));
  float still_ = smoothstep(-4.0, 1.0, a) * (1.0 - smoothstep(6.0, 18.0, a)) * (1.0 - 0.5 * smoothstep(0.2, 0.6, uFall.z));
  float thick = clamp(0.3 + 0.38 * still_ + 0.5 * uKind.w + 0.3 * uFall.y + 0.25 * uFall.x, 0.0, 1.0) * low_ * up_ * (1.0 - 0.55 * hidden);
  vec2 g = vec2(vAt.x * uWide + uLook, vAt.y);
  float drift_ = low_ <= 0.0 ? 0.5 : noise(vec2(g.x * 2.3 + slowly(9.0), g.y * 5.0 - slowly(4.0))) * 0.65 + noise(vec2(g.x * 6.1 - slowly(13.0), g.y * 14.0 + 7.0)) * 0.35;
  // Next to a shadow in it a beam is at its plainest: where all is open there is only a soft glow.
  float halo = 0.6 * exp(-r * 1.5) + 0.4 * exp(-r * 5.0), among_ = smoothstep(0.0, 0.3, 1.0 - open_);
  c *= 1.0 - mix(0.1, 0.34, stands) * thick * exp(-r * 1.6) * (1.0 - clear_);
  c += gold * thick * halo * clear_ * (0.5 + 0.85 * drift_) * mix(0.42, 0.7, among_) * (1.0 - 0.6 * nearer) * max(vec3(0.0), 1.0 - 0.7 * c);

  // Where trees stand round the sun the light breaks on them, and streams out between them in rays. What is nearest
  // to the sun makes them, so they are plain far out too, and they turn as the sun goes by.
  if (low_ > 0.0 && past.z > 0.0) {
    float reach = min(r, 0.3), got = 0.0, all = 0.0, jit = 0.25 + 0.5 * grain(), lod = clamp(log2(reach / uPixel / 22.0) - 0.8, 0.0, 5.0);
    for (int i = 0; i < 22; i++) {
      float d = (float(i) + jit) / 22.0 * reach, w = exp(-d * 6.0);
      got += w * (1.0 - textureLod(uScene, sun + (vAt - sun) * (d / max(r, 1e-4)), lod).a);
      all += w;
    }
    float ray = smoothstep(0.12, 0.92, got / all), far_ = exp(-r * 1.5), much = past.z * low_ * up_ * (1.0 - 0.6 * hidden);
    c *= 1.0 - mix(0.14, 0.34, stands) * (1.0 - ray) * far_ * much;
    // Laid on so that what is bright already takes little of it, and keeps its colour.
    c += gold * ray * far_ * much * (0.65 + 0.6 * drift_) * 0.76 * (1.0 - 0.6 * nearer) * max(vec3(0.0), 1.0 - 0.95 * c);
  }

  // Mist lies over the ground between the trees, and shines where the light comes in.
  float bank = low_ <= 0.0 ? 0.0 : bell((vAt.y - SHORE - 0.004 - 0.03 * drift_) / (0.03 + 0.035 * drift_)) * north * still_ * low_ * up_ * (1.0 - uYear.x * 0.4);
  c = mix(c, (low * 0.55 + gold * 0.5) * (0.35 + 0.65 * clear_), bank * (0.2 + 0.55 * exp(-r * 1.8)) * smoothstep(0.25, 0.75, drift_) * (1.0 - 0.85 * nearer));

  // On the ground the light lies in long lanes between the shadows, and shines through what grows there.
  float ground_ = vAt.y > SHORE || low_ <= 0.0 ? 0.0 : textureLod(uHome, vAt, 0.0).a * (1.0 - smoothstep(SHORE - 0.03, SHORE, vAt.y)) * (1.0 - stands) * north;
  if (ground_ > 0.0 && low_ > 0.0) {
    float lane = smoothstep(0.62, 0.97, open_) * exp(-abs(off.x) * 0.9) * low_ * up_ * (1.0 - hidden);
    // Where rays fall on it too, they have lit it already.
    c *= 1.0 + ground_ * mix(gold, vec3(1.0, 0.86, 0.5), 0.75) * lane * mix(1.9, 0.3, uYear.x) * (1.0 - 0.4 * past.z * exp(-r * 1.5)) * max(vec3(0.0), 1.0 - 0.45 * c);
    c += ground_ * mix(gold, vec3(0.9, 0.8, 0.4), 0.6) * lane * mix(0.02, 0.05, uYear.x);
  }

  // Each wave that leans the right way throws the sun back for a moment: sparkles on the lake under it, close
  // together down the middle of the sun's path and few at its sides.
  float down = SHORE - vAt.y;
  if (down > 0.004 && uLand.x < 0.95) {
    float wide_ = 0.03 + 0.42 * down, path_ = bell(off.x / wide_) * mix(1.0, 0.5, smoothstep(0.0, 0.36, down)), lit_ = 0.0;
    float water = path_ < 0.01 ? 0.0 : (1.0 - textureLod(uHome, vAt, 0.0).a * north) * (1.0 - stands) * (1.0 - uLand.x) * (1.0 - hidden * (0.4 + 0.6 * hidden)) * (1.0 - 0.85 * smoothstep(0.0, 0.5, uFall.x)) * (down > 0.03 ? 1.0 : 1.0 - textureLod(uSky, vAt, 0.0).a);
    if (water * path_ > 0.01) for (int i = 0; i < 2; i++) {
      float rows = i == 0 ? 30.0 : 47.0, away = log2(down + 0.05) * rows, line_ = floor(away), cell = exp2((line_ + 0.5) / rows) * 0.693 / rows * 1.7;
      vec2 u = vec2(g.x / cell + 97.0 * hash(vec2(mod(line_, 256.0), 5.0)), away), id = floor(u);
      float h = hash(mod(id, 256.0) + float(i) * 31.0), k = fract(h * 57.3), l = fract(h * 311.7);
      float flash = pow(max(0.0, sin(inTime(0.35) * floor(1.0 + 3.0 * k) + l * TAU)), 9.0);
      vec2 q = (fract(u) - 0.5 - (vec2(k, l) - 0.5) * 0.5) * cell * vec2(1.0, 0.59);
      float size_ = max(0.8 * uPixel, 0.0010 + 0.0007 * down) * (0.6 + 0.8 * k);
      lit_ += flash * (bell(length(q * vec2(0.5, 1.5)) / size_) + 0.5 * bell(q.y / (0.45 * size_)) * exp(-abs(q.x) / (size_ * 3.0))) * step(1.0 - 0.75 * path_, h);
    }
    c += mix(hot, gold, 0.4 * low_) * lit_ * water * up_ * (0.6 + 0.4 * low_);
  }

  // What is in the air of a still summer's evening or morning lights up against a low sun, the more
  // the nearer to it one looks: down from seeds that drifts by, and swarms of midges over the shore.
  float glint = smoothstep(-1.0, 2.0, a) * (1.0 - smoothstep(9.0, 20.0, a)) * (1.0 - hidden) * (1.0 - veil) * (1.0 - uYear.x) * (1.0 - uLand.x) * (1.0 - uKind.w) * open_ * open_
    * exp(-length((vAt - sun) * vec2(uWide, 1.0)) * 2.4);
  if (glint > 0.01) {
    vec2 w = vec2(vAt.x * uWide + uLook, vAt.y);
    float lit = 0.0;
    for (int i = 0; i < 2; i++) {
      // A tuft of down is a few fine hairs. It goes with the wind and turns over as it goes, so it is a
      // wisp one moment and a thread the next, and flashes when it lies right to the sun.
      float n = float(i), cells = 15.0 - 8.0 * n;
      vec2 f = w * cells - vec2(uGusts.x, 0.0);
      f += 0.4 * vec2(sin(inTime(0.31) + f.y * 1.3), sin(inTime(0.23) + f.x * 0.9 + n));
      vec2 id = vec2(mod(floor(f.x), 256.0), floor(f.y) + 40.0 * n);
      float h = hash(id), k = fract(h * 57.3), l = fract(h * 311.7);
      if (h < 0.8) continue;
      float spin = inTime(0.17) * floor(1.0 + 3.0 * k) + l * TAU, over = abs(sin(inTime(0.29) * floor(1.0 + 2.0 * l) + k * TAU));
      vec2 at = fract(f) - 0.5 - (vec2(k, l) - 0.5) * 0.5;
      at = vec2(dot(at, vec2(cos(spin), sin(spin))), dot(at, vec2(-sin(spin), cos(spin))));
      float long_ = 0.05 + 0.05 * l, thin = max(long_ * (0.1 + 0.5 * over), 0.7 * uPixel * cells);
      at.y += at.x * at.x * 5.0 * (k - 0.5);
      lit += exp(-dot(at / vec2(long_, thin), at / vec2(long_, thin)) * 1.6) * (0.12 + 0.88 * pow(over, 6.0)) * (0.75 - 0.4 * n);
    }
    // The midges dance up and down in the same place, each a short bright stroke along the way it goes.
    // They are out while the leaves are, and not in a wind.
    float nest = floor(w.x / 0.6), s = hash(vec2(nest, 71.0)), still_ = (1.0 - smoothstep(0.35, 0.6, uFall.z)) * (1.0 - uYear.z);
    vec2 o = w - vec2((nest + 0.35 + 0.3 * s) * 0.6 + 0.012 * sin(inTime(0.21) + s * TAU), SHORE - 0.075 + 0.06 * fract(s * 7.0) + 0.01 * sin(inTime(0.34) + s * 40.0));
    float within = exp(-dot(o / vec2(0.055, 0.06), o / vec2(0.055, 0.06))) * step(0.3, s) * still_;
    if (within > 0.03) for (int i = 0; i < 2; i++) {
      float n = float(i), cells = 58.0 + 31.0 * n;
      vec2 f = o * cells + 0.5 * n, id = floor(f);
      float h = hash(id + nest * 3.0 + 19.0 * n), k = fract(h * 91.7), go = inTime(0.85) * floor(1.0 + 3.0 * k) + h * TAU;
      vec2 at = fract(f) - 0.5 - 0.3 * vec2(sin(go + k * 9.0), sin(2.0 * go)), way_ = 0.09 * vec2(0.4 * cos(go + k * 9.0), cos(2.0 * go));
      at -= way_ * clamp(dot(at, way_) / max(dot(way_, way_), 1e-4), -1.0, 1.0);
      float r = max(0.055, 0.8 * uPixel * cells);
      lit += (1.0 - smoothstep(r * 0.2, r, length(at))) * smoothstep(1.0 - within, 1.15 - within, k * 0.5 + fract(h * 13.0) * 0.5) * (0.55 - 0.2 * n);
    }
    c += mix(uDusk * vec3(1.25, 0.9, 0.55), vec3(1.0, 0.93, 0.74), smoothstep(0.0, 12.0, a)) * glint * lit;
  }

  // On a cold still day flat crystals of ice hang in the air: they draw a low sun out to a pillar, and light up a
  // piece of a rainbow on both sides of it, 22 degrees away.
  float ice = uYear.x * max(uLand.x, 0.35) * low_ * (1.0 - smoothstep(0.3, 0.7, uDeck.x)) * (1.0 - smoothstep(0.3, 0.6, uFall.z)) * smoothstep(SHORE + 0.004, SHORE + 0.05, vAt.y) * (1.0 - stands);
  if (ice > 0.01) {
    float tall = off.y > 0.0 ? 5.0 : 9.0, ring = 22.0 / uTop * (uCeil - SHORE), side = abs(off.x) / ring - 1.0;
    c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - gold * ice * smoothstep(-2.5, 0.0, a) * bell(off.x / (0.011 + 0.03 * abs(off.y))) * exp(-abs(off.y) * tall) * 0.5);
    float dog = side < 0.0 ? bell(side / 0.03) : exp(-side / 0.09), high_ = bell(off.y / 0.022);
    vec3 bow = mix(vec3(1.0, 0.42, 0.2), mix(vec3(1.0, 0.86, 0.5), vec3(0.8, 0.92, 1.0), smoothstep(0.03, 0.14, side)), smoothstep(-0.03, 0.03, side));
    c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - bow * ice * dog * high_ * smoothstep(-0.5, 2.5, a) * (1.0 - hidden) * 0.5);
  }

  // The sun is too bright for the eye. What is bright spills over what is dark next to it, and the sun over
  // everything near it, trunks and all, as much as there is to see of it.
  // Only a low sun has anything dark next to it.
  vec3 spill = vec3(0.0);
  if (low_ > 0.0 && r < 0.8) for (int i = 2; i < 7; i++) {
    float lod = float(i), step_ = exp2(lod) * 0.6;
    vec2 px = step_ / vec2(textureSize(uScene, 0));
    vec3 s = 0.25 * (textureLod(uScene, vAt + px * vec2(1.0, 0.4), lod).rgb + textureLod(uScene, vAt + px * vec2(-0.4, 1.0), lod).rgb
      + textureLod(uScene, vAt + px * vec2(-1.0, -0.4), lod).rgb + textureLod(uScene, vAt + px * vec2(0.4, -1.0), lod).rgb);
    spill += max(s - 0.72, 0.0);
  }
  c += spill * 0.05 * up_ * low_ * (1.0 - smoothstep(0.5, 0.8, r));
  // Its glare stays where the sun is, also when only an edge of it is seen, and swells and sinks with how much that is.
  // The sun itself is as bright however little of it is seen.
  float glare = past.x * past.y, rest = max(0.0, r - size * 0.5);
  c += hot * up_ * ((past.x * 0.62 * (1.0 - stands) + glare * 0.06 * stands) * exp(-rest * 60.0) + (glare * 0.16 * exp(-r * 9.0) + past.x * mix(0.05, 0.08, past.y) * exp(-r * 3.0)) * max(vec3(0.0), 1.0 - 0.8 * c)) * mix(1.0, 0.6, smoothstep(12.0, 30.0, a));
  // The last of it at the edge of a mountain is a point, and breaks into rays in the eye.
  if (point_ > 0.002) {
    float way_ = atan(off.y, off.x);
    c += hot * up_ * point_ * (0.5 * exp(-r * 45.0) + exp(-abs(sin(way_ * 4.0 + 0.5)) * r * 200.0) * (0.6 + 0.4 * sin(way_ * 3.0)) * exp(-r * 16.0) * 0.6) * max(vec3(0.0), 1.0 - 0.5 * c);
  }
  // What is brighter than white goes over to white, and does not stop at a colour.
  float most = max(c.r, max(c.g, c.b));
  return c + max(0.0, most - 1.0) * 0.45;
}
`;
