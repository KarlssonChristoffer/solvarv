import { dateText, still } from "./element.js";
import { turn, type GL, type Program } from "./gl.js";
import { grounds, Survey } from "./ground.js";
import { moonAt, moonLight, moonName, nextMoon, type Moon } from "./luna.js";
import { SolvarvPicture } from "./picture.js";
import { MOON } from "./scene-moon.js";
import { DAY, wallClock } from "./sun.js";

export type MoonPhase = {
  /** The moment shown, in ms. */
  moment: number;
  /** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  age: number;
  /** How much of the disc is lit, 0 to 1. */
  lit: number;
  name: string;
};

const MONTH = 29.53;

/** The moon as it is lit at a moment, north up, or south up for a place south of the equator.
 *  Drag to roll through the month. `view="year"` lays out the moon of every day of the year.
 *
 * @tag solvarv-moon
 *
 * @attr {string} time - A date and time to rest on. Default now.
 * @attr {"moon" | "year"} view - One moon, or one for each day of the year. Default `moon`.
 *
 * @fires {CustomEvent<MoonPhase>} solvarv-moon - The text under it changed. `detail` is the phase on show.
 *
 * @csspart moon - The picture.
 * @csspart months - The month names, in `year`.
 * @csspart text - The text under it.
 * @csspart name - The name of the phase.
 * @csspart more - Age and how much is lit.
 * @csspart back - The "Back to now" button.
 */
export class SolvarvMoon extends SolvarvPicture {
  static override observedAttributes = [...SolvarvPicture.observedAttributes, "time", "view"];
  protected readonly scene = MOON;
  protected readonly sharpest = 2;
  protected override readonly lively = false;

  #shown = NaN;
  #away: number | null = null; // where the visitor has rolled to
  #speed = 0; // days a second, after letting go
  #drag: { x: number; at: number; on: boolean } | null = null;
  #moon!: Moon;
  #sent = "";
  #calendar: { for: Program; key: string; texture: WebGLTexture } | null = null;
  #tick: ReturnType<typeof setInterval> | undefined;

