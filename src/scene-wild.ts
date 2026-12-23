import { CLOSE_UP, COAT } from "./scene-coat.js";

/** As many animals are drawn at once at most. */
export const WILDS = 28;

const UNIFORMS = `uniform vec4 uWildA[${WILDS}], uWildB[${WILDS}], uWildC[${WILDS}], uWildD[${WILDS}];
uniform float uWilds;
`;
// Limbs, bodies and wings, for the simple animals and those close up.
const SHAPES = `float lap;  // a pixel, in the animal's own measure
float skin; // how far this place is from the nearest edge of what is drawn so far, below 0 inside
// A limb or a body: round at both ends, as thick as ends says there.
float rod(vec2 q, vec2 a, vec2 b, vec2 ends) {
  vec2 v = b - a, w = q - a;
  float t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0);
  return length(w - v * t) - mix(ends.x, ends.y, t);
}
// A wing, from the shoulder to its tip and as broad as that: straight in front, rounded behind and at
// the tip. Returns how far off its edge is, how far out along it, 0 to 1, and how far behind its front edge.
vec3 wing(vec2 q, vec2 a, vec2 b, float broad) {
  vec2 v = b - a, w = q - a;
  float far_ = max(length(v), 0.05), u = dot(w, v) / (far_ * far_), back_ = -(w.x * v.y - w.y * v.x) / far_ * (v.y < 0.0 ? -1.0 : 1.0) + 0.05;
  float here = broad * sqrt(max(0.0, 1.0 - pow(clamp(u, 0.0, 1.0), 3.0)));
  return vec3(max(max(back_ - here, broad * 0.35 * u * u - back_), max(-u, u - 1.0) * far_), u, back_);
}
float blob(vec2 q, vec2 at, vec2 size) { vec2 v = (q - at) / size; return (length(v) - 1.0) * min(size.x, size.y); }
void ink(inout vec4 c, vec3 stuff, float d) { skin = min(skin, d); lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0)); }
// A mark on what is drawn already: it colours that and covers no more.
void mark(inout vec4 c, vec3 stuff, float d) { c.rgb = mix(c.rgb, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * c.a); }

`;
const DRESS = `// What a small bird wears, by its coat: its back, breast, cap, wings, cheeks and the bar on its wing.
vec3 back_, front_, cap, wing_, cheek, bar;
void dressed(float coat, float pecks) {
  back_ = vec3(0.3, 0.36, 0.2); front_ = vec3(0.86, 0.72, 0.16); cap = vec3(0.04, 0.04, 0.06); wing_ = vec3(0.24, 0.31, 0.38); cheek = vec3(0.9); bar = vec3(0.8);
  if (coat > 0.5) { back_ = vec3(0.42, 0.45, 0.5); front_ = vec3(0.86, 0.24, 0.16); wing_ = vec3(0.07, 0.07, 0.1); cheek = front_; }
  if (coat > 1.5) { back_ = vec3(0.4, 0.26, 0.17); front_ = vec3(0.74, 0.42, 0.3); cap = vec3(0.34, 0.43, 0.52); wing_ = vec3(0.13, 0.1, 0.09); cheek = front_; bar = vec3(0.92); }
  // The crow of the north is grey, with a black head, wings and tail.
  if (coat > 2.5) { back_ = front_ = vec3(0.36, 0.36, 0.38); cap = wing_ = cheek = bar = vec3(0.035, 0.035, 0.05); }
  if (pecks > 0.5) { back_ = vec3(0.04, 0.04, 0.05); front_ = vec3(0.82, 0.77, 0.68); cap = back_; wing_ = back_; cheek = vec3(0.92); bar = vec3(0.92); }
}

`;
const COVER = `    if (D.y < 0.0) {
      // Down among the plants, those that stand nearer than it are in front of it.
      float e_ = 1.0 + uHead.y * HEAD_UP, down = SHORE - vAt.y, inl = down / e_, nearest = rowOf(-D.y), cover = 0.0;
      float Xg = (fract(turnAt(vAt.x) + 0.5) - 0.5) * ROUND;
      if (uYear.x < 0.5 && inl > 0.0) for (int k = 1; k < 3; k++) {
        vec4 g_;
        float row_ = rowOf(inl) + float(k);
        if (row_ > nearest) cover = max(cover, smoothstep(-1.0, 1.0, growth(Xg, down, row_, g_) / uPixel));
      }
      // Of the ferns and the bushes by the camp, those are in front of it that go on below its feet.
      vec2 foot_ = vec2(vAt.x, SHORE + D.y * (e_ + 0.1));
      cover = max(cover, smoothstep(0.75, 1.0, textureLod(uGrove, HERE(vAt), 0.0).a) * smoothstep(0.75, 1.0, textureLod(uGrove, foot_.y > uFrame.y ? HERE(foot_) : WHOLE(foot_), 0.0).a));
      // They reach to its belly. Its head and its back are over them, or one would see only bits of it.
      show *= 1.0 - cover * (1.0 - smoothstep(0.16, 0.26, q.y));
    }
`;
// ---- Close up ----
const EYES = `// What is in front of one another is told apart by its light: which way each place is turned is in nap_.
void eye_of(inout vec4 c, vec2 e, float size, vec3 iris, float pupil, float lid, inout vec3 glint) {
  float d = length(e), shut_ = abs(e.y) - size * (1.0 - lid);
  lay(c, vec3(0.012), clamp(0.5 - (d - size * 1.22) / lap, 0.0, 1.0) * c.a);
  lay(c, iris * (0.7 + 0.4 * smoothstep(size * 0.3, size, d)), clamp(0.5 - max(d - size, shut_) / lap, 0.0, 1.0) * c.a);
  lay(c, vec3(0.004), clamp(0.5 - max(d - size * pupil, shut_) / lap, 0.0, 1.0) * c.a);
  // The sky lies in it as a small light spot, and that is what makes it look at one.
  glint = max(glint, vec3(clamp(0.5 - (length(e - size * vec2(0.32, 0.4)) - size * 0.24) / lap, 0.0, 1.0) * (1.0 - lid), clamp(0.5 - max(d - size, shut_) / lap, 0.0, 1.0) * smoothstep(size * pupil, size * pupil + lap, d), 0.0));
}
`;
const PERCHED = `// A small bird, a crow or a woodpecker that sits, from the side: its nose along +x, and what it holds on to under it at 0, 0.
void perched(inout vec4 c, vec2 q, float look, float coat, float pecks, float salt, float slope, inout vec3 glint) {
  bool crow_ = coat > 2.5, stout = coat > 0.5 && coat < 1.5;
  float preen = pecks > 0.5 || crow_ ? 0.0 : now_(11.0, salt, 0.35, 0.42), shake = now_(17.0, salt + 3.0, 0.4, 0.09) * sin(uTime * 41.0), puff_ = (stout ? 0.018 : 0.0) + 0.02 * abs(shake) + 0.003 * sin(uTime * 4.0 + salt);
  q.x += 0.012 * shake * q.y;
  vec2 rump = vec2(-0.12, 0.235), breast = vec2(0.055, 0.3), head = vec2(0.14 + 0.02 * look, 0.485 + 0.015 * look), tip = vec2(-0.56, 0.07 + 0.02 * sin(uTime * 2.6 + salt) * now_(5.0, salt + 1.0, 0.5, 0.3)), foot = vec2(0.02, 0.0);
  float yaw = 0.85 + 0.8 * look, roll = 0.12 * mood_(1.7, salt + 5.0), long_ = crow_ ? 0.16 : stout ? 0.07 : 0.088, thick = crow_ ? 0.042 : stout ? 0.05 : 0.03, ball = crow_ ? 0.108 : 0.123;
  if (pecks > 0.5) {
    // A woodpecker hangs on the stem, which is under it here, leans on its stiff tail, and strikes with its whole head.
    float strike = 0.045 * look;
    rump = vec2(-0.17, 0.135); breast = vec2(0.08, 0.17); head = vec2(0.3, 0.285 - strike); tip = vec2(-0.5, 0.012); foot = vec2(0.07, 0.0);
    yaw = 1.35; roll = -1.35; long_ = 0.15; ball = 0.105; puff_ = -0.012;
  }
  head = mix(head, vec2(0.215, 0.375 + 0.012 * sin(uTime * 14.0)), preen);
  yaw = mix(yaw, 1.3, preen);
  roll = mix(roll, -1.5 + 0.2 * sin(uTime * 14.0), preen);
  float grain = noise(q * vec2(60.0, 95.0));
  // The tail: long feathers side by side, with a light edge in some.
  vec2 u = along_(q, rump, tip);
  vec3 stuff;
  float co, si, sn, cs, az, el, off, fuzz;
  vec2 h;
  // One part after the other, those behind first. What paints them is asked for in one place: Windows writes out every call.
  vec3 paint_ = vec3(0.0);
  float soft_ = 1.0, rough_ = 0.0;
  // Its shapes, from one place to another and as thick as that at both.
  vec4 a0 = vec4(0.0), a1 = vec4(0.0), a2 = vec4(0.0), a3 = vec4(0.0);
  vec2 w0 = vec2(0.0), w1 = vec2(0.0), w2 = vec2(0.0), w3 = vec2(0.0);
  for (int part = 0; part < 6; part++) {
    int many = 0;
    vec2 at_q = q;
    if (part == 0) {
      a0 = vec4(rump, tip); w0 = vec2(0.055, crow_ ? 0.055 : 0.038);
      float vane = fract(u.y * 38.0);
      many = 1; paint_ = wing_ * (0.6 + 0.6 * vane) + (crow_ || pecks > 0.5 ? 0.0 : 0.3) * smoothstep(0.012, 0.0, abs(u.y + 0.036)); soft_ = 60.0; rough_ = 0.0;
    } else if (part == 1) {
      // The legs: a bare shin back from the foot to the heel, and from there up into the feathers. The far one is behind, in shade.
      bool off_ = q.x > foot.x + 0.045 - (pecks > 0.5 ? 0.0 : 0.35 * q.y);
      vec2 f_ = foot + (off_ ? vec2(0.075, 0.0) : vec2(0.0)), heel = f_ + (pecks > 0.5 ? vec2(-0.05, 0.06) : vec2(-0.045, 0.09));
      // What it stands on may slope: then one foot is higher than the other, and both lie along it.
      f_.y += slope * f_.x;
      heel.y += 0.5 * slope * f_.x;
      vec3 horn = mix(vec3(0.42, 0.3, 0.26), vec3(0.09, 0.085, 0.09), crow_ || coat < 0.5 ? 0.75 : 0.0) * (off_ ? 0.6 : 1.0);
      a0 = vec4(f_ + vec2(0.0, 0.008), heel); w0 = vec2(0.0105, 0.011);
      a1 = vec4(heel, mix(rump, breast, 0.45) - vec2(0.0, 0.07)); w1 = vec2(0.011, 0.03);
      // Three toes forward and one back, bent down round what it holds on to.
      float fore = q.x > f_.x ? 1.0 : -0.8;
      a2 = vec4(f_ + vec2(0.0, 0.008), f_ + vec2(0.042 * fore, 0.004 + 0.042 * fore * slope)); w2 = vec2(0.0115, 0.0085);
      a3 = vec4(f_ + vec2(0.042 * fore, 0.004 + 0.042 * fore * slope), f_ + vec2(0.06 * fore, -0.026 + 0.06 * fore * slope)); w3 = vec2(0.0085, 0.002);
      many = 4; paint_ = horn * (0.75 + 0.35 * step(0.4, fract((q.x + q.y) * 60.0))); soft_ = 200.0; rough_ = 0.0;
    } else if (part == 2) {
      // The body, in fine loose feathers: the colour of the breast in front and below, and of the back above.
      a0 = vec4(rump, breast); w0 = vec2(0.112, 0.142) + puff_;
      a1 = vec4(breast, head - vec2(0.02, 0.02)); w1 = vec2(0.125, 0.1) + puff_;
      float side = along_(q, rump, head).y + 0.035 * (grain - 0.5);
      vec3 coat_ = mix(front_, back_, smoothstep(0.02, 0.055, side - 0.02));
      // Under the tail it is white, and the breast is palest there.
      coat_ = mix(coat_, pecks > 0.5 ? vec3(0.74, 0.07, 0.05) : crow_ ? coat_ : vec3(0.86, 0.84, 0.78), smoothstep(0.0, -0.12, q.x + 0.03 * grain - (pecks > 0.5 ? -0.07 : 0.0)) * smoothstep(0.03, -0.01, side - 0.02));
      if (coat < 0.5 && pecks < 0.5) coat_ = mix(coat_, cap, smoothstep(0.02, 0.006, abs(q.x - 0.115 - 0.4 * (q.y - 0.32) + 0.9 * max(0.28 - q.y, 0.0)) - 0.012 + 0.012 * (grain - 0.5)));
      many = 2; paint_ = coat_ * (0.84 + 0.3 * grain); soft_ = 26.0; rough_ = 0.012 * (grain - 0.5);
    } else if (part == 3) {
      // The folded wing: small feathers over larger ones, and the long ones shut like a fan.
      vec2 arm = mix(rump, breast, 0.92) + vec2(0.0, 0.055), end = mix(rump, tip, pecks > 0.5 ? 0.36 : 0.42) + vec2(0.0, 0.03);
      u = along_(q, arm, end);
      a0 = vec4(arm, mix(arm, end, 0.45)); w0 = vec2(0.066, 0.085) + 0.5 * puff_;
      a1 = vec4(mix(arm, end, 0.45), end); w1 = vec2(0.085, 0.014);
      vec4 w_ = plume(u * vec2(u.x < 0.14 ? 21.0 : 9.5, u.x < 0.14 ? 27.0 : 22.0) + 0.3);
      float quill = fract((u.y + 0.09) / mix(0.19, 0.04, clamp((u.x - 0.12) / 0.32, 0.0, 1.0)) * 6.0), late = smoothstep(0.17, 0.2, u.x);
      stuff = mix(coat < 2.5 && pecks < 0.5 ? mix(back_, wing_, smoothstep(0.03, 0.1, u.x)) : wing_, wing_ * 0.8, late) * mix((0.72 + 0.45 * w_.z) * (0.55 + 0.45 * w_.w), 0.6 + 0.6 * quill, late);
      stuff += (crow_ ? vec3(0.02, 0.025, 0.045) : mix(back_, bar, 0.4) * 0.5) * mix(smoothstep(0.25, 0.05, w_.x), smoothstep(0.8, 1.0, quill), late) * (pecks > 0.5 ? 0.15 : 1.0);
      // The bar across it, and in a woodpecker the white shoulder and rows of spots.
      if (!crow_) stuff = mix(stuff, bar, pecks > 0.5 ? max(smoothstep(0.045, 0.03, length((u - vec2(0.09, -0.005)) * vec2(0.55, 1.0))), late * step(0.62, fract(u.x * 13.0)) * step(0.45, quill) * 0.9) : smoothstep(0.022, 0.012, abs(u.x - 0.125 - 0.25 * u.y + 0.008 * w_.y)));
      many = 2; paint_ = stuff; soft_ = 45.0; rough_ = 0.008 * (w_.x - 0.6) * (1.0 - late);
    } else if (part == 4) {
      // The head is a ball, and what is on it goes round with it.
      co = cos(roll); si = sin(roll); sn = sin(yaw); cs = cos(yaw);
      h = q - head;
      h = vec2(h.x * co + h.y * si, h.y * co - h.x * si);
      a0 = vec4(vec2(-0.012 * sn, 0.004), vec2(0.022 * sn, -0.012)); w0 = vec2(ball, ball * 0.86) + 0.4 * puff_; at_q = h;
      az = asin(clamp(h.x / ball, -0.999, 0.999)) - yaw; el = h.y / ball; off = abs(az); fuzz = 0.25 * (grain - 0.5);
      stuff = cap;
      if (pecks > 0.5) {
        stuff = mix(cap, cheek, max(smoothstep(0.42, 0.3, length(vec2(off - 1.0, el + 0.12) * vec2(0.62, 1.0)) + fuzz * 0.4), smoothstep(0.35, 0.2, length(vec2(az, el - 0.32)))));
        stuff = mix(stuff, vec3(0.8, 0.05, 0.04), smoothstep(1.35, 1.6, off + fuzz) * smoothstep(-0.05, 0.2, el));
      } else if (coat < 0.5) stuff = mix(cap, cheek, smoothstep(0.5, 0.4, length(vec2(off - 1.12, el + 0.16) * vec2(0.7, 1.05)) + fuzz * 0.3));
      else if (stout) stuff = mix(cheek, cap, max(smoothstep(0.12, 0.26, el - 0.12 * off + fuzz), smoothstep(0.62, 0.45, off + fuzz)));
      else if (!crow_) stuff = mix(cheek, mix(cap, cap * 0.35, smoothstep(0.3, 0.15, off)), smoothstep(-0.02, 0.2, el - 0.45 + 0.42 * smoothstep(1.0, 1.7, off) + fuzz));
      many = 1; paint_ = stuff * (0.84 + 0.3 * grain); soft_ = 40.0; rough_ = 0.008 * (grain - 0.5);
    } else {
      // The bill, in two halves, with a light line along its upper edge.
      vec2 b0 = vec2(ball * 0.84 * sn, -0.012), b1 = vec2((ball + long_) * sn, -0.026 - 0.25 * thick);
      a0 = vec4(b0, b1); w0 = vec2(thick, 0.005); at_q = h;
      float mid = along_(h, b0, b1).y;
      many = 1; paint_ = mix(stout || crow_ || pecks > 0.5 || coat < 0.5 ? vec3(0.05, 0.05, 0.06) : vec3(0.36, 0.38, 0.42), vec3(0.5), 0.35 * smoothstep(0.3, 0.8, mid / thick)) * (1.0 - 0.7 * smoothstep(lap * 1.2, 0.0, abs(mid + 0.1 * thick))); soft_ = 150.0; rough_ = 0.0;
    }
    flesh(at_q, a0.xy, a0.zw, w0, soft_);
    if (many > 1) flesh(at_q, a1.xy, a1.zw, w1, soft_);
    if (many > 2) flesh(at_q, a2.xy, a2.zw, w2, soft_);
    if (many > 3) flesh(at_q, a3.xy, a3.zw, w3, soft_);
    skin_(c, paint_, soft_, rough_, lap);
  }
  float at_ = yaw + (az > 0.0 ? 0.78 : -0.78), seen_ = cos(at_), wink = smoothstep(0.12, 0.0, abs(mod(uTime + salt * 3.0, 3.1) - 0.15));
  if (seen_ > 0.1) eye_of(c, (h - vec2(ball * 0.94 * sin(at_), 0.022)) / vec2(0.4 + 0.6 * seen_, 1.0), crow_ ? 0.016 : 0.0235, vec3(0.075, 0.04, 0.025), 0.62, wink, glint);
}
`;
const WATCHER = `// A long-eared owl that sits, from in front: slim, streaked, with a face of two discs that it turns this way and that.
void watcher(inout vec4 c, vec2 q, float shut_, float look, float salt, float slope, inout vec3 glint) {
  float ruffle = now_(23.0, salt, 0.35, 0.1) * sin(uTime * 33.0), wide = 0.006 * sin(uTime * 1.6) + 0.02 * abs(ruffle), grain = noise(q * vec2(70.0, 45.0));
  float at_;
  vec2 e0, e1, v;
  vec3 bark = vec3(0.36, 0.26, 0.17), buff = vec3(0.78, 0.56, 0.33), dun = vec3(0.085, 0.06, 0.045);
  q.x += 0.012 * ruffle * q.y;
  vec4 f;
  vec3 stuff;
  vec2 g, h;
  float mottle_, toe, yaw, tilt, alert, sn, cs, az, el, off;
  // One part after the other, those behind first. What paints them is asked for in one place: Windows writes out every call.
  vec3 paint_ = vec3(0.0);
  float soft_ = 1.0, rough_ = 0.0;
  // Its shapes, from one place to another and as thick as that at both.
  vec4 a0 = vec4(0.0), a1 = vec4(0.0);
  vec2 w0 = vec2(0.0), w1 = vec2(0.0);
  for (int part = 0; part < 8; part++) {
    int many = 0;
    vec2 at_q = q;
    if (part == 0) {
      // The tail hangs down behind the bough.
      a0 = vec4(vec2(0.0, 0.12), vec2(0.0, -0.13)); w0 = vec2(0.075, 0.06);
      many = 1; paint_ = mix(bark, dun, smoothstep(0.3, 0.6, abs(fract(q.y * 16.0) - 0.5) * 2.0)) * 0.7; soft_ = 60.0; rough_ = 0.0;
    } else if (part == 1) {
      // Where the bough is one sees that and not the tail. On the top of a spruce there is none.
      if (slope != 0.0) c *= clamp(0.5 + (abs(q.y - slope * q.x + 0.06) - 0.06) / lap, 0.0, 1.0);
      a0 = vec4(vec2(0.0, 0.24), vec2(0.0, 0.5)); w0 = vec2(0.165, 0.2) + wide;
      a1 = vec4(vec2(0.0, 0.5), vec2(0.0, 0.7)); w1 = vec2(0.19, 0.15) + wide;
      // Every feather of the breast has a dark line along it and finer ones across it.
      f = plume(vec2(0.95 - q.y + 0.03 * noise(q * 9.0), q.x / (0.72 + 0.6 * q.y) + 0.04 * noise(q * 11.0 + 4.0)) * vec2(12.0, 11.0));
      float streak = smoothstep(0.26, 0.08, abs(f.y) + 0.22 * (grain - 0.5) - 0.1 * (f.z - 0.5)) * smoothstep(1.6, 1.1, f.x), cross_ = smoothstep(0.35, 0.15, abs(f.x - 0.55)) * smoothstep(0.75, 0.3, abs(f.y));
      stuff = mix(mix(buff, vec3(0.86, 0.76, 0.6), f.z * 0.8), dun, clamp(streak + 0.4 * cross_ * smoothstep(0.62, 0.3, q.y), 0.0, 1.0) * 0.88) * (0.7 + 0.3 * f.w);
      many = 2; paint_ = stuff; soft_ = 22.0; rough_ = 0.012 * (grain - 0.5);
    } else if (part == 2) {
      // A folded wing to each side, like bark: that is why one seldom sees it by day.
      g = vec2(abs(q.x), q.y);
      a0 = vec4(vec2(0.17, 0.53), vec2(0.165, 0.3)); w0 = vec2(0.06, 0.07) + wide; at_q = g;
      a1 = vec4(vec2(0.165, 0.3), vec2(0.06, 0.03)); w1 = vec2(0.07, 0.018);
      f = plume(vec2(0.7 - g.y, g.x + 0.35 * g.y) * vec2(g.y > 0.33 ? 17.0 : 8.0, 19.0) + 0.2);
      mottle_ = noise(g * vec2(55.0, 26.0) + step(0.0, q.x) * 9.0);
      stuff = mix(bark, buff, smoothstep(0.45, 0.8, mottle_) * 0.7 + 0.35 * smoothstep(0.24, 0.05, f.x)) * (0.5 + 0.5 * f.w) * (0.75 + 0.4 * f.z);
      stuff = mix(stuff, dun, 0.8 * smoothstep(0.2, 0.08, abs(f.y)) + 0.6 * smoothstep(0.33, 0.25, g.y) * step(0.55, fract(g.y * 17.0)));
      many = 2; paint_ = stuff; soft_ = 50.0; rough_ = 0.006 * (f.x - 0.6);
    } else if (part == 3) {
      // Feathered feet, with black claws round the bough.
      // They stand close together, and each as high as the bough is there.
      g.y -= slope * q.x;
      toe = clamp(floor((g.x - 0.055) / 0.027 + 0.5), -1.0, 1.0);
      a0 = vec4(vec2(0.065, 0.12), vec2(0.055, 0.02)); w0 = vec2(0.052, 0.03); at_q = g;
      a1 = vec4(vec2(0.055, 0.025), vec2(0.055 + toe * 0.028, -0.004)); w1 = vec2(0.02, 0.014);
      many = 2; paint_ = buff * (0.8 + 0.3 * grain); soft_ = 60.0; rough_ = 0.008 * (grain - 0.5);
    } else if (part == 4) {
      lay(c, vec3(0.03), clamp(0.5 - rod(g, vec2(0.055 + toe * 0.03, -0.012), vec2(0.055 + toe * 0.032, -0.05), vec2(0.009, 0.001)) / lap, 0.0, 1.0));
      // The head: the ears go with it, and stand up straighter when it has seen something.
      yaw = 1.15 * look; tilt = 0.16 * mood_(5.0, salt + 2.0); alert = 0.5 + 0.5 * mood_(6.0, salt + 4.0); sn = sin(yaw); cs = cos(yaw);
      h = q - vec2(0.02 * sn, 0.745 + 0.008 * mood_(3.0, salt + 6.0));
      h = vec2(h.x * cos(tilt) + h.y * sin(tilt), h.y * cos(tilt) - h.x * sin(tilt));
      at_ = yaw - 0.55;
      e0 = vec2(0.15 * sin(at_), 0.12);
      e1 = vec2(0.15 * sin(at_) - (0.085 - 0.05 * alert) * cs, 0.255 + 0.055 * alert);
      a0 = vec4(e0, e1); w0 = vec2(0.046, 0.009); at_q = h;
      v = along_(h, e0, e1);
      many = 1; paint_ = mix(dun, buff, smoothstep(0.014, 0.03, abs(v.y) + 0.1 * v.x)) * (0.75 + 0.4 * grain); soft_ = 70.0; rough_ = 0.01 * (grain - 0.5);
    } else if (part == 5) {
      at_ = yaw + 0.55;
      e0 = vec2(0.15 * sin(at_), 0.12);
      e1 = vec2(0.15 * sin(at_) + (0.085 - 0.05 * alert) * cs, 0.255 + 0.055 * alert);
      a0 = vec4(e0, e1); w0 = vec2(0.046, 0.009); at_q = h;
      v = along_(h, e0, e1);
      many = 1; paint_ = mix(dun, buff, smoothstep(0.014, 0.03, abs(v.y) + 0.1 * v.x)) * (0.75 + 0.4 * grain); soft_ = 70.0; rough_ = 0.01 * (grain - 0.5);
    } else if (part == 6) {
      a0 = vec4(vec2(-0.03, 0.0), vec2(0.03, 0.0)); w0 = vec2(0.175, 0.175) + 0.5 * wide; at_q = h;
      az = asin(clamp(h.x / 0.21, -0.999, 0.999)) - yaw; el = asin(clamp(h.y / 0.185, -0.999, 0.999)); off = abs(az);
      stuff = mix(bark, buff, smoothstep(0.4, 0.75, mottle_)) * (0.8 + 0.3 * grain);
      // Each disc is of fine stiff feathers that stand out from the eye, and has a dark rim. Between them stands a white cross.
      vec2 d_ = vec2(off - 0.42, (el + 0.05) * 0.78);
      float disc = length(d_), ray = noise(vec2(atan(d_.y, d_.x) * 9.0, disc * 5.0));
      stuff = mix(stuff, dun, smoothstep(0.57, 0.52, disc));
      stuff = mix(stuff, mix(vec3(0.84, 0.53, 0.25), vec3(0.62, 0.36, 0.16), ray) * (0.75 + 0.5 * smoothstep(0.1, 0.45, disc)), smoothstep(0.51, 0.46, disc));
      stuff = mix(stuff, dun, smoothstep(0.24, 0.16, length((d_ - vec2(-0.03, 0.03)) * vec2(1.0, 0.75))) * 0.8);
      stuff = mix(stuff, vec3(0.88, 0.84, 0.76) * (0.8 + 0.3 * ray), smoothstep(0.1, 0.05, abs(off - 0.1 - 0.42 * abs(el + 0.05)) - 0.03) * smoothstep(0.62, 0.45, abs(el)));
      many = 1; paint_ = stuff; soft_ = 40.0; rough_ = 0.006 * (grain - 0.5);
    } else {
      a0 = vec4(vec2(0.19 * sn, -0.015), vec2(0.205 * sn, -0.075)); w0 = vec2(0.021, 0.005); at_q = h;
      many = 1; paint_ = vec3(0.1, 0.09, 0.085); soft_ = 150.0; rough_ = 0.0;
    }
    flesh(at_q, a0.xy, a0.zw, w0, soft_);
    if (many > 1) flesh(at_q, a1.xy, a1.zw, w1, soft_);
    skin_(c, paint_, soft_, rough_, lap);
  }
  at_ = yaw + (az > 0.0 ? 0.4 : -0.4);
  float seen_ = cos(at_);
  if (seen_ > 0.12) eye_of(c, (h - vec2(0.2 * sin(at_), 0.012)) / vec2(0.35 + 0.65 * seen_, 1.0), 0.036, vec3(1.0, 0.42, 0.03), 0.5 + 0.12 * dark, shut_, glint);
}
`;
const SCAMPER = `// A red squirrel, that runs or sits up: fur with hairs that catch the light at the edge, long toes, and tufts on its ears in the winter.
void scamper(inout vec4 c, vec2 q, float run, float sits, float look, inout vec3 glint) {
  vec3 fur = mix(vec3(0.58, 0.25, 0.09), vec3(0.4, 0.27, 0.19), uYear.x), dun = fur * 0.5, white_ = vec3(0.87, 0.82, 0.73);
  float hair = noise(vec2(q.x * 40.0 + q.y * 25.0, q.y * 95.0 - q.x * 45.0)), fine = noise(q * vec2(120.0, 90.0)), chew = sits * sin(uTime * 17.0) * now_(3.0, 9.0, 0.75, 0.8);
  // The tail, thin at its root and as thick as the animal further out. Its hairs lie out to both sides from the middle.
  vec2 t0 = mix(vec2(-0.25, 0.17), vec2(-0.19, 0.07), sits), t1 = mix(vec2(-0.5, 0.2 + 0.07 * run), vec2(-0.37, 0.24), sits), t2 = mix(vec2(-0.78, 0.27 + 0.1 * look), vec2(-0.33, 0.54 + 0.03 * look), sits), t3 = mix(vec2(-1.0, 0.33 + 0.2 * look), vec2(-0.46 - 0.06 * look, 0.75), sits);
  vec2 rump, chest, head, paw, sole, h;
  // One part after the other, those behind first. What paints them is asked for in one place: Windows writes out every call.
  vec3 paint_ = vec3(0.0);
  float soft_ = 1.0, rough_ = 0.0;
  // Its shapes, from one place to another and as thick as that at both.
  vec4 a0 = vec4(0.0), a1 = vec4(0.0), a2 = vec4(0.0);
  vec2 w0 = vec2(0.0), w1 = vec2(0.0), w2 = vec2(0.0);
  for (int part = 0; part < 8; part++) {
    int many = 0;
    vec2 at_q = q;
    if (part == 0) {
      a0 = vec4(t0, t1); w0 = vec2(0.045, 0.1);
      a1 = vec4(t1, t2); w1 = vec2(0.1, 0.115);
      a2 = vec4(t2, t3); w2 = vec2(0.115, 0.03);
      vec2 v = q.y - q.x * 0.4 > mix(9.0, 0.56, sits) || q.x < mix(-0.64, -9.0, sits) ? along_(q, t2, t3) : along_(q, t1, t2);
      float strand = mix(noise(vec2(v.x * 62.0 - abs(v.y) * 95.0, v.y * 26.0)), noise(q * 85.0), 0.35), core = smoothstep(0.075, 0.0, abs(v.y));
      many = 3; paint_ = mix(fur * 1.15, dun, 0.4 * core) * (0.74 + 0.5 * strand); soft_ = 22.0; rough_ = 0.055 * (strand - 0.55) + 0.02 * (fine - 0.5);
    } else if (part == 1) {
      rump = mix(vec2(-0.16, 0.175), vec2(-0.06, 0.155), sits); chest = mix(vec2(0.17, 0.2), vec2(0.055, 0.385), sits); head = mix(vec2(0.36, 0.285), vec2(0.135, 0.56), sits) + vec2(0.0, 0.004 * chew);
      // Four legs, of which the two on the far side are in the shade. The hind foot is long and lies flat when it sits.
      paw = mix(vec2(0.24 - 0.17 * run, 0.008), head + vec2(0.115, -0.125), sits); sole = vec2(mix(-0.12 + 0.17 * run, 0.1, sits), 0.012);
      a0 = vec4(chest - vec2(0.0, 0.05), paw); w0 = vec2(0.045, 0.017);
      a1 = vec4(rump - vec2(0.0, 0.06), sole); w1 = vec2(0.06, 0.018);
      many = 2; paint_ = dun * (0.8 + 0.3 * hair); soft_ = 70.0; rough_ = 0.0;
    } else if (part == 2) {
      a0 = vec4(rump, chest); w0 = vec2(0.145, 0.1);
      a1 = vec4(chest, head); w1 = vec2(0.1, 0.075);
      // White under, with a clear line toward the red.
      float belly = along_(q, rump, mix(chest, head, sits * 0.4)).y;
      many = 2; paint_ = mix(white_, fur, smoothstep(-0.062, -0.035, belly + 0.03 * (hair - 0.5))) * (0.7 + 0.5 * hair); soft_ = 28.0; rough_ = 0.022 * (fine - 0.5);
    } else if (part == 3) {
      // The haunch and the hind foot, and the arm with its long fingers.
      vec2 heel = mix(vec2(-0.27 - 0.15 * run, 0.06), vec2(-0.07, 0.022), sits);
      sole = vec2(mix(-0.2 - 0.17 * run, 0.07, sits), 0.012);
      a0 = vec4(rump + vec2(0.0, -0.015), mix(rump, heel, 0.55)); w0 = vec2(0.105, 0.06);
      a1 = vec4(mix(rump, heel, 0.55), heel); w1 = vec2(0.055, 0.026);
      a2 = vec4(heel, sole); w2 = vec2(0.024, 0.016);
      many = 3; paint_ = fur * (0.68 + 0.5 * hair); soft_ = 36.0; rough_ = 0.014 * (fine - 0.5);
    } else if (part == 4) {
      paw = mix(vec2(0.3 + 0.17 * run, 0.01), head + vec2(0.135, -0.105 + 0.006 * chew), sits);
      vec2 elbow = mix(mix(chest, paw, 0.5) + vec2(-0.03, 0.0), chest + vec2(0.07, -0.05), sits);
      a0 = vec4(chest - vec2(0.0, 0.035), elbow); w0 = vec2(0.05, 0.028);
      a1 = vec4(elbow, paw); w1 = vec2(0.027, 0.013);
      many = 2; paint_ = fur * (0.75 + 0.45 * hair); soft_ = 60.0; rough_ = 0.008 * (fine - 0.5);
    } else if (part == 5) {
      // The ears, with long tufts in the winter and hardly any in summer.
      float tuft = 0.05 + 0.075 * uYear.x;
      a0 = vec4(head + vec2(-0.035, 0.07), head + vec2(-0.055, 0.15)); w0 = vec2(0.034, 0.016);
      a1 = vec4(head + vec2(-0.055, 0.145), head + vec2(-0.072, 0.15 + tuft)); w1 = vec2(0.014, 0.002);
      many = 2; paint_ = dun * (0.7 + 0.6 * hair); soft_ = 90.0; rough_ = 0.012 * (fine - 0.5);
    } else if (part == 6) {
      // The head: a round cheek, a short nose, and a cone or a nut in its paws when it sits.
      if (sits > 0.5) { a0 = vec4(head + vec2(0.16, -0.075), head + vec2(0.18, -0.105)); w0 = vec2(0.036, 0.03); many = 1; paint_ = mix(vec3(0.42, 0.25, 0.11), vec3(0.22, 0.12, 0.06), step(0.5, plume((q - head) * 38.0).x)); soft_ = 90.0; rough_ = 0.0; }
    } else {
      a0 = vec4(head, head + vec2(0.0, 0.01)); w0 = vec2(0.105, 0.1);
      a1 = vec4(head + vec2(0.03, -0.015), head + vec2(0.118, -0.036)); w1 = vec2(0.075, 0.029);
      h = q - head;
      vec3 stuff = mix(fur * 1.05, white_, smoothstep(-0.045, -0.075, h.y + 0.25 * h.x - 0.02 * hair));
      stuff = mix(stuff, white_ * 0.8, smoothstep(0.044, 0.034, length((h - vec2(0.045, 0.022)) * vec2(0.9, 1.0))) * 0.75);
      many = 2; paint_ = stuff * (0.75 + 0.4 * hair); soft_ = 45.0; rough_ = 0.009 * (fine - 0.5);
    }
    flesh(at_q, a0.xy, a0.zw, w0, soft_);
    if (many > 1) flesh(at_q, a1.xy, a1.zw, w1, soft_);
    if (many > 2) flesh(at_q, a2.xy, a2.zw, w2, soft_);
    skin_(c, paint_, soft_, rough_, lap);
  }
  lay(c, vec3(0.05, 0.03, 0.03), clamp(0.5 - blob(h, vec2(0.143, -0.028), vec2(0.011, 0.009)) / lap, 0.0, 1.0));
  // Whiskers, thinner than a pixel most of the time.
  vec2 w = h - vec2(0.115, -0.04);
  float ray = abs(fract((atan(w.y, w.x + 0.02) + 0.35) * 3.2) - 0.5) / 3.2 * length(w);
  lay(c, vec3(0.05), clamp(0.5 - (ray - 0.0008) / lap, 0.0, 1.0) * step(length(w), 0.085) * step(abs(w.y), 0.05) * 0.45);
  eye_of(c, h - vec2(0.045, 0.022), 0.0265, vec3(0.05, 0.025, 0.015), 0.7, smoothstep(0.1, 0.0, abs(mod(uTime, 4.3) - 0.15)), glint);
  // The fingers hold round it.
  if (sits > 0.5) lay(c, dun, clamp(0.5 - (abs(fract((q.y - paw.y) * 48.0) - 0.5) / 48.0 - 0.004) / lap, 0.0, 1.0) * step(length(q - paw - vec2(0.018, 0.0)), 0.03));
}
`;

