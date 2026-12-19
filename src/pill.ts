// What the small weather components share: a line the size of the text with a small sky in front
// of it, the weather it is about, and the way new words come in.
import { SolvarvElement, css, mix, still, write, type Inks, type RGB } from "./element.js";
import { EASE } from "./glide.js";
import { Feed, type Weather } from "./live.js";
import { moonArt, skyEnds } from "./sky.js";
import { clockTime, lightAt, wallClock } from "./sun.js";
import { toneVars, tones, type Tones } from "./tone.js";

/** What a pill shows: its words, the picture as the inside of an SVG of 54 by 38, what it tells in
 *  its event, or null when it does not know, and CSS variables for what moves. */
export type Line<D> = { text: string; art: string; detail: D | null; vars?: Record<string, string> };

/** Why there is no weather: it is on its way, the source did not answer, or none was asked for. */
export type Missing = "wait" | "lost" | "none";

const n = (v: number) => +v.toFixed(2);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const grey = (c: RGB): RGB => { const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return [y, y, y]; };

const CLOUDS = [[15, 10.5, 9, 5], [39, 11, 9.5, 5.2], [27, 13.5, 12, 4.6], [4, 13, 11, 4.2], [50, 14, 10, 4], [31, 21, 14, 3.4], [10, 20, 12, 3.6], [47, 19.5, 9, 3.2]] as const;
const STARS = [[7, 8, 0.6], [24, 12, 0.75], [40, 9, 0.6], [18, 5, 0.5], [35, 18, 0.55], [13, 17, 0.45], [31, 6, 0.45], [46, 15, 0.4], [28, 22, 0.4], [9, 24, 0.4]] as const;
export const HILL = "M-9 33C4 29 13 28.4 24 31.4S44 34.6 63 30V40H-9Z";

/** The colour of the ground in front of a sky. */
export const hill = (t: Tones, inks: Inks) => mix(t.deep, t.dark ? inks.surface : inks.ink, 0.5);

/** Only the sky, from straight up to the horizon. Under clouds it loses its colour, and by day some of its light. */
export function backdrop(t: Tones, altitude: number, cloud = 0): string {
  const [top, low] = skyEnds(altitude), light = lightAt(altitude);
  const dull = (c: RGB) => css(mix(mix(c, grey(c), cloud * 0.7), t.violet, cloud * light * 0.22));
  return `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${dull(t.sky(top))}"/><stop offset="1" stop-color="${dull(t.sky(low))}"/></linearGradient></defs><rect width="54" height="38" fill="url(#sky)"/>`;
}

/** A sky of the size of the text, as the inside of an SVG of 54 by 38: the sun as high as it stands
 *  or the moon as it is lit, stars when it is dark, and as much cloud, rain and snow as there is. */
export function skyArt(t: Tones, inks: Inks, o: {
  altitude: number; cloud?: number; rain?: number; snowfall?: number; snow?: number;
  /** How far the moon is through its round, when it is up. */
  moon?: number | null;
  /** How many of the stars there are, 0 to 1. */
  stars?: number;
  south?: boolean;
  /** Where across the picture the sun stands. Default 36, a bit to the right. */
  x?: number;
}): string {
  const cloud = clamp(o.cloud ?? 0), light = lightAt(o.altitude);
  const low = skyEnds(o.altitude)[1];
  const y = n(30 - Math.sqrt(clamp(o.altitude / 60)) * 21);
  const through = n(1 - cloud * 0.75);
  let out = `${backdrop(t, o.altitude, cloud)}<defs><radialGradient id="glow"><stop stop-color="${css(t.glow, 0.85)}"/><stop offset="1" stop-color="${css(t.glow, 0)}"/></radialGradient></defs>`;
  const dark = clamp((-o.altitude - 3) / 6) * (1 - cloud) * (o.stars ?? 1);
  if (dark > 0.05) out += `<g fill="${css(t.star)}" opacity="${n(dark)}">${STARS.slice(0, Math.ceil(STARS.length * (o.stars ?? 1))).map(([x, sy, r]) => `<circle cx="${x}" cy="${sy}" r="${r}"/>`).join("")}</g>`;
  const shown = cloud < 0.08 ? 0 : Math.max(1, Math.round(cloud * CLOUDS.length));
  // White in the day, with the sky's own colour in them at the ends of it, and grey when they cover it all.
  const lit = mix(mix(t.sun, t.sky(low), 0.3), grey(t.sky(0.6)), cloud * 0.45);
  const fill = css(mix(mix(t.deep, t.violet, 0.45), lit, light));
  const clouds = !shown ? "" : `<g fill="${fill}">${CLOUDS.slice(0, shown).map(([x, cy, w, h], i) => `<ellipse cx="${x}" cy="${cy}" rx="${w}" ry="${h}" opacity="${i < 5 ? 0.88 : 0.7}"/>`).join("")}</g>`;
  // With half the sky or less covered, the sun or the moon stands free of the clouds. Else it is behind them.
  let disc = "";
  if (o.altitude > -4) disc = `<g opacity="${through}"><circle cx="${o.x ?? 36}" cy="${y}" r="12" fill="url(#glow)"/><circle cx="${o.x ?? 36}" cy="${y}" r="4.3" fill="${css(t.sun)}"/></g>`;
  else if (typeof o.moon === "number") disc = `<g transform="translate(36 13)" opacity="${through}">${moonArt(o.moon, 5.4, { moon: css(t.moon), sea: css(t.sea), shade: css(t.shade) }, o.south, false)}</g>`;
  out += cloud <= 0.5 ? clouds + disc : disc + clouds;
  if ((o.snowfall ?? 0) > 0.05) out += `<g fill="${css(t.sun)}">${[[8, 22], [17, 27], [25, 20.5], [33, 26], [41, 21.5], [48, 27], [13, 31.5], [37, 31]].map(([x, sy]) => `<circle cx="${x}" cy="${sy}" r="1"/>`).join("")}</g>`;
  else if ((o.rain ?? 0) > 0.05) out += `<g stroke="${css(mix(t.night, t.sun, 0.55))}" stroke-width="1.1" stroke-linecap="round">${[9, 18, 27, 36, 45].map((x, i) => `<path d="M${x} ${19 + (i % 2) * 2.5}l-2.2 6"/>`).join("")}</g>`;
  return `${out}<path d="${HILL}" fill="${css((o.snow ?? 0) > 0.01 ? mix(t.moon, t.sky(low), 0.2 + (1 - light) * 0.45) : hill(t, inks))}"/>`;
}

