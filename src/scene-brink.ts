/** The shore to the west-south-west, at one's feet: a shelf of bare granite that goes down into the lake, an old pine that
 *  snapped and lies silver grey and hollow with its top in the water, water lilies in its lee and a bed of reeds beyond.
 *
 *  All of it is worked out in metres round the one who stands there, eye 1.7 m over the water, and seen from there: a
 *  place r metres away and h metres up is F * (h - eye) / r picture heights over the horizon. So what is near slides past
 *  what is far as the head moves, and the mirror image in the water is the same things seen the other way up. */

/** The way that is straight ahead in these metres, in turns from north through east. */
export const BRINK_AT = 0.71;
/** How far to each side there is anything, in turns, and how far over the horizon it reaches, in picture heights. */
export const BRINK_REACH = 0.15, BRINK_TOP = 0.085;
/** Picture heights to a radian round, and the height of the eye in metres. */
export const F = 6.4 / (2 * Math.PI), EYE = 1.7;

/** The rock, as backs that the ice has worn: to the right and straight ahead of one, half as wide that way and that way, and how
 *  high. The first two are one shelf, which one stands on, with one edge toward the lake. The others stand by themselves, with
 *  open water round them. Their sides go down steeply into the water, so that it is plain where the rock ends. */
export const BACKS = [
  [1.35, 3.75, 2.8, 2.15, 0.46],
  [3.9, 5.9, 2.6, 1.8, 0.62],
  [-2.0, 5.75, 0.8, 0.42, 0.27],
  [-0.62, 6.5, 0.4, 0.26, 0.2],
  [5.9, 8.3, 2.3, 1.1, 0.42],
  [-2.9, 9.2, 0.8, 0.5, 0.28],
];
type P3 = [number, number, number];
/** The fallen pine: where its broken foot, its bends and its top are, to the right, up and ahead, and how thick it is there. */
export const FALLEN: { at: P3; thick: number }[] = [
  { at: [2.35, 0.69, 5.75], thick: 0.19 },
  { at: [0.5, 0.62, 7.2], thick: 0.155 },
  { at: [-1.5, 0.36, 8.7], thick: 0.115 },
  { at: [-3.5, -0.12, 10.1], thick: 0.055 },
];
const along = (k: number): { at: P3; thick: number } => {
  const s = Math.min(k * 3, 2.9999), i = Math.floor(s), f = s - i, a = FALLEN[i]!, b = FALLEN[i + 1]!;
  return { at: a.at.map((v, n) => v + (b.at[n]! - v) * f) as P3, thick: a.thick + (b.thick - a.thick) * f };
};
/** What is left of its boughs. Most broke off long ago and are short, blunt snags: where along the stem, which way they go and how
 *  long that is, and how thick they are at the stem. */
export const SNAGS: [number, P3, number][] = [
  [0.24, [-0.05, 0.07, -0.09], 0.036], [0.36, [-0.07, 0.17, 0.05], 0.032], [0.5, [-0.08, 0.06, -0.08], 0.028],
  [0.55, [-0.09, 0.1, 0.07], 0.026], [0.66, [-0.03, 0.14, -0.05], 0.022], [0.8, [-0.09, 0.08, 0.02], 0.017],
];
/** Three are still there. They leave the stem, sag and turn up again, thin as they are: where along it, the ways they go by, and how thick. */
export const BOUGHS: [number, P3[], number][] = [
  [0.44, [[-0.12, 0.1, 0.12], [-0.38, 0.2, 0.3], [-0.68, 0.24, 0.42], [-0.95, 0.4, 0.5]], 0.024],
  [0.6, [[-0.06, 0.05, -0.16], [-0.24, -0.02, -0.4], [-0.5, -0.12, -0.56], [-0.78, -0.4, -0.66]], 0.022],
  [0.7, [[-0.14, 0.13, 0.05], [-0.42, 0.27, 0.12], [-0.72, 0.33, 0.14], [-1.0, 0.5, 0.2]], 0.018],
];
type Rod = { a: P3; b: P3; from: number; to: number };
const plus = (a: P3, b: P3) => a.map((v, n) => v + b[n]!) as P3;
/** A bough from place to place, thinner all the way and never to a needle's point. */
const chain = (at: P3, by: P3[], thick: number, end: number): Rod[] => by.map((b, i) => {
  const wide = (k: number) => thick * (1 - k) ** 0.8 + end * k;
  return { a: i ? plus(at, by[i - 1]!) : at, b: plus(at, b), from: wide(i / by.length), to: wide((i + 1) / by.length) };
});
/** The stem in short pieces, so that it bends softly: it was never quite straight, and swells where a bough sat. */
const STEM: Rod[] = (() => {
  const many = 9, on = (k: number): { at: P3; thick: number } => {
    const { at, thick } = along(k), soft = [-0.05, 0, 0.05].map((d) => along(Math.min(1, Math.max(0, k + d))).at);
    return { at: at.map((_, n) => soft.reduce((sum, v) => sum + v[n]! / 3, 0) + (n === 1 ? 0.03 * Math.sin(k * 11) : 0.035 * Math.sin(k * 8 + 1))) as P3, thick: thick * (1 + 0.07 * Math.sin(k * 23 + 1)) };
  };
  return Array.from({ length: many }, (_, i) => { const a = on(i / many), b = on((i + 1) / many); return { a: a.at, b: b.at, from: a.thick, to: b.thick }; });
})();
const FOOT = STEM[0]!.a;
/** What lies close together, bundle by bundle: the stem with its flared foot, then each snag and each bough. */
const PARTS: Rod[][] = [
  [...STEM, { a: STEM[0]!.b, b: FOOT, from: STEM[0]!.to, to: 0.235 }],
  ...SNAGS.map(([k, to, thick]) => { const { at } = along(k); return [{ a: at, b: plus(at, to.map((v) => v * 0.45) as P3), from: thick * 1.6, to: thick * 1.0 }, { a: plus(at, to.map((v) => v * 0.45) as P3), b: plus(at, plus(to, [-0.02, -0.01, 0.01])), from: thick * 1.0, to: thick * 0.75 }]; }),
  ...BOUGHS.map(([k, by, thick]) => chain(along(k).at, by, thick, 0.005)),
];
/** Every piece of it as a round rod that gets thinner. */
export const RODS: Rod[] = PARTS.flat();
/** A ball round every bundle, its middle and how far out it goes, says at once which of them a pixel has nothing of, so it need not try
 *  all their pieces. */
