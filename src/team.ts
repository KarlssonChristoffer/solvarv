import { SolvarvElement, css, dateText, mix, write, type RGB } from "./element.js";
import type { Person } from "./earth.js";
import { EASE, Follow, play, seen, unseen, whileSeen } from "./glide.js";
import { moonAt } from "./luna.js";
import { moonArt, visitorPlace } from "./sky.js";
import { DAY, HORIZON, clockTime, dayStart, lightAt, parseDay, sunAltitude, wallClock } from "./sun.js";
import { toHex, toneVars, tones, type Tones } from "./tone.js";

export type Overlap = { from: number; to: number };

const MINUTE = 60_000;
const STEP = 5; // minutes in one step of the hours shared
const ROW = 28, GAP = 8, PITCH = ROW + GAP; // px
const FULL = 11, SLIM = 3.5; // half the height of a ribbon, in working hours and outside them

type Row = { name: HTMLElement; clock: HTMLElement; day: HTMLElement; ribbon: SVGElement; bead: SVGElement; light: number };
/** A stretch of a person's day, in minutes from the start, in or out of their working hours. */
type Stretch = { from: number; to: number; on: boolean };

const names = new Intl.ListFormat("en-GB");

/** One row per person, each a ribbon with the light of their own day, set on one clock: yours.
 *  The ribbon swells in their working hours, and a column of light marks when everybody has them.
 *
 * @tag solvarv-team
 */
