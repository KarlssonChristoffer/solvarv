// Six lines the size of the text about the weather outside: what it is like, when the sun breaks
// through, how the sunset will look, if it is a night for stars, the UV index and the wind.
import { css, mix, type Inks } from "./element.js";
import { EASE } from "./glide.js";
import { gave, type Weather } from "./live.js";
import { moonAt, moonHeight } from "./luna.js";
import { clearUv, nextSun, starNight, sunGap, sunsetLook, uvDay, uvOn, windOf, type StarNight, type SunGap, type SunsetLook, type UvDay, type Wind } from "./outlook.js";
import { HILL, WeatherPill, backdrop, hill, skyArt, type Line, type Missing } from "./pill.js";
import { DAY, clockTime, dayStart, duration, sunAltitude, wallClock } from "./sun.js";
import type { Tones } from "./tone.js";

const n = (v: number) => +v.toFixed(2);
/** The sun's height to the half degree, so that a picture is not made anew for every minute. */
const rough = (altitude: number) => Math.round(altitude * 2) / 2;

/** How long until something, no finer than it is worth: "25 min", "2 h 10 min", "6 h". */
function soon(ms: number): string {
  const m = ms / 60_000;
  if (m < 10) return `${Math.max(1, Math.round(m))} min`;
  if (m < 60) return `${Math.round(m / 5) * 5} min`;
  return m < 180 ? duration(Math.round(m / 10) * 10) : `${Math.round(m / 60)} h`;
}

abstract class Outlook<D> extends WeatherPill<D> {
  /** The sky as it is at a moment, with the weather when there is some. */
  protected sky(t: Tones, w: Weather | null, at = this.moment, more: { cloud?: number; stars?: number; rain?: number; snowfall?: number } = {}): string {
    const { lat, lon } = this;
    return skyArt(t, this.inks, {
      altitude: rough(sunAltitude(at, lat, lon)), cloud: w?.cloud, rain: w?.rain, snowfall: w?.snowfall, snow: w?.snow,
      moon: moonHeight(at, lat, lon) > 0 ? n(moonAt(at).age) : null, south: lat < 0, ...more,
    });
  }
}

const SKIES = [[0.12, "Clear"], [0.5, "Partly cloudy"], [0.88, "Mostly cloudy"], [2, "Overcast"]] as const;
/** The weather in a word or two: what falls goes before what covers the sky. */
function words(w: Weather): string {
  if (w.snowfall > 0.05) return w.snowfall < 0.5 ? "Light snow" : w.snowfall > 3 ? "Heavy snow" : "Snow";
  if (w.rain > 0.05) return w.rain < 0.5 ? "Light rain" : w.rain > 4 ? "Heavy rain" : "Rain";
  return SKIES.find(([most]) => w.cloud < most)![1];
}
const degrees = (c: number) => `${Math.round(c) < 0 ? "−" : ""}${Math.abs(Math.round(c))}°`;

/** A line the size of the text: the weather at a place right now, and how long the sun has left, or
 *  how long until it is back. `live` asks for the weather, or set `weather` from script.
 *
 * @fires {CustomEvent<Weather>} solvarv-weather - When the weather is known, and when it is new.
 * @tag solvarv-weather-chip
 */
export class SolvarvWeatherChip extends Outlook<Weather> {
  protected readonly tells = "solvarv-weather";

  protected line(w: Weather | null, t: Tones, why: Missing): Line<Weather> {
    const art = this.sky(t, w);
    // Clouds that were not handed in are not a clear sky, and no temperature is not 0 degrees.
    const sky = w && gave(w, "cloud", "rain", "snowfall") ? words(w) : "", warm = w && Number.isFinite(w.temperature) ? degrees(w.temperature) : "";
    if (!w || (!sky && !warm)) return { text: this.unknown(why), art, detail: null };
    const next = nextSun(this.moment, this.place);
    const sun = next ? `sun ${next.rise ? "rises" : "sets"} in&nbsp;${soon(next.at - this.moment).replaceAll(" ", "&nbsp;")}` : sunAltitude(this.moment, this.lat, this.lon) > 0 ? "midnight sun" : "polar night";
    return { text: `<b>${[sky, warm].filter(Boolean).join(", ")}</b>, ${sun}.`, art, detail: w };
  }
}

/** A line the size of the text: when the sun is next up and through the clouds, within a day. It
 *  counts the sun as through with half the sky or less covered.
 *
 * @fires {CustomEvent<SunGap>} solvarv-gap - When the answer is known, and when it changes.
 * @tag solvarv-gap
 */
export class SolvarvGap extends Outlook<SunGap> {
  protected readonly tells = "solvarv-gap";

  /** The answer, or null without weather. */
  get gap(): SunGap | null {
    const w = this.weather;
    return w && gave(w, "cloud") ? sunGap(w, this.moment, this.place) : null;
  }

