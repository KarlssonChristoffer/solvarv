/** The shore to the west-south-west, at one's feet: a shelf of bare granite that slopes into the lake, an old pine that has
 *  fallen from it and lies silver grey with its top in the water, water lilies in its lee and a bed of reeds beyond.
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

/** The rock, as smooth backs that the ice has worn: to the right and straight ahead of one, half as wide that way and that way,
 *  and how high. It goes on down under the water. From the nearest. */
export const BACKS = [
  [1.55, 4.1, 3.1, 1.75, 0.5],
  [3.6, 5.9, 2.6, 1.5, 0.62],
  [-1.15, 5.15, 1.25, 0.7, 0.2],
  [1.1, 6.7, 1.3, 0.6, 0.26],
  [5.4, 8.4, 2.3, 1.1, 0.4],
  [-2.9, 9.2, 0.9, 0.55, 0.24],
];
type P3 = [number, number, number];
/** The fallen pine: where its root, its bends and its top are, to the right, up and ahead, and how thick it is there. */
export const FALLEN: { at: P3; thick: number }[] = [
  { at: [2.35, 0.72, 5.75], thick: 0.19 },
  { at: [0.5, 0.62, 7.2], thick: 0.155 },
  { at: [-1.5, 0.36, 8.7], thick: 0.115 },
  { at: [-3.5, -0.12, 10.1], thick: 0.055 },
];
const along = (k: number): { at: P3; thick: number } => {
  const s = Math.min(k * 3, 2.9999), i = Math.floor(s), f = s - i, a = FALLEN[i]!, b = FALLEN[i + 1]!;
  return { at: a.at.map((v, n) => v + (b.at[n]! - v) * f) as P3, thick: a.thick + (b.thick - a.thick) * f };
};
/** What is left of its boughs: where along the stem, and how far its elbow and its end are from there. */
export const BOUGHS: [number, P3, P3][] = [
  [0.34, [-0.05, 0.16, 0.04], [-0.12, 0.3, 0.05]],
  [0.42, [-0.1, 0.5, 0.1], [-0.62, 0.86, 0.2]],
  [0.5, [0.12, -0.12, -0.32], [-0.12, -0.55, -0.62]],
  [0.56, [-0.05, 0.62, -0.12], [-0.42, 1.18, -0.2]],
  [0.63, [-0.02, 0.2, -0.02], [-0.1, 0.36, 0.0]],
  [0.68, [-0.26, 0.22, 0.2], [-0.92, 0.66, 0.36]],
  [0.76, [0.06, 0.46, -0.16], [-0.3, 0.98, -0.36]],
  [0.83, [-0.2, 0.22, 0.06], [-0.66, 0.74, 0.1]],
  [0.89, [0.02, 0.32, -0.1], [-0.2, 0.66, -0.16]],
  [0.95, [-0.16, 0.16, 0.0], [-0.46, 0.5, 0.05]],
];
/** Its roots, torn up with it, in a wheel across the foot of the stem: which way each goes, in turns from straight up, how long
 *  it is in metres, how far it winds to the side on its way, and how thick it is. */