const pills = new Set<{ tick(): void }>();
let clock: ReturnType<typeof setInterval> | undefined;
let watcher: IntersectionObserver | undefined;
/** One watch for all pills, of which are on screen. */
const watch = () => (watcher ??= new IntersectionObserver((all) => {
  for (const e of all) (e.target as unknown as { shown(is: boolean): void }).shown(e.isIntersecting);
}));

/** What the pills have in common: a line the size of the text with a small picture in front of it.
 *
 * @attr {string} time - The moment it is about. Default now.
 * @csspart chip - The whole pill.
 * @csspart sky - The small picture.
 */
export abstract class SolvarvPill<D> extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "time"];
  #seen = false;
  #late = false;
  #text = "";
  #art = "";
  #told = "";

  /** The name of the event that tells what it shows. */
  protected abstract readonly tells: string;
  /** What to show. */
  protected abstract say(t: Tones): Line<D>;
  /** More CSS for the picture. */
  protected readonly look: string = "";

  get moment(): number {
    const at = this.stamp();
    return Number.isFinite(at) ? at : Date.now();
  }

  /** "at 15:12", or "tomorrow at 08:40" when that is another day than the moment. With `about`, to the ten minutes. */
  protected at(ms: number, about = false): string {
    const then = wallClock(ms, this.timezone), now = wallClock(this.moment, this.timezone);
    const minute = about ? Math.round(then.minute / 10) * 10 : then.minute;
    return `${then.day > now.day ? "tomorrow " : ""}${about ? "around" : "at"} ${clockTime(minute)}`;
  }

  protected template() {
    return `<style>
      :host { display: inline-block; max-width: 100%; font-variant-numeric: inherit; color: inherit; }
      .chip { display: inline-flex; position: relative; box-sizing: border-box; max-width: 100%; min-height: 1.9em; padding: 0.3em 0.75em 0.3em 3.1em; border-radius: 1.1em; overflow: hidden; line-height: 1.3; text-align: start; background: color-mix(in srgb, var(--t-night) 9%, transparent); }
      .chip::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--_muted) 20%, transparent); pointer-events: none; }
      svg { display: block; }
      .sky, .sky svg { position: absolute; inset: 0; width: 100%; height: 100%; }
      .sky { width: 2.7em; overflow: hidden; }
      .line { position: relative; min-width: 0; }
      .ghost { position: absolute; inset: 0 auto auto 0; }
      b { font-weight: 600; }
      .soft { color: var(--_muted); white-space: nowrap; }
      ${this.look}
    </style><span class="chip" part="chip"><span class="sky" part="sky" aria-hidden="true"><svg viewBox="0 0 54 38" preserveAspectRatio="xMidYMax slice"></svg></span><span class="line"><span class="text"></span></span></span>`;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#seen = false;
    watch().observe(this);
    pills.add(this);
    clock ??= setInterval(() => { for (const pill of pills) pill.tick(); }, 60_000);
  }
  override disconnectedCallback() {
    watcher?.unobserve(this);
    pills.delete(this);
    if (!pills.size) clock = void clearInterval(clock);
    this.root.querySelector(".chip")?.removeAttribute("data-on");
    this.#told = "";
    super.disconnectedCallback();
  }

  /** Called when it comes on screen and when it leaves. What moves without end in CSS runs only under `[data-on]`. */
  shown(is: boolean) {
    this.root?.querySelector(".chip")?.toggleAttribute("data-on", is);
    // What it missed while nobody saw it, it works out now.
    if (is && !this.#seen && this.#late) this.refresh();
    this.#seen = is;
    this.#late = false;
  }
  /** Once a minute: the sun moves on, and so do the words about it. Off screen it waits until it is seen. */
  tick() {
    if (this.#seen) this.refresh();
    else this.#late = true;
  }

  protected draw() {
    const t = tones(this.inks);
    const { text, art, detail, vars } = this.say(t);
    const chip = this.root.querySelector<HTMLElement>(".chip")!;
    for (const one of toneVars(t).split(";")) {
      const at = one.indexOf(":");
      chip.style.setProperty(one.slice(0, at), one.slice(at + 1));
    }
    for (const [name, value] of Object.entries(vars ?? {})) chip.style.setProperty(name, value);
    if (art !== this.#art) write(chip.querySelector("svg")!, (this.#art = art));
    this.#write(chip, text);

    // Only what is known, and only when it is new.
    const told = JSON.stringify(detail);
    if (!detail || told === this.#told) return;
    this.#told = told;
    this.dispatchEvent(new CustomEvent<D>(this.tells, { detail, bubbles: true, composed: true }));
  }

  /** New words come in as the old ones fade, and the pill glides to its new size. A pill is no live
   *  region: with many on a page, and some that change by the minute, reading each change out is noise. */
  #write(chip: HTMLElement, text: string) {
    if (text === this.#text) return;
    const first = !this.#text;
    this.#text = text;
    const line = chip.querySelector<HTMLElement>(".line")!, words = chip.querySelector<HTMLElement>(".text")!;
    const from = chip.getBoundingClientRect(), old = words.cloneNode(true) as HTMLElement, was = Math.ceil(line.getBoundingClientRect().width);
    words.innerHTML = text;
    if (first || still() || !from.width) return;
    const to = chip.getBoundingClientRect(), is = Math.ceil(line.getBoundingClientRect().width);
    const move = { duration: 500, easing: EASE };
    chip.querySelector(".ghost")?.remove();
    old.className = "ghost";
    old.ariaHidden = "true";
    old.style.width = `${was}px`;
    line.append(old);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished.then(() => old.remove(), () => {});
    words.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], { duration: 500 });
    // The words keep the place they will have, so they do not wrap anew on the way.
    line.animate([{ minWidth: `${is}px` }, { minWidth: `${is}px` }], move);
    chip.animate([{ width: `${from.width}px`, height: `${from.height}px` }, { width: `${to.width}px`, height: `${to.height}px` }], move);
  }
}

/** A pill about the weather.
 *
 * @attr {boolean} live - Asks Open-Meteo, or your own source set with `weatherFrom`, for the weather at the place.
 */
export abstract class WeatherPill<D> extends SolvarvPill<D> {
  static override observedAttributes = [...SolvarvPill.observedAttributes, "live"];
  #feed = new Feed(this);

  override disconnectedCallback() {
    this.#feed.stop();
    super.disconnectedCallback();
  }

  /** What to show. `w` is the weather, or null with the reason why there is none. */
  protected abstract line(w: Weather | null, t: Tones, why: Missing): Line<D>;

  /** The weather it shows. Set your own, such as `{ cloud: 0.9, temperature: 3 }`, or use `live`. */
  get weather(): Weather | null {
    // What is asked for is of now, and says nothing of another day.
    return this.#feed.own ?? (this.#near ? this.#feed.read() : null);
  }
  set weather(w: Partial<Weather> | null) { this.#feed.own = w; }
  get #near() { return Math.abs(this.moment - Date.now()) < 86_400_000; }

  /** The words for when it cannot say anything without the weather. */
  protected unknown(why: Missing): string {
    return why === "wait" ? "<b>Looking at the sky</b> …" : `<b>Weather unknown</b>${why === "lost" ? ", no word from the source" : ""}.`;
  }

  override connectedCallback() {
    this.adopt("weather");
    super.connectedCallback();
  }

  protected say(t: Tones): Line<D> {
    const w = this.weather;
    return this.line(w, t, this.hasAttribute("live") && this.#near ? (this.#feed.lost ? "lost" : "wait") : "none");
  }
}