/** The animals in the trees: squirrels, small birds, crows, a woodpecker and an owl, as `wildlife.ts`
 *  places them, and the insects, as `insects.ts` does. Each is a few soft shapes in its own colours, drawn in its own measure: the nose along
 *  +x, the back along +y, its feet at 0, 0, and about 1 long.
 *  uWildA: across and up in the picture, both in picture heights, how long it is, and which way its nose points.
 *  uWildB: what it is, which side its back is, its limbs, and how much it flies or sits up.
 *  uWildC: how far the wind moves what it sits on, where that stands, that tree's own number, and how much of it shows.
 *  uWildD: the stem it is behind, from it to the stem's middle and half as wide as that, or instead of the
 *  latter, below 0, how far under the horizon the ground is where it goes among the plants, how it holds its head or tail, and its coat.
 *  With 0 for the second of these the first is how steep that is which it sits on, up to the right. */
export const WILD = UNIFORMS + `${CLOSE_UP}${SHAPES}void squirrel(inout vec4 c, vec2 q, float run, float sits, float look) {
  // Red in summer, and greyer in its winter coat.
  vec3 fur = mix(vec3(0.56, 0.235, 0.085), vec3(0.42, 0.265, 0.18), uYear.x), dun = fur * 0.62;
  float hair = noise(q * vec2(34.0, 46.0)) - 0.5;
  // The tail: a plume that streams out behind it as it runs, and stands up along its back as it sits.
  vec2 t0 = mix(vec2(-0.27, 0.17), vec2(-0.2, 0.08), sits), t1 = mix(vec2(-0.55, 0.2 + 0.07 * run), vec2(-0.42, 0.26), sits);
  vec2 t2 = mix(vec2(-0.82, 0.27 + 0.1 * look), vec2(-0.36, 0.56 + 0.03 * look), sits), t3 = mix(vec2(-1.0, 0.33 + 0.2 * look), vec2(-0.47 - 0.06 * look, 0.74), sits);
  float tail = min(rod(q, t0, t1, vec2(0.06, 0.125)), min(rod(q, t1, t2, vec2(0.125, 0.145)), rod(q, t2, t3, vec2(0.145, 0.05))));
  ink(c, fur * (0.8 + 0.5 * hair), tail + 0.05 * hair);
  mark(c, dun, tail + 0.095);
  vec2 rump = mix(vec2(-0.17, 0.17), vec2(-0.05, 0.16), sits), chest = mix(vec2(0.17, 0.2), vec2(0.05, 0.4), sits), head = mix(vec2(0.37, 0.29), vec2(0.13, 0.57), sits);
  // The legs on the far side go the other way from those on the near side.
  ink(c, dun, rod(q, chest - vec2(0.0, 0.05), mix(vec2(0.24 - 0.17 * run, 0.0), head + vec2(0.1, -0.13), sits), vec2(0.045, 0.02)));
  ink(c, dun, rod(q, rump - vec2(0.0, 0.06), vec2(mix(-0.14 + 0.17 * run, 0.1, sits), 0.0), vec2(0.06, 0.022)));
  float body = min(rod(q, rump, chest, vec2(0.155, 0.11)), rod(q, chest, head, vec2(0.1, 0.09)));
  ink(c, fur * (1.0 + 0.3 * hair), body);
  // The belly and the throat are white.
  vec2 under_ = mix(vec2(0.02, -0.105), vec2(0.105, -0.01), sits);
  mark(c, vec3(0.86, 0.8, 0.7), rod(q, rump + under_ * 1.3, chest + under_, vec2(0.035, 0.055)));
  ink(c, fur, rod(q, rump - vec2(0.02, 0.05), vec2(mix(-0.24 - 0.17 * run, 0.06, sits), 0.01), vec2(0.085, 0.025)));
  ink(c, fur, rod(q, chest - vec2(0.0, 0.04), mix(vec2(0.3 + 0.17 * run, 0.0), head + vec2(0.13, -0.1), sits), vec2(0.045, 0.02)));
  mark(c, dun, abs(blob(q, rump + vec2(0.01, -0.03), vec2(0.13, 0.12))) - 0.008);
  // Its round head, with a short nose and the tufts on its ears.
  ink(c, fur * 1.05, min(blob(q, head, vec2(0.12, 0.112)), rod(q, head, head + vec2(0.105, -0.035), vec2(0.08, 0.042))));
  ink(c, dun, min(rod(q, head + vec2(-0.045, 0.08), head + vec2(-0.06, 0.145), vec2(0.036, 0.024)), rod(q, head + vec2(-0.06, 0.145), head + vec2(-0.075, 0.205), vec2(0.014, 0.004))));
  if (sits > 0.5) ink(c, vec3(0.3, 0.17, 0.08), blob(q, head + vec2(0.17, -0.09), vec2(0.045, 0.055)));
  mark(c, vec3(0.02), blob(q, head + vec2(0.045, 0.02), vec2(0.026)));
}

${DRESS}void songbird(inout vec4 c, vec2 q, float beat, float flies, float look, float coat, float pecks) {
  // Seen from the side as it flies by, or from behind and before as it goes away or comes, by look: then it is short, with a wing out to each side.
  float end_ = flies * look;
  vec2 w_ = q;
  q.x /= 1.0 - 0.6 * end_;
  float up = 0.02 * look;
  vec2 rump = mix(vec2(-0.13, 0.24), vec2(-0.2, 0.0), flies), breast = mix(vec2(0.07, 0.31), vec2(0.1, 0.0), flies), head = mix(vec2(0.17, 0.5 + up), vec2(0.31, 0.04), flies);
  vec2 tip = mix(vec2(-0.55, 0.06), vec2(-0.62, 0.0), flies), nose = head + vec2(0.11 + 0.012 * look, 0.0), bill = nose + vec2(0.1, -0.025);
  // A woodpecker holds on to the bark with its tail against it, and strikes with its whole head.
  if (pecks > 0.5 && flies < 0.5) {
    float strike = 0.04 * look;
    rump = vec2(-0.2, 0.17); breast = vec2(0.1, 0.23); head = vec2(0.33, 0.24 - strike); tip = vec2(-0.55, 0.0); nose = head + vec2(0.04, -0.08); bill = head + vec2(0.06, -0.22);
  } else if (flies < 0.5) {
    ink(c, vec3(0.2, 0.14, 0.12), min(rod(q, vec2(-0.02, 0.18), vec2(0.0), vec2(0.012)), rod(q, vec2(0.05, 0.18), vec2(0.06, 0.0), vec2(0.012))));
  }
  // A wing is as long all through its beat. One looks up at it a little, so the near one hangs lower and the far one higher.
  vec2 arm = vec2(0.08 - 0.06 * end_, 0.05);
  float level = sqrt(1.0 - 0.8 * beat * beat), out_ = 0.72 * level * end_, hang = 0.26 * level * (1.0 - end_), back2 = -0.17 * (1.0 - end_);
  float broad = (coat > 2.5 ? 0.32 : 0.27) * (1.0 - 0.62 * end_);
  if (flies > 0.5) ink(c, wing_ * 0.7, wing(w_, arm, arm + vec2(back2 + 0.1 * (1.0 - end_) - out_, 0.64 * beat + hang), broad).x);
  ink(c, wing_, rod(q, rump, tip, vec2(0.065, 0.045)));
  float body = min(rod(q, rump, breast, vec2(0.12, 0.155)), rod(q, breast, head, vec2(0.13, 0.115)));
  ink(c, back_, body);
  // Its front, from the throat down under the belly.
  vec2 down = flies > 0.5 || pecks > 0.5 ? vec2(0.02, -0.1) : vec2(0.075, -0.06);
  mark(c, front_, rod(q, rump + down, breast + down, vec2(0.08, 0.13)));
  if (coat < 0.5 && pecks < 0.5) mark(c, cap, rod(q, rump + down * 1.5, breast + down * 1.6, vec2(0.02, 0.035)));
  if (pecks > 0.5) mark(c, vec3(0.8, 0.08, 0.06), blob(q, rump + vec2(-0.05, -0.05), vec2(0.11, 0.09)));
  ink(c, cap, blob(q, head, vec2(0.13, 0.12)));
  mark(c, cheek, blob(q, head + vec2(0.0, -0.045), vec2(0.075, 0.05)));
  if (pecks > 0.5) mark(c, vec3(0.8, 0.08, 0.06), blob(q, head + vec2(-0.05, 0.1), vec2(0.07, 0.045)));
  ink(c, vec3(0.13, 0.12, 0.12), rod(q, nose, bill, vec2(0.035, 0.008)));
  if (flies > 0.5) {
    vec3 near_ = wing(w_, arm, arm + vec2(back2 + out_, 0.64 * beat - hang), broad);
    ink(c, wing_, near_.x);
    mark(c, bar, max(near_.x, abs(near_.z - 0.13) - (coat > 2.5 ? 0.0 : 0.02)));
  } else {
    vec2 fold = mix(rump, breast, 0.6) + vec2(-0.03, 0.04), end = mix(rump, tip, 0.45);
    mark(c, wing_, rod(q, fold, end, vec2(0.085, 0.03)));
    mark(c, bar, rod(q, fold + vec2(-0.05, 0.05), fold + vec2(0.01, -0.07), vec2(pecks > 0.5 ? 0.045 : 0.02)));
  }
  mark(c, vec3(0.01), blob(q, head + vec2(0.045, 0.02), vec2(0.022)));
}

// Returns how much of it is an eye that catches the light.
float owl(inout vec4 c, vec2 q, float beat, float flies, float look) {
  vec3 bark = vec3(0.4, 0.29, 0.18), pale_ = vec3(0.74, 0.56, 0.34), dun = vec3(0.12, 0.085, 0.06);
  float fleck = noise(q * vec2(40.0, 15.0));
  if (flies > 0.5) {
    // Long broad wings, pale under, with a dark mark at the wrist and dark bars toward the tip.
    vec2 arm = vec2(0.06, 0.05);
    ink(c, bark * 0.6, wing(q, arm, arm + vec2(0.16 - 0.3 * (1.0 - abs(beat)), 0.86 * beat + 0.1), 0.38 * (0.3 + 0.7 * abs(beat))).x);
    ink(c, bark, rod(q, vec2(-0.2, 0.0), vec2(-0.44, -0.02), vec2(0.115, 0.05)));
    ink(c, mix(bark, pale_, fleck), rod(q, vec2(-0.2, 0.0), vec2(0.14, 0.03), vec2(0.1, 0.165)));
    vec3 near_ = wing(q, arm - vec2(0.03, 0.0), arm + vec2(-0.16 - 0.45 * (1.0 - abs(beat)), 0.92 * beat + 0.04), 0.42 * (0.3 + 0.7 * abs(beat)));
    ink(c, mix(bark, pale_, 0.55) * (1.0 - 0.6 * smoothstep(0.55, 0.7, near_.y) * smoothstep(-0.1, 0.5, sin(near_.y * 34.0))), near_.x);
    mark(c, bark * 0.7, max(near_.x, abs(near_.z - 0.02) - 0.03));
    mark(c, dun, blob(near_.yz, vec2(0.5, 0.02), vec2(0.09, 0.07)));
    ink(c, bark, blob(q, vec2(0.27, 0.07), vec2(0.17, 0.165)));
    mark(c, pale_, blob(q, vec2(0.37, 0.055), vec2(0.075, 0.125)));
    float eye = blob(q, vec2(0.37, 0.09), vec2(0.03, 0.034));
    mark(c, vec3(1.0, 0.45, 0.04), eye);
    return clamp(0.5 - eye / lap, 0.0, 1.0);
  }
  // It sits upright and looks this way: a slim body, streaked, under a round face with two long ears.
  ink(c, bark * 0.75, rod(q, vec2(0.0, 0.15), vec2(0.0, -0.12), vec2(0.09, 0.06)));
  ink(c, bark, blob(q, vec2(0.0, 0.36), vec2(0.235, 0.4)));
  mark(c, mix(pale_, dun, smoothstep(0.55, 0.75, fleck)), blob(q, vec2(0.0, 0.34), vec2(0.15, 0.34)));
  ink(c, pale_ * 0.8, min(blob(q, vec2(-0.07, 0.015), vec2(0.045, 0.03)), blob(q, vec2(0.07, 0.015), vec2(0.045, 0.03))));
  float turn = 0.075 * look, lean = 0.03 * look;
  vec2 f = q - vec2(turn * 0.4, 0.74);
  f = vec2(f.x + f.y * lean * 2.0, f.y);
  ink(c, bark * 0.8, min(rod(f, vec2(-0.09, 0.1), vec2(-0.14, 0.32), vec2(0.05, 0.012)), rod(f, vec2(0.09, 0.1), vec2(0.14, 0.32), vec2(0.05, 0.012))));
  ink(c, bark, blob(f, vec2(0.0), vec2(0.205, 0.18)));
  // Its face is two discs, each with a dark rim, and between the eyes a pale cross.
  vec2 g = vec2(abs(f.x - turn) - 0.078, f.y);
  float disc = blob(g, vec2(0.0), vec2(0.092, 0.135));
  mark(c, dun, disc - 0.018);
  mark(c, vec3(0.8, 0.5, 0.24), disc);
  mark(c, vec3(0.88, 0.82, 0.72), rod(vec2(abs(f.x - turn), f.y), vec2(0.01, -0.05), vec2(0.045, 0.09), vec2(0.015)));
  mark(c, dun, rod(f - vec2(turn, 0.0), vec2(0.0, -0.01), vec2(0.0, -0.065), vec2(0.018, 0.008)));
  float open_ = 1.0 - 0.9 * beat, eye = blob(g, vec2(0.004, 0.012), vec2(0.045, 0.045 * open_));
  mark(c, dun, eye - 0.012);
  mark(c, vec3(1.0, 0.42, 0.03), eye);
  float dot_ = blob(g, vec2(0.004, 0.012), vec2(0.021, 0.021 * open_));
  mark(c, vec3(0.0), dot_);
  return clamp(0.5 - eye / lap, 0.0, 1.0) * clamp(0.5 + dot_ / lap, 0.0, 1.0);
}

void main() {
  vec4 c = vec4(0.0);
  bool known = false;
  float closer = close_up();
  for (int i = 0; i < ${WILDS}; i++) {
    if (float(i) >= uWilds) break;
    // The insects are a picture of their own, see BUGS.
    if (uWildB[i].x > 3.5) continue;
    vec4 A = uWildA[i], C = uWildC[i];
    vec2 r = vec2(vAt.x * uWide, vAt.y) - A.xy;
    // Most of the picture is none of them: nothing is worked out there, not even the light.
    if (max(abs(r.x), abs(r.y)) > A.z * 1.25 + C.x * 1.6) continue;
    if (!known) { hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a; light(); known = true; }
    vec4 B = uWildB[i], D = uWildD[i];
    if (C.x > 0.0) r.x -= C.x * bent(C.y, C.z);
    float s = sin(A.w), o = cos(A.w);
    vec2 q = vec2(r.x * o + r.y * s, (r.y * o - r.x * s) * B.y) / A.z;
    lap = uPixel / A.z * 1.2; skin = 1.0;
    vec4 one_ = vec4(0.0);
    float eye = 0.0, near_by = closer;
    bool fine_ = near_by > 0.0 && (B.w < 0.5 || abs(B.x - 1.0) < 0.5);
    // Close up those that sit, and the squirrels, have a program of their own, see closeWild.
    if (!fine_) near_by = 0.0;
    if (near_by == 1.0) continue;
    if (B.x < 0.5 || abs(B.x - 3.0) < 0.5) dressed(D.w, step(2.5, B.x));
    // The birds are asked for in one place: every call makes the program longer to build.
    if (B.x > 0.5 && B.x < 1.5) squirrel(one_, q, B.z, B.w, D.z);
    else if (B.x > 1.5 && B.x < 2.5) eye = owl(one_, q, B.z, B.w, D.z);
    else songbird(one_, q, B.z, B.w, D.z, D.w, step(2.5, B.x));
    if (one_.a < 0.004) continue;
    // Behind a stem it is seen only to the sides of it.
    float show = C.w * (D.y > 0.0 ? smoothstep(-0.7, 0.7, (abs(r.x - D.x) - D.y) / uPixel) : 1.0);
${COVER}    // The sun, and at night the moon, is in front of the camera: what one sees is in shade, with a bright edge toward the light.
    vec2 toSun = (dark > 0.5 ? vec2(uLuna.x * uWide, uLuna.y) : vec2(sun.x * uWide, sun.y)) - A.xy;
    // From straight behind one it comes from neither side: see sideOf. What fades with how far off it is goes by the plain distance.
    float far_ = length(toSun);
    vec2 way_ = vec2(sideOf(toSun.x), toSun.y) / max(far_, 0.001);
    float facing = dot(r, way_) / A.z;
    float edge_ = smoothstep(-0.075, -0.01, skin) * smoothstep(-0.1, 0.3, facing);
    vec3 stuff = one_.rgb / max(one_.a, 0.001);
    vec3 col = lit(stuff, 0.16 + 0.4 * smoothstep(-0.25, 0.45, facing)) + (stuff * 0.7 + 0.12) * key * edge_ * (0.5 + 0.9 * exp(-far_ * 1.5));
    // By night the camp fire lights those that are near it, from below, and the moon a little.
    float X = (fract(turnAt(A.x / uWide) + 0.5) - 0.5) * ROUND;
    vec2 toFire = vec2(HEARTH_X - asideOf(HEARTH_DEEP) - X, SHORE - HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP) - A.y);
    float near_ = exp(-dot(toFire, toFire) / 0.075);
    vec3 fire = hearth() * near_;
    col += stuff * fire * (0.75 + 0.5 * smoothstep(-0.5, 0.5, dot(r, normalize(toFire)) / A.z));
    col += stuff * uNight * dark * (0.5 + 0.6 * uLuna.z) * (0.5 + edge_);
    // Eyes throw back what light there is.
    col += eye * dark * vec3(1.0, 0.5, 0.08) * (0.2 + 0.5 * near_);
    lay(c, col, one_.a * show * (1.0 - near_by));
  }
  oColour = c;
}
`;
/** The insects, laid over the other animals, whose picture they read from uWild. They are apart so that neither takes long to build. */
export const BUGS = UNIFORMS + SHAPES + `// Something thin that one sees through, as an insect's wing.
void veiled(inout vec4 c, vec3 stuff, float d, float on) { lay(c, stuff, clamp(0.5 - d / lap, 0.0, 1.0) * on); }
void insect(inout vec4 c, vec2 q, float kind, float beat, float coat) {
  if (kind < 4.5) {
    // A butterfly or a moth, from behind: two pairs of wings that open and shut, dark round the edge.
    vec3 ink_ = vec3(0.92, 0.88, 0.2), rim_ = vec3(0.75, 0.68, 0.12), spot_ = vec3(0.95, 0.5, 0.08);
    if (coat > 0.5) { ink_ = vec3(0.9, 0.36, 0.06); rim_ = vec3(0.1, 0.06, 0.05); spot_ = vec3(0.08, 0.05, 0.04); }
    if (coat > 1.5) { ink_ = vec3(0.32, 0.5, 0.95); rim_ = vec3(0.85, 0.88, 0.95); spot_ = ink_; }
    if (coat > 2.5) { ink_ = vec3(0.6, 0.5, 0.38); rim_ = vec3(0.36, 0.28, 0.2); spot_ = rim_; }
    float open_ = 0.16 + 0.84 * beat;
    vec2 g = vec2(abs(q.x) / open_, q.y - 0.12 * (1.0 - open_));
    float d = min(rod(g, vec2(0.02, 0.04), vec2(0.36, 0.25), vec2(0.05, 0.16)), rod(g, vec2(0.02, -0.02), vec2(0.2, -0.2), vec2(0.06, 0.15))) * mix(open_, 1.0, 0.4);
    ink(c, rim_, d);
    mark(c, ink_, d + 0.04);
    mark(c, spot_, min(blob(g, vec2(0.36, 0.33), vec2(0.045, 0.04)), min(blob(g, vec2(0.22, 0.22), vec2(0.04, 0.035)), blob(g, vec2(0.08, -0.08), vec2(0.07, 0.06)))));
    ink(c, vec3(0.12, 0.09, 0.07), rod(q, vec2(0.0, -0.2), vec2(0.0, 0.2), vec2(0.025, 0.04)));
  } else if (kind < 5.5) {
    // A dragonfly: a long thin body in rings, a head that is all eyes, and four clear wings that whirr.
    vec3 body = coat < 0.5 ? vec3(0.1, 0.42, 0.8) : vec3(0.72, 0.2, 0.06);
    vec3 clear_ = vec3(0.75, 0.82, 0.86);
    veiled(c, clear_, min(rod(q, vec2(0.1, 0.03), vec2(0.16, 0.4 * beat + 0.12), vec2(0.03, 0.06)), rod(q, vec2(0.0, 0.03), vec2(-0.1, -0.38 * beat + 0.12), vec2(0.03, 0.065))), 0.35);
    ink(c, body * (0.55 + 0.45 * step(0.0, sin(q.x * 62.0))), rod(q, vec2(0.05, 0.0), vec2(-0.55, -0.02), vec2(0.035, 0.026)));
    ink(c, body * 0.55, blob(q, vec2(0.1, 0.0), vec2(0.11, 0.075)));
    ink(c, mix(body, vec3(0.2, 0.4, 0.15), 0.5), blob(q, vec2(0.24, 0.0), vec2(0.055, 0.06)));
    veiled(c, clear_, min(rod(q, vec2(0.1, 0.03), vec2(0.05, 0.42 * beat + 0.1), vec2(0.03, 0.06)), rod(q, vec2(0.02, 0.03), vec2(-0.2, -0.4 * beat + 0.1), vec2(0.03, 0.065))), 0.5);
  } else if (kind < 6.5) {
    // A bumblebee: round and furry, black with a yellow collar and belt and a white end.
    float d = blob(q, vec2(0.0), vec2(0.42, 0.3)) + 0.05 * (noise(q * 24.0) - 0.5);
    vec3 fur = mix(vec3(0.05, 0.04, 0.04), vec3(0.95, 0.68, 0.08), max(step(abs(q.x - 0.2), 0.08), step(abs(q.x + 0.1), 0.07)));
    ink(c, mix(fur, vec3(0.9), step(q.x, -0.27)), d);
    veiled(c, vec3(0.75, 0.8, 0.84), rod(q, vec2(0.06, 0.24), vec2(-0.14, 0.42 + 0.2 * beat), vec2(0.05, 0.12)), 0.5);
  }
}

void main() {
  vec4 c = texelFetch(uWild, ivec2(gl_FragCoord.xy), 0);
  bool known = false;
  for (int i = 0; i < ${WILDS}; i++) {
    if (float(i) >= uWilds) break;
    if (uWildB[i].x < 3.5) continue;
    vec4 A = uWildA[i], C = uWildC[i];
    vec2 r = vec2(vAt.x * uWide, vAt.y) - A.xy;
    // Most of the picture is none of them: nothing is worked out there, not even the light.
    if (max(abs(r.x), abs(r.y)) > A.z * 1.25 + C.x * 1.6) continue;
    if (!known) { hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a; light(); known = true; }
    vec4 B = uWildB[i], D = uWildD[i];
    if (C.x > 0.0) r.x -= C.x * bent(C.y, C.z);
    float s = sin(A.w), o = cos(A.w);
    vec2 q = vec2(r.x * o + r.y * s, (r.y * o - r.x * s) * B.y) / A.z;
    lap = uPixel / A.z * 1.2; skin = 1.0;
    vec4 one_ = vec4(0.0);
    if (B.x > 6.5) {
      // A glow-worm is only its light: a small green point, and what that lights in the grass round it.
      float far_ = length(q);
      lay(c, vec3(0.62, 1.0, 0.28), (exp(-far_ * far_ * 160.0) * 0.95 + exp(-far_ * 5.5) * 0.3 * smoothstep(1.0, 0.4, far_)) * B.z * C.w);
      continue;
    }
    insect(one_, q, B.x, B.z, D.w);
    if (one_.a < 0.004) continue;
    // Behind a stem it is seen only to the sides of it.
    float show = C.w * (D.y > 0.0 ? smoothstep(-0.7, 0.7, (abs(r.x - D.x) - D.y) / uPixel) : 1.0);
${COVER}    // The sun, and at night the moon, is in front of the camera: what one sees is in shade, with a bright edge toward the light.
    vec2 toSun = (dark > 0.5 ? vec2(uLuna.x * uWide, uLuna.y) : vec2(sun.x * uWide, sun.y)) - A.xy;
    // From straight behind one it comes from neither side: see sideOf. What fades with how far off it is goes by the plain distance.
    float far_ = length(toSun);
    vec2 way_ = vec2(sideOf(toSun.x), toSun.y) / max(far_, 0.001);
    float facing = dot(r, way_) / A.z;
    float edge_ = smoothstep(-0.075, -0.01, skin) * smoothstep(-0.1, 0.3, facing);
    vec3 stuff = one_.rgb / max(one_.a, 0.001);
    vec3 col = lit(stuff, 0.16 + 0.4 * smoothstep(-0.25, 0.45, facing)) + (stuff * 0.7 + 0.12) * key * edge_ * (0.5 + 0.9 * exp(-far_ * 1.5));
    // By night the camp fire lights those that are near it, from below, and the moon a little.
    float X = (fract(turnAt(A.x / uWide) + 0.5) - 0.5) * ROUND;
    vec2 toFire = vec2(HEARTH_X - asideOf(HEARTH_DEEP) - X, SHORE - HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP) - A.y);
    float near_ = exp(-dot(toFire, toFire) / 0.075);
    vec3 fire = hearth() * near_;
    col += stuff * fire * (0.75 + 0.5 * smoothstep(-0.5, 0.5, dot(r, normalize(toFire)) / A.z));
    col += stuff * uNight * dark * (0.5 + 0.6 * uLuna.z) * (0.5 + edge_);
    lay(c, col, one_.a * show);
  }
  oColour = c;
}
`;