export const BUNDLES = PARTS.map((rods, i) => {
  const from = PARTS.slice(0, i).reduce((n, p) => n + p.length, 0), ends = rods.flatMap((r) => [{ at: r.a, thick: r.from }, { at: r.b, thick: r.to }]);
  const mid = [0, 1, 2].map((n) => (Math.min(...ends.map((e) => e.at[n]!)) + Math.max(...ends.map((e) => e.at[n]!))) / 2) as P3;
  return { from, to: from + rods.length, mid, out: Math.max(...ends.map((e) => Math.hypot(...e.at.map((v, n) => v - mid[n]!)) + e.thick)) + 0.03 };
});

const step = (from: number, to: number, v: number) => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };
/** How high the rock is at a place, in metres over the water, without its cracks: as `rockOf` in the program. */
export function rockOf(x: number, z: number): number {
  let h = -3;
  for (const [cx, cz, rx, rz, tall] of BACKS as [number, number, number, number, number][]) {
    const u = (x - cx + 0.16 * Math.sin(z * 2.3 + cx)) / rx, v = (z - cz + 0.12 * Math.sin(x * 2.9 + cz)) / rz;
    const s = u * u + v * v, one = tall * (1 - 0.35 * s - s * s * s + (0.5 * Math.sin(cx * 5 + cz) * u) / (1 + s)), k = Math.max(0.14 - Math.abs(h - one), 0) / 0.14;
    h = Math.max(h, one) + k * k * 0.035;
  }
  const bed = h * 3.5 + x * 0.75 - z * 1.15 + 0.3 * Math.sin(x * 1.7 + z * 0.6), part = bed - Math.floor(bed);
  return h + (h > 0.05 ? (step(0.32, 0.68, part) - part) * 0.085 * step(0.28, 0.44, h) : 0);
}

const f = (v: number) => { const s = String(+v.toFixed(4)); return /[.e]/.test(s) ? s : `${s}.0`; };
const list = (type: string, name: string, rows: number[][]) => "const " + type + " " + name + "[" + rows.length + "] = " + type + "[" + rows.length + "](" + rows.map((r) => type + "(" + r.map(f).join(", ") + ")").join(", ") + ");\n";

/** Seeing in metres, for what is close to one on or by the water. */
export const METRES = `const float F_ = ${f(F)};
// The eye, and the way one looks at this pixel: to the right, up and ahead, 1 metre out along the lake for every step.
vec3 eye_, way_;
void stand(vec2 at, float mid) {
  float round_ = (fract(turnAt(at.x) - mid + 0.5) - 0.5) * TAU;
  way_ = vec3(sin(round_), (at.y - SHORE) / F_, cos(round_));
  // The head moves to the side by as much as asideOf has it.
  eye_ = vec3(way_.z, 0.0, -way_.x) * uHead.x * 0.22 * ${f(EYE)} + vec3(0.0, ${f(EYE)} * (1.0 + uHead.y * HEAD_UP), 0.0);
}
// A round rod between two places: how far along it is nearest to what the eye looks along (x), how many metres off (y), how far away
// that is (z), and how far across it that is, from its lower edge to its upper, -1 to 1 (w), also past its ends, so that no joint shows.
vec4 rodAt(vec3 way, vec3 A, vec3 B, vec2 thick) {
  vec3 w = A - eye_, v = B - A;
  float a_ = dot(way, way), b_ = dot(way, v), c_ = dot(v, v), d_ = dot(way, w), e_ = dot(v, w);
  float t = clamp((b_ * d_ - a_ * e_) / max(a_ * c_ - b_ * b_, 1e-5), 0.0, 1.0), s = (d_ + t * b_) / a_;
  vec3 off = eye_ + way * s - A - v * t;
  float r = mix(thick.x, thick.y, t), l = length(off);
  vec3 U = cross(v, way);
  return vec4(t, l - r, s, dot(off, U) / (length(U) * r) * (U.y < 0.0 ? -1.0 : 1.0));
}
// The lamp, as the light of the hour has it: the way to it, and what light it gives.
vec3 lamp_, beam_, glow_;
float low_;
void lamps(float mid) {
  bool bySun = a > -4.0;
  vec2 l = bySun ? sun : uLuna.xy;
  float up_ = radians(max(degreesAt(l.y), 0.0)), aside = (l.x - 0.5) * uWide / F_ + (fract(turnAt(0.5) - mid + 0.5) - 0.5) * TAU;
  lamp_ = vec3(sin(aside) * cos(up_), sin(up_) + 0.02, cos(aside) * cos(up_));
  low_ = smoothstep(-1.5, 0.5, a) * (1.0 - smoothstep(9.0, 26.0, a)) * (1.0 - 0.8 * hidden) * (1.0 - 0.85 * veil);
  // The way to the light turns from the sun to the moon at once, so the moon's light comes only after that. The sun's has gone by then.
  vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day) * (1.0 - smoothstep(-6.0, -4.0, a)) * (1.0 - 0.8 * veil);
  beam_ = key + silver * 0.75;
  glow_ = mix(uDusk * vec3(1.2, 0.8, 0.5), vec3(1.0, 0.94, 0.8), smoothstep(0.0, 14.0, a)) * low_ + silver * 0.3;
}
// What is seen by moonlight has hardly any colour.
vec3 night_(vec3 ink) { return mix(vec3(dot(ink, vec3(0.33))) * vec3(0.84, 0.95, 1.24), ink, 0.3 + 0.7 * day); }
`;

