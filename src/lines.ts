// Seven lines the size of the text about the sun and the moon: the moon tonight, the golden hour,
// your shadow, the next solstice, how long ago in sunsets, the time somewhere else, and the sun's own noon.
// Nothing is fetched for any of them.
import { goldenHour, lightSince, moonNow, shadowAt, solarNoon, solsticeAhead, type GoldenHour, type LightSince, type MoonNow, type Shadow, type SolarNoon, type SolsticeAhead } from "./almanac.js";
import { css, dateText, mix } from "./element.js";
import { moonAt, moonHeight } from "./luna.js";
import { HILL, SolvarvPill, backdrop, hill, skyArt, type Line } from "./pill.js";
import { moonArt, skyAt, zoneKnown, zonePlace, type SkyPart } from "./sky.js";
import { DAY, clockTime, duration, sunAltitude, sunDay, wallClock, zoneOffset, type Place } from "./sun.js";
import type { Tones } from "./tone.js";

const n = (v: number) => +v.toFixed(2);
const rough = (altitude: number) => Math.round(altitude * 2) / 2;
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

abstract class Almanac<D> extends SolvarvPill<D> {
  /** A clock time at the place: "15:12". */
  protected clock(ms: number): string {
    return clockTime(wallClock(ms, this.timezone).minute);
  }
  /** A date at the place: "24 Dec", with the year when it is another one than the moment's. */
  protected date(ms: number): string {
    const year = (at: number) => dateText(at, "en", { year: "numeric", timeZone: this.timezone });
    return dateText(ms, this.locale, { day: "numeric", month: "short", timeZone: this.timezone, ...(year(ms) === year(Date.now()) ? {} : { year: "numeric" }) }).replaceAll(" ", "&nbsp;");
  }
  /** The sky at a moment and a place, with the moon when it is up. */
  protected sky(t: Tones, at = this.moment, place: Place = this.place): string {
    return skyArt(t, this.inks, { altitude: rough(sunAltitude(at, place.lat, place.lon)), moon: moonHeight(at, place.lat, place.lon) > 0 ? n(moonAt(at).age) : null, south: place.lat < 0 });
  }
}

/** A line the size of the text: the moon right now, with its name, how much of it is lit, if it is
 *  up, and when it is next full or new.
 *
 * @fires {CustomEvent<MoonNow>} solvarv-phase - When it is first known, and when it changes.
 */
export class SolvarvMoonChip extends Almanac<MoonNow> {
  protected readonly tells = "solvarv-phase";

  get moon(): MoonNow {
    return moonNow(this.moment, this.place);
  }

  protected say(t: Tones): Line<MoonNow> {
    const m = this.moon;
    const where = m.up ? (m.turns ? `up until ${this.clock(m.turns)}` : "up all day and night") : m.turns ? `rises ${this.at(m.turns)}` : "down all day and night";
    const text = `<b>${m.name}</b>, ${Math.round(m.lit * 100)}% lit, ${where}. ${m.next.full ? "Full" : "New"} on ${this.date(m.next.at)}.`;
    // Up, it stands in the sky. Down, it is half behind the ground.
    const art = `${backdrop(t, rough(sunAltitude(this.moment, this.lat, this.lon)))}<g transform="translate(27 ${m.up ? 16 : 31})">${moonArt(n(m.age), 10.5, { moon: css(t.moon), sea: css(t.sea), shade: css(t.shade) }, this.lat < 0)}</g><path d="${HILL}" fill="${css(hill(t, this.inks))}"/>`;
    // The event tells of the moon, not of each minute of it.
    return { text, art, detail: { ...m, age: n(m.age), turns: m.turns && Math.round(m.turns / 60_000) * 60_000, next: { ...m.next, at: Math.round(m.next.at / 3_600_000) * 3_600_000 } } };
  }
}

/** A line the size of the text: the golden hour that is or comes next, and the blue hour next to it.
 *
 * @fires {CustomEvent<GoldenHour>} solvarv-golden - When it is first known, and when it changes.
 */
export class SolvarvGolden extends Almanac<GoldenHour> {
  protected readonly tells = "solvarv-golden";

  get golden(): GoldenHour {
    return goldenHour(this.moment, this.place);
  }

