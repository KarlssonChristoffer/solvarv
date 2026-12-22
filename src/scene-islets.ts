import { COUNTS, PINE_FRAME, YOUNG_FRAME } from "./trees.js";

/** The islets out on the lake to the south: low bare granite that the ice has worn round, as in the outer
 *  archipelago of Stockholm. They stand at many distances, so that the open lake gets depth: the near ones are large
 *  and one sees the cracks and the lichen in the rock, the far ones small and pale in the haze. Due south there are
 *  none, so the glitter under the midday sun lies open, and none is higher over the horizon than the far hills, so
 *  that they never hide the sun.
 *
 *  They are a program and a picture of their own, which the lake's picture lays between the water and the near point. */

/** One islet. `turn` is the way to its middle, 0 to 1 round from north through east. `deep` is how far under the
 *  horizon its waterline is, which is how near it stands: 1.7 metres are as long there as `deep` is. `half` is how far
 *  it reaches to each side and `tall` how high it is over its waterline, all in picture heights. `seed` gives it a
 *  shape of its own, and `skew`, -1 to 1, is the side its top is nearer to, where it falls off steeply. `haze` is how
 *  much of it is lost in the air on a clear day. */
export interface Islet { turn: number; deep: number; half: number; tall: number; seed: number; skew: number; haze: number }
/** From the farthest to the nearest, as each is drawn over those behind it. */
export const ISLETS: Islet[] = [
  { turn: 0.4395, deep: 0.0024, half: 0.042, tall: 0.0088, seed: 1.7, skew: 0.5, haze: 0.66 },
  { turn: 0.5905, deep: 0.0026, half: 0.034, tall: 0.0072, seed: 4.3, skew: -0.6, haze: 0.66 },
  { turn: 0.5395, deep: 0.0032, half: 0.05, tall: 0.0102, seed: 8.9, skew: -0.3, haze: 0.6 },
  { turn: 0.6475, deep: 0.0036, half: 0.055, tall: 0.0092, seed: 12.1, skew: 0.7, haze: 0.57 },
  { turn: 0.4585, deep: 0.0058, half: 0.066, tall: 0.0138, seed: 15.4, skew: -0.55, haze: 0.42 },
  { turn: 0.6135, deep: 0.0085, half: 0.088, tall: 0.0205, seed: 21.2, skew: 0.35, haze: 0.3 },
  { turn: 0.4275, deep: 0.0145, half: 0.128, tall: 0.0276, seed: 27.8, skew: 0.6, haze: 0.17 },
  { turn: 0.6335, deep: 0.0175, half: 0.034, tall: 0.0075, seed: 33.5, skew: -0.4, haze: 0.13 },
  { turn: 0.4595, deep: 0.0215, half: 0.036, tall: 0.0068, seed: 38.6, skew: 0.8, haze: 0.1 },
  { turn: 0.5655, deep: 0.0295, half: 0.198, tall: 0.0438, seed: 44.9, skew: -0.5, haze: 0.05 },
  { turn: 0.6035, deep: 0.0325, half: 0.03, tall: 0.0066, seed: 51.3, skew: 0.3, haze: 0.04 },
];
/** Of the painted trees the old pines are the first, and these the young ones. */
const YOUNG = COUNTS[0]! + COUNTS[1]! + COUNTS[2]!;
/** The pines on the larger ones: which islet, where on it from -1 to 1, how tall, how far the wind has bent it to the
 *  east, which is to the left here, and which of the painted pines it is. */
export const BENT_PINES = [
  { on: 6, at: 0.3, tall: 0.045, bent: 0.2, which: YOUNG + 1 },
  { on: 6, at: -0.02, tall: 0.026, bent: 0.34, which: YOUNG },
  { on: 9, at: -0.44, tall: 0.064, bent: 0.26, which: 3 },
  { on: 9, at: -0.13, tall: 0.035, bent: 0.4, which: YOUNG },
  { on: 9, at: 0.36, tall: 0.05, bent: 0.3, which: YOUNG + 1 },
  { on: 5, at: 0.1, tall: 0.025, bent: 0.25, which: YOUNG },
];
/** The seabirds that rest there in summer: which islet, where on it, and if it is a gull, 0, or a cormorant, 1. */
export const RESTING = [
  { on: 9, at: 0.1, kind: 0 }, { on: 9, at: 0.21, kind: 0 }, { on: 9, at: -0.66, kind: 0 }, { on: 9, at: 0.62, kind: 1 },
  { on: 8, at: 0.1, kind: 1 }, { on: 8, at: 0.4, kind: 1 }, { on: 10, at: 0, kind: 0 }, { on: 6, at: -0.55, kind: 0 }, { on: 7, at: -0.1, kind: 1 },
];
/** How far from their middle, and round what way, there is an islet: 0 to 1 round. */
export const ISLES_AT = 0.5355, ISLES_REACH = 0.13;

