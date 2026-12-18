import { INKS, NOISE } from "./gl.js";

// The near side, drawn once onto a square and then only lit. A point's distance from the middle of
// the square is the sine of half its angle from the middle of the near side, so the edge has room.
export const REACH = 0.82;

// Latitude, longitude and radius in degrees.
const SEA_LIST = [
  [33, -16, 18], [28, 18, 11.5], [8, 31, 13], [17, 59, 8], [-5, 51, 10], [-14, 52, 6], [-15, 35, 6], [-21, -16, 11], [-24, -39, 7],
  [20, -58, 17], [2, -50, 14], [36, -55, 12], [57, -22, 5.5], [58, -4, 5.5], [57, 13, 5.5], [54, 29, 4.5], [53, -42, 7], [13, 4, 3.6],
  [-10, -23, 8], [7, -30, 9], [2, 0, 3], [11, -9, 4.4], [57, 81, 4], [-1, 87, 6], [13, 86, 6], [-19, -95, 8],
];
// Latitude, longitude, radius, and how far the bright rays reach in radians.
const CRATER_LIST = [
  [-43.3, -11.4, 1.5, 1.5], [9.6, -20.1, 1.7, 0.42], [8.1, -38, 0.8, 0.3], [23.7, -47.4, 0.9, 0.24], [16.1, 46.8, 0.6, 0.22],
  [-8.9, 61, 2.2, 0.2], [-32.5, 54.2, 1.2, 0.34], [51.6, -9.4, 1.8, 0], [-58.8, -14.1, 3.8, 0], [-9.3, -1.9, 2.6, 0],
  [-13.4, -2.8, 1.8, 0], [-25.1, 60.4, 3, 0], [-5.5, -68.3, 3, 0], [-44.3, -55.3, 3.7, 0], [-11.4, 26.4, 1.6, 0], [-18, 23.6, 1.5, 0],
  [14.5, -11.3, 1, 0], [29.7, -4, 1.3, 0], [-17.6, -40, 1.9, 0],
];
/** Places on the near side as points on a ball, with the radius as the fourth number. */
const spots = (rows: number[][]) => new Float32Array(rows.flatMap(([lat, lon, size]) => {
  const [a, b, r] = [lat!, lon!, size!].map((v) => (v * Math.PI) / 180) as [number, number, number];
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b), r];
}));
export const SEAS = spots(SEA_LIST);
export const CRATERS = { places: spots(CRATER_LIST), rays: new Float32Array(CRATER_LIST.map((c) => c[3]!)) };

// The ground is made in steps, each written to a sheet that the next ones read. How many times a loop
// runs is handed over as a uniform: Windows would otherwise write every turn of it out, for minutes.
const BALL = `
in vec2 vAt; out vec4 oGround;
vec3 ball() {
  vec2 q = (vAt * 2.0 - 1.0) * ${REACH};
  float s = min(0.999, dot(q, q));
  return vec3(q * 2.0 * sqrt(1.0 - s), 1.0 - 2.0 * s);
}
vec4 read(sampler2D sheet) { return texelFetch(sheet, ivec2(gl_FragCoord.xy), 0); }
vec4 hash4(vec3 p) {
  vec4 q = fract(p.xyzx * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
`;
const SLOPE = `
// A crater is steep inside, sharp at the rim and soft outside.
float slope(float r) { return r < 1.0 ? 1.5 * r * r * r * smoothstep(1.0, 0.94, r) : -0.75 * exp((1.0 - r) * 4.5) * smoothstep(1.0, 1.05, r); }
`;

/** One kind of unevenness. */
export const ROUGH = `${BALL}uniform vec2 uKind; uniform int uTimes;
float solid(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(hash4(i).x, hash4(i + vec3(1, 0, 0)).x, hash4(i + vec3(0, 1, 0)).x, hash4(i + vec3(1, 1, 0)).x);
  vec4 b = vec4(hash4(i + vec3(0, 0, 1)).x, hash4(i + vec3(1, 0, 1)).x, hash4(i + vec3(0, 1, 1)).x, hash4(i + vec3(1)).x);
  vec4 c = mix(a, b, f.z);
  return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
}
void main() {
  vec3 p = ball() * uKind.x + uKind.y;
  float s = 0.0, a = 0.5;
  for (int i = 0; i < uTimes; i++) { s += a * solid(p); p = p * 2.03 + 7.7; a *= 0.5; }
  oGround = vec4(s);
}`;

/** Where the seas are, and how deep the lava. */
export const SEA = `${BALL}uniform sampler2D uBend, uGrain; uniform vec4 uSeas[${SEA_LIST.length}]; uniform int uTimes;
void main() {
  vec3 p = ball();
  vec4 bent = read(uBend), grain = read(uGrain);
  vec3 w = normalize(p + (bent.xyz - 0.5) * 0.30);
  // The seas ran into each other while they were lava, so they add up before their shore is drawn.
  float lava = 0.0;
  for (int i = 0; i < uTimes; i++) {
    float d = acos(clamp(dot(w, uSeas[i].xyz), -1.0, 1.0)) / uSeas[i].w;
    lava += exp(-d * d * d * 1.1);
  }
  float shore = lava + (grain.x - 0.5) * 0.75 + (bent.w - 0.5) * 0.35;
  float sea = smoothstep(0.20, 0.56, shore);
  oGround = vec4(sea, lava * 0.5, 0.0, 1.0);
}`;

