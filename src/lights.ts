/** The northern lights, for a picture whose horizon lies at SHORE. The curtains stand between 95 and
 *  310 km up and are looked at from the ground of a round Earth, so far ones are low and near ones tower.
 *  uOval: the middle of their ring in km ahead, half its width, how strong they are, and how near.
 *  Needs SHORE, the noise, uTime, uWide and uPixel from the picture it is put in. */
export const CURTAINS = `uniform vec4 uOval;
vec3 tint(float h) {
  vec3 c = mix(vec3(0.10, 1.0, 0.46), vec3(0.22, 0.62, 0.75), smoothstep(118.0, 170.0, h) * 0.55);
  return mix(vec3(0.95, 0.25, 0.75), c, mix(1.0, smoothstep(97.0, 106.0, h), smoothstep(0.35, 0.8, uOval.z)));
}
/** The sky is seen through a wide lens tipped up, so the horizon lies on the shore and lines that
 *  stand straight up meet above the picture, as in a photograph. The way one looks: x east, y ahead, z up. */
float lens() { return 0.56 * max(1.0, uWide / 2.2); }
vec3 look(vec2 p) {
  float f = lens(), tilt = atan(0.5 - SHORE, f), c = cos(tilt), s = sin(tilt);
  float x = (p.x - 0.5) * uWide, y = p.y - 0.5;
  return vec3(x, f * c - y * s, f * s + y * c);
}
/** Where on the picture a way of looking lands. */
vec2 onPicture(vec3 v) {
  float f = lens(), tilt = atan(0.5 - SHORE, f), c = cos(tilt), s = sin(tilt);
  float ahead = v.y * c + v.z * s, up = -v.y * s + v.z * c;
  return vec2(0.5 + v.x * f / ahead / uWide, 0.5 + up * f / ahead);
}

const float EARTH = 6371.0;
// The rays follow the field of the Earth, which leans toward the pole: going up, they come this
// much toward the one who looks, for each km.
const float LEAN = 0.2;

/** Smooth noise along a line, -1 to 1. Half the work of the noise over a plane. */
float wobble(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(vec2(i, 0.5)), hash(vec2(i + 1.0, 0.5)), f * f * (3.0 - 2.0 * f)) * 2.0 - 1.0;
}
/** How far a curtain stands out from its line, in km, at x km east. Long slow swings and shorter
 *  folds, each moving at its own pace, so the shape keeps changing. It is worked out many times
 *  for each pixel, so it is kept cheap. */
float fold(float x, float id, float reach) {
  float t = uTime;
  return reach * (0.5 * sin(x / 170.0 + id * 2.1 + t * 0.035)
    + 0.55 * (noise(vec2(x / 95.0 + id * 7.3 - t * 0.02, id * 3.1 + t * 0.01)) - 0.5) * 2.0
    + 0.22 * sin(x / 38.0 - t * 0.09 + id * 4.0 + 1.25 * wobble(x / 60.0 + id * 11.0)));
}

// The look, and the sheet it is followed across.
vec2 lu; float lup, lpa, sid, sreach, smany, sbase, stop;

/** How far over the ground the look is h km up. */
float over(float h) { return 2.0 * h / (lup + sqrt(lup * lup + 2.0 * h / EARTH)); }

const int MOST = 10;
/** Picks sheet k of those spread from near to far. */
void sheet(float k, float near, float far) {
  sid = k;
  float at = (k + 0.35 + 0.5 * hash(vec2(k, 7.0))) / 5.0;
  sbase = mix(near, far, at * at);
  sreach = min(sbase * 0.32, 150.0) * (0.7 + 0.6 * uOval.z);
}

/** The sheet seen g km over the ground along the look: less than 0 before it, more than 0 past it. */
float past(float g) {
  return g * lu.y + LEAN * (g * lup + g * g / (2.0 * EARTH)) - sbase - fold(g * lu.x, sid, sreach);
}

/** The light where the look crosses the sheet, g km over the ground. */
vec3 crossing(float g) {
  float t = uTime, id = sid;
  float h = g * lup + g * g / (2.0 * EARTH), x = g * lu.x;
  // How square the look meets the sheet. Edge on, the look runs through much more of it.
  float slope = (fold(x + 2.0, id, sreach) - fold(x - 2.0, id, sreach)) / 4.0;
  float square = abs(lu.x * slope - lu.y) / sqrt(1.0 + slope * slope);
  float through = 1.0 / sqrt(square * square + 0.012);
  float s = x + id * 413.0;
  // How far along the sheet one pixel reaches, to keep rays finer than that from flickering.
  float px = g * lpa / max(square, 0.04) + 0.02;
  float soft = max(1.6, g * lpa * 1.4);
  float ring = (g * lu.y - uOval.x) / uOval.y, within = exp(-ring * ring * ring * ring);
  // The lower edge rises and falls a little along the sheet, with a fine ripple where it is near.
  float floorH = 100.0 + 7.0 * noise(vec2(s * 0.008 - t * 0.04, id)) + 2.5 * noise(vec2(s * 0.07 + t * 0.3, id + 2.0))
    + 1.2 * noise(vec2(s * 0.3 - t * 0.6, id + 5.0)) * smoothstep(1.5, 0.3, px * 0.3);
  float bundle = smoothstep(0.3, 0.85, noise(vec2(s * 0.028 + t * 0.12, id * 5.0)));
  float fine = 0.6 * noise(vec2(s * 0.38 - t * 0.55, id * 9.0)) * smoothstep(2.6, 0.9, px * 0.38)
    + 0.4 * noise(vec2(s * 1.5 + t * 0.9, id * 3.0)) * smoothstep(1.0, 0.3, px * 1.5);
  float ray = bundle * (0.35 + 0.65 * fine) + 0.12 * fine;
  // Each sheet comes and goes along its length, so no two run side by side across the sky.
  float lively = 0.2 + 2.0 * smoothstep(0.32, 0.8, noise(vec2(s * 0.0035 - t * 0.09, id * 3.0 + t * 0.05)));
  float tall = mix(16.0, 62.0, ray) * (0.6 + 0.8 * uOval.z);
  float rise = h - floorH, edge = smoothstep(-soft, soft, rise);
  // Bright knots along the lower edge, which come and go.
  float border = 0.3 + 1.7 * smoothstep(0.25, 0.85, noise(vec2(s * 0.012 + t * 0.07, id * 4.0 + 1.0))) * (0.6 + 0.8 * fine);
  float seen = smoothstep(stop, stop * 0.75, h) * within * lively * (0.2 + 0.5 * through) * (1.0 - 0.1 * id) * clamp(smany - id, 0.0, 1.0);
  float red = smoothstep(0.45, 1.05, uOval.z);
  // Brightest along the lower border, where the sheet is lit most, and fading up the rays.
  float above = max(rise, 0.0);
  // Brightest in a thin rim right at the lower edge, then the rays, which keep their stripes down to it.
  return tint(h) * edge * (exp(-above / tall) * (0.1 + 1.9 * ray * ray) * (1.0 + 1.3 * border * exp(-above / 6.0))
      + border * (0.25 + 0.75 * ray) * 1.1 * exp(-above / max(1.8, soft * 1.2))) * seen
    + vec3(0.78, 0.07, 0.12) * red * red * edge * smoothstep(150.0, 230.0, h) * exp(-max(h - 240.0, 0.0) / 100.0) * (0.55 + 0.45 * bundle) * seen * 0.3
      // The red is thin air glowing far up, too faint to flare where a fold is seen edge on.
      * (0.2 + 0.5 * min(through, 1.6)) / (0.2 + 0.5 * through);
}

/** Each curtain is a thin folded sheet a few hundred km tall, standing on a round Earth. The look is
 *  followed out across each sheet, and every place it crosses one adds its light, so where a sheet
 *  folds back the look crosses it three times. Where it is seen edge on, the look runs inside the
 *  sheet for long and it is brightest. The lower edge is the height where the crossing is, worked out
 *  exactly, so it is sharp, and the rays stand along the field, so they are straight and meet above.
 *  In a strong storm a soft red glow stands above them. */
vec3 curtains(vec2 p) {
  vec3 v = look(p);
  float run = length(v.xy);
  lup = v.z / run;
  if (lup <= 0.0) return vec3(0.0);
  lu = v.xy / run;
  float e = max(0.0, (p.y - SHORE) / (1.0 - SHORE)), t = uTime;
  // The angle one pixel spans, near enough.
  lpa = uPixel / length(v);
  float red = smoothstep(0.45, 1.05, uOval.z);
  // The top of the light: the green rays, or the red above them in a storm.
  stop = 340.0 + 360.0 * red;
  vec3 sum = vec3(0.0);
  // Only the part of the ring ahead can be seen, so the curtains are spread over that.
  // From far off only the near side of the ring shows, low over the horizon.
  float near = max(uOval.x - uOval.y * 0.55, 80.0), far = max(uOval.x + uOval.y * 0.9, near + 160.0);
  // A quiet night has a sheet or two, a storm has six.
  smany = 1.2 + 3.6 * smoothstep(0.3, 1.0, uOval.z);
  // The search only notes where the look crosses a sheet, and the light is worked out once after,
  // in one place, which keeps the program small enough to be quick to build.
  float hitG[MOST], hitK[MOST], hitW[MOST];
  int hits = 0;
  for (int k = 0; k < 6; k++) {
    if (float(k) > smany) break;
    sheet(float(k), near, far);
    // The sheet lies between these, over the ground along the look.
    float b = lu.y + LEAN * lup, cq = LEAN / (2.0 * EARTH), close = max(sbase - sreach * 1.3, 1.0);
    float lo = max(2.0 * close / (b + sqrt(b * b + 4.0 * cq * close)), 1.0), hi = (sbase + sreach * 1.3) / b;
    // Only the part of the look between the lower edge and the top of the light is searched. Most
    // of the sky is under or over most sheets, so there is nothing to search at all, and where there
    // is, the steps are shorter. Always as many steps, so that the next pixel finds the same folds.
    lo = max(lo, over(88.0));
    hi = min(hi, over(stop));
    if (lo >= hi) continue;
    float dg = (hi - lo) / 16.0, g0 = lo, f0 = past(lo), fb = f0;
    for (int i = 1; i <= 16; i++) {
      float g1 = lo + dg * float(i), f1 = past(g1);
      float ga = 0.0, gb = 0.0, wa = 0.0, wb = 0.0;
      if (f0 * f1 <= 0.0 && f0 != f1) { ga = mix(g0, g1, f0 / (f0 - f1)); wa = 1.0; }
      // A fold that turns back between two looks: the look goes in and out of it between them.
      // A curve through the last three tells, and the two crossings are taken from that.
      else if (i > 1 && fb * f0 > 0.0 && f0 * f1 > 0.0 && abs(f0) < abs(fb) && abs(f0) <= abs(f1)) {
        float a = 0.5 * (fb + f1) - f0, c = 0.5 * (f1 - fb);
        float mid = -c / (2.0 * a), low = f0 - c * c / (4.0 * a);
        if (low * f0 < 0.0) {
          float w = sqrt(-low / a);
          ga = g0 + dg * clamp(mid - w, -1.0, 1.0); gb = g0 + dg * clamp(mid + w, -1.0, 1.0); wa = wb = 1.0;
        } else {
          // The sheet has some thickness, so a look that just misses the fold still grazes it. This
          // makes a fold seen edge on a soft bright seam, where it would otherwise stop dead.
          ga = g0 + dg * clamp(mid, -1.0, 1.0);
          float graze = 1.0 - abs(low) / max(4.0, ga * lpa * 3.0);
          wa = graze > 0.0 ? 2.0 * graze * graze : 0.0;
        }
      }
      if (wa > 0.0 && hits < MOST) { hitG[hits] = ga; hitK[hits] = float(k); hitW[hits] = wa; hits++; }
      if (wb > 0.0 && hits < MOST) { hitG[hits] = gb; hitK[hits] = float(k); hitW[hits] = wb; hits++; }
      fb = f0; g0 = g1; f0 = f1;
    }
  }
  for (int i = 0; i < MOST; i++) {
    if (i >= hits) break;
    sheet(hitK[i], near, far);
    sum += crossing(hitG[i]) * hitW[i];
  }
  // Far parts of the ring that cannot be told apart make a soft glow low in the sky.
  sum += vec3(0.06, 0.55, 0.28) * 0.16 * exp(-e * 5.0) * exp(-max(uOval.x - uOval.y, 0.0) / 900.0);
  // Right overhead in a strong storm, the rays seem to meet in a crown, where the field points.
  float over = exp(-pow(uOval.x / max(uOval.y, 1.0), 2.0)) * smoothstep(0.55, 1.0, uOval.z);
  vec2 q = vec2((p.x - 0.5) * uWide, p.y - onPicture(vec3(0.0, -LEAN, 1.0)).y);
  float spin = atan(q.x, -q.y);
  float spoke = noise(vec2(spin * 46.0 + t * 0.25, t * 0.1)) * smoothstep(0.3, 0.8, noise(vec2(spin * 9.0 - t * 0.12, 4.0)));
  sum += mix(vec3(0.1, 0.9, 0.45), vec3(0.75, 0.2, 0.5), smoothstep(0.5, 1.2, length(q)) * red) * over * spoke * 0.8 * smoothstep(0.35, 0.95, e) * exp(-length(q) * 1.3);
  sum *= uOval.z * (0.25 + 0.75 * uOval.z) * 0.85 * smoothstep(0.0, 0.08, e);
  // Never brighter than the picture can show: the brightest folds roll off softly.
  return 1.0 - exp(-sum * 1.18);
}
`;