export class SolvarvTeam extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "hours", "date"];

  #people: (Person & { zone: string })[] = [];
  #version = 0;
  #rows: Row[] = [];
  #drawn = "";
  #shared: Overlap[] = [];
  // The hours make room for the times in front of them, and another font is wider or narrower.
  #font = () => {
    if (this.#drawn) this.#hours();
  };
  #tones!: Tones;
  #start = 0;
  #zone = "";
  #width = 0;
  #cursor: number | null = null;
  /** Where the line is now, 0 to 1 through the day. It follows the moment asked for, with some weight. */
  #at = 0;
  #pointing = false;
  #follow = new Follow([0], ([at]) => this.#show(at!), 190);
  #home: (() => void) | null = null;
  #arrived = false;
  #off: (() => void) | undefined;
  #tick: ReturnType<typeof setInterval> | undefined;

  get people(): Person[] { return this.#people; }
  set people(all: Person[]) {
    this.#people = [...(all ?? [])]
      .filter((p) => p && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon))
      .map((p) => ({ ...p, zone: zoneOf(p) }));
    this.#version++;
    this.refresh();
  }

  /** The clock the hours are drawn in: `timezone`, or the visitor's own. */
  get zone(): string { return this.hasAttribute("timezone") ? this.timezone : visitorPlace().timeZone; }

  /** Working hours, such as "9-17". */
  get hours(): [number, number] {
    const m = /^\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*$/.exec(this.getAttribute("hours") ?? "");
    const [from, to] = m ? [Number(m[1]), Number(m[2])] : [9, 17];
    return from <= 24 && to <= 24 ? [from, to] : [9, 17];
  }

  /** The first moment of the day shown, in ms. */
  get start(): number {
    const day = parseDay(this.getAttribute("date") ?? "");
    return dayStart(Number.isNaN(day) ? wallClock(Date.now(), this.zone).day : day, this.zone);
  }

  /** When everybody is in their working hours that day, as stretches of ms. */
  get overlap(): Overlap[] {
    const start = this.start;
    const found: Overlap[] = [];
    if (!this.#people.length) return found;
    for (let m = 0; m < 1440; m += STEP) {
      const at = start + m * MINUTE;
      if (!this.#people.every((p) => this.#working(p, at))) continue;
      const last = found.at(-1);
      if (last && last.to === at) last.to = at + STEP * MINUTE;
      else found.push({ from: at, to: at + STEP * MINUTE });
    }
    return found;
  }

  /** Moves the line to a moment. Null takes it back to now. */
  point(ms: number | null) {
    this.#cursor = ms !== null && Number.isFinite(ms) ? ms : null;
    // Only the line moves, so nothing is drawn again for it.
    if (this.#drawn && this.isConnected) this.#aim();
    else this.refresh();
  }

  #working(p: { zone: string }, at: number): boolean {
    const [from, to] = this.hours;
    const minute = wallClock(at, p.zone).minute;
    return from < to ? minute >= from * 60 && minute < to * 60 : minute >= from * 60 || minute < to * 60;
  }

  protected template() {
    return `<style>
      :host { container-type: inline-size; font-size: 14px; line-height: 1.3; }
      .grid { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; column-gap: 14px; row-gap: ${GAP}px; grid-template-rows: 20px; grid-auto-rows: ${ROW}px; align-items: center; position: relative; }
      .hours { grid-column: 2; grid-row: 1; position: relative; height: 20px; line-height: 20px; color: var(--_muted); font-size: 0.8em; white-space: nowrap; }
      .hours > * { position: absolute; left: 0; }
      .hours span { transform: translateX(-50%); }
      .hours span:first-child { transform: none; } .hours span.last { transform: translateX(-100%); }
      .hours b { padding: 0 8px; border-radius: 99px; background: var(--t-glow); color: var(--t-deep); font-weight: 600; }
      .name { grid-column: 1; display: flex; align-items: center; font-weight: 600; min-width: 0; max-width: 11em; }
      .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .name i { flex: none; width: 6px; height: 6px; margin-inline-start: 7px; border-radius: 50%; background: var(--_dusk); opacity: 0; transform: scale(0); }
      .name[data-works] i { opacity: 1; transform: none; }
      .pointing .name:not([data-works]) { color: var(--_muted); font-weight: 450; }
      .time { grid-column: 3; display: flex; align-items: baseline; justify-content: end; gap: 0.35em; color: var(--_muted); }
      .time b { color: var(--_ink); font-weight: 600; }
      /* The widest day name holds the room, so that the rows keep their width while the line moves. */
      .time small::after { content: attr(data-room); display: block; height: 0; visibility: hidden; overflow: hidden; }
      .bands { grid-column: 2; grid-row: 2 / span var(--rows, 1); align-self: stretch; position: relative; touch-action: pan-y; cursor: ew-resize; outline-offset: 6px; border-radius: 10px; }
      .bands > * { position: absolute; pointer-events: none; }
      .bands:focus-visible { outline: 2px solid var(--_ink); }
      .ribbon { left: 0; width: 100%; height: ${ROW}px; overflow: visible; }
      .hour { top: -2px; bottom: -2px; width: 1px; background: var(--_muted); opacity: 0.18; }
      .share { top: -${GAP}px; bottom: -6px; border-radius: 10px; }
      .line { top: -4px; bottom: -4px; left: -1px; width: 2px; }
      .line::before { content: ""; position: absolute; inset: 0; border-radius: 1px; background: var(--_ink); }
      .now::before { opacity: 0.3; }
      .pick { opacity: 0; } .pick.on { opacity: 1; }
      .head { position: absolute; left: -2px; top: -3px; width: 6px; height: 6px; border-radius: 50%; background: var(--_ink); }
      .head::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: inherit; opacity: 0; }
      .bead { position: absolute; left: -10px; width: 22px; height: 22px; overflow: visible; }
      .bead .ring { fill: var(--_surface); }
      .bead .moon, .bead[data-day] .sun { opacity: 1; transform: none; }
      .bead .sun, .bead[data-day] .moon { opacity: 0; transform: scale(0.4); }
      .both { display: grid; color: var(--_muted); margin: 10px 0 0; }
      .both > *, .both::after { grid-area: 1 / 1; }
      .both::after { content: attr(data-room); visibility: hidden; }
      .both b { color: var(--_ink); font-weight: 600; white-space: nowrap; }
      .then, .both.pointing .rest { opacity: 0; } .both.pointing .then { opacity: 1; }
      @container (max-width: 400px) {
        .grid { column-gap: 10px; }
        .time { flex-direction: column; align-items: end; gap: 1px; line-height: 1; } .time small { font-size: 0.72em; } .time small:empty { display: none; }
      }
      @container (max-width: 359px) { .name { max-width: 5.5em; } .name i { margin-inline-start: 5px; } }
      @media (prefers-reduced-motion: no-preference) {
        .name { transition: color 0.2s; }
        .name i { transition: opacity 0.25s, transform 0.4s ${EASE}; }
        .pick { transition: opacity 0.2s; }
        /* One sentence leaves before the other comes, as they stand in the same place. */
        .then, .both.pointing .rest { transition: opacity 0.07s; }
        .rest, .both.pointing .then { transition: opacity 0.16s 0.07s; }
        .bead g { transition: opacity 0.2s, transform 0.4s ${EASE}; }
        .arrive .ribbon { animation: grow 0.46s ${EASE} backwards; animation-delay: calc(var(--i) * var(--lag)); }
        .arrive .share, .arrive .hours b { animation: show 0.35s 0.52s ease-out backwards; }
        .arrive .pick { animation: show 0.3s 0.4s ease-out backwards; }
        .grid[data-on]:not(.pointing) .head::after { animation: pulse 5s ease-out infinite; }
      }
      @keyframes grow { from { clip-path: inset(0 100% 0 0 round 14px); } to { clip-path: inset(0 0 0 0 round 14px); } }
      @keyframes show { from { opacity: 0; } }
      @keyframes pulse { from { opacity: 0.5; transform: none; } 60%, to { opacity: 0; transform: scale(3.2); } }
    </style>
    <div class="grid" part="grid"><div class="hours" aria-hidden="true"></div><div class="bands" tabindex="0" role="slider" aria-label="Time of day, in your clock" aria-valuemin="0" aria-valuemax="1440"><i class="line now"></i><i class="line pick"><i class="head"></i></i></div></div>
    <p class="both" part="overlap" aria-live="polite"><span class="rest"></span><span class="then" aria-hidden="true"></span></p>`;
  }

  protected override ready() {
    this.adopt("people");
    const bands = this.#el(".bands");
    const at = (e: PointerEvent) => {
      const box = bands.getBoundingClientRect();
      return this.#settle(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
    };
    bands.addEventListener("pointermove", (e) => this.point(at(e)));
    bands.addEventListener("pointerdown", (e) => {
      bands.setPointerCapture(e.pointerId);
      this.point(at(e));
    });
    bands.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && this.point(null));
    // The finger was scrolling the page, or has gone somewhere else.
    bands.addEventListener("pointercancel", () => this.point(null));
    bands.addEventListener("blur", () => this.point(null));
    bands.addEventListener("keydown", (e) => {
      const step = (e.shiftKey ? 60 : 15) * MINUTE;
      const start = this.start, today = Date.now();
      const now = this.#cursor ?? (today < start || today > start + DAY ? start + DAY / 2 : Math.round(today / (15 * MINUTE)) * 15 * MINUTE);
      const go = { ArrowRight: now + step, ArrowLeft: now - step, Home: start, End: start + DAY - 15 * MINUTE }[e.key];
      if (e.key === "Escape") this.point(null);
      else if (go !== undefined) this.point(Math.min(start + DAY, Math.max(start, go)));
      else return;
      e.preventDefault();
    });
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#off = whileSeen(this.#el(".grid"));
    this.#tick = setInterval(() => this.refresh(), 30_000);
    document.fonts?.addEventListener("loadingdone", this.#font);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    document.fonts?.removeEventListener("loadingdone", this.#font);
    this.#off?.();
    this.#home?.();
    this.#home = null;
    this.#follow.stop();
    unseen(this);
    super.disconnectedCallback();
  }

  #el(selector: string): HTMLElement { return this.root.querySelector<HTMLElement>(selector)!; }

  /** The moment pointed at, in whole steps. Just outside a stretch everybody shares, it falls into it. */
  #settle(at: number): number {
    const ms = this.#start + Math.round((at * 1440) / STEP) * STEP * MINUTE;
    const near = (7 / Math.max(1, this.#width)) * DAY;
    for (const { from, to } of this.#shared) {
      if (ms < from && from - ms < near) return from;
      if (ms >= to && ms - to < near) return to - STEP * MINUTE;
    }
    return ms;
  }

  protected draw() {
    const people = this.#people;
    const width = this.#el(".bands").clientWidth;
    const start = this.start, zone = this.zone;
    const key = [this.#version, start, zone, this.hours, width, Object.values(this.inks).join(), this.locale].join("|");
    if (key !== this.#drawn) {
      this.#drawn = key;
      this.#start = start;
      this.#zone = zone;
      this.#tones = tones(this.inks);
      this.#shared = this.overlap;
      this.#build();
      // New day names can make the column of times wider, and the rows narrower with it.
      this.#width = this.#el(".bands").clientWidth;
      this.#drawn = key.replace(`|${width}|`, `|${this.#width}|`);
      this.#ribbons();
      this.#hours();
      this.#words();
      if (people.length && !this.#arrived) this.#arrive();
    }
    this.#aim();
  }

  /** The rows: names and times, a ribbon, and a bead on the line. Made again only for other people. */
  #build() {
    const grid = this.#el(".grid"), bands = this.#el(".bands"), pick = this.#el(".pick");
    const people = this.#people, t = this.#tones;
    grid.style.cssText = `--rows:${Math.max(1, people.length)};--lag:${Math.min(40, 200 / people.length)}ms;${toneVars(t)}`;
    bands.inert = !people.length;
    const old = this.#rows;
    if (old.length !== people.length || old.some((r, i) => r.name.textContent !== people[i]!.name)) {
      grid.querySelectorAll(".name, .time, .ribbon, .bead").forEach((el) => el.remove());
      this.#rows = people.map((p, i) => {
        const add = (cls: string, html: string) => {
          const el = Object.assign(document.createElement("span"), { className: cls, innerHTML: html });
          el.setAttribute("part", cls);
          el.style.gridRow = String(i + 2);
          grid.append(el);
          return el;
        };
        const svg = (cls: string, top: number, into: Element) => {
          const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          el.setAttribute("class", cls);
          el.setAttribute("aria-hidden", "true");
          el.style.cssText = `top:${top}px;--i:${i}`;
          into.append(el);
          return el;
        };
        const name = add("name", "<span></span><i></i>");
        name.firstElementChild!.textContent = p.name;
        name.title = p.name;
        const time = add("time", "<b></b><small></small>");
        const ribbon = svg("ribbon", i * PITCH, bands);
        // The line starts a little over the rows.
        const bead = svg("bead", i * PITCH + ROW / 2 - 11 + 4, pick);
        bead.setAttribute("viewBox", "-11 -11 22 22");
        return { name, clock: time.children[0] as HTMLElement, day: time.children[1] as HTMLElement, ribbon, bead, light: -1 };
      });
      bands.append(this.#el(".now"), pick);
    }
    const age = moonAt(this.#start + DAY / 2).age;
    const [moon, sea, shade] = [t.moon, t.sea, t.shade].map(toHex) as [string, string, string];
    this.#rows.forEach((row, i) => {
      row.light = -1;
      row.bead.innerHTML = `<circle class="ring" r="11"/><circle class="back" r="9"/><g class="sun"><circle r="6.5" fill="${toHex(t.dusk)}"/><circle r="4.5" fill="${toHex(t.sun)}"/></g><g class="moon">${moonArt(age, 5.5, { moon, sea, shade }, people[i]!.lat < 0)}</g>`;
    });
    // Their day can be another than yours at one end of your day or at the other.
    const other = people.flatMap((p) => [0, DAY - 1].map((d) => this.#weekday(p, this.#start + d)));
    const room = other.sort((a, b) => b.length - a.length)[0] ?? "";
    for (const row of this.#rows) row.day.dataset.room = room;
  }

  /** The name of a person's day, when it is not the day it is for you. */
  #weekday(p: { zone: string }, at: number): string {
    const { day } = wallClock(at, p.zone);
    return day === wallClock(at, this.#zone).day ? "" : dateText(day * DAY, this.locale, { weekday: "short", timeZone: "UTC" });
  }

  /** The day as stretches in and out of working hours, to the minute. */
  #stretches(p: { zone: string }): Stretch[] {
    const on = (m: number) => this.#working(p, this.#start + m * MINUTE);
    const all: Stretch[] = [{ from: 0, to: 1440, on: on(0) }];
    for (let m = STEP; m <= 1440; m += STEP) {
      const last = all.at(-1)!;
      if (m === 1440 || on(m) === last.on) continue;
      let edge = m;
      while (on(edge - 1) !== last.on) edge--;
      last.to = edge;
      all.push({ from: edge, to: 1440, on: !last.on });
    }
    return all;
  }

  /** Each person's sky as a ribbon, high and bright in their working hours, slim and dim outside them. */
  #ribbons() {
    const t = this.#tones, w = this.#width, start = this.#start;
    const px = (m: number) => (m / 1440) * w;
    this.#rows.forEach(({ ribbon }, i) => {
      const p = this.#people[i]!;
      const all = this.#stretches(p);
      // Half the width of the shoulder at the start of each stretch after the first.
      const soft = all.map((s, k) => (k ? Math.min(8, px(s.to - s.from) / 2, px(s.from - all[k - 1]!.from) / 2) : 0));
      ribbon.innerHTML = `<defs><linearGradient id="r${i}" gradientUnits="userSpaceOnUse" x1="0" x2="${w}" y1="0" y2="0">${this.#stops(p, all, soft, w)}</linearGradient></defs><path d="${outline(all, soft, w)}" fill="url(#r${i})" stroke="${css(this.inks.muted, 0.28)}"/>`;
    });

    const bands = this.#el(".bands");
    bands.querySelectorAll(".share, .hour").forEach((el) => el.remove());
    const back = [6, 12, 18].map((h) => `<i class="hour" style="left:${(h / 24) * 100}%"></i>`).join("")
      + this.#shared.map((o) => `<i class="share" style="left:${((o.from - start) / DAY) * 100}%;width:${((o.to - o.from) / DAY) * 100}%;background:linear-gradient(${css(t.glow, t.dark ? 0.5 : 0.8)}, ${css(t.glow, t.dark ? 0.2 : 0.4)})"></i>`).join("");
    write(bands, back, "afterbegin");
  }

  /** On a dark page the deepest night is all but the page itself, so the ribbons stop a little short of it. */
  #sky(light: number): RGB { return this.#tones.sky(Math.max(this.#tones.dark ? 0.13 : 0, light)); }

  #stops(p: Person, all: Stretch[], soft: number[], w: number): string {
    const t = this.#tones;
    const at = new Set(Array.from({ length: 145 }, (_, k) => k * 10));
    all.forEach((s, k) => k && [-1, 0, 1].forEach((d) => at.add(s.from + (d * soft[k]! * 1440) / w)));
    return [...at].sort((a, b) => a - b).map((m) => {
      // How much it is in working hours: a half on the edge itself.
      let k = all.length - 1;
      while (k && all[k]!.from > m) k--;
      let on = all[k]!.on ? 1 : 0;
      for (const e of [k, k + 1]) {
        const edge = all[e], reach = ((soft[e] ?? 0) * 1440) / w;
        if (!e || !edge || Math.abs(m - edge.from) >= reach) continue;
        const through = (m - edge.from + reach) / (2 * reach);
        on = edge.on ? through : 1 - through;
      }
      const sky = this.#sky(lightAt(sunAltitude(this.#start + m * MINUTE, p.lat, p.lon)));
      // Straight toward the page, not round the colour wheel: a dim day must not look like a dusk.
      const colour = mix(sky, this.inks.surface, (1 - on) * (t.dark ? 0.46 : 0.5));
      return `<stop offset="${+(m / 1440).toFixed(4)}" stop-color="${toHex(colour)}"/>`;
    }).join("");
  }

  /** The hours along the top, in your clock, and the times everybody shares in front of them. */
  #hours() {
    const hours = this.#el(".hours"), w = this.#width;
    write(hours, [0, 6, 12, 18, 24].map((h) => `<span${h === 24 ? ' class="last"' : ""} style="left:${(h / 24) * 100}%">${String(h).padStart(2, "0")}</span>`).join("")
      + this.#shared.map((o) => `<b>${this.#range(o)}</b>`).join(""));
    const marks = [...hours.querySelectorAll("span")].map((el) => ({ el, box: el.getBoundingClientRect() }));
    const left = hours.getBoundingClientRect().left;
    const placed: [number, number][] = [];
    // The longest first. One that would touch another goes: the words below have them all.
    const pills = [...hours.querySelectorAll("b")].map((pill, i) => ({ pill, o: this.#shared[i]!, wide: pill.offsetWidth }));
    for (const { pill, o, wide } of pills.sort((a, b) => b.o.to - b.o.from - (a.o.to - a.o.from))) {
      const x = Math.max(0, Math.min(w - wide, (((o.from + o.to) / 2 - this.#start) / DAY) * w - wide / 2));
      if (placed.some(([from, to]) => x < to + 4 && x + wide > from - 4)) {
        pill.remove();
        continue;
      }
      placed.push([x, x + wide]);
      pill.style.left = `${x}px`;
      for (const { el, box } of marks) if (box.right - left > x - 5 && box.left - left < x + wide + 5) el.style.visibility = "hidden";
    }
  }

  #range(o: Overlap): string {
    if (o.to - o.from === DAY) return "all day";
    const to = o.to === this.#start + DAY ? "24:00" : clockTime(wallClock(o.to, this.#zone).minute);
    return `${clockTime(wallClock(o.from, this.#zone).minute)}–${to}`;
  }

  /** The words below when nothing is pointed at. */
  #words() {
    const people = this.#people, both = this.#shared;
    const rest = this.#el(".rest");
    const html = both.map((o) => `<b>${this.#range(o)}</b>`).join(", ");
    if (people.length === 1) {
      rest.innerHTML = html ? `<span></span> works ${html}, your time.` : "";
      if (html) rest.firstElementChild!.textContent = people[0]!.name;
    } else rest.innerHTML = !people.length ? "" : html ? `Everybody works ${html}, your time.` : "There is no hour when everybody works.";
    // The longest it can say keeps its room, so that the page below never jumps.
    const half = people.length >> 1;
    this.#el(".both").dataset.room = people.length ? `00:00 ${whoWorks(people.slice(half), people.slice(0, half))}` : "";
  }

  /** Once, when it is first seen: the ribbons grow row by row, then the shared hours light up. */
  #arrive() {
    this.#arrived = true;
    const grid = this.#el(".grid");
    const go = () => {
      grid.classList.add("arrive");
      setTimeout(() => grid.classList.remove("arrive"), 950);
    };
    const box = this.getBoundingClientRect();
    if (box.bottom > 0 && box.top < innerHeight) go();
    else seen(this, go);
  }

  /** Sends the line to the moment asked for, or back to now. */
  #aim() {
    const start = this.#start, people = this.#people, now = Date.now();
    const moment = this.#cursor ?? now;
    const at = (moment - start) / DAY, today = (now - start) / DAY;
    const pointing = this.#cursor !== null, was = this.#pointing;
    this.#pointing = pointing;
    for (const s of [".grid", ".both"]) this.#el(s).classList.toggle("pointing", pointing);
    const nowLine = this.#el(".now"), pick = this.#el(".pick");
    nowLine.hidden = !people.length || today < 0 || today > 1;
    nowLine.style.transform = `translateX(${Math.round(today * this.#width)}px)`;
    const inside = people.length > 0 && at >= 0 && at <= 1, before = pick.classList.contains("on");
    pick.classList.toggle("on", inside);

    if (!inside || !before) {
      this.#stay();
      this.#follow.set([at]);
    } else if (pointing) {
      if (this.#home) {
        this.#stay();
        this.#follow.set([this.#at]);
      }
      this.#follow.to([at]);
    } else if (was) {
      const from = this.#at;
      this.#follow.stop();
      let done = false;
      const stop = play(520, (t) => this.#show(from + (at - from) * t), () => {
        done = true;
        this.#home = null;
        this.#follow.set([at]);
      });
      if (!done) this.#home = stop;
    } else if (!this.#home) this.#follow.set([at]);

    const on = people.filter((p) => this.#working(p, moment)), off = people.filter((p) => !on.includes(p));
    const clock = (zone: string) => clockTime(Math.floor(wallClock(moment, zone).minute));
    if (pointing) {
      const then = this.#el(".then");
      then.innerHTML = `<b>${clock(this.#zone)}</b> <span></span>`;
      then.lastElementChild!.textContent = whoWorks(on, off);
    }
    const bands = this.#el(".bands");
    bands.setAttribute("aria-valuenow", String(Math.min(1440, Math.max(0, Math.round(at * 1440)))));
    bands.setAttribute("aria-valuetext", `${clock(this.#zone)}: ${people.map((p) => `${p.name} ${clock(p.zone)}${on.includes(p) ? ", working" : ""}`).join("; ")}`);
  }

  #stay() {
    this.#home?.();
    this.#home = null;
  }

  /** The line at a place in the day, and what each person's clock and sky say there. */
  #show(at: number) {
    this.#at = at;
    const ms = Math.round(this.#start + at * DAY);
    const pick = this.#el(".pick");
    if (pick.classList.contains("on")) {
      const x = at * this.#width;
      pick.style.transform = `translateX(${(this.#follow.moving || this.#home ? x : Math.round(x)).toFixed(2)}px)`;
    }
    this.#rows.forEach((row, i) => {
      const p = this.#people[i]!;
      const time = clockTime(Math.floor(wallClock(ms, p.zone).minute)), day = this.#weekday(p, ms);
      if (row.clock.textContent !== time) row.clock.textContent = time;
      if (row.day.textContent !== day) row.day.textContent = day;
      row.name.toggleAttribute("data-works", this.#working(p, ms));
      const altitude = sunAltitude(ms, p.lat, p.lon);
      row.bead.toggleAttribute("data-day", altitude > HORIZON);
      const light = Math.round(lightAt(altitude) * 32) / 32;
      if (light === row.light) return;
      row.light = light;
      row.bead.children[1]!.setAttribute("fill", toHex(this.#sky(light)));
    });
  }
}

/** "Elsa, Ines and Tom work. Priya is off." In a large team only how many: the rows have the names. */
function whoWorks(on: Person[], off: Person[]): string {
  const all = on.length + off.length;
  if (all > 1 && !off.length) return "Everybody works.";
  if (all > 1 && !on.length) return "Nobody works.";
  if (all > 6) return `${on.length} of ${all} work.`;
  const list = (some: Person[]) => names.format(some.map((p) => p.name));
  return [on.length && `${list(on)} ${on.length > 1 ? "work" : "works"}.`, off.length && `${list(off)} ${off.length > 1 ? "are" : "is"} off.`].filter(Boolean).join(" ");
}

/** The edge of a ribbon: along the top from the left, round the end, and back along the bottom. */
function outline(all: Stretch[], soft: number[], w: number): string {
  const f = (n: number) => +n.toFixed(2);
  const mid = ROW / 2, high = (s: Stretch) => (s.on ? FULL : SLIM);
  const a = high(all[0]!), b = high(all.at(-1)!);
  // An end is a half circle, or less when its stretch is too short for one.
  const room = (k: number) => Math.max(0.1, ((all[k]!.to - all[k]!.from) / 1440) * w - (k ? soft[k]! : soft[1] ?? 0));
  const ra = Math.min(a, room(0)), rb = Math.min(b, room(all.length - 1));
  const edges = all.slice(1).map((s, k) => ({ x: (s.from / 1440) * w, r: soft[k + 1]!, from: high(all[k]!), to: high(s) }));
  const top = edges.map((e) => `L${f(e.x - e.r)} ${f(mid - e.from)}C${f(e.x)} ${f(mid - e.from)} ${f(e.x)} ${f(mid - e.to)} ${f(e.x + e.r)} ${f(mid - e.to)}`).join("");
  const under = edges.reverse().map((e) => `L${f(e.x + e.r)} ${f(mid + e.to)}C${f(e.x)} ${f(mid + e.to)} ${f(e.x)} ${f(mid + e.from)} ${f(e.x - e.r)} ${f(mid + e.from)}`).join("");
  return `M${f(ra)} ${f(mid - a)}${top}L${f(w - rb)} ${f(mid - b)}A${f(rb)} ${b} 0 0 1 ${f(w - rb)} ${f(mid + b)}${under}L${f(ra)} ${f(mid + a)}A${f(ra)} ${a} 0 0 1 ${f(ra)} ${f(mid - a)}Z`;
}

/** A person's time zone. Without a good one, the hour of their longitude. */
export function zoneOf(p: Person): string {
  if (p.timezone) {
    try {
      wallClock(0, p.timezone);
      return p.timezone;
    } catch { /* falls through */ }
  }
  // 350 east is 10 west: there are only zones for half a turn each way.
  const hours = Math.round((((((p.lon + 180) % 360) + 360) % 360) - 180) / 15);
  return hours ? `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}` : "UTC";
}
