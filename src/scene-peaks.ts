import { COLUMNS, FALLS, GOES_ON, LOW, ROWS, STRIPS } from "./peaks.js";

const f = (v: number) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : `${s}.0`; };
const NORTH = STRIPS[0]!, SOUTH = STRIPS[1]!, EAST = STRIPS[2]!;

/** The light on the mountains. Their ground is a picture that `peaks.ts` works out once, and `uPeaks` has it: which way each
 *  slope leans, how deep its gullies are and how far off it stands. `uPeak` is how tall they are here: the wall in the north, what is to
 *  the left of it, what is in the south, and where the range goes on to the right of the wall. */
export const PEAKS = `uniform sampler2D uPeaks; uniform vec4 uPeak; uniform float uRise; // uRise: how tall the ones in the east are
const float PEAK_FINE = ${f(COLUMNS / (2 * NORTH.half))}; // how many of its points a picture height is
// How tall what is in the north stands that way, so far to the right of due north.
float grown(float X) { return X > 0.0 ? mix(uPeak.x, uPeak.w, smoothstep(${f(GOES_ON[0])}, ${f(GOES_ON[1])}, X)) : uPeak.y; }
// How high up on its own ground a place in the picture is. In the south only what stands over the low land grows and shrinks.
float oldUp(float t, float y) {
  float X = fract(t + 0.5) - 0.5;
  if (abs(X - ${f(EAST.turn)}) < ${f(EAST.half / 6.4)}) return y / max(uRise, 0.001);
  return abs(X) > 0.25 ? min(y, ${f(LOW)}) + max(y - ${f(LOW)}, 0.0) / uPeak.z : y / max(grown(X * ROUND), 0.001);
}
// The ground of the mountains that way and that high, and how much of the pixel it covers, as it is stored.
// rock_ is where in the picture that is, for what looks right over it.
vec2 rock_ = vec2(0.0);
vec4 rocksAt(float t, float y, float blur) {
  float X = (fract(t + 0.5) - 0.5) * ROUND, tall = grown(X), v = y / max(tall, 0.001) / ${f(NORTH.up)};
  if (abs(X) < ${f(NORTH.half)}) {
    if (v > 0.98 || tall < 0.02) return vec4(0.0);
    rock_ = vec2(X / ${f(2 * NORTH.half)} + 0.5, max(v, 0.0) * ${f(NORTH.rows / ROWS)});
  } else if (abs(X - ${f(EAST.turn * 6.4)}) < ${f(EAST.half)}) {
    v = y / max(uRise, 0.001) / ${f(EAST.up)};
    if (v > 0.98 || uRise < 0.05) return vec4(0.0);
    rock_ = vec2((X - ${f(EAST.turn * 6.4)}) / ${f(2 * EAST.half)} + 0.5, ${f((NORTH.rows + SOUTH.rows) / ROWS)} + ${f(EAST.rows / ROWS)} * max(v, 0.01 * exp2(blur)));
  } else {
    X = (fract(t - ${f(SOUTH.turn - 0.5)}) - 0.5) * ROUND; v = oldUp(t, y) / ${f(SOUTH.up)};
    if (abs(X) > ${f(SOUTH.half)} || v > 0.95) return vec4(0.0);
    rock_ = vec2(X / ${f(2 * SOUTH.half)} + 0.5, ${f(NORTH.rows / ROWS)} + ${f(SOUTH.rows / ROWS)} * max(v, 0.01 * exp2(blur)));
  }
  // Zoomed in one sees each point of that picture. Read a little to the side here and there, by a fine noise, what they draw is rough
  // rock and not a row of squares.
  if (uFrame.z < 0.0 && blur <= 0.0) {
    vec2 at_ = rock_ * vec2(${f(COLUMNS)}, ${f(ROWS)}), by_ = vec2(noise(at_ * 1.3), noise(at_ * 1.3 + 41.0)) - 0.5 + 0.55 * (vec2(noise(at_ * 3.1 + 7.0), noise(at_ * 3.1 + 83.0)) - 0.5);
    float much_ = min(1.0, -2.0 * uFrame.z) * smoothstep(1.0, 0.4, uPixel * PEAK_FINE);
    vec2 side_ = by_ * much_ * vec2(1.0 / ${f(COLUMNS)}, 1.0 / ${f(ROWS)});
    vec4 got_ = 0.5 * (textureLod(uPeaks, rock_ + side_, 0.0) + textureLod(uPeaks, rock_ - side_.yx * vec2(1.0, -1.0), 0.0));
    got_.rg += (vec2(noise(at_ * 2.3 + 19.0), noise(at_ * 2.3 + 57.0)) - 0.5) * 0.05 * much_ * step(0.1, got_.a);
    return got_;
  }
  return textureLod(uPeaks, rock_, blur);
}
vec3 rocks(vec3 c, vec4 m, vec2 p, float t, float y, vec3 haze, float thick) {
  float on = min(1.0, m.a * 1.992), X = (fract(t + 0.5) - 0.5) * ROUND, h = oldUp(t, y), south_ = step(2.5, abs(X));
  vec3 n = vec3((m.rg * 255.0 - 128.0) / 127.0, 0.0);
  n.z = sqrt(max(0.0, 1.0 - dot(n, n)));
  float deep_ = (m.b * 255.0 - 128.0) / 127.0, off_ = 1.0 - clamp((m.a * 255.0 - 128.0) / 127.0, 0.0, 1.0), grain = noise(vec2(X, y) * 620.0);
  // Close up it has finer grains in it.
  if (uFrame.z < 0.0) grain = mix(grain, 0.5 * grain + 0.3 * noise(vec2(X, y) * 1430.0) + 0.2 * noise(vec2(y, X) * 3100.0), min(1.0, -2.0 * uFrame.z));
  // How high up it is on its mountain: what stands further off is higher than it looks.
  float up_ = h * mix(0.6, 2.6, off_), warm_ = uLand.w;
  // Forest to the tree line, heath over it, then bare rock with darker bands across it.
  vec3 ground = mix(mix(vec3(0.05, 0.085, 0.055), vec3(0.05, 0.13, 0.05), warm_), mix(vec3(0.17, 0.19, 0.09), vec3(0.33, 0.17, 0.08), uYear.y), smoothstep(0.04, 0.06, up_ + 0.03 * (grain - 0.5) - 0.05 * deep_) * (1.0 - warm_));
  ground = mix(ground, mix(vec3(0.27, 0.265, 0.28), vec3(0.42, 0.4, 0.4), 0.5 * grain + 0.5 * noise(vec2(X * 60.0, h * 300.0 + X * 90.0))), smoothstep(0.075, 0.105, up_ + 0.05 * (grain - 0.5) + 0.05 * (0.7 - n.y)) * (1.0 - warm_));
  // Snow lies all summer in the gullies high up. In autumn it comes down from the tops, in winter it lies on all that is not too steep.
  float cold = max(uYear.x, max(0.42 * uYear.y, max(0.62 * uYear.z, 0.55 * uYear.w)));
  float snows = smoothstep(-0.1, 0.45, 2.1 * deep_ + 1.3 * n.y + 0.16 * (grain - 0.5) + 3.0 * min(up_, 0.24 + 0.1 * uYear.x) + 2.1 * uYear.x * (1.0 - smoothstep(0.02, 0.045, abs(X - ${f(FALLS.x)}))) * noise(vec2(X * 420.0, h * 90.0)) - mix(1.36, 0.82, cold)) * (1.0 - warm_) * smoothstep(0.02, 0.05, up_ + 0.05 * uYear.x);
  // The snow lies under the trees, so where the forest is it is darker, more in some places than in others.
  snows *= 1.0 - (1.0 - warm_) * (1.0 - smoothstep(0.035, 0.075, up_ + 0.04 * (noise(vec2(X * 70.0, h * 160.0)) - 0.5))) * (0.62 + 0.22 * grain);
  // The ways to the sun and to the moon: across, up and toward the eye.
  float sunX = (sunTurn(uMinute) - t) * TAU, sunUp = radians(max(a, 0.0)), moonX = (uLuna.x - p.x) * uWide / ROUND * TAU, moonUp = radians(max((uLuna.y - SHORE) / (uCeil - SHORE) * uTop, 0.0));
  float bySun = max(dot(n, vec3(sin(sunX) * cos(sunUp), sin(sunUp), -cos(sunX) * cos(sunUp))), 0.0), byMoon = max(dot(n, vec3(sin(moonX) * cos(moonUp), sin(moonUp), -cos(moonX) * cos(moonUp))), 0.0);
  float open_ = (0.2 + 1.05 * n.y) * (1.0 - 0.6 * deep_);
  vec3 stuff = mix(ground, vec3(0.86, 0.9, 0.96), snows), ink = stuff * (amb * open_ * 1.15 + key * bySun * 1.25);
  // When the sun is down the light of the sky opposite to it is rose and violet, and the snow takes it.
  float late_ = smoothstep(-13.0, -4.0, a) * (1.0 - smoothstep(-0.5, 6.0, a)) * (1.0 - veil) * (1.0 - 0.8 * uAgainst * smoothstep(-2.5, 0.5, a));
  ink += stuff * late_ * mix(vec3(0.17, 0.12, 0.34), vec3(0.56, 0.23, 0.36), smoothstep(-8.0, -1.0, a) * (0.35 + 0.65 * smoothstep(0.02, 0.2, h))) * open_ * 0.95;
  // Moonlight has little colour, and lies on the slopes that lean toward it.
  vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.88, 0.92, 1.0), 0.75) * uLuna.z * (1.0 - day) * (1.0 - 0.85 * veil);
  ink += (0.9 + 0.1 * snows) * stuff * silver * (0.05 + 0.28 * byMoon * byMoon) * (1.0 - 0.35 * lights);
  // The northern lights: each slope takes the light of the curtains that hang over the side it leans to, so it moves as they do.
  vec3 green_ = vec3(0.0);
  if (lights > 0.0) {
    // Three places in the sky: to the left, over it and to the right. A slope has only what it leans to, and what leans from all of them is dark.
    for (int i = 0; i < 3; i++) {
      float to_ = float(i) - 1.0;
      vec3 g = textureLod(uGlow, WHOLE(vec2(p.x + (to_ * 0.3 + n.x * 0.1) / uWide, 0.62 + 0.18 * float(i & 1))), 0.0).rgb;
      green_ += g * g * smoothstep(0.1, 1.0, n.x * to_ * 0.95 + n.y * (0.75 - 0.3 * abs(to_)) + 0.12);
    }
    green_ = (green_ * 1.25 + vec3(0.02, 0.16, 0.09) * uOval.z * uOval.w * smoothstep(0.3, 1.0, n.y)) * lights * (1.0 - veil);
    // Strong lights do not make it brighter than they are themselves, and snow far off has less of their colour.
    green_ = mix(green_, vec3(dot(green_, vec3(0.33))), 0.5);
    green_ /= 1.0 + 2.0 * max(green_.g, green_.r);
    // New snow in winter gives back more of it where it is open to the sky, and the gullies stay dark.
    ink += stuff * (0.4 + 0.6 * snows) * green_ * (1.0 - 0.6 * deep_) * (1.6 + 0.9 * uYear.x * snows * smoothstep(0.35, 0.8, n.y));
  }
  // The waterfall leaves its valley over the edge and falls slowly, as what is far off does. In winter it is blue ice.
  float v = (h - ${f(FALLS.foot)}) / ${f(FALLS.top - FALLS.foot)}, x = X - ${f(FALLS.x)} - 0.0014 * sin(h * 90.0) - 0.0016 * (noise(vec2(h * 75.0, 3.0)) - 0.5), still_ = uLand.x, px = uPixel;
  vec3 water = vec3(0.9, 0.95, 1.0) * (amb * 1.1 + key * 0.5 + silver * 0.3 + (green_ * 1.4 + 0.1 * uNight * lights) + late_ * vec3(0.3, 0.2, 0.32));
  if (abs(x) < 0.035 && v > -0.6 && v < 1.03 && warm_ < 0.5) {
    float wide = (0.0008 + 0.001 * (1.0 - v)) * (1.0 + 1.6 * still_) * (0.6 + 0.8 * noise(vec2(h * 110.0, 9.0))), run = noise(vec2(x * 1500.0 + 40.0, h * 230.0 + (1.0 - still_) * steadily(150.0)));
    float sheet = (1.0 - smoothstep(wide * 0.5, wide * 1.3 + px, abs(x + 0.0007 * (run - 0.5)))) * smoothstep(-0.03, 0.02, v) * smoothstep(1.03, 0.98, v);
    ink = mix(ink, mix(water * (0.6 + 0.55 * run), water * vec3(0.66, 0.84, 0.95) * (0.5 + 0.5 * noise(vec2(x * 1900.0, h * 60.0))), still_), sheet * (0.45 + 0.5 * run));
    // Mist stands at its foot and drifts.
    float drift_ = noise(vec2(X * 130.0 - steadily(9.0), h * 170.0 - steadily(14.0)));
    ink = mix(ink, water * 0.8, (1.0 - still_) * 0.75 * exp(-x * x * 9000.0 / (1.0 + 1.5 * max(v, 0.0)) - max(v, 0.0) * 5.5 - max(-v, 0.0) * 6.0) * (0.35 + 0.9 * drift_));
  }
  // With the sun behind them their face is in the shade, coldest nearest to it, and the air before their foot is full of its light.
  vec2 to_ = (p - sun) * vec2(uWide, 1.0), of_ = (p - uLuna.xy) * vec2(uWide, 1.0);
  float r = length(to_), up2 = uAgainst * smoothstep(-2.5, 0.5, a) * (1.0 - veil), dim_ = up2 * exp(-abs(to_.x) * 1.5);
  vec3 warm = mix(uDusk, vec3(1.0, 0.72, 0.42), 0.6);
  ink *= mix(vec3(1.0), vec3(0.42, 0.52, 0.74), dim_);
  haze = mix(haze * (1.0 - 0.35 * dim_), warm, up2 * 0.75 * exp(-r * 6.0));
  // The air in front of them, thickest low down.
  float air_ = mix(0.06 + mix(0.42, 0.74, south_) * off_ + (0.4 * (1.0 - south_) + 0.2 * off_) * exp(-h * 30.0), 0.96, thick);
  // Their edge against the sky is lit from behind, nearest to the sun or the moon.
  float edge_ = on * (1.0 - min(1.0, textureLod(uPeaks, rock_ + vec2(0.0, (0.8 + uPixel * PEAK_FINE) * ${f(1 / ROWS)}), 0.0).a * 1.992));
  c = mix(c, mix(ink, haze + silver * 0.18 * south_, air_), on);
  c = mix(c, mix(warm, vec3(1.0, 0.94, 0.76), exp(-r * 3.0)) * 1.1, edge_ * up2 * min(1.0, 2.6 * exp(-r * 6.5)));
  return c + edge_ * silver * uShut.w * exp(-length(of_) * 6.0) * 0.8;
}
`;
