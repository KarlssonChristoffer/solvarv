import { SolvarvDay } from "./day.js";
import { SolvarvElement, css, dateText, mix, ramp, still, type RGB } from "./element.js";
import { Loop, context, drew, fit, holding, isDark, leave, measure, oneAtATime, settled as sized, size, turn, veil, type GL } from "./gl.js";
import { RING, Ring, TUBE, YEAR, camera, hit, project, type Camera, type Vec } from "./ring.js";
import { FARTHEST,
  DAY, HORIZON, altitudes, duration, isoDay, lightAt, monday, parseDay, solarDay, steadyClock, sunAltitude, sunDay, wallClock,
  type DayNumber, type SunDay,
} from "./sun.js";

export type Moment = Date | number | string;
export type View = "orbit" | "sky" | "cells";
export type Selection = SunDay & {
  /** First day of what is picked, "2026-12-14". */
  date: string;
  /** A week in the cells view, else one day. */
  days: 1 | 7;
  /** Moments in it. */
  count: number;
};
export type Summary = {
  total: number;
  /** Moments with the sun under the horizon. */
  sunDown: number;
};

/** A name under the map: where it goes, as a share of the width, and how wide it is in px. */
type Label = { label: HTMLElement; at: number; wide: number };

/** `day` is by the clock on the wall. `on` and `minute` are where it is drawn, in winter time all year. */
type Point = { day: DayNumber; on: DayNumber; minute: number; light: number; down: boolean };

const ROWS = 144;
const FILLS = [0.3, 0.52, 0.78, 1];
const TAU = Math.PI * 2;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
/** Fast away, slow to arrive. */
const settle = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const turnTo = (from: number, to: number) => ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

// Where programs are prepared one at a time, each year with a context of its own is a wait of its own.
// So there only the first year on a page has one. The rest are drawn with one more that they share,
// and copied from it: its programs are prepared once for them all.
let owners = 0;
let common: GL | null = null;
let tried = -Infinity;
function lend(): GL | null {
  if (common && !common.isContextLost()) return common;
  if (performance.now() - tried < 1000) return null;
  tried = performance.now();
  return (common = context(document.createElement("canvas")));
}

const TIPPED = 0.30; // how the disk leans that the ring becomes, in radians
/** What a falling sun does to its ring: how hard it pulls, how far it has wound it up in radians, how large it is and
 *  how bright, how much of the ring has gone down in it, and how far that has tipped over into the plane of a disk. */
export type Pull = { pull: number; wind: number; sun: number; lit: number; fall: number; tip: number;
  /** The hole it leaves: the radius of its shadow, how far round it light is bent and how far its ripple has gone, in CSS pixels,
   *  and how much of the sun's own light is left. */
  hole?: { size: number; bend: number; ripple: number; light: number } };
/** Years whose sun is being held. One in here does not turn by itself. */
export const pulled = new WeakMap<Element, Pull>();

/** A year of days against the light: a ring around the sun, or unrolled into a map.
 *
 * @tag solvarv-year
 *
 * @attr {string} from - First day, such as `2026-01-01`. Default: what the moments cover, or the last year.
 * @attr {string} to - Last day. Default: what the moments cover, or the last year.
 * @attr {"orbit" | "sky" | "cells"} view - The ring, a flat map, or sums by week and hour. Default `orbit`.
 * @attr {string} selected - The picked day. Default: the last day.
 * @attr {string} for - The id of a `<solvarv-day>` that follows the picked day.
 * @attr {number} field - How strong the light behind is, 0 to 1. Default 0.3.
 * @attr {number} dot - Dot radius in px. Default 1.4.
 * @attr {number} spin - How fast the ring turns when left alone, degrees per second. Default 4.
 * @attr {boolean} calm - Stands still until it is touched.
 * @attr {string} unit - The words for one and for more, such as `run|runs`. Default `moment|moments`.
 *
 * @fires {CustomEvent<Selection>} solvarv-select - The picked day changed. `detail` is its sun and count.
 *
 * @cssprop [--solvarv-height=clamp(300px, 56cqw, 620px)] - Height of the picture.
 * @cssprop [--solvarv-clear-right=0px] - Room at the right edge of the window that the names keep out of, for something fixed there.
 *
 * @csspart frame - Everything.
 * @csspart canvas - The picture.
 * @csspart plot - The area that is pointed at.
 * @csspart line - The line at the picked day, in `sky`.
 * @csspart months - The month names.
 * @csspart label - The label over the picked day.
 */
export class SolvarvYear extends SolvarvElement {
  static override observedAttributes = [
    ...SolvarvElement.observedAttributes, "from", "to", "view", "selected", "for", "field", "dot", "unit", "spin", "calm",
  ];

  #moments: number[] = [];
  #points: Point[] = [];
  #pointsKey = "";
  #extent: [DayNumber, DayNumber] = [Infinity, -Infinity]; // the first and the last day with a moment
  #turnsKey = "";
  #selected = new Map<string, Selection>();
  #describe: ((s: Selection) => string) | null = null;
  #picked: DayNumber | null = null;
  #hovered: DayNumber | null = null;
  #run = 0;
  #sent = "";

  #canvas!: HTMLCanvasElement;
  #frame!: HTMLElement;
  #line!: HTMLElement;
  #tip!: HTMLElement;
  #plot!: HTMLElement;
  #names!: HTMLElement;

  #ring: Ring | null = null;
  #own = false; // it has a context of its own
  #lent: GL | null = null; // the context it shares with other years, when it has none of its own
  #shown = false; // the page has been shown since the component was made
  #building = false; // the WebGL context is made after the page has been shown
  #loop?: Loop;
  #ringKey = "";
  #first = 0; // the day the ring's tables start on
  #turns: { day: DayNumber; name: string }[] = [];
  #marks: { label: HTMLElement; turn: number }[] = [];
  #camera: Camera | null = null;
  // Where things are, measured when the size changes rather than every frame.
  #where = { x: 0, y: 0, pw: 0, ph: 0, left: 0, right: 0 };
  #halves = new WeakMap<HTMLElement, { key: string; half: readonly [number, number] }>();
  #monthsKey = "";
  #labels: { marks: Label[]; months: Label[] } = { marks: [], months: [] };
  #labelsAt = NaN;
  #now = 0;
  #drawn = false;
  #age = 0; // seconds since it was first seen
  #open = false; // the entrance is over and the ray has come to the picked day
  #hand = 0; // where the sun's ray points, in days from the first
  #picks = 0; // when it was last sent to another day
  #morph = 0;
  #cellsOn = 0;
  #span: [number, number] = [0, 1];
  #yaw = 0.9;
  #pitch = 0.6;
  #speed = 0;
  #tilt = 0; // how fast it tips over, as #speed
  #way = 1; // it keeps turning the way it was last thrown
  #facing: number | null = null;
  #drag: { x: number; y: number; far: number; at: number } | null = null;
  #inside = false;

