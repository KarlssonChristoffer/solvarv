import { SolvarvElement, dateText } from "./element.js";
import { EASE, Follow, play, seen, unseen } from "./glide.js";
import { nextSolstice } from "./sky.js";
import { DAY, HORIZON, altitudes, clockTime, parseDay, solarDay, sunDay, wallClock, type DayNumber, type Place } from "./sun.js";
import { toneVars, tones, type Tones } from "./tone.js";

export type Daylight = {
  day: DayNumber;
  /** Minutes of sun that day. */
  daylight: number;
  /** Seconds more than the day before. Less than 0 when the days grow shorter. */
  change: number;
  sunrise: number | null;
  sunset: number | null;
  /** Whole days to the next solstice, and if it is the longest day or the shortest. */
  solstice: { days: number; longest: boolean };
};

/** The length of a day to the second: the sun is found minute by minute. */
const exact = (day: DayNumber, place: Place) => sunDay(day, place, altitudes(day, place, 1440));

/** How long the day is, how much that changed since yesterday, and where it is in the year. */
export function daylightOn(day: DayNumber, place: Place): Daylight {
  const today = exact(day, place);
  const before = exact(day - 1, place);
  const next = nextSolstice(day * DAY, place.lat);
  return {
    day,
    daylight: today.daylight,
    change: (today.daylight - before.daylight) * 60,
    sunrise: today.sunrise,
    sunset: today.sunset,
    solstice: { days: Math.round((next.at - day * DAY) / DAY), longest: next.longest },
  };
}

/** 72.4 as "+1 min 12 s". */
export function change(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  const sign = seconds < 0 ? "−" : "+";
  if (s === 0) return "±0 s";
  return `${sign}${s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`}`;
}

const YEAR = 365.2425;
/** The picture is this small and scaled up by the browser, which is what makes the light so soft. */
const COLS = 183, ROWS = 96;
const RAD = Math.PI / 180;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** A year of light at a place: how light it is, day by day and hour by hour, and for every day the
 *  minute the sun is highest and how many minutes it is up before and after that. */
type Field = { light: Float32Array; noon: Float32Array; half: Float32Array };

/** How light to draw a height of the sun. Wider than `lightAt`, so that the light goes on growing
 *  through the day and the dark through the night, and winter noon stays golden. */
const glowAt = (altitude: number) => 0.5 + 0.5 * Math.tanh((altitude + 1) / (altitude < -1 ? 12 : 20));

const fields = new Map<string, Field>();
/** Counted in winter time, so the light has no step where the clocks change. */
function fieldOf(year: number, place: Place): Field {
  const key = `${year},${place.lat},${place.lon},${place.timeZone}`;
  let f = fields.get(key);
  if (f) return f;
  f = { light: new Float32Array(365 * ROWS), noon: new Float32Array(365), half: new Float32Array(365) };
  const first = startOfYear(year), phi = place.lat * RAD;
  for (let d = 0; d < 365; d++) {
    const { declination, noon } = solarDay(first + d, { ...place, steady: true });
    const up = Math.sin(phi) * Math.sin(declination), round = Math.cos(phi) * Math.cos(declination);
    f.noon[d] = noon;
    f.half[d] = (Math.acos(clamp((Math.sin(HORIZON * RAD) - up) / round, -1, 1)) / Math.PI) * 720;
    for (let r = 0; r < ROWS; r++) {
      const turn = (((r + 0.5) / ROWS) * 1440 - noon) * (Math.PI / 720);
      f.light[d * ROWS + r] = glowAt(Math.asin(clamp(up + round * Math.cos(turn), -1, 1)) / RAD);
    }
  }
  if (fields.size > 12) fields.clear();
  fields.set(key, f);
  return f;
}
const yearOf = (day: DayNumber) => new Date(day * DAY).getUTCFullYear();
const startOfYear = (year: number): DayNumber => new Date(0).setUTCFullYear(year, 0, 1) / DAY;

const palettes = new WeakMap<Tones, Uint32Array>();
/** The sky from dark to light in 256 steps, as pixels. */
function paletteOf(t: Tones): Uint32Array {
  let p = palettes.get(t);
  if (!p) {
    const bytes = new Uint8ClampedArray(1024);
    for (let i = 0; i < 256; i++) bytes.set([...t.sky(i / 255), 255], i * 4);
    palettes.set(t, (p = new Uint32Array(bytes.buffer)));
  }
  return p;
}

/** The sun half over the horizon, with the way it is going. */
const mark = (up: boolean) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path class="disc" d="M4.5 15a5.5 5.5 0 0 1 11 0Z"/><path d="M1.5 15h17M${up ? "7.5 5 10 2.5 12.5 5" : "7.5 3 10 5.5 12.5 3"}"/></svg>`;

