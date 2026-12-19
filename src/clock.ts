import { still } from "./element.js";
import { size, type GL, type Program } from "./gl.js";
import { Feed, cloudAt, type Weather } from "./live.js";
import { moonAt, moonName } from "./luna.js";
import { SolvarvPicture } from "./picture.js";
import { DEEP, DIAL, FIGURES, HORIZON_AT, LIP, PANE } from "./scene-clock.js";
import { galaxyOver, overhead, starTime, stars, type Overhead } from "./stars.js";
import { DAY, clockTime, duration, moonAge, sunAltitude, sunAzimuth, sunDay, wallClock, type DayNumber, type Place } from "./sun.js";

const RAD = Math.PI / 180;
/** The steepest it leans, as a slope. */
const LEAN = 0.27;
/** The face goes out to 1.12 in the picture's own measure, where the clock's edge is just under 1. */
const FACE = 1.12;
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** What comes next for the sun at a place, said as how long there is to it: "sunset in 1 h 33 min".
 *  Where the sun does not rise or set that day, it is how many days that lasts. */
export function sunAhead(day: DayNumber, minute: number, place: Place): string {
  const sun = sunDay(day, place);
  const coming = ([["sunrise", sun.sunrise], ["sunset", sun.sunset]] as const)
    .filter((e): e is readonly ["sunrise" | "sunset", number] => e[1] !== null && e[1] > minute)
    .sort((a, b) => a[1] - b[1])[0];
  if (coming) return `${coming[0]} in ${duration(Math.max(1, coming[1] - minute))}`;
  const dark = sun.daylight === 0, bright = sun.daylight >= 1439;
  for (let more = 1; more <= 200; more++) {
    const then = sunDay(day + more, place);
    if (!dark && !bright) {
      // An ordinary evening: the next thing is the morning.
      if (then.sunrise !== null) return `sunrise in ${duration(more * 1440 - minute + then.sunrise)}`;
      if (then.sunset !== null) return `sunset in ${duration(more * 1440 - minute + then.sunset)}`;
      return then.daylight === 0 ? "no sun tomorrow" : "sun all night";
    }
    if (dark ? then.daylight > 0 : then.daylight < 1439) {
      if (more === 1) return dark ? "sun back tomorrow" : "sun sets tomorrow";
      return dark ? `no sun for ${more} days` : `sun up for ${more} more days`;
    }
  }
  return dark ? "no sun today" : "sun all night";
}

/** What `solvarv-turn` carries: the time the clock was turned to, or null when it was sent back to now. */
export type Turn = { time: string | null; turning: boolean };

// One pointer for every clock on the page. Each leans toward it from where it stands.
const clocks = new Set<SolvarvClock>();
let pointer: { x: number; y: number } | null = null;
let level: { beta: number; gamma: number; from: { beta: number; gamma: number } } | null = null;
let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  const tell = () => { for (const c of clocks) c.lean(); };
  addEventListener("pointermove", (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    tell();
  }, { passive: true });
  const gone = (e: Event) => {
    if (e.type !== "pointerup" || (e as PointerEvent).pointerType !== "mouse") pointer = null;
    tell();
  };
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, gone, { passive: true });
  document.documentElement.addEventListener("pointerleave", gone, { passive: true });
  // A phone in the hand: the clock stays put as the phone is turned around it. Where the browser
  // wants to be asked first, nothing is asked, and the clock leans to the finger only.
  addEventListener("deviceorientation", (e) => {
    if (e.beta === null || e.gamma === null) return;
    level = { beta: e.beta, gamma: e.gamma, from: level?.from ?? { beta: e.beta, gamma: e.gamma } };
    // The hand drifts, so what counts as level follows slowly.
    level.from.beta += (e.beta - level.from.beta) * 0.01;
    level.from.gamma += (e.gamma - level.from.gamma) * 0.01;
    tell();
  }, { passive: true });
}

/** The time at a place. The rim is the light of that place's day, the glass is its sky right now:
 *  the stars and the moon where they stand, seen from the ground with north at the top. It says how
 *  long there is to the next sunrise or sunset, and names the moon or a star that is pointed at.
 *
 * @tag solvarv-clock
 *
 * @attr {string} time - A date and time to hold it still at. The light glides there.
 * @attr {boolean} live - The clouds are those that are there now, from Open-Meteo.
 * @attr {number} flare - How much the sun spills its light over what is near it, 0 to 1. Default 1. Lower it where the clock is small, or is to sit in a picture.
 * @attr {boolean} worn - As it is on a watch: the date over the time, no sun once it has set, and what is written round the rim at any size.
 *
 * @fires {CustomEvent<Turn>} solvarv-turn - The sun was taken round the rim. `detail.time` is where to, or null for back to now. Set `time` to it and the clock stays there.
 *
 * @csspart face - The clock.
 * @csspart date - The day and the date, when it is worn.
 * @csspart time - The time.
 * @csspart next - How long there is to the next sunrise or sunset.
 */