  /** The moment it rests on, in ms: `time` if that is set, else now. */
  get moment(): number {
    const held = Date.parse(this.getAttribute("time") ?? "");
    return Number.isFinite(held) ? held : Date.now();
  }
  /** What is on show right now, also while it is being rolled. */
  get phase(): MoonPhase {
    const moment = Number.isNaN(this.#shown) ? this.moment : this.#shown;
    const { age, lit } = moonAt(moment);
    return { moment, age, lit, name: moonName(age) };
  }

  /** `moon` for one, `year` for a moon for each day of the year. */
  get view(): "moon" | "year" { return this.getAttribute("view") === "year" ? "year" : "moon"; }
  set view(v: "moon" | "year") { this.setAttribute("view", v); }

  /** Rolls to a moment and stays there. Without one: back to where it rests. */
  roll(moment: number | null = null) {
    this.#away = moment;
    this.#speed = 0;
    this.wake();
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#tick = setInterval(() => this.wake(), 60_000);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    super.disconnectedCallback();
  }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === "time") this.#away = null;
    super.attributeChangedCallback(name, old, value);
  }

  protected template() {
    return `<style>
      :host { container-type: inline-size; }
      .moon { position: relative; aspect-ratio: 1; cursor: grab; touch-action: pan-y; outline: none; user-select: none; -webkit-user-select: none; }
      .moon:active { cursor: grabbing; }
      /* The ring goes round the moon, which is 80% of the picture. */
      .moon:focus-visible { outline: 2px solid var(--_ink); outline-offset: calc(4px - 10cqw); border-radius: 50%; }
      .year { aspect-ratio: 31.6 / 12; cursor: pointer; }
      .year.tall { aspect-ratio: 12 / 32; }
      .year:active { cursor: pointer; }
      .year:focus-visible { border-radius: 6px; outline-offset: -2px; }
      .months { display: none; }
      .year .months { position: absolute; inset: 0; display: grid; grid-auto-rows: 1fr; align-items: center; font-size: max(11px, 1.35cqw); color: var(--_muted); pointer-events: none; }
      .year.tall .months { grid-auto-flow: column; grid-auto-columns: 1fr; grid-auto-rows: auto; align-items: start; justify-items: center; line-height: 1; }
      canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      svg { position: absolute; inset: 9%; width: 82%; height: 82%; }
      .text { text-align: center; line-height: 1.3; font-size: max(13px, min(17px, 4.4cqw)); color: var(--_muted); }
      .text b { display: block; font-size: max(17px, min(34px, 7.4cqw)); line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; color: var(--_ink); margin-bottom: .2em; }
      .year + .text { margin-top: 18px; }
      .tall.year + .text { margin-top: 0; position: sticky; bottom: 0; padding: 10px 0 2px; background: var(--_surface); }
      button { font: inherit; color: var(--_ink); background: none; border: 0; padding: 10px 14px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; visibility: hidden; }
      button.on { visibility: visible; }
    </style>
    <div class="moon" part="moon" role="slider" tabindex="0" aria-label="Moon" aria-valuemin="0" aria-valuemax="100"><canvas part="canvas"></canvas><div class="months" part="months" aria-hidden="true"></div></div>
    <div class="text" part="text"><b part="name"></b><span class="more" part="more"></span><br><button type="button" part="back">Back to now</button></div>`;
  }

  protected override ready() {
    super.ready();
    const moon = this.root.querySelector<HTMLElement>(".moon")!;
    if (!this.works) moon.insertAdjacentHTML("beforeend", `<svg viewBox="-1 -1 2 2"><circle r="1" class="back"/><path/></svg>`);
    const pick = (e: PointerEvent) => {
      const box = moon.getBoundingClientRect();
      const { columns, rows, left, top, tall } = this.#layout;
      const x = Math.floor((((e.clientX - box.left) / box.width - left) / (1 - left)) * columns);
      const y = Math.floor((((e.clientY - box.top) / box.height - top) / (1 - top)) * rows);
      const [month, date] = tall ? [x, y + 1] : [y, x + 1];
      const year = wallClock(this.#shown, this.timezone).day;
      const at = new Date(Date.UTC(new Date(year * DAY).getUTCFullYear(), month, date, 12));
      if (x < 0 || y < 0 || at.getUTCMonth() !== month) return;
      this.#away = this.#shown = at.getTime();
      this.#speed = 0;
      this.wake();
    };
    moon.addEventListener("pointerdown", (e) => {
      if (this.view === "year") return e.pointerType === "mouse" ? pick(e) : undefined;
      this.#drag = { x: e.clientX, at: e.timeStamp, on: false };
      this.#speed = 0;
      moon.setPointerCapture(e.pointerId);
    });
    moon.addEventListener("pointermove", (e) => {
      if (this.view === "year" && e.pointerType === "mouse") return pick(e);
      if (!this.#drag) return;
      if (!this.#drag.on) {
        // A finger that scrolls the page drifts a little sideways. That is no roll.
        if (Math.abs(e.clientX - this.#drag.x) < (e.pointerType === "mouse" ? 2 : 8)) return;
        this.#drag = { x: e.clientX, at: e.timeStamp, on: true };
        this.#away = this.#shown;
        return;
      }
      this.#away ??= this.#shown;
      const days = ((e.clientX - this.#drag.x) / moon.clientWidth) * MONTH * 0.8;
      const passed = Math.max(1, e.timeStamp - this.#drag.at) / 1000;
      this.#away += days * DAY;
      this.#speed += (Math.max(-60, Math.min(60, days / passed)) - this.#speed) * 0.35;
      this.#drag = { x: e.clientX, at: e.timeStamp, on: true };
      this.wake();
    });
    const drop = (e: PointerEvent) => {
      if (this.view === "year") return e.type === "pointerup" ? pick(e) : undefined;
      // A finger that stopped before it let go throws nothing.
      if (!this.#drag || e.timeStamp - this.#drag.at > 80 || still()) this.#speed = 0;
      this.#drag = null;
      this.wake();
    };
    moon.addEventListener("pointerup", drop);
    moon.addEventListener("pointercancel", drop);
    moon.addEventListener("pointerleave", (e) => { if (this.view === "year" && e.pointerType === "mouse") this.roll(); });
    moon.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[e.key];
      if (e.key === "Home" || e.key === "Escape") this.roll();
      else if (by !== undefined) this.roll((this.#away ?? this.moment) + by * DAY);
      else return;
      e.preventDefault();
    });
    this.root.querySelector("button")!.addEventListener("click", () => this.roll());
  }

  protected draw() {
    this.#sent = "";
    const moon = this.root.querySelector(".moon")!;
    const year = this.view === "year" && this.works;
    moon.classList.toggle("year", year);
    moon.classList.toggle("tall", this.clientWidth < 640);
    this.root.querySelector(".months")!.replaceChildren(...(year ? Array.from({ length: 12 }, (_, m) => {
      const name = document.createElement("span");
      name.textContent = dateText(Date.UTC(2026, m, 1), this.locale, { month: "short", timeZone: "UTC" });
      return name;
    }) : []));
    this.#write();
    this.wake();
  }

  /** The year lies down when there is room, and stands up on a phone. */
  get #layout() {
    const tall = this.clientWidth < 640;
    return tall ? { tall, columns: 12, rows: 31, left: 0, top: 1 / 32 } : { tall, columns: 31, rows: 12, left: 1.6 / 32.6, top: 0 };
  }

  protected step(passed: number, first: boolean) {
    let moving = false;
    if (this.#speed && !this.#drag) {
      this.#away! += this.#speed * passed * DAY;
      this.#speed *= Math.exp(-passed * 2.4);
      if (Math.abs(this.#speed) < 0.05) this.#speed = 0;
      moving = true;
    }
    const goal = this.#away ?? this.moment;
    const left = goal - this.#shown;
    if (first || still() || this.view === "year" || Number.isNaN(left) || Math.abs(left) < 60_000) this.#shown = goal;
    else {
      // Never faster than three months a second, so a long way back is still a roll and not a blink.
      const most = 90 * DAY * passed;
      this.#shown += Math.max(-most, Math.min(most, left * (1 - Math.exp(-passed * 14))));
      moving = true;
    }
    this.#moon = moonAt(this.#shown);
    this.#write();
    if (!this.works) this.#plain();
    return { ...wallClock(this.#shown, this.timezone), moving };
  }

  #write() {
    const { moment, age, lit, name } = this.phase;
    const date = (ms: number, year = false) => dateText(ms, this.locale, {
      day: "numeric", month: "long", timeZone: this.timezone, ...(year && { year: "numeric" }),
    });
    const full = nextMoon(moment, 0.5);
    const more = `${date(moment, true)} · ${Math.round(lit * 100)}% lit`;
    const next = name === "Full moon" ? `next new moon ${date(nextMoon(moment, 0))}` : `next full moon ${date(full)}`;
    this.root.querySelector("button")!.classList.toggle("on", this.#away !== null && Math.abs(this.#shown - this.moment) > DAY / 8);
    const all = `${name}|${more}|${next}`;
    if (all === this.#sent) return;
    this.#sent = all;
    this.root.querySelector("b")!.textContent = name;
    this.root.querySelector(".more")!.innerHTML = "";
    this.root.querySelector(".more")!.append(more, document.createElement("br"), next[0]!.toUpperCase() + next.slice(1));
    const moon = this.root.querySelector(".moon")!;
    moon.setAttribute("aria-valuenow", String(Math.round(age * 100)));
    moon.setAttribute("aria-valuetext", `${name}, ${more}`);
    this.dispatchEvent(new CustomEvent<MoonPhase>("solvarv-moon", { detail: { moment, age, lit, name }, bubbles: true, composed: true }));
  }

  /** The ground is painted before the first picture, a band at a time. */
  protected override prepare(gl: GL, p: Program): boolean {
    if (!grounds.has(p)) turn(this, () => { if (!grounds.has(p)) grounds.set(p, new Survey(gl)); });
    return grounds.get(p)?.advance() ?? false;
  }

  protected override extra(gl: GL, p: Program) {
    // South of the equator people see it the other way up.
    const over = this.lat < 0 ? Math.PI : 0;
    const sun = (moon: Moon) => moonLight(moon, over).sun;
    const ground = grounds.get(p)!.ground;
    const year = this.view === "year";
    const { lit } = year ? { lit: 1 } : this.#moon;
    const turn = year ? moonLight({ ...this.#moon, axis: 0, facing: { lat: 0, lon: 0 } }, over).turn : moonLight(this.#moon, over).turn;
    gl.uniform3fv(p.at("uSun"), sun(this.#moon));
    gl.uniformMatrix3fv(p.at("uTurn"), false, turn);
    gl.uniform1f(p.at("uLit"), lit);
    gl.uniform1f(p.at("uSize"), 0.80);
    gl.uniform1i(p.at("uYear"), 1);
    const { columns, rows, left, top, tall } = this.#layout;
    gl.uniform4f(p.at("uGrid"), year ? columns : 0, rows, left, top);
    if (year) {
      const now = new Date(wallClock(this.#shown, this.timezone).day * DAY);
      const [month, date] = [now.getUTCMonth(), now.getUTCDate() - 1];
      gl.uniform2f(p.at("uMark"), tall ? month : date, tall ? date : month);
      const key = `${now.getUTCFullYear()},${tall},${over}`;
      gl.activeTexture(gl.TEXTURE1);
      if (this.#calendar?.for !== p || this.#calendar.key !== key) {
        const old = this.#calendar?.for === p ? this.#calendar.texture : null;
        const data = new Float32Array(columns * rows * 4);
        for (let m = 0; m < 12; m++) for (let d = 0; d < 31; d++) {
          const at = new Date(Date.UTC(now.getUTCFullYear(), m, d + 1, 12));
          const moon = moonAt(at.getTime());
          data.set([...sun(moon), at.getUTCMonth() === m ? moon.lit : -1], (tall ? d * 12 + m : m * 31 + d) * 4);
        }
        this.#calendar = { for: p, key, texture: old ?? gl.createTexture()! };
        gl.bindTexture(gl.TEXTURE_2D, this.#calendar.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, columns, rows, 0, gl.RGBA, gl.FLOAT, data);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      }
      gl.bindTexture(gl.TEXTURE_2D, this.#calendar.texture);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.bindTexture(gl.TEXTURE_2D, ground);
  }

  /** Without WebGL: a disc with the right part of it lit. */
  #plain() {
    const svg = this.root.querySelector("svg")!;
    const { phase, limb } = this.#moon;
    const bulge = -Math.cos(phase);
    svg.querySelector("circle")!.setAttribute("style", "fill: color-mix(in srgb, var(--_night) 25%, var(--_surface))");
    const path = svg.querySelector("path")!;
    path.setAttribute("style", "fill: var(--_day)");
    path.setAttribute("d", `M-1 0A1 1 0 0 1 1 0A1 ${Math.abs(bulge).toFixed(4)} 0 0 ${bulge > 0 ? 0 : 1} -1 0Z`);
    path.setAttribute("transform", `rotate(${((-limb * 180) / Math.PI + (this.lat < 0 ? 180 : 0)).toFixed(2)})`);
  }
}