export const ROOTS: [number, number, number, number][] = [
  [0.02, 0.62, 0.5, 0.05], [0.1, 0.36, -0.7, 0.036], [0.17, 0.8, -0.35, 0.055], [0.27, 0.5, 0.6, 0.045], [0.36, 0.34, -0.5, 0.04],
  [0.62, 0.42, 0.5, 0.045], [0.71, 0.72, -0.55, 0.055], [0.8, 0.4, 0.75, 0.036], [0.9, 0.85, 0.4, 0.05],
];
const rootsAt = (): [P3, P3, number][] => ROOTS.map(([turn, long, wind, thick]) => {
  // Across the stem, which lies toward the left and away: up, and to the side.
  const on = (t: number, l: number, back: number): P3 => { const u = Math.cos(t * 2 * Math.PI) * l, v = Math.sin(t * 2 * Math.PI) * l; return [0.62 * v + 0.78 * back, u, 0.78 * v - 0.62 * back]; };
  return [on(turn - wind * 0.06, long * 0.62, 0.2), on(turn + wind * 0.16, long * (1 - 0.35 * Math.abs(wind)), 0.12 + 0.45 * wind * long), thick];
});
type Rod = { a: P3; b: P3; from: number; to: number };
/** A root or a bough, which bends all the way from the stem to its end, in so many pieces. */
const bent = (at: P3, m: P3, e: P3, from: number, to: number, pieces: number): Rod[] => {
  const on = (u: number) => at.map((v, n) => v + 2 * u * (1 - u) * m[n]! + u * u * e[n]!) as P3, thick = (u: number) => from + (to - from) * u;
  return Array.from({ length: pieces }, (_, i) => ({ a: on(i / pieces), b: on((i + 1) / pieces), from: thick(i / pieces), to: thick((i + 1) / pieces) }));
};
/** Every piece of it as a round rod that gets thinner. */
export const RODS: Rod[] = [
  ...FALLEN.slice(1).map((p, i) => ({ a: FALLEN[i]!.at, b: p.at, from: FALLEN[i]!.thick, to: p.thick })),
  // The stem is widest at its foot, where the roots go out from it.
  { a: [2.0, 0.7, 6.02], b: [2.42, 0.73, 5.7], from: 0.185, to: 0.25 },
  ...rootsAt().flatMap(([m, e, thick]) => bent(FALLEN[0]!.at, m, e, thick * 1.2, thick * 0.12, 3)),
  ...BOUGHS.flatMap(([k, m, e]) => { const { at, thick } = along(k); return bent(at, m, e, Math.min(0.045, thick * 0.34), 0.006, 3); }),
];

/** The same pieces in bundles that lie close together: the stem, then each root and each bough. A ball round every bundle, its middle and
 *  how far out it goes, says at once which of them a pixel has nothing of, so it need not try all their pieces. */
export const BUNDLES = Array.from({ length: 1 + (RODS.length - 4) / 3 }, (_, i) => {
  const from = i ? 1 + 3 * i : 0, to = i ? from + 3 : 4, ends = RODS.slice(from, to).flatMap((r) => [{ at: r.a, thick: r.from }, { at: r.b, thick: r.to }]);
  const mid = [0, 1, 2].map((n) => (Math.min(...ends.map((e) => e.at[n]!)) + Math.max(...ends.map((e) => e.at[n]!))) / 2) as P3;
  return { from, to, mid, out: Math.max(...ends.map((e) => Math.hypot(...e.at.map((v, n) => v - mid[n]!)) + e.thick)) + 0.03 };
});