/** What of those one sees close up, each with a program of its own. */
export type Close = "songs" | "owls" | "squirrels";
const CLOSE: Record<Close, { mine: string; needs: string; call: string; grounds: boolean }> = {
  songs: { mine: "(B.x < 0.5 || abs(B.x - 3.0) < 0.5) && B.w < 0.5", needs: DRESS + EYES + PERCHED, call: "dressed(D.w, step(2.5, B.x));\n    perched(two_, q, D.z, D.w, step(2.5, B.x), salt, D.y == 0.0 ? D.x * o : 0.0, glint);", grounds: true },
  owls: { mine: "abs(B.x - 2.0) < 0.5 && B.w < 0.5", needs: EYES + WATCHER, call: "watcher(two_, q, B.z, D.z, salt, D.y == 0.0 ? D.x : 0.0, glint);", grounds: false },
  squirrels: { mine: "abs(B.x - 1.0) < 0.5", needs: EYES + SCAMPER, call: "scamper(two_, q, B.z, B.w, D.z, glint);", grounds: true },
};
/** The program for some of them: it lays them over the simple picture of the rest, which it reads from uWild. */
export const closeWild = (which: Close) => UNIFORMS + COAT + SHAPES + CLOSE[which].needs + `
void main() {
  vec4 c = texelFetch(uWild, ivec2(gl_FragCoord.xy), 0);
  bool known = false;
  float closer = close_up();
  if (closer > 0.0) for (int i = 0; i < ${WILDS}; i++) {
    if (float(i) >= uWilds) break;
    vec4 B = uWildB[i];
    if (!(${CLOSE[which].mine})) continue;
    vec4 A = uWildA[i], C = uWildC[i];
    vec2 r = vec2(vAt.x * uWide, vAt.y) - A.xy;
    // Most of the picture is none of them: nothing is worked out there, not even the light.
    if (max(abs(r.x), abs(r.y)) > A.z * 1.25 + C.x * 1.6) continue;
    if (!known) { hidden = textureLod(uSky, WHOLE(vec2(0.5, SHORE + HIDDEN_AT)), 0.0).a; light(); known = true; }
    vec4 D = uWildD[i];
    if (C.x > 0.0) r.x -= C.x * bent(C.y, C.z);
    float s = sin(A.w), o = cos(A.w);
    vec2 q = vec2(r.x * o + r.y * s, (r.y * o - r.x * s) * B.y) / A.z;
    lap = uPixel / A.z * 1.2;
    vec4 two_ = vec4(0.0);
    vec3 glint = vec3(0.0);
    nap_ = vec3(0.0, 0.0, 1.0);
    float salt = floor(C.z * 40.0) + D.w * 7.0;
    ${CLOSE[which].call}
    if (two_.a < 0.004) continue;
    // Behind a stem it is seen only to the sides of it.
    float show = C.w * (D.y > 0.0 ? smoothstep(-0.7, 0.7, (abs(r.x - D.x) - D.y) / uPixel) : 1.0);
${CLOSE[which].grounds ? COVER : ""}    // The sun, and at night the moon, is in front of the camera: what one sees is in shade, with a bright edge toward the light.
    vec2 toSun = (dark > 0.5 ? vec2(uLuna.x * uWide, uLuna.y) : vec2(sun.x * uWide, sun.y)) - A.xy;
    // From straight behind one it comes from neither side: see sideOf. What fades with how far off it is goes by the plain distance.
    float far_ = length(toSun);
    vec2 way_ = vec2(sideOf(toSun.x), toSun.y) / max(far_, 0.001);
    // By night the camp fire lights those that are near it, from below, and the moon a little.
    float X = (fract(turnAt(A.x / uWide) + 0.5) - 0.5) * ROUND;
    vec2 toFire = vec2(HEARTH_X - asideOf(HEARTH_DEEP) - X, SHORE - HEARTH_DEEP * (1.0 + uHead.y * HEAD_UP) - A.y);
    float near_ = exp(-dot(toFire, toFire) / 0.075);
    vec3 fire = hearth() * near_;
    vec3 stuff = two_.rgb / two_.a;
    // The way each place is turned, as it is in the picture: q is turned and mirrored.
    vec3 n = normalize(nap_);
    n.xy = vec2(n.x * o - n.y * B.y * s, n.x * s + n.y * B.y * o);
    // A lamp far to the side of what one sees is behind one, and then it shines on what is turned to one.
    float behind_ = smoothstep(1.0, 2.6, abs(toSun.x)), toward = dot(n.xy, way_), shade_ = 0.8 + 0.3 * n.y;
    vec3 col = stuff * (amb * shade_ + key * (0.12 + 0.5 * smoothstep(-0.35, 0.95, toward) + 0.35 * behind_ * n.z));
    col += (stuff * 0.8 + 0.1) * key * smoothstep(0.45, 0.95, 1.0 - n.z) * smoothstep(0.0, 0.8, toward) * (0.35 + 0.8 * exp(-far_ * 1.5)) * (1.0 - behind_);
    // The fire reaches as far as it does on the boughs that they sit on, and like there it is never cut off at white.
    float metres = length(toFire) * 1.7 / HEARTH_DEEP;
    col += 1.0 - exp(-stuff * hearth() * 13.0 / (1.0 + metres * metres / 4.6) * (0.16 + 0.84 * max(dot(n, normalize(vec3(toFire, 0.2))), 0.0)));
    col += stuff * uNight * dark * (0.45 + 0.7 * uLuna.z) * (0.6 + 0.6 * max(toward, 0.0));
    col += glint.y * step(1.5, B.x) * step(B.x, 2.5) * dark * vec3(1.0, 0.5, 0.08) * (0.12 + 0.3 * near_);
    col = mix(col, low * 0.85 + amb * 0.6 + key * 0.35 + fire * 0.8, min(glint.x, 1.0) * 0.92);
    lay(c, col, two_.a * show * closer);
  }
  oColour = c;
}
`;