  protected say(t: Tones): Line<GoldenHour> {
    const g = this.golden, { golden, blue } = g;
    const altitude = sunAltitude(this.moment, this.lat, this.lon);
    const when = (ms: number) => this.at(ms).replace("at ", "");
    const text = g.now === "blue" ? `<b>Blue hour now</b>, until ${this.clock(blue?.to ?? 0)}${golden ? `, then golden until ${this.clock(golden.to)}` : ""}.`
      : !golden ? `<b>No golden hour</b> today, the sun stays ${altitude > 0 ? "up" : "down"}.`
      : g.now === "golden" ? `<b>Golden hour now</b>, until ${this.clock(golden.to)}${blue && g.evening ? `, then blue until ${this.clock(blue.to)}` : ""}.`
      : `<b>Golden hour</b> ${when(golden.from)} to ${this.clock(golden.to)}${!blue ? "" : g.evening ? `, then blue until ${this.clock(blue.to)}` : `, blue from ${this.clock(blue.from)}`}.`;
    // The picture is of the light it speaks of: the low sun, or the sky after it. The sun is as low
    // as it is when the hour is on, and it stands to the left in the morning and to the right in the evening.
    const art = skyArt(t, this.inks, { altitude: g.now === "blue" ? -5 : g.now === "golden" ? rough(Math.max(-2, altitude)) : golden ? 2.5 : rough(altitude), stars: 0, x: golden && !g.evening ? 19 : 36 });
    const minute = (s: typeof golden) => s && { from: Math.round(s.from / 60_000) * 60_000, to: Math.round(s.to / 60_000) * 60_000 };
    return { text, art, detail: { ...g, golden: minute(golden), blue: minute(blue) } };
  }
}

/** A line the size of the text: how long your shadow is right now, and which way it falls. With
 *  `height` it is in metres.
 *
 * @attr {number} height - How tall what casts the shadow is, in metres. Left out, the length is told in times its height.
 * @fires {CustomEvent<Shadow>} solvarv-shadow - When it is first known, and when it changes.
 */
export class SolvarvShadow extends Almanac<Shadow> {
  static override observedAttributes = [...SolvarvPill.observedAttributes, "height"];
  protected readonly tells = "solvarv-shadow";

  get shadow(): Shadow {
    return shadowAt(this.moment, this.place);
  }

  protected say(t: Tones): Line<Shadow> {
    const s = this.shadow, tall = this.number("height", NaN, 10_000);
    const size = (v: number) => (v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".0", ""));
    const long = s.length ?? 0;
    const text = s.length === null ? "<b>No shadow</b>, the sun is down."
      : s.altitude < 1.5 ? `<b>A shadow without end</b>, to the ${s.side}.`
      : tall > 0 ? `<b>A shadow of ${size(long * tall)}&nbsp;m</b>, to the ${s.side}.`
      : long < 0.05 ? "<b>No shadow to speak of</b>, the sun is overhead."
      : long < 0.95 ? `<b>A short shadow</b>, ${size(long)} times your height, to the ${s.side}.`
      : long < 1.05 ? `<b>Your shadow is as long as you</b>, to the ${s.side}.`
      : `<b>Your shadow is ${size(long)} times your height</b>, to the ${s.side}.`;
    const altitude = rough(s.altitude), ground = mix(hill(t, this.inks), t.sky(0.8), 0.5);
    const reach = Math.min(34, long * 7), y = n(30 - Math.sqrt(Math.min(1, Math.max(0, altitude) / 60)) * 21);
    const art = `${backdrop(t, altitude)}${s.length === null ? "" : `<circle cx="40" cy="${y}" r="4" fill="${css(t.sun)}"/>`}<path d="M0 30H54V38H0Z" fill="${css(ground)}"/>
      ${s.length === null ? "" : `<path d="M29 31.2L${n(30.6 - reach)} 36.4H${n(27 - reach)}L29 30.2Z" fill="${css(hill(t, this.inks), 0.8)}"/>`}
      <path d="M28.2 31V20.5a1.8 1.8 0 0 1 3.6 0V31Z" fill="${css(hill(t, this.inks))}"/><circle cx="30" cy="16.4" r="2.1" fill="${css(hill(t, this.inks))}"/>`;
    return { text, art, // To the whole degree, so that it tells of a new shadow and not of every minute.
      detail: { ...s, altitude: Math.round(s.altitude), length: s.length === null ? null : +s.length.toFixed(1), toward: s.toward === null ? null : Math.round(s.toward) } };
  }
}

/** A line the size of the text: how many days it is to the longest or the shortest day of the year,
 *  and how much light that day has. The picture is the light of the year, with today on it.
 *
 * @fires {CustomEvent<SolsticeAhead>} solvarv-solstice - When it is first known, and when it changes.
 */
export class SolvarvSolstice extends Almanac<SolsticeAhead> {
  protected readonly tells = "solvarv-solstice";
  #year = { key: "", light: [] as number[] };

  get solstice(): SolsticeAhead {
    return solsticeAhead(this.moment, this.place);
  }

