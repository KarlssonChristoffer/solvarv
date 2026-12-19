import { SolvarvElement, addSheet, still, type RGB } from "./element.js";
import { EASE } from "./glide.js";
import { moonAt } from "./luna.js";
import { moonArt, skyAt, skyEnds, skyGlyph, type GlyphInks, type Sky } from "./sky.js";
import { DAY, HORIZON, altitudes, wallClock, type Place } from "./sun.js";
import { blend, toHex, toneVars, tones, type Tones } from "./tone.js";

export const hex = toHex;
export const glyphInks = (i: { night: RGB; dusk: RGB; day: RGB; surface?: RGB }): GlyphInks => {
  const surface = i.surface ?? [255, 255, 255];
  const t = tones({ ...i, surface });
  return { night: hex(i.night), dusk: hex(i.dusk), day: hex(i.day), moon: hex(t.moon), sun: hex(t.sun), surface: hex(surface) };
};

/** The moon's height in degrees, good to about half a degree: enough for a small picture. */
export function moonAltitude(ms: number, place: Place): number {
  const { sin, cos, asin, atan2, PI } = Math;
  const rad = PI / 180;
  const n = ms / DAY - 10957.5; // days since J2000
  const g = (357.528 + 0.9856003 * n) * rad;
  const sun = 280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g);
  const lon = sun * rad + moonAt(ms).age * 2 * PI;
  const lat = 5.128 * sin((93.272 + 13.22935 * n) * rad) * rad;
  const tilt = 23.439 * rad;
  const ra = atan2(sin(lon) * cos(tilt) - Math.tan(lat) * sin(tilt), cos(lon));
  const dec = asin(sin(lat) * cos(tilt) + cos(lat) * sin(tilt) * sin(lon));
  const turn = (((18.697374558 + 24.06570982441908 * n) % 24) * 15 + place.lon) * rad - ra;
  const phi = place.lat * rad;
  return asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(turn)) / rad;
}

// The strip in the card, in pixels: its size, the line of the horizon, and the room beside midnight.
const W = 264, H = 112, LINE = 80, EDGE = 16;

/** The air of a whole day, midnight to midnight, painted small and stretched soft. The light goes from
 *  the horizon up, so dawn and dusk close over the day like an arch, low in winter and wide in summer. */
