import { SolvarvElement, still, type RGB } from "./element.js";
import { Feed, type Weather } from "./live.js";
import { skyAt, visitorPlace, type Sky } from "./sky.js";
import { lightAt, type Place } from "./sun.js";
import { blend, fromHex, toHex, tones } from "./tone.js";

/** The colours of a page in the light of now. Each is written on `<html>` as `--sun-` and its name. */
export const PAGE = ["sky", "horizon", "page", "card", "ink", "soft", "accent"] as const;
export type PageTones = Record<(typeof PAGE)[number], string> & {
  /** True when the page is dark, with light text. */
  dark: boolean;
};

const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0], NIGHT: RGB = [20, 22, 31];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** From 0 at `a` to 1 at `b`, soft at both ends. */
const rise = (a: number, b: number, v: number) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v));

const bright = (hex: string) => {
  const [r, g, b] = fromHex(hex).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** How well one colour reads on another, 1 to 21, as WCAG counts it. */
export const contrast = (a: string, b: string) => {
  const x = bright(a), y = bright(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** The colour itself if it reads on all of `on`, else moved toward `pole` until it just does. */
function reads(colour: RGB, pole: RGB, on: string[], least: number): RGB {
  const good = (t: number) => on.every((b) => contrast(toHex(blend(colour, pole, t)), b) >= least);
  if (good(0)) return colour;
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    if (good(t)) high = t;
    else low = t;
  }
  return blend(colour, pole, high);
}

/** Turned dark by the light: as the sun has gone under, or already as it sets. */
const isDark = (light: number, early = false) => light < (early ? 0.75 : 0.35);

/** The colours of a page while the sun stands at `altitude` degrees. They run on without steps all day,
 *  but for one place where the page turns from light to dark. The ink reads at 7:1 or better on page and
 *  card, soft and accent at 4.5:1. A button can be the accent with the page as its text. */
export function pageTones(altitude: number, inks: { night: RGB; dusk: RGB; day: RGB }, dark = isDark(lightAt(altitude))): PageTones {
  const { night, dusk, day } = inks;
  const real = tones({ night, dusk, day, surface: NIGHT });
  const light = lightAt(altitude);
  const depth = rise(-4, -18, altitude), high = rise(4, 40, altitude);

  // The sky is one sky, whichever side the page is on, so it never jumps. Lower down it is lighter.
  const sky = blend(blend(real.sky(light * 0.88), real.day, high), BLACK, depth * 0.3);
  const horizon = blend(blend(real.sky(clamp(light * 1.1 + 0.2 * (1 - depth))), real.sun, rise(-2, 20, altitude) * 0.6), BLACK, depth * 0.1);

  let page: RGB, card: RGB, ink: RGB, soft: RGB, accent: RGB;
  if (dark) {
    // Blue hour: still some violet in it. Then down to a deep blue.
    const after = 1 - rise(2, -10, altitude);
    page = blend(blend(real.deep, real.violet, after * 0.22), BLACK, 0.26 - after * 0.06);
    card = blend(page, real.night, 0.34);
    ink = blend(real.star, WHITE, 0.25);
    soft = blend(real.star, real.night, 0.4);
    accent = blend(real.glow, real.dusk, after * 0.6);
  } else {
    const paper = tones({ night, dusk, day, surface: WHITE });
    // Clear by day, gold and then rose as the sun comes down.
    page = blend(WHITE, paper.sky(Math.max(0.42, light)), 0.29 - high * 0.11);
    card = blend(page, WHITE, 0.62);
    ink = blend(paper.deep, BLACK, 0.48);
    soft = blend(ink, paper.night, 0.45);
    accent = blend(paper.night, paper.dusk, 0.62 * (1 - rise(-2, 14, altitude)));
  }
  // Checked on the colours as they are written, and a hair over the line.
  const on = [toHex(page), toHex(card)];
  ink = reads(ink, dark ? WHITE : BLACK, on, 7.05);
  soft = reads(soft, ink, on, 4.55);
  accent = reads(accent, ink, on, 4.55);
  return { dark, sky: toHex(sky), horizon: toHex(horizon), page: on[0]!, card: on[1]!, ink: toHex(ink), soft: toHex(soft), accent: toHex(accent) };
}

/** The weather in one word: what falls goes before what covers the sky. */
export const weatherWord = (w: Weather): "clear" | "cloudy" | "rain" | "snow" =>
  w.snowfall > 0.05 ? "snow" : w.rain > 0.05 ? "rain" : w.cloud >= 0.6 ? "cloudy" : "clear";

let known = false;
/** Tells the browser that these are colours, so that it can move between them. They start out as the
 *  first ones, so that a transition on the page has nothing to move from as it loads. */
function register(first: PageTones) {
  if (known) return;
  known = true;
  for (const name of PAGE) {
    try {
      CSS.registerProperty({ name: `--sun-${name}`, syntax: "<color>", inherits: true, initialValue: first[name] });
    } catch {} // An old browser, or the page has done it.
  }
}

const GLIDE = 900;
const worn = new WeakMap<HTMLElement, { tones: PageTones; moves: Animation[] }>();

/** Puts the colours on an element as `--sun-page` and so on, for everything in it to use. With `glide`,
 *  in ms, a change that shows goes softly. The first colours are there at once. */
export function wear(el: HTMLElement, next: PageTones, glide = 0) {
  register(next);
  const last = worn.get(el);
  const turns = !!last && last.tones.dark !== next.dark;
  const far = !!last && PAGE.some((name) => {
    const a = fromHex(last.tones[name]), b = fromHex(next[name]);
    return a.some((v, i) => Math.abs(v - b[i]!) > 5);
  });
  let moves = last?.moves ?? [];
  // One on its way already ends at the colours of now, so a small change must not start it over.
  const going = moves.some((m) => m.playState === "running");
  if (glide && (turns || (far && !going)) && !still() && !document.hidden) {
    // From what is seen now, also in the middle of a glide, to wherever the colours are by then.
    const now = getComputedStyle(el);
    const from = (names: readonly string[]): Keyframe[] => [{ offset: 0, ...Object.fromEntries(names.map((name) => [`--sun-${name}`, now.getPropertyValue(`--sun-${name}`)])) }];
    // When the page turns, its text changes side halfway, in one go. Fading, it would be gone for a while.
    const text = turns ? ["ink", "soft", "accent"] : [];
    const frames = [from(PAGE.filter((name) => !text.includes(name))), from(text)];
    for (const m of moves) m.cancel();
    moves = [el.animate(frames[0]!, { duration: glide, easing: "ease-in-out" })];
    if (turns) moves.push(el.animate(frames[1]!, { duration: 1, delay: glide / 2, fill: "backwards" }));
  } else if (!glide) {
    for (const m of moves) m.cancel();
    moves = [];
  }
  worn.set(el, { tones: next, moves });
  for (const name of PAGE) el.style.setProperty(`--sun-${name}`, next[name]);
}

/** The themes on the page now, and what `<html>` had before the first of them. */
const live = new Set<SolvarvTheme>();
const OURS = ["--sun-altitude", "--sun-light", "color-scheme", "--sun-cloud", "--sun-temperature", ...PAGE.map((name) => `--sun-${name}`)];
let before: { sun: string | undefined; weather: string | undefined; style: string[] } | undefined;

/** Draws nothing. Tells the page how light it is outside, so that it can dim at dusk:
 *  `data-sun="day|dawn|dusk|night"`, `--sun-altitude` in degrees and `--sun-light` from 0 to 1 on
 *  `<html>`, and colours that go with the light: `--sun-page`, `--sun-card`, `--sun-ink`, `--sun-soft`,
 *  `--sun-accent`, `--sun-sky` and `--sun-horizon`. They are made from `--solvarv-night`, `-dusk` and `-day`.
 *  With `scheme` it also turns the page dark at night, by `color-scheme`.
 *  With `glide` the colours change softly. Or write your own: `html { transition: --sun-page 1s }`.
 *  Without `lat` and `lon` it is the visitor's sky, guessed from the time zone of their browser.
 *  With `live`, or a `weather` of your own, it also tells of the weather: `data-weather="clear|cloudy|rain|snow"`,
 *  `--sun-cloud` from 0 to 1 and `--sun-temperature` in degrees. `solvarv-weather` fires when it is new.
 *
 * @tag solvarv-theme
 */
export class SolvarvTheme extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "scheme", "time", "glide", "live"];
  protected override readonly unseen = true;
  #tick: ReturnType<typeof setInterval> | undefined;
  #part = "";
  // Weather is asked for where the sky is, which without `lat` and `lon` is the visitor's.
  #feed = new Feed(this, () => this.place);
  #weather: Weather | null = null;
  #schemed = false;

  /** The weather it tells the page of. Set your own, `{ cloud: 0.9, temperature: 3 }`, or use `live`. */
  get weather(): Weather | null { return this.#feed.own ?? this.#feed.read(); }
  set weather(w: Partial<Weather> | null) { this.#feed.own = w; }

  override get place(): Place {
    return this.hasAttribute("lat") && this.hasAttribute("lon") ? super.place : visitorPlace();
  }

  /** The moment it goes by, in ms: now, or `time` to try a moment out. */
  get moment(): number {
    const at = this.stamp();
    return Number.isFinite(at) ? at : Date.now();
  }

  get sky(): Sky { return skyAt(this.moment, this.place); }

  // Always the inks for a dark page, whatever the page is now. The theme sets `color-scheme` itself, so
  // colours read from it would come back round. Not `display: none`, as then a change of ink goes unseen.
  protected template() {
    return `<style>:host { display: block !important; position: absolute !important; width: 0 !important; height: 0 !important; overflow: hidden !important; visibility: hidden !important; pointer-events: none !important; color-scheme: dark !important; }</style>`;
  }

  override connectedCallback() {
    this.adopt("weather");
    live.add(this);
    super.connectedCallback();
    this.#tick = setInterval(() => this.refresh(), 60_000);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    this.#feed.stop();
    super.disconnectedCallback();
    live.delete(this);
    // After a moment: it may only be on its way to another place, or another may be taking over.
    setTimeout(leave);
  }

  protected draw() {
    const sky = this.sky;
    const html = document.documentElement;
    before ??= { sun: html.dataset.sun, weather: html.dataset.weather, style: OURS.map((name) => html.style.getPropertyValue(name)) };
    html.dataset.sun = sky.part;
    html.style.setProperty("--sun-altitude", sky.altitude.toFixed(2));
    html.style.setProperty("--sun-light", sky.light.toFixed(3));
    const scheme = this.getAttribute("scheme");
    // `scheme` turns it dark when the sky is mostly dark, `scheme="dusk"` already as the sun sets.
    const dark = isDark(sky.light, scheme === "dusk");
    if (scheme !== null) html.style.colorScheme = dark ? "dark" : "light";
    // Without `scheme` any more, the page has the scheme it had before.
    else if (this.#schemed) html.style.setProperty("color-scheme", before.style[2]!);
    this.#schemed = scheme !== null;
    wear(html, pageTones(sky.altitude, this.inks, dark), this.hasAttribute("glide") ? GLIDE : 0);
    const weather = this.weather;
    if (weather) {
      html.dataset.weather = weatherWord(weather);
      html.style.setProperty("--sun-cloud", weather.cloud.toFixed(2));
      if (Number.isFinite(weather.temperature)) html.style.setProperty("--sun-temperature", weather.temperature.toFixed(1));
      else html.style.removeProperty("--sun-temperature");
    } else if (this.#weather) {
      // It had weather and has none now: what it wrote before is no longer so.
      delete html.dataset.weather;
      html.style.removeProperty("--sun-cloud");
      html.style.removeProperty("--sun-temperature");
    }
    if (weather !== this.#weather) {
      this.#weather = weather;
      if (weather) this.dispatchEvent(new CustomEvent<Weather>("solvarv-weather", { detail: weather, bubbles: true, composed: true }));
    }
    if (this.#part !== sky.part) {
      this.#part = sky.part;
      this.dispatchEvent(new CustomEvent<Sky>("solvarv-sun", { detail: sky, bubbles: true, composed: true }));
    }
  }
}

/** Leaves `<html>` as it was when the last theme is gone. While there is another, that one writes instead. */
function leave() {
  const html = document.documentElement;
  if (live.size) {
    if (before && ![...live].some((t) => t.hasAttribute("scheme"))) html.style.setProperty("color-scheme", before.style[2]!);
    for (const t of live) t.refresh();
    return;
  }
  if (!before) return;
  if (before.sun === undefined) delete html.dataset.sun;
  else html.dataset.sun = before.sun;
  if (before.weather === undefined) delete html.dataset.weather;
  else html.dataset.weather = before.weather;
  OURS.forEach((name, i) => html.style.setProperty(name, before!.style[i]!));
  for (const m of worn.get(html)?.moves ?? []) m.cancel();
  worn.delete(html);
  before = undefined;
}