  protected line(w: Weather | null, t: Tones, why: Missing): Line<SunGap> {
    const g = this.gap;
    if (!g) return { text: this.unknown(why), art: this.sky(t, w), detail: null };
    const text = {
      out: g.until === null ? "<b>Sun out</b> all day." : g.ends === "sunset" ? `<b>Sun out</b> until it sets ${this.at(g.until)}.` : `<b>Sun out</b> until ${this.at(g.until, true).replace("around", "about")}, then clouds.`,
      later: g.rise ? `<b>Sun from sunrise</b> ${this.at(g.at ?? 0)}.` : `<b>Sun breaks through</b> ${this.at(g.at ?? 0, true)}.`,
      none: "<b>No sun in sight</b> for the next day.",
      down: "<b>No sun today</b>, it stays under the horizon.",
    }[g.sun];
    // The picture is of the moment the sun is through, as that is what the line is about.
    const at = g.sun === "later" && g.at ? g.at + (g.rise ? 40 * 60_000 : 0) : this.moment;
    return { text, art: this.sky(t, w, at, g.sun === "later" ? { cloud: Math.min(w!.cloud, 0.3), rain: 0, snowfall: 0 } : {}), detail: g };
  }
}

/** The evening sky with the sun on the horizon: as much colour as the sunset is hoped to have, clouds
 *  that catch the light high up, and a dark bank of them low down. */
