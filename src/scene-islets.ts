import { PINE_FRAME } from "./trees.js";

/** The islets in the lake to the south: a few low ones of bare granite that the ice has worn round, with a pine or two
 *  on the larger. All of them stand nearer than the far shore, at different distances, so that the lake gets depth.
 *  Due south there are none, so the glitter under the midday sun lies open, and their rock is lower than the far hills,
 *  so that it never hides the sun.
 *
 *  They are a program and a picture of their own, which the lake's picture lays between the water and the near point.
 *  Whatever can be worked out once is worked out here and written into the program as numbers, so it is quick to build. */

/** One islet. `turn` is the way to its middle, 0 to 1 round from north through east. `deep` is how far under the
 *  horizon its waterline is, which is how near it stands: 1.7 metres are as long there as `deep` is. `half` is how far
 *  it reaches to each side and `tall` how high it is over its waterline, all in picture heights. `seed` gives it a
 *  shape of its own, and `side`, -1 or 1, is the side where it falls off steeply. `haze` is how much of it is lost in
 *  the air on a clear day. */
export interface Islet { turn: number; deep: number; half: number; tall: number; seed: number; side: number; haze: number }
/** Where they stand and how large they are: these numbers are all there is to move. From the farthest to the nearest, as
 *  each is drawn over those behind it. The far shore's waterline is at most 0.029 deep, so theirs are at least 0.034. */
export const ISLETS: Islet[] = [
  { turn: 0.4595, deep: 0.0345, half: 0.05, tall: 0.0165, seed: 15.4, side: 1, haze: 0.28 },
  { turn: 0.5445, deep: 0.036, half: 0.034, tall: 0.0088, seed: 8.9, side: -1, haze: 0.24 },
  { turn: 0.6125, deep: 0.041, half: 0.066, tall: 0.0225, seed: 21.2, side: 1, haze: 0.23 },
  { turn: 0.4485, deep: 0.0475, half: 0.021, tall: 0.0062, seed: 27.8, side: -1, haze: 0.05 },
  { turn: 0.5745, deep: 0.0515, half: 0.128, tall: 0.0425, seed: 44.9, side: -1, haze: 0.02 },
  { turn: 0.6005, deep: 0.0605, half: 0.022, tall: 0.0068, seed: 51.3, side: 1, haze: 0.01 },
];
/** The pines on the larger ones: which islet, where on it from -1 to 1, how tall, how far the wind has bent it to the east,
 *  which is to the left here, which of the painted old pines it is and if it is turned round, how much of that one's
 *  long bare stem is left out, and how narrow its crown is. */
export const BENT_PINES = [
  { on: 4, at: -0.47, tall: 0.076, bent: 0.2, which: 4, turned: 1, from: 0.5, slim: 0.62 },
  { on: 4, at: -0.03, tall: 0.04, bent: 0.34, which: 0, turned: 1, from: 0.55, slim: 0.55 },
  { on: 4, at: 0.5, tall: 0.05, bent: 0.3, which: 3, turned: -1, from: 0.54, slim: 0.58 },
  { on: 2, at: 0.05, tall: 0.05, bent: 0.24, which: 2, turned: 1, from: 0.52, slim: 0.66 },
  { on: 0, at: 0.2, tall: 0.03, bent: 0.3, which: 5, turned: 1, from: 0.6, slim: 0.6 },
];
/** The gulls that rest there in summer: which islet, and where on it. */
export const RESTING = [{ on: 4, at: 0.06 }, { on: 4, at: 0.3 }, { on: 4, at: -0.72 }, { on: 5, at: 0 }, { on: 1, at: 0.15 }];
/** Round what way they stand, and how far to each side, 0 to 1 round. */
export const ISLES_AT = 0.5345, ISLES_REACH = 0.094;

const fract = (v: number) => v - Math.floor(v);
type Hump = [middle: number, reach: number, tall: number, side: number];
/** An islet is three humps of rock, one in front of the other: where the middle of each is and how far it reaches, across the
 *  islet from -1 to 1, how high it is as a part of the islet, and the side it is steep on. */
