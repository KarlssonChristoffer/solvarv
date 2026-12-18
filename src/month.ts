import { change, daylightOn, type Daylight } from "./daylight.js";
import { SolvarvElement, css, dateText, still, type RGB } from "./element.js";
import { EASE, seen, unseen } from "./glide.js";
import { moonAt, moonName } from "./luna.js";
import { moonArt } from "./sky.js";
import { DAY, HORIZON, altitudes, clockTime, dayStart, duration, isoDay, parseDay, solarDay, sunAltitude, sunDay, wallClock, type DayNumber, type Place, type SunDay } from "./sun.js";
import { blend, toneVars, tones, type Tones } from "./tone.js";

export type MonthDay = Daylight & { moon: { age: number; name: string } };

const RAD = Math.PI / 180;
const UTC = { timeZone: "UTC" } as const;

/** What a tile needs to know of its day. The sine of the sun's height is `mid` + `swing` * cos(angle from noon). */
type Cell = SunDay & { age: number; turn: string; mid: number; swing: number };
/** The sun's height in degrees, `far` from noon: 0 at noon, 1 at midnight. */
const heightAt = (c: Cell, far: number) => Math.asin(Math.min(1, Math.max(-1, c.mid + c.swing * Math.cos(far * Math.PI)))) / RAD;

/** The sun of a day as `daylightOn` finds it, without looking at every minute: first every ten minutes,
 *  then by the minute only where it crosses the horizon. So a tile and the line under it always agree. */
function sunOf(day: DayNumber, place: Place): SunDay {
  const rough = sunDay(day, place, altitudes(day, place, 144));
  const start = dayStart(day, place.timeZone);
  const over = (m: number) => sunAltitude(start + m * 60_000, place.lat, place.lon) - HORIZON;
  const fine = (near: number | null, rising: boolean) => {
    if (near === null) return null;
    let m = Math.max(0, Math.floor(near) - 2);
    while (m < 1439 && over(m + 1) > 0 !== rising) m++;
    const a = over(m);
    return m + a / (a - over(m + 1));
  };
  const sunrise = fine(rough.sunrise, true), sunset = fine(rough.sunset, false);
  return { sunrise, sunset, daylight: rough.daylight + (rough.sunrise ?? 0) - (sunrise ?? 0) + (sunset ?? 0) - (rough.sunset ?? 0) };
}

const months = new Map<string, Cell[]>();
/** The days of a month at a place. Kept, as people go back and forth. */
function cellsOf(first: DayNumber, count: number, place: Place): Cell[] {
  const key = [first, place.lat, place.lon, place.timeZone].join();
  let cells = months.get(key);
  if (!cells) {
    cells = Array.from({ length: count }, (_, i) => {
      const day = first + i, start = dayStart(day, place.timeZone);
      const { declination } = solarDay(day, place), lat = place.lat * RAD;
      const from = moonAt(start).age, to = moonAt(start + DAY).age;
      return {
        ...sunOf(day, place),
        mid: Math.sin(lat) * Math.sin(declination), swing: Math.cos(lat) * Math.cos(declination),
        age: moonAt(start + DAY / 2).age,
        // Only the one day the moon passes full or new has the name.
        turn: to < from ? "New moon" : from < 0.5 && to >= 0.5 ? "Full moon" : "",
      };
    });
    if (months.size > 36) months.clear();
    months.set(key, cells);
  }
  return cells;
}

/** How light a tile is. It starts at the end of the sailors' twilight, 12 degrees down, so that dawn and dusk are
 *  soft in a small picture, and is dusk itself when the sun is on the horizon. */
const glowAt = (altitude: number) => Math.min(1, Math.max(0, (altitude + 12) / 20));

/** Where the colour of the sky is set, as light from 0 to 1. Close enough that the steps between look even. */
const LIGHTS = [0, 0.1, 0.2, 0.3, 0.4, 0.48, 0.56, 0.66, 0.76, 0.88, 1];

/** The 24 hours of a day as one sky: midnight at the top, noon at the bottom, with the morning and the evening
 *  folded together. The height of the light is so the length of the day, and it runs on from tile to tile. */
