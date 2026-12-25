// The Earth and the moon stand in one space with one camera. In the Earth's scene the camera looks
// at the Earth from where the globe has been turned to, and the moon is where it really is around
// it. Going to the moon's scene, or back, flies the camera across.
//
// Each of the two is still drawn by its own component, as a ball seen straight on. A ball looks the
// same from every side but for what is on it, so the camera only has to say where each one is on
// the screen, how large, and which way up. The Earth is also told which side to show.
import { face, toward, type Spot, type Vec3 } from "../src/globe";
import type { SolvarvEarth } from "../src/earth";
import { moonAt } from "../src/luna";
import type { SolvarvMoon } from "../src/moon";

// In Earth radii. The moon is really 60 away, and would be a dot that is nearly never in the picture: here it is 5.
const FAR = 5;
const MOON = 0.2727;
// How far the camera is from the middle of the Earth when it looks at it.
const NEAR = 4;
// The share of each picture that is the ball.
const EARTH_SHARE = 0.86, MOON_SHARE = 0.8;
const STARS = 2200;

type Quat = [number, number, number, number];
const { sin, cos, acos, asin, atan2, sqrt, min, max, abs, hypot, PI } = Math;
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const unit = (a: Vec3): Vec3 => scale(a, 1 / (hypot(...a) || 1));

/** The turn that takes right, up and toward us to these three. */
function turnTo(r: Vec3, u: Vec3, b: Vec3): Quat {
  const trace = r[0] + u[1] + b[2];
  if (trace > 0) {
    const s = sqrt(trace + 1) * 2;
    return [(u[2] - b[1]) / s, (b[0] - r[2]) / s, (r[1] - u[0]) / s, s / 4];
  }
  if (r[0] > u[1] && r[0] > b[2]) {
    const s = sqrt(1 + r[0] - u[1] - b[2]) * 2;
    return [s / 4, (u[0] + r[1]) / s, (b[0] + r[2]) / s, (u[2] - b[1]) / s];
  }
  if (u[1] > b[2]) {
    const s = sqrt(1 + u[1] - r[0] - b[2]) * 2;
    return [(u[0] + r[1]) / s, s / 4, (b[1] + u[2]) / s, (b[0] - r[2]) / s];
  }
  const s = sqrt(1 + b[2] - r[0] - u[1]) * 2;
  return [(b[0] + r[2]) / s, (b[1] + u[2]) / s, s / 4, (r[1] - u[0]) / s];
}
/** Part of the way from one turn to another, the short way round. */
function between(a: Quat, b: Quat, part: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const to = d < 0 ? (b.map((v) => -v) as Quat) : b;
  d = abs(d);
  const angle = acos(min(1, d));
  const [ka, kb] = angle < 1e-3 ? [1 - part, part] : [sin((1 - part) * angle) / sin(angle), sin(part * angle) / sin(angle)];
  const q = a.map((v, i) => v * ka + to[i]! * kb) as Quat;
  const long = hypot(...q) || 1;
  return q.map((v) => v / long) as Quat;
}
function turned(q: Quat, v: Vec3): Vec3 {
  const axis: Vec3 = [q[0], q[1], q[2]];
  const once = cross(axis, v);
  return add(v, add(scale(once, 2 * q[3]), scale(cross(axis, once), 2)));
}
/** Part of the way round the Earth from one direction to another. Straight across, it goes round `spare`. */
function swing(a: Vec3, b: Vec3, spare: Vec3, part: number): Vec3 {
  const d = clamp(dot(a, b), -1, 1);
  let axis = cross(a, b);
  if (hypot(...axis) < 0.02) {
    if (d > 0) return a;
    axis = spare;
  }
  axis = unit(axis);
  const angle = acos(d) * part;
  return add(add(scale(a, cos(angle)), scale(cross(axis, a), sin(angle))), scale(axis, dot(axis, a) * (1 - cos(angle))));
}

/** Where an element lies in the frame around it when nothing has moved it, by the middle of its ball. Both stand with their left edge at the middle. */
function ball(el: HTMLElement, share: number) {
  const half = el.offsetWidth / 2;
  return { x: el.offsetLeft, y: el.offsetTop + half, r: half * share, half };
}