export const HUMPS: Hump[][] = ISLETS.map(({ seed, side }) => [0, 1, 2].map((n) => {
  const g = fract(seed * 0.618 + n * 0.37), h = fract(seed * 0.277 + n * 0.61), reach = n ? 0.34 + 0.26 * g : 0.68 + 0.22 * g;
  return [(n === 0 ? 0.6 * side : n === 1 ? -side : side * (0.5 + 0.5 * h)) * (1 - reach), reach, n ? 0.3 + 0.36 * h : 1, h < 0.3 ? -side : side];
}));
const step = (from: number, to: number, v: number) => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };
/** How high a hump is at a place, as `hump` in the program has it. */
export function humpAt(u: number, [middle, reach, tall, side]: Hump): number {
  const x = (u - middle) / reach;
  if (Math.abs(x) >= 1) return 0;
  const lee = x * side >= 0;
  return tall * (0.92 - 0.05 * Math.sin(u * 11 + middle * 40) - 0.03 * Math.sin(u * 27 + reach * 60)) * (1 - (lee ? 0.2 * step(0.28, 0.48, Math.abs(x)) + 0.24 * step(0.58, 0.78, Math.abs(x)) : 0)) * (1 - Math.abs(x) ** (lee ? 3 : 1.9)) ** (lee ? 0.5 : 0.68);
}
/** How high the rock is there, in picture heights. */
export const rockAt = (on: number, u: number) => Math.max(...HUMPS[on]!.map((h) => humpAt(u, h))) * ISLETS[on]!.tall;

const f = (v: number) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : `${s}.0`; };
// The build tidies what stands between back quotes in this file, so there are none inside others here.
const table = (name: string, rows: number[][]) => "const vec4 " + name + "[" + rows.length + "] = vec4[" + rows.length + "](" + rows.map((r) => "vec4(" + r.map(f).join(", ") + ")").join(", ") + ");\n";
const TABLES = table("ISLET", ISLETS.map((o) => [o.turn, o.deep, o.half, o.tall])) + table("HUMP", HUMPS.flat()) +
  // Where a tree's foot is: across from the islet's middle, and up from its waterline, a little way down behind the rock.
  table("BENT", BENT_PINES.map((o) => [o.on, o.at * ISLETS[o.on]!.half, 0.93 * Math.max(...HUMPS[o.on]!.slice(0, 2).map((h) => humpAt(o.at, h))) * ISLETS[o.on]!.tall, o.tall])) +
  table("CROWN", BENT_PINES.map((o) => [o.bent, 2 * o.which, o.turned * o.slim, o.from])) +
  table("REST", RESTING.map((o) => [o.on, o.at * ISLETS[o.on]!.half, rockAt(o.on, o.at), 0]));