  /** When things happened: dates, ms since 1970, or ISO strings. */
  get moments(): number[] { return this.#moments; }
  set moments(list: Iterable<Moment> | null | undefined) {
    this.#moments = [...(list ?? [])].map((m) => new Date(m).getTime()).filter((ms) => Math.abs(ms) <= FARTHEST);
    this.#pointsKey = this.#ringKey = "";
    this.refresh();
  }

  /** Writes your own text for the label over the picked day. */
  get describe() { return this.#describe; }
  set describe(write: ((s: Selection) => string) | null) {
    this.#describe = write;
    this.refresh();
  }

  /** `orbit` needs WebGL 2. Without it the year is drawn as `sky`. */
  get view(): View {
    const v = this.getAttribute("view");
    if (v === "cells" || v === "sky") return v;
    return this.#canvas && !this.#ring && !this.#building ? "sky" : "orbit";
  }
  set view(v: View) { this.setAttribute("view", v); }

  /** First and last day shown. Without `from` and `to`: what the moments cover, or the last year.
   *  The ring is one lap, so it shows the last 365 days of that. */
  get range(): [DayNumber, DayNumber] {
    const [from, to] = this.#whole();
    if (this.view === "cells") return [monday(from), monday(to) + 6];
    return this.view === "orbit" ? [Math.max(from, to - 364), to] : [from, to];
  }
  #whole(): [DayNumber, DayNumber] {
    const points = this.#read();
    const [first, last] = this.#extent;
    let to = parseDay(this.getAttribute("to") ?? "");
    let from = parseDay(this.getAttribute("from") ?? "");
    if (!Number.isFinite(to)) to = points.length ? last : wallClock(Date.now(), this.timezone).day;
    if (!Number.isFinite(from)) from = points.length ? Math.min(first, to) : to - 364;
    if (from > to) [from, to] = [to, from];
    return [Math.max(from, to - 3660), to]; // ten years is more columns than a screen has
  }

  /** The picked day, "2026-12-14". The last day until one is picked. */
  get selected(): string {
    const [from, to] = this.range;
    return isoDay(Math.min(to, Math.max(from, this.#picked ?? to)));
  }
  set selected(v: string | null) {
    if (v === null) this.removeAttribute("selected");
    else this.setAttribute("selected", v);
  }

  get selection(): Selection { return this.#select(parseDay(this.selected)); }

  get summary(): Summary {
    const [from, to] = this.range;
    const shown = this.#read().filter((p) => p.day >= from && p.day <= to);
    return { total: shown.length, sunDown: shown.filter((p) => p.down).length };
  }

  /** Every week with its sun and its count, for a table beside the picture. */
  get weeks(): Selection[] {
    const [from, to] = this.range;
    const list: Selection[] = [];
    for (let d = monday(from); d <= to; d += 7) list.push(this.#week(d));
    return list;
  }

  /** Runs the picked day from the first to the last. Does nothing for visitors who want less motion. */
  play(ms = 6000) {
    this.stop();
    if (still()) return;
    const [from, to] = this.range;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      this.#pick(Math.round(from + (to - from) * t), true);
      this.#run = t < 1 && this.isConnected ? requestAnimationFrame(step) : 0;
    };
    this.#run = requestAnimationFrame(step);
  }
  stop() {
    cancelAnimationFrame(this.#run);
    this.#run = 0;
  }

  override connectedCallback() {
    this.adopt("moments", "describe", "view", "selected");
    super.connectedCallback();
    this.#now = 0;
    if (this.#building && this.#shown) this.#make();
    this.#loop = new Loop(this, (now) => this.#step(now));
    this.#warm();
  }
  override disconnectedCallback() {
    this.stop();
    this.#loop?.end();
    leave(this);
    cancelAnimationFrame(this.#warming);
    this.#warming = 0;
    super.disconnectedCallback();
  }

  #warming = 0;
  /** Draws once while out of sight, as soon as it can: the first picture costs the graphics card the most. */
  #warm = () => {
    this.#warming = 0;
    if (!this.isConnected || this.#drawn || this.#loop?.seen || (!this.#ring && !this.#building)) return;
    if (!holding() && this.#ring && this.inks && this.#ringKey && this.#ring.ready()) {
      this.#step(performance.now());
      drew();
      return;
    }
    this.#warming = requestAnimationFrame(this.#warm);
  };

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === "selected") {
      this.stop();
      const day = parseDay(value ?? "");
      this.#picked = Number.isFinite(day) ? day : null;
      if (this.#picked !== null && this.#drawn) this.#face(this.#picked);
    }
    super.attributeChangedCallback(name, old, value);
  }

  protected template() {
    return `<style>
      :host { container-type: inline-size; }
      .frame { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 12px; padding: 52px 0 4px; font-size: 13px; line-height: 1; color: var(--_muted); }
      canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .hours { position: relative; width: 2ch; }
      .hours span { position: absolute; right: 0; transform: translateY(-50%); }
      .plot { position: relative; height: var(--solvarv-height, clamp(300px, 56cqw, 620px)); cursor: crosshair; outline: none; touch-action: pan-y; border-radius: 4px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
      .plot:focus-visible { outline: 2px solid var(--_ink); outline-offset: 6px; }
      .line { position: absolute; top: -5px; bottom: -5px; box-sizing: border-box; border: 1.5px solid var(--_ink); border-radius: 4px; pointer-events: none; }
      .turn { position: absolute; bottom: 8px; transform: translateX(-50%); white-space: nowrap; text-align: center; color: var(--_ink); pointer-events: none; text-shadow: 0 0 5px var(--_surface), 0 0 5px var(--_surface), 0 0 12px var(--_surface); }
      .frame:not(.sky) .turns { opacity: 0; transition: opacity .15s; }
      .clear { position: absolute; visibility: hidden; pointer-events: none; height: 0; width: var(--solvarv-clear-right, 0px); }
      .tip { position: absolute; top: 0; left: 0; white-space: nowrap; color: var(--_ink); pointer-events: none; font-size: 14px; line-height: 18px; }
      .orbit .tip { padding: 7px 12px; border-radius: 10px; background: color-mix(in srgb, var(--_surface) 82%, transparent); }
      .tip b { display: block; font-weight: 600; }
      .months { grid-column: 2; position: relative; height: 13px; margin-top: 14px; }
      .months span { position: absolute; white-space: nowrap; }
      .names { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .3s; }
      .names span { position: absolute; left: 0; top: 0; text-align: center; white-space: nowrap; font-size: 14px; color: var(--_ink); text-shadow: 0 0 4px var(--_surface), 0 0 4px var(--_surface), 0 0 10px var(--_surface); }
      .names small, .turn small { display: block; margin-top: 4px; font-size: 13px; color: var(--_muted); }
      .turn small { color: inherit; }
      small[hidden] { display: none; }
      .hours, .months, .line, .turns { transition: opacity .5s 1s; }
      .orbit .hours, .orbit .months, .orbit .line { opacity: 0; transition: opacity .15s; }
      .orbit .names { opacity: 1; transition: opacity .6s .8s; }
      /* Before the first picture there is nothing for the names, the hours and the label to stand on. */
      .wait .hours, .wait .months, .wait .names, .wait .turns, .wait .line, .wait .tip { opacity: 0; transition: none; }
      .orbit .plot { cursor: grab; }
      .orbit .plot:active { cursor: grabbing; }
      @media (prefers-reduced-motion: reduce) { .frame * { transition: none !important; } }
    </style>
    <div class="frame wait" part="frame">
      <canvas part="canvas"></canvas>
      <div class="hours" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => `<span style="top:${(h / 24) * 100}%">${String(h % 24).padStart(2, "0")}</span>`).join("")}</div>
      <div class="plot" part="plot" role="slider" tabindex="0"><div class="turns" part="months" aria-hidden="true"></div><div class="line" part="line"></div></div>
      <div class="months" part="months" aria-hidden="true"></div>
      <div class="names" part="months" aria-hidden="true"></div>
      <div class="tip" part="label"></div>
      <i class="clear" aria-hidden="true"></i>
    </div>`;
  }

  protected override ready() {
    const find = (s: string) => this.root.querySelector<HTMLElement>(s)!;
    this.#canvas = find("canvas") as HTMLCanvasElement;
    this.#frame = find(".frame");
    this.#line = find(".line");
    this.#tip = find(".tip");
    this.#names = find(".names");
    const plot = (this.#plot = find(".plot"));
    // Making a WebGL context holds up the page for a while, the first one on a page most, so the
    // page is shown first. There is nothing to draw before the programs are ready anyway.
    this.#building = true;
    requestAnimationFrame(() => setTimeout(() => {
      this.#shown = true;
      if (this.isConnected) this.#make();
    }));
    this.#canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.#canvas.addEventListener("webglcontextrestored", () => {
      this.#ring = null;
      this.#building = true;
      if (this.isConnected) this.#make();
    });

    const dayAt = (e: PointerEvent): DayNumber | null => {
      const [from, to] = this.range;
      if (this.view === "orbit") {
        if (!this.#camera) return null;
        const box = this.#canvas.getBoundingClientRect();
        const turn = hit(this.#camera, ((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
        if (turn === null) return null;
        const start = to - 364 - this.#first;
        const day = Math.floor(start + ((((turn / TAU) * YEAR - start) % YEAR) + YEAR) % YEAR) + this.#first;
        return day >= from && day <= to ? day : null;
      }
      const box = plot.getBoundingClientRect();
      return Math.min(to, Math.max(from, from + Math.floor(((e.clientX - box.left) / box.width) * (to - from + 1))));
    };

    let finger: { x: number; y: number; on: boolean } | null = null;
    const choose = (e: PointerEvent) => {
      this.stop();
      this.#hovered = null;
      this.#pick(dayAt(e)!);
    };
    plot.addEventListener("pointerenter", (e) => { this.#inside = e.pointerType === "mouse"; });
    plot.addEventListener("pointermove", (e) => {
      if (this.view === "orbit") {
        if (this.#drag) {
          const passed = Math.max(4, e.timeStamp - this.#drag.at) / 1000;
          const dx = e.clientX - this.#drag.x;
          const dy = e.clientY - this.#drag.y;
          this.#drag = { x: e.clientX, y: e.clientY, far: this.#drag.far + Math.abs(dx) + Math.abs(dy), at: e.timeStamp };
          if (this.#drag.far > 5) {
            this.stop();
            this.#facing = null;
            // A hand's width of drag turns a small ring as far as a large one.
            const per = 4.4 / Math.min(this.#canvas.clientWidth, 900);
            const blend = 1 - Math.exp(-passed * 30);
            this.#yaw += dx * per;
            this.#speed += (clamp((dx * per) / passed, -9, 9) - this.#speed) * blend;
            this.#pitch = clamp(this.#pitch + dy * per * 0.8, 0.2, 1.45);
            this.#tilt += ((dy * per * 0.8) / passed - this.#tilt) * blend;
            if (dx) this.#way = Math.sign(dx);
            this.#loop?.wake();
          }
          return;
        }
        if (e.pointerType === "mouse") this.#hover(this.#run ? null : dayAt(e));
        return;
      }
      if (e.pointerType === "mouse") {
        this.stop();
        return this.#hover(dayAt(e));
      }
      // A finger on its way down the page picks nothing. One that goes sideways does.
      if (!finger) return;
      const dx = Math.abs(e.clientX - finger.x);
      finger.on ||= dx > 7 && dx > Math.abs(e.clientY - finger.y);
      if (finger.on) choose(e);
    });
    plot.addEventListener("pointerdown", (e) => {
      if (this.view === "orbit") {
        this.#drag = { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp };
        this.#speed = this.#tilt = 0;
        plot.setPointerCapture(e.pointerId);
        return;
      }
      if (e.pointerType === "mouse") choose(e);
      else finger = { x: e.clientX, y: e.clientY, on: false };
    });
    const drop = (e: PointerEvent) => {
      if (finger && e.type === "pointerup" && Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < 8) choose(e);
      finger = null;
      const tap = this.#drag && this.#drag.far <= 5 && e.type === "pointerup";
      // Held still before it is let go, it stays there.
      if (this.#drag && e.timeStamp - this.#drag.at > 90) this.#speed = this.#tilt = 0;
      this.#drag = null;
      this.#loop?.wake();
      if (!tap) return;
      const day = dayAt(e);
      if (day === null) return;
      this.stop();
      this.#hovered = null;
      this.#pick(day);
    };
    plot.addEventListener("pointerup", drop);
    plot.addEventListener("pointercancel", drop);
    plot.addEventListener("pointerleave", () => {
      this.#inside = false;
      this.#hover(null);
    });
    plot.addEventListener("keydown", (e) => {
      const [from, to] = this.range;
      const unit = this.view === "cells" ? 7 : 1;
      const now = parseDay(this.selected);
      const keys: Record<string, number> = {
        ArrowLeft: now - unit, ArrowDown: now - unit, ArrowRight: now + unit, ArrowUp: now + unit,
        PageDown: now - 28, PageUp: now + 28, Home: from, End: to,
      };
      const next = keys[e.key];
      if (next === undefined) return;
      e.preventDefault();
      this.stop();
      this.#hovered = null;
      this.#pick(Math.min(to, Math.max(from, next)), true);
    });
  }

  /** Makes the ring when it is its turn. */
  #make() {
    turn(this, () => {
      this.#building = false;
      this.#build();
      this.#ringKey = "";
      this.refresh();
    });
  }
  #build() {
    this.#ring = null;
    this.#lent = null;
    if (!this.#own && oneAtATime() && owners) {
      const gl = lend();
      if (!gl) {
        // No shared context to be had now. Try again in a moment, as after one that was lost.
        this.#building = true;
        setTimeout(() => { if (this.#building && this.isConnected) this.#make(); }, 1000);
        return;
      }
      if (!this.#canvas.getContext("2d")) return;
      this.#ring = new Ring(gl);
      this.#lent = gl;
      measure(this.#canvas, gl);
      veil(this, this.#canvas);
      return;
    }
    const gl = context(this.#canvas);
    if (!gl) return;
    if (!this.#own) owners++;
    this.#own = true;
    try {
      this.#ring = new Ring(gl);
    } catch (error) {
      // A canvas that has been used for WebGL cannot draw flat. Start over with a new one.
      console.warn(error);
      const fresh = this.#canvas.cloneNode() as HTMLCanvasElement;
      fresh.style.visibility = "";
      this.#canvas.replaceWith(fresh);
      this.#canvas = fresh;
    }
  }

  #read(): Point[] {
    const { lat, lon, timeZone } = this.place;
    const key = `${lat},${lon},${timeZone}`;
    if (key !== this.#pointsKey) {
      this.#pointsKey = key;
      this.#points = this.#moments.map((ms) => {
        const altitude = sunAltitude(ms, lat, lon);
        const { day: on, minute } = steadyClock(ms, timeZone);
        return { day: wallClock(ms, timeZone).day, on, minute, light: lightAt(altitude), down: altitude <= HORIZON };
      });
      let first = Infinity;
      let last = -Infinity;
      for (const p of this.#points) {
        if (p.day < first) first = p.day;
        if (p.day > last) last = p.day;
      }
      this.#extent = [first, last];
      this.#selected.clear();
    }
    return this.#points;
  }

  #count(from: DayNumber, days: number) {
    let n = 0;
    for (const p of this.#read()) if (p.day >= from && p.day < from + days) n++;
    return n;
  }
  /** A week's sun is that of its Thursday. */
  #week(start: DayNumber): Selection {
    return { ...sunDay(start + 3, this.place), date: isoDay(start), days: 7, count: this.#count(start, 7) };
  }
  #select(day: DayNumber): Selection {
    // The same day is asked for many times, as when the picture changes size, and its sun takes a while to work out.
    this.#read();
    const key = `${this.view === "cells"},${day}`;
    let s = this.#selected.get(key);
    if (!s) {
      if (this.#selected.size > 800) this.#selected.clear();
      s = this.view === "cells" ? this.#week(monday(day)) : { ...sunDay(day, this.place), date: isoDay(day), days: 1, count: this.#count(day, 1) };
      this.#selected.set(key, s);
    }
    return { ...s };
  }

  /** Turns the ring so a day comes to the front, a little to the side. */
  #face(day: DayNumber) {
    this.#facing = ((day - this.#first + 0.5) / YEAR) * TAU + 0.62;
    this.#speed = 0;
  }
  #pick(day: DayNumber, face = false) {
    this.#picked = day;
    if (face) this.#face(day);
    this.#show(day);
    this.#given = null;
    this.#tell();
  }
  /** A mouse over a day only reads it. It may just rest where the ring comes in, so nothing else is told. */
  #hover(day: DayNumber | null) {
    if (day === this.#hovered) return;
    this.#hovered = day;
    this.#show(day ?? parseDay(this.selected));
  }

  #day = 0;
  /** Puts the marker and its label on a day. */
  #show(day: DayNumber) {
    const [from, to] = this.range;
    const n = to - from + 1;
    const s = this.#select(day);
    const start = parseDay(s.date);
    if (start !== this.#day) {
      this.#day = start;
      this.#picks = this.#now;
    }
    const width = this.#plot.clientWidth;
    const column = (s.days / n) * width;
    const w = Math.max(5, column);
    const middle = ((start - from) / n) * width + column / 2;
    this.#line.style.width = `${w}px`;
    this.#line.style.left = `${middle - w / 2}px`;

    const [head, rest] = this.#sentence(s);
    const text = this.#describe?.(s);
    if (text !== undefined) this.#tip.textContent = text;
    else {
      const bold = document.createElement("b");
      bold.textContent = head;
      this.#tip.replaceChildren(bold, rest);
    }
    if (this.view !== "orbit") {
      this.#tip.style.opacity = "";
      const tip = this.#tip.offsetWidth;
      const x = Math.max(0, Math.min(width - tip, middle - tip / 2));
      this.#tip.style.transform = `translate(${this.#plot.offsetLeft + x}px, ${this.#plot.offsetTop - this.#tip.offsetHeight - 9}px)`;
    }
    this.#loop?.wake();

    const aria = { label: this.getAttribute("aria-label") ?? "Day", valuemin: 0, valuemax: n - 1, valuenow: start - from, valuetext: text ?? `${head}, ${rest}` };
    for (const [name, value] of Object.entries(aria)) this.#plot.setAttribute(`aria-${name}`, String(value));
  }

  /** The linked day and the date it was last given. */
  #given: { to: SolvarvDay; date: string } | null = null;
  /** Tells the linked day and the page which day is picked. The linked day can be sent to another date
   *  on its own, so drawing again does not give it the same one twice. */
  #tell() {
    const s = this.selection;
    const id = this.getAttribute("for");
    const linked = id ? (this.getRootNode() as Document | ShadowRoot).getElementById(id) : null;
    const date = isoDay(parseDay(s.date) + (s.days === 7 ? 3 : 0));
    if (linked instanceof SolvarvDay && (this.#given?.to !== linked || this.#given.date !== date)) {
      this.#given = { to: linked, date };
      if (linked.getAttribute("date") !== date) linked.date = date;
    }

    const sent = JSON.stringify(s);
    if (sent === this.#sent) return;
    this.#sent = sent;
    this.dispatchEvent(new CustomEvent<Selection>("solvarv-select", { detail: s, bubbles: true, composed: true }));
  }

  /** `unit` is one word, or the words for one and for more: "commit|commits". */
  #unit(n: number) {
    const [one, more] = (this.getAttribute("unit") ?? "moment|moments").split("|");
    return n === 1 ? one : more ?? one;
  }

  #sentence(s: Selection): [string, string] {
    const date = dateText(parseDay(s.date) * DAY, this.locale, { day: "numeric", month: "long", timeZone: "UTC" });
    const sun = s.daylight === 0 ? "no sunrise" : s.daylight >= 1439 ? "sun all night" : `${duration(s.daylight)} of sun`;
    const count = this.#moments.length ? ` · ${s.count} ${this.#unit(s.count)}` : "";
    return [`${s.days === 7 ? "Week of " : ""}${date}`, `${sun}${count}`];
  }

  /** How strongly the light is painted behind the moments, 0 to 1. */
  get #field() { return Math.min(1, Math.max(0, this.number("field", 0.3))); }
  get #dot() { return Math.max(0.5, this.number("dot", 1.4)); }

  protected draw() {
    const w = this.#plot.clientWidth;
    const h = this.#plot.clientHeight;
    if (!w || !h) return;
    const [from, to] = this.range;
    for (const v of ["orbit", "sky"]) this.#frame.classList.toggle(v, this.view === v);
    // Read before anything is written, so the page is laid out once.
    this.#measure();
    const [start] = this.#whole();
    this.#findTurns(Math.min(monday(start), to - 364), monday(to) + 6);
    this.#drawMonths(from, to, w);
    if (this.#ring) this.#fill();
    else if (!this.#building) this.#drawFlat(w, h, from, to);
    this.#show(this.#hovered ?? parseDay(this.selected));
    this.#tell();
  }

  /** Reads where the plot is and how far the picture reaches past the screen. Runs when the size changes. */
  #measure() {
    const plot = this.#plot;
    const box = this.#canvas.getBoundingClientRect();
    const w = box.width;
    this.#where = {
      x: plot.offsetLeft, y: plot.offsetTop, pw: plot.clientWidth, ph: plot.clientHeight,
      left: Math.min(Math.max(-box.left, 0), w / 4),
      // A custom property is only a length once something is sized with it.
      right: Math.min(Math.max(box.right - document.documentElement.clientWidth + (this.root.querySelector<HTMLElement>(".clear")?.offsetWidth ?? 0), 0), w / 4),
    };
  }

  /** Half the size of a label, measured again only when its text has changed. */
  #half(el: HTMLElement): readonly [number, number] {
    const key = `${el.textContent}${(el.lastElementChild as HTMLElement | null)?.hidden ?? ""}`;
    const known = this.#halves.get(el);
    if (known?.key === key) return known.half;
    const half = [el.offsetWidth / 2, el.offsetHeight / 2] as const;
    this.#halves.set(el, { key, half });
    return half;
  }

  // ---- The ring ----

  /** Hands the ring its tables when the data, place or range has changed. */
  #fill() {
    const [from, to] = this.#whole();
    const place = { ...this.place, steady: true };
    const key = JSON.stringify([from, to, place]);
    if (key === this.#ringKey) return;
    const first = Math.min(monday(from), to - 364);
    const last = monday(to) + 6;
    if (this.#facing !== null && first !== this.#first) this.#facing += ((this.#first - first) / YEAR) * TAU;
    this.#ringKey = key;
    this.#first = first;

    const days = new Float32Array((last - first + 1) * 4);
    for (let d = first; d <= last; d++) {
      const { declination, noon } = solarDay(d, place);
      const near = this.#turns.reduce((a, t) => (Math.abs(d - t.day) < Math.abs(a) ? d - t.day : a), 999);
      days.set([Math.sin(declination), Math.cos(declination), noon, near], (d - first) * 4);
    }
    this.#ring!.setDays(days);

    const monday_ = monday(from);
    const weeks = (last + 1 - monday_) / 7;
    const counts = new Float32Array(weeks * 24);
    const points = this.#read();
    const data = new Float32Array(points.length * 4);
    const piles = new Map<number, number>();
    points.forEach((p, i) => {
      const hour = Math.min(23, Math.floor(p.minute / 60));
      const week = Math.floor((p.on - monday_) / 7);
      if (week >= 0 && week < weeks) counts[hour * weeks + week]!++;
      const pile = week * 24 + hour;
      const rank = (piles.get(pile) ?? 0) + 1;
      piles.set(pile, rank);
      const chance = Math.abs(Math.sin(i * 12.9898 + p.minute * 78.233) * 43758.5453) % 1;
      data.set([p.on - first + 0.5, p.minute, rank - chance, chance], i * 4);
    });
    this.#ring!.setMoments(data);
    this.#ring!.setCells(this.#levels(counts), weeks);

    this.#names.replaceChildren();
    this.#marks = [];
    for (let d = to - 364; d <= to; d++) {
      const date = new Date(d * DAY);
      // A month with a turning point in it has its name there, the others in the middle.
      const turn = this.#turns.find((t) => t.day === d);
      if (!turn && (date.getUTCDate() !== 15 || this.#turns.some((t) => t.day >= to - 364 && t.day <= to && Math.abs(turnTo((t.day / YEAR) * TAU, (d / YEAR) * TAU)) < 0.24))) continue;
      const label = document.createElement("span");
      this.#name(label, d, turn?.name);
      this.#names.append(label);
      this.#marks.push({ label, turn: ((d - first + 0.5) / YEAR) * TAU });
    }
  }

  #name(label: HTMLElement, day: DayNumber, turn?: string) {
    label.textContent = dateText(day * DAY, this.locale, turn ? { day: "numeric", month: "short", timeZone: "UTC" } : { month: "short", timeZone: "UTC" });
    if (turn) label.append(Object.assign(document.createElement("small"), { textContent: turn }));
  }

  /** The solstices and the equinoxes: where the sun stands farthest north and south, and where it
   *  crosses the equator. Near the poles and the equator no one day is the longest. */
  #findTurns(from: DayNumber, to: DayNumber) {
    const place = this.place;
    const key = JSON.stringify([from, to, place]);
    if (key === this.#turnsKey) return;
    this.#turnsKey = key;
    const plain = Math.abs(place.lat) > 65 || Math.abs(place.lat) < 3;
    this.#turns = [];
    const height = (d: DayNumber) => solarDay(d, place).declination;
    let [a, b] = [height(from - 1), height(from)];
    for (let d = from; d <= to; d++) {
      const c = height(d + 1);
      if ((b - a) * (c - b) <= 0) this.#turns.push({ day: d, name: plain ? "Solstice" : b * place.lat > 0 ? "Longest day" : "Shortest day" });
      else if ((b * a <= 0 && Math.abs(b) <= Math.abs(a)) || (b * c <= 0 && Math.abs(b) < Math.abs(c))) this.#turns.push({ day: d, name: "Equinox" });
      [a, b] = [b, c];
    }
  }

  /** Counts as four steps, split at the quartiles of the hours that had anything. */
  #levels<T extends Float32Array>(counts: T): T {
    const busy = [...counts].filter(Boolean).sort((a, b) => a - b);
    const quartile = (f: number) => busy[Math.floor((busy.length - 1) * f)] ?? 0;
    const limits = [quartile(0.25), quartile(0.5), quartile(0.75), Infinity];
    return counts.map((c) => (c ? FILLS[limits.findIndex((l) => c <= l)]! : 0)) as T;
  }

  #step(now: number): boolean | "slow" {
    if (this.#lent?.isContextLost()) {
      // What is on the canvas stays. The ring is made again with the next context there is.
      this.#ring = this.#lent = null;
      this.#building = true;
      setTimeout(() => { if (this.#building && this.isConnected) this.#make(); }, 1000);
    }
    const ring = this.#ring;
    if (!ring || !this.inks || !this.#ringKey) return false;
    // The graphics card prepares the programs on the side. Until they are done there is nothing to draw, but the page goes on.
    if (!ring.ready()) return true;
    const passed = this.#now ? Math.min(0.1, (now - this.#now) / 1000) : 0;
    this.#now = now;
    const quiet = still();
    const view = this.view;
    const [from, to] = this.#whole();
    const first = this.#first;
    const toward = (a: number, b: number, per: number) => (quiet || !this.#drawn ? b : b + (a - b) * Math.exp(-passed * per));

    const flat = view === "orbit" ? 0 : 1;
    if (!this.#drawn || quiet) this.#morph = flat;
    else this.#morph += Math.sign(flat - this.#morph) * Math.min(Math.abs(flat - this.#morph), passed / 1.7);
    const cells = view === "cells" ? 1 : 0;
    this.#cellsOn = toward(this.#cellsOn, cells, 7);
    if (Math.abs(this.#cellsOn - cells) < 0.004) this.#cellsOn = cells;

    const span: [number, number] = view === "orbit" ? [to - 364 - first, to - 364 - first + YEAR]
      : view === "sky" ? [from - first, to + 1 - first] : [monday(from) - first, monday(to) + 7 - first];
    this.#span = this.#span.map((v, i) => { const x = toward(v, span[i]!, 6); return Math.abs(x - span[i]!) < 0.02 ? span[i]! : x; }) as [number, number];

    // The sun is lit first. Then its ray sweeps the year, and what happened flies out to its hour.
    // A calm one is there to be read, so it opens three times as fast.
    const calm = this.hasAttribute("calm");
    this.#age = quiet ? 99 : this.#age + passed * (calm ? 3 : 1);
    const shown = clamp((this.#age - 0.75) / 2.8, 0, 2);
    const opened = settle((this.#age - 0.3) / 4.2);
    const lit = quiet ? 1 : clamp(this.#age / 0.6, 0, 1) ** 2 + 1.5 * Math.exp(-(((this.#age - 0.6) / 0.28) ** 2));
    const target = this.#day - first + (view === "cells" ? 3.5 : 0.5);
    if (shown < 1) {
      this.#hand = this.#span[0] + (this.#span[1] - this.#span[0]) * shown;
      this.#picks = now - 900;
    } else {
      const left = view === "orbit" ? (turnTo((this.#hand / YEAR) * TAU, (target / YEAR) * TAU) / TAU) * YEAR : target - this.#hand;
      this.#hand = Math.abs(left) < 0.01 ? target : target - left * (quiet ? 0 : Math.exp(-passed * (this.#run ? 60 : 11)));
      this.#open ||= this.#hand === target;
    }

    const spin = (this.number("spin", 4) * Math.PI) / 180;
    const held = quiet || view !== "orbit" ? undefined : pulled.get(this);
    if (held) this.#speed = this.#tilt = 0;
    if (!this.#drawn) {
      // The first look is across the ring at the longest night and the longest day at once.
      this.#yaw = ((to - first) / YEAR) * TAU + 0.9;
      const box = size(this.#canvas);
      this.#pitch = box.width < box.height * 1.15 ? 0.92 : 0.6;
    } else if (this.#facing !== null) {
      const left = turnTo(this.#yaw, this.#facing);
      this.#yaw += quiet ? left : left * (1 - Math.exp(-passed * 5));
    } else if (!this.#drag) {
      const idle = quiet || calm || held || this.#inside || view !== "orbit" ? 0 : spin * this.#way;
      this.#speed = idle + (this.#speed - idle) * Math.exp(-passed * 1.15);
      this.#yaw += this.#speed * passed;
    }
    if (!this.#drag) {
      this.#tilt *= Math.exp(-passed * 2.6);
      this.#pitch = clamp(this.#pitch + this.#tilt * passed, 0.2, 1.45);
      // Tipped too far, it swings back.
      this.#pitch = toward(this.#pitch, clamp(this.#pitch, 0.36, 1.3), 5);
    }
    if (!this.#drawn) this.#frame.classList.remove("wait");
    this.#drawn = true;

    const beat = (now - this.#picks) / 1000;
    const scale = fit(this.#canvas);
    const { width: w, height: h } = size(this.#canvas);
    if (!w || !h) return true;
    const { x, y, pw, ph } = this.#where;
    const small = w < 560;
    const yaw = this.#yaw + (held?.wind ?? 0) - (1 - opened) * 1.5, pitch = this.#pitch + (1 - opened) * (1.35 - this.#pitch);
    const cam = (this.#camera = camera(yaw, pitch, -0.13, w / h, small ? 1.74 : 1.96, 1 + (1 - opened) * 0.7));
    // Tipped over it is as large as it was.
    if (held?.tip) Object.assign(cam, camera(yaw, pitch + (0.34 - pitch) * held.tip, -0.13 + (TIPPED + 0.13) * held.tip, w / h, 1, 1), { lens: cam.lens });
    const monday_ = monday(from) - first;
    const weeks = (monday(to) + 7 - monday(from)) / 7;
    // With a context that is shared, the picture is drawn in a corner of its canvas and copied from there.
    const from_ = this.#lent?.canvas as HTMLCanvasElement | undefined;
    const { width: cw, height: ch } = this.#canvas;
    if (from_) {
      if (from_.width < cw) from_.width = cw;
      if (from_.height < ch) from_.height = ch;
    }
    const hole = held?.hole, unit = (2 * 5.4) / (h * cam.lens[1]!); // of the ring's lengths to a CSS pixel, where the sun is
    ring.draw({
      camera: cam, inks: this.inks, dark: isDark(this.inks), time: quiet ? 0 : now / 1000, scale,
      lat: this.lat, span: this.#span, range: [from - first, to + 1 - first], turn: 0,
      rect: [(x / w) * 2 - 1, 1 - (y / h) * 2, ((x + pw) / w) * 2 - 1, 1 - ((y + ph) / h) * 2],
      morph: this.#morph, cells: this.#cellsOn, shown, field: this.#field,
      // In a small picture the sparks shrink with it, or they would cover it.
      dot: this.#dot * (clamp(Math.min(w, h) / 760, 0.42, 1) * (1 - this.#morph) + clamp(pw / 900, 0.6, 1) * this.#morph),
      picked: this.#hand, pickedOn: Math.min(1, shown * 8), beat: quiet ? 9 : calm ? Math.min(3, beat) : beat, lit: lit * (held?.lit ?? 1), sun: held?.sun ?? 1, pull: held?.pull ?? 0, fall: held?.fall ?? 0, hole: hole ? [hole.size * unit, hole.bend * unit, hole.light, hole.ripple * unit] : [0, 0, 0, 0], stars: Math.min(1, lit),
      grid: [monday_, weeks, pw / weeks, ph / 24],
    }, from_ && cw, from_ && ch);
    if (from_) {
      const pen = this.#canvas.getContext("2d")!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = "copy";
      pen.drawImage(from_, 0, from_.height - ch, cw, ch, 0, 0, cw, ch);
    }
    if (view === "orbit") this.#label(cam, w, h, opened);

    const settled = this.#morph === flat && this.#cellsOn === cells && shown === 2 && this.#hand === target && beat > 3 && this.#span.every((v, i) => v === span[i])
      && Math.abs(this.#tilt) < 0.001 && (this.#facing === null ? Math.abs(this.#speed) < 0.001 : Math.abs(turnTo(this.#yaw, this.#facing)) < 0.001);
    if (held || !sized(this.#canvas)) return true;
    if (quiet || (settled && (calm || view === "cells"))) return false;
    // Left alone it only drifts, and half the frames are enough for that.
    const drifting = !this.#drag && !this.#run && this.#facing === null && Math.abs(this.#speed) <= Math.abs(spin) * 1.1
      && this.#morph === flat && this.#cellsOn === cells && shown === 2 && this.#hand === target;
    return drifting ? "slow" : true;
  }

  /** Moves the month names and the label along with the ring. */
  #label(cam: Camera, w: number, h: number, opened: number) {
    const small = w < 560;
    const pixel = (p: Vec) => { const a = project(cam, p); return [((a[0] + 1) / 2) * w, ((1 - a[1]) / 2) * h, a[2]] as Vec; };
    const sun = pixel([0, 0, 0]);
    // The picture may reach past the sides of the screen. The names may not.
    const { left, right } = this.#where;
    /** Puts a name outside the ring as it is seen from here, over or under it or beside it. */
    const put = (el: HTMLElement, turn: number, gap: number) => {
      const c = Math.cos(turn), s = Math.sin(turn);
      const at = pixel([c * RING, 0, s * RING]);
      const out = pixel([c * (RING + 0.1), 0, s * (RING + 0.1)]);
      const up = pixel([c * RING, 0.1, s * RING]);
      const way = [at[0] - sun[0], at[1] - sun[1]] as const;
      const along = (p: Vec) => (p[0] - at[0]) * way[0] + (p[1] - at[1]) * way[1];
      // The point of the round day that is farthest out on the picture.
      const spin = Math.atan2(along(up), along(out));
      const edge = pixel([c * (RING + TUBE * Math.cos(spin)), TUBE * Math.sin(spin), s * (RING + TUBE * Math.cos(spin))]);
      const far = Math.hypot(...way) || 1;
      // Beside the ring on a phone there is only room for the date.
      if (small && el.lastElementChild instanceof HTMLElement) el.lastElementChild.hidden = Math.abs(way[0]) > far * 0.7;
      const half = this.#half(el);
      const reach = gap + Math.min(half[0] / (Math.abs(way[0] / far) + 0.01), half[1] / (Math.abs(way[1] / far) + 0.01));
      const x = edge[0] + (way[0] / far) * reach, y = edge[1] + (way[1] / far) * reach;
      return this.#place(el, clamp(x, left + half[0] + 8, w - right - half[0] - 8), clamp(y, half[1], h - half[1]), half, at[2]);
    };
    // There is no room for the label beside the ring on a phone, so there it stays put at the top.
    const half = this.#half(this.#tip);
    // The label comes in with the names, not before the ring has opened.
    this.#tip.style.opacity = opened < 1 ? opened.toFixed(2) : "";
    const tip = small ? this.#place(this.#tip, w / 2, half[1], half, 0) : put(this.#tip, ((this.#open ? this.#hand : this.#day - this.#first + 0.5) / YEAR) * TAU, 26);
    for (const { label, turn } of this.#marks) {
      const at = put(label, turn, small ? 5 : 28);
      const apart = Math.max(Math.abs(at.x - tip.x) - at.half[0] - tip.half[0], Math.abs(at.y - tip.y) - at.half[1] - tip.half[1]);
      label.style.opacity = String(clamp(apart / 10, 0, 1) * clamp(1.5 - (at.far - 3.8) / 4.5, 0.6, 1) * opened);
    }
  }
  #place(el: HTMLElement, x: number, y: number, half: readonly [number, number], far: number) {
    el.style.transform = `translate(${(x - half[0]).toFixed(1)}px, ${(y - half[1]).toFixed(1)}px)`;
    return { x, y, half, far };
  }

  // ---- Without WebGL: the same map, drawn flat ----

  /** The sky behind the moments with the sun at a height. */
  #shade(altitude: number): RGB {
    const depth = altitude < 0 ? 0.6 + Math.max(-40, altitude) / 130 : 0.6 + Math.min(60, altitude) / 85;
    return mix(this.inks.surface, ramp(this.inks, lightAt(altitude)), Math.min(1, this.#field * depth));
  }

  #drawFlat(w: number, h: number, from: DayNumber, to: DayNumber) {
    this.#frame.classList.remove("wait");
    const scale = fit(this.#canvas);
    const pen = this.#canvas.getContext("2d")!;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.globalCompositeOperation = "source-over";
    pen.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    pen.translate(this.#plot.offsetLeft, this.#plot.offsetTop);
    const n = to - from + 1;
    const place = { ...this.place, steady: true };
    const points = this.#read().filter((p) => p.on >= from && p.on <= to);
    if (this.view === "cells") {
      const weeks = n / 7;
      const counts = new Float32Array(weeks * 24);
      for (const p of points) counts[Math.min(23, Math.floor(p.minute / 60)) * weeks + Math.floor((p.on - from) / 7)]!++;
      const fills = this.#levels(counts);
      const gap = w / weeks > 8 ? 2 : 1;
      for (let week = 0; week < weeks; week++) {
        const curve = altitudes(from + week * 7 + 3, place, 48);
        for (let hour = 0; hour < 24; hour++) {
          const altitude = curve[hour * 2 + 1]!;
          pen.fillStyle = css(mix(this.#shade(altitude), ramp(this.inks, lightAt(altitude)), fills[hour * weeks + week]!));
          pen.fillRect((week * w) / weeks, (hour * h) / 24, w / weeks - gap, h / 24 - gap);
        }
      }
      return;
    }
    const image = new ImageData(n, ROWS);
    for (let x = 0; x < n; x++) {
      const curve = altitudes(from + x, place, ROWS);
      for (let y = 0; y < ROWS; y++) image.data.set([...this.#shade(curve[y]!), 255], (y * n + x) * 4);
    }
    const small = Object.assign(document.createElement("canvas"), { width: n, height: ROWS });
    small.getContext("2d")!.putImageData(image, 0, 0);
    pen.drawImage(small, 0, 0, w, h);
    for (const p of points) {
      pen.fillStyle = css(mix(ramp(this.inks, p.light), this.inks.ink, 0.2), 0.9);
      pen.beginPath();
      pen.arc(((p.on - from + 0.5) / n) * w, (p.minute / 1440) * h, this.#dot, 0, 7);
      pen.fill();
    }
  }

  /** The months under the map, or the years when there are more than two. */
  #drawMonths(from: DayNumber, to: DayNumber, w: number) {
    const n = to - from + 1;
    const years = n > 800;
    // Every month, or every second, third or sixth when they would not fit.
    const every = years ? 12 : [1, 2, 3].find((m) => ((m * 30.4) / n) * w >= 38) ?? 6;
    const key = JSON.stringify([from, to, every, w < 480, this.locale, this.#turns]);
    if (key !== this.#monthsKey) {
      this.#monthsKey = key;
      // All are put in first and measured together, so the page is laid out once and not once a name.
      const marks: Label[] = [];
      if (n <= 400) for (const t of this.#turns) {
        if (t.day < from || t.day > to) continue;
        const label = document.createElement("span");
        label.className = "turn";
        this.#name(label, t.day, t.name);
        if (w < 480) label.lastElementChild!.remove();
        marks.push({ label, at: (t.day - from + 0.5) / n, wide: 0 });
      }
      const months: Label[] = [];
      for (let d = from; d <= to; d++) {
        const date = new Date(d * DAY);
        if (date.getUTCDate() !== 1 || date.getUTCMonth() % every) continue;
        const label = document.createElement("span");
        label.textContent = years ? String(date.getUTCFullYear()) : dateText(d * DAY, this.locale, { month: "short", timeZone: "UTC" });
        months.push({ label, at: (d - from) / n, wide: 0 });
      }
      this.root.querySelector(".turns")!.replaceChildren(...marks.map((m) => m.label));
      this.root.querySelector(".months")!.replaceChildren(...months.map((m) => m.label));
      for (const m of [...marks, ...months]) m.wide = m.label.offsetWidth;
      this.#labels = { marks, months };
      this.#labelsAt = NaN;
    }
    // A new width only moves them, which needs no measuring.
    if (w === this.#labelsAt) return;
    this.#labelsAt = w;
    for (const { label, at, wide } of this.#labels.marks) {
      const half = wide / 2 + 4;
      label.style.left = `${clamp(at * w, half, w - half)}px`;
    }
    let edge = -Infinity;
    for (const { label, at, wide } of this.#labels.months) {
      const x = at * w;
      const fits = x >= edge && x + wide <= w;
      label.hidden = !fits;
      if (!fits) continue;
      label.style.left = `${x}px`;
      edge = x + wide + 10;
    }
  }
}
