import { FARTHEST, wallClock, zoneOffset, type Place } from "./sun.js";

export type RGB = [number, number, number];
export type Inks = { night: RGB; dusk: RGB; day: RGB; ink: RGB; muted: RGB; surface: RGB };
const INKS = ["night", "dusk", "day", "ink", "muted", "surface"] as const;

// On a server there is no HTMLElement. An empty class lets the module load there, unused.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

const SHARED = `
:host {
  --_night: var(--solvarv-night, light-dark(#5157bd, #7d83ee));
  --_dusk: var(--solvarv-dusk, light-dark(#bf5a2c, #f0976c));
  --_day: var(--solvarv-day, light-dark(#8f6508, #f5d391));
  --_ink: var(--solvarv-ink, light-dark(#1b1d2b, #f1f1f6));
  --_muted: var(--solvarv-muted, light-dark(#5d6076, #a3a6ba));
  --_surface: var(--solvarv-surface, light-dark(#ffffff, #14161f));
  display: block; position: relative; color: var(--_ink);
  font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent;
}
:host([hidden]) { display: none; }
.probe { position: absolute; visibility: hidden; pointer-events: none; }
.probe i { transition: color 1ms; }
`;

let pixel: CanvasRenderingContext2D | null = null;
/** Any CSS colour as red, green and blue, by painting it. */
function toRgb(colour: string): RGB {
  pixel ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = colour;
  pixel.fillRect(0, 0, 1, 1);
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!];
}

export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const css = (c: RGB, alpha = 1) => `rgb(${c.map(Math.round).join(" ")} / ${alpha})`;
/** The colour of the light: night at 0, dusk at a half, day at 1. */
export const ramp = (inks: Inks, light: number) =>
  light < 0.5 ? mix(inks.night, inks.dusk, light * 2) : mix(inks.dusk, inks.day, light * 2 - 1);