export class SolvarvClock extends SolvarvPicture {
  static override observedAttributes = [...SolvarvPicture.observedAttributes, "time", "live", "flare", "worn"];
  protected readonly scene = DIAL;
  protected readonly sharpest = 2;

  #tick: ReturnType<typeof setInterval> | undefined;
  #written = "";
  #shown = 0;
  #gliding = false;
  #feed = new Feed(this);
  #cloud = 0;
  #sure = 0;

  #tilt: [number, number] = [0, 0];
  #toward: [number, number] = [0, 0];
  #box: DOMRect | null = null;

  // Turning it by hand.
  #turned: number | null = null;
  #grip: { id: number; angle: number } | null = null;
  #keyed = false;
  // What is pointed at in the window, to be named.
  #point: { x: number; y: number } | null = null;
  #marked = "";
  #leant = "";
  #ahead: { key: string; text: string } | null = null;

  // The sheet under the glass: the figures and the stars.
  #sheet: HTMLCanvasElement | null = null;
  #sheetKey = "";
  #stamp = 0;
  #held: { gl: GL; texture: WebGLTexture; stamp: number } | null = null;
  #figures = false;
  #fonts = 0;
  #sky: { key: string; moon: [number, number, number, number]; sun: [number, number, number]; pole: Overhead; core: Overhead } | null = null;

