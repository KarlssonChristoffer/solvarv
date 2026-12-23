/** The animals close up are drawn by programs of their own, over the simple ones: each program is small, as Firefox on Windows stands still for as
 *  long as one takes to build. uFine is 1 once all of them can be drawn with. Until then the simple animals stay also close up. */
export const CLOSE_UP = `uniform float uFine;
// How far one has zoomed in: 0 for the whole picture, where the animals are drawn as simply as they always were, and 1 close up.
float close_up() { return smoothstep(1.2, 1.55, uDot / uPixel) * uFine; }
`;
/** What the animals are made of when one has zoomed in on them: bodies that are round and take the light on one side, feathers that lie over
 *  each other like the tiles of a roof, and heads that turn. All of the scenes with animals share it. It needs `lay` and `hash` before it.
 *
 *  A body is put together of round parts with `flesh`, which grow into each other, and is then painted with `skin_`. That leaves in `nap_` which
 *  way the surface there is turned: to the right, up, and toward the eye. */
export const COAT = CLOSE_UP + `vec3 nap_ = vec3(0.0, 0.0, 1.0);
vec3 pile_ = vec3(0.0);
// Another part of the body, round at both ends and as thick as ends says there. soft is how sharp the folds between the parts are.
void flesh(vec2 q, vec2 a, vec2 b, vec2 ends, float soft) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / max(dot(v, v), 1e-6), 0.0, 1.0), r = mix(ends.x, ends.y, t);
  w -= v * t;
  pile_ += vec3(w / r, 1.0) * exp(clamp((r - length(w)) * soft, -30.0, 30.0));
}
// How far off the edge of all those parts it is, below 0 inside. The next body starts anew.
float skin_(inout vec4 c, vec3 stuff, float soft, float rough, float px) {
  float d = -log(max(pile_.z, 1e-12)) / soft + rough, on = clamp(0.5 - d / px, 0.0, 1.0);
  vec2 n = pile_.xy / max(pile_.z, 1e-12);
  float l = min(dot(n, n), 0.98);
  if (on > 0.0) nap_ = mix(nap_, vec3(n, sqrt(1.0 - l)), on);
  lay(c, stuff, on);
  pile_ = vec3(0.0);
  return d;
}
// Feathers in rows, each row over the next. p goes along them and across them, 1 for each. Gives how far it is to the feather's own tip, how far
// out from its shaft, -1 to 1, its own number, and how much light the one over it lets in.
vec4 plume(vec2 p) {
  float k = floor(p.x), f = p.x - k, a = fract(p.y + 0.5 * mod(k - 1.0, 2.0)) * 2.0 - 1.0, b = fract(p.y + 0.5 * mod(k, 2.0)) * 2.0 - 1.0;
  float over_ = 0.62 * (1.0 - a * a), own = floor(p.y + 0.5 * mod(k, 2.0));
  if (f < over_) return vec4(over_ - f, a, hash(vec2(floor(p.y + 0.5 * mod(k - 1.0, 2.0)) + 40.0, k + 39.0)), 1.0);
  return vec4(1.0 + 0.62 * (1.0 - b * b) - f, b, hash(vec2(own + 40.0, k + 40.0)), smoothstep(0.0, 0.3, f - over_));
}
// What something does for so many seconds and then does otherwise: a number for now, -1 to 1, that goes over to the next in a moment.
float mood_(float every, float salt) {
  float n = floor(uTime / every), k = smoothstep(0.0, 0.4, uTime - n * every);
  return mix(hash(vec2(mod(n - 1.0 + floor(3600.0 / every), 256.0), salt)), hash(vec2(mod(n, 256.0), salt)), k) * 2.0 - 1.0;
}
// Something it does now and then, 0 to 1: once in so many seconds at most, for part of them.
float now_(float every, float salt, float often, float part) {
  float n = floor(uTime / every), f = uTime / every - n;
  return step(hash(vec2(mod(n, 256.0), salt)), often) * smoothstep(0.0, 0.09, f) * smoothstep(part, part - 0.09, f);
}
// The way from a to b as measured along it and across it.
vec2 along_(vec2 q, vec2 a, vec2 b) { vec2 v = normalize(b - a), w = q - a; return vec2(dot(w, v), w.y * v.x - w.x * v.y); }
`;