/** The length of the day: in figures, against yesterday, and in a picture of the light of the whole year.
 *  Point along the picture, or use the arrow keys, to read any other day.
 *
 * @tag solvarv-daylight
 */
export class SolvarvDaylight extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "date"];

  #plot!: HTMLElement;
  #line!: HTMLElement;
  #length!: HTMLElement;
  #times!: HTMLElement[];
  #months!: HTMLElement[];
  #turns!: HTMLElement[];
  #brush!: CanvasRenderingContext2D;
  #pixels!: ImageData;

  #facts = { key: "", days: new Map<DayNumber, Daylight>() };
  #field?: Field;
  #fieldKey = "";
  #year = 0;
  #home: DayNumber = NaN; // the day it is about, in the middle
  #away = 0; // how many days from there is being read
  #base = 0; // what `#middle` counts from: small numbers let it land on the day
  #open = 1; // how far the light has opened
  #stop = () => {};
  #back = 0;

  #middle = new Follow([0], () => this.#scroll(), 480);
  #hand = new Follow([0], () => this.#point(), 150);
  /** Minutes: the length, the sunrise, the sunset. */
  #count = new Follow([0, 0, 0], () => this.#figures(), 240);

  /** Today is another day after midnight, also when it is only marked. */
  override get follows() { return "day" as const; }

  get day(): DayNumber {
    const set = parseDay(this.getAttribute("date") ?? "");
    return Number.isNaN(set) ? wallClock(Date.now(), this.timezone).day : set;
  }

  /** The figures it shows. */
  get daylight(): Daylight { return daylightOn(this.day, this.place); }

  protected template() {
    const at = (name: string) => `<p class="${name}">${mark(name === "rise")}<small>Sun${name} </small><b></b></p>`;
    return `<style>
      :host { container-type: inline-size; line-height: 1.25; }
      .box { display: grid; grid-template: auto max(3.2em, min(10.64cqw, 3.92em)) / minmax(0, 1fr) auto; column-gap: 16px; }
      p { margin: 0; }
      .date, small, .more { font-size: .875em; color: var(--_muted); }
      .date { grid-column: 1 / -1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .long { grid-area: 2 / 1; align-self: end; font-size: clamp(2.2em, 9.5cqw, 3.5em); line-height: 1.12; font-weight: 600; letter-spacing: -.035em; white-space: nowrap; }
      .long small { font-size: .42em; font-weight: 500; letter-spacing: 0; margin-inline: .2em .3em; }
      .long.words { font-size: clamp(1.4em, 7cqw, 2.4em); line-height: 1.5; letter-spacing: -.025em; }
      .text { display: contents; color: var(--_muted); }
      .times { grid-area: 2 / 2; align-self: end; display: flex; gap: 20px; padding-bottom: .35em; }
      .times p { display: grid; grid-template-columns: auto auto; column-gap: 7px; align-items: center; }
      .times svg { grid-row: 1 / 3; width: 24px; fill: none; stroke: var(--_muted); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
      .times .disc { fill: var(--t-dusk); stroke: none; }
      .times b { grid-column: 2; font-weight: 600; font-size: 1.1em; color: var(--_ink); line-height: 1.2; }
      .more { grid-column: 1 / -1; display: flex; align-items: center; column-gap: 8px; min-height: 1.75em; white-space: nowrap; margin-top: 4px; }
      .turn-in { margin-inline-start: auto; }
      .pill { display: inline-flex; align-items: center; gap: 4px; padding: .16em .7em .16em .5em; border-radius: 99px; color: var(--_ink); font-weight: 600; background: color-mix(in srgb, var(--tint) 26%, transparent); transition: background-color .3s; }
      .pill svg { width: 12px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
      .pill[data-way="0"] { padding-inline: .7em; }
      .pill[data-way="0"] svg, [hidden] { display: none !important; }
      .pill[data-way="-1"] svg { transform: scaleY(-1); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .plot { grid-column: 1 / -1; position: relative; height: clamp(116px, 31cqw, 220px); margin-top: 14px; border-radius: 10px; outline: none; cursor: ew-resize; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
      .plot:focus-visible { outline: 2px solid var(--_ink); outline-offset: 3px; }
      .view { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; }
      canvas { display: block; width: 100%; height: 100%; }
      .turn { position: absolute; inset-block: 0; width: 1px; background: linear-gradient(var(--t-sun), transparent 24% 76%, var(--t-sun)); }
      .line { position: absolute; inset: 0; pointer-events: none; }
      .line i { position: absolute; left: 50%; }
      .thread { inset-block: 0; width: 1.5px; margin-left: -.75px; background: linear-gradient(var(--t-sun) calc(var(--a) - 8%), var(--t-dusk) calc(var(--a) + 5%) calc(var(--b) - 5%), var(--t-sun) calc(var(--b) + 8%)); }
      .sun { top: var(--noon); width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: color-mix(in srgb, var(--t-sun) calc(var(--up) * 100%), var(--t-night)); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--t-dusk) calc(var(--up) * 100%), var(--t-sun)); }
      .halo { top: var(--noon); width: 48px; height: 48px; margin: -24px; border-radius: 50%; background: radial-gradient(var(--t-sun) 20%, transparent 70%); opacity: var(--up); }
      .months { grid-column: 1 / -1; position: relative; height: 1.3em; margin-top: 7px; font-size: .8em; color: var(--_muted); overflow: hidden; }
      .months span { position: absolute; width: 4em; margin-left: -2em; text-align: center; }
      .months .on { color: var(--_ink); font-weight: 600; }
      @container (max-width: 480px) {
        /* Two lines whatever the day, so that nothing under it moves as one reads along the year. */
        .more { display: grid; grid-template-columns: auto 1fr; grid-auto-rows: 1.75em; }
        .turn-in { grid-area: 2 / 1 / 3 / 3; margin: 0; }
        .pill[hidden] ~ .note { grid-column: 1 / -1; }
        .times { gap: 12px; }
        .times svg { width: 18px; }
        .times p { column-gap: 5px; }
        .times small { font-size: .78em; }
      }
      @container (max-width: 340px) { .times { flex-direction: column; gap: 2px; padding-bottom: .2em; } .times small { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .times svg { grid-row: 1; } }
      @media (prefers-reduced-motion: no-preference) { .sun { transition: scale .18s ${EASE}; } .plot:active .sun { scale: 1.25; } }
    </style>
    <div class="box" part="box"><p class="date" part="date"></p><p class="long" part="length"></p>
      <div class="text" part="text"><div class="times">${at("rise")}${at("set")}</div>
        <p class="more"><span class="pill" part="change"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/></svg><span></span></span><span class="note"></span><span class="sr">, </span><span class="turn-in"></span></p></div>
      <div class="plot" part="curve" role="slider" tabindex="0" aria-label="Day of the year" aria-valuemin="-182" aria-valuemax="182">
        <div class="view"><canvas width="${COLS}" height="${ROWS}"></canvas>${'<i class="turn"></i>'.repeat(3)}<div class="line"><i class="halo"></i><i class="thread"></i><i class="sun"></i></div></div>
      </div>
      <div class="months" aria-hidden="true">${"<span></span>".repeat(14)}</div></div>`;
  }

  protected override ready() {
    const all = (s: string) => [...this.root.querySelectorAll<HTMLElement>(s)];
    const plot = (this.#plot = all(".plot")[0]!);
    this.#line = all(".line")[0]!;
    this.#length = all(".long")[0]!;
    this.#times = all(".times b");
    this.#months = all(".months span");
    this.#turns = all(".turn");
    this.#brush = this.root.querySelector("canvas")!.getContext("2d")!;
    this.#pixels = this.#brush.createImageData(COLS, ROWS);

    const read = (e: PointerEvent) => {
      const box = plot.getBoundingClientRect();
      this.#read(Math.floor(((e.clientX - box.left) / box.width) * 365) - 182);
    };
    plot.addEventListener("pointerdown", (e) => {
      plot.setPointerCapture(e.pointerId);
      read(e);
    });
    plot.addEventListener("pointermove", read);
    // A finger covers what it points at, so what it found stays a moment after it has gone.
    plot.addEventListener("pointerleave", (e) => this.#leave(e.pointerType === "mouse" ? 0 : 1600));
    plot.addEventListener("pointercancel", () => this.#leave(0));
    plot.addEventListener("blur", () => this.#leave(0));
    plot.addEventListener("keydown", (e) => {
      const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30, Home: -365, End: 365, Escape: -this.#away };
      const step = steps[e.key];
      if (step === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "Escape") e.preventDefault();
      this.#read(this.#away + step);
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    unseen(this);
    this.#stop();
    clearTimeout(this.#back);
    for (const f of [this.#middle, this.#hand, this.#count]) f.stop();
    this.#open = 1;
    this.#away = 0;
  }

  protected draw() {
    const t = tones(this.inks), day = this.day, place = this.place;
    this.root.querySelector<HTMLElement>(".box")!.style.cssText = toneVars(t);
    const key = `${place.lat},${place.lon},${place.timeZone}`;
    if (this.#facts.key !== key) this.#facts = { key, days: new Map() };
    const first = Number.isNaN(this.#home);

    const field = fieldOf((this.#year = yearOf(day)), place);
    if (!this.#field || this.#fieldKey === key) this.#field = field;
    else this.#melt(field);
    this.#fieldKey = key;

    if (first) this.#base = day;
    // More than half a year away looks the same from a year nearer, and is a shorter way to go.
    else this.#base += Math.round((day - this.#base - this.#middle.at[0]!) / YEAR) * YEAR;
    if (!this.#middle.moving && !first) {
      this.#base += this.#middle.at[0]!;
      this.#middle.set([0]);
    }
    if (day !== this.#home) this.#away = 0;
    this.#home = day;
    this.#middle.to([day - this.#base]);
    this.#tell(first);
    this.#scroll();
    if (first) this.#arrive();
  }

  /** Another place: its light grows out of the light of the last one. */
  #melt(to: Field) {
    const from = this.#field!;
    const now: Field = { light: from.light.slice(), noon: from.noon.slice(), half: from.half.slice() };
    this.#stop();
    this.#open = 1;
    this.#field = now;
    this.#stop = play(500, (t) => {
      for (const k of ["light", "noon", "half"] as const) for (let i = 0; i < now[k].length; i++) now[k][i] = from[k][i]! + (to[k][i]! - from[k][i]!) * t;
      this.#scroll();
    }, () => { this.#field = to; });
  }

  /** Once, when it is first on screen: the light opens from the middle of the day, and the figures with it. */
  #arrive() {
    const go = () => {
      if (this.#away) return;
      const open = (t: number) => {
        this.#open = t;
        this.#scroll();
        this.#figures();
      };
      this.#stop();
      // Its first step comes a frame later, and the end must not be seen before the beginning.
      open(0);
      this.#stop = play(850, open);
    };
    const box = this.getBoundingClientRect();
    // Already in sight: start in this same frame, for the same reason.
    if (box.bottom > 0 && box.top < innerHeight) go();
    else seen(this, go);
  }

  #leave(ms: number) {
    clearTimeout(this.#back);
    if (ms) this.#back = window.setTimeout(() => this.#read(0), ms);
    else this.#read(0);
  }
  /** Reads the day this many days from its own. */
  #read(away: number) {
    clearTimeout(this.#back);
    away = clamp(away, -182, 182);
    if (away === this.#away) return;
    this.#away = away;
    this.#tell(false);
  }

  #on(day: DayNumber): Daylight {
    let d = this.#facts.days.get(day);
    if (!d) this.#facts.days.set(day, (d = daylightOn(day, this.place)));
    return d;
  }

  /** The words for the day that is read, and where the figures and the line go. */
  #tell(now: boolean) {
    const day = this.#home + this.#away;
    const d = this.#on(day);
    const find = (s: string) => this.root.querySelector<HTMLElement>(s)!;
    const none = d.daylight === 0, whole = d.daylight >= 1439;
    const date = dateText(day * DAY, this.locale, { day: "numeric", month: "long", timeZone: "UTC" });
    const today = day === wallClock(Date.now(), this.timezone).day;
    find(".date").textContent = `Daylight ${today ? "today," : "on"} ${date}`;
    const words = none ? `No sun${today ? " today" : ""}` : whole ? "Sun all day and night" : "";
    this.#length.classList.toggle("words", !!words);
    this.#length.dataset.words = words;

    const { noon } = solarDay(day, this.place);
    // Near the poles the sun can set after midnight. Counted on from noon, the figures take the short way there.
    const rise = d.sunrise === null ? noon - (whole ? 720 : 0) : d.sunrise > noon ? d.sunrise - 1440 : d.sunrise;
    const set = d.sunset === null ? noon + (whole ? 720 : 0) : d.sunset < noon ? d.sunset + 1440 : d.sunset;
    find(".rise").hidden = d.sunrise === null;
    find(".set").hidden = d.sunset === null;

    const s = Math.round(d.change), way = Math.sign(s);
    const pill = find(".pill");
    pill.hidden = !!words;
    pill.dataset.way = String(way);
    pill.style.setProperty("--tint", `var(--t-${way > 0 ? "dusk" : way < 0 ? "night" : "shade"})`);
    const size = change(d.change);
    pill.lastElementChild!.innerHTML = way ? `<span class="sr">${size[0]}</span>${size.slice(1)}` : size;
    const { days, longest } = d.solstice;
    const which = `${longest ? "longest" : "shortest"} day`;
    const turn = days === 0 ? `The ${which}` : `${days} ${days === 1 ? "day" : "days"} to the ${which}`;
    const since = today ? "since yesterday" : "since the day before";
    find(".note").textContent = none ? "The sun stays under the horizon" : whole ? "The sun stays over the horizon" : since;
    find(".turn-in").textContent = turn;

    const plot = this.#plot;
    plot.setAttribute("aria-valuenow", String(this.#away));
    const { h, m } = split(d.daylight);
    const times = `${d.sunrise === null ? "" : `, sunrise ${clockTime(d.sunrise)}`}${d.sunset === null ? "" : `, sunset ${clockTime(d.sunset)}`}`;
    plot.setAttribute("aria-valuetext", `${date}: ${words || `${h ? `${h} h ` : ""}${m} min of daylight`}${times}`);

    const goal = [d.daylight, rise, set];
    if (now) {
      this.#hand.set([this.#away]);
      this.#count.set(goal);
    } else {
      this.#hand.to([this.#away]);
      this.#count.to(goal);
      this.#figures();
    }
  }

  #figures() {
    const [long, rise, set] = this.#count.at as [number, number, number];
    const noon = (rise + set) / 2, open = this.#open;
    const { h, m } = split(long * open);
    const words = this.#length.dataset.words;
    const text = words || `${h ? `${h}<small>h</small>` : ""}${m}<small>min</small>`;
    if (this.#length.innerHTML !== text) this.#length.innerHTML = text;
    [rise, set].forEach((at, i) => {
      const time = clockTime(noon + (at - noon) * open);
      if (this.#times[i]!.textContent !== time) this.#times[i]!.textContent = time;
    });
  }

  /** A value of the year at a moment, between its two days. */
  #at(list: Float32Array, day: number): number {
    const x = (((day - startOfYear(this.#year)) % YEAR) + YEAR) % YEAR, i = Math.floor(x);
    const a = list[i % 365]!;
    return a + (list[(i + 1) % 365]! - a) * (x - i);
  }

  /** The light of the year around the day in the middle, and what is written along it. */
  #scroll() {
    if (!this.#field) return;
    const middle = this.#base + this.#middle.at[0]!, first = middle - 182;
    const sky = paletteOf(tones(this.inks)), { light } = this.#field;
    const out = new Uint32Array(this.#pixels.data.buffer);
    const start = first - 0.5 - startOfYear(this.#year), dark = 1 - this.#open;
    for (let c = 0; c < COLS; c++) {
      const x = (((start + ((c + 0.5) / COLS) * 365) % YEAR) + YEAR) % YEAR, i = Math.floor(x), part = x - i;
      const a = (i % 365) * ROWS, b = ((i + 1) % 365) * ROWS;
      for (let r = 0; r < ROWS; r++) {
        const v = light[a + r]! * (1 - part) + light[b + r]! * part - dark;
        out[r * COLS + c] = sky[v > 0 ? (v * 255 + 0.5) | 0 : 0]!;
      }
    }
    this.#brush.putImageData(this.#pixels, 0, 0);

    const from = new Date(first * DAY), y = from.getUTCFullYear(), month = from.getUTCMonth();
    this.#months.forEach((el, i) => {
      const at = Date.UTC(y, month + i, 1), next = Date.UTC(y, month + i + 1, 1);
      const x = ((at + next) / 2 / DAY - first) / 365;
      const name = dateText(at, this.locale, { month: "narrow", timeZone: "UTC" });
      if (el.textContent !== name) el.textContent = name;
      el.style.left = `${(x * 100).toFixed(2)}%`;
      // A letter at the very edge would be cut in half, so it is gone before it gets there.
      el.style.opacity = String(clamp((Math.min(x, 1 - x) - 0.016) * 60, 0, 1));
      el.dataset.to = String(next / DAY);
    });
    this.#turns.forEach((el, i) => {
      const half = Math.floor(month / 6) + i; // 21 June, 21 December and 21 June
      const x = (Date.UTC(y, half * 6 + 5, 21) / DAY + 0.5 - first) / 365;
      el.style.left = `${(x * 100).toFixed(2)}%`;
      // Beside the line of the day itself, or at the very edge, it would only be in the way.
      el.style.opacity = String(clamp(Math.min(Math.abs(x - 0.5) * 20 - 0.5, Math.min(x, 1 - x) * 40 - 0.5), 0, 1) * 0.6);
    });
    this.#point();
  }

  /** The line on the day that is read, with the sun at its highest. */
  #point() {
    if (!this.#field) return;
    const away = this.#hand.at[0]!, day = this.#base + this.#middle.at[0]! + away;
    const noon = this.#at(this.#field.noon, day), half = this.#at(this.#field.half, day) * this.#open;
    const { style } = this.#line;
    const y = (minute: number) => `${((minute / 1440) * 100).toFixed(2)}%`;
    style.transform = `translateX(${((away / 365) * 100).toFixed(3)}%)`;
    style.setProperty("--noon", y(noon));
    style.setProperty("--a", y(noon - half));
    style.setProperty("--b", y(noon + half));
    // In the polar night the sun is there, but under the horizon.
    style.setProperty("--up", String(clamp(half / 60, 0, 1)));
    const on = this.#months.findIndex((el) => day + 0.5 < Number(el.dataset.to));
    this.#months.forEach((el, i) => el.classList.toggle("on", i === on));
  }
}

const split = (minutes: number) => {
  const m = Math.round(minutes);
  return { h: Math.floor(m / 60), m: m % 60 };
};