const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
const table = (name: string, rows: number[][]) => `const vec4 ${name}[${rows.length}] = vec4[${rows.length}](${rows.map((r) => `vec4(${r.map(f).join(", ")})`).join(", ")});\n`;
const frame = (o: { wide: number; low: number; high: number }) => `vec3(${f(o.wide)}, ${f(o.low)}, ${f(o.high)})`;

export const ISLES = `precision highp sampler2DArray;
uniform sampler2DArray uTrees;
${table("ISLET", ISLETS.map((o) => [o.turn, o.deep, o.half, o.tall]))}${table("KIND", ISLETS.map((o) => [o.seed, o.skew, o.haze, 0]))}${table("BENT", BENT_PINES.map((o) => [o.on, o.at, o.tall, o.bent + o.which]))}${table("REST", RESTING.map((o) => [o.on, o.at, o.kind, 0]))}
// An islet is three humps of rock, one behind the other. How high the n-th of them is, u across it from -1 to 1, as
// a part of the islet's height: never more than 1. The ice came over them from one side, where they rise slowly, and
// broke the rock off on the other, where they fall steeply.
float hump(float u, float n, vec4 kind) {
  float g = fract(kind.x * 0.618 + n * 0.37), side = kind.y < 0.0 ? -1.0 : 1.0;
  float r = n < 0.5 ? 0.66 + 0.24 * g : 0.36 + 0.26 * g;
  float c = (n < 0.5 ? kind.y : n < 1.5 ? -side : side * (0.4 + 0.6 * g)) * (1.0 - r), x = (u - c) / r;
  if (abs(x) >= 1.0) return 0.0;
  float lee = step(0.0, x * side), tall = n < 0.5 ? 1.0 : 0.3 + 0.34 * fract(g * 7.0);
  float worn = 1.0 - 0.13 * one(u * 4.0 + kind.x * 7.0) - 0.05 * one(u * 13.0 + kind.x * 3.0);
  return tall * worn * pow(1.0 - pow(abs(x), mix(1.7 + 0.6 * g, 3.2, lee)), mix(0.86, 0.5, lee));
}
vec4 isles(vec2 at) {
  vec4 c = vec4(0.0);
  float t = turnAt(at.x), px = uPixel, glass = (1.0 - uLand.x) * mix(0.9, 0.3, smoothstep(0.02, 0.5, uFall.z)) * (1.0 - 0.5 * uFall.x);
  // Where the light comes from: the sun, and by night the moon. The way to it is across, up and toward the eye.
  float byMoon = uLuna.z * (1.0 - day), e_ = radians(max(a, 0.0)), z_ = (sun.x - at.x) * uWide / ROUND * TAU;
  vec3 toSun = vec3(sin(z_) * cos(e_), sin(e_), -cos(z_) * cos(e_));
  float em = radians(max((uLuna.y - SHORE) / (uCeil - SHORE) * uTop, 0.0)), zm = (uLuna.x - at.x) * uWide / ROUND * TAU;
  vec3 toMoon = vec3(sin(zm) * cos(em), sin(em), -cos(zm) * cos(em)), silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * byMoon * (1.0 - 0.8 * veil);
  float lowSun = smoothstep(-1.5, 0.5, a) * (1.0 - smoothstep(9.0, 26.0, a)) * (1.0 - hidden) * (1.0 - 0.85 * veil);
  float wet = clamp(max(max(uFall.x, uFall.y * 0.8), uKind.w), 0.0, 1.0), thick = 0.5 * wet + 0.12 * veil;
  // The air in front of them takes its colour from the sky low down behind them.
  vec3 haze = mix(mix(low, top, 0.25), textureLod(uSky, vec2(at.x, SHORE + 0.03), 3.0).rgb, 0.65);
  vec3 shade = mix(white, top * 1.15, 0.55);
  // Light on an edge that stands against the lamp, most of it right under the lamp.
  vec3 edged = mix(uDusk * vec3(1.15, 0.8, 0.55), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a)) * lowSun * (0.15 + 0.95 * exp(-abs(z_) * 2.6)) + silver * (0.12 + 0.4 * exp(-abs(zm) * 2.2));
  for (int i = 0; i < ${ISLETS.length}; i++) {
    vec4 o = ISLET[i], kind = KIND[i];
    float deep = o.y * (1.0 + uHead.y * HEAD_UP), X = (fract(t - o.x + 0.5) - 0.5) * ROUND + asideOf(o.y), v = at.y - SHORE + deep;
    float reach = o.w * 2.7;
    if (abs(X) > o.z * 1.08 + 0.01 || v > reach || v < -reach) continue;
    // Under its waterline is its mirror image, which the ripples break: only still, open water has one.
    float under_ = step(v, 0.0), down = max(-v, 0.0), show = 1.0;
    if (v < 0.0) {
      float ripple_ = noise(vec2(X * 14.0 + kind.x, down * 330.0 - steadily(60.0))) - 0.5, rough = 0.5 + 1.8 * uFall.z;
      X += ripple_ * rough * 0.026 * smoothstep(0.0, 0.02, down);
      v = down * 0.94 + ripple_ * rough * 0.012 * smoothstep(0.0, 0.04, down);
      show = glass * (0.8 - 0.4 * smoothstep(0.0, 0.6 * reach, down)) * (0.72 + 0.56 * noise(vec2(X * 5.0, down * 260.0 - steadily(30.0))));
      // The rock shades what lies at its foot, so it stands on the ice and not over it.
      lay(c, vec3(0.02, 0.03, 0.05), 0.4 * exp(-down / (0.1 * o.w)) * (1.0 - smoothstep(0.75, 1.0, abs(X) / o.z)));
      if (show < 0.02) continue;
    }
    float metre = o.y / 1.7, u = X / o.z, near = smoothstep(0.004, 0.02, o.y), air_ = clamp(kind.z + thick * (1.2 - 0.85 * near), 0.0, 0.97);
    for (int n = 0; n < 3; n++) {
      // The pines have their roots in the cracks between the humps, behind the nearest one.
      if (n == 2) for (int j = 0; j < ${BENT_PINES.length}; j++) {
        vec4 b = BENT[j];
        if (int(b.x) != i) continue;
        float tall = b.z * uLand.y * (1.0 - uLand.w) + 1e-4, s = (v - (hump(b.y, 0.0, kind) - 0.03) * o.w) / tall;
        if (s < 0.0 || s > 1.1) continue;
        float which = floor(b.w), bent_ = b.w - which + 0.05 * uFall.z * (1.0 + 0.4 * sin(inTime(1.7) + b.y * 9.0));
        // The wind from the open water has bent it, more the higher up, and its crown grows out to the lee.
        float off = (X - b.y * o.z) / tall + bent_ * s * s;
        // The lower stem of the painted old ones is long and bare. Out here they are short, so little of it is there.
        bool young_ = which >= ${f(YOUNG)};
        float foot_ = young_ ? 0.02 : 0.45, part = 1.0 - foot_;
        vec3 fr = young_ ? ${frame(YOUNG_FRAME)} : ${frame(PINE_FRAME)};
        vec2 q = vec2(off * part * 0.86, foot_ + part * s), g = vec2(0.5 + 0.5 * q.x / fr.x, (q.y - fr.y) / fr.z);
        float stem = under((abs(off) - 0.024 * (1.0 - 0.7 * s)) * tall) * (1.0 - smoothstep(0.5, 0.75, s));
        lay(c, mix(lit(vec3(0.34, 0.24, 0.18), 0.25), haze, air_), stem * show);
        if (min(g.x, g.y) < 0.0 || max(g.x, g.y) > 1.0) continue;
        float lod = max(0.0, log2(px / tall * part * float(textureSize(uTrees, 0).x) / sqrt(2.0 * fr.x * fr.z)) - 0.8);
        vec4 A = textureLod(uTrees, vec3(g, 2.0 * which), lod), B = textureLod(uTrees, vec3(g, 2.0 * which + 1.0), lod);
        float l = A.b / max(A.a, 0.01);
        vec3 ink = lit(mix(vec3(0.03, 0.065, 0.045), vec3(0.17, 0.24, 0.11), l), 0.12 + 0.5 * l * max(toSun.y, 0.25 * lowSun)) + silver * 0.05 * l;
        // The low sun shines through where the crown is thin.
        ink += edged * 0.5 * (1.0 - smoothstep(0.25, 0.9, A.a)) * vec3(1.0, 0.8, 0.45);
        lay(c, mix(lit(vec3(0.36, 0.22, 0.15), 0.2), haze, air_), A.g * show);
        lay(c, mix(ink, haze, air_), min(1.0, A.a * 1.5) * show);
        lay(c, mix(mix(shade, white, 0.4 * day), haze, air_), B.g * uYear.x * show);
      }
      // Only an edge with nothing of the islet behind it stands against the sky.
      float alone_ = (1.0 - 0.85 * c.a) * (1.0 - 0.8 * under_), h = hump(u, float(n), kind) * o.w;
      if (h < 1e-4 || v > h + 2.0 * px) continue;
      // x is where on the hump this is, by its slope, and k how far up it: the rock is round, so high up it lies level
      // and leans away, and what is on it is drawn together there.
      float k = clamp(v / h, 0.0, 1.0), slope = (hump(u + 0.03, float(n), kind) - hump(u - 0.03, float(n), kind)) * o.w / (0.06 * o.z), away = 1.0 - sqrt(max(0.0, 1.0 - k * k));
      vec2 m = vec2(X, v + 1.6 * h * away) / metre + kind.x * 5.0 + float(n) * 11.0;
      float grain = noise(m * 0.55), rough = noise(m * vec2(1.7, 2.6));
      vec3 N = normalize(vec3(-slope * 1.3 + (rough - 0.5) * 0.5, 0.12 + 1.1 * k * k + (grain - 0.5) * 0.35, 1.05 * (1.0 - k) + 0.12));
      // Grey granite with a little red in it, darker where water runs down it.
      vec3 stone = mix(vec3(0.43, 0.405, 0.39), vec3(0.55, 0.44, 0.38), smoothstep(0.35, 0.7, grain)) * (0.78 + 0.44 * rough);
      if (near > 0.0) {
        // Cracks: long ones that lie as the rock does, and a few across them, never thinner than can be seen.
        float w = 0.9 * px / metre, c1 = noise(vec2(m.x * 0.16 + m.y * 0.10, m.y * 0.95 - m.x * 0.12)), c2 = noise(vec2(m.x * 0.21 + m.y * 0.16, m.y * 0.13 + 9.0));
        float open_ = smoothstep(0.35, 0.65, noise(m * 0.23 + 40.0)), crack = max((1.0 - smoothstep(0.0, 0.02 + 0.45 * w, abs(c1 - 0.5))) * open_, (1.0 - smoothstep(0.0, 0.015 + 0.3 * w, abs(c2 - 0.42))) * (1.0 - open_));
        // Lichen lies on it in patches, grey green and here and there yellow, and heather and grass grow where soil has gathered.
        stone = mix(stone, mix(vec3(0.44, 0.47, 0.36), vec3(0.60, 0.42, 0.13), smoothstep(0.66, 0.74, noise(m * 0.8 + 31.0))), 0.6 * near * smoothstep(0.52, 0.66, noise(m * vec2(1.1, 1.6) + 17.0)) * smoothstep(0.3, 0.55, k));
        stone *= 1.0 - 0.55 * near * crack;
        float grown_ = near * smoothstep(0.5, 0.62, noise(vec2(m.x * 0.33, m.y * 0.6) + 5.0)) * smoothstep(0.5, 0.75, k) * step(0.02, o.w) * uLand.y;
        stone = mix(stone, mix(mix(vec3(0.17, 0.22, 0.09), vec3(0.36, 0.17, 0.12), uYear.y), vec3(0.3, 0.25, 0.16), uYear.z) * (0.7 + 0.6 * rough), 0.85 * grown_);
      }
      // A dark band along the water, where it is always wet.
      stone *= mix(0.42, 1.0, smoothstep(0.12, 0.42, v / metre + 0.25 * (rough - 0.5) + 0.12 * (1.0 - near)));
      // Snow lies where the rock is level, and the wind keeps the steep sides bare.
      float snowy = uYear.x * smoothstep(0.42, 0.62, N.y + 0.5 * (grain - 0.5) + 0.1);
      float sunny = max(dot(N, toSun), 0.0) * (1.0 - 0.75 * veil), moonlit = max(dot(N, toMoon), 0.0);
      vec3 ink = lit(stone, 0.0) * (0.62 + 0.5 * k) * (1.0 - 0.5 * lowSun * smoothstep(1.6, 0.4, abs(z_))) + stone * (key * sunny * 1.15 + silver * (0.05 + 0.55 * moonlit));
      ink = mix(ink, mix(shade * (0.75 + 0.25 * k), white, clamp(1.5 * sunny, 0.0, 1.0)) + silver * 0.3 * moonlit, snowy);
      // Against a low sun, or the moon, the rock is dark and its edge has light on it.
      ink += edged * exp(-max(h - v, 0.0) / (1.3 * px + 0.0004)) * (0.35 + 0.65 * smoothstep(0.2, 0.6, rough)) * alone_;
      // What the water shows of it is darker: it mirrors the side that leans over the water.
      ink *= 1.0 - 0.35 * under_;
      lay(c, mix(ink, haze, clamp(air_ + 0.12 * (1.0 - k) * kind.z, 0.0, 1.0)), (1.0 - smoothstep(-0.8 * px, 0.8 * px, v - h)) * show);
    }
    // Ice and blown snow lie up against the foot of it in winter, and in open water there is a thin line of light.
    float foot = max(hump(u, 0.0, kind), max(hump(u, 1.0, kind), hump(u, 2.0, kind)));
    float drift = (0.05 + 0.13 * one(u * 9.0 + kind.x)) * min(o.w, 0.02);
    if (foot > 0.0) lay(c, mix(mix(shade, white, 0.35 + 0.3 * day), haze, air_), uLand.x * (1.0 - under_) * (0.35 + 0.65 * uYear.x) * (1.0 - smoothstep(-px, px, v - drift)));
    if (foot > 0.0) lay(c, mix(low, top, 0.3) * 1.1, (1.0 - uLand.x) * (0.32 + 0.5 * uFall.z) * exp(-pow(v / (0.9 * px + 0.0003), 2.0)) * smoothstep(0.1, 0.9, one(X / metre * 0.35 + kind.x)));
    // Gulls and cormorants rest here in summer. Not all of them are here every day.
    if (uWarm > 0.0 && uYear.x < 0.1) for (int j = 0; j < ${RESTING.length}; j++) {
      vec4 r = REST[j];
      float own = hash(vec2(float(j) + 3.0, 5.0)), here = smoothstep(0.0, 0.3, uWarm) * step(0.3, hash(vec2(float(j), uSeed)));
      if (int(r.x) != i || here < 0.01) continue;
      // In metres from its feet, and turned the way it looks.
      float top_ = max(hump(r.y, 0.0, kind), max(hump(r.y, 1.0, kind), hump(r.y, 2.0, kind))), way = own < 0.5 ? -1.0 : 1.0, ep = 0.9 * px / metre;
      vec2 q = vec2((X - r.y * o.z) * way, v - top_ * o.w) / metre;
      if (abs(q.x) > 0.7 || q.y > 1.1 || q.y < -0.1) continue;
      // Now and then it turns its head.
      float look = step(0.7, hash(vec2(floor(uTime / 4.0), float(j)))) * -0.14;
      if (r.z < 0.5) {
        float body = length((q - vec2(-0.02, 0.25)) * mat2(0.97, -0.22, 0.22, 0.97) * vec2(1.0, 2.0)) - 0.29, head = length(q - vec2(0.21 + look, 0.41)) - 0.095;
        // White, with a grey back and black tips to its wings.
        vec3 ink = mix(vec3(0.92), mix(vec3(0.5, 0.54, 0.58), vec3(0.06), step(q.x, -0.21)), step(q.x + 0.35 * q.y, 0.17) * step(0.235, q.y));
        lay(c, mix(lit(ink * 0.95, 0.35 + 0.35 * toSun.y), haze, air_), here * show * (1.0 - smoothstep(-ep, ep, min(min(body, head), max(abs(q.x) - 0.02, abs(q.y - 0.1) - 0.1)))));
      } else {
        // A cormorant sits upright, on a long neck.
        float body = length((q - vec2(0.0, 0.34)) * mat2(0.9, 0.42, -0.42, 0.9) * vec2(1.0, 0.45)) - 0.13, neck = max(abs(q.x - 0.13 - 0.05 * sin(q.y * 9.0)) - 0.04, abs(q.y - 0.68) - 0.16), head = length((q - vec2(0.2 + look, 0.84)) * vec2(0.55, 1.0)) - 0.055;
        lay(c, mix(lit(vec3(0.05, 0.055, 0.06), 0.2), haze, air_), here * show * (1.0 - smoothstep(-ep, ep, min(min(body, neck), head))));
      }
    }
  }
  return c;
}
`;