export const ISLES = `precision highp sampler2DArray;
uniform sampler2DArray uTrees;
${TABLES}const float HAZE[${ISLETS.length}] = float[${ISLETS.length}](${ISLETS.map((o) => f(o.haze)).join(", ")});
// How high a hump of rock is at u across its islet, as a part of the islet's height: never more than 1. The ice came over
// it from one side, where it rises slowly, and broke the rock off on the other, where it falls steeply
// and in steps.
float hump(float u, vec4 m) {
  float x = (u - m.x) / m.y, lee = step(0.0, x * m.w);
  if (abs(x) >= 1.0) return 0.0;
  return m.z * (0.92 - 0.05 * sin(u * 11.0 + m.x * 40.0) - 0.03 * sin(u * 27.0 + m.y * 60.0)) * (1.0 - lee * (0.2 * smoothstep(0.28, 0.48, abs(x)) + 0.24 * smoothstep(0.58, 0.78, abs(x)))) * pow(1.0 - pow(abs(x), mix(1.9, 3.0, lee)), mix(0.68, 0.5, lee));
}
vec4 isles(vec2 at) {
  vec4 c = vec4(0.0);
  float t = turnAt(at.x), px = uPixel, still_ = (1.0 - uLand.x) * (1.0 - uLand.x) * mix(0.9, 0.62, smoothstep(0.02, 0.6, uFall.z)) * (1.0 - 0.25 * uFall.x);
  // The light comes from the sun, or by night from the moon. The way to it is across, up and toward the eye.
  bool bySun = a > -4.0;
  vec2 lamp = bySun ? sun : uLuna.xy;
  float up_ = radians(max(degreesAt(lamp.y), 0.0)), aside = (lamp.x - at.x) * uWide / ROUND * TAU;
  vec3 way = vec3(sin(aside) * cos(up_), sin(up_), -cos(aside) * cos(up_));
  float lowSun = smoothstep(-1.5, 0.5, a) * (1.0 - smoothstep(9.0, 26.0, a)) * (1.0 - 0.8 * hidden) * (1.0 - 0.85 * veil);
  // The moon's light comes only when the way to the light has turned to it, which it does at once.
  vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day) * (1.0 - smoothstep(-6.0, -4.0, a)) * (1.0 - 0.8 * veil), beam = key + silver * 1.7;
  vec3 haze = mix(mix(low, top, 0.25), textureLod(uSky, WHOLE(vec2(at.x, SHORE + 0.06)), 3.0 - uFar).rgb, 0.5), shade = mix(white, top * 1.15, 0.55);
  // A lamp behind them lights their edges, most right under it.
  vec3 rim_ = mix(uDusk * vec3(1.2, 0.8, 0.5), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a)) * lowSun * (0.9 + 1.4 * exp(-abs(aside) * 1.6)) + silver * 0.35;
  for (int i = 0; i < ${ISLETS.length}; i++) {
    vec4 o = ISLET[i];
    float X = (fract(t - o.x + 0.5) - 0.5) * ROUND + asideOf(o.y), v = at.y - SHORE + o.y * (1.0 + uHead.y * HEAD_UP), reach = o.w + 0.09;
    if (abs(X) > o.z + 0.03 || abs(v) > reach) continue;
    // Its foot comes nearer in the middle than at the ends, and in and out a little.
    float metre = o.y / 1.7, near_ = min(1.0, X * X / (o.z * o.z));
    v += (1.0 - near_) * (0.13 * o.w + metre * (0.035 * sin(X * 83.0 + o.x * 60.0) + 0.02 * sin(X * 197.0)));
    // The water laps against it, up and down a few centimetres, more when it blows.
    v += (1.0 - uLand.x) * metre * (0.012 + 0.05 * uFall.z) * sin(X * 47.0 + inTime(1.3)) * sin(X * 19.0 - inTime(0.7));
    float down = max(-v, 0.0), show = 1.0, deep_ = step(v, 0.0), edge = v;
    // The same rock and trees serve for the mirror image: under the waterline the place is folded up over it, and the ripples
    // move it. It is never quite solid, which is how the lake's picture tells it from the rock.
    if (v < 0.0) {
      // They lie closer together the farther off the islet is, as all waves do.
      float bent_ = noise(vec2(X * 24.0 + o.x * 90.0, down * 9.0 / metre - steadily(60.0))) - 0.5, ripple_ = bent_ * (0.6 + 1.8 * uFall.z) * smoothstep(0.0, 0.5 * metre, down);
      X += ripple_ * (0.008 + 0.06 * down);
      v = down * 0.95 + ripple_ * 0.009;
      // On the side of a ripple that leans toward the eye one sees the sky or the water, in level streaks through the image.
      show = still_ * (1.0 - 0.55 * smoothstep(0.0, reach, down)) * (1.0 - 0.7 * smoothstep(0.08, 0.3, bent_) * smoothstep(0.0, 0.3 * metre, down));
    }
    float air_ = clamp(HAZE[i] + 0.22 * max(uFall.x, uKind.w) * (1.0 + deep_), 0.0, 0.9), u = X / o.z, most = 0.0, wood_ = max(0.0, air_ - 0.7 * HAZE[i]);
    // The pines stand behind the crest of the rock, which is drawn over their feet.
    for (int j = 0; j < ${BENT_PINES.length}; j++) {
      vec4 b = BENT[j], k = CROWN[j];
      float s = (v - b.z) / b.w;
      if (int(b.x) != i || s < 0.0 || s > 1.1) continue;
      float off = (X - b.y) / b.w + (k.x + 0.05 * uFall.z * sin(inTime(1.7) + b.y * 90.0)) * s * s;
      vec2 g = vec2(0.5 + 0.5 * off * k.z / ${f(PINE_FRAME.wide)}, (k.w + (1.0 - k.w) * s - ${f(PINE_FRAME.low)}) / ${f(PINE_FRAME.high)});
      vec4 A = min(g.x, 1.0 - g.x) < 0.0 || g.y > 1.0 ? vec4(0.0) : textureLod(uTrees, vec3(g, k.y), max(0.0, log2(px / b.w * abs(k.z) * float(textureSize(uTrees, 0).x) * 1.43) - 0.9));
      float stem = max(A.g, under((abs(off) - 0.028 * (1.0 - 0.75 * s)) * b.w) * (1.0 - smoothstep(0.35, 0.6, s))), l = A.b / max(A.a, 0.01), grows = show * uLand.y * (1.0 - uLand.w);
      vec3 ink = mix(vec3(0.045, 0.08, 0.05), vec3(0.19, 0.26, 0.12), l) * (amb + beam * (0.1 + 0.5 * l * way.y));
      ink = mix(ink * (1.0 - 0.45 * lowSun), shade, 0.9 * uYear.x * smoothstep(0.3, 0.7, l)) + rim_ * 0.8 * A.a * (1.0 - smoothstep(0.3, 0.95, A.a));
      lay(c, mix(mix(vec3(0.42, 0.27, 0.18), vec3(0.3, 0.25, 0.22), k.x * 2.0) * (amb + beam * 0.2) + rim_ * 0.12, haze, wood_), stem * grows);
      lay(c, mix(ink, haze, wood_), min(1.0, A.a * 1.3) * grows);
    }
    if (abs(u) < 1.0) for (int n = 0; n < 3; n++) {
      vec4 m = HUMP[3 * i + n];
      float h = hump(u, m) * o.w;
      most = max(most, h);
      if (h < 1e-4 || v > h + 2.0 * px) continue;
      // k is how far up it this is: the rock is round, so high up it leans away, and what is on it is drawn together there.
      float k = clamp(v / h, 0.0, 1.0), x = (u - m.x) / m.y;
      vec2 q = vec2(X, v + 1.4 * h * (1.0 - sqrt(1.0 - 0.9 * k * k))) / metre + float(3 * i + n) * 11.0;
      float grain = noise(q * 0.7), rough = noise(q * vec2(1.8, 1.5)), fine = mix(noise(q * 11.0), 0.5, smoothstep(0.75, 0.97, k));
      vec3 N = normalize(vec3(x * abs(x) * 1.2 + (rough - 0.5) * 0.7, 0.1 + 1.1 * k * k + (grain - 0.5) * 0.5, 1.05 * (1.0 - k) + 0.12));
      // Grey granite with red in it.
      vec3 stone = mix(vec3(0.50, 0.47, 0.455), vec3(0.64, 0.51, 0.45), smoothstep(0.35, 0.65, grain)) * (0.62 + 0.36 * rough + 0.36 * fine);
      // Long straight cracks, and others that follow the rock.
      float w = 0.02 + 0.6 * px / metre, bend = q.y * 0.9 + 0.5 * grain - q.x * 0.11;
      float crack = max(1.0 - smoothstep(0.5 * w, 1.5 * w, abs(fract(q.x * 0.31 + q.y * 0.2 + 0.25 * grain) - 0.5) / 0.31), (1.0 - smoothstep(0.5 * w, 1.6 * w, abs(fract(bend) - 0.5))) * smoothstep(0.4, 0.6, rough));
      // Lichen in patches, grey green and here and there yellow, but not on rocks so low that the waves go over them, and heather where soil has gathered high up.
      float spots = noise(q * vec2(1.3, 1.9) + 17.0);
      stone = mix(stone, mix(vec3(0.47, 0.51, 0.39), vec3(0.66, 0.48, 0.2), smoothstep(0.56, 0.74, grain)), 0.75 * smoothstep(0.5, 0.66, spots + 0.3 * (fine - 0.5)) * smoothstep(0.2, 0.5, k) * smoothstep(0.3, 0.7, h / metre));
      crack *= 1.0 - smoothstep(0.8, 0.93, k);
      stone *= 1.0 - 0.6 * crack;
      stone = mix(stone, mix(mix(vec3(0.17, 0.22, 0.09), vec3(0.38, 0.17, 0.12), uYear.y), vec3(0.3, 0.25, 0.16), uYear.z) * (0.6 + 0.8 * fine), smoothstep(0.58, 0.74, 1.0 - spots + 0.2 * (rough - 0.5)) * smoothstep(0.55, 0.75, k) * uLand.y);
      // A dark band along the water, where it is always wet. On a low rock it is narrower, or all of the rock would be black.
      stone *= mix(0.24, 1.0, smoothstep(0.03, 0.15, v / min(metre, 3.5 * h) + 0.12 * (rough - 0.5)));
      float direct = max(dot(N, way), 0.0) * (1.0 - 0.7 * veil);
      vec3 ink = stone * (mix(amb, vec3(dot(amb, vec3(0.33))) * vec3(0.8, 0.88, 1.15), 0.55 * lowSun) * (0.6 + 0.5 * k) * (1.0 - 0.6 * lowSun) + beam * 1.15 * direct);
      // Snow lies in the cracks and where the rock is level, and the wind keeps the crest and the steep sides bare.
      float snowy = uYear.x * smoothstep(0.4, 0.62, N.y * 0.75 + 0.5 * (rough - 0.5) + 0.3 * (grain - 0.5) + 0.1 * crack - 0.35 * smoothstep(0.9, 1.0, k) * smoothstep(0.4, 0.6, grain));
      ink = mix(ink, mix(shade * (0.72 + 0.28 * k), white, clamp(1.4 * direct, 0.0, 1.0)) + silver * 0.22 * direct, snowy);
      // By moonlight there is hardly any colour to see.
      ink = mix(vec3(dot(ink, vec3(0.33))) * vec3(0.84, 0.95, 1.24), ink, 0.3 + 0.7 * day);
      // Only an edge with nothing of the islet behind it stands against the light.
      ink += rim_ * exp(-max(h - v, 0.0) / min(1.2 * px + 0.0009, 0.8 * px + 0.05 * h)) * (1.0 - 0.5 * deep_) * (1.0 - 0.85 * c.a) * (0.6 + 0.4 * rough) * (0.12 + 1.2 * smoothstep(-0.6, 0.8, 0.5 * (x + u) * sign(aside)));
      lay(c, mix(ink * (1.0 - 0.42 * deep_), haze, air_), (1.0 - smoothstep(-0.8 * px, 0.8 * px, v - h)) * show);
    }
    // It shades the snow at its foot.
    lay(c, amb * 0.45, 0.5 * uLand.x * deep_ * (1.0 - smoothstep(0.75, 1.0, abs(u))) * exp(-down / (0.3 * o.w)) * step(0.0, 0.9 - c.a));
    // In winter the ice has broken up against the foot of it and snow has blown in there. In summer the water has a thin line of
    // light here and there, where it laps.
    if (most > 0.0) {
      float heap = metre * (0.2 + 0.11 * sin(X * 61.0) + 0.05 * sin(X * 143.0)) * smoothstep(0.0, 0.5, most / metre) * mix(1.0, 0.4, deep_);
      lay(c, mix(mix(shade * 0.92, white, 0.6 * smoothstep(0.0, heap, v)), haze, air_), uLand.x * (1.0 - smoothstep(heap - px, heap + px, v)));
      lay(c, mix(low, top, 0.35), (1.0 - uLand.x) * 0.75 * smoothstep(0.1, 0.9, sin(X * 53.0 + inTime(0.5)) * sin(X * 23.0 + o.x * 40.0)) * exp(-edge * edge / ((0.8 * px + 0.0003) * (0.8 * px + 0.0003))));
    }
    // Gulls rest here in summer. Not all of them are here every day.
    if (uWarm > 0.0) for (int j = 0; j < ${RESTING.length}; j++) {
      vec4 r = REST[j];
      float own = hash(vec2(float(j), uSeed)), ep = px / metre;
      // In metres from its feet, and turned the way it looks.
      vec2 q = vec2((X - r.y) * (own < 0.6 ? -1.0 : 1.0), v - r.z) / metre * 1.6;
      if (int(r.x) != i || own < 0.25 || abs(q.x) > 0.5 || q.y > 0.6 || q.y < -0.05) continue;
      float body = length((q - vec2(-0.02, 0.22)) * mat2(0.97, -0.22, 0.22, 0.97) * vec2(1.0, 2.2)) - 0.26, head = min(length(q - vec2(0.17, 0.335)) - 0.062, length((q - vec2(0.25, 0.325)) * vec2(1.0, 3.0)) - 0.05);
      // White, with a grey back and black tips to its wings.
      vec3 ink = mix(mix(vec3(0.82), vec3(0.75, 0.5, 0.12), step(0.232, q.x)), mix(vec3(0.5, 0.54, 0.58), vec3(0.06), step(q.x, -0.2)), step(q.x + 0.35 * q.y, 0.14) * step(0.21, q.y));
      lay(c, mix(ink * (amb + beam * (0.3 + 0.35 * way.y)), haze, air_), smoothstep(0.0, 0.3, uWarm) * show * (1.0 - smoothstep(-ep, ep, min(min(body, head), max(abs(q.x) - 0.018, abs(q.y - 0.07) - 0.07)))));
    }
  }
  return c;
}
`;
