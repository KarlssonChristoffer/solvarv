import { CLOSE_UP } from "./scene-coat.js";
import { REYNARD } from "./scene-swim.js";
import { FOX_WAY } from "./swimmers.js";

const f = (v: number) => { const s = String(+v.toFixed(4)); return /[.e]/.test(s) ? s : `${s}.0`; };
const [A, B] = [FOX_WAY.from, FOX_WAY.to], LONG = Math.hypot(B[0] - A[0], B[1] - A[1]);

/** What lies on the frozen lake to the south: drifts that the wind has packed, a long ridge where the ice has cracked and been pushed
 *  up in slabs, and the tracks of a fox, and the fox itself when it comes by. It is worked out in metres, straight ahead to the south, and
 *  has the part of the birds' picture under the horizon that the swimming birds have in summer. It needs METRES and SWIMMERS before it. */
export const FROST = `
// Snow in the light: blue in the shade, and white or gold where a lamp lies on it.
vec3 snowy(float lit_, float toward) { return night_(mix(mix(white, top * 1.15, 0.55) * 0.94, white, clamp(lit_, 0.0, 1.0)) + glow_ * 0.5 * toward * clamp(lit_, 0.0, 1.0)); }
// Low drifts that far away: long backs across the wind, steep and blue on the side that is in the lee.
void drifts(inout vec4 c, float round_, float r, float n, float toward) {
  float x = (round_ + uHead.x * 0.22 * 1.7 / r) * r, wide = noise(vec2(x * 0.17 + n * 9.7, n * 2.3)), fine = noise(vec2(x * 0.75 + n * 5.1, n * 7.7));
  r += 1.6 * (noise(vec2(x * 0.13, n * 3.9 + 1.0)) - 0.5);
  float y = eye_.y + way_.y * r, px = uPixel * r / F_, tall = 0.34 * smoothstep(0.42, 0.85, wide) * (0.55 + 0.6 * fine);
  if (tall < 0.015 || y > tall + px || y < -0.35) return;
  float k = clamp(y / tall, 0.0, 1.0), slope = (noise(vec2(x * 0.17 + 0.12 + n * 9.7, n * 2.3)) - wide) * 6.0, line_ = noise(vec2(x * 0.9 + y * 7.0, y * 26.0 + n * 5.0));
  // The face of it is in the shade, and its brow catches the light. Lines from the wind run along it.
  float brow = smoothstep(0.62, 1.0, k + 0.16 * (line_ - 0.5)), lit_ = 0.08 + 0.85 * brow + 0.18 * (line_ - 0.5) + 0.3 * slope * clamp((lamp_.x - way_.x) * 2.5, -1.0, 1.0);
  float on = clamp(0.5 + (tall - y) / px, 0.0, 1.0) * smoothstep(-0.35, 0.25 * tall, y + 0.05 * line_) * smoothstep(0.015, 0.08, tall);
  lay(c, snowy(lit_, toward * brow), on * 0.92);
}
// A piece of the ridge: slabs of ice on edge, that lean on each other, with snow blown in between them.
void ridge(inout vec4 c, float round_, float n, float toward) {
  float bend = round_ * 1.6, r = 22.0 + 6.0 * sin(bend * 1.7 + 0.6) + 2.5 * sin(bend * 4.1) + 1.1 * n, y = eye_.y + way_.y * r, px = uPixel * r / F_;
  if (y > 1.5 || y < -0.3) return;
  float x = (round_ + uHead.x * 0.22 * 1.7 / r) * 25.0, high = smoothstep(0.22, 0.6, noise(vec2(x * 0.16 + 3.0, 2.0))) * smoothstep(1.35, 1.0, abs(round_));
  for (int j = -1; j < 2; j++) {
    float cell = floor(x * 1.35 + n * 0.41) + float(j), h = hash(vec2(cell, 5.0 + n)), k = hash(vec2(cell, 23.0 + n)), l = hash(vec2(cell, 41.0 + n));
    float tall = high * (0.3 + 1.0 * h * h), wide = 0.3 + 0.5 * k, lean = (l < 0.5 ? -1.0 : 1.0) * (0.25 + 1.1 * k);
    if (tall < 0.06) continue;
    vec2 q = vec2((x * 1.35 + n * 0.41 - cell - 0.5 - 0.5 * (k - 0.5)) / 1.35, y);
    q.x -= lean * q.y;
    // Straight broken edges: the top slopes, and one side is cut off.
    float d = max(max(abs(q.x) - wide * (0.5 - 0.22 * y / tall), y - tall - q.x * (k - 0.5) * 1.4), -y - 0.06);
    float on = clamp(0.5 - d / px, 0.0, 1.0);
    if (on < 0.004) continue;
    // Clear ice is blue green inside, brightest where the light comes through it at its edge. Snow lies on its upper edge.
    float edge_ = exp(d / 0.05), grain = noise(vec2(q.x * 9.0 + cell, q.y * 5.0));
    vec3 ice = night_(mix(vec3(0.3, 0.5, 0.6), vec3(0.72, 0.9, 0.95), 0.55 * edge_ + 0.6 * grain) * (amb * 1.15 + beam_ * (0.12 + 0.5 * step(0.5, l) * grain)) + glow_ * (0.12 + 0.75 * edge_) * toward * vec3(0.9, 0.95, 0.9));
    ice = mix(ice, snowy(0.75, toward), smoothstep(0.17, 0.06, tall + q.x * (k - 0.5) * 1.4 - y + 0.05 * grain));
    lay(c, ice, on);
  }
  // Snow has blown in at its foot.
  float heap = high * (0.12 + 0.16 * noise(vec2(x * 0.8, n * 3.0 + 8.0)));
  lay(c, snowy(0.25 + 0.6 * smoothstep(0.3, 1.0, y / max(heap, 0.01)), toward * 0.5), clamp(0.5 + (heap - y) / px, 0.0, 1.0) * smoothstep(-0.3, 0.0, y) * smoothstep(0.0, 0.1, high));
}
// The fox: red, with black stockings and a white tip to its tail, at a trot. q is in metres from under its middle, its nose to +x.
void fox(inout vec4 c, vec2 q, float o, float gait, float down) {
  float x = mix(0.4, 1.0, abs(o)) * (o < 0.0 ? -1.0 : 1.0), run = sin(gait), lift = max(0.0, cos(gait)) * 0.05, lift2 = max(0.0, -cos(gait)) * 0.05;
  vec3 red = mix(vec3(0.44, 0.24, 0.13), vec3(0.62, 0.3, 0.13), smoothstep(0.24, 0.4, q.y + 0.03 * noise(q * vec2(20.0, 45.0)))), dun = red * 0.55, sock = vec3(0.07, 0.05, 0.05), pale = vec3(0.86, 0.82, 0.76);
  q.x /= x;
  float s = 0.1 * run * (1.0 - down);
  // The legs on the far side, then those on this one.
  ink(c, sock, min(rod(q, vec2(0.2, 0.26), vec2(0.2 - s, 0.01 + lift), vec2(0.032, 0.018)), rod(q, vec2(-0.2, 0.26), vec2(-0.22 + s, 0.01 + lift2), vec2(0.036, 0.018))));
  // Its brush is as long as itself nearly, straight out behind.
  float tail = min(rod(q, vec2(-0.28, 0.34), vec2(-0.5, 0.29), vec2(0.035, 0.075)), rod(q, vec2(-0.5, 0.29), vec2(-0.74, 0.25), vec2(0.075, 0.03)));
  ink(c, red * 0.85, tail);
  mark(c, pale, max(tail, q.x + 0.62 + 0.03 * noise(q * 60.0)));
  ink(c, red, min(rod(q, vec2(-0.22, 0.335), vec2(0.2, 0.345), vec2(0.095, 0.105)), rod(q, vec2(0.2, 0.36), mix(vec2(0.36, 0.45), vec2(0.38, 0.24), down), vec2(0.09, 0.06))));
  mark(c, pale * 0.8, rod(q, vec2(0.0, 0.25), vec2(0.27, 0.29), vec2(0.02, 0.05)));
  ink(c, dun, min(rod(q, vec2(0.22, 0.28), vec2(0.22 + s, 0.16), vec2(0.045, 0.028)), rod(q, vec2(-0.21, 0.3), vec2(-0.21 - s * 0.6, 0.16), vec2(0.07, 0.03))));
  ink(c, sock, min(rod(q, vec2(0.22 + s, 0.17), vec2(0.22 + s, 0.01 + lift2), vec2(0.027, 0.02)), rod(q, vec2(-0.21 - s * 0.6, 0.17), vec2(-0.21 - s, 0.01 + lift), vec2(0.029, 0.02))));
  vec2 head = mix(vec2(0.4, 0.475), vec2(0.43, 0.2), down), nose = head + mix(vec2(0.15, -0.035), vec2(0.08, -0.13), down);
  ink(c, red, min(rod(q, head, nose, vec2(0.068, 0.018)), min(rod(q, head + vec2(-0.03, 0.04), head + vec2(-0.05, 0.125), vec2(0.03, 0.006)), rod(q, head + vec2(0.015, 0.045), head + vec2(0.01, 0.13), vec2(0.03, 0.006)))));
  mark(c, pale, rod(q, head + vec2(0.0, -0.045), nose + vec2(-0.01, -0.02), vec2(0.03, 0.01)));
  ink(c, sock, blob(q, nose, vec2(0.018)));
}
${CLOSE_UP}vec4 frost(vec2 at) {
  vec4 c = vec4(0.0);
  if (at.y > SHORE + 0.002) return c;
  stand(at, 0.5);
  lamps(0.5);
  float round_ = atan(way_.x, way_.z), m = way_.y, px;
  if (abs(round_) > 1.6) return c;
  float toward = exp(-abs(atan(lamp_.x, lamp_.z) - round_) * 1.6);
  for (int i = 0; i < 2; i++) ridge(c, round_, 1.0 - float(i), toward);
  for (int i = 0; i < 4; i++) drifts(c, round_, 18.0 - 2.6 * float(i), float(i), toward);
  // The fox goes the same way every time, and its prints lie there, one before the other.
  if (m < -0.03) {
    vec2 p = (eye_ - way_ * eye_.y / m).xz - vec2(${f(A[0])}, ${f(A[1])}), way = vec2(${f((B[0] - A[0]) / LONG)}, ${f((B[1] - A[1]) / LONG)});
    float s = dot(p, way), off = p.x * way.y - p.y * way.x - ${FOX_WAY.winds}, r = -eye_.y / m;
    px = uPixel * r / F_;
    if (s > 0.0 && s < ${f(LONG)} && abs(off) < 0.3) {
      float n = floor(s / 0.36), side = mod(n, 2.0) < 0.5 ? 0.035 : -0.035, far_ = px * r / eye_.y;
      vec2 g = vec2(s - (n + 0.5) * 0.36, off - side);
      // Which way each is drawn out: a pixel is much longer along the ice than it is wide.
      vec2 size = vec2(0.05, 0.04) + vec2(0.5 * mix(px, far_, abs(way.y)), 0.5 * mix(px, far_, abs(way.x)));
      float full = 0.05 * 0.04 / (size.x * size.y), print_ = exp(-dot(g / size, g / size)) * min(1.0, 0.4 + full);
      lay(c, snowy(0.0, 0.0) * 0.5, 0.95 * print_);
      lay(c, snowy(1.0, toward), 0.35 * exp(-dot((g + vec2(0.0, 0.045)) / size, (g + vec2(0.0, 0.045)) / size)) * full);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (float(i) >= uSwims) break;
    vec4 F = uSwimA[i], G = uSwimB[i];
    vec2 q = (vec2(at.x * uWide, at.y) - F.xy) / F.z;
    if (max(abs(q.x), abs(q.y)) > 1.0) continue;
    lap = uPixel / F.z * 1.2;
    // Its shadow, on the side that the lamp is not.
    lay(c, snowy(0.0, 0.0) * 0.72, 0.6 * exp(-pow(q.x / 0.42, 2.0) - pow((q.y + 0.03) / 0.045, 2.0)) * G.w);
    float closer = close_up();
    vec4 one_ = vec4(0.0);
    // Close up it is drawn by a program of its own, see CLOSE_FOX.
    if (closer < 1.0) {
      fox(one_, q, cos(F.w), G.z * uSwimC[i], G.y);
      vec3 stuff = one_.rgb / max(one_.a, 0.004);
      lay(c, night_(stuff * (amb * 1.2 + beam_ * (0.2 + 0.5 * smoothstep(0.2, 0.5, q.y))) + glow_ * stuff * 1.4 * smoothstep(0.3, 0.5, q.y) * toward), one_.a * G.w * (1.0 - closer));
    }
  }
  // Far to the sides it thins out, and does not end at a line.
  return c * uLand.x * uYear.x * smoothstep(1.6, 1.3, abs(round_));
}
`;
/** The fox close up, laid over the picture of the ice, which it reads from uFowl. */
export const CLOSE_FOX = REYNARD + `// Snow in the light: blue in the shade, and white or gold where a lamp lies on it.
vec3 snowy(float lit_, float toward) { return night_(mix(mix(white, top * 1.15, 0.55) * 0.94, white, clamp(lit_, 0.0, 1.0)) + glow_ * 0.5 * toward * clamp(lit_, 0.0, 1.0)); }
void main() {
  vec4 c = texelFetch(uFowl, ivec2(gl_FragCoord.xy), 0);
  float closer = close_up();
  oColour = c;
  if (vAt.y > SHORE + 0.002 || closer <= 0.0) return;
  for (int i = 0; i < 2; i++) {
    if (float(i) >= uSwims) break;
    vec4 F = uSwimA[i], G = uSwimB[i];
    vec2 q = (vec2(vAt.x * uWide, vAt.y) - F.xy) / F.z;
    if (max(abs(q.x), abs(q.y)) > 1.0) continue;
    hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
    light();
    stand(vAt, 0.5);
    lamps(0.5);
    lap = uPixel / F.z * 1.2;
    float round_ = atan(way_.x, way_.z), toward = exp(-abs(atan(lamp_.x, lamp_.z) - round_) * 1.6), ice = uLand.x * uYear.x * smoothstep(1.6, 1.3, abs(round_));
    vec4 one_ = vec4(0.0);
    float glint = 0.0;
    face_ = vec2(cos(F.w), sin(F.w)); nap_ = vec3(0.0, 0.0, 1.0);
    reynard(one_, q, G.z * uSwimC[i], step(0.1, G.z), G.y, glint);
    vec3 stuff = one_.rgb / max(one_.a, 0.004), n = normalize(nap_);
    // Light from the sun or the moon, from the sky, and up from the snow, which is nearly as bright. The side to the lamp shines at its edge.
    vec3 out_ = vec3(n.x * cos(round_) - n.z * sin(round_), n.y, -n.z * cos(round_) - n.x * sin(round_));
    float on_ = dot(out_, lamp_), rim = smoothstep(0.45, 0.95, 1.0 - n.z) * smoothstep(-0.1, 0.7, on_);
    vec3 col = stuff * (amb * (1.02 + 0.2 * n.y) + beam_ * (0.16 + 0.75 * max(on_, 0.0) + 0.16 * max(-n.y, 0.0))) + glow_ * (stuff * 1.1 + 0.03) * rim * (0.35 + toward);
    col = mix(night_(col), low * 0.85 + amb * 0.6 + beam_ * 0.35, min(glint, 1.0) * 0.85);
    lay(c, col, one_.a * G.w * closer * ice);
    // Where it digs its nose is in the snow, and some of that lies heaped before it.
    vec2 heap = (q - vec2(0.53 * face_.x, 0.0)) / vec2(0.1, 0.036 + 0.016 * noise(vec2(q.x * 40.0, 3.0)));
    lay(c, snowy(0.25 + 0.6 * smoothstep(0.2, 1.0, heap.y), toward * 0.5), smoothstep(1.0, 0.7, length(heap)) * smoothstep(-0.55, 0.05, heap.y) * G.y * G.w * closer * ice);
  }
  oColour = c;
}
`;
