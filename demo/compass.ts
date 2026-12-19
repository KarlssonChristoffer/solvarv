import { altitudes, solarDay, sunDay, type DayNumber, type Place } from "../src/index";

/** The day the ring shows: its date, its place counted in winter time all year, and how many minutes
 *  the clocks on the wall are ahead of that on this date. */
export type RingDay = { date: DayNumber; place: Place; ahead: number };

/** What the ring asks of the page round it. Minutes are those on the wall and may be fractions. */
export type RingHost = {
  day(): RingDay;
  /** The minute on show, or null before the picture has one. */
  minute(): number | null;
  /** How much of a turn the picture sees across. */
  view(): number;
  /** Takes hold of the time where it is, before a pull. */
  grab(): void;
  /** Pulled by hand: the time follows closely. */
  pull(minute: number): void;
  /** Let go: the time glides there and stays. */
  rest(minute: number): void;
  /** A step from the keys. */
  step(minute: number): void;
  /** The colour of the light at a height of the sun, as red, green, blue and alpha 0 to 255. */
  ink(altitude: number): number[];
  /** A minute on the wall as the page writes it. */
  clock(minute: number): string;
  /** Told after each drawing, so what sits round the ring can follow the sun. */
  drawn?(): void;
};

const TAU = 2 * Math.PI;
const half = (turns: number) => turns - Math.round(turns);
const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const SHORT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const FONT = '"Familjen Grotesk Variable", sans-serif';

/** The ring: the horizon seen from above with north at the top. Its rim is lit where the sun is up
 *  that day, so a short winter day is a short bow low in the south and midsummer goes nearly round.
 *  The sun is a bead on it, at the way it really stands, and the picture faces the same way. Turn it
 *  and the bead goes as far round as the pointer does: nothing jumps to where it is taken hold of. */
