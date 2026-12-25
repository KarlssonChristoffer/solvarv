/** The snowflakes at each depth, the farthest first. `cells`: how many of them there is room for up
 *  the picture. `fall`: how much of its height they fall in a second. `sharp`: how much of a flake is
 *  solid before its edge fades, less when it is out of focus. `shows`: how much it hides. */
export const FLAKES = [
  { cells: 88, fall: 0.03, sharp: 0.2, shows: 0.5 },
  { cells: 50, fall: 0.047, sharp: 0.35, shows: 0.7 },
  { cells: 27, fall: 0.078, sharp: 0.3, shows: 0.8 },
  { cells: 13, fall: 0.125, sharp: 0.1, shows: 0.5 },
  { cells: 5.5, fall: 0.2, sharp: 0, shows: 0.24 },
];
const floats = (all: number[]) => `float[${all.length}](${all.map((v) => v.toFixed(4)).join(", ")})`;
/** What hangs and falls in the air between the eye and the picture, laid over the finished colour
 *  `c` of the pixel at vAt: fog, rain and snow, and the light of a lightning flash. Part of the
 *  picture of a day: it needs what `WORLD` in scene-day.ts sets up (the noise, the light of the
 *  hour, uFall, uKind, strike), and is called last in `main`, before the picture's edge is darkened.
 *  With no fog, nothing falling and no thunder it gives the colour back untouched. */