/** The small craters, six sizes of them: their slopes, and how fresh they are. */
export const PITS = `${BALL}${SLOPE}uniform sampler2D uSea; uniform ivec2 uTimes;
void main() {
  vec3 p = ball(), lean = vec3(0.0);
  float sea = read(uSea).x, fresh = 0.0, size = 5.0, deep = 0.9;
  for (int o = 0; o < uTimes.x; o++) {
    vec3 cell = floor(p * size);
    for (int n = 0; n < uTimes.y; n++) {
      vec3 c = cell + vec3(n % 3, (n / 3) % 3, n / 9) - 1.0;
      vec4 h = hash4(c + float(o) * 31.0);
      vec3 away = p - normalize(c + h.xyz);
      if (abs(length(c + h.xyz) - size) > 0.6) continue;
      float wide = (0.10 + 0.34 * h.w * h.w) / size, r = length(away) / wide;
      if (r > 2.2) continue;
      float here = deep * mix(0.5, 1.0, fract(h.w * 57.0)) * mix(1.0, o < 3 ? 0.06 : 0.30, sea);
      lean += away / max(1e-5, length(away)) * slope(r) * here;
      fresh += step(0.93, fract(h.w * 91.0)) * (1.0 - smoothstep(0.6, 2.0, r)) * 0.14;
    }
    size *= 1.9; deep *= 0.87;
  }
  oGround = vec4(lean * 0.30 + 0.5, fresh);
}`;

/** The craters that have names, and all of it put together: the slope of the ground in red, green and
 *  blue, and how bright it is in alpha. */
export const SOIL = `${NOISE}${BALL}${SLOPE}uniform sampler2D uBend, uGrain, uWave, uSea, uPits;
uniform vec4 uCraters[${CRATER_LIST.length}]; uniform float uRays[${CRATER_LIST.length}]; uniform int uTimes;
void main() {
  vec3 p = ball(), bend = read(uBend).xyz - 0.5, wave = read(uWave).xyz - 0.5;
  vec4 grain = read(uGrain), pits = read(uPits);
  float sea = read(uSea).x, lava = read(uSea).y * 2.0, fresh = pits.w;
  vec3 lean = (pits.xyz - 0.5) / 0.30;
  float dark = 0.0, rays = 0.0;
  for (int i = 0; i < uTimes; i++) {
    vec3 away = p - uCraters[i].xyz;
    float d = length(away), r = d / uCraters[i].w;
    lean = lean * smoothstep(0.75, 1.35, r) + away / max(1e-5, d) * slope(r) * 1.15;
    if (i == 7 || i == 12) dark = max(dark, (1.0 - smoothstep(0.55, 0.95, r)) * (0.8 + 0.4 * grain.z));
    if (uRays[i] > 0.0 && d < uRays[i]) {
      vec3 side = normalize(cross(uCraters[i].xyz, vec3(0.0, 1.0, 0.01)));
      float turn = atan(dot(away, cross(uCraters[i].xyz, side)), dot(away, side));
      vec2 round_ = vec2(cos(turn), sin(turn));
      float k = float(i) * 5.0;
      // Rays are long, soft and patchy streaks of thrown-out dust that begin at the rim.
      float beam = smoothstep(0.25, 0.95, noise(round_ * 2.2 + k + bend.xy * 2.6) * 0.75 + noise(round_ * 4.5 + k + bend.yz * 3.2) * 0.35);
      float broken = smoothstep(0.2, 0.8, noise(vec2(turn * 4.0, d * 3.0) + k) * 0.7 + bend.z * 0.6) * (0.5 + 0.8 * grain.w);
      float fade = pow(1.0 - d / uRays[i], 1.4) * smoothstep(1.0, 2.6, r);
      rays = max(rays, beam * broken * fade * 0.95 + exp(-r * 1.1) * 0.6);
    }
  }
  float fine = grain.y - 0.5, broad = grain.z - 0.5;
  lean += wave * mix(1.1, 0.35, sea);
  lean -= p * dot(lean, p);
  float land = 0.74 + 0.22 * fine + 0.22 * broad;
  float basalt = 0.52 - 0.09 * smoothstep(0.4, 1.1, lava) + 0.16 * fine + 0.34 * broad;
  float bright = mix(land, basalt, sea * 0.94);
  bright = mix(bright, 0.38 + 0.06 * fine, dark);
  bright += (rays * 0.3 + fresh * 0.5 * mix(1.0, 0.45, sea)) * (1.0 - dark);
  oGround = vec4(clamp(lean * 0.30 + 0.5, 0.0, 1.0), clamp(bright, 0.0, 1.0));
}`;