const step = (from: number, to: number, v: number) => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };
/** How high the rock is at a place, in metres over the water, without its cracks: as `rockOf` in the program. */
export function rockOf(x: number, z: number): number {
  let h = -3;
  for (const [cx, cz, rx, rz, tall] of BACKS as [number, number, number, number, number][]) {
    const u = (x - cx + 0.16 * Math.sin(z * 2.3 + cx)) / rx, v = (z - cz + 0.12 * Math.sin(x * 2.9 + cz)) / rz;
    const one = tall * (1 - 1.35 * (u * u + v * v)), k = Math.max(0.14 - Math.abs(h - one), 0) / 0.14;
    h = Math.max(h, one) + k * k * 0.035;
  }
  const bed = h * 6.5 + 0.35 * Math.sin(x * 1.7 + z * 0.6), part = bed - Math.floor(bed);
  return h + (h > 0.05 ? (step(0.32, 0.68, part) - part) * 0.085 * step(0.05, 0.16, h) : 0);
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
  float up_ = radians(max((l.y - SHORE) / (uCeil - SHORE) * uTop, 0.0)), aside = (l.x - 0.5) * uWide / F_ + (fract(turnAt(0.5) - mid + 0.5) - 0.5) * TAU;
  lamp_ = vec3(sin(aside) * cos(up_), sin(up_) + 0.02, cos(aside) * cos(up_));
  low_ = smoothstep(-1.5, 0.5, a) * (1.0 - smoothstep(9.0, 26.0, a)) * (1.0 - 0.8 * hidden) * (1.0 - 0.85 * veil);
  vec3 silver = mix(uNight * 0.4 + 0.45, vec3(0.80, 0.86, 0.96), 0.65) * uLuna.z * (1.0 - day) * (1.0 - 0.8 * veil);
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
};
export const BRINK = list("vec4", "BACK", BACKS.map((b) => b.slice(0, 4))) + "const float TALL[" + BACKS.length + "] = float[" + BACKS.length + "](" + BACKS.map((b) => f(b[4]!)).join(", ") + ");\n" +
"uniform vec4 uRodA[" + RODS.length + "], uRodB[" + RODS.length + "], uBundle[" + BUNDLES.length + "];\n" + `
// The noise lies in squares. Two of them, turned from each other, show none.
const mat2 AWRY = mat2(0.82, 0.572, -0.572, 0.82);
float mottle(vec2 p) { return 0.55 * noise(AWRY * p) + 0.45 * noise(p.yx * 1.83 * AWRY + 5.3); }
float rockOf(vec2 p) {
  float h = -3.0;
  for (int i = 0; i < ${BACKS.length}; i++) {
    vec4 b = BACK[i];
    vec2 q = (p - b.xy + vec2(0.16 * sin(p.y * 2.3 + b.x), 0.12 * sin(p.x * 2.9 + b.y))) / b.zw;
    float one_ = TALL[i] * (1.0 - 1.35 * dot(q, q)), k = max(0.14 - abs(h - one_), 0.0) / 0.14;
    h = max(h, one_) + k * k * 0.035;
  }
  // It split in level beds, and the edges of them show as low steps.
  float bed_ = h * 6.5 + 0.35 * sin(p.x * 1.7 + p.y * 0.6), in_ = fract(bed_);
  return h + (h > 0.05 ? (smoothstep(0.32, 0.68, in_) - in_) * 0.085 * smoothstep(0.05, 0.16, h) : 0.0);
}
// Long cracks across the rock, 0 to 1, as wide as a pixel at least.
float cracks(vec2 p, float px) {
  float bend = 0.5 * noise(p * 0.8) + 0.1 * noise(AWRY * p * 4.0), u = p.x * 0.42 + p.y * 0.16 + bend, v = p.y * 0.62 - p.x * 0.2 - 0.8 * bend;
  vec2 far_ = vec2(abs(fract(u) - 0.5) / 0.45, abs(fract(v) - 0.5) / 0.65);
  float w = 0.02 + 0.8 * px;
  return max(1.0 - smoothstep(0.4 * w, 1.6 * w, far_.x), (1.0 - smoothstep(0.3 * w, 1.2 * w, far_.y)) * smoothstep(0.35, 0.6, noise(p * 0.7 + 9.0)));
}
// The rock at a place on it. px is how large a pixel is there.
vec3 stoneAt(vec2 p, float h, float px, float under_) {
  float e = 0.05, fade = 1.0 - smoothstep(0.004, 0.02, px);
  vec2 slope = vec2(rockOf(p + vec2(e, 0.0)) - h, rockOf(p + vec2(0.0, e)) - h) / e;
  float grain = mottle(p * 0.9), rough = mottle(p * 3.6 + 7.0), fine = mottle(p * 19.0), grit = mix(0.5, noise(AWRY * p * 110.0), fade);
  vec2 bump = vec2(mottle(p * 3.6 + vec2(7.3, 7.0)) - rough, mottle(p * 3.6 + vec2(7.0, 7.3)) - rough) * 1.1 + vec2(mottle(p * 19.0 + vec2(0.4, 0.0)) - fine, mottle(p * 19.0 + vec2(0.0, 0.4)) - fine) * 0.8 * fade;
  vec3 N = normalize(vec3(-slope - bump, 1.0)).xzy;
  float crack = cracks(p, px);
  // Grey granite with red in it, speckled with black and white.
  vec3 stone = mix(vec3(0.47, 0.45, 0.44), vec3(0.62, 0.49, 0.43), smoothstep(0.35, 0.65, grain + 0.2 * (fine - 0.5))) * (0.62 + 0.3 * rough + 0.25 * fine + 0.35 * (grit - 0.5));
  // Lichen in round patches with a pale rim, grey green, and a few yellow.
  float spots = mottle(p * 2.3 + 17.0) + 0.3 * (fine - 0.5), dry = smoothstep(0.1, 0.24, h);
  stone = mix(stone, mix(vec3(0.5, 0.54, 0.43), vec3(0.68, 0.52, 0.18), smoothstep(0.62, 0.72, noise(p * 1.7 + 3.0))) * (0.75 + 0.5 * fine), 0.7 * dry * smoothstep(0.52, 0.57, spots));
  stone *= 1.0 - 0.7 * crack;
  // Moss and crowberry in the cracks and the hollows high up, where there is some soil, soft and with a depth of its own.
  float soft_ = mottle(p * 34.0), moss = smoothstep(0.5, 0.6, mottle(p * 1.2 + 31.0) + 0.22 * crack + 0.3 * (rough - 0.5) + 0.22 * (soft_ - 0.5) - 0.02) * smoothstep(0.2, 0.34, h) * uLand.y;
  vec3 green = mix(mix(vec3(0.15, 0.21, 0.06), vec3(0.3, 0.36, 0.1), soft_), mix(vec3(0.34, 0.15, 0.1), vec3(0.3, 0.24, 0.12), soft_), 0.75 * max(uYear.y, uYear.z) * smoothstep(0.4, 0.6, rough)) * (0.55 + 0.75 * soft_);
  stone = mix(stone, green, moss);
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.4 * moss));
  // Always wet along the water, and dark there.
  float wet = 1.0 - smoothstep(0.02, 0.13, h + 0.05 * (rough - 0.5));
  stone *= 1.0 - 0.62 * wet;
  float direct = max(dot(N, lamp_), 0.0);
  vec3 ink = stone * (amb * (0.55 + 0.5 * N.y) * (1.0 - 0.3 * low_) + beam_ * 1.15 * direct * (1.0 - 0.6 * veil));
  // Wet or worn, it gives back a little of the sky toward a low lamp.
  ink += beam_ * (0.05 + 0.3 * wet) * pow(max(dot(N, normalize(lamp_ - normalize(way_))), 0.0), 24.0) * (1.0 - moss);
  float snowy = uYear.x * smoothstep(0.35, 0.6, N.y - 0.35 + 0.3 * (grain - 0.5) + 0.25 * (rough - 0.5) + 0.2 * crack) * smoothstep(-0.02, 0.05, h);
  vec3 shade = mix(white, top * 1.15, 0.55);
  ink = mix(ink, mix(shade * (0.78 + 0.22 * fine), white, clamp(1.5 * direct, 0.0, 1.0)), snowy);
  // The pine lies on it and keeps the light of the sky from it, most close by.
  vec2 v = uRodB[0].xz - uRodA[0].xz, w = p - uRodA[0].xz;
  float t = clamp(dot(w, v) / dot(v, v), -0.05, 1.0), off = length(w - v * t);
  ink *= 1.0 - 0.6 * exp(-off * off / 0.06) * smoothstep(0.75, 0.1, mix(uRodA[0].y, uRodB[0].y, t) - h);
  return night_(ink) * (1.0 - 0.3 * under_);
}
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
vec4 brink(vec2 at) {
  vec4 c = vec4(0.0);
  stand(at, ${f(BRINK_AT)});
  lamps(${f(BRINK_AT)});
  float round_ = atan(way_.x, way_.z), open_ = 1.0 - uLand.x, still_ = open_ * open_ * mix(0.88, 0.5, smoothstep(0.02, 0.6, uFall.z)) * (1.0 - 0.3 * uFall.x);
  float m = way_.y, rw = m < -0.02 ? -eye_.y / m : 1e4;
  vec2 lake = (eye_ + way_ * min(rw, 60.0)).xz;
  // Ripples move what the water mirrors, and here and there show the sky instead of it.
  float rip = rw < 60.0 ? noise(vec2(lake.x * 1.6 + 4.0, lake.y * 5.0 - steadily(40.0))) - 0.5 : 0.0, blown = 0.25 + 1.6 * uFall.z;
  float show = still_ * (1.0 - 0.6 * smoothstep(0.1, 0.4, rip * blown * 1.6));
  float rockR = 1e4, rockY = 0.0;
  vec3 rock_ = vec3(0.0);
  vec4 pads = vec4(0.0);
  float pw = uPixel * rw / F_;
  // The reeds stand further off than the rock and the pine, the farthest first.
  if (round_ < -0.2 && uLand.y > 0.0) for (int i = 0; i < 6; i++) reedsAt(c, round_ + rip * blown * 0.012 * step(m, -eye_.y / (11.2 - float(i) * 0.62)), 11.2 - float(i) * 0.62, float(i), show * 0.8);
  if (m < -0.02) {
    // The rock: one goes along the way one looks until one is under it. Where that comes to the water it goes on upward, as
    // what is mirrored there is what stands beyond, the other way up.
    float from = max((eye_.y - 0.72) / -m, 2.2), to = min((eye_.y + 0.72) / -m, 13.0), was = 1.0, rl = from;
    // Only on the stretch of the way that goes by a back of the rock is there anything to look for.
    float near_ = 1e3, past_ = 0.0;
    if (from < 11.0) for (int i = 0; i < ${BACKS.length}; i++) {
      vec4 b = BACK[i];
      vec2 v = b.xy - eye_.xz;
      float along_ = dot(v, way_.xz), out_ = 0.87 * max(b.z, b.w) + 0.35, aside_ = v.x * way_.z - v.y * way_.x, half_ = out_ * out_ - aside_ * aside_;
      if (half_ > 0.0) { half_ = sqrt(half_); near_ = min(near_, along_ - half_); past_ = max(past_, along_ + half_); }
    }
    from = max(from, near_); to = min(to, past_); rl = from;
    if (from < 11.0 && from < to) for (int i = 0; i < 22; i++) {
      float r = mix(from, to, (float(i) + 0.5) / 22.0), y = eye_.y + m * r;
      vec3 w = y < 0.0 ? normalize(vec3(way_.x + rip * blown * 0.03, 0.0, way_.z)) : way_;
      float gap = abs(y) - rockOf((eye_ + w * r).xz);
      if (gap < 0.0) { rockR = mix(rl, r, was / (was - gap)); break; }
      was = gap; rl = r;
    }
    float h0 = rw < 14.0 ? rockOf(lake) : -3.0;
    if (rw < 14.0) {
      // Close by the rock one sees it go on down under the water, brown and then green, until it is lost.
      float sees = exp(min(h0, 0.0) * 5.0) * open_ * smoothstep(0.12, 0.34, -m);
      vec3 bed_ = mix(vec3(0.3, 0.24, 0.13), vec3(0.08, 0.13, 0.09), smoothstep(0.0, 0.5, -h0)) * (0.6 + 0.5 * noise(lake * 5.0)) * (amb * 0.8 + beam_ * 0.4 * max(lamp_.y, 0.0));
      if (h0 < 0.0) lay(c, night_(bed_), 0.75 * sees);
    }
    if (rockR < 1e3) {
      rockY = eye_.y + m * rockR;
      vec2 p = (eye_ + (rockY < 0.0 ? normalize(vec3(way_.x + rip * blown * 0.03, 0.0, way_.z)) : way_) * rockR).xz;
      rock_ = stoneAt(p, abs(rockY), uPixel * rockR / F_, step(rockY, 0.0));
      if (rockY < 0.0) lay(c, rock_, show * (1.0 - 0.4 * smoothstep(0.0, 0.6, -rockY)));
    }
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
      if (rockY > 0.0) c = vec4(rock_, 1.0);
    }
    int g = up_ ? j - ${BUNDLES.length} : j;
    vec3 past = cross(uBundle[g].xyz * vec3(1.0, up_ ? 1.0 : -1.0, 1.0) - eye_, way_);
    float ball = uBundle[g].w + (up_ ? 0.0 : 0.1 * blown);
    if (dot(past, past) > ball * ball * dot(way_, way_)) continue;
    for (int n = g == 0 ? 0 : 1 + 3 * g; n < 4 + 3 * g; n++) {
    vec4 A = uRodA[n], B = uRodB[n];
    vec3 fold = vec3(1.0, up_ ? 1.0 : -1.0, 1.0), way = up_ ? way_ : vec3(way_.x + rip * blown * 0.016, way_.y, way_.z);
    vec4 hit = rodAt(way, A.xyz * fold, B.xyz * fold, vec2(A.w, B.w));
    float px = uPixel * hit.z / F_, y = eye_.y + way.y * hit.z;
    if (hit.y > px || hit.z < 0.5 || (up_ ? y < 0.0 || hit.z > rockR + 0.02 && rockY > 0.0 : y > 0.0 || show < 0.01)) continue;
    float r = mix(A.w, B.w, hit.x), w = clamp(hit.w, -1.0, 1.0), len = dot(mix(A.xyz, B.xyz, hit.x), vec3(-0.74, 0.7, 0.6)) + step(3.5, float(n)) * floor(float(n) * 0.5) * 3.7;
    vec3 stem = B.xyz - A.xyz, U = normalize(cross(stem, way));
    U *= U.y < 0.0 ? -1.0 : 1.0;
    vec3 N = U * w - normalize(way) * sqrt(max(0.0, 1.0 - w * w));
    // Bare wood that the weather has bleached: silver, with long dark splits that go a little round the stem, and here and there a last piece of red bark.
    float girth_ = asin(w) * r, fibre = noise(vec2(len * 3.0, (girth_ + len * 0.05) * 90.0)), split_ = noise(vec2(len * 1.3 + 5.0, (girth_ + len * 0.05) * 34.0)), bark = smoothstep(0.7, 0.78, noise(vec2(len * 1.7, girth_ * 7.0 + 3.0)) + 0.35 * (fibre - 0.5)) * step(0.1, r);
    vec3 wood = mix(vec3(0.66, 0.645, 0.62), vec3(0.92, 0.88, 0.81), fibre) * (1.0 - 0.6 * smoothstep(0.62, 0.74, split_));
    wood = mix(wood, vec3(0.34, 0.2, 0.13) * (0.6 + 0.8 * fibre), bark);
    wood *= 1.0 - 0.55 * (1.0 - smoothstep(0.0, 0.09, abs(y)));
    float direct = max(dot(N, lamp_), 0.0);
    vec3 ink = wood * (amb * (0.85 + 0.35 * N.y) + beam_ * (0.12 + 1.05 * direct) * (1.0 - 0.5 * veil));
    ink += glow_ * (0.35 + 0.65 * fibre) * smoothstep(0.35, 0.95, dot(U * sign(w), lamp_) * abs(w));
    ink = mix(ink, mix(mix(white, top * 1.15, 0.55), white, clamp(1.5 * direct, 0.0, 1.0)), uYear.x * smoothstep(0.35, 0.6, N.y + 0.3 * (fibre - 0.5)));
    lay(c, night_(ink) * (up_ ? 1.0 : 0.75), clamp(0.5 - hit.y / px, 0.0, 1.0) * (up_ ? 1.0 : show * 0.9));
    }
  }
  // Far to the sides there is nothing of the pine.
  else {
    c = c * (1.0 - pads.a) + pads;
    if (rockY > 0.0) c = vec4(rock_, 1.0);
  }
  return c;
}
`;