export const FALL = `const float CELLS[${FLAKES.length}] = ${floats(FLAKES.map((f) => f.cells))}, FALLS[${FLAKES.length}] = ${floats(FLAKES.map((f) => f.fall))};
const float SHARP[${FLAKES.length}] = ${floats(FLAKES.map((f) => f.sharp))}, SHOWS[${FLAKES.length}] = ${floats(FLAKES.map((f) => f.shows))};
vec3 falling(vec3 c) {
  vec2 g = vec2(vAt.x * uWide + uLook, vAt.y);
  float up_ = vAt.y - SHORE, X = (vAt.x - 0.5) * uWide, deep = max(0.0, -up_) / SHORE;
  // As the head moves the lake slides under the eye, and what lies on it goes with it: mist and driven snow.
  // lake is the place on it that is seen here: across the picture, and how near it is.
  float inl = max(0.0, -up_) / (1.0 + uHead.y * HEAD_UP);
  vec2 lake = vec2(vAt.x + asideOf(inl) / uWide, inl / SHORE);
  float rain = uFall.x, snow = uFall.y, wind = uFall.z, way = uFall.w;
  vec3 grey = mix(top, low, 0.5);
  // The flash is strongest where it strikes, and daylight drowns most of it.
  vec3 bolt = strike();
  float flash = bolt.x * (0.3 + 0.7 * exp(-abs(X - bolt.y) * 1.4)) * mix(1.0, 0.5, day);
  vec3 blue = vec3(0.66, 0.75, 1.0);
  // What stands on the near point is this side of the fog and of most of the rain, and stays dark.
  float point = (vAt.x * uWide - cape) / K;
  float front = (1.0 - smoothstep(0.26, 0.34, point)) * smoothstep(-0.62, -0.42, point) * smoothstep(BASE - 0.012, BASE, vAt.y) * (1.0 - smoothstep(0.3, 0.7, dot(c, vec3(0.333)) / (dot(grey, vec3(0.333)) + 0.02)));
  // The wood on the far shore is dark too, but it stands in the fog. It is the same here as in its own picture.
  if (front > 0.0 && vAt.y > SHORE - 0.03) {
    vec4 wood = textureLod(uSky, HERE(vAt), 0.0);
    front *= 1.0 - wood.a * (1.0 - smoothstep(0.02, 0.07, distance(c, wood.rgb)));
  }

  // Fog is a cloud on the ground: banks at three distances along the far shore, each with its own
  // uneven top and its own slow drift, thinning upward and toward the eye.
  if (uKind.w > 0.01) {
    // It lies on the lake from the far shore's waterline, and not from the horizon behind it.
    float f = uKind.w, bank, tone = 1.0, rise = up_ + 0.018;
    float far_ = noise(vec2(g.x * 0.9 + slowly(5.0), 3.0 + slowly(2.0)));
    float mid_ = noise(vec2((g.x + asideOf(inl)) * 2.1 - slowly(9.0), max(up_, 0.0) * 5.0 - inl * 5.0 + 7.0));
    if (rise > 0.0) {
      float lump = noise(vec2(g.x * 4.6 + slowly(15.0), up_ * 16.0 + 1.0));
      float h1 = mix(0.025, 0.075, f) * (0.55 + 0.9 * lump), h2 = mix(0.05, 0.17, f) * (0.5 + mid_), h3 = mix(0.09, 0.36, f) * (0.6 + 0.8 * far_);
      float b1 = 1.0 - smoothstep(h1 * 0.6, h1 * 1.3, rise), b2 = 1.0 - smoothstep(h2 * 0.5, h2 * 1.4, rise), b3 = 1.0 - smoothstep(h3 * 0.2, h3 * 1.6, rise);
      bank = 0.24 * b1 + 0.26 * b2 + 0.24 * b3 + 0.30 * exp(-rise * mix(10.0, 2.4, f));
      // The nearest bank is the palest, and the one behind it stands a little greyer over its top.
      tone = 1.0 + 0.05 * b1 - 0.05 * b2 * (1.0 - b1);
    } else {
      // Over the water it lies in long wisps, and one looks through less of it close by.
      float wisp = noise(onLayer(lake.x, 1.0 / (lake.y + 0.3)) * 2.2 + vec2(slowly(15.0), -slowly(3.0)));
      bank = exp(rise * mix(9.0, 3.2, f)) * mix(1.04, 0.84 + 0.43 * mid_, smoothstep(0.0, 0.08, -rise)) + smoothstep(0.45, 0.8, wisp) * 0.3 * exp(-deep * 2.2) * smoothstep(0.0, 0.05, -rise);
      tone = 1.0 + 0.05 * exp(rise * 14.0);
    }
    vec3 mist = mix(low, vec3(dot(top + low, vec3(0.17))), 0.5) * 1.04 + 0.03;
    // The sun in fog is a pale disc in a wide soft glow.
    vec2 d = (vAt - sun) * vec2(uWide, 1.0);
    float sunny = smoothstep(-2.0, 4.0, a) * smoothstep(-0.07, 0.0, rise), near = dot(d, d);
    mist += mix(uDusk, vec3(1.0, 0.97, 0.9), smoothstep(0.0, 14.0, a)) * sunny * f * (0.16 * exp(-sqrt(near) * 3.2) + 0.10 * exp(-near * 60.0));
    float cover = clamp(bank * f * 1.1, 0.0, 0.82 + 0.12 * mid_) * (1.0 - 0.42 * sunny * exp(-near * 380.0));
    c = mix(c, mist * tone, cover * (1.0 - 0.55 * front));
  }

  if (rain > 0.004 || snow > 0.004 || uKind.y > 0.01) {
    // Wind comes in gusts that sweep across, and what falls is thicker in them.
    float windy = smoothstep(0.2, 0.75, wind);
    float gust = noise(vec2(g.x * 1.9 - uGusts.x, g.y * 1.1 + steadily(22.0)));
    float wave = mix(1.0, 0.45 + 1.1 * gust, windy);
    float lean = way * (0.05 + 0.75 * wind);

    if (rain > 0.004) {
      // Far rain is a grey veil that hides the far shore, hanging in curtains that lean with the wind.
      float curtain = noise(vec2((g.x + g.y * lean) * 2.4 - uGusts.y, g.y * 0.6 + steadily(30.0)));
      float veil_ = rain * (0.04 + 0.12 * rain + (0.3 + 0.6 * rain) * exp(-abs(up_) * mix(15.0, 7.0, rain)));
      c = mix(c, grey * (0.94 + 0.12 * curtain), clamp(veil_ * (0.6 + 0.8 * curtain) * mix(1.0, wave, 0.5), 0.0, 0.9) * (1.0 - 0.6 * front));
    }

    // Under the thunderhead the rain hangs as a grey shaft from its base to the far shore, in
    // strands, drawn out downwind as it falls. It hides the shore behind it, and the lake mirrors it.
    if (uKind.y > 0.01) {
      float base = SHORE + 0.17 * (1.0 - SHORE);
      float yy = up_ > 0.0 ? vAt.y : SHORE - up_ * 1.2;
      float sx = X - stormAt() - way * (0.3 + 1.2 * wind) * (base - yy);
      float strand = noise(vec2(sx * 16.0, yy * 5.0 + steadily(40.0))), part = noise(vec2(sx * 4.5 + 3.0, steadily(5.0)));
      float shaft = (1.0 - smoothstep(0.13, 0.30, abs(sx) + 0.08 * (part - 0.5))) * (1.0 - smoothstep(base - 0.012, base + 0.05, yy));
      shaft *= (0.5 + 0.6 * strand + 0.3 * part) * (up_ > 0.0 ? 1.0 : 0.55 * exp(-deep * 2.5));
      vec3 murk = mix(grey, vec3(dot(grey, vec3(0.333))), 0.6) * mix(0.46, 0.7, strand);
      c = mix(c, murk + blue * flash * 0.1, clamp(shaft, 0.0, 1.0) * uKind.y * (0.7 + 0.2 * rain));
    }

    if (rain > 0.004) {
      vec3 drop = mix(grey, vec3(1.0), 0.14 + 0.3 * day) + blue * flash * 0.26;
      float some = smoothstep(0.0, 0.15, rain);
      if (up_ < 0.0 && uLand.x < 0.98) {
        // Where the rain meets the lake far off it is a fine spatter. The rings close by are drawn with the lake.
        float spat = step(0.992 - 0.04 * rain, noise(floor(g / (uPixel * 2.0)) + floor(uTime * 12.0) * vec2(37.0, 91.0))) * (1.0 - smoothstep(0.15, 0.7, deep)) * smoothstep(0.0, 0.06, deep);
        c = mix(c, drop, spat * 0.22 * some * (1.0 - uLand.x));
      }
      for (int i = 0; i < 3; i++) {
        // Three depths of streaks that lean with the wind: fine and many far off, few, long and bright near.
        // The wider apart they are the nearer they fall, and the more they slide as the head moves.
        float n = float(i), cols = 150.0 / (1.0 + 1.3 * n * n);
        vec2 r = vec2((g.x + asideOf(7.0 / cols) + g.y * lean) * cols, g.y * (10.0 - 3.8 * n) + uTime * (10.0 - 2.0 * n));
        float col = floor(r.x), h = hash(vec2(col, n + 3.0)), along = r.y + h * 7.0, part = fract(along);
        float many = (0.07 + 0.5 * rain) * wave * (i == 2 ? smoothstep(0.2, 0.75, rain) * 0.7 : 1.0);
        float there = step(1.0 - many, hash(vec2(col + n * 31.0, mod(floor(along), (10.0 - 2.0 * n) * 3600.0))));
        float w = (0.5 + 0.3 * n) * uPixel * cols;
        float line = 1.0 - smoothstep(w * 0.4, w * 1.7, abs(fract(r.x) - 0.5));
        float long_ = smoothstep(0.0, 0.12, part) * (1.0 - smoothstep(0.22 + 0.25 * rain, 0.45 + 0.4 * rain, part));
        c = mix(c, drop, line * long_ * there * (0.07 + 0.08 * n) * some * (0.7 + 0.3 * rain));
      }
    }

    if (snow > 0.004) {
      // Heavy snowfall hides the far shore in white, thicker where a gust carries it.
      vec3 pale = mix(grey, white, 0.58);
      float veil_ = snow * (0.04 + 0.1 * snow + (0.25 + 0.62 * snow) * exp(-abs(up_) * mix(13.0, 6.0, snow)));
      c = mix(c, pale, clamp(veil_ * mix(1.0, 0.72 + 0.56 * gust, windy), 0.0, 0.93) * (1.0 - 0.6 * front));
      // Over the frozen lake a hard wind drags the snow along in long low streamers.
      if (up_ < 0.0 && windy > 0.0) {
        float rows = log2(lake.y + 0.12) * 7.0, along = g.x + asideOf(inl);
        float stream = noise(vec2(along * 1.9 - uGusts.x, rows)) * 0.6 + noise(vec2(along * 5.7 - 3.0 * uGusts.x, rows * 2.6 + 9.0)) * 0.4;
        c = mix(c, min(pale * 1.25, vec3(1.0)), smoothstep(0.45, 0.8, stream) * windy * uLand.x * (0.2 + 0.35 * snow) * smoothstep(0.0, 0.12, deep));
      }
      // A flake is always a little paler than what it falls in front of, or it would look like dirt on
      // the picture. A low sun shines through those that fall in front of it.
      vec2 to_ = (vAt - sun) * vec2(uWide, 1.0);
      vec3 through = mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.95, 0.84), smoothstep(0.0, 14.0, a)) * exp(-length(to_) * 3.6) * smoothstep(-2.0, 2.0, a) * (1.0 - 0.75 * veil) * 0.5;
      float swirl = noise(g * 2.3 + vec2(-uGusts.z, steadily(20.0))) - 0.5, some = smoothstep(0.0, 0.06, snow);
      for (int i = 0; i < ${FLAKES.length}; i++) {
        // From a fine dust far off to a few large ones right before the eye, out of focus. They sway as
        // they fall, and the wind carries them sideways in swirls and draws them out.
        // The larger they are the nearer they fall, and the more they slide as the head moves: the nearest as the
        // grass at one's feet does, and the dust hardly at all.
        float n = float(i), cells = CELLS[i], fall_ = FALLS[i], side = way * wind * 5.0 * fall_, near_ = 2.2 / cells;
        vec2 f = (g + vec2(asideOf(near_), uHead.y * HEAD_UP * near_)) * cells + vec2(-uFlakes[i], 0.0);
        f += swirl * vec2(1.0 + 2.2 * wind, 0.9 * wind) / (1.0 + 0.5 * n);
        f.x += sin(inTime(0.7) + f.y * 0.8 + n * 2.0) * 0.2;
        float lane = hash(vec2(mod(floor(f.x), 256.0), n + 9.0));
        // Each lane falls at its own pace, rounded so that it has fallen whole rounds of the noise in an hour.
        f.y += uTime * floor(fall_ * cells * (0.8 + 0.4 * lane) * 14.0625 + 0.5) / 14.0625 + lane * 7.0;
        vec2 id = floor(f);
        float h = noise(id + n * 17.0), k = noise(id + vec2(31.0, 57.0) + n * 5.0), l = fract(h * 13.7 + k * 7.1);
        float many = (0.1 + 0.68 * snow) * mix(1.0, 0.6 + 0.8 * gust, windy) * (i == ${FLAKES.length - 1} ? 0.5 : 1.0);
        // As a gust goes by, flakes fade in and out with it.
        float there = smoothstep(0.95 - many, 1.0 - many, fract(l * 5.3 + h));
        if (there <= 0.0) continue;
        // Many small ones and few large. One smaller than a pixel is drawn as a pixel, and fainter.
        float real_ = (0.05 + 0.11 * l * l * l) * (1.0 - 0.3 * wind), wide = max(real_, 0.8 * uPixel * cells), drawn = 1.0 + 2.2 * wind * wind;
        // A flake is a few crystals that hang together, so it is not round, and it turns as it falls.
        // It is kept clear of the edges of its cell.
        float spin = inTime(0.9) * floor(1.0 + 2.0 * k) * (h < 0.5 ? -1.0 : 1.0) + h * TAU;
        vec2 at = fract(f) - 0.5 - (vec2(h, k) - 0.5) * max(0.0, 1.0 - 2.8 * wide * drawn), go = normalize(vec2(-side, fall_));
        at = vec2(dot(at, go) / drawn, dot(at, vec2(go.y, -go.x)));
        float far_ = min(length(at), length(at - wide * 0.6 * vec2(cos(spin), sin(spin))) * 1.35);
        float flake = 1.0 - smoothstep(wide * SHARP[i], wide, far_);
        vec3 ink = max(min(white * 1.08, vec3(1.0)), c + 0.07 + 0.18 * day + 0.08 * uLuna.z * (1.0 - day)) + through + blue * flash * 0.25;
        c = mix(c, ink, flake * there * some * min(1.0, real_ / wide) * SHOWS[i] * (0.55 + 0.45 * k));
      }
    }
    // The flash lights all there is for a moment, and the rain in the air most of all.
    c += blue * flash * (0.06 + 0.24 * c + 0.07 * max(rain, snow) * exp(-abs(up_) * 3.0));
  }
  return c;
}
`;
