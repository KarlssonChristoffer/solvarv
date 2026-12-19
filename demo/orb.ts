/** What the orb asks of the page round it. */
export type OrbHost = {
  /** The year of the day on show. */
  year(): number;
  /** The day on show, in days from 1 January of that year. */
  day(): number;
  /** Today, in days from 1 January of that year, or null in another year. */
  today(): number | null;
  /** A key that changes when the place does, and with it the light of the year. */
  place(): string;
  /** The height of the sun through a day of the year, in `rows` even steps from midnight. */
  heights(day: number, rows: number): ArrayLike<number>;
  /** The colour of the light at a height of the sun, as red, green, blue and alpha 0 to 255. */
  ink(altitude: number): number[];
  /** Before a date is taken hold of: whatever plays stops. */
  grabDate(): void;
  /** Sets the day, in days from 1 January of the year on show. */
  setDay(day: number): void;
  /** The date was let go of. */
  doneDate(): void;
  /** The storm on show, whether it was chosen, and the one measured last if that is known. */
  storm(): { kp: number; chosen: boolean; live: number | null };
  /** Sets the storm; `done` once it is let go of. */
  setStorm(kp: number, done: boolean): void;
  /** Where the sun stands on the time ring, in turns from the top, and how high it is. */
  sun(): { turn: number; altitude: number } | null;
  /** A day of the year as the page writes it. */
  dayName(day: number): string;
};

const TAU = 2 * Math.PI;
/** The one green of what is now: today, and the storm as measured. */
const LIVE = "#8fd6a4";
const FONT = '"Familjen Grotesk Variable", sans-serif';
const half = (turns: number) => turns - Math.round(turns);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** How many days a year has, and on which of them each month starts. */
function calendar(year: number) {
  const jan = Date.UTC(year, 0, 1), day = (t: number) => Math.round((t - jan) / 86_400_000);
  return { days: day(Date.UTC(year + 1, 0, 1)), starts: MONTHS.map((_, m) => day(Date.UTC(year, m, 1))) };
}

// The orb, in parts of its radius. The canvas is wider than the glass, so the storm can arch over it.
const BOX = 1.26;
const BAND = 0.784, BAND_W = 0.078;
const TICKS = [0.948, 0.972];
const MONTH_R = 0.905;
const WINDOW = 0.70;
const STORM_R = 1.115, STORM_SPAN = 0.138;
const STORM_IN = 0.99, STORM_OUT = 1.26;

/** The storm in colour, from a calm grey-green through the green of the lights to the red of a great storm. */
const STORM_INKS = [[0, 74, 112, 104], [0.3, 88, 186, 132], [0.55, 156, 204, 122], [0.76, 226, 172, 98], [1, 216, 96, 100]];
function stormInk(t: number): number[] {
  for (let i = 1; i < STORM_INKS.length; i++) {
    const [b, ...to] = STORM_INKS[i]!, [a, ...from] = STORM_INKS[i - 1]!;
    if (t <= b! || i === STORM_INKS.length - 1) {
      const k = clamp((t - a!) / (b! - a!), 0, 1);
      return from.map((v, j) => Math.round(v + (to[j]! - v) * k));
    }
  }
  return [255, 255, 255];
}
/** Where on the arch a storm strength stands, in turns from the top. */
const stormTurn = (kp: number) => -STORM_SPAN + (clamp(kp, 0, 9) / 9) * 2 * STORM_SPAN;

/** The round control: the year goes round as an orbit with the Earth on it, the storm arches over the
 *  top, and the time ring sits inside. Each part is turned the way it goes round, and only as far as the
 *  pointer travels: nothing jumps to where it is taken hold of. */
