import { SolvarvElement, css, mix, still } from "./element.js";
import { EASE, seen, unseen, whileSeen } from "./glide.js";
import { Feed, cloudAt, stormNow, type Weather } from "./live.js";
import { auroraAt, type Aurora } from "./oval.js";
import { clockTime, dayStart, solarDay, sunAltitude, wallClock } from "./sun.js";
import { blend, toneVars, tones } from "./tone.js";

export type AuroraChance = {
  kp: number;
  /** Kp it takes to see them from here. */
  needs: number;
  /** "now": dark and strong enough. "later": strong enough, when it gets dark. "light": never dark enough tonight. "no": too weak for here. */
  chance: "now" | "later" | "light" | "no";
  /** The minute it gets dark enough, on the wall clock, when that is later tonight. */
  dark: number | null;
  facing: "north" | "south";
  /** How much of the sky clouds cover when they could be seen, 0 to 1. Null when the weather is not known. */
  cloud: number | null;
};

/** A bank of clouds in front of the lights: flat under, heaped on top. */
const CLOUDS = [[4, 13, 11, 4.2], [15, 10.5, 9, 5], [27, 13.5, 12, 4.6], [39, 11, 9.5, 5.2], [50, 14, 10, 4], [10, 21, 12, 3.6], [31, 22, 14, 3.4], [47, 20.5, 9, 3.2]]
  .map(([x, y, w, h], i) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" opacity="${i < 5 ? 0.82 : 0.6}"/>`).join("");

/** With this much of the sky covered, they are behind the clouds. */
const COVERED = 0.8;

/** What is drawn: one of the four answers, or that there is none: not yet, or not to be had. */
type Look = AuroraChance["chance"] | "wait" | "lost" | "open";

const n = (v: number) => +v.toFixed(2);

/** A curtain of light as upright rays side by side. Their feet follow a folded line, as the real ones do. */
function curtain(seed: number, foot: number, tall: number): string {
  let out = "";
  for (let x = -12; x < 66; x += 1.5) {
    const y = foot + 2.6 * Math.sin(x * 0.17 + seed) + 1.1 * Math.sin(x * 0.43 + seed * 2.3);
    const h = tall * (1 + 0.28 * Math.sin(x * 0.21 + seed * 3) + 0.16 * Math.sin(x * 1.3 + seed));
    const o = 0.5 + 0.3 * Math.sin(x * 0.19 + seed * 1.7) + 0.2 * Math.sin(x * 0.83 + seed * 4);
    if (o > 0.06) out += `<rect x="${n(x)}" y="${n(y - h)}" width="1.55" height="${n(h)}" opacity="${n(o)}"/>`;
  }
  return `<svg viewBox="0 0 54 38" preserveAspectRatio="xMidYMax slice" fill="url(#ray)">${out}</svg>`;
}

const STARS = [[7, 8, 0.6], [13, 17, 0.45], [18, 5, 0.5], [24, 12, 0.75], [31, 6, 0.45], [35, 18, 0.55], [40, 9, 0.6], [46, 15, 0.4], [28, 22, 0.4], [9, 24, 0.4]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
const down = (id: string, stops: [string, number, number?][]) =>
  `<linearGradient id="${id}" x2="0" y2="1">${stops.map(([c, at, o = 1]) => `<stop offset="${at}" style="stop-color:var(--${c})" stop-opacity="${o}"/>`).join("")}</linearGradient>`;
const round = (id: string, c: string, o: number) =>
  `<radialGradient id="${id}"><stop style="stop-color:var(--${c})" stop-opacity="${o}"/><stop offset="1" style="stop-color:var(--${c})" stop-opacity="0"/></radialGradient>`;
const SKY = '<rect width="54" height="38"';

/** Nine steps that grow, one for each Kp. */
const STEPS = `<svg viewBox="0 0 45 12">${Array.from({ length: 9 }, (_, i) => `<rect x="${i * 5 + 0.6}" y="${n(8 - i)}" width="3.8" height="${n(4 + i)}" rx="1.1"/>`).join("")}</svg>`;

/** How high the lights stand, in degrees, from how far away along the ground they are. Their feet are about 110 km up. */
function height(km: number): number {
  const turn = Math.abs(km) / 6371;
  return (Math.atan2(Math.cos(turn) - 6371 / 6481, Math.sin(turn)) * 180) / Math.PI;
}

/** A line the size of the text: if the northern lights can be seen from a place tonight. `live` takes
 *  the storm measured last by NOAA and the clouds from Open-Meteo; `kp` sets a storm, `weather` the clouds.
 *
 * @tag solvarv-aurora-chip
 */
export class SolvarvAuroraChip extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "kp", "live", "time"];
  #live: number | null = null;
  #asking = false;
  #lost = false;
  #tick: ReturnType<typeof setInterval> | undefined;
  #rest: (() => void) | undefined;
  #text = "";
  #told = "";
  #feed = new Feed(this);

  /** The weather it counts with: only the clouds matter. Set your own, `{ cloud: 0.9 }`, or use `live`. */
  get weather(): Weather | null {
    // What is asked for is of now, and says nothing of another night.
    return this.#feed.own ?? (Math.abs(this.moment - Date.now()) < 86_400_000 ? this.#feed.read() : null);
  }
  set weather(w: Partial<Weather> | null) { this.#feed.own = w; }

  get kp(): number {
    const set = this.number("kp", NaN, 9);
    return Number.isNaN(set) ? (this.#live ?? 4) : Math.max(0, set);
  }
  set kp(v: number) { this.setAttribute("kp", String(v)); }

  get moment(): number {
    const at = this.stamp();
    return Number.isFinite(at) ? at : Date.now();
  }

  get chance(): AuroraChance {
    return this.#look().chance;
  }

  #look(): { chance: AuroraChance; where: Aurora; low: number; bright: boolean } {
    const { lat, lon, kp, moment } = this;
    const where = auroraAt(lat, lon, kp);
    const strong = kp >= where.needs;
    const dark = (at: number) => sunAltitude(at, lat, lon) < -8;
    // The darkest minute of the night that is, or the one that comes, and the first dark minute before it.
    const { day } = wallClock(moment, this.timezone);
    const darkest = (night: number) => dayStart(night, this.timezone) + (solarDay(night, this.place).noon - 720) * 60_000;
    const deepest = darkest(day) > moment ? darkest(day) : darkest(day + 1);
    let when: number | null = null, at = moment;
    if (dark(deepest) && !dark(moment) && deepest > moment) {
      let a = moment, b = deepest;
      for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (dark(m)) b = m; else a = m; }
      when = Math.round(wallClock(b, this.timezone).minute);
      at = b;
    }
    const weather = this.weather;
    const bright = !dark(moment) && when === null;
    const chance = !strong ? "no" : bright ? "light" : when === null ? "now" : "later";
    return { chance: { kp, needs: Math.ceil(where.needs), chance, dark: when, facing: where.facing, cloud: weather && +cloudAt(weather, at).toFixed(2) }, where, low: sunAltitude(deepest, lat, lon), bright };
  }

  protected template() {
    return `<style>
      :host { display: inline-block; max-width: 100%; font-variant-numeric: inherit; color: inherit; }
      .chip { display: inline-flex; position: relative; box-sizing: border-box; max-width: 100%; min-height: 1.9em; padding: 0.3em 0.75em 0.3em 3.1em; border-radius: 1.1em; overflow: hidden; line-height: 1.3; text-align: start; background: color-mix(in srgb, var(--t-night) 9%, transparent); }
      .chip::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--_muted) 20%, transparent); pointer-events: none; }
      svg { display: block; }
      .sky, .sky svg, .glow { position: absolute; inset: 0; width: 100%; height: 100%; }
      .sky { width: 2.7em; overflow: hidden; }
      .sky svg { overflow: visible; }
      .glow { background: linear-gradient(90deg, color-mix(in srgb, var(--t-aurora) var(--shine), transparent) 2em, color-mix(in srgb, var(--t-aurora) 4%, transparent)); }
      .line { position: relative; min-width: 0; }
      .ghost { position: absolute; inset: 0 auto auto 0; }
      b { font-weight: 600; }
      .kp { color: var(--_muted); white-space: nowrap; }

      /* One picture for each answer, on top of each other. Only how much of each is seen changes. */
      .glow, .lights, .sky g, .fill, .mark { opacity: 0; }
      .now :is(.glow, .lights, .is-now), .later .is-later, .light .is-light, .no .stars, .now .fill, .later .fill, .light .fill, .no .fill, .mark.on { opacity: 1; }
      .later .stars, .now .stars { opacity: 0.45; }
      .covered .clouds { opacity: 1; }
      .covered.now .lights { opacity: 0.55; }
      .covered.now .clouds { fill: color-mix(in oklab, var(--t-aurora) 16%, color-mix(in oklab, var(--t-violet) 30%, var(--hill))); }
      .covered.now .glow { opacity: 0.45; }
      .covered .stars { opacity: 0.15; }
      .clouds { fill: color-mix(in oklab, var(--t-violet) 30%, var(--hill)); }
      .wait .stars, .open .stars { opacity: 0.6; }
      .lost .stars { opacity: 0.25; }
      .wait .is-wait, .open .is-wait { opacity: 0.8; }
      .stars { fill: var(--t-star); }
      .lights { position: absolute; inset: 0; transform: translateY(calc(var(--rise) * -44%)) scale(calc(0.72 + var(--rise) * 0.8)); transform-origin: 50% 80%; }
      .lights div { position: absolute; inset: 0; opacity: var(--power); }
      .sun { fill: var(--t-sun); }

      .meter { display: inline-block; position: relative; width: 2.5em; height: 0.7em; margin-inline-start: 0.1em; }
      .meter svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: color-mix(in srgb, var(--_muted) 30%, transparent); }
      .meter .fill { position: absolute; inset: 0; clip-path: inset(0 calc(100% - var(--kp) * 100%) 0 0); }
      .meter .fill svg { fill: url(#power); }
      .no .fill svg { fill: var(--_muted); }
      .mark { position: absolute; width: 1.5px; margin-left: -0.75px; inset: -0.12em auto -0.12em calc(var(--needs) * 100%); border-radius: 1px; background: currentColor; }

      @media (prefers-reduced-motion: no-preference) {
        .glow, .lights, .sky g, .fill, .mark { transition: opacity 600ms ease, transform 600ms ${EASE}, clip-path 600ms ${EASE}, left 600ms ${EASE}; }
        [data-on].now .lights :nth-child(1) { animation: sway 13s ease-in-out infinite alternate; }
        [data-on].now .lights :nth-child(2) { animation: sway 9s ease-in-out -4s infinite alternate-reverse; }
        [data-on].now .glow { animation: breathe 7s ease-in-out infinite alternate; }
        [data-on].later .hint, [data-on].wait .hint { animation: breathe 4s ease-in-out infinite alternate; }
      }
      @keyframes sway {
        0% { transform: translateX(-9%) skewX(9deg); opacity: calc(var(--power) * 0.75); }
        45% { transform: translateX(2%) skewX(-5deg) scaleY(1.12); opacity: var(--power); }
        100% { transform: translateX(10%) skewX(-12deg) scaleY(0.92); opacity: calc(var(--power) * 0.85); }
      }
      @keyframes breathe { from { opacity: 1; } to { opacity: 0.55; } }
    </style><span class="chip wait" part="chip" role="status"><span class="glow"></span><span class="sky" part="sky" aria-hidden="true"><svg viewBox="0 0 54 38" preserveAspectRatio="xMidYMax slice"><defs>${
      down("night", [["t-deep", 0], ["t-night", 1]])}${
      down("dark", [["hill", 0], ["t-deep", 0.75], ["t-night", 1]])}${
      down("dusk", [["t-deep", 0], ["t-night", 0.3], ["t-violet", 0.56], ["t-dusk", 0.82]])}${
      down("day", [["t-dusk", 0], ["t-gold", 0.45], ["t-day", 0.85]])}${
      down("ray", [["crown", 0, 0], ["crown", 0.32, 0.8], ["t-aurora", 0.68, 0.85], ["t-aurora", 0.93, 1], ["t-aurora", 1, 0]])}${
      round("green", "t-aurora", 0.6)}${round("gone", "t-gold", 0.95)}${round("faint", "t-violet", 0.9)}
      <linearGradient id="power" gradientUnits="userSpaceOnUse" x2="45"><stop offset=".3" style="stop-color:var(--green)"/><stop offset="1" style="stop-color:var(--crown)"/></linearGradient></defs>
      ${SKY} fill="url(#night)"/>
      <g class="is-wait"><ellipse class="hint" cx="27" cy="34" rx="34" ry="14" fill="url(#faint)"/></g>
      <g class="is-later">${SKY} fill="url(#dusk)"/><ellipse cx="34" cy="33" rx="22" ry="9" fill="url(#gone)"/><ellipse class="hint" cx="22" cy="14" rx="26" ry="9" fill="url(#green)"/></g>
      <g class="is-light">${SKY} fill="url(#day)"/><circle class="sun" cx="32" r="5"/></g>
      <g class="is-now">${SKY} fill="url(#dark)"/><ellipse cx="27" cy="32" rx="36" ry="13" fill="url(#green)"/></g>
      <g class="stars">${STARS}</g></svg>
      <span class="lights"><div>${curtain(1, 28, 14)}</div><div>${curtain(4.2, 31, 17)}</div></span>
      <svg viewBox="0 0 54 38" preserveAspectRatio="xMidYMax slice"><g class="clouds">${CLOUDS}</g><path d="M-9 33C4 29 13 28.4 24 31.4S44 34.6 63 30V40H-9Z" fill="var(--hill)"/></svg></span><span class="line"><span class="text"></span><span class="meter" part="meter" aria-hidden="true">${STEPS}<span class="fill">${STEPS}</span><i class="mark"></i></span></span></span>`;
  }

  override connectedCallback() {
    this.adopt("weather");
    super.connectedCallback();
    const chip = this.root.querySelector<HTMLElement>(".chip")!;
    this.#rest = whileSeen(chip);
    this.#tick = setInterval(() => {
      // Without an answer the last time, it is worth asking again.
      if (this.#lost) this.#asking = false;
      this.refresh();
    }, 5 * 60_000);
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    this.#rest?.();
    unseen(this);
    this.#told = "";
    this.#feed.stop();
    super.disconnectedCallback();
  }

  protected override ready() {
    // The steps fill up the first time they are seen. They already are full, so nothing is lost without it.
    seen(this, () => {
      if (!still()) this.root.querySelector(".fill")!.animate([{ clipPath: "inset(0 100% 0 0)" }, {}], { duration: 900, easing: EASE });
    });
  }

  #ask() {
    if (this.#asking) return;
    this.#asking = true;
    stormNow().then((kp) => {
      this.#live = kp;
      this.#lost = false;
      this.refresh();
    }, (error) => {
      console.warn(error);
      this.#lost = true;
      this.refresh();
    });
  }

  protected draw() {
    const unset = Number.isNaN(this.number("kp", NaN, 9));
    if (unset && this.hasAttribute("live")) this.#ask();
    // Without a storm set, and without one asked for, there is none to speak of.
    const given = !unset || this.hasAttribute("live");
    const known = given && (!unset || this.#live !== null);
    const { chance: c, where, low, bright } = this.#look();
    const never = where.needs > 9;
    // Where the sum says a bit over 9 it can still be wrong by a step, so it does not say never.
    // Too far away or too light a night is so in any storm, and needs no answer.
    const look: Look = known ? c.chance : never ? "no" : bright ? "light" : !given ? "open" : this.#lost ? "lost" : "wait";
    const chip = this.root.querySelector<HTMLElement>(".chip")!;
    const covered = (c.cloud ?? 0) >= COVERED && (look === "now" || look === "later");
    this.#paint(chip, look, known, where, low);
    chip.classList.toggle("covered", covered);

    const lights = this.lat < 0 ? "Southern lights" : "Northern lights", small = lights.toLowerCase();
    // A storm of 3.7 where it takes 4 is not "Kp 4, it takes 4".
    const close = look === "no" && Math.round(c.kp) >= c.needs;
    const kp = known ? ` <span class="kp">Kp&nbsp;${c.kp.toFixed(close ? 1 : 0)}</span>` : "";
    this.#write(chip, {
      // The side they are on is only worth saying when it is not the expected one.
      now: `<b>${lights} ${covered ? "behind clouds" : "now"}</b>${where.above ? ", right above" : c.facing === (this.lat < 0 ? "south" : "north") ? "" : `, to the ${c.facing}`}.${kp}`,
      later: `<b>${lights} tonight</b>, after ${clockTime(c.dark ?? 0)}${covered ? ", if the clouds part" : ""}.${kp}`,
      light: `<b>Too light</b> for ${small} tonight.${kp}`,
      no: never ? `<b>No ${small}</b> here, ${where.needs > 11 ? "too far from the pole" : "only in rare storms"}.${kp}` : `<b>No ${small}</b> here tonight.${kp}, it&nbsp;takes&nbsp;${c.needs}.`,
      wait: `<b>Looking for ${small}</b> tonight. <span class="kp">Kp …</span>`,
      open: c.needs ? `<b>${lights} here</b> take a storm of <span class="kp">Kp&nbsp;${c.needs}</span>.` : `<b>${lights} here</b> most dark nights.`,
      lost: `<b>${lights} unknown</b>, no word from NOAA. ${c.needs ? `It&nbsp;takes <span class="kp">Kp&nbsp;${c.needs}</span>.` : "Most nights have them here."}`,
    }[look]);

    // Only an answer that is known, and only when it is a new one.
    const told = JSON.stringify(c);
    if (!known || told === this.#told) return;
    this.#told = told;
    this.dispatchEvent(new CustomEvent<AuroraChance>("solvarv-chance", { detail: c, bubbles: true, composed: true }));
  }

  #paint(chip: HTMLElement, look: Look, known: boolean, where: Aurora, low: number) {
    const t = tones(this.inks), kp = known ? this.kp : 0;
    const style = chip.style;
    // On a dark page the glow is weaker, so that the quiet text still reads on it.
    const vars = `${toneVars(t)};--hill:${css(mix(t.deep, t.dark ? this.inks.surface : this.inks.ink, 0.5))};--shine:${t.dark ? 17 : 28}%;--green:${css(t.dark ? t.aurora : blend(t.aurora, this.inks.ink, 0.3))};--crown:${css(blend(t.crown, t.dusk, Math.max(0, kp - 5) / 8))}`;
    for (const one of vars.split(";")) {
      const at = one.indexOf(":");
      style.setProperty(one.slice(0, at), one.slice(at + 1));
    }
    // Half of the height for the lowest 20 degrees, where most people see them.
    style.setProperty("--rise", n(Math.sqrt(Math.max(0, height(where.away)) / 90)).toString());
    style.setProperty("--power", n(0.55 + (kp / 9) * 0.45).toString());
    style.setProperty("--kp", n(kp / 9).toString());
    style.setProperty("--needs", n(Math.min(1, where.needs / 9)).toString());
    chip.querySelector(".mark")!.classList.toggle("on", where.needs > 0 && where.needs <= 9);
    // The sun is there only when it does not set at all.
    chip.querySelector(".sun")!.setAttribute("cy", String(low > -0.8 ? n(29 - Math.min(16, low * 1.2)) : 60));
    for (const one of ["now", "later", "light", "no", "wait", "lost", "open"]) chip.classList.toggle(one, one === look);
  }

  /** New words come in as the old ones fade, and the pill glides to its new size. The same words are
   *  left alone, as a screen reader reads them out each time they are written. */
  #write(chip: HTMLElement, text: string) {
    if (text === this.#text) return;
    const first = !this.#text;
    this.#text = text;
    const line = chip.querySelector<HTMLElement>(".line")!, words = chip.querySelector<HTMLElement>(".text")!;
    const from = chip.getBoundingClientRect(), old = words.cloneNode(true) as HTMLElement, was = Math.ceil(line.getBoundingClientRect().width);
    words.innerHTML = `${text}&nbsp;`;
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