  protected say(t: Tones): Line<SolsticeAhead> {
    const s = this.solstice, { place } = this;
    const which = s.longest ? "longest" : "shortest";
    const light = s.daylight <= 0 ? "no daylight" : s.daylight >= 1440 ? "light all day" : `${duration(s.daylight).replaceAll(" ", "&nbsp;")} of light`;
    // By the equator no day is longer than another to speak of.
    const text = s.swing < 10 ? `<b>${s.days === 0 ? "The solstice is today" : s.days === 1 ? "The solstice is tomorrow" : `${s.days} days to the solstice`}</b>, but the days are all as long here, ${light.replace(" of light", "")}.`
      : `<b>${s.days === 0 ? `The ${which} day is today` : s.days === 1 ? `The ${which} day is tomorrow` : `${s.days} days to the ${which} day`}</b>, ${light}.`;

    // The light of each fortnight of the year, from January to December. Worked out once a year and place.
    const today = wallClock(this.moment, place.timeZone).day;
    const first = Math.floor(Date.UTC(new Date(today * DAY).getUTCFullYear(), 0, 1) / DAY);
    const key = [first, place.lat, place.lon, place.timeZone].join();
    if (this.#year.key !== key) this.#year = { key, light: Array.from({ length: 27 }, (_, i) => sunDay(first + i * 14, place).daylight) };
    // Only the middle of the picture is sure to show when the line wraps, so the year is drawn there.
    const x = (day: number) => n(15 + ((day - first) / 364) * 23), y = (minutes: number) => n(32 - (minutes / 1440) * 25);
    const curve = this.#year.light.map((minutes, i) => `${x(first + i * 14)} ${y(minutes)}`).join("L");
    const ink = hill(t, this.inks);
    const art = `${backdrop(t, rough(sunAltitude(this.moment, this.lat, this.lon)))}<path d="M15 33L${curve}L38 33Z" fill="${css(t.sun, 0.55)}"/><path d="M0 32.5H54V38H0Z" fill="${css(ink)}"/>
      <path d="M${x(first + ((((s.day - first) % 365) + 365) % 365))} 33V${n(y(s.daylight) - 3)}" stroke="${css(ink, 0.7)}" stroke-width="1" stroke-dasharray="1.6 1.4"/><circle cx="${x(today)}" cy="${y(sunDay(today, place).daylight)}" r="2.3" fill="${css(t.sun)}" stroke="${css(ink)}" stroke-width="1"/>`;
    return { text, art, detail: s };
  }
}

/** A line the size of the text: how long ago a moment was, counted in what the sky has done since:
 *  sunsets, full moons or winters. The picture is the sky as it was then. `time` is the moment.
 *
 * @fires {CustomEvent<LightSince>} solvarv-since - When it is first known, and when it changes.
 */
export class SolvarvSince extends Almanac<LightSince> {
  protected readonly tells = "solvarv-since";

  get since(): LightSince {
    return lightSince(this.moment, Date.now(), this.place);
  }

  protected say(t: Tones): Line<LightSince> {
    const s = this.since;
    const count = s.winters >= 2 ? plural(s.winters, "winter")
      : (s.moons ?? 0) >= 2 ? plural(s.moons!, "full moon")
      // Where the sun stays up or down for weeks, its sunsets are not the days.
      : s.sunsets && Math.abs(s.sunsets - s.days) <= 1 ? plural(s.sunsets, "sunset")
      // Where the sun does not set for weeks, the days are still counted.
      : s.days >= 2 ? plural(s.days, "day")
      : s.sunrises ? plural(s.sunrises, "sunrise") : "";
    const long = s.minutes < 60 ? `${Math.round(s.minutes / 5) * 5} min` : plural(Math.round(s.minutes / 60), "hour");
    const text = !count ? (s.minutes < 10 ? "<b>Just now</b>, in the same light." : `<b>${s.ahead ? `In ${long}` : `${long} ago`}</b>, the same ${s.light ? "day" : "night"}.`) : `<b>${s.ahead ? `In ${count}` : `${count[0]!.toUpperCase()}${count.slice(1)} ago`}</b>, ${s.days >= 1 ? this.date(this.moment) : `at ${this.clock(this.moment)}`}.`;
    // As coarse as the words, so that it tells of a change and not of every minute.
    return { text, art: this.sky(t), detail: { ...s, minutes: s.minutes < 60 ? Math.round(s.minutes / 5) * 5 : Math.round(s.minutes / 60) * 60 } };
  }
}

export type ZoneTime = {
  name: string;
  /** The time there, as "23:40" and as minutes after midnight. */
  time: string;
  minute: number;
  /** The light there. Null when the place is only guessed from a time zone that is not in the list. */
  part: SkyPart | null;
  /** False when `timezone` is not a time zone. Then the rest is not to be used. */
  valid: boolean;
  /** How many minutes their clock is ahead of yours. Negative when it is behind. */
  ahead: number;
  /** 1 when it is already tomorrow there, -1 when it is still yesterday. */
  day: -1 | 0 | 1;
};

/** A line the size of the text: the time at another place, the light there, and how far its clock is
 *  from yours. `timezone` is theirs. Without `lat` and `lon` the place is guessed from the zone.
 *
 * @attr {string} name - What to call the place. Default the city in the name of the time zone.
 * @attr {string} from - Your own time zone. Default the one of the browser.
 * @fires {CustomEvent<ZoneTime>} solvarv-zone - When it is first known, and when it changes.
 */
export class SolvarvZoneChip extends Almanac<ZoneTime> {
  static override observedAttributes = [...SolvarvPill.observedAttributes, "name", "from"];
  protected readonly tells = "solvarv-zone";