/** The moon in its light. x is right, y is up and z is toward us. */
export const MOON = `${INKS}${NOISE}
in vec2 vAt; out vec4 oColour;
uniform sampler2D uGround;
uniform mat3 uTurn;       // from what we see to the moon's own north, east and middle
uniform vec3 uSun;        // the way to the sun
uniform float uSize, uTime, uPixel, uLit, uWide;
uniform vec4 uGrid;       // a year of moons: columns and rows, and the space left free at the left and top. 0 for one moon
uniform vec2 uMark;       // the picked cell
uniform sampler2D uYear;  // for each cell: the way to the sun, and how much is lit
vec4 moon(vec2 p, float px, vec3 uSun, float uLit, float reach);
void main() {
  if (uGrid.x < 0.5) { oColour = moon((vAt * 2.0 - 1.0) / uSize, uPixel * 2.0 / uSize, uSun, uLit, uSize); return; }
  vec2 free = uGrid.zw, at = (vec2(vAt.x, 1.0 - vAt.y) - free) / (1.0 - free) * uGrid.xy;
  oColour = vec4(0.0);
  if (min(at.x, at.y) < 0.0) return;
  ivec2 cell = ivec2(min(at, uGrid.xy - 0.01));
  vec4 day = texelFetch(uYear, cell, 0);
  vec2 q = fract(at) * 2.0 - 1.0;
  q.y = -q.y;
  float tall = (1.0 - free.y) / uGrid.y, px = uPixel / tall * 2.0;
  q.x *= uWide * (1.0 - free.x) / uGrid.x / tall;
  float picked = 1.0 - step(0.5, length(vec2(cell) - uMark));
  if (day.w >= 0.0) oColour = moon(q / 0.80, px / 0.80, day.xyz, day.w, 0.80);
  float ring = (1.0 - smoothstep(px * 0.8, px * 1.8, abs(length(q) - 0.93))) * picked;
  oColour = mix(oColour, vec4(uInk, 1.0), ring);
}
vec4 moon(vec2 p, float px, vec3 uSun, float uLit, float reach) {
  float r = length(p);
  float disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, r);
  vec3 c = vec3(0.0);
  if (r < 1.0 + px) {
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
    if (r > 1.0) n = vec3(p / r, 0.0);
    vec3 m = uTurn * n;
    vec2 at = m.xy / sqrt(2.0 * max(0.05, 1.0 + m.z)) / ${REACH} * 0.5 + 0.5;
    vec4 g = texture(uGround, at);
    vec3 lean = ((g.xyz - 0.5) / 0.30) * uTurn;   // and back again
    float flat_ = dot(n, uSun);
    // Low light shows every edge, high light hides them.
    vec3 bumpy = normalize(n - lean * mix(0.42, 0.14, smoothstep(0.0, 0.7, flat_)) * smoothstep(0.0, 0.30, n.z + 0.10 * (1.0 - uLit)));
    float sun = dot(bumpy, uSun);
    float day = smoothstep(-0.05, 0.07, flat_);
    // Dust throws light back the way it came, so a full moon is as bright at its edge as in the middle.
    float up = max(0.0, sun), see = max(0.06, n.z);
    float light = mix(up * 1.15, 1.62 * up / (up + see), 0.62) * day;
    vec3 ground = mix(vec3(0.82, 0.83, 0.88), vec3(1.0, 0.965, 0.90), smoothstep(0.22, 0.75, g.a)) * pow(g.a, 1.18);
    c = ground * light * 1.28;
    c = c / (1.0 + max(0.0, max(c.r, c.g) - 0.75) * 0.55);
    // Around new moon the Earth lights the rest.
    float shine = smoothstep(0.42, 0.0, uLit) * (1.0 - smoothstep(-0.12, 0.10, flat_));
    c += ground * mix(vec3(0.62, 0.68, 0.80), uNight, 0.25) * (0.022 + 0.12 * shine * shine) * (0.55 + 0.45 * n.z);
    // On a light page the night side is the dark thing, and the lit edge needs a line to end at.
    if (uDark < 0.5) c = mix(c + uNight * 0.16 * (1.0 - day), c * 0.62, day * smoothstep(0.90, 1.0, r));
  }
  // Light in the air around it, strongest off the lit edge.
  float out_ = max(0.0, r - 1.0);
  vec2 way = normalize(uSun.xy + 1e-5);
  float side = mix(1.0, smoothstep(-0.25, 1.0, dot(p / max(r, 1e-4), way)), smoothstep(0.99, 0.35, uLit));
  float air = (exp(-out_ * 13.0) * 0.20 + exp(-out_ * 3.6) * 0.13) * side * (0.25 + 0.75 * uLit);
  air *= 1.0 - smoothstep(0.80, 1.0, r * reach);
  air *= air / (air + 0.012);
  vec3 halo = mix(uDay, vec3(0.86, 0.90, 1.0), 0.6) * air * uDark * (1.0 - disc);
  halo += (hash(vAt * 771.0) - 0.5) / 255.0 * uDark * step(0.004, air) * (1.0 - disc);
  return vec4(max(vec3(0.0), clamp(c, 0.0, 1.0) * disc + halo), disc);
}`;