export function orbControl(box: HTMLElement, host: OrbHost) {
  const canvas = box.querySelector<HTMLCanvasElement>(".orb-glass")!;
  const ctx = canvas.getContext("2d")!;
  const orbit = box.querySelector<HTMLElement>("#orbit")!;
  const arch = box.querySelector<HTMLElement>("#storm")!;

  // The storm is taken hold of only on its arch: the rest of its box lets presses through to what is under it.
  const edge: string[] = [];
  const pt = (turn: number, r: number) => `${(50 + (r * Math.sin(turn * TAU) * 50) / BOX).toFixed(2)}% ${(50 - (r * Math.cos(turn * TAU) * 50) / BOX).toFixed(2)}%`;
  const wide = STORM_SPAN + 0.03;
  for (let i = 0; i <= 16; i++) edge.push(pt(-wide + (2 * wide * i) / 16, STORM_OUT));
  for (let i = 16; i >= 0; i--) edge.push(pt(-wide + (2 * wide * i) / 16, STORM_IN));
  arch.style.clipPath = `polygon(${edge.join(", ")})`;

  /** The light of the year, worked out once a place: for each day, the light from midnight to midnight. */
  const ROWS = 72;
  let lightKey = "", light: number[][][] = [], year = calendar(new Date().getUTCFullYear());
  function know() {
    const key = `${host.place()},${host.year()}`;
    if (key === lightKey) return;
    lightKey = key;
    year = calendar(host.year());
    light = [];
    for (let d = 0; d < year.days; d++) {
      const h = host.heights(d, ROWS), row: number[][] = [];
      // Only daylight is drawn full; twilight fades and night is nearly clear, so the band is wide in
      // summer and a thread in winter even where the nights of summer stay light.
      for (let i = 0; i < ROWS; i++) {
        const ink = host.ink(h[i]!), up = h[i]! > -0.833 ? 1 : 0.06 + 0.5 * Math.max(0, (h[i]! + 12) / 11.2) ** 2;
        row.push([ink[0]!, ink[1]!, ink[2]!, ink[3]! * 0.92 * up]);
      }
      light.push(row);
    }
  }

  const base = document.createElement("canvas");
  let based = "";
  /** The date while it glides, as a fraction of a day; otherwise the day on show. */
  let gliding: number | null = null;
  /** The storm while it is held, before it settles on a whole step. */
  let stormHeld: number | null = null;

  function draw() {
    const w = canvas.clientWidth;
    if (!w) return;
    know();
    const dpr = Math.min(2, devicePixelRatio || 1), px = Math.round(w * dpr);
    if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px;
    const R = w / 2 / BOX, s = R / 120;
    const key = `${lightKey},${px}`;
    if (key !== based) {
      based = key;
      base.width = base.height = px;
      paint(base.getContext("2d")!, R, s, dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, px / 2, px / 2);
    const xy = (turn: number, r: number): [number, number] => [r * R * Math.sin(turn * TAU), -r * R * Math.cos(turn * TAU)];
    const ring = (a: number, b: number, r: number) => {
      ctx.beginPath();
      ctx.arc(0, 0, r * R, a * TAU - Math.PI / 2, b * TAU - Math.PI / 2, b < a);
    };

    // The edge of the glass catches the light from where the sun is on the ring, as on the clock.
    const sun = host.sun();
    if (sun) {
      const [r, g, b] = host.ink(Math.max(sun.altitude, -4));
      const up = sun.altitude > -0.833;
      ctx.lineWidth = 2.6 * s;
      for (let i = -12; i < 12; i++) {
        const t = (i + 0.5) / 12, alpha = (up ? 0.95 : 0.45) * Math.pow(Math.cos((t * Math.PI) / 2), 2);
        ctx.strokeStyle = `rgb(${r} ${g} ${b} / ${alpha.toFixed(3)})`;
        ring(sun.turn + (i / 12) * 0.2, sun.turn + ((i + 1.05) / 12) * 0.2, 0.986);
        ctx.stroke();
      }
    }

    // Today, a small green dot just outside the orbit, so the way back is always in sight.
    const now = host.today();
    if (now !== null) {
      ctx.beginPath();
      ctx.arc(...xy((now + 0.5) / year.days, BAND + BAND_W), 2.6 * s, 0, TAU);
      ctx.fillStyle = LIVE;
      ctx.lineWidth = 1.4 * s;
      ctx.strokeStyle = "rgb(8 9 22 / .8)";
      ctx.stroke();
      ctx.fill();
    }

    // The Earth on its way round, lit on the side that faces the middle, where the sun would be.
    const day = gliding ?? host.day(), at = (day + 0.5) / year.days, [ex, ey] = xy(at, BAND);
    const held = orbit.classList.contains("held"), big = (held ? 1.18 : 1) * s;

    // The names of the months, outside the orbit; the one the Earth passes steps back for it.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 ${Math.max(10, 9.6 * s)}px ${FONT}`;
    for (let m = 0; m < 12; m++) {
      const [mx, my] = xy((year.starts[m]! + 15) / year.days, MONTH_R), near = Math.hypot(mx - ex, my - ey) / (22 * s);
      ctx.fillStyle = `rgb(255 255 255 / ${(0.6 * clamp(near * near - 0.15, 0.12, 1)).toFixed(3)})`;
      ctx.fillText(MONTHS[m]!, mx, my);
    }

    ctx.beginPath();
    ctx.arc(ex, ey, 9.5 * big, 0, TAU);
    ctx.fillStyle = "rgb(8 9 22 / .6)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5 * big, 0, TAU);
    ctx.fillStyle = "#2b2d47";
    ctx.fill();
    const toward = Math.atan2(-ey, -ex);
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5 * big, toward - Math.PI / 2, toward + Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = "#f6ecd6";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5 * big, 0, TAU);
    ctx.lineWidth = 1.6 * s;
    ctx.strokeStyle = "#fff";
    ctx.stroke();

    // The storm: lit from calm up to where it stands.
    const { kp, chosen, live } = host.storm();
    const strength = stormHeld ?? kp, to = stormTurn(strength), steps = 36;
    ctx.lineWidth = 6 * s;
    ctx.lineCap = "round";
    for (let i = 0; i < steps; i++) {
      const a = -STORM_SPAN + ((to + STORM_SPAN) * i) / steps, b = -STORM_SPAN + ((to + STORM_SPAN) * (i + 1)) / steps;
      if (b - a < 1e-5) break;
      const [r, g, bl] = stormInk((((a + b) / 2 + STORM_SPAN) / (2 * STORM_SPAN)));
      ctx.strokeStyle = `rgb(${r} ${g} ${bl})`;
      ring(a, b + (i < steps - 1 ? 0.001 : 0), STORM_R);
      ctx.stroke();
      ctx.lineCap = "butt";
    }
    ctx.lineCap = "butt";
    // The one measured last stays marked, a small green ring, when another was chosen.
    if (chosen && live !== null) {
      const [lx, ly] = xy(stormTurn(live), STORM_R);
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5 * s, 0, TAU);
      ctx.lineWidth = 1.8 * s;
      ctx.strokeStyle = LIVE;
      ctx.fillStyle = "rgb(8 9 22 / .7)";
      ctx.fill();
      ctx.stroke();
    }
    // The handle: solid when chosen, a ring round a green dot when it follows the measured storm.
    const [hx, hy] = xy(to, STORM_R), hb = (arch.classList.contains("held") ? 1.18 : 1) * s, [cr, cg, cb] = stormInk(clamp(strength, 0, 9) / 9);
    ctx.beginPath();
    ctx.arc(hx, hy, 11 * hb, 0, TAU);
    ctx.fillStyle = "rgb(8 9 22 / .6)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, hy, 7.5 * hb, 0, TAU);
    ctx.fillStyle = chosen ? "#fff" : "#10111d";
    ctx.fill();
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = chosen ? `rgb(${cr} ${cg} ${cb})` : "#fff";
    ctx.stroke();
    // Following the storm measured now, it has the green dot of what is live; before that is known, none.
    if (!chosen && live !== null) {
      ctx.beginPath();
      ctx.arc(hx, hy, 3.2 * hb, 0, TAU);
      ctx.fillStyle = LIVE;
      ctx.fill();
    }

    // Where the keys are, a fine line round the part they turn.
    ctx.strokeStyle = "rgb(255 255 255 / .9)";
    ctx.lineWidth = 1.5 * s;
    if (arch.matches(":focus-visible")) {
      ctx.lineCap = "round";
      for (const r of [STORM_R - 0.06, STORM_R + 0.06]) {
        ring(-STORM_SPAN - 0.01, STORM_SPAN + 0.01, r);
        ctx.stroke();
      }
      ctx.lineCap = "butt";
    }
    if (orbit.matches(":focus-visible")) {
      for (const r of [BAND - BAND_W - 0.03, TICKS[1]! + 0.02]) {
        ring(0, 1, r);
        ctx.stroke();
      }
    }

    orbit.setAttribute("aria-valuemax", String(year.days - 1));
    orbit.setAttribute("aria-valuenow", String(Math.round(host.day())));
    arch.setAttribute("aria-valuenow", String(Math.round(strength)));
  }

  /** What stays the same for a place and a size: the glass, the year's light round it, the months and the storm's track. */
  function paint(c: CanvasRenderingContext2D, R: number, s: number, dpr: number) {
    const px = c.canvas.width;
    c.setTransform(dpr, 0, 0, dpr, px / 2, px / 2);
    const xy = (turn: number, r: number): [number, number] => [r * R * Math.sin(turn * TAU), -r * R * Math.cos(turn * TAU)];
    const ring = (a: number, b: number, r: number) => {
      c.beginPath();
      c.arc(0, 0, r * R, a * TAU - Math.PI / 2, b * TAU - Math.PI / 2, b < a);
    };

    // A disc of dark glass with a soft shadow under it, so it lifts off the picture.
    c.save();
    c.shadowColor = "rgb(0 0 10 / .45)";
    c.shadowBlur = 24 * s * dpr;
    c.shadowOffsetY = 6 * s * dpr;
    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    const glass = c.createRadialGradient(0, -R * 0.4, R * 0.1, 0, 0, R);
    glass.addColorStop(0, "rgb(20 22 40 / .55)");
    glass.addColorStop(1, "rgb(8 9 22 / .72)");
    c.fillStyle = glass;
    c.fill();
    c.restore();
    // Light lies on the upper part of the curved glass.
    const sheen = c.createLinearGradient(0, -R, 0, 0);
    sheen.addColorStop(0, "rgb(255 255 255 / .07)");
    sheen.addColorStop(1, "rgb(255 255 255 / 0)");
    c.beginPath();
    c.arc(0, 0, R * 0.985, 0, TAU);
    c.fillStyle = sheen;
    c.fill();
    // Its edge is cut at a slant: a thin light line outside, a dark one in.
    c.lineWidth = 1.2 * s;
    c.strokeStyle = "rgb(255 255 255 / .16)";
    ring(0, 1, 0.995);
    c.stroke();
    c.strokeStyle = "rgb(0 0 8 / .5)";
    ring(0, 1, 0.972);
    c.stroke();

    // The months, cut fine: the seasons' turns longer.
    for (let m = 0; m < 12; m++) {
      const a = year.starts[m]! / year.days, long = m % 3 === 0;
      c.strokeStyle = `rgb(255 255 255 / ${long ? 0.5 : 0.3})`;
      c.lineWidth = (long ? 1.6 : 1.1) * s;
      c.beginPath();
      c.moveTo(...xy(a, TICKS[0]! - (long ? 0.012 : 0)));
      c.lineTo(...xy(a, TICKS[1]!));
      c.stroke();
    }

    // The year's light along the orbit: across it a day from midnight through noon to midnight, so
    // the band is wide where the days are long and a thread where the sun stays away.
    const img = c.createImageData(px, px), mid = px / 2, Rp = R * dpr, inner = (BAND - BAND_W) * Rp, outer = (BAND + BAND_W) * Rp;
    for (let y = Math.floor(mid - outer); y < Math.ceil(mid + outer); y++) {
      for (let x = Math.floor(mid - outer); x < Math.ceil(mid + outer); x++) {
        const dx = x + 0.5 - mid, dy = y + 0.5 - mid, r = Math.hypot(dx, dy);
        if (r < inner - 1 || r > outer + 1) continue;
        const turn = ((Math.atan2(dx, -dy) / TAU) % 1 + 1) % 1;
        const d = Math.min(year.days - 1, Math.floor(turn * year.days));
        const u = clamp((r - inner) / (outer - inner), 0, 1);
        const row = Math.min(ROWS - 1, Math.floor(u * ROWS));
        const ink = light[d]![row]!;
        const cover = clamp(Math.min(r - inner + 0.5, outer - r + 0.5), 0, 1);
        img.data.set([ink[0]!, ink[1]!, ink[2]!, ink[3]! * cover], (y * px + x) * 4);
      }
    }
    // A dark channel the whole way round, so the width of the light in it reads as the length of the day.
    c.lineWidth = 2 * BAND_W * R;
    c.strokeStyle = "rgb(3 4 12 / .55)";
    ring(0, 1, BAND);
    c.stroke();
    const band = document.createElement("canvas");
    band.width = band.height = px;
    band.getContext("2d")!.putImageData(img, 0, 0);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(band, 0, 0);
    c.restore();

    // The window the time ring sits in.
    c.beginPath();
    c.arc(0, 0, WINDOW * R, 0, TAU);
    c.fillStyle = "rgb(4 5 14 / .28)";
    c.fill();
    c.lineWidth = 1 * s;
    c.strokeStyle = "rgb(255 255 255 / .07)";
    c.stroke();

    // The storm's track, faint in a dark channel so it reads on a bright sky too, with a notch at
    // each step, and its two ends named.
    c.lineWidth = 9 * s;
    c.lineCap = "round";
    c.strokeStyle = "rgb(8 9 22 / .42)";
    ring(-STORM_SPAN, STORM_SPAN, STORM_R);
    c.stroke();
    c.lineWidth = 6 * s;
    c.lineCap = "round";
    for (let i = 0; i < 36; i++) {
      const a = -STORM_SPAN + (2 * STORM_SPAN * i) / 36, b = a + (2 * STORM_SPAN) / 36;
      const [r, g, bl] = stormInk((i + 0.5) / 36);
      c.strokeStyle = `rgb(${r} ${g} ${bl} / .3)`;
      ring(a, b + (i < 35 ? 0.001 : 0), STORM_R);
      c.stroke();
      c.lineCap = "butt";
    }
    c.lineCap = "butt";
    c.fillStyle = "rgb(255 255 255 / .35)";
    for (let k = 1; k < 9; k++) {
      c.beginPath();
      c.arc(...xy(stormTurn(k), STORM_R), 1.1 * s, 0, TAU);
      c.fill();
    }
    // Its two ends named, each on a dark backing so it reads over any sky.
    const size = Math.max(11, 10.5 * s);
    c.font = `500 ${size}px ${FONT}`;
    c.textBaseline = "middle";
    const [lx, ly] = xy(-STORM_SPAN, STORM_R), [rx, ry] = xy(STORM_SPAN, STORM_R);
    for (const [word, x, y, right] of [["Calm", lx - 9 * s, ly + 2 * s, true], ["Extreme", rx + 9 * s, ry + 2 * s, false]] as const) {
      const w = c.measureText(word).width, pad = size * 0.5;
      c.beginPath();
      c.roundRect(right ? x - w - pad : x - pad, y - size * 0.75, w + 2 * pad, size * 1.5, size * 0.75);
      c.fillStyle = "rgb(12 13 26 / .6)";
      c.fill();
      c.fillStyle = "rgb(255 255 255 / .82)";
      c.textAlign = right ? "right" : "left";
      c.fillText(word, x, y);
    }
  }

  /** A part that is turned round the middle of the orb: only how far the pointer goes round counts. */
  function turnable(el: HTMLElement, act: { grab(): boolean; turn(by: number): void; let(speed: number): void }) {
    let grip: { id: number; x: number; y: number; on: boolean; touch: boolean; prev: PointerEvent; trail: [number, number][]; sum: number } | null = null;
    const angle = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect(), dx = e.clientX - b.x - b.width / 2, dy = e.clientY - b.y - b.height / 2;
      return { turn: Math.atan2(dx, -dy) / TAU, far: Math.hypot(dx, dy) / (b.width / 2 / BOX) };
    };
    el.addEventListener("pointerdown", (e) => {
      if (e.button || !act.grab()) return;
      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== "mouse", prev: e, trail: [], sum: 0 };
      try { el.setPointerCapture(e.pointerId); } catch { /* A pointer the page made up cannot be captured, and needs not be. */ }
      el.classList.add("held");
      draw();
    });
    el.addEventListener("pointermove", (e) => {
      if (!grip || e.pointerId !== grip.id) return;
      if (!grip.on) {
        if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < (grip.touch ? 6 : 2)) return;
        // From here it counts, so nothing leaps by the dead zone.
        grip.on = true;
        grip.prev = e;
        grip.trail = [[e.timeStamp, 0]];
        return;
      }
      const a = angle(grip.prev), b = angle(e);
      grip.prev = e;
      // Close to the middle the angle swings wildly, so nothing is read there.
      if (a.far < 0.3 || b.far < 0.3) return;
      const by = half(b.turn - a.turn);
      grip.sum += by;
      grip.trail.push([e.timeStamp, grip.sum]);
      while (grip.trail.length > 2 && e.timeStamp - grip.trail[0]![0] > 90) grip.trail.shift();
      act.turn(by);
    });
    const release = (thrown: boolean) => {
      if (!grip) return;
      let speed = 0;
      if (grip.on && thrown && grip.trail.length > 1) {
        const [t0, s0] = grip.trail[0]!, [t1, s1] = grip.trail[grip.trail.length - 1]!;
        if (t1 - t0 > 10 && performance.now() - t1 < 80) speed = (s1 - s0) / ((t1 - t0) / 1000);
      }
      grip = null;
      el.classList.remove("held");
      act.let(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : speed);
      draw();
    };
    el.addEventListener("pointerup", () => release(true));
    for (const type of ["pointercancel", "lostpointercapture"]) el.addEventListener(type, () => release(false));
  }

  // ---- The year: one turn of the orbit is one year. ----
  let day = 0, glide = 0;
  const wrapDay = (d: number) => ((d % year.days) + year.days) % year.days;
  const showDay = (d: number) => {
    gliding = wrapDay(d);
    const whole = Math.floor(gliding);
    if (whole !== host.day()) host.setDay(whole);
    draw();
  };
  /** Glides the Earth on to a day, slowing down, and stops there. */
  function glideTo(to: number) {
    cancelAnimationFrame(glide);
    const from = day, start = performance.now(), long = clamp(Math.abs(to - from) * 12, 160, 700);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / long), e = 1 - Math.pow(1 - t, 3);
      day = from + (to - from) * e;
      showDay(day);
      if (t < 1) glide = requestAnimationFrame(step);
      else {
        gliding = null;
        host.doneDate();
        draw();
      }
    };
    glide = requestAnimationFrame(step);
  }
  turnable(orbit, {
    grab: () => {
      cancelAnimationFrame(glide);
      host.grabDate();
      day = host.day() + 0.5;
      gliding = day;
      return true;
    },
    turn: (by) => {
      day += by * year.days;
      showDay(day);
    },
    // Let go while turning and it runs on a quarter of a second of that, at most a month, and settles on a day.
    let: (speed) => {
      const on = Math.abs(speed) > 0.02 ? clamp(speed * year.days * 0.25, -30, 30) : 0;
      glideTo(Math.floor(day + on) + 0.5);
    },
  });
  let wheelDay: { at: number; last: number } | null = null;
  orbit.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 1 ? by * 33 : e.deltaMode === 2 ? by * 400 : by;
    if (!wheelDay || e.timeStamp - wheelDay.last > 400) {
      cancelAnimationFrame(glide);
      gliding = null;
      host.grabDate();
      wheelDay = { at: host.day(), last: 0 };
    }
    wheelDay.last = e.timeStamp;
    // A notch is three days; a touchpad goes by as much as it moves.
    wheelDay.at += clamp((px / 100) * 3, -10, 10);
    host.setDay(wrapDay(Math.round(wheelDay.at)));
    draw();
    clearTimeout(wheelDone);
    wheelDone = setTimeout(host.doneDate, 400);
  }, { passive: false });
  let wheelDone: ReturnType<typeof setTimeout>;
  orbit.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key];
    if (by === undefined && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    host.grabDate();
    cancelAnimationFrame(glide);
    gliding = null;
    host.setDay(e.key === "Home" ? 0 : e.key === "End" ? year.days - 1 : wrapDay(host.day() + by!));
    host.doneDate();
    draw();
  });

  // ---- The storm: drawn along its arch from calm to extreme, a step about every eleven degrees. ----
  let kp = 0, settle = 0, from = 0;
  const STEP = (2 * STORM_SPAN) / 9;
  /** Whether the storm was moved off the one on show: until it goes half a step, a touch changes nothing. */
  const moved = () => host.storm().chosen || Math.abs(kp - from) >= 0.5;
  turnable(arch, {
    grab: () => {
      cancelAnimationFrame(settle);
      kp = from = stormHeld ?? host.storm().kp;
      return true;
    },
    turn: (by) => {
      kp = clamp(kp + by / STEP, 0, 9);
      if (!moved()) return draw();
      stormHeld = kp;
      const tenth = Math.round(kp * 10) / 10;
      if (tenth !== host.storm().kp || !host.storm().chosen) host.setStorm(tenth, false);
      draw();
    },
    // It settles on the nearest whole step, the way it was going.
    let: (speed) => {
      if (stormHeld === null) return;
      const to = clamp(Math.round(kp + clamp((speed / STEP) * 0.12, -1, 1)), 0, 9), from = kp, start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 220), e = 1 - Math.pow(1 - t, 3);
        stormHeld = from + (to - from) * e;
        if (t < 1) {
          host.setStorm(Math.round(stormHeld * 10) / 10, false);
          draw();
          settle = requestAnimationFrame(step);
        } else {
          stormHeld = null;
          host.setStorm(to, true);
          draw();
        }
      };
      settle = requestAnimationFrame(step);
    },
  });
  let wheelKp: { at: number; from: number; last: number } | null = null;
  arch.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const px = e.deltaMode === 1 ? by * 33 : e.deltaMode === 2 ? by * 400 : by;
    if (!wheelKp || e.timeStamp - wheelKp.last > 400) wheelKp = { at: host.storm().kp, from: Math.round(host.storm().kp), last: 0 };
    wheelKp.last = e.timeStamp;
    // A notch is a step; scrolling down turns it on clockwise, towards extreme, as the other parts go forward.
    wheelKp.at = clamp(wheelKp.at + clamp(px / 100, -1, 1), 0, 9);
    const to = Math.round(wheelKp.at);
    if (to !== wheelKp.from || host.storm().chosen) host.setStorm(to, true);
    draw();
  }, { passive: false });
  arch.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -3, PageUp: 3 }[e.key];
    if (by === undefined && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    cancelAnimationFrame(settle);
    stormHeld = null;
    const at = Math.round(host.storm().kp);
    host.setStorm(e.key === "Home" ? 0 : e.key === "End" ? 9 : clamp(at + by!, 0, 9), true);
    draw();
  });

  for (const el of [orbit, arch]) for (const type of ["focus", "blur"]) el.addEventListener(type, () => draw());
  new ResizeObserver(() => draw()).observe(canvas);
  // Text on a canvas does not wait for its font, so the still part is drawn again once it is there.
  document.fonts?.ready.then(() => { based = ""; draw(); });
  return { draw };
}