function sunsetArt(t: Tones, inks: Inks, s: Pick<SunsetLook, "look" | "score" | "high" | "low">): string {
  const dull = { vivid: 0, fine: 0.2, clear: 0.12, pale: 0.5, grey: 0.82, none: 0 }[s.look];
  const of = (c: [number, number, number]) => {
    const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return css(mix(c, mix([y, y, y], t.violet, 0.25), dull));
  };
  const streaks = [[14, 8, 15, 1.7], [38, 12.5, 14, 1.5], [22, 17, 17, 1.4], [44, 20, 11, 1.2], [9, 21.5, 10, 1.1]].slice(0, Math.round(s.high * 5));
  const bank = [[8, 27.5, 14, 3.6], [30, 28.5, 16, 3.2], [49, 27, 12, 3.8]];
  return `<defs><linearGradient id="eve" x2="0" y2="1"><stop stop-color="${of(mix(t.night, t.violet, 0.35))}"/><stop offset=".5" stop-color="${of(t.dusk)}"/><stop offset=".86" stop-color="${of(t.gold)}"/></linearGradient><radialGradient id="set"><stop stop-color="${css(t.sun, 0.95)}"/><stop offset="1" stop-color="${css(t.gold, 0)}"/></radialGradient></defs>
    <rect width="54" height="38" fill="url(#eve)"/><g opacity="${n(1 - dull * 0.9)}"><circle cx="30" cy="31" r="15" fill="url(#set)"/><circle cx="30" cy="31" r="5" fill="${css(t.sun)}"/></g>
    <g fill="${of(mix(t.gold, t.sun, 0.45))}" opacity="${n(0.55 + s.score * 0.4)}">${streaks.map(([x, y, w, h]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"/>`).join("")}</g>
    <g fill="${css(mix(t.deep, t.violet, 0.5))}" opacity="${n(Math.min(1, s.low * 1.15))}">${bank.map(([x, y, w, h]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"/>`).join("")}</g><path d="${HILL}" fill="${css(hill(t, inks))}"/>`;
}

/** A line the size of the text: how the next sunset will look, by a rule of thumb. High clouds catch
 *  the light, low ones hide it. Without weather it only says when the sun sets.
 *
 * @fires {CustomEvent<SunsetLook>} solvarv-sunset - When the answer is known, and when it changes.
 * @tag solvarv-sunset-chip
 */
export class SolvarvSunsetChip extends Outlook<SunsetLook> {
  protected readonly tells = "solvarv-sunset";

  /** The answer, or null without weather. */
  get sunset(): SunsetLook | null {
    const w = this.weather;
    return w && gave(w, "cloud") ? sunsetLook(w, this.moment, this.place) : null;
  }

  protected line(w: Weather | null, t: Tones, why: Missing): Line<SunsetLook> {
    const set = nextSun(this.moment, this.place, "set");
    if (!set) {
      const up = sunAltitude(this.moment, this.lat, this.lon) > 0;
      return { text: `<b>No sunset</b> today, the sun stays ${up ? "up" : "down"}.`, art: this.sky(t, w), detail: this.sunset };
    }
    const when = this.at(set.at);
    if (!w || !gave(w, "cloud")) return { text: `<b>Sunset</b> ${when}${!w && why === "wait" ? ", looking at the clouds …" : ", weather unknown."}`, art: sunsetArt(t, this.inks, { look: "fine", score: 0.4, high: 0, low: 0 }), detail: null };
    const s = sunsetLook(w, this.moment, this.place);
    const why2 = { vivid: ", clouds to catch the light", fine: "", pale: ", little colour", clear: ", under a bare sky", grey: ", behind low clouds", none: "" }[s.look];
    // Clouds of an unknown height are only a chance of colour.
    const hope = !s.layers && (s.look === "vivid" || s.look === "fine");
    return { text: `<b>${hope ? "A chance of a" : "A"} ${s.look} sunset</b> ${when}${hope ? "" : why2}.`, art: sunsetArt(t, this.inks, s), detail: s };
  }
}

/** A line the size of the text: if tonight is a night for stars. It counts how dark it gets, the
 *  clouds then, and the moon. Without weather it answers for a clear sky.
 *
 * @fires {CustomEvent<StarNight>} solvarv-stars - When the answer is known, and when it changes.
 * @tag solvarv-stars-chip
 */
export class SolvarvStarsChip extends Outlook<StarNight> {
  protected readonly tells = "solvarv-stars";

  get stars(): StarNight {
    return starNight(this.#clouds(this.weather), this.moment, this.place);
  }
  /** Weather without its clouds says nothing of the stars. */
  #clouds(w: Weather | null) { return w && gave(w, "cloud") ? w : null; }

  protected line(w: Weather | null, t: Tones, why: Missing): Line<StarNight> {
    if (!w && why === "wait") return { text: this.unknown(why), art: this.sky(t, w), detail: null };
    w = this.#clouds(w);
    const s = starNight(w, this.moment, this.place);
    const when = s.when === "now" ? "now" : `after ${clockTime(wallClock(s.dark ?? 0, this.timezone).minute)}`;
    const clear = s.cloud === null ? ", if it is clear" : "";
    const text = s.when === "never" ? "<b>Too light</b> for stars tonight."
      : s.stars === "none" ? "<b>Stars behind clouds</b> tonight."
      : s.stars === "many" ? `<b>A sky full of stars</b> ${when}${clear}.`
      : (s.cloud ?? 0) >= 0.3 ? `<b>Some stars</b> ${when}, between the clouds.`
      : `<b>A moonlit night</b>, only the bright stars ${when}${clear}.`;
    const art = this.sky(t, w, s.dark ?? this.moment, { cloud: s.cloud ?? 0, stars: s.stars === "many" ? 1 : s.stars === "some" ? 0.5 : 0.2 });
    return { text, art, detail: s };
  }
}

/** A line the size of the text: the UV index now, and where it is going in what is left of the day.
 *  The picture is the day: the index under a clear sky as a line, and what is expected filled in.
 *  Without weather it is worked out from the sun's height alone, for a clear sky.
 *
 * @fires {CustomEvent<UvDay>} solvarv-uv - When the answer is known, and when it changes.
 * @tag solvarv-uv
 */
export class SolvarvUv extends Outlook<UvDay> {
  protected readonly tells = "solvarv-uv";

  get uv(): UvDay {
    return uvDay(this.weather, this.moment, this.place);
  }

  protected line(w: Weather | null, t: Tones, why: Missing): Line<UvDay> {
    const { moment, place, lat, lon } = this;
    const altitude = sunAltitude(moment, lat, lon);
    if (!w && why === "wait") return { text: this.unknown(why), art: backdrop(t, rough(altitude)), detail: null };
    const u = uvDay(w, moment, place);
    const now = Math.round(u.uv), top = Math.round(u.peak);
    const ahead = u.peakAt && top > now ? `, rising to ${top} by ${this.at(u.peakAt, true).replace("around ", "")}` : u.until ? `, under 3 from ${this.at(u.until, true).replace("around ", "")}` : "";
    // A figure that is worked out says so: for a clear sky without weather, else from the sun and the clouds.
    const how = !u.guess || !top ? "" : w && gave(w, "cloud") ? ", by the sun and the clouds" : ", if it is clear";
    const text = altitude <= 0 && !top ? "<b>UV 0</b>, the sun is down." : `<b>UV ${now}, ${u.level}</b>${ahead}${how}.`;

    // The whole day from midnight to midnight, a point each half hour. 11 and more reaches the top.
    const start = dayStart(wallClock(moment, place.timeZone).day, place.timeZone);
    // Only the middle of the picture is sure to show when the line wraps, so the day is drawn there.
    const x = (at: number) => n(14 + ((at - start) / DAY) * 26), y = (uv: number) => n(33 - (Math.min(uv, 11) / 11) * 27);
    const times = Array.from({ length: 49 }, (_, i) => start + (i * DAY) / 48);
    const clear = times.map((at) => `${x(at)} ${y(clearUv(sunAltitude(at, lat, lon), lat))}`).join("L");
    const rest = [moment, ...times.filter((at) => at > moment)];
    const filled = `M${x(moment)} 33L${rest.map((at) => `${x(at)} ${y(at === moment ? u.uv : uvOn(w, at, place))}`).join("L")}L40 33Z`;
    const ink = { low: t.sun, moderate: t.gold, high: t.dusk, "very high": mix(t.dusk, t.crown, 0.55), extreme: t.crown }[u.level];
    const art = `${backdrop(t, rough(altitude), w?.cloud)}<path d="M14 33L${clear}L40 33Z" fill="${css(t.sun, 0.16)}"/><path d="${filled}" fill="${css(ink, 0.9)}"/><path d="M${clear}" fill="none" stroke="${css(t.sun, 0.7)}" stroke-width=".9" stroke-linejoin="round"/>
      <path d="M0 33H54V38H0Z" fill="${css(hill(t, this.inks))}"/><circle cx="${x(moment)}" cy="${y(u.uv)}" r="2.3" fill="${css(t.sun)}" stroke="${css(hill(t, this.inks))}" stroke-width="1"/>`;
    return { text, art, detail: u };
  }
}

const UNITS = { ms: [1, "m/s"], kmh: [3.6, "km/h"], mph: [2.23694, "mph"], kn: [1.94384, "kn"] } as const;

/** A line the size of the text: the wind, with its name on Beaufort's scale, the side it comes from
 *  and its speed. The arrow points the way the wind blows, and the ring fills with its strength.
 *
 * @attr {"ms" | "kmh" | "mph" | "kn"} unit - What the speed is written in. Default `ms`, metres a second.
 * @fires {CustomEvent<Wind>} solvarv-wind - When the wind is known, and when it changes.
 * @tag solvarv-wind
 */
export class SolvarvWind extends Outlook<Wind> {
  static override observedAttributes = [...WeatherPill.observedAttributes, "unit"];
  protected readonly tells = "solvarv-wind";
  #turn = 0;
  protected override readonly look = `
    .needle, .needle g { transform-box: view-box; transform-origin: 27px 19px; }
    .needle { transform: rotate(var(--turn, 0deg)); }
    @media (prefers-reduced-motion: no-preference) {
      .needle { transition: transform 900ms ${EASE}; }
      [data-on] .needle g { animation: sway var(--pace, 4s) ease-in-out infinite alternate; }
    }
    @keyframes sway { from { transform: rotate(calc(var(--sway, 0deg) * -1)); } to { transform: rotate(var(--sway, 0deg)); } }`;

  /** The wind, or null without weather. */
  get wind(): Wind | null {
    const w = this.weather;
    return w && gave(w, "wind") ? windOf(w) : null;
  }

  protected line(w: Weather | null, t: Tones, why: Missing): Line<Wind> {
    const altitude = rough(sunAltitude(this.moment, this.lat, this.lon));
    const back = backdrop(t, altitude, w?.cloud);
    // No wind handed in is not a calm day.
    if (!w || !gave(w, "wind")) return { text: this.unknown(why), art: back, detail: null };
    const wind = windOf(w);
    const [times, unit] = UNITS[this.getAttribute("unit") as keyof typeof UNITS] ?? UNITS.ms;
    const speed = (v: number) => Math.max(1, Math.round(v * times));
    const text = wind.force === 0 ? "<b>Calm</b>, no wind to speak of."
      : `<b>${wind.name}</b>${wind.side ? ` from the ${wind.side}` : ""}, <span class="soft">${speed(wind.speed)}&nbsp;${unit}${wind.gust ? `, gusts&nbsp;${speed(wind.gust)}` : ""}</span>.`;
    // The arrow goes the short way round to where the wind blows.
    if (wind.from !== null) this.#turn += ((((wind.from + 180 - this.#turn) % 360) + 540) % 360) - 180;
    const round = 2 * Math.PI * 11.5, line = css(t.sun, 0.92);
    const art = `${back}<circle cx="27" cy="19" r="11.5" fill="${css(t.deep, 0.18)}" stroke="${css(t.sun, 0.35)}" stroke-width="1.6"/>
      <circle cx="27" cy="19" r="11.5" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="${n((wind.force / 12) * round)} ${n(round)}" transform="rotate(-90 27 19)"/>
      ${wind.from === null ? `<circle cx="27" cy="19" r="2.2" fill="${line}"/>` : `<g class="needle"><g><path d="M27 10l4.3 7h-2.9v9.2h-2.8V17h-2.9z" fill="${line}"/></g></g>`}`;
    return { text, art, detail: wind, vars: { "--turn": `${n(this.#turn)}deg`, "--sway": `${n(Math.min(9, 1 + wind.force))}deg`, "--pace": `${n(4.5 / (1 + wind.force / 3))}s` } };
  }
}