  /** The moment it shows, in ms. Set `time` to a date and time to hold it still. */
  get moment(): number {
    return this.#turned ?? this.#fixed ?? Date.now();
  }
  get #fixed(): number | null {
    const held = this.stamp();
    return Number.isFinite(held) ? held : null;
  }

  /** The weather it draws its clouds from. Set it to your own, `{ cloud: 0.8 }`, or let `live` ask
   *  for it. Null when the clouds are made up from the date. */
  get weather(): Weather | null { return this.#feed.own ?? this.#feed.read(); }
  set weather(w: Partial<Weather> | null) { this.#feed.own = w; }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === "time" && old !== value && !this.#grip) this.#gliding = true;
    super.attributeChangedCallback(name, old, value);
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#tick = setInterval(() => this.wake(), 1000);
    clocks.add(this);
    watch();
    document.fonts?.addEventListener("loadingdone", this.#fontsIn);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    clocks.delete(this);
    document.fonts?.removeEventListener("loadingdone", this.#fontsIn);
    if (this.#held && !this.#held.gl.isContextLost()) this.#held.gl.deleteTexture(this.#held.texture);
    this.#held = null;
    super.disconnectedCallback();
  }
  #fontsIn = () => {
    this.#fonts++;
    this.wake();
  };

  protected template() {
    return `<style>
      :host { container-type: inline-size; }
      .face { position: relative; aspect-ratio: 1; outline: 0; }
      .face:focus-visible::after { content: ""; position: absolute; inset: 5.5%; border-radius: 50%; outline: 2px solid var(--_ink); outline-offset: 2px; pointer-events: none; }
      canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      .text { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; color: #fff; text-shadow: 0 0 .06em rgb(0 10 40 / .35), 0 .02em .45em rgb(0 10 40 / .5); pointer-events: none; }
      .face.glass .text { opacity: 0; }
      .face.plain { border: 2cqw solid var(--_night); border-radius: 50%; }
      .plain .text { color: var(--_ink); text-shadow: none; }
      time { font-size: 19cqw; line-height: 1; font-weight: 600; letter-spacing: -0.045em; }
      .next { margin-top: 1.6cqw; font-size: max(12px, 4.1cqw); line-height: 1.2; font-weight: 500; }
      @container (max-width: 179px) { .next { display: none; } }
      .rim { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .rim circle { pointer-events: stroke; touch-action: none; cursor: grab; }
      .rim.held circle { cursor: grabbing; }
      .plain .rim { display: none; }
      .marks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .plain .marks { display: none; }
      .marks text { fill: var(--_ink); font-size: 5.1px; font-weight: 500; letter-spacing: .02em; opacity: .66; text-anchor: middle; }
      .marks .hour { opacity: .4; }
      @container (max-width: 399px) { .marks { display: none; } }
      .date { display: none; margin-bottom: .6cqw; font-size: 4.1cqw; line-height: 1.2; font-weight: 500; white-space: pre; }
      :host([worn]) .date { display: block; }
      :host([worn]) .next { display: block; margin-top: .6cqw; font-size: 4.1cqw; }
      :host([worn]) .face:not(.plain) .marks { display: block; }
      .name { position: absolute; left: 0; top: 0; pointer-events: none; }
      .name i { position: absolute; left: -1.5cqw; top: -1.5cqw; width: 3cqw; height: 3cqw; box-sizing: border-box; border: 1px solid rgb(255 255 255 / .75); border-radius: 50%; }
      .name.moon i { left: -6.2cqw; top: -6.2cqw; width: 12.4cqw; height: 12.4cqw; }
      .name span { position: absolute; left: 0; bottom: 2.4cqw; translate: -50% 0; padding: .25em .7em; border-radius: 99px; background: rgb(4 8 24 / .72); color: #fff; font-size: max(11px, 2.5cqw); font-weight: 500; line-height: 1.3; white-space: nowrap; }
      .name.moon span { bottom: 7.2cqw; }
    </style>
    <div class="face" part="face" role="slider" tabindex="0" aria-label="The day" aria-valuemin="0" aria-valuemax="1439"><canvas part="canvas"></canvas><div class="text" aria-hidden="true"><span class="date" part="date"></span><time part="time"></time><span class="next" part="next"></span></div><svg class="marks" viewBox="-112 -112 224 224" aria-hidden="true"><defs></defs><g></g></svg><svg class="rim" viewBox="-112 -112 224 224" aria-hidden="true"><circle r="88.4" fill="none" stroke="transparent" stroke-width="22"/></svg><div class="name" aria-hidden="true" hidden><i></i><span></span></div></div>`;
  }

  protected override ready() {
    super.ready();
    this.adopt("weather");
    const face = this.root.querySelector<HTMLElement>(".face")!;
    face.classList.toggle("plain", !this.works);
    const rim = this.root.querySelector<SVGElement>(".rim")!, ring = rim.querySelector("circle")!;
    ring.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      ring.setPointerCapture(e.pointerId);
      this.#box = this.getBoundingClientRect();
      this.#grip = { id: e.pointerId, angle: this.#angle(e) };
      this.#turned = this.#shown || this.moment;
      this.#gliding = false;
      rim.classList.add("held");
      e.preventDefault();
    });
    ring.addEventListener("pointermove", (e) => {
      const grip = this.#grip;
      if (grip?.id !== e.pointerId) return;
      const angle = this.#angle(e);
      // The short way round from where the hand was, so that many turns add up to many days.
      const moved = ((((angle - grip.angle) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      grip.angle = angle;
      this.#turn(this.#turned! + (moved / (2 * Math.PI)) * DAY, true);
    });
    const drop = (e: PointerEvent) => {
      if (this.#grip?.id !== e.pointerId) return;
      this.#grip = null;
      rim.classList.remove("held");
      if (this.#turned !== null) this.#turn(this.#turned, false);
      this.#settle();
    };
    ring.addEventListener("pointerup", drop);
    ring.addEventListener("pointercancel", drop);
    ring.addEventListener("dblclick", () => this.#home());
    face.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 60, PageDown: -60 }[e.key];
      if (step) {
        this.#keyed = true;
        this.#gliding = false;
        // To the next whole step, so that the minutes come out even.
        const from = this.#turned ?? this.moment, size = Math.abs(step) * 60_000;
        this.#turn((step > 0 ? Math.floor(from / size) + 1 : Math.ceil(from / size) - 1) * size, false);
        this.#settle();
      } else if (e.key === "Home" || e.key === "Escape") this.#home();
      else return;
      e.preventDefault();
    });
    face.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") this.#aim(e);
    });
    face.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" && e.target !== ring) this.#aim(e);
    });
    face.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") this.#aim(null);
    });
    face.addEventListener("blur", () => {
      this.#keyed = false;
      this.#settle();
    });
  }

  #aim(e: PointerEvent | null) {
    this.#point = e && { x: e.clientX, y: e.clientY };
    this.#name();
    this.wake();
  }

  /** Where in the sky a point on the page looks, through the leaning glass, as the picture has it:
   *  on the sheet of stars, and on the floor of the window with its edge at 1. Null outside the window. */
  #sight(x: number, y: number): { sky: [number, number]; floor: [number, number]; drawn: number } | null {
    const box = this.#box ?? this.getBoundingClientRect();
    if (!box.width) return null;
    const ax = (((x - box.left) / box.width) * 2 - 1) * FACE, ay = -(((y - box.top) / box.height) * 2 - 1) * FACE;
    const [tx, ty] = this.#tilt, long = Math.hypot(tx, ty, 1);
    const out = [tx / long, ty / long, 1 / long] as const;
    const flat = Math.hypot(out[2], out[0]), right = [out[2] / flat, 0, -out[0] / flat] as const;
    const top = [out[1] * right[2] - out[2] * right[1], out[2] * right[0] - out[0] * right[2], out[0] * right[1] - out[1] * right[0]] as const;
    const far = Math.hypot(ax, ay, 9), ray = [ax / far, ay / far, -9 / far] as const;
    const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    const o = [9 * right[2], 9 * top[2], 9 * out[2]], v = [dot(ray, right), dot(ray, top), dot(ray, out)];
    const px = o[0]! - v[0]! * (o[2]! / v[2]!), py = o[1]! - v[1]! * (o[2]! / v[2]!);
    if (Math.hypot(px, py) > PANE) return null;
    const round = Math.hypot((px / PANE) * 0.42, (py / PANE) * 0.42, 1);
    const dome = [((px / PANE) * 0.42) / round, ((py / PANE) * 0.42) / round, 1 / round];
    const into = dot(dome, v), k = 1 - 0.667 ** 2 * (1 - into * into);
    const bend = 0.667 * into + Math.sqrt(Math.max(0, k));
    const bent = [0.667 * v[0]! - bend * dome[0]!, 0.667 * v[1]! - bend * dome[1]!, 0.667 * v[2]! - bend * dome[2]!];
    const fx = (px + (bent[0]! / -bent[2]!) * DEEP) / PANE, fy = (py + (bent[1]! / -bent[2]!) * DEEP) / PANE;
    const e = Math.hypot(fx, fy);
    if (e > LIP) return null;
    const drawn = 0.8 + 0.2 * e ** 3;
    return { sky: [fx * drawn, fy * drawn], floor: [fx, fy], drawn: 0.8 + 0.8 * e ** 3 };
  }

  /** Puts a name on the moon or the star that is pointed at. */
  #name() {
    const tip = this.root.querySelector<HTMLElement>(".name");
    if (!tip) return;
    const point = this.#point, seen = point && this.works && !this.#grip ? this.#sight(point.x, point.y) : null;
    let found: { text: string; by: [number, number]; moon: boolean } | null = null;
    if (seen) {
      const at = this.#shown || this.moment, { lat, lon } = this, sky = this.#over();
      const [mx, my, height, lit] = sky.moon;
      if (height > -1.5 && Math.hypot(seen.floor[0] - mx, seen.floor[1] - my) < 0.12) {
        const called = moonName(moonAge(at));
        found = { text: `${/moon/.test(called) ? called : `${called} moon`}, ${Math.round(lit * 100)}% lit`, by: [mx - seen.floor[0], my - seen.floor[1]], moon: true };
      } else if (sunAltitude(at, lat, lon) < -5) {
        const turned = starTime(at, lon);
        let best = 0;
        for (const s of stars()) {
          if (!s.name) break;
          const o = overhead(s.ra, s.sin, s.cos, turned, lat);
          if (o.up < 0.03) continue;
          const flat = Math.hypot(o.east, o.north) || 1e-9, out = (1 - Math.asin(o.up) / (Math.PI / 2)) * HORIZON_AT;
          const dx = (-o.east / flat) * out - seen.sky[0], dy = (o.north / flat) * out - seen.sky[1];
          // The brightest of those near enough, as that is the one the eye is on.
          if (Math.hypot(dx, dy) > 0.05 || s.bright <= best) continue;
          best = s.bright;
          found = { text: s.name, by: [dx / seen.drawn, dy / seen.drawn], moon: false };
        }
      }
    }
    tip.hidden = !found;
    if (!found || !point) return;
    const box = this.#box ?? this.getBoundingClientRect(), unit = (box.width / (2 * FACE)) * PANE;
    tip.classList.toggle("moon", found.moon);
    tip.querySelector("span")!.textContent = found.text;
    tip.style.translate = `${point.x - box.left + found.by[0] * unit}px ${point.y - box.top - found.by[1] * unit}px`;
  }

  /** Writes sunrise and sunset on the rim where the day's light starts and ends, and the hours at its quarters. */
  #mark(sunrise: number | null, sunset: number | null) {
    const key = `${sunrise === null ? "" : clockTime(sunrise)}|${sunset === null ? "" : clockTime(sunset)}`;
    if (key === this.#marked) return;
    this.#marked = key;
    const defs = this.root.querySelector(".marks defs"), marks = this.root.querySelector(".marks g");
    if (!defs || !marks) return;
    const at = (turn: number, r: number) => `${(r * Math.sin(turn)).toFixed(2)} ${(-r * Math.cos(turn)).toFixed(2)}`;
    const suns = ([["sunrise", sunrise], ["sunset", sunset]] as const).filter((e): e is readonly ["sunrise" | "sunset", number] => e[1] !== null);
    const all: { text: string; minute: number; hour: boolean }[] = suns.map(([name, minute]) => ({ text: `${name} ${clockTime(minute)}`, minute, hour: false }));
    for (const hour of [6, 12, 18, 24]) {
      // An hour gives way to a sunrise or sunset that is written where it would stand.
      const near = suns.some(([, m]) => Math.abs((((m - hour * 60) % 1440) + 2160) % 1440 - 720) < 75);
      if (!near) all.push({ text: String(hour), minute: hour * 60, hour: true });
    }
    let paths = "", texts = "";
    all.forEach((mark, i) => {
      // Noon is at the top, and the day goes round with the sun.
      const turn = (mark.minute / 1440) * 2 * Math.PI + Math.PI, wide = 0.5, upper = Math.cos(turn) > -0.2;
      // Under the middle the writing is turned, so that none of it stands on its head.
      const r = upper ? 100.6 : 104.2, from = upper ? turn - wide : turn + wide, to = upper ? turn + wide : turn - wide;
      if (!mark.hour) paths += `<path id="m${i}" d="M${at(from, r)} A${r} ${r} 0 0 ${upper ? 1 : 0} ${at(to, r)}"/>`;
      // The hours stand upright, as figures on a dial.
      if (mark.hour) texts += `<text class="hour" dominant-baseline="central" x="${(104.6 * Math.sin(turn)).toFixed(2)}" y="${(-104.6 * Math.cos(turn)).toFixed(2)}">${mark.text}</text>`;
      else texts += `<text><textPath href="#m${i}" startOffset="50%">${mark.text}</textPath></text>`;
    });
    defs.innerHTML = paths;
    marks.innerHTML = texts;
  }

  /** The way round the clock a pointer is at, in radians. */
  #angle(e: PointerEvent): number {
    const box = this.#box ?? this.getBoundingClientRect();
    return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2);
  }
  #turn(moment: number, turning: boolean) {
    this.#turned = moment;
    this.dispatchEvent(new CustomEvent<Turn>("solvarv-turn", { detail: { time: new Date(moment).toISOString(), turning }, bubbles: true, composed: true }));
    this.wake();
  }
  /** Let go of, it is the page that says where it stays: the `time` it was given, or else now. */
  #settle() {
    if (this.#grip || this.#turned === null) return;
    const kept = this.#fixed;
    // The keys go on from where they were for as long as it has the focus.
    if (this.#keyed && kept === null) return;
    if (kept === null || Math.abs(kept - this.#turned) > 1000) this.#gliding = true;
    this.#turned = null;
    this.wake();
  }
  #home() {
    this.#keyed = false;
    this.#turned = null;
    this.#gliding = true;
    this.dispatchEvent(new CustomEvent<Turn>("solvarv-turn", { detail: { time: null, turning: false }, bubbles: true, composed: true }));
    this.wake();
  }

  /** The pointer moved, or the phone was turned. Called for every clock on the page. */
  lean() {
    if (!this.isConnected || still() || this.hasAttribute("calm")) return;
    let x = 0, y = 0;
    if (pointer) {
      const box = (this.#box = this.getBoundingClientRect());
      if (!box.width) return;
      x = (pointer.x - box.left - box.width / 2) / (box.width * 0.8);
      y = -(pointer.y - box.top - box.height / 2) / (box.width * 0.8);
    } else if (level) {
      x = (level.gamma - level.from.gamma) / 28;
      y = -(level.beta - level.from.beta) / 28;
    }
    const far = Math.hypot(x, y), most = far > 1 ? 1 / far : 1;
    this.#toward = [x * most * LEAN, y * most * LEAN];
    this.wake();
  }

  protected draw() {
    this.#written = "";
    this.#sheetKey = "";
    this.#write(this.moment); // also before it has been on screen, for screen readers
    this.wake();
  }

  protected step(passed: number, first: boolean) {
    const moment = this.moment;
    let left = moment - this.#shown;
    // The light takes the short way to a new time: never more than one turn. The figures count along with it.
    left %= DAY;
    // A calm one is drawn only now and then, so it would glide for a long while: it goes straight there.
    if (first || still() || this.hasAttribute("calm") || this.#grip || this.#keyed || Math.abs(left) < 500) this.#gliding = false;
    this.#shown = this.#gliding ? moment - left * Math.exp(-passed * 5) : moment;
    this.#write(this.#gliding ? this.#shown : moment);

    const quiet = still() || this.hasAttribute("calm");
    const [tx, ty] = quiet ? [0, 0] : this.#toward;
    const ease = first || quiet ? 1 : 1 - Math.exp(-passed * 7);
    this.#tilt = [this.#tilt[0] + (tx - this.#tilt[0]) * ease, this.#tilt[1] + (ty - this.#tilt[1]) * ease];
    const leaning = Math.hypot(tx - this.#tilt[0], ty - this.#tilt[1]) > 0.0015;

    // The clouds drift to what they are to be.
    const weather = this.weather;
    const near = Math.abs(this.#shown - Date.now()) < 2 * DAY || !!this.#feed.own;
    const cloud = weather && near ? Math.min(1, Math.max(0, cloudAt(weather, this.#shown))) : -1;
    const sure = cloud < 0 ? 0 : 1, soon = first || quiet ? 1 : 1 - Math.exp(-passed * 2.5);
    // Clouds that were made up keep their look while the real ones come in over them.
    if (cloud >= 0) this.#cloud = this.#sure < 0.01 ? cloud : this.#cloud + (cloud - this.#cloud) * soon;
    this.#sure += (sure - this.#sure) * soon;
    const drifting = Math.abs(sure - this.#sure) > 0.004 || (cloud >= 0 && Math.abs(cloud - this.#cloud) > 0.004);

    // How warm it is, is known for now only: not for an hour the clock was turned to.
    this.#date(weather && (this.#feed.own || Math.abs(this.#shown - Date.now()) < 3_600_000) ? weather.temperature : NaN);
    if (this.#point) this.#name();
    // What is written round the rim leans with the clock: the eye is nine of its half-widths away, as in the picture.
    const leant = `perspective(${(900 / (2 * FACE)).toFixed(1)}cqw) rotateX(${Math.atan(this.#tilt[1]).toFixed(4)}rad) rotateY(${Math.atan(this.#tilt[0]).toFixed(4)}rad)`;
    if (leant !== this.#leant) {
      this.#leant = leant;
      const marks = this.root.querySelector<SVGElement>(".marks");
      if (marks) marks.style.transform = leant;
    }

    return { ...wallClock(this.#shown, this.timezone), moving: this.#gliding || leaning || drifting || !!this.#grip };
  }

  /** The passing second is only for a clock that runs. */
  protected override extra(gl: GL, p: Program) {
    const runs = this.#turned === null && this.#fixed === null && !still() && !this.hasAttribute("calm");
    gl.uniform1f(p.at("uSecond"), runs ? (this.#shown / 60_000) % 1 : -1);
    gl.uniform2f(p.at("uTilt"), this.#tilt[0], this.#tilt[1]);
    const flare = Number(this.getAttribute("flare") ?? 1);
    gl.uniform1f(p.at("uFlare"), Number.isFinite(flare) ? Math.min(1, Math.max(0, flare)) : 1);
    gl.uniform2f(p.at("uCloud"), this.#cloud, this.#sure);
    gl.uniform1f(p.at("uWorn"), this.hasAttribute("worn") ? 1 : 0);

    const sky = this.#over();
    gl.uniform4fv(p.at("uMoonAt"), sky.moon);
    gl.uniform3fv(p.at("uMoonSun"), sky.sun);
    gl.uniform3f(p.at("uGalaxy"), -sky.pole.east, sky.pole.north, sky.pole.up);
    gl.uniform3f(p.at("uCore"), -sky.core.east, sky.core.north, sky.core.up);

    this.#paint();
    gl.activeTexture(gl.TEXTURE1);
    if (this.#held?.gl !== gl) {
      const texture = gl.createTexture()!;
      this.#held = { gl, texture, stamp: -1 };
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // A context that comes back has none of what was made in it.
      gl.canvas.addEventListener("webglcontextlost", () => { if (this.#held?.gl === gl) this.#held = null; }, { once: true });
    }
    const held = this.#held;
    gl.bindTexture(gl.TEXTURE_2D, held.texture);
    if (held.stamp !== this.#stamp && this.#sheet) {
      held.stamp = this.#stamp;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.#sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.uniform1i(p.at("uSheet"), 1);
    gl.uniform1f(p.at("uFigures"), this.#figures ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    this.root.querySelector(".face")!.classList.toggle("glass", this.#figures);
  }

  /** Where the moon, the sun and the Milky Way are over the place, in the window's own measure. */
  #over() {
    const at = this.#shown, { lat, lon } = this;
    const key = `${Math.round(at / 20_000)},${lat},${lon}`;
    if (this.#sky?.key === key && !this.#gliding && !this.#grip) return this.#sky;
    const spot = (o: Overhead): [number, number, number] => {
      const flat = Math.hypot(o.east, o.north) || 1e-9, height = Math.asin(Math.max(-1, Math.min(1, o.up))) / RAD;
      const out = (1 - height / 90) * HORIZON_AT;
      return [(-o.east / flat) * out, (o.north / flat) * out, height];
    };
    const m = moonAt(at);
    const moon = spot(overhead(0, Math.sin(m.over.lat * RAD), Math.cos(m.over.lat * RAD), (lon - m.over.lon) * RAD, lat));
    // The glass draws the sky out toward its edge. The moon is put where that leaves it, and stays round.
    const out = Math.hypot(moon[0], moon[1]);
    let e = Math.min(out, 1);
    for (let i = 0; i < 6; i++) e -= (e * (0.8 + 0.2 * e ** 3) - Math.min(out, 0.97)) / (0.8 + 0.8 * e ** 3);
    // Low down it is kept whole inside the sky, a little above where it stands, rather than cut by the edge.
    e = Math.min(e, 0.85);
    const floor: [number, number] = [(moon[0] / (out || 1)) * e, (moon[1] / (out || 1)) * e];
    const height = sunAltitude(at, lat, lon) * RAD, side = sunAzimuth(at, lat, lon) * RAD;
    const sun = spot({ east: Math.sin(side) * Math.cos(height), north: Math.cos(side) * Math.cos(height), up: Math.sin(height) });
    const way = [sun[0] - moon[0], sun[1] - moon[1]], long = Math.hypot(way[0]!, way[1]!) || 1;
    this.#sky = {
      key, moon: [floor[0], floor[1], moon[2], m.lit],
      sun: [(way[0]! / long) * Math.sin(m.phase), (way[1]! / long) * Math.sin(m.phase), Math.cos(m.phase)],
      ...galaxyOver(at, lat, lon),
    };
    return this.#sky;
  }

  /** Draws the sheet anew when what is on it has changed: the figures in red, the stars in green and blue. */
  #paint() {
    const canvas = this.root.querySelector("canvas")!, face = this.root.querySelector<HTMLElement>(".face")!;
    const moving = this.#gliding || !!this.#grip;
    let side = 256;
    while (side < Math.min(moving ? 1024 : 2048, canvas.width * 0.74)) side *= 2;
    const { lat, lon } = this, at = this.#shown;
    const turned = starTime(at, lon);
    // The stars are out of sight until the sun is well down, and move a hair in half a minute.
    const starry = sunAltitude(at, lat, lon) < -4;
    const time = this.root.querySelector("time")!, next = this.root.querySelector<HTMLElement>(".next")!;
    const date = this.root.querySelector<HTMLElement>(".date")!, worn = this.hasAttribute("worn");
    const key = `${side}|${size(face).width}|${this.#fonts}|${worn ? date.textContent : ""}|${time.textContent}|${next.textContent}|${starry ? `${Math.round((turned / RAD) * (moving ? 40 : 8))},${lat}` : ""}`;
    if (key === this.#sheetKey) return;
    this.#sheetKey = key;
    const sheet = (this.#sheet ??= document.createElement("canvas"));
    if (sheet.width !== side) sheet.width = sheet.height = side;
    const pen = sheet.getContext("2d");
    if (!pen) return;
    pen.globalCompositeOperation = "source-over";
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, side, side);
    pen.globalCompositeOperation = "lighter";
    if (starry) this.#stars(pen, side, turned, lat);
    this.#figures = this.#letters(pen, side, face, [date, time, next]);
    if (this.#figures && (worn || size(face).width >= 240)) this.#compass(pen, side, getComputedStyle(time).fontFamily);
    this.#stamp++;
  }

  #stars(pen: CanvasRenderingContext2D, side: number, turned: number, lat: number) {
    const half = side / 2, unit = side / 1024, TRAIL = 7 * RAD, STEPS = 6;
    const faint = side <= 256 ? 0.12 : side <= 512 ? 0.09 : 0;
    pen.lineCap = "butt";
    for (const s of stars()) {
      const now = overhead(s.ra, s.sin, s.cos, turned, lat);
      if (now.up < -0.1) continue;
      // A small clock has room for the bright ones only.
      if (s.bright < faint) continue;
      const where = (o: Overhead): [number, number] => {
        const flat = Math.hypot(o.east, o.north) || 1e-9, out = (1 - Math.asin(o.up) / (Math.PI / 2)) * HORIZON_AT * half;
        return [half - (o.east / flat) * out, half - (o.north / flat) * out];
      };
      // Low down there is more air in the way.
      const light = Math.min(1, s.bright * 1.5 + 0.08) * Math.min(1, 0.35 + Math.max(0, now.up) * 2.6);
      const g = Math.round(255 * light), b = Math.round(255 * light * s.warm);
      const size = 0.55 + unit * (0.5 + 2.6 * s.bright);
      const [x, y] = where(now);
      // The shutter was left open a while: each star has drawn a bit of its circle.
      if (s.bright > 0.085) {
        let from: [number, number] = [x, y];
        pen.lineWidth = size * 0.95;
        for (let i = 1; i <= STEPS; i++) {
          const to = where(overhead(s.ra, s.sin, s.cos, turned - (TRAIL * i) / STEPS, lat));
          pen.strokeStyle = `rgb(0 ${g} ${b} / ${0.5 * (1 - (i - 0.5) / STEPS) ** 1.5})`;
          pen.beginPath();
          pen.moveTo(from[0], from[1]);
          pen.lineTo(to[0], to[1]);
          pen.stroke();
          from = to;
        }
      }
      pen.fillStyle = `rgb(0 ${g} ${b})`;
      pen.beginPath();
      pen.arc(x, y, size, 0, 2 * Math.PI);
      pen.fill();
      // The brightest have a glow around them, as in any picture of the night.
      if (s.bright > 0.2) {
        pen.fillStyle = `rgb(0 ${g} ${b} / ${0.1 + 0.2 * s.bright})`;
        for (const wide of [2.1, 3.6]) {
          pen.beginPath();
          pen.arc(x, y, size * wide, 0, 2 * Math.PI);
          pen.fill();
        }
      }
    }
  }

  /** North, east, south and west at the edge of the window, faint, as on a map of the sky: east is to the left. */
  #compass(pen: CanvasRenderingContext2D, side: number, family: string) {
    const half = side / 2, out = (0.735 / FIGURES) * half;
    pen.fillStyle = "rgb(150 0 0)";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 ${(0.047 / FIGURES) * half}px ${family}`;
    for (const [letter, x, y] of [["N", 0, -1], ["E", -1, 0], ["S", 0, 1], ["W", 1, 0]] as const) pen.fillText(letter, half + x * out, half + y * out);
  }

  /** The time and the line under it, where the page's own text has them and in its font. False when there is nothing to write with. */
  #letters(pen: CanvasRenderingContext2D, side: number, face: HTMLElement, lines: HTMLElement[]): boolean {
    const box = face.getBoundingClientRect();
    if (!box.width) return false;
    const scale = (FACE * side) / (box.width * FIGURES), half = side / 2;
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    for (const line of lines) {
      const at = line.getBoundingClientRect(), text = line.textContent ?? "";
      if (!at.width || !text) continue;
      // The date is the quiet one of the three.
      pen.fillStyle = line.classList.contains("date") ? "rgb(205 0 0)" : "#f00";
      const style = getComputedStyle(line);
      pen.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
      const spaced = parseFloat(style.letterSpacing) || 0;
      if ("letterSpacing" in pen) pen.letterSpacing = `${spaced * scale}px`;
      const m = pen.measureText(text);
      const rise = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent, fall = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
      const x = half + (at.left + at.width / 2 - box.left - box.width / 2) * scale;
      const y = half + (at.top - box.top - box.height / 2) * scale + (at.height * scale - (rise + fall)) / 2 + rise;
      pen.fillText(text, x, y);
    }
    if ("letterSpacing" in pen) pen.letterSpacing = "0px";
    return true;
  }

  /** The day and the date over the time, as on the watch, with how warm it is when that is known: "sat 19 dec  ·  3°". */
  #date(warm: number) {
    const date = this.root.querySelector(".date");
    if (!date) return;
    let text = "";
    if (this.hasAttribute("worn")) {
      const { day } = wallClock(this.#shown || this.moment, this.timezone), on = new Date(day * DAY);
      text = `${DAYS[on.getUTCDay()]} ${on.getUTCDate()} ${MONTHS[on.getUTCMonth()]}`;
      if (Number.isFinite(warm)) text += `  \u00b7  ${Math.round(warm) || 0}\u00b0`;
    }
    if (date.textContent !== text) date.textContent = text;
  }

  #write(moment: number) {
    const { day, minute } = wallClock(moment, this.timezone);
    const time = clockTime(Math.floor(minute));
    if (time === this.#written) return;
    this.#written = time;
    const sun = sunDay(day, this.place), key = `${day},${this.lat},${this.lon},${this.timezone}`;
    // Past the last sunrise or sunset of the day the answer lies on other days, and is kept for the day.
    const late = Math.max(sun.sunrise ?? -1, sun.sunset ?? -1) <= minute;
    let next: string;
    if (!late) next = sunAhead(day, minute, this.place);
    else if (this.#ahead?.key === key && !/ in /.test(this.#ahead.text)) next = this.#ahead.text;
    else this.#ahead = { key, text: (next = sunAhead(day, minute, this.place)) };
    this.#mark(sun.sunrise, sun.sunset);
    this.root.querySelector("time")!.textContent = time;
    this.root.querySelector(".next")!.textContent = next;
    const face = this.root.querySelector(".face")!;
    face.setAttribute("aria-valuenow", String(Math.floor(minute)));
    face.setAttribute("aria-valuetext", `${time}${next && `, ${next}`}`);
  }
}