const formats = new Map<string, Intl.DateTimeFormat>();
/** A date in words. Making a formatter takes long, so each kind is made once. */
export function dateText(ms: number, locale: string, options: Intl.DateTimeFormatOptions): string {
  const key = `${locale}${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) formats.set(key, (format = new Intl.DateTimeFormat(locale, options)));
  return format.format(ms);
}

let less: MediaQueryList | undefined;
export const still = () => (less ??= matchMedia("(prefers-reduced-motion: reduce)")).matches;

const warned = new Set<string>();
function warn(name: string, value: string) {
  const text = `solvarv: ${name}="${value.slice(0, 200)}" cannot be used, so it counts as left out.`;
  if (!warned.has(text)) console.warn(text);
  // A page that writes a new wrong value every second is not remembered for ever.
  if (warned.size >= 500) warned.clear();
  warned.add(text);
}

const zones = new Map<string, boolean>();
function isZone(name: string): boolean {
  if (!zones.has(name)) {
    if (zones.size >= 600) zones.clear();
    try {
      zoneOffset(0, name);
      zones.set(name, true);
    } catch {
      zones.set(name, false);
    }
  }
  return zones.get(name)!;
}

/** Those that show today, or now, without a time of their own. One clock for all of them. */
const following = new Map<{ follows: "minute" | "day" | null; timezone: string; refresh(): void }, number>();
let follower: ReturnType<typeof setInterval> | undefined;
const today = (zone: string) => wallClock(Date.now(), zone).day;
function minutely() {
  for (const [one, day] of following) {
    const now = today(one.timezone);
    // A new minute for those that show the time, a new day for those that show the day.
    if (one.follows === "minute" || (one.follows === "day" && now !== day)) one.refresh();
    following.set(one, now);
  }
}


/** What the components share: where they are, their colours, and drawing at most once a frame.
 *
 * @attr {number} lat - Latitude of the place, -90 to 90. Default 59.33 (Stockholm).
 * @attr {number} lon - Longitude of the place, -360 to 360. Default 18.07.
 * @attr {string} timezone - IANA time zone, such as `Europe/Stockholm`. Default `Europe/Stockholm`.
 * @attr {string} lang - Language for dates and names. Default the nearest `lang` on the page, else `en`.
 *
 * @cssprop [--solvarv-night=light-dark(#5157bd, #7d83ee)] - The colour of night.
 * @cssprop [--solvarv-dusk=light-dark(#bf5a2c, #f0976c)] - The colour of dusk and dawn.
 * @cssprop [--solvarv-day=light-dark(#8f6508, #f5d391)] - The colour of day.
 * @cssprop [--solvarv-ink=light-dark(#1b1d2b, #f1f1f6)] - Text and lines.
 * @cssprop [--solvarv-muted=light-dark(#5d6076, #a3a6ba)] - Quieter text and lines.
 * @cssprop [--solvarv-surface=light-dark(#ffffff, #14161f)] - What it is drawn on.
 */
export abstract class SolvarvElement extends Base {
  static observedAttributes = ["lat", "lon", "timezone", "lang", "style", "class"];

  protected root!: ShadowRoot;
  protected inks!: Inks;
  #probe!: HTMLElement;
  #frame = 0;
  #size?: ResizeObserver;
  #colours = "";
  #stale = true;
  #media: MediaQueryList[] = [];
  #again = () => this.refresh();
  // A new size changes no colour, so the colours are not read again for it.
  #resized = () => this.#ask();

  protected abstract template(): string;
  protected abstract draw(): void;

  /** What it follows on its own: each new minute, or each new day at the place. Null for those that stand still. */
  get follows(): "minute" | "day" | null { return null; }

  /** An attribute as a moment, in ms. NaN when it is left out, or cannot be used, which it warns of. */
  protected stamp(name = "time"): number {
    const raw = this.getAttribute(name);
    if (!raw?.trim()) return NaN;
    const at = Date.parse(raw);
    if (Math.abs(at) <= FARTHEST) return at;
    warn(name, raw);
    return NaN;
  }

  get lat() { return this.number("lat", 59.33, 90); }
  set lat(v: number) { this.setAttribute("lat", String(v)); }
  get lon() { return this.number("lon", 18.07, 360); }
  set lon(v: number) { this.setAttribute("lon", String(v)); }
  get timezone() {
    const name = this.getAttribute("timezone");
    if (name && isZone(name)) return name;
    if (name) warn("timezone", name);
    return "Europe/Stockholm";
  }
  set timezone(v: string) { this.setAttribute("timezone", v); }
  get place(): Place { return { lat: this.lat, lon: this.lon, timeZone: this.timezone }; }

  /** An attribute as a number. What is not one, or is further from 0 than `most`, counts as left out. */
  protected number(name: string, fallback: number, most = Number.MAX_VALUE): number {
    const raw = this.getAttribute(name);
    if (!raw?.trim()) return fallback;
    const value = Number(raw);
    if (Math.abs(value) <= most) return value;
    warn(name, raw);
    return fallback;
  }

  protected get locale(): string {
    // A page can have any text as its language, and dates cannot be written in one that does not exist.
    try {
      return Intl.getCanonicalLocales((this.closest("[lang]")?.getAttribute("lang") || "en").replaceAll("_", "-"))[0] ?? "en";
    } catch {
      return "en";
    }
  }

  connectedCallback() {
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      write(this.root, `<style>${SHARED}</style><div class="probe" aria-hidden="true">${INKS.map((name) => `<i style="color:var(--_${name})"></i>`).join("")}</div>${this.template()}`);
      this.#probe = this.root.querySelector(".probe")!;
      // The browser starts a transition when one of the colours changes, wherever on the page it was set.
      this.#probe.addEventListener("transitionend", this.#again);
      this.ready();
    }
    this.#size = new ResizeObserver(this.#resized);
    this.#size.observe(this);
    this.#media = ["(prefers-color-scheme: dark)", "(prefers-reduced-motion: reduce)"].map((q) => matchMedia(q));
    for (const m of this.#media) m.addEventListener("change", this.#again);
    following.set(this, today(this.timezone));
    follower ??= setInterval(minutely, 60_000);
    this.refresh();
  }

  disconnectedCallback() {
    this.#size?.disconnect();
    following.delete(this);
    if (!following.size) follower = void clearInterval(follower);
    for (const m of this.#media) m.removeEventListener("change", this.#again);
    if (this.unseen) clearTimeout(this.#frame);
    else cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  attributeChangedCallback(_name: string, _old: string | null, _value: string | null) { this.refresh(); }

  /** Runs once, when the shadow tree is there. */
  protected ready() {}

  /** A property set before the element was defined hides the setter. Set it again, the right way. */
  protected adopt(...names: string[]) {
    const self = this as unknown as Record<string, unknown>;
    for (const name of names) {
      if (!Object.hasOwn(self, name)) continue;
      const value = self[name];
      delete self[name];
      self[name] = value;
    }
  }

  /** Draws nothing on screen, so it draws on a timer, which also runs in a tab in the background. */
  protected readonly unseen: boolean = false;

  /** Draws again on the next frame. */
  refresh() {
    this.#stale = true;
    this.#ask();
  }
  #ask() {
    if (!this.isConnected || this.#frame) return;
    const go = () => {
      this.#frame = 0;
      if (this.#stale || !this.inks) this.#readInks();
      this.draw();
    };
    this.#frame = this.unseen ? (setTimeout(go) as unknown as number) : requestAnimationFrame(go);
  }

  #readInks() {
    this.#stale = false;
    const probes = [...this.#probe.children] as HTMLElement[];
    // Without its transition a colour is at once what it is going to be.
    for (const p of probes) p.style.transition = "none";
    const colours = probes.map((p) => getComputedStyle(p).color);
    for (const p of probes) p.style.transition = "";
    if (this.#colours === (this.#colours = colours.join())) return;
    this.inks = Object.fromEntries(INKS.map((name, i) => [name, toRgb(colours[i]!)])) as Inks;
  }
}

const sheets = new Map<string, CSSStyleSheet>();
/** Styles for a shadow tree, as a sheet that is made once and shared by all that have the same. A page whose
 *  Content-Security-Policy has no `'unsafe-inline'` for styles takes a sheet made by script, and no `<style>`. */
export function addSheet(root: ShadowRoot, css: string): boolean {
  try {
    let sheet = sheets.get(css);
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      sheets.set(css, sheet);
    }
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return true;
  } catch {
    return false; // an old browser, which gets a `<style>`
  }
}

/** Writes HTML of our own making into an element: all of it, or with `where` beside what is there. The
 *  same policy takes no `style="…"` in HTML either, but it does take a style that is set by script. So the
 *  `<style>` of a shadow tree is adopted, and each `style` is set on its element once it is made. */
export function write(into: Element | ShadowRoot, html: string, where?: InsertPosition) {
  if ("adoptedStyleSheets" in into) html = html.replace(/<style>([\s\S]*?)<\/style>/g, (all, css: string) => (addSheet(into, css) ? "" : all));
  const styled = html.includes(' style="');
  if (styled) html = html.replaceAll(' style="', ' data-solvarv-style="');
  if (where) (into as Element).insertAdjacentHTML(where, html);
  else into.innerHTML = html;
  if (!styled) return;
  // Beside what was there, the new ones are among its neighbours.
  const from = where === "beforebegin" || where === "afterend" ? (into.parentNode as ParentNode | null) ?? into : into;
  for (const el of from.querySelectorAll<HTMLElement | SVGElement>("[data-solvarv-style]")) {
    el.style.cssText = el.getAttribute("data-solvarv-style")!;
    el.removeAttribute("data-solvarv-style");
  }
}

export function define(name: string, element: CustomElementConstructor) {
  if (globalThis.customElements && !customElements.get(name)) customElements.define(name, element);
}
