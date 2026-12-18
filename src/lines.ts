// Three lines the size of the text about the sun and the moon: the moon tonight, the golden hour,
// and the time somewhere else.
// Nothing is fetched for any of them.
import { goldenHour, moonNow, type GoldenHour, type MoonNow } from "./almanac.js";
import { css, dateText } from "./element.js";
import { moonAt, moonHeight } from "./luna.js";
import { HILL, SolvarvPill, backdrop, hill, skyArt, type Line } from "./pill.js";
import { moonArt, skyAt, zoneKnown, zonePlace, type SkyPart } from "./sky.js";
import { clockTime, duration, sunAltitude, wallClock, zoneOffset, type Place } from "./sun.js";
import type { Tones } from "./tone.js";

const n = (v: number) => +v.toFixed(2);
const rough = (altitude: number) => Math.round(altitude * 2) / 2;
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
 * @tag solvarv-moon-chip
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
 * @tag solvarv-golden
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
 * @tag solvarv-zone-chip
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
