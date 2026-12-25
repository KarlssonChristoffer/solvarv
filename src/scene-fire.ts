/** The camp's fire: the flames, the embers, the sparks, the smoke and the air that glows round it. It is a
 *  program of its own, which `GROVE` lays in among the camp and what grows there. It needs WORLD, LIGHT and
 *  GUSTS from the day's scene before it. */
export const FIRE = `// Noise in three directions: slices of the flat one, faded into each other.
float solid(vec3 p) {
  float z = floor(p.z), w = p.z - z;
  return mix(noise(p.xy + z * vec2(37.0, 17.0)), noise(p.xy + (z + 1.0) * vec2(37.0, 17.0)), w * w * (3.0 - 2.0 * w));
}
// How much burning gas one looks through at f, metres from the middle of the fire: x is how much light it
// gives, y how much of that is low down, where it is bluer. It is a body in the round, looked through
// step by step, so tongues pass in front of and behind each other and no part of it has an outline.
vec2 burning(vec2 f, float lean, float burn) {
  vec2 got = vec2(0.0);
  float tall = 1.5 * burn * (1.0 - 0.25 * abs(lean)) * (0.88 + 0.24 * noise(vec2(steadily(130.0), 21.0)));
  // No two pixels begin at the same depth, or the steps would show as layers.
  float from_ = hash(gl_FragCoord.xy * 0.37);
  for (int i = 0; i < 15; i++) {
    vec3 p = vec3(f.x, f.y, ((float(i) + from_) / 15.0 - 0.5) * 0.96);
    float h = p.y / tall, up_ = min(h, 1.3);
    p.x -= lean * (0.42 * up_ + 0.42 * up_ * up_);
    // The whole column sways, more the higher up, and is drawn in over the wood as the air rushes in.
    p.xz += (vec2(solid(vec3(p.x * 1.7, p.y * 1.5 - steadily(210.0), p.z * 1.7)), solid(vec3(p.x * 1.7 + 40.0, p.y * 1.5 - steadily(190.0), p.z * 1.7 + 9.0))) - 0.5) * 0.75 * smoothstep(0.05, 1.0, h);
    float r = length(p.xz);
    // Every place in the bed has a tongue of its own, that grows and sinks back.
    float own = tall * (0.5 + 0.95 * noise(p.xz * 5.5 + vec2(60.0, steadily(120.0)))) * (1.0 - 0.4 * smoothstep(0.12, 0.4, r)), k = p.y / own;
    if (r > 0.52 || k > 1.9) continue;
    // Threads of fire run up through it, and tear the tips off.
    float n = solid(vec3(p.x * 7.0, p.y * 2.7 - steadily(560.0), p.z * 7.0)), n2 = solid(vec3(p.x * 17.0, p.y * 6.5 - steadily(1180.0), p.z * 17.0));
    float d = 0.92 - r / (0.39 + 0.05 * smoothstep(0.0, 0.3, p.y)) - 0.8 * k + (n * 0.72 + n2 * 0.28 - 0.5) * (0.7 + 1.5 * min(k, 1.2));
    d = smoothstep(0.0, 0.55, d) * (0.45 + 0.9 * n) * smoothstep(-0.02, 0.24, p.y + 0.1 * n);
    got += d * vec2(mix(1.25, 0.6, min(k, 1.0)), 1.0 - smoothstep(0.08, 0.3, p.y));
  }
  return got / 15.0;
}
void main() {
  oColour = vec4(0.0);
  if (uLand.y * (1.0 - uLand.w) < 0.5) return;
  // By the place in metres from the middle of it. Away from it there is nothing to work out.
  float X0 = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND, metre = HEARTH_DEEP / 1.7;
  vec2 f = vec2(X0 + asideOf(HEARTH_DEEP) - HEARTH_X, vAt.y - SHORE + HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP)) / metre;
  if (abs(f.x) > 5.0 || f.y < -2.5 || f.y > 7.0) return;
  hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a;
  light();
  vec3 flame = hearth();
  float gust = gustAt(HEARTH_X - uLook), burn = 1.0 - 0.45 * uFall.x, blow = uFall.w * gust;
  vec4 c = vec4(0.0);
  // Smoke: it rolls up, widens and goes with the wind, lit from under by the flames.
  float rise = max(f.y - 0.7, 0.0) / 6.0;
  float drift = f.x - blow * 4.5 * rise * rise - uFall.w * uFall.z * 1.6 * rise - (noise(vec2(f.y * 0.7 - steadily(45.0), 2.0)) - 0.5) * 1.3 * rise;
  if (rise > 0.0 && rise < 1.0) {
    vec2 s = vec2(drift * 1.7, f.y * 0.95 - steadily(75.0));
    s += (vec2(noise(s * 1.3 + 5.0), noise(s * 1.3 + 25.0)) - 0.5) * 1.5;
    float puff = noise(s) * 0.5 + noise(s * 2.1 + 9.0) * 0.3 + noise(s * 4.7 + 3.0) * 0.2;
    float thick = bell(drift / (0.2 + 1.15 * rise)) * smoothstep(0.0, 0.2, rise) * (1.0 - smoothstep(0.3, 1.0, rise)) * smoothstep(0.28, 0.8, puff);
    c = vec4(lit(vec3(0.6), 0.45) + flame * (0.5 * exp(-rise * 6.0) + 0.05), 1.0) * thick * (0.3 + 0.14 * day) * (0.7 + 0.5 * uFall.x);
  }
  // A hard wind lays the flames over, the way it bends the trees, even when it blows mostly toward the eye.
  float lean = (uFall.w < 0.0 ? -1.0 : 1.0) * min(1.0, max(abs(uFall.w), 0.35) * gust);
  if (abs(f.x - lean * 0.6) < 1.35 && f.y > -0.05 && f.y < 2.5) {
    vec2 got = burning(f, lean, burn);
    // Thin gas is red, and the more of it one looks through the nearer to white it comes: no step anywhere.
    vec3 gas = 1.0 - exp(-got.x * vec3(13.0, 4.1, 0.75));
    gas += vec3(0.02, 0.06, 0.22) * got.y * exp(-got.x * 6.0);
    float on = 0.82 * (1.0 - exp(-got.x * 7.0));
    c = vec4(c.rgb * (1.0 - on) + gas, c.a + on - c.a * on);
  }
  // Embers breathe among the logs under the flames.
  float coals = bell(f.x / 0.34) * bell((f.y - 0.09) / 0.08);
  if (coals > 0.02) c.rgb += vec3(1.0, 0.27, 0.03) * coals * (0.12 + 1.1 * smoothstep(0.45, 0.8, noise(vec2(f.x * 19.0, f.y * 15.0 + steadily(45.0))))) * burn * (1.0 - 0.6 * day);
  // Sparks go up with the heat in bursts, as when a log gives way, swing about, and cool from
  // yellow to red. Each of four bunches has its own time, and some of its turns are nearly empty.
  float dusk = 1.0 - 0.75 * day;
  if (abs(f.x - blow * 1.5) < 2.4 && f.y < 5.4) for (int i = 0; i < 26; i++) {
    float n = float(i), bunch = mod(n, 4.0), when_ = uTime * (0.21 + 0.05 * bunch) + bunch * 0.29 + 0.17 * fract(n * 0.618), turn_ = mod(floor(when_), 512.0), age = fract(when_), h = hash(vec2(n, turn_)), much = hash(vec2(bunch + 40.0, turn_));
    if (h > 0.1 + 0.9 * much * much) continue;
    float fast = fract(h * 29.0), up_ = (1.5 + 3.6 * fast) * age * (1.35 - 0.35 * age), swing = fract(h * 53.0) - 0.5, w = 7.0 + 6.0 * fract(h * 71.0), turned = age * w + h * 40.0;
    vec2 at = vec2(swing * (0.25 + 1.1 * age) + 0.17 * sin(turned) * age + 0.05 * sin(turned * 2.7) + blow * 1.8 * age * age, 0.3 + up_);
    vec2 o = f - at;
    // Each is a short streak along the way it goes.
    o.x -= o.y * (swing * 0.4 + 0.3 * cos(turned) * age + blow * age);
    float size_ = max(0.0085, uPixel / metre * 0.6) * (0.7 + 0.6 * fract(h * 97.0));
    float dot_ = exp(-(o.x * o.x + o.y * o.y * 0.2) / (size_ * size_)) + 0.07 * exp(-dot(o, o) / 0.006);
    // It twinkles as it turns over, and goes out before it has come all the way up.
    c.rgb += mix(vec3(1.0, 0.7, 0.28), vec3(0.95, 0.2, 0.03), smoothstep(0.1, 0.7, age)) * dot_ * (1.0 - age) * smoothstep(0.0, 0.05, age) * (1.35 + 0.65 * sin(turned * 5.0)) * burn * dusk;
  }
  // The air round it glows, further out where there is something in the air.
  float r = length((f - vec2(0.0, 0.55)) * vec2(1.0, 0.9)), haze = clamp(uKind.w + 0.6 * uFall.x + 0.6 * uFall.y, 0.0, 1.0);
  c.rgb += flame * vec3(1.0, 0.85, 0.7) * (0.2 * exp(-r * r * 2.2) + 0.1 * exp(-r * 1.7) + (0.03 + 0.12 * haze) * exp(-r * 0.75)) * smoothstep(5.0, 2.0, r);
  oColour = c;
}
`;