  /** Where it is about: the place given, or about where the time zone is. */
  get there(): Place {
    if (this.#placed) return this.place;
    // A zone the list does not have is only known by its clock, so the light is that of the clock: the equator's.
    const guess = zonePlace(this.timezone);
    return zoneKnown(this.timezone) ? guess : { ...guess, lat: 0 };
  }
  get #placed() { return this.hasAttribute("lat") && this.hasAttribute("lon"); }

  get #valid(): boolean {
    const raw = this.getAttribute("timezone");
    if (!raw) return true;
    try { zoneOffset(0, raw); return true; } catch { return false; }
  }

  get zone(): ZoneTime {
    const { moment, timezone } = this;
    let from = this.getAttribute("from") || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    try { zoneOffset(moment, from); } catch { from = "UTC"; }
    const sky = skyAt(moment, this.there), here = wallClock(moment, from), there = wallClock(moment, timezone);
    return {
      name: this.getAttribute("name") || timezone.split("/").at(-1)!.replaceAll("_", " "),
      time: sky.time, minute: Math.floor(there.minute), part: this.#placed || zoneKnown(timezone) ? sky.part : null,
      valid: this.#valid,
      ahead: Math.round((zoneOffset(moment, timezone) - zoneOffset(moment, from)) / 60_000),
      day: Math.sign(there.day - here.day) as -1 | 0 | 1,
    };
  }

  protected say(t: Tones): Line<ZoneTime> {
    // A zone that is none would read as Stockholm, which is worse than saying so.
    if (!this.#valid) return { text: `<b>Unknown time zone</b>, ${safe(this.getAttribute("timezone") ?? "")}.`, art: backdrop(t, 0), detail: null };
    const z = this.zone;
    const apart = z.ahead ? `${duration(Math.abs(z.ahead)).replaceAll(" ", "&nbsp;")} ${z.ahead > 0 ? "ahead of" : "behind"} you` : "the same time as you";
    const text = `<b>${safe(z.name)}, ${z.time}</b>${z.day ? ` ${z.day > 0 ? "tomorrow" : "yesterday"}` : ""}${z.part ? `, ${z.part}` : ""}, ${apart}.`;
    return { text, art: this.sky(t, this.moment, this.there), detail: z };
  }
}

/** A line the size of the text: when the sun is highest today, and how far that is from twelve on the clock.
 *
 * @fires {CustomEvent<SolarNoon>} solvarv-noon - When it is first known, and when it changes.
 */
export class SolvarvNoon extends Almanac<SolarNoon> {
  protected readonly tells = "solvarv-noon";

  get noon(): SolarNoon {
    return solarNoon(this.moment, this.place);
  }

  protected say(t: Tones): Line<SolarNoon> {
    const s = this.noon, off = Math.abs(s.late);
    const text = s.altitude <= 0 ? `<b>The sun is nearest at ${clockTime(s.minute)}</b>, still under the horizon.` : `<b>The sun is highest at ${clockTime(s.minute)}</b>, ${off < 1 ? "right on twelve" : `${duration(off).replaceAll(" ", "&nbsp;")} ${s.late > 0 ? "after" : "before"} twelve`}.`;
    // The sun at the top of the way it goes that day.
    const top = n(30 - Math.sqrt(Math.min(1, Math.max(0, s.altitude) / 60)) * 21);
    const way = s.altitude > 0 ? `<path d="M2 31Q36 ${n(2 * top - 31)} 70 31" fill="none" stroke="${css(t.sun, 0.6)}" stroke-width="1" stroke-dasharray="1.8 1.8"/>` : "";
    const art = skyArt(t, this.inks, { altitude: rough(s.altitude), stars: 0 }).replace("<path d=\"" + HILL, `${way}<path d="${HILL}`);
    return { text, art, detail: { ...s, at: Math.round(s.at / 60_000) * 60_000 } };
  }
}