// The same stars each time: a direction, a size and a strength for each.
function sky(): Float32Array {
  let seed = 20261218;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = new Float32Array(STARS * 6);
  for (let i = 0; i < STARS; i++) {
    const z = dice() * 2 - 1, turn = dice() * 2 * PI, flat = sqrt(1 - z * z);
    // Most are faint, a few are bright.
    const bright = dice() ** 5;
    all.set([flat * cos(turn), flat * sin(turn), z, 0.55 + bright * 1.5, 0.22 + bright * 0.7, dice()], i * 6);
  }
  return all;
}

/** How long the whole flight takes, in ms. */
const FLIGHT = 2200;

/**
 * Starts the camera in a stage that has the stars, and the moon and the Earth in the same place in
 * its `.orb`. `leave` is called when the moon's scene is left, to put the moon back to the one of
 * tonight. Tell it the scene with `show`: 0 the Earth, 1 the moon, and any other has neither.
 */
export function fly(stage: HTMLElement, leave: () => void) {
  const orb = stage.querySelector<HTMLElement>(".orb")!;
  const canvas = stage.querySelector<HTMLCanvasElement>("canvas.stars")!;
  const words = stage.querySelector<HTMLElement>(".around-text");
  const pen = canvas.getContext("2d");
  const stars = sky();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let t = 0; // 0 at the Earth, 1 at the moon
  let run: { from: number; to: number; start: number; time: number } | null = null;
  let from: Spot | null = null; // where the globe was turned to when the flight began
  let was = 0;
  // Where each ball rests in the orb. They need not be the same: on a narrow screen the moon leaves room for its text.
  type Disc = { x: number; y: number; r: number };
  let rest: Disc | null = null, berth: Disc | null = null;
  let drawn = "";
  let frame = 0;
  let seen = false;
  const told = new Map<HTMLElement, string>();

  /** Writes a style only when it has changed. */
  const tell = (el: HTMLElement, name: string, value: string) => {
    const key = `${name}:${value}`;
    if (name === "transform") {
      if (told.get(el) === key) return;
      told.set(el, key);
    }
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  };
  const hide = (el: HTMLElement) => {
    tell(el, "visibility", "hidden");
    tell(el, "transform", "none");
  };

  function show(scene: number, before: number) {
    if (scene !== 0 && scene !== 1) {
      // Neither is on show. The camera stays where it is while they fade.
      run = null;
      stage.removeAttribute("data-flying");
      return;
    }
    const to = scene;
    if (still.matches || (before !== 0 && before !== 1) || to === t) {
      run = null;
      t = to;
      stage.removeAttribute("data-flying");
      return;
    }
    run = { from: t, to, start: performance.now(), time: FLIGHT * abs(to - t) };
    // Set at once, so that neither fades out or in: the flight is how they come and go.
    stage.setAttribute("data-flying", "");
  }

  function step(now: number) {
    frame = seen ? requestAnimationFrame(step) : 0;
    const earth = orb.querySelector<SolvarvEarth>("solvarv-earth");
    const moon = orb.querySelector<SolvarvMoon>("solvarv-moon");

    if (run) {
      const p = clamp((now - run.start) / run.time);
      t = run.from + (run.to - run.from) * (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
      if (p >= 1) {
        t = run.to;
        run = null;
        stage.removeAttribute("data-flying");
      }
    }

    if (was >= 1 && t < 1) leave();
    const view = earth?.shown ?? { lat: 20, lon: 0, moment: Date.now() };
    if (t > 0) from ??= { lat: view.lat, lon: view.lon };
    else if (from) {
      earth?.face(from.lat, from.lon, false);
      from = null;
    }
    was = t;
    const start = from ?? view;

    // One that is not on show has no size. Then the other one says where a ball rests.
    const home = earth?.offsetWidth ? ball(earth, EARTH_SHARE) : null;
    const port = moon?.offsetWidth ? ball(moon, MOON_SHARE) : null;
    if (home) rest = home;
    if (port && moon!.view !== "year") berth = port;
    const [a, b] = [rest ?? berth, berth ?? rest];
    if (!a || !b) return;
    // The picture has its middle where the Earth rests at one end and where the moon rests at the other, and slides between.
    const slid = ease(clamp(t));
    const eye = { x: a.x + (b.x - a.x) * slid, y: a.y + (b.y - a.y) * slid, r: a.r + (b.r - a.r) * slid };
    // The Earth has its own size from NEAR, and the moon its own from `close`.
    const lens = eye.r * NEAR;
    const close = MOON * NEAR;
    // What can be seen is the stage, and the orb is only a part of it.
    const [wide, tall, offX, offY] = [stage.clientWidth, stage.clientHeight, orb.offsetLeft, orb.offsetTop];

    const over = moonAt(view.moment).over;
    const m = toward(over);
    const [right0, up0, back0] = face(start);
    // At the moon the camera has the Earth behind it, and north up as the moon is drawn. South of the equator that is the other way up.
    const south = (moon?.lat ?? 1) < 0 ? -1 : 1;
    const up1 = scale(face(over)[1], south);
    // It goes round the Earth to the side the moon is on, and out. The way left to the moon shrinks evenly, so the moon grows evenly.
    const side = swing(back0, m, up0, ease(clamp(t / 0.65)));
    const at = scale(side, FAR - (FAR - NEAR) ** (1 - t) * close ** t);
    // It turns from the Earth to the moon in the first half, and then keeps the moon in the middle.
    const back1 = unit(add(at, scale(m, -FAR)));
    const right1 = unit(cross(up1, back1));
    const turn = between(turnTo(right0, up0, back0), turnTo(right1, cross(back1, right1), back1), ease(clamp(t / 0.5)));
    const [right, up, back] = [turned(turn, [1, 0, 0]), turned(turn, [0, 1, 0]), turned(turn, [0, 0, 1])];

    const see = (where: Vec3, radius: number) => {
      const d: Vec3 = [where[0] - at[0], where[1] - at[1], where[2] - at[2]];
      const z = -dot(d, back);
      return { x: eye.x + (lens * dot(d, right)) / z, y: eye.y - (lens * dot(d, up)) / z, r: (lens * radius) / z, z };
    };
    const roll = (north: Vec3) => atan2(dot(north, right), dot(north, up));
    /** Puts a picture where the camera sees its ball. */
    const put = (el: HTMLElement, lies: NonNullable<typeof home>, sees: ReturnType<typeof see>, rolled: number, rests: boolean, shy = false) => {
      const size = sees.r / lies.r;
      const [dx, dy] = [sees.x - lies.x, sees.y - lies.y];
      const reach = sees.r * 1.4;
      const out = sees.z < 0.3 || size > 7 || sees.x + offX + reach < 0 || sees.x + offX - reach > wide || sees.y + offY + reach < 0 || sees.y + offY - reach > tall;
      if (out && !rests) return hide(el);
      // Words on a moon are hard to read, so it fades out before it gets to the text, and is gone when it touches it.
      let clear = 1;
      if (shy && !rests && words) {
        const [box, frame] = [words.getBoundingClientRect(), stage.getBoundingClientRect()];
        const [x, y] = [sees.x + offX + frame.left, sees.y + offY + frame.top];
        const gap = hypot(max(box.left - x, 0, x - box.right), max(box.top - y, 0, y - box.bottom)) - sees.r;
        clear = clamp(gap / 28);
        if (clear <= 0) return hide(el);
      }
      // Written as the browser gives it back, or it would count as changed every frame, and the Earth would draw anew for each.
      tell(el, "opacity", String(+clear.toFixed(2)));
      tell(el, "visibility", "visible");
      if (rests || (abs(dx) < 0.3 && abs(dy) < 0.3 && abs(size - 1) < 0.002 && abs(rolled) < 0.002)) return tell(el, "transform", "none");
      tell(el, "transform-origin", `${lies.half}px ${lies.half}px`);
      tell(el, "transform", `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rolled.toFixed(4)}rad) scale(${size.toFixed(4)})`);
    };

    const earthSeen = see([0, 0, 0], 1), moonSeen = see(scale(m, FAR), MOON);
    if (earth) {
      const spot = { lat: asin(clamp(side[2], -1, 1)) * (180 / PI), lon: atan2(side[1], side[0]) * (180 / PI) };
      const shows = earth.shown;
      if (t > 0 && abs(shows.lat - max(-85, min(85, spot.lat))) + abs(shows.lon - spot.lon) > 1e-3) earth.face(spot.lat, spot.lon, false);
      if (t >= 1) hide(earth);
      else if (home) put(earth, home, earthSeen, t > 0 ? roll(face(spot)[1]) : 0, t <= 0);
    }
    if (moon && port) put(moon, port, moonSeen, roll(up1), t >= 1, true);
    // The nearer one is in front.
    for (const layer of orb.querySelectorAll<HTMLElement>(".layer")) {
      if (layer.dataset.layer === "0") tell(layer, "z-index", earthSeen.z < moonSeen.z ? "2" : "1");
      if (layer.dataset.layer === "1") tell(layer, "z-index", earthSeen.z < moonSeen.z ? "1" : "2");
    }
    tell(stage, "--fly", t.toFixed(3));
    const where = t < 0.02 ? "earth" : t > 0.98 ? "moon" : "between";
    if (stage.dataset.at !== where) stage.dataset.at = where;

    // The stars are too far away for it to matter where the camera is. Only which way it looks.
    if (!pen) return;
    const dense = min(2, devicePixelRatio || 1);
    const [w, h] = [Math.round(wide * dense), Math.round(tall * dense)];
    const [cx, cy] = [eye.x + offX, eye.y + offY];
    const key = [w, h, cx, cy, lens, ...right, ...up].map((v) => v.toFixed(4)).join();
    if (key === drawn) return;
    drawn = key;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    pen.setTransform(dense, 0, 0, dense, 0, 0);
    pen.clearRect(0, 0, wide, tall);
    for (let i = 0; i < stars.length; i += 6) {
      const [sx, sy, sz] = [stars[i]!, stars[i + 1]!, stars[i + 2]!];
      const z = -(sx * back[0] + sy * back[1] + sz * back[2]);
      if (z < 0.2) continue;
      const x = cx + (lens * (sx * right[0] + sy * right[1] + sz * right[2])) / z;
      const y = cy - (lens * (sx * up[0] + sy * up[1] + sz * up[2])) / z;
      if (x < -2 || x > wide + 2 || y < -2 || y > tall + 2) continue;
      const size = stars[i + 3]!, tint = stars[i + 5]!;
      pen.globalAlpha = stars[i + 4]!;
      pen.fillStyle = tint < 0.15 ? "#ffd9b0" : tint < 0.5 ? "#cfdcff" : "#ffffff";
      pen.beginPath();
      pen.arc(x, y, size / 2, 0, 7);
      pen.fill();
    }
  }

  /** Turns the Earth so that the moon is out beside it, up to the right, where there is room on a narrow screen too. */
  function find() {
    const earth = orb.querySelector<SolvarvEarth>("solvarv-earth");
    if (!earth || t > 0) return;
    const over = moonAt(earth.shown.moment).over;
    const m = toward(over);
    const [east, north] = face(over);
    // The moon is this far from straight behind the Earth, which puts it just clear of the edge.
    const off = 29 * (PI / 180);
    let best: Spot | null = null, miss = Infinity;
    for (let turn = 0; turn < 360; turn += 3) {
      const a = turn * (PI / 180);
      const b = unit(add(scale(m, -cos(off)), add(scale(east, sin(off) * cos(a)), scale(north, sin(off) * sin(a)))));
      const spot = { lat: asin(clamp(b[2], -1, 1)) * (180 / PI), lon: atan2(b[1], b[0]) * (180 / PI) };
      if (abs(spot.lat) > 80) continue;
      const [right, up] = face(spot);
      const lies = atan2(dot(m, up), dot(m, right)) - 30 * (PI / 180);
      const far = abs(atan2(sin(lies), cos(lies)));
      if (far < miss) [miss, best] = [far, spot];
    }
    if (best) earth.face(best.lat, best.lon);
  }

  new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
    if (seen && !frame) frame = requestAnimationFrame(step);
  }, { rootMargin: "60% 0px" }).observe(stage);
  return { show, find };
}