function skyOf(cell: Cell, t: Tones, knots: string[]): { top: string; sky: string } {
  const low = heightAt(cell, 1), high = heightAt(cell, 0);
  const top = css(t.sky(glowAt(low)));
  const stops = [top];
  LIGHTS.forEach((light, i) => {
    const height = light * 20 - 12;
    if (height <= low || height >= high) return;
    const far = Math.acos(Math.min(1, Math.max(-1, (Math.sin(height * RAD) - cell.mid) / cell.swing))) / Math.PI;
    stops.push(`${knots[i]} ${((1 - far) * 100).toFixed(1)}%`);
  });
  stops.push(css(t.sky(glowAt(high))));
  return { top, sky: `linear-gradient(${stops.join(",")})` };
}

const bright = (c: RGB) => c.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i]! * ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0.05);
const contrast = (a: RGB, b: RGB) => Math.max(bright(a) / bright(b), bright(b) / bright(a));

const languages = new Map<string, { start: number; digits: Intl.NumberFormat }>();
/** The first day of the week in a language, 0 for Sunday, and how it writes numbers. Kept, as Intl is slow to ask. */
function language(locale: string) {
  let known = languages.get(locale);
  if (!known) {
    // Monday, unless the language starts its weeks on another day.
    let start = 1;
    try {
      const l = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
      start = ((l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1) % 7;
    } catch { /* Monday then. */ }
    languages.set(locale, (known = { start, digits: new Intl.NumberFormat(locale) }));
  }
  return known;
}

const chevron = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.75 3.5 5.25 8l4.5 4.5"/></svg>`;

/** A month as a calendar of light. Each day is its own sky, night above and day below, with its moon in it.
 *
 * @csspart button - The buttons for the month before and after.
 * @csspart title - The name of the month.
 * @csspart grid - The days.
 * @csspart day - One day.
 * @csspart info - The line under the calendar, about the day that is pointed at or selected.
 * @tag solvarv-month
 */
export class SolvarvMonth extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "month", "selected"];
  #key = "";
  #grid?: HTMLElement;
  #shown = NaN;
  #count = 0;
  #offset = 0;
  /** The day the keyboard is on. It is the one tab stop of the calendar. */
  #at = NaN;
  #chosen: DayNumber | null = null;
  #pointed: DayNumber | null = null;
  #refocus = false;
  #told = "";
  /** What is on its way in. */
  #coming: Animation[] = [];

  /** Today moves on at midnight, and the month with it. */
  override get follows() { return "day" as const; }

  /** The first day of the month shown. `month` is "2026-12"; without it, this month. */
  get first(): DayNumber {
    const set = parseDay(`${this.getAttribute("month") ?? ""}-01`);
    if (!Number.isNaN(set)) return set;
    const today = new Date(wallClock(Date.now(), this.timezone).day * DAY);
    return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1) / DAY;
  }

  get selected(): DayNumber | null {
    const day = parseDay(this.getAttribute("selected") ?? "");
    return Number.isNaN(day) ? null : day;
  }

  /** What is known of a day. */
  dayInfo(day: DayNumber): MonthDay {
    const noon = dayStart(day, this.timezone) + DAY / 2;
    const age = moonAt(noon).age;
    return { ...daylightOn(day, this.place), moon: { age, name: moonName(age) } };
  }

  /** Steps a number of months. */
  turn(months: number) {
    const at = new Date(this.first * DAY);
    this.setAttribute("month", isoDay(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + months, 1) / DAY).slice(0, -3));
  }

  protected template() {
    return `<style>
      :host { container-type: inline-size; line-height: 1.2; }
      .cal { --num: 1.5em; --sky: 3.2em; --sun: 1.3em; --moon: 1.5em; --row: calc(var(--num) + var(--sky) + var(--sun)); --gap: 10px; --way: 1; }
      .cal.rtl { --way: -1; }
      header { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; margin-bottom: 12px; }
      .title { display: grid; text-align: center; }
      h3 { grid-area: 1 / 1; margin: 0; font-size: 1.2em; font-weight: 600; letter-spacing: -0.01em; }
      header button { font: inherit; color: inherit; background: color-mix(in srgb, var(--_muted) 10%, transparent); border: 0; border-radius: 999px; width: 2.25em; height: 2.25em; padding: 0; display: grid; place-items: center; cursor: pointer; }
      header svg { width: 1em; height: 1em; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; transform: scaleX(var(--face)); }
      .prev { --face: var(--way); }
      .next { --face: calc(var(--way) * -1); }
      .week, .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); column-gap: 2px; }
      .week { padding: 0 3px; font-size: 0.75em; color: var(--_muted); text-align: center; }
      .week span { overflow: hidden; white-space: nowrap; }
      .week .s { display: none; }
      .stage { position: relative; overflow: clip; height: calc(var(--rows, 5) * (var(--row) + var(--gap)) - var(--gap) + 8px); }
      .grid { position: absolute; inset: 4px 3px auto; grid-auto-rows: var(--row); row-gap: var(--gap); }
      .day { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; min-width: 0; display: grid; grid-template: var(--num) var(--sky) var(--sun) / minmax(0, 1fr); text-align: center; cursor: pointer; border-radius: 8px; }
      .day:focus { outline: none; }
      .day:focus-visible { outline: 2px solid var(--_ink); outline-offset: 1px; }
      .top { display: flex; align-items: center; justify-content: center; gap: 0.3em; white-space: nowrap; }
      .n { font-weight: 600; font-size: 0.9em; line-height: 1.35; }
      .today .n { background: var(--pill); color: var(--on-pill); border-radius: 999px; min-width: 1.35em; padding: 0 0.4em; box-sizing: border-box; }
      .name { font-size: 0.68em; color: var(--_muted); }
      .sky { position: relative; overflow: hidden; border-radius: 3px; }
      .start .sky { border-start-start-radius: 10px; border-end-start-radius: 10px; }
      .end .sky { border-start-end-radius: 10px; border-end-end-radius: 10px; }
      .light { position: absolute; inset: 0; }
      .moon { position: absolute; left: calc(50% - var(--moon) / 2); top: calc(var(--sky) * 0.36 - var(--moon) / 2); width: var(--moon); height: var(--moon); overflow: visible; }
      .edge { fill: none; stroke: var(--t-shade); stroke-opacity: 0.3; stroke-width: 0.8; }
      .sun { align-self: center; font-size: 0.68em; color: var(--_muted); white-space: nowrap; }
      .ring { position: absolute; top: 0; inset-inline-start: 0; width: calc((100% - 12px) / 7); height: var(--row); pointer-events: none; transform: translate(calc(var(--x, 0) * var(--way) * (100% + 2px)), calc(var(--y, 0) * (100% + var(--gap)))); }
      .ring::after { content: ""; position: absolute; inset: -3px; border: 2px solid var(--_dusk); border-radius: 12px; }
      .info { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--_muted) 20%, transparent); display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; font-size: 0.875em; line-height: 1.45; color: var(--_muted); }
      .info span { min-height: 1.45em; }
      .phase, .times { text-align: end; }
      .info b { color: var(--_ink); font-weight: 600; }
      @container (min-width: 560px) { .sun { font-size: 0.74em; } }
      @container (min-width: 760px) { .cal { --sky: 4em; --moon: 1.8em; --num: 1.7em; --sun: 1.35em; } .sun, .name { font-size: 0.78em; } }
      @container (max-width: 520px) { .cal { --sun: 0px; --num: 1.55em; --gap: 8px; } .sun, .name { display: none; } .long, .times { grid-column: 1 / -1; } .times { text-align: start; } }
      @container (max-width: 340px) { .cal { --moon: 1.35em; } .week .l { display: none; } .week .s { display: inline; } .info span { grid-column: 1 / -1; text-align: start; } }
      @media (hover: hover) {
        header button:hover { background: color-mix(in srgb, var(--_muted) 20%, transparent); }
        .day:hover { transform: translateY(-3px); }
        .day:hover .sky { border-radius: 10px; }
        .day:hover .moon { transform: scale(1.14); }
      }
      .day:active { transform: none; }
      @media (prefers-reduced-motion: no-preference) {
        .day, .sky, .moon { transition: transform .18s ${EASE}, border-radius .18s ${EASE}; }
        header button { transition: background .15s; }
        .ring { transition: transform .42s ${EASE}; }
        .moves .stage { transition: height .42s ${EASE}; }
        .arrive .sky { background: var(--top); }
        .arrive .light { animation: rise .62s ${EASE} calc(var(--i) * 8ms) backwards; }
        @keyframes rise { from { transform: translateY(60%); } }
      }
    </style>
    <div class="cal">
      <header><button type="button" class="prev" part="button" aria-label="Month before">${chevron}</button><div class="title"><h3 part="title" aria-live="polite"></h3></div><button type="button" class="next" part="button" aria-label="Month after">${chevron}</button></header>
      <div class="week" aria-hidden="true"></div>
      <div class="stage"></div>
      <div class="info" part="info"><span class="when"></span><span class="phase"></span><span class="long"><bdi dir="ltr"></bdi></span><span class="times"><bdi dir="ltr"></bdi></span></div>
    </div>`;
  }

  protected override ready() {
    this.#el(".prev").addEventListener("click", () => this.turn(-1));
    this.#el(".next").addEventListener("click", () => this.turn(1));
    const stage = this.#el(".stage");
    const dayOf = (e: Event) => {
      const cell = (e.target as Element).closest<HTMLElement>("[data-day]");
      return cell && this.#grid?.contains(cell) ? Number(cell.dataset.day) : null;
    };
    stage.addEventListener("click", (e) => {
      const day = dayOf(e);
      if (day === null) return;
      this.setAttribute("selected", isoDay(day));
      this.dispatchEvent(new CustomEvent<MonthDay>("solvarv-select", { detail: this.dayInfo(day), bubbles: true, composed: true }));
    });
    stage.addEventListener("pointerover", (e) => {
      // Between two days the last one stays, so that the line does not flicker.
      const day = dayOf(e);
      if (day !== null) this.#point(day);
    });
    stage.addEventListener("pointerleave", () => this.#point(null));
    stage.addEventListener("focusin", (e) => {
      const day = dayOf(e);
      if (day !== null) this.#stop(day);
    });
    stage.addEventListener("focusout", () => queueMicrotask(() => this.#tell()));
    stage.addEventListener("keydown", (e) => this.#press(e));
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    unseen(this);
  }

  #el<T extends HTMLElement = HTMLElement>(name: string) { return this.root.querySelector<T>(name)!; }
  #cell(day: DayNumber) { return this.#grid?.querySelector<HTMLElement>(`[data-day="${day}"]`); }
  #has(day: DayNumber | null): day is DayNumber { return day !== null && day >= this.#shown && day < this.#shown + this.#count; }
  get #rtl() { return getComputedStyle(this).direction === "rtl"; }

  #press(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || !this.#has(this.#at)) return;
    const at = this.#at, column = (at - this.#shown + this.#offset) % 7, along = this.#rtl ? -1 : 1;
    const last = this.#shown + this.#count - 1;
    const steps: Record<string, () => number> = {
      ArrowLeft: () => at - along, ArrowRight: () => at + along, ArrowUp: () => at - 7, ArrowDown: () => at + 7,
      Home: () => Math.max(this.#shown, at - column), End: () => Math.min(last, at + 6 - column),
      PageUp: () => this.#sameDay(e.shiftKey ? -12 : -1), PageDown: () => this.#sameDay(e.shiftKey ? 12 : 1),
    };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    const day = step();
    if (this.#has(day)) {
      this.#stop(day);
      this.#cell(day)!.focus();
      return;
    }
    // The day is in another month. Its button is there after the next drawing, and gets the focus then.
    this.#at = day;
    this.#refocus = true;
    this.setAttribute("month", isoDay(day).slice(0, -3));
  }

  /** The day of the same number some months away, or the last one of a shorter month. It counts from the day
   *  the keyboard is on, which is already ahead of the picture when a key is held down. */
  #sameDay(by: number): DayNumber {
    const d = new Date(this.#at * DAY), y = d.getUTCFullYear(), m = d.getUTCMonth() + by;
    return Date.UTC(y, m, Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY;
  }

  /** Makes a day the tab stop. */
  #stop(day: DayNumber) {
    this.#cell(this.#at)?.setAttribute("tabindex", "-1");
    this.#at = day;
    this.#cell(day)?.setAttribute("tabindex", "0");
    this.#tell();
  }

  #point(day: DayNumber | null) {
    this.#pointed = day;
    this.#tell();
  }

  protected draw() {
    const first = this.first, locale = this.locale, place = this.place, rtl = this.#rtl;
    const today = wallClock(Date.now(), place.timeZone).day;
    const key = [first, locale, place.lat, place.lon, place.timeZone, today, rtl, Object.values(this.inks).join()].join("|");
    if (key !== this.#key) {
      this.#key = key;
      this.#told = "";
      this.#build(first, locale, place, today, rtl);
    }
    this.#mark(today);
  }

  #build(first: DayNumber, locale: string, place: Place, today: DayNumber, rtl: boolean) {
    const start = new Date(first * DAY);
    const count = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    const { start: weekStart, digits } = language(locale);
    const offset = (((first + 4 - weekStart) % 7) + 7) % 7;
    const t = tones(this.inks);
    const knots = LIGHTS.map((light) => css(t.sky(light)));

    const days = cellsOf(first, count, place).map((c, i) => {
      const day = first + i, column = (i + offset) % 7;
      const sun = c.daylight === 0 ? "no sun" : c.daylight >= 1439 ? "sun all day" : `${duration(c.daylight)} of sun`;
      const label = `${dateText(day * DAY, locale, { day: "numeric", month: "long", ...UTC })}: ${sun}, ${moonName(c.age).toLowerCase()}`;
      const times = c.sunrise !== null && c.sunset !== null ? `${clockTime(c.sunrise)}–${clockTime(c.sunset)}` : c.daylight ? "all day" : "dark";
      const { top, sky } = skyOf(c, t, knots);
      // By day the dark side of the moon takes on the colour of the sky. The more light, the softer its shadow.
      // The moon is drawn 0.64 of the way up from noon.
      const moon = { moon: "var(--t-moon)", sea: "var(--t-sea)", shade: css(blend(t.shade, t.night, 0.6 * glowAt(heightAt(c, 0.64)))) };
      const kind = `day${day === today ? " today" : ""}${column === 0 || i === 0 ? " start" : ""}${column === 6 || i === count - 1 ? " end" : ""}`;
      return `<button type="button" class="${kind}" part="day" data-day="${day}" tabindex="-1" aria-pressed="false"${day === today ? ` aria-current="date"` : ""} aria-label="${label}" style="--i:${i}${i ? "" : `;grid-column-start:${offset + 1}`}"><span class="top"><span class="n">${digits.format(i + 1)}</span>${c.turn ? `<span class="name">${c.turn}</span>` : ""}</span><span class="sky" style="--top:${top}"><span class="light" style="background:${sky}"></span><svg class="moon" viewBox="-10 -10 20 20" aria-hidden="true">${moonArt(c.age, 10, moon, place.lat < 0)}<circle class="edge" r="10"/></svg></span><span class="sun" dir="ltr">${times}</span></button>`;
    });

    const old = this.#grid, was = this.#shown, cal = this.#el(".cal"), title = this.#el("h3:not([aria-hidden])");
    const focused = !!old?.contains(this.root.activeElement);
    // Read where things are before anything changes, so that the browser lays the page out only once.
    const slides = old && first !== was && !still() && !document.hidden;
    const from = slides ? [old, title].map((e) => { const { opacity, transform } = getComputedStyle(e); return { opacity, transform }; }) : [];
    const far = Math.min(96, this.clientWidth * 0.16);

    cal.classList.toggle("rtl", rtl);
    const { ink, surface } = this.inks;
    const on = [ink, surface, t.deep].sort((a, b) => contrast(b, t.dusk) - contrast(a, t.dusk))[0]!;
    const reads = contrast(on, t.dusk) >= 4.5;
    cal.style.cssText = `${toneVars(t)};--rows:${Math.ceil((offset + count) / 7)};--pill:${reads ? css(t.dusk) : "var(--_ink)"};--on-pill:${reads ? css(on) : "var(--_surface)"}`;

    const name = (i: number, weekday: "short" | "narrow") => dateText((first - offset + i) * DAY, locale, { weekday, ...UTC });
    this.#el(".week").innerHTML = Array.from({ length: 7 }, (_, i) => `<span><span class="l">${name(i, "short")}</span><span class="s">${name(i, "narrow")}</span></span>`).join("");

    const grid = document.createElement("div");
    grid.className = "grid";
    grid.setAttribute("part", "grid");
    grid.innerHTML = `${days.join("")}`;
    this.#grid = grid;
    this.#shown = first;
    this.#count = count;
    this.#offset = offset;
    this.#refocus ||= focused;

    const before = title.cloneNode(true) as HTMLElement;
    title.textContent = dateText(first * DAY, locale, { month: "long", year: "numeric", ...UTC });
    this.#el(".stage").append(grid);
    if (!old) this.#arrive();
    else if (!slides) old.remove();
    else {
      cal.classList.add("moves");
      const way = (first > was ? 1 : -1) * (rtl ? -1 : 1);
      before.setAttribute("aria-hidden", "true");
      before.removeAttribute("aria-live");
      title.before(before);
      for (const a of this.#coming) a.cancel();
      this.#coming = [this.#slide(old, grid, way * far, from[0]!), this.#slide(before, title, way * 18, from[1]!)];
      // While a key is held down the old months would pile up. Two on their way out are enough.
      for (const e of [...this.root.querySelectorAll(".grid[inert]")].slice(0, -2)) e.remove();
      for (const e of [...this.root.querySelectorAll("h3[aria-hidden]")].slice(0, -2)) e.remove();
    }
  }

  /** One thing leaves and another comes in its place. What leaves does so from where it was at that moment,
   *  so a new click in the middle of it neither waits nor jumps. */
  #slide(old: HTMLElement, now: HTMLElement, by: number, from: Keyframe): Animation {
    const time = { duration: 350, easing: EASE };
    old.inert = true;
    old.animate([from, { opacity: 0, transform: `translateX(${-by}px)` }], { ...time, fill: "forwards" }).onfinish = () => old.remove();
    return now.animate([{ opacity: 0, transform: `translateX(${by}px)` }, { opacity: 1, transform: "none" }], time);
  }

  /** The first time it is on screen, the light rises in every tile. */
  #arrive() {
    const rise = () => {
      const grid = this.#grid!;
      grid.classList.add("arrive");
      setTimeout(() => grid.classList.remove("arrive"), 900);
    };
    const { top, bottom } = this.getBoundingClientRect();
    // On screen from the start it must not show for a frame first.
    if (bottom > 0 && top < innerHeight) rise();
    else seen(this, rise);
  }

  /** The selected day, the tab stop and the line of text. Nothing is built again for these. */
  #mark(today: DayNumber) {
    const selected = this.selected;
    if (selected !== this.#chosen && this.#has(selected)) this.#at = selected;
    this.#chosen = selected;
    if (!this.#has(this.#at)) this.#at = this.#has(selected) ? selected : this.#has(today) ? today : this.#shown;
    for (const cell of this.#grid!.querySelectorAll<HTMLElement>("[data-day]")) {
      const day = Number(cell.dataset.day);
      cell.setAttribute("aria-pressed", String(day === selected));
      cell.tabIndex = day === this.#at ? 0 : -1;
    }
    let ring = this.#grid!.querySelector<HTMLElement>(".ring");
    if (this.#has(selected)) {
      // It glides from day to day. A new one is simply there, where it belongs.
      if (!ring) {
        ring = document.createElement("div");
        ring.className = "ring";
        this.#grid!.append(ring);
      }
      const i = selected - this.#shown + this.#offset;
      ring.style.cssText = `--x:${i % 7};--y:${Math.floor(i / 7)}`;
    } else ring?.remove();
    if (this.#refocus) this.#cell(this.#at)?.focus({ preventScroll: true });
    this.#refocus = false;
    this.#tell();
  }

  /** Writes about the day that is pointed at, else the one the keyboard is on, else the selected one, else today. */
  #tell() {
    const focused = this.#grid?.contains(this.root.activeElement) ? this.#at : null;
    const day = [this.#pointed, focused, this.#chosen, wallClock(Date.now(), this.timezone).day, this.#shown].find((d) => this.#has(d ?? null));
    if (day === undefined || day === null) return;
    const told = `${day}|${this.#key}`;
    if (told === this.#told) return;
    this.#told = told;
    const d = this.dayInfo(day);
    const all = d.daylight >= 1439, none = d.daylight === 0;
    const since = (none || all) && Math.round(d.change) === 0 ? "" : `, ${change(d.change)} since the day before`;
    const times = [d.sunrise !== null && `sunrise <b>${clockTime(d.sunrise)}</b>`, d.sunset !== null && `sunset <b>${clockTime(d.sunset)}</b>`].filter(Boolean).join(", ");
    this.#el(".when").innerHTML = `<b>${dateText(day * DAY, this.locale, { weekday: "long", day: "numeric", month: "long", ...UTC })}</b>`;
    this.#el(".phase").textContent = d.moon.name;
    this.#el(".long bdi").innerHTML = `<b>${none ? "The sun stays down all day" : all ? "The sun stays up all day and night" : duration(d.daylight)}</b>${none || all ? "" : " of sun"}${since}`;
    this.#el(".times bdi").innerHTML = times && times[0]!.toUpperCase() + times.slice(1);
  }
}