export function compassRing(el: HTMLElement, host: RingHost) {
  const canvas = el.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const say = el.parentElement!.querySelector<HTMLElement>("#dial-way");
  const times = el.closest(".dial-row")?.querySelector<HTMLElement>(".dial-sun");
  let told = "";

  /** The sun's way for each minute of the day, worked out once a day and place. */
  let made = "";
  let sun = { noon: 720, declination: 0, lat: 0, winds: true, curve: new Float32Array(1) as Float32Array<ArrayBufferLike>, rise: null as number | null, set: null as number | null };
  function know() {
    const { date, place } = host.day();
    const key = `${date},${place.lat},${place.lon}`;
    if (key === made) return;
    made = key;
    const { noon, declination } = solarDay(date, place);
    const curve = altitudes(date, place, 720);
    const { sunrise, sunset } = sunDay(date, place, altitudes(date, place, 288));
    sun = { noon, declination, lat: (place.lat * Math.PI) / 180, winds: true, curve, rise: sunrise, set: sunset };
    // Between the tropics the sun swings from east to west over the top and does not go round.
    let round = 0;
    for (let m = 0; m < 1440; m += 10) round += half(way(m + 10) - way(m));
    sun.winds = Math.abs(round) > 0.5;
  }
  /** The way to the sun, 0 to 1 round from north through east, at a minute in winter time. As in the picture. */
  function way(m: number) {
    const hour = ((m - sun.noon) / 1440) * TAU;
    return (((0.5 + Math.atan2(Math.sin(hour), Math.sin(sun.lat) * Math.cos(hour) - Math.cos(sun.lat) * Math.tan(sun.declination)) / TAU) % 1) + 1) % 1;
  }
  /** Where on the ring a minute in winter time is, in turns clockwise from the top: the way to the
   *  sun, or where the sun does not go round, the hour as on a clock with noon at the top. */
  const pos = (m: number) => (sun.winds ? way(m) : wrap(m - sun.noon) / 1440);
  const height = (m: number) => sun.curve[Math.floor(wrap(m) / 2) % 720]!;

  const R = 71, W = 13;
  const xy = (turn: number, r: number): [number, number] => [r * Math.sin(turn * TAU), -r * Math.cos(turn * TAU)];
  const arc = (c: CanvasRenderingContext2D, a: number, b: number, r: number) => {
    c.beginPath();
    c.arc(0, 0, r, a * TAU - Math.PI / 2, b * TAU - Math.PI / 2, b < a);
  };
  /** What stays the same all day is drawn once a day, and only the sun and the view on top of it each time. */
  const base = document.createElement("canvas");
  let based = "";

  function draw() {
    know();
    const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth;
    if (!w) return;
    const px = Math.round(w * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const { ahead } = host.day();
    const k = w / 196;
    const key = `${made},${px},${ahead}`;
    if (key !== based) {
      based = key;
      base.width = base.height = px;
      const b = base.getContext("2d")!;
      b.setTransform(dpr * k, 0, 0, dpr * k, px / 2, px / 2);
      paint(b, k, ahead);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, px / 2, px / 2);
    // While it is held the sun is where the hand has it; the picture catches up a moment later.
    const wall = grip?.on ? wrap(grip.at) : host.minute();
    const now = (wall ?? 720) - ahead;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const look = way(now), at = pos(now), seen = wall === null || !sun.winds ? 0 : Math.min(0.45, host.view() / 2);
    // What the picture sees of the horizon, outside the rim.
    ctx.strokeStyle = "rgb(255 255 255 / .8)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    arc(ctx, look - seen, look + seen, R + W / 2 + 5);
    if (seen) ctx.stroke();
    ctx.lineCap = "butt";
    ctx.font = `600 ${11.5 / Math.min(1, k + 0.15)}px ${FONT}`;
    if (sun.winds) ["N", "E", "S", "W"].forEach((name, i) => {
      const inside = Math.abs(half(i / 4 - look)) < seen + 0.035;
      ctx.fillStyle = `rgb(255 255 255 / ${inside ? 0.3 : 0.72})`;
      ctx.fillText(name, ...xy(i / 4, R + W / 2 + 14.5));
    });

    if (wall === null) {
      shown = null;
      return host.drawn?.();
    }
    // The sun: whole while it is up, hollow under the horizon, and a little bigger while it is held.
    const up = height(now) > -0.833, [x, y] = xy(at, R), big = grip?.on ? 1.18 : 1;
    shown = { turn: at, altitude: height(now) };
    // A dark ring round it first, so it stands out also on the pale rim of a long day.
    ctx.beginPath();
    ctx.arc(x, y, 12.5 * big, 0, TAU);
    ctx.fillStyle = "rgb(8 9 22 / .55)";
    ctx.fill();
    ctx.shadowColor = up ? "rgb(255 214 150 / .95)" : "rgb(0 0 0 / .6)";
    ctx.shadowBlur = (up ? 14 : 5) * dpr * k;
    ctx.beginPath();
    ctx.arc(x, y, 9 * big, 0, TAU);
    ctx.fillStyle = up ? "#fff8e8" : "#10111d";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = up ? "#f5d391" : "#fff";
    ctx.stroke();

    const point = Math.round(look * 8) % 8;
    if (say) say.textContent = `facing ${SHORT[point]}`;
    el.setAttribute("aria-valuenow", String(Math.round(wall) % 1440));
    el.setAttribute("aria-valuetext", `${host.clock(wall)}, facing ${POINTS[point]}, the sun ${up ? "up" : "under the horizon"}`);
    host.drawn?.();
  }
  /** Where the sun was last drawn on the ring, and how high it stood. */
  let shown: { turn: number; altitude: number } | null = null;

  /** The day's part: the ground, the lit rim, the hours and the notches at sunrise and sunset. */
  function paint(ctx: CanvasRenderingContext2D, k: number, ahead: number) {
    // The ground inside, dark enough for the time to read.
    ctx.fillStyle = "rgb(6 7 18 / .42)";
    ctx.beginPath();
    ctx.arc(0, 0, R + W / 2, 0, TAU);
    ctx.fill();

    // The rim: where the sun is through the day, in the light it has there.
    ctx.lineWidth = W;
    for (let m = 0; m < 1440; m += 3) {
      const a = pos(m), d = half(pos(m + 3) - a), s = Math.sign(d || 1) * 0.0015;
      const [r, g, b, alpha] = host.ink(height(m + 1.5));
      ctx.strokeStyle = `rgb(${r} ${g} ${b} / ${(alpha! / 255).toFixed(3)})`;
      arc(ctx, a - s, a + d + s, R);
      ctx.stroke();
    }

    // Hours on the wall, inside the rim: closer where the sun goes round slowly, wider where fast.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let hour = 0; hour < 24; hour++) {
      const a = pos(hour * 60 - ahead), major = hour % 3 === 0;
      ctx.strokeStyle = `rgb(255 255 255 / ${major ? 0.55 : 0.22})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(...xy(a, R - W / 2 - 2));
      ctx.lineTo(...xy(a, R - W / 2 - (major ? 7 : 4.5)));
      ctx.stroke();
      if (major) {
        ctx.font = `500 ${10.5 / Math.min(1, k + 0.15)}px ${FONT}`;
        ctx.fillStyle = "rgb(255 255 255 / .58)";
        ctx.fillText(String(hour).padStart(2, "0"), ...xy(a, R - W / 2 - 13.5));
      }
    }

    // Sunrise and sunset, across the rim.
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.6;
    for (const m of [sun.rise, sun.set]) {
      if (m === null) continue;
      ctx.beginPath();
      ctx.moveTo(...xy(pos(m), R - W / 2 - 1));
      ctx.lineTo(...xy(pos(m), R + W / 2 + 1));
      ctx.stroke();
    }

    // Beside it, on a phone: when the sun comes up and goes down, on the wall.
    const said = sun.rise === null || sun.set === null
      ? `The sun does not ${Math.max(...sun.curve) > -0.833 ? "set" : "rise"}`
      : `<b>${host.clock(sun.rise + ahead)}</b> sunrise<br><b>${host.clock(sun.set + ahead)}</b> sunset`;
    if (times && said !== told) times.innerHTML = told = said;
  }

  /** The minutes it takes the sun to go `turns` further round from the minute `m` on the wall. */
  function minutesFor(turns: number, m: number) {
    know();
    // Where the sun does not go round, the ring counts the hours as a clock does, forward clockwise.
    if (!sun.winds) return turns * 1440;
    const { ahead } = host.day();
    let at = m - ahead;
    const parts = Math.max(1, Math.ceil(Math.abs(turns) / 0.004));
    for (let i = 0; i < parts; i++) {
      // Turns a minute just there, kept within a sensible span so it never stalls or races.
      const rate = half(way(at + 0.5) - way(at - 0.5));
      at += turns / parts / (Math.sign(rate || 1) * Math.min(3 / 1440, Math.max(0.4 / 1440, Math.abs(rate))));
    }
    return at + ahead - m;
  }

  const angle = (e: PointerEvent) => {
    const box = el.getBoundingClientRect(), dx = e.clientX - box.x - box.width / 2, dy = e.clientY - box.y - box.height / 2;
    return { turn: Math.atan2(dx, -dy) / TAU, far: Math.hypot(dx, dy) / (box.width / 196) };
  };
  let grip: { id: number; x: number; y: number; on: boolean; touch: boolean; prev: PointerEvent; at: number; trail: [number, number][] } | null = null;
  el.addEventListener("pointerdown", (e) => {
    const at = host.minute();
    if (e.button || at === null) return;
    host.grab();
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== "mouse", prev: e, at, trail: [] };
    try { el.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured, and needs not be. */ }
    el.classList.add("held");
  });
  el.addEventListener("pointermove", (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    if (!grip.on) {
      if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < (grip.touch ? 6 : 2)) return;
      // From here it counts, so nothing leaps by the dead zone.
      grip.on = true;
      grip.prev = e;
      grip.trail = [[e.timeStamp, grip.at]];
      return;
    }
    const a = angle(grip.prev), b = angle(e);
    grip.prev = e;
    // Right in the middle the angle swings wildly, so nothing is read there.
    if (a.far < 18 || b.far < 18) return;
    grip.at += minutesFor(half(b.turn - a.turn), grip.at);
    grip.trail.push([e.timeStamp, grip.at]);
    while (grip.trail.length > 2 && e.timeStamp - grip.trail[0]![0] > 90) grip.trail.shift();
    host.pull(wrap(grip.at));
    draw();
  });
  const release = (thrown: boolean) => {
    if (!grip) return;
    let to = grip.at;
    if (grip.on && thrown && grip.trail.length > 1) {
      const [t0, m0] = grip.trail[0]!, [t1, m1] = grip.trail[grip.trail.length - 1]!;
      // Let go while turning and it runs on a quarter of a second of that, at most an hour and a half.
      const speed = t1 - t0 > 10 && performance.now() - t1 < 80 ? (m1 - m0) / ((t1 - t0) / 1000) : 0;
      if (Math.abs(speed) > 20 && !matchMedia("(prefers-reduced-motion: reduce)").matches) to += Math.max(-90, Math.min(90, speed * 0.25));
    }
    const moved = grip.on;
    grip = null;
    el.classList.remove("held");
    if (moved) host.rest(wrap(to));
  };
  el.addEventListener("pointerup", () => release(true));
  for (const type of ["pointercancel", "lostpointercapture"]) el.addEventListener(type, () => release(false));
  // A wheel turns it too, a quarter of an hour a notch, and a touchpad by as much as it moves.
  let wheel: { at: number; last: number } | null = null;
  el.addEventListener("wheel", (e) => {
    const m = host.minute();
    e.preventDefault();
    e.stopPropagation();
    if (m === null) return;
    const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 1 ? by * 33 : e.deltaMode === 2 ? by * 400 : by;
    if (!wheel || e.timeStamp - wheel.last > 400) wheel = { at: m, last: 0 };
    wheel.last = e.timeStamp;
    wheel.at += Math.max(-60, Math.min(60, (px / 100) * 15));
    host.rest(wrap(wheel.at));
  }, { passive: false });
  el.addEventListener("keydown", (e) => {
    const m = host.minute();
    const by = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -120, PageUp: 120 }[e.key];
    if (m === null || (by === undefined && e.key !== "Home" && e.key !== "End")) return;
    e.preventDefault();
    host.step(e.key === "Home" ? 0 : e.key === "End" ? 1439 : wrap(m + (e.shiftKey ? Math.sign(by!) : by!)));
  });
  new ResizeObserver(() => draw()).observe(canvas);
  // Text on a canvas does not wait for its font, so the day's part is drawn again once it is there.
  document.fonts?.ready.then(() => { based = ""; draw(); });
  return { draw, sun: () => shown };
}