/** The pine for the program, handed over once: a table written into the program is copied for every pixel on Windows, which cost more than
 *  all the rest of the shore. */
export const PINE = {
  uRodA: new Float32Array(RODS.flatMap((r) => [...r.a, r.from])),
  uRodB: new Float32Array(RODS.flatMap((r) => [...r.b, r.to])),
  uBundle: new Float32Array(BUNDLES.flatMap((b) => [...b.mid, b.out])),
  // Which pieces each bundle has, from and to.
  uSpan: new Float32Array(BUNDLES.flatMap((b) => [b.from, b.to, 0, 0])),
};
/** Where the pine broke, and the way that end faces. */
const SNAP = (() => { const v = FOOT.map((n, i) => n - STEM[2]!.a[i]!), l = Math.hypot(...v); return v.map((n) => n / l); })();
export const BRINK = list("vec4", "BACK", BACKS.map((b) => b.slice(0, 4))) + "const float TALL[" + BACKS.length + "] = float[" + BACKS.length + "](" + BACKS.map((b) => f(b[4]!)).join(", ") + ");\n" +
"const vec3 BROKE = vec3(" + FOOT.map(f).join(", ") + "), SNAP = vec3(" + SNAP.map(f).join(", ") + ");\n" +
"uniform vec4 uRodA[" + RODS.length + "], uRodB[" + RODS.length + "], uBundle[" + BUNDLES.length + "], uSpan[" + BUNDLES.length + "];\n" + `
// The noise lies in squares. Two of them, turned from each other, show none.
const mat2 AWRY = mat2(0.82, 0.572, -0.572, 0.82);
float mottle(vec2 p) { return 0.55 * noise(AWRY * p) + 0.45 * noise(p.yx * 1.83 * AWRY + 5.3); }
float rockOf(vec2 p) {
  float h = -3.0;
  // Each is higher toward one side, as the ice left it steep on its lee.
  for (int i = 0; i < ${BACKS.length}; i++) {
    vec4 b = BACK[i];
    vec2 q = (p - b.xy + vec2(0.16 * sin(p.y * 2.3 + b.x), 0.12 * sin(p.x * 2.9 + b.y))) / b.zw;
    float s = dot(q, q), one_ = TALL[i] * (1.0 - 0.35 * s - s * s * s + 0.5 * sin(b.x * 5.0 + b.y) * q.x / (1.0 + s)), k = max(0.14 - abs(h - one_), 0.0) / 0.14;
    h = max(h, one_) + k * k * 0.035;
  }
  // It split in beds that lean, and the edges of them show as low steps straight across it. Level beds would make rings round
  // the rock at one height, which look like the edge of some water.
  float bed_ = h * 3.5 + p.x * 0.75 - p.y * 1.15 + 0.3 * sin(p.x * 1.7 + p.y * 0.6), in_ = fract(bed_);
  return h + (h > 0.05 ? (smoothstep(0.32, 0.68, in_) - in_) * 0.085 * smoothstep(0.28, 0.44, h) : 0.0);
}
//<stone
// Long cracks across the rock, 0 to 1, as wide as a pixel at least.
float cracks(vec2 p, float px) {
  float bend = 0.12 * noise(p * 0.8) + 0.05 * noise(AWRY * p * 4.0), u = p.x * 0.42 + p.y * 0.16 + bend, v = p.y * 0.62 - p.x * 0.2 - 0.8 * bend;
  vec2 far_ = vec2(abs(fract(u) - 0.5) / 0.45, abs(fract(v) - 0.5) / 0.65);
  float w = 0.009 + 0.7 * px;
  return max((1.0 - smoothstep(0.4 * w, 1.6 * w, far_.x)) * smoothstep(0.4, 0.6, noise(p * 0.9 + 3.0)), (1.0 - smoothstep(0.3 * w, 1.2 * w, far_.y)) * smoothstep(0.35, 0.6, noise(p * 0.7 + 9.0)));
}
// The rock at a place on it. px is how large a pixel is there.
vec3 stoneAt(vec2 p, float h, float px, float under_) {
  float e = 0.05, fade = 1.0 - smoothstep(0.004, 0.02, px);
  vec2 slope = vec2(rockOf(p + vec2(e, 0.0)) - h, rockOf(p + vec2(0.0, e)) - h) / e;
  // Its grain goes on down the steep sides, and is not drawn out there.
  vec2 on_ = p;
  p += vec2(0.7, -1.1) * h;
  float grain = mottle(p * 0.9), rough = mottle(p * 3.6 + 7.0), fine = mottle(p * 19.0), grit = mix(0.5, noise(AWRY * p * 110.0), fade);
  vec2 bump = vec2(mottle(p * 3.6 + vec2(7.3, 7.0)) - rough, mottle(p * 3.6 + vec2(7.0, 7.3)) - rough) * 1.1 + vec2(mottle(p * 19.0 + vec2(0.4, 0.0)) - fine, mottle(p * 19.0 + vec2(0.0, 0.4)) - fine) * 0.8 * fade;
  vec3 N = normalize(vec3(-slope - bump, 1.0)).xzy;
  float crack = cracks(p, px);
  // Grey granite with red in it, speckled with black and white.
  vec3 stone = mix(vec3(0.47, 0.45, 0.44), vec3(0.62, 0.49, 0.43), smoothstep(0.35, 0.65, grain + 0.2 * (fine - 0.5))) * (0.62 + 0.3 * rough + 0.25 * fine + 0.35 * (grit - 0.5));
  // Lichen in round patches with a pale rim, grey green, and a few yellow.
  float spots = mottle(p * 2.3 + 17.0) + 0.3 * (fine - 0.5), dry = smoothstep(0.1, 0.24, h);
  stone = mix(stone, mix(vec3(0.5, 0.54, 0.43), vec3(0.68, 0.52, 0.18), smoothstep(0.62, 0.72, noise(p * 1.7 + 3.0))) * (0.75 + 0.5 * fine), 0.7 * dry * smoothstep(0.52, 0.57, spots));
  stone *= 1.0 - 0.55 * crack * smoothstep(0.05, 0.12, h);
  // Moss and crowberry in the cracks and the hollows high up, where there is some soil, soft and with a depth of its own.
  float soft_ = mottle(p * 34.0), moss = smoothstep(0.55, 0.64, mottle(p * 1.2 + 31.0) + 0.22 * crack + 0.3 * (rough - 0.5) + 0.22 * (soft_ - 0.5) - 0.02) * smoothstep(0.2, 0.34, h) * uLand.y;
  vec3 green = mix(mix(vec3(0.15, 0.21, 0.06), vec3(0.3, 0.36, 0.1), soft_), mix(vec3(0.34, 0.15, 0.1), vec3(0.3, 0.24, 0.12), soft_), 0.75 * max(uYear.y, uYear.z) * smoothstep(0.4, 0.6, rough)) * (0.55 + 0.75 * soft_);
  stone = mix(stone, green, moss);
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.4 * moss));
  // Always wet along the water, and dark there.
  float wet = 1.0 - smoothstep(0.022, 0.045, h + 0.022 * (rough - 0.5) - 0.007 * sin(inTime(0.8) + p.x * 1.7));
  stone *= 1.0 - 0.6 * wet;
  float direct = max(dot(N, lamp_), 0.0);
  vec3 ink = stone * (amb * (0.55 + 0.5 * N.y) * (1.0 - 0.3 * low_) + beam_ * 1.15 * direct * (1.0 - 0.6 * veil));
  // Wet or worn, it gives back a little of the sky toward a low lamp.
  ink += beam_ * (0.05 + 0.3 * wet) * pow(max(dot(N, normalize(lamp_ - normalize(way_))), 0.0), 24.0) * (1.0 - moss);
  float snowy = uYear.x * smoothstep(0.35, 0.6, N.y - 0.35 + 0.3 * (grain - 0.5) + 0.25 * (rough - 0.5) + 0.2 * crack) * smoothstep(-0.02, 0.05, h);
  // It has drifted up round the foot of the rock as well.
  snowy = max(snowy, uYear.x * uLand.x * (1.0 - smoothstep(0.02, 0.06, h - 0.09 * (rough - 0.35))));
  vec3 shade = mix(white, top * 1.15, 0.55);
  ink = mix(ink, mix(shade * (0.78 + 0.22 * fine), white, clamp(1.5 * direct, 0.0, 1.0)), snowy);
  // The pine lies on it and keeps the light of the sky from it, most close by.
  vec2 v = uRodB[0].xz - uRodA[0].xz, w = on_ - uRodA[0].xz;
  float t = clamp(dot(w, v) / dot(v, v), -0.05, 1.0), off = length(w - v * t);
  ink *= 1.0 - 0.6 * exp(-off * off / 0.06) * smoothstep(0.75, 0.1, mix(uRodA[0].y, uRodB[0].y, t) - h);
  return night_(ink) * (1.0 - 0.3 * under_);
}
//stone>
//<reeds
// A row of reeds that far away. Every one is a stem with a leaf or two that hang from it, and some have a brown club at the top.
void reedsAt(inout vec4 c, float round_, float r, float n, float show) {
  float y = eye_.y + way_.y * r, up_ = abs(y), px = uPixel * r / F_;
  if (up_ > 2.5 || (y < -0.3 && show < 0.01)) return;
  float x = (round_ + uHead.x * 0.22 * ${f(EYE)} / r) * r, many = 15.0;
  // To the sides of the bed there are none, however far they hang out.
  if (x < -0.72 * r - 0.9 || x > -0.24 * r + 0.9) return;
  float push = gustAt(vAt.x * uWide);
  // The bed has a ragged end toward the open water, and thins out.
  vec3 straw = mix(mix(vec3(0.17, 0.27, 0.07), vec3(0.6, 0.45, 0.17), max(uYear.y, uYear.z)), vec3(0.64, 0.55, 0.42), uYear.x);
  for (int j = -2; j < 3; j++) {
    float cell = floor(x * many) + float(j), h = hash(vec2(cell, n + 11.0)), k = hash(vec2(cell, n + 57.0)), at = (cell + 0.5 + 0.7 * (k - 0.5)) / many;
    // They grow in clumps, some higher than others, with the lake seen in between.
    float clump = noise(vec2(at * 1.1 + n * 0.37, 3.0 + n * 0.21)), in_ = smoothstep(-0.7, -0.5, at / r) * (1.0 - smoothstep(-0.42, -0.24, at / r)) * smoothstep(0.12, 0.5, clump);
    float tall = (0.75 + 1.1 * h * h + 0.55 * clump) * (0.4 + 0.6 * in_) * step(0.1 + 0.8 * k, in_) * (1.0 - 0.3 * uYear.x), t = up_ / max(tall, 0.01);
    if (t > 1.0 || tall < 0.4) continue;
    float sway = (h - 0.5) * 0.62 - uFall.w * push * 0.6 + (0.03 + 0.14 * push) * sin(inTime(1.1) + at * 3.0 + h * 5.0);
    float off = x - at - sway * t * t * tall * 0.6, side = k < 0.5 ? -1.0 : 1.0;
    float stem = abs(off) - 0.0075 * (1.0 - 0.5 * t);
    // The leaves leave the stem, rise and bend over.
    float l1 = (t - 0.28 - 0.1 * k) / 0.4, l2 = (t - 0.5 - 0.1 * h) / 0.36;
    float leaf_ = min(l1 > 0.0 && l1 < 1.0 ? abs(off - side * 0.2 * tall * (l1 * l1 * 0.75 + 0.15 * l1)) - 0.012 * sqrt(l1) * (1.0 - l1) * 2.0 : 1.0, l2 > 0.0 && l2 < 1.0 ? abs(off + side * 0.17 * tall * (l2 * l2 * 0.75 + 0.12 * l2)) - 0.011 * sqrt(l2) * (1.0 - l2) * 2.0 : 1.0);
    float club = fract(k * 9.0) > 0.8 ? max(abs(off) - 0.016, abs(t - 0.88) - 0.045) : 1.0, d = min(min(stem, leaf_), club);
    float on = clamp(0.5 - d / px, 0.0, 1.0) * (y < 0.0 ? show : 1.0);
    if (on < 0.004) continue;
    vec3 stuff = club < 0.0 ? vec3(0.17, 0.09, 0.045) : straw * (0.6 + 0.5 * k) * (0.55 + 0.6 * t);
    // The lamp is behind them, and shines through the leaves.
    vec3 ink = stuff * (amb + beam_ * (0.25 + 0.35 * t)) + (club < 0.0 ? 0.25 : 1.0) * glow_ * straw * (0.35 + 0.5 * t) * exp(-abs(atan(lamp_.x, lamp_.z) - round_) * 1.4);
    lay(c, night_(ink) * (y < 0.0 ? 0.72 : 1.0), on);
  }
  // In the winter snow has drifted up round their feet.
  float side_ = x / r, heap = (0.05 + 0.2 * noise(vec2(x * 1.3, n * 2.7))) * smoothstep(-0.74, -0.55, side_) * (1.0 - smoothstep(-0.42, -0.22, side_));
  lay(c, mix(white, top * 1.15, 0.55 - 0.4 * smoothstep(0.0, 0.2, y)), uYear.x * uLand.x * smoothstep(0.0, 0.05, heap - y) * smoothstep(-0.3, 0.02, y) * smoothstep(0.01, 0.06, heap));
}
//reeds>
//<pine
// The end where the pine broke: a ragged ring of weathered wood round a hollow that is dark inside.
void brokenAt(inout vec4 c, float rockR) {
  float s = dot(BROKE - eye_, SNAP) / min(dot(way_, SNAP), -1e-3), px = uPixel * s / F_;
  if (s < 0.5 || s > rockR + 0.02) return;
  vec3 off = eye_ + way_ * s - BROKE, side_ = normalize(cross(vec3(0.0, 1.0, 0.0), SNAP));
  vec2 q = vec2(dot(off, side_), dot(off, cross(SNAP, side_)));
  float l = length(q);
  if (l > 0.36) return;
  // Splinters round the rim, some longer than others, and a hollow that is wider upward.
  vec2 way2 = q / max(l, 1e-4);
  float jag = noise(way2 * 2.3 + 11.0), fine_ = noise(way2 * 8.0 + 31.0), out_ = 0.232 * (0.94 + 0.16 * jag + 0.12 * (fine_ - 0.5)), in_ = 0.14 * (0.8 + 0.5 * noise(way2 * 1.7 + 5.0)) + 0.02 * fine_;
  float grain = noise(vec2(l * 95.0 + 3.0 * jag, 4.0 * fine_)), deep = smoothstep(0.0, 0.035, in_ - l), direct = max(dot(SNAP, lamp_), 0.0);
  vec3 wood = mix(vec3(0.36, 0.28, 0.21), vec3(0.72, 0.62, 0.5), 0.3 * grain + 0.7 * smoothstep(in_, out_, l)) * (0.7 + 0.5 * fine_);
  vec3 ink = wood * (amb * (0.75 + 0.25 * way2.y) + beam_ * (0.05 + 0.9 * direct) * (1.0 - 0.5 * veil));
  // One looks a little way in: the lower side of the hollow still has some light.
  ink = mix(ink, wood * amb * (0.1 + 0.3 * smoothstep(0.2, -0.9, q.y / in_)), deep);
  ink = mix(ink, mix(white, top * 1.15, 0.55), uYear.x * smoothstep(0.0, 0.03, -q.y - 0.45 * in_ - 0.02 * jag) * step(l, in_));
  lay(c, night_(ink), clamp(0.5 + (out_ - l) / px, 0.0, 1.0));
}
//pine>
// How this pixel is seen: the way round, how far off the water is, where on the lake that is, how large a pixel is there, the ripples there,
// how clear the water mirrors, and how high the rock is there.
float round_, open_, rw, pw, rip, blown, show, h0;
vec2 lake;
void look(vec2 at) {
  stand(at, ${f(BRINK_AT)});
  lamps(${f(BRINK_AT)});
  round_ = atan(way_.x, way_.z), open_ = 1.0 - uLand.x;
  float still_ = open_ * open_ * mix(0.88, 0.5, smoothstep(0.02, 0.6, uFall.z)) * (1.0 - 0.3 * uFall.x);
  rw = way_.y < -0.02 ? -eye_.y / way_.y : 1e4;
  lake = (eye_ + way_ * min(rw, 60.0)).xz;
  // Ripples move what the water mirrors, and here and there show the sky instead of it.
  rip = rw < 60.0 ? noise(vec2(lake.x * 1.6 + 4.0, lake.y * 5.0 - steadily(40.0))) - 0.5 : 0.0, blown = 0.25 + 1.6 * uFall.z;
  show = still_ * (1.0 - 0.6 * smoothstep(0.1, 0.4, rip * blown * 1.6));
  pw = uPixel * rw / F_;
  h0 = way_.y < -0.02 && rw < 14.0 ? rockOf(lake) : -3.0;
}
//<stone,pine
// How far off one sees the rock, how high up that is, less than nothing in the water, and how much of the pixel it covers.
float rockR = 1e4, rockY = 0.0, edge_ = 1.0;
void march() {
  float m = way_.y;
  if (m >= -0.02) return;
  // The rock: one goes along the way one looks until one is under it. Where that comes to the water it goes on upward, as
  // what is mirrored there is what stands beyond, the other way up.
  float from = max((eye_.y - 0.72) / -m, 2.2), to = min((eye_.y + 0.72) / -m, 13.0), was = 1.0, rl = from;
  // Only on the stretch of the way that goes by a back of the rock is there anything to look for.
  float near_ = 1e3, past_ = 0.0;
  if (from < 11.0) for (int i = 0; i < ${BACKS.length}; i++) {
    vec4 b = BACK[i];
    vec2 v = b.xy - eye_.xz;
    float along_ = dot(v, way_.xz), out_ = max(b.z, b.w) + 0.35, aside_ = v.x * way_.z - v.y * way_.x, half_ = out_ * out_ - aside_ * aside_;
    if (half_ > 0.0) { half_ = sqrt(half_); near_ = min(near_, along_ - half_); past_ = max(past_, along_ + half_); }
  }
  from = max(from, near_); to = min(to, past_); rl = from;
  // Once it is under the rock the place is halved in on. Where the way only goes close by the rock, the lowest of three places in a row,
  // as on a bow through them, is tried last of all, and how close it is there says how much of the pixel the rock
  // covers. So its outline is smooth.
  float least = 1e3, leastR = from, past = 0.0, was2 = 1e3, into_ = 0.0, pace = (to - from) / 22.0;
  int tries = 0;
  if (from < 11.0 && from < to) for (int i = 0; i < 28; i++) {
    float r = past > 0.0 ? 0.5 * (rl + past) : i > 21 ? leastR : from + pace * (float(i) + 0.5);
    if (i == 22 && past == 0.0) { if (least > 0.1) break; rl = leastR - 0.5 * pace; was = 0.05; }
    // One place is right where the water is: what is inside the rock there has met it before that, and not what is mirrored past it.
    bool wet_ = past == 0.0 && i < 22 && h0 > 0.0 && rl < rw && r > rw;
    if (wet_) r = rw;
    float y = wet_ ? 0.0 : eye_.y + m * r;
    vec3 w = y < 0.0 ? normalize(vec3(way_.x + rip * blown * 0.03, 0.0, way_.z)) : way_;
    float gap = abs(y) - rockOf((eye_ + w * r).xz);
    if (past > 0.0 || gap < 0.0) {
      if (gap < 0.0) { past = r; into_ = gap; } else { rl = r; was = gap; }
      if (++tries > 4) break;
      continue;
    }
    if (i > 21) { least = gap; break; }
    float bow = was2 - 2.0 * was + gap;
    if (i > 1 && rl < rw && was <= was2 && was <= gap && bow > 1e-5) {
      float k = 0.5 * (was2 - gap) / bow, low2 = was - 0.25 * (was2 - gap) * k;
      if (low2 / rl < least / leastR) { least = low2; leastR = rl + k * pace; }
    }
    was2 = was; was = gap; rl = r;
  }
  if (past > 0.0) rockR = mix(rl, past, was / max(was - into_, 1e-6));
  else if (least < 1e2) {
    edge_ = clamp(1.0 - least * F_ / (uPixel * leastR), 0.0, 1.0);
    if (edge_ > 0.0 && leastR < rw) rockR = leastR;
  }
  if (rockR < 1e3) rockY = eye_.y + m * rockR;
}
//stone,pine>
//<stone
// The rock alone, and in the last number how much of it covers the pixel: over a half where one sees it, under a half where the water mirrors it,
// and never nothing at all, which is what an empty picture has.
vec4 brink(vec2 at) {
  look(at);
  march();
  if (rockR > 1e3) return vec4(0.0, 0.0, 0.0, 0.5);
  vec2 p = (eye_ + (rockY < 0.0 ? normalize(vec3(way_.x + rip * blown * 0.03, 0.0, way_.z)) : way_) * rockR).xz;
  return vec4(stoneAt(p, abs(rockY), uPixel * rockR / F_, step(rockY, 0.0)), 0.5 + 0.5 * (rockY > 0.0 ? edge_ : rockY < 0.0 ? -show * (1.0 - 0.4 * smoothstep(0.0, 0.6, -rockY)) : 0.0));
}
//stone>
//<reeds
// What stands behind and what is on the water: the reeds, the bottom close by the rock, and the rock's mirror image.
vec4 brink(vec2 at) {
  vec4 c = vec4(0.0);
  look(at);
  float m = way_.y;
  // The reeds stand further off than the rock and the pine, the farthest first.
  if (round_ < -0.2 && uLand.y > 0.0) for (int i = 0; i < 6; i++) reedsAt(c, round_ + rip * blown * 0.012 * step(m, -eye_.y / (11.2 - float(i) * 0.62)), 11.2 - float(i) * 0.62, float(i), show * 0.8);
  if (m < -0.02) {
    if (rw < 14.0) {
      // Close by the rock one sees it go on down under the water, brown and then green, until it is lost.
      float sees = exp(min(h0, 0.0) * 5.0) * open_ * smoothstep(0.12, 0.34, -m);
      vec3 bed_ = mix(vec3(0.3, 0.24, 0.13), vec3(0.08, 0.13, 0.09), smoothstep(0.0, 0.5, -h0)) * (0.6 + 0.5 * noise(lake * 5.0)) * (amb * 0.8 + beam_ * 0.4 * max(lamp_.y, 0.0));
      if (h0 < 0.0) lay(c, night_(bed_), 0.6 * sees);
      // Where the water ends against the rock it is dark, with a thin broken glint that creeps up and draws back, and faint rings go
      // out from it. A light line all the way round would look like an outline.
      float depth = max(-h0, 0.0), lap = 0.007 + 0.006 * sin(inTime(0.8) + lake.x * 1.7) + 0.008 * (noise(lake * 6.0 + steadily(12.0)) - 0.5), fine_ = 0.004 + 0.35 * pw;
      float rim_ = smoothstep(lap + 0.01 + fine_, lap, depth) * smoothstep(0.35, 0.75, noise(lake * 7.0 + 3.0)), ring = sin(depth * 95.0 - inTime(1.6) + 5.0 * noise(lake * 2.0)) * exp(-depth * 13.0);
      if (h0 < 0.0) {
        lay(c, amb * 0.22, 0.5 * open_ * exp(-depth * 24.0));
        lay(c, night_(mix(low, vec3(dot(low, vec3(0.34))), 0.4) * 0.95 + beam_ * 0.35), open_ * (0.4 * rim_ + 0.09 * max(ring, 0.0)));
      }
    }
    vec4 rock_ = textureLod(uStone, HERE(at), 0.0);
    lay(c, rock_.rgb, rock_.a > 0.0 ? max(1.0 - 2.0 * rock_.a, 0.0) : 0.0);
  }
  return c;
}
//reeds>
//<pine
// What is in front of that: the water lilies, the rock and the pine.
vec4 brink(vec2 at) {
  vec4 c = vec4(0.0), pads = vec4(0.0);
  look(at);
  float m = way_.y;
  vec4 rock_ = textureLod(uStone, HERE(at), 0.0);
  // Where that picture has none of the rock there is none to look for again.
  if (rock_.a != 0.5) march();
  // Until that picture is there one sees no rock.
  if (rock_.a == 0.0) edge_ = 0.0;
  if (m < -0.02) {
    // Water lilies, in the lee of the pine.
    if (uWarm > 0.0 && rw < 11.5 && rockY <= 0.0) {
      vec2 mid_ = (lake - vec2(-2.35, 6.9)) / vec2(2.7, 1.75);
      float many_ = 1.0 - dot(mid_, mid_) + 0.9 * (noise(lake * 0.9 + 3.0) - 0.5), on_ = uWarm * uLand.y * smoothstep(-0.07, -0.16, h0) * open_;
      for (int i = 0; i < 2; i++) {
        vec2 g = lake * (i == 0 ? 2.5 : 3.1) + float(i) * 17.3, id = floor(g);
        float h = hash(id + 3.0), k = hash(id + 41.0), size = 0.27 + 0.2 * k;
        if (many_ < 0.15 + 0.75 * h) continue;
        // They ride on the waves, and pull a little at their stalks.
        vec2 q = fract(g) - 0.5 - (vec2(h, fract(k * 7.0)) - 0.5) * (1.0 - 2.0 * size) - 0.012 * vec2(sin(inTime(0.7) + h * 6.0), 0.0);
        float ang = atan(q.y, q.x) - k * TAU, l = length(q) * (1.0 + 0.03 * sin(ang * 5.0 + h * 9.0)), e = pw * vec2(1.0, rw / eye_.y).y * 1.3 + 0.004;
        // A slit goes in to the middle, where the stalk is.
        float slit = abs(fract(ang / TAU + 0.5) - 0.5) * TAU * l, pad = min(size - l, slit * 1.0 - 0.012 + 0.0 * e);
        float on = smoothstep(-e, e, pad) * on_;
        vec3 leafy = mix(mix(vec3(0.12, 0.25, 0.08), vec3(0.3, 0.36, 0.11), fract(k * 5.0)), vec3(0.42, 0.17, 0.08), smoothstep(0.78, 0.95, fract(h * 13.0)));
        leafy *= 0.75 + 0.3 * smoothstep(0.05, 0.4, l / size) + 0.12 * sin(ang * 14.0) * smoothstep(0.2, 0.8, l / size);
        // The sky lies on them, most far off, and they are shiny toward the lamp.
        vec3 ink = leafy * (amb * 1.1 + beam_ * (0.3 + 0.7 * max(lamp_.y, 0.0))) + mix(low, top, 0.4) * (0.1 + 0.1 * k) + glow_ * 0.16 * k * exp(-abs(atan(lamp_.x, lamp_.z) - round_) * 2.0);
        // Its rim is lifted a little and catches the light, and under the near side there is a shadow.
        ink *= 1.0 + 0.35 * smoothstep(0.06, 0.0, size - l);
        lay(pads, amb * vec3(0.05, 0.07, 0.06), 0.55 * smoothstep(-0.09, 0.0, pad) * (1.0 - on) * on_);
        lay(pads, night_(ink), on);
      }
      // Their flowers stand just over the water, white, with a yellow heart. They are open by day, and shut in the evening.
      vec2 g = lake * 1.15 + 5.7, id = floor(g);
      float h = hash(id + 77.0), k = hash(id + 13.0);
      if (many_ > 0.45 && h > 0.45) {
        vec2 spot = (id + 0.5 + (vec2(k, fract(h * 7.0)) - 0.5) * 0.6 - 5.7) / 1.15, to_ = spot - eye_.xz;
        float r = length(to_), open2 = 0.35 + 0.65 * smoothstep(2.0, 16.0, a), size = 0.075 + 0.03 * k;
        vec2 q = vec2((round_ - atan(spot.x - eye_.x, spot.y - eye_.z)) * r, eye_.y + m * r - 0.015) / size, e = vec2(pw / size);
        // Two rows of petals round the heart, seen from the side and a little from above.
        float ang = atan(q.x, q.y * 1.5 + 0.28), l = length(vec2(q.x, q.y * 1.5 + 0.28)), petal = abs(fract(ang * 1.9 + k) - 0.5) * 2.0, petal2 = abs(fract(ang * 1.9 + k + 0.5) - 0.5) * 2.0;
        float reach_ = mix(0.5, 1.0, open2 * abs(sin(ang * 0.5 + 0.8)) + 0.3) * (1.0 - 0.32 * petal * petal), inner = 0.72 * (1.0 - 0.35 * petal2 * petal2);
        vec3 pure = amb * 1.2 + beam_ * 0.62 + glow_ * 0.25;
        lay(pads, night_(pure * vec3(0.93, 0.92, 0.88) * (0.72 + 0.28 * petal)), clamp(0.5 + (min(reach_, 1.05) - l) / e.x, 0.0, 1.0) * on_);
        lay(pads, night_(pure * vec3(1.0, 0.99, 0.95) * (0.82 + 0.18 * petal2)), clamp(0.5 + (inner - l) / e.x, 0.0, 1.0) * on_);
        lay(pads, night_(pure * vec3(0.95, 0.68, 0.12)), clamp(0.5 + (0.24 - length(q - vec2(0.0, 0.05))) / e.x, 0.0, 1.0) * on_ * open2);
      }
    }
  }
  // The pine: first its mirror image, then what lies on the water and the rock, and then itself.
  if (round_ > -0.42 && round_ < 0.56) for (int j = 0; j < ${2 * BUNDLES.length}; j++) {
    bool up_ = j >= ${BUNDLES.length};
    if (j == ${BUNDLES.length}) {
      c = c * (1.0 - pads.a) + pads;
      if (rockY > 0.0) lay(c, rock_.rgb, edge_);
    }
    int g = up_ ? j - ${BUNDLES.length} : j;
    vec3 past = cross(uBundle[g].xyz * vec3(1.0, up_ ? 1.0 : -1.0, 1.0) - eye_, way_);
    float ball = uBundle[g].w + (up_ ? 0.0 : 0.1 * blown);
    if (dot(past, past) > ball * ball * dot(way_, way_)) continue;
    for (int n = int(uSpan[g].x); n < int(uSpan[g].y); n++) {
    vec4 A = uRodA[n], B = uRodB[n];
    vec3 fold = vec3(1.0, up_ ? 1.0 : -1.0, 1.0), way = up_ ? way_ : vec3(way_.x + rip * blown * 0.016, way_.y, way_.z);
    vec4 hit = rodAt(way, A.xyz * fold, B.xyz * fold, vec2(A.w, B.w));
    float px = uPixel * hit.z / F_, y = eye_.y + way.y * hit.z;
    if (hit.y > px || hit.z < 0.5 || (up_ ? y < 0.0 || hit.z > rockR + 0.02 && rockY > 0.0 && edge_ > 0.5 : y > 0.0 || show < 0.01)) continue;
    // Where it broke off there is no more of it.
    if (g == 0 && dot((eye_ + way * hit.z) * fold - BROKE, SNAP) > 0.0) continue;
    float r = mix(A.w, B.w, hit.x), w = clamp(hit.w, -1.0, 1.0), len = dot((eye_ + way * hit.z) * fold, vec3(-0.76, -0.1, 0.64)) + 3.7 * float(g);
    vec3 stem = B.xyz - A.xyz, U = normalize(cross(stem, way));
    U *= U.y < 0.0 ? -1.0 : 1.0;
    // Bare wood that the weather has bleached. Its grain winds slowly round the stem, fine and faint, with a few long cracks that open
    // along it, and it is never one grey: silver on top, brown and damp below.
    float girth_ = asin(w) * r + len * 0.09, near_ = 1.0 - smoothstep(0.002, 0.009, px), tone = mottle(vec2(len * 1.9, girth_ * 6.0));
    float fibre = mix(noise(vec2(len * 2.6, girth_ * 42.0)), 0.6 * noise(vec2(len * 5.0, girth_ * 85.0)) + 0.4 * noise(vec2(len * 9.0, girth_ * 210.0)), near_), line = noise(vec2(len * 1.3 + 5.0, girth_ * 26.0));
    float crack = 0.7 * (1.0 - smoothstep(0.01, 0.045 + 2.0 * px, abs(line - 0.5))) * smoothstep(0.45, 0.7, noise(vec2(len * 1.6 + 30.0, girth_ * 5.0))) * step(0.03, r);
    vec3 N = normalize(U * (w + 0.35 * (fibre - 0.5) + 0.3 * (tone - 0.5)) - normalize(way) * sqrt(max(0.0, 1.0 - w * w)));
    vec3 wood = mix(vec3(0.6, 0.565, 0.53), vec3(0.94, 0.9, 0.84), 0.25 + 0.75 * tone) * (0.78 + 0.44 * fibre) * (1.0 - 0.62 * crack);
    wood = mix(wood, wood * vec3(0.72, 0.6, 0.48), smoothstep(0.1, -0.9, w) * 0.7);
    // A little of the bark is left near the foot, and moss has come up on it from the rock.
    float foot_ = smoothstep(0.13, 0.21, r), flake = smoothstep(0.56, 0.62, mottle(vec2(len * 4.0, girth_ * 13.0) + 9.0)) * foot_;
    wood = mix(wood, vec3(0.25, 0.18, 0.14) * (0.6 + 0.8 * mottle(vec2(len * 16.0, girth_ * 30.0))), 0.45 * flake);
    float mossy = foot_ * smoothstep(0.5, 0.62, mottle(vec2(len * 3.1, girth_ * 5.0) + 21.0) + 0.3 * (N.y - 0.7)) * uLand.y * (1.0 - uYear.x);
    wood = mix(wood, mix(vec3(0.14, 0.2, 0.06), vec3(0.28, 0.34, 0.1), noise(vec2(len, girth_) * 90.0)), 0.8 * mossy);
    wood *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.05, abs(y)));
    float direct = max(dot(N, lamp_), 0.0), round2 = 0.5 + 0.5 * w;
    vec3 ink = wood * (amb * (0.5 + 0.85 * round2 * round2 + 0.12 * N.y) + beam_ * (0.06 + 1.1 * direct) * (1.0 - 0.5 * veil));
    ink += glow_ * wood * (0.5 + 0.5 * fibre) * smoothstep(0.35, 0.95, dot(U * sign(w), lamp_) * abs(w)) * 1.3;
    ink = mix(ink, mix(mix(white, top * 1.15, 0.55), white, clamp(1.5 * direct, 0.0, 1.0)), uYear.x * smoothstep(0.35, 0.6, N.y + 0.3 * (fibre - 0.5)));
    hit.y += r * 0.16 * (noise(vec2(len * 7.0, sign(w) * 3.0 + 6.0)) - 0.4);
    lay(c, night_(ink) * (up_ ? 1.0 : 0.75), clamp(0.5 - hit.y / px, 0.0, 1.0) * (up_ ? 1.0 : show * 0.9));
    }
  }
  // Far to the sides there is nothing of the pine.
  else {
    c = c * (1.0 - pads.a) + pads;
    if (rockY > 0.0) lay(c, rock_.rgb, edge_);
  }
  if (round_ > 0.1 && round_ < 0.6) brokenAt(c, rockY > 0.0 && edge_ > 0.5 ? rockR : 1e4);
  return c;
}
//pine>
`;