function paint(canvas: HTMLCanvasElement, way: Float32Array, t: Tones) {
  const w = (canvas.width = 132), h = (canvas.height = 56), line = LINE / 2;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(w, h);
  const skies = Array.from({ length: 129 }, (_, i) => t.sky(i / 128));
  const seas = skies.map((c) => blend(t.night, c, 0.14));
  for (let x = 0; x < w; x++) {
    const i = Math.min(1, Math.max(0, (x * 2 - EDGE) / (W - 2 * EDGE))) * 96;
    // A day is 11 minutes a pixel here, where dawn would be a hard edge. Twilight is drawn twice as wide,
    // with the horizon still crossed at the right minute.
    const a = (way[Math.floor(i)]! + (way[Math.ceil(i)]! - way[Math.floor(i)]!) * (i % 1)) * 0.5;
    const sea = seas[Math.round(skyEnds(a)[1] * 128)]!;
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, 1 - (y + 0.5) / line);
      const [top, low] = skyEnds(a - 7 * up ** 1.3);
      const c = y < line ? skies[Math.round((top + (low - top) * (1 - up) ** 1.6) * 128)]! : sea;
      image.data.set([...c, 255], (y * w + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
}

/** A whole day as one wide sky: midnight to midnight, the way of the sun through it, and the sun or
 *  the moon where it stood at the moment. */
function strip(sky: Sky, place: Place, inks: GlyphInks, t: Tones, way: Float32Array): string {
  const { day, minute } = wallClock(sky.moment, place.timeZone);
  const x = (part: number) => EDGE + (W - 2 * EDGE) * part;
  const moon = moonAltitude(sky.moment, place);
  // The highest thing fills the sky, but a low winter sun stays low. Under the sea the way flattens out.
  const most = Math.max(40, moon, ...way);
  const y = (a: number) => (a > 0 ? LINE - (a / most) * (LINE - 18) : LINE + 24 * (1 - Math.exp(a / 26)));
  const f = (n: number) => +n.toFixed(1);

  /** Any number to one between 0 and 1 that has no pattern to see. */
  const loose = (n: number) => { const v = Math.sin(n * 12.9898 + day) * 43758.5453; return v - Math.floor(v); };

  // A few stars where the night is, the same ones for the same day.
  let stars = "";
  for (let i = 0; i < 34; i++) {
    const at = loose(i), up = loose(i + 50);
    const dark = Math.min(1, (-6 - way[Math.round(at * 96)]!) / 8);
    if (dark > 0) stars += `<circle cx="${f(x(at))}" cy="${f(6 + up * (LINE - 24))}" r="${i % 4 ? 0.6 : 0.95}" opacity="${f(dark * (i % 3 ? 0.5 : 0.85))}"/>`;
  }

  const at = x(minute / 1440), high = y(sky.altitude);
  const sunUp = sky.altitude > HORIZON;
  let body = `<circle cx="${f(at)}" cy="${f(high)}" r="3" fill="none" stroke="var(--t-glow)" stroke-width="1.5"/>`;
  let shine = "";
  if (sunUp) {
    shine = `<circle cx="${f(at)}" cy="${f(high)}" r="34" fill="url(#g)"/>`;
    body = `<circle cx="${f(at)}" cy="${f(high)}" r="9" fill="var(--t-sun)"/>`;
    // A small svg inside cuts them where the sea begins.
    body = `<svg width="${W}" height="${LINE}">${shine}${body}</svg>`;
  } else {
    // A moon that has set is seen faintly under the sea: it was there, but nobody saw it.
    const art = `<g transform="translate(${f(at)} ${f(moon > 0 ? Math.max(14, y(moon)) : LINE + 16)})"${moon > 0 ? "" : ' opacity=".4"'}>${moonArt(sky.moon.age, 9, { moon: inks.moon, sea: hex(t.sea), shade: hex(t.shade) }, place.lat < 0)}</g>`;
    body = moon > 0 ? body + art : art;
  }
  const line = Array.from(way, (a, i) => `${i ? "L" : "M"}${f(x(i / 96))} ${f(y(a))}`).join("");
  return `<svg viewBox="0 0 ${W} ${H}"><defs><radialGradient id="g"><stop offset=".2" stop-color="var(--t-glow)" stop-opacity=".9"/><stop offset=".6" stop-color="var(--t-glow)" stop-opacity=".25"/><stop offset="1" stop-color="var(--t-glow)" stop-opacity="0"/></radialGradient></defs>
    <g fill="var(--t-star)">${stars}</g>${sunUp ? body : ""}
    <path d="${line}" fill="none" stroke="var(--t-sun)" stroke-width="1.25" stroke-linejoin="round" opacity=".45"/>${sunUp ? "" : body}</svg>`;
}

// Glyphs in the same list are one stop for the Tab key, and the arrow keys go between them: a list of
// hundreds would else be hundreds of stops. Nothing is lost, the label of every glyph says it all.
const lists = new WeakMap<Element, Set<SolvarvWhen>>();
/** The one whose card is open. There is never more than one. */
let shown: SolvarvWhen | null = null;
let closedAt = 0;

/** A timestamp with the sky it had: a small picture the size of the text. Point at it, tap it or go
 *  to it with the keyboard for a card with the sky of that whole day. Put the text of the date inside
 *  it, or nothing.
 *
 * @csspart glyph - The small picture.
 * @csspart words - The light in words, with the `words` attribute.
 * @csspart card - The card that opens.
 *
 * @tag solvarv-when
 */
export class SolvarvWhen extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "time", "words"];
  #glyph!: HTMLElement;
  #card: HTMLElement | null = null;
  #picture = "";
  #subject = "";
  #wait: ReturnType<typeof setTimeout> | undefined;
  #leaving: Animation | null = null;
  #list: Element | null = null;
  /** A link or button it stands in. That has the focus already, so the glyph needs none of its own. */
  #holder: Element | null = null;
  #touch = false;

  /** Without a `time` it shows the sky now, so it follows the clock. */
  override get follows() { return this.hasAttribute("time") ? null : "minute" as const; }

  /** The moment, in ms. Without a `time` it is now. */
  get moment(): number {
    const at = this.stamp();
    return Number.isFinite(at) ? at : Date.now();
  }

  /** The sky at that moment. */
  get sky(): Sky { return skyAt(this.moment, this.place); }

  protected template() {
    return `<style>
      :host { display: inline; font-variant-numeric: inherit; color: inherit; }
      .glyph { display: inline-block; position: relative; width: 1.05em; height: 1.05em; vertical-align: -0.17em; margin-inline-end: 0.3em; border-radius: 50%; }
      .glyph svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .glyph:focus { outline: none; }
      .glyph:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
      .words { color: var(--_muted); }
      .words:not(:empty)::before { content: " "; }
    </style><span class="glyph" part="glyph" role="img"></span><slot></slot><span class="words" part="words"></span>`;
  }

  protected override ready() {
    this.#glyph = this.root.querySelector(".glyph")!;
    this.addEventListener("pointerenter", (e) => {
      this.#touch = e.pointerType === "touch";
      // A pointer on its way past opens nothing, but going from one to the next needs no new wait.
      if (!this.#touch) this.#soon(() => this.#open(), shown || performance.now() - closedAt < 300 ? 30 : 140);
    });
    this.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "touch") this.#soon(() => { if (!this.#focused) this.#close(); }, 160);
    });
    this.addEventListener("click", (e) => {
      if (!this.#touch || this.#holder || e.composedPath().some((n) => n instanceof Element && n !== this && n.matches("a,button"))) return;
      if (this.#card && e.composedPath().includes(this.#card)) return;
      clearTimeout(this.#wait);
      if (shown === this) this.#close();
      else this.#open();
    });
    this.addEventListener("focusin", this.#focus);
    this.addEventListener("focusout", this.#blur);
    this.#glyph.addEventListener("keydown", this.#move);
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#holder = this.closest("a[href],button,summary,[role=button],[role=link],[role=option],[role=menuitem],[role=tab]");
    this.#holder?.addEventListener("focusin", this.#focus);
    this.#holder?.addEventListener("focusout", this.#blur);
    if (this.#holder || this.querySelector("a[href],button")) return;
    this.#list = this.closest("ul,ol,dl,table,[role=list],[role=feed],[role=grid],[role=log]") ?? this.parentElement;
    if (!this.#list) return;
    let all = lists.get(this.#list);
    if (!all) lists.set(this.#list, (all = new Set()));
    this.#glyph.tabIndex = all.size ? -1 : 0;
    all.add(this);
  }

  override disconnectedCallback() {
    clearTimeout(this.#wait);
    this.#close(true);
    this.#holder?.removeEventListener("focusin", this.#focus);
    this.#holder?.removeEventListener("focusout", this.#blur);
    const all = this.#list && lists.get(this.#list);
    if (all) {
      all.delete(this);
      // The list keeps its one stop.
      if (this.#glyph.tabIndex === 0) for (const next of all) { next.#glyph.tabIndex = 0; break; }
    }
    this.#glyph.removeAttribute("tabindex");
    this.#list = this.#holder = null;
    super.disconnectedCallback();
  }

  protected draw() {
    const sky = this.sky;
    // The size of the text, not of the box: asking for that would lay out the page once for every glyph.
    const px = (parseFloat(getComputedStyle(this).fontSize) || 16) * 1.05;
    const svg = skyGlyph(sky, glyphInks(this.inks), this.lat < 0, px < 28 ? 16 : Math.round(px));
    if (svg !== this.#picture) {
      const subject = [this.getAttribute("time"), this.lat, this.lon].join();
      // Moments that change fast, as under a slider, do not pile up.
      while (this.#glyph.childElementCount > 2) this.#glyph.firstElementChild!.remove();
      const old = this.#glyph.lastElementChild;
      this.#glyph.insertAdjacentHTML("beforeend", svg);
      const now = this.#glyph.lastElementChild!;
      const clear = () => { while (now.previousSibling) now.previousSibling.remove(); };
      // Another moment fades in over the one before. New colours are there at once, with the page's.
      if (old && subject !== this.#subject && !still()) now.animate({ opacity: [0, 1] }, { duration: 480, easing: "ease-out" }).onfinish = clear;
      else clear();
      this.#picture = svg;
      this.#subject = subject;
    }
    this.#glyph.setAttribute("aria-label", `${sky.time}, ${sky.text}. ${sky.moon.name}.`);
    this.root.querySelector(".words")!.textContent = this.hasAttribute("words") ? `${sky.text}` : "";
    if (shown === this) {
      this.#fill();
      this.#put();
    }
  }

  get #focused() { return [this.#glyph, this.#holder, this.querySelector(":focus-visible")].some((e) => e?.matches(":focus-visible")); }

  #soon(then: () => void, ms: number) {
    clearTimeout(this.#wait);
    this.#wait = setTimeout(then, ms);
  }

  #focus = (e: Event) => {
    // A click also gives focus. Only the keyboard opens it this way, the pointer has its own.
    if ((e.composedPath()[0] as Element).matches?.(":focus-visible")) this.#open();
  };
  #blur = () => { if (shown === this && !this.matches(":hover")) this.#close(); };

  #move = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (shown === this) this.#close();
      else this.#open();
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -Infinity, End: Infinity }[e.key];
    const all = this.#list && lists.get(this.#list);
    if (!step || !all || all.size < 2 || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    // In the order of the page, which is not always the order they came in.
    const row = [...all].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const next = row[Math.min(row.length - 1, Math.max(0, row.indexOf(this) + step))]!;
    this.#glyph.tabIndex = -1;
    next.#glyph.tabIndex = 0;
    next.#glyph.focus();
  };

  #open() {
    clearTimeout(this.#wait);
    if (shown === this || !this.isConnected || !this.inks) return;
    if (shown) shown.#close(true);
    shown = this;
    this.#leaving?.cancel();
    this.#leaving = null;
    if (!this.#card) {
      this.#card = document.createElement("div");
      this.#card.className = "card";
      this.#card.setAttribute("part", "card");
      // The label of the glyph says the same, so it is not read out twice.
      this.#card.setAttribute("aria-hidden", "true");
      this.#card.setAttribute("popover", "manual");
      if (!addSheet(this.root, CARD)) this.root.append(Object.assign(document.createElement("style"), { textContent: CARD }));
      this.root.append(this.#card);
    }
    this.#fill();
    this.#card.toggleAttribute("data-open", true);
    if (this.#card.showPopover && !this.#card.matches(":popover-open")) this.#card.showPopover();
    const [dx, dy] = this.#put();
    if (!still()) this.#card.animate({ opacity: [0, 1], transform: [`translate(${dx}px, ${dy}px) scale(.94)`, "none"] }, { duration: 160, easing: EASE });
    addEventListener("keydown", this.#key, true);
    addEventListener("pointerdown", this.#outside, true);
    addEventListener("scroll", this.#follow, { capture: true, passive: true });
    addEventListener("resize", this.#follow);
    // Without a time it is now, and now has moved on since the glyph was drawn.
    if (!this.hasAttribute("time")) this.refresh();
  }

  #close(now = false) {
    if (shown !== this) return;
    shown = null;
    closedAt = performance.now();
    removeEventListener("keydown", this.#key, true);
    removeEventListener("pointerdown", this.#outside, true);
    removeEventListener("scroll", this.#follow, true);
    removeEventListener("resize", this.#follow);
    const card = this.#card!;
    const gone = () => {
      this.#leaving = null;
      card.removeAttribute("data-open");
      if (card.isConnected) card.hidePopover?.();
    };
    if (now || still()) return gone();
    this.#leaving = card.animate({ opacity: [1, 0] }, { duration: 120, easing: "ease-out", fill: "forwards" });
    this.#leaving.onfinish = () => {
      const done = this.#leaving;
      gone();
      done?.cancel();
    };
  }

  #key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    // It closes what is on top, and not also the dialog under it.
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(this.#wait);
    this.#close();
  };
  #outside = (e: Event) => { if (!e.composedPath().includes(this)) this.#close(); };
  #follow = () => {
    const r = this.#glyph.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) this.#close(true);
    else this.#put();
  };

  #fill() {
    const sky = this.sky, t = tones(this.inks);
    const way = altitudes(wallClock(sky.moment, this.place.timeZone).day, this.place, 96);
    // On a dark page the card is a step lighter than the page, on a light one the line round it is enough.
    this.#card!.style.cssText = `${toneVars(t)};--lift:${t.dark ? 5 : 0}%`;
    this.#card!.innerHTML = `<div class="day"><canvas></canvas>${strip(sky, this.place, glyphInks(this.inks), t, way)}</div><div class="text"><b>${sky.time}</b><span>${sky.text}<i>${sky.moon.name}</i></span></div>`;
    paint(this.#card!.querySelector("canvas")!, way, t);
  }

  /** Puts the card over the glyph, or under it when there is no room, and always inside the screen.
   *  Gives back the way from the card toward the glyph, for the glide. */
  #put(): [number, number] {
    const card = this.#card!, g = this.#glyph.getBoundingClientRect();
    const wide = document.documentElement.clientWidth, tall = innerHeight, gap = 8;
    const w = card.offsetWidth, h = card.offsetHeight;
    const middle = g.left + g.width / 2;
    const left = Math.max(gap, Math.min(wide - w - gap, middle - 28));
    const over = g.top - h - gap >= gap || g.top > tall - g.bottom;
    const top = Math.max(gap, Math.min(tall - h - gap, over ? g.top - h - gap : g.bottom + gap));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.style.transformOrigin = `${Math.round(middle - left)}px ${over ? "100%" : "0"}`;
    return [0, over ? 8 : -8];
  }
}

// Put in the first time a card opens. It starts from nothing, as it else would take the letters of the text round it.
const CARD = `
.card {
  position: fixed; inset: auto; margin: 0; padding: 0; border: 0; box-sizing: border-box; display: none; z-index: 2147483647;
  width: ${W}px; max-width: calc(100vw - 16px); overflow: hidden; border-radius: 10px; color: var(--_ink);
  background: color-mix(in oklab, var(--_surface), var(--_ink) var(--lift));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--_muted) 24%, transparent), 0 10px 28px -10px color-mix(in srgb, var(--t-deep) 55%, transparent);
  font-size: 14px; font-weight: 400; font-style: normal; line-height: 1.4; letter-spacing: normal; text-transform: none;
  text-align: start; text-indent: 0; white-space: normal; font-variant-numeric: tabular-nums; cursor: default;
}
.card[data-open] { display: block; }
.day { position: relative; aspect-ratio: ${W} / ${H}; }
.day > * { position: absolute; inset: 0; width: 100%; height: 100%; }
.text { display: flex; align-items: baseline; gap: 12px; padding: 10px 14px 12px; }
.text b { font-size: 22px; font-weight: 600; line-height: 1.2; letter-spacing: -0.01em; }
.text i { display: block; font-style: normal; color: var(--_muted); }
`;
