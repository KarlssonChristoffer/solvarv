import { SolvarvAurora } from "./aurora.js";
import { SolvarvAuroraChip } from "./chip.js";
import { SolvarvClock } from "./clock.js";
import { SolvarvDay } from "./day.js";
import { SolvarvDaylight } from "./daylight.js";
import { define } from "./element.js";
import { SolvarvEarth } from "./earth.js";
import { SolvarvFavicon } from "./favicon.js";
import { SolvarvMonth } from "./month.js";
import { SolvarvMoon } from "./moon.js";
import { SolvarvTeam } from "./team.js";
import { SolvarvTheme } from "./theme.js";
import { SolvarvWhen } from "./when.js";
import { SolvarvYear } from "./year.js";

define("solvarv-day", SolvarvDay);
define("solvarv-clock", SolvarvClock);
define("solvarv-year", SolvarvYear);
define("solvarv-moon", SolvarvMoon);
define("solvarv-earth", SolvarvEarth);
define("solvarv-aurora", SolvarvAurora);
define("solvarv-when", SolvarvWhen);
define("solvarv-theme", SolvarvTheme);
define("solvarv-team", SolvarvTeam);
define("solvarv-daylight", SolvarvDaylight);
define("solvarv-month", SolvarvMonth);
define("solvarv-favicon", SolvarvFavicon);
define("solvarv-aurora-chip", SolvarvAuroraChip);

declare global {
  interface HTMLElementTagNameMap {
    "solvarv-year": SolvarvYear;
    "solvarv-day": SolvarvDay;
    "solvarv-clock": SolvarvClock;
    "solvarv-moon": SolvarvMoon;
    "solvarv-earth": SolvarvEarth;
    "solvarv-aurora": SolvarvAurora;
    "solvarv-when": SolvarvWhen;
    "solvarv-theme": SolvarvTheme;
    "solvarv-team": SolvarvTeam;
    "solvarv-daylight": SolvarvDaylight;
    "solvarv-month": SolvarvMonth;
    "solvarv-favicon": SolvarvFavicon;
    "solvarv-aurora-chip": SolvarvAuroraChip;
  }
}

export {
  SolvarvAurora, SolvarvAuroraChip, SolvarvClock, SolvarvDay, SolvarvDaylight, SolvarvEarth, SolvarvFavicon,
  SolvarvMonth, SolvarvMoon, SolvarvTeam, SolvarvTheme, SolvarvWhen, SolvarvYear,
};
export type { AuroraChance } from "./chip.js";
export { change, daylightOn, type Daylight } from "./daylight.js";
export type { MonthDay } from "./month.js";
export type { Overlap } from "./team.js";
export { moonPath, nextSolstice, skyAt, skyGlyph, visitorPlace, zonePlace, type Sky, type SkyPart } from "./sky.js";
export { pageTones, weatherWord, type PageTones } from "./theme.js";
export type { AuroraSight } from "./aurora.js";
export type { DayTime } from "./day.js";
export { cloudAt, stormNow, weatherFrom, weatherNow, type Weather, type WeatherSource } from "./live.js";
export { auroraAt, type Aurora } from "./oval.js";
export type { Person } from "./earth.js";
export type { MoonPhase } from "./moon.js";
export { moonAt, moonName, nextMoon, type Moon } from "./luna.js";
export type { Moment, Selection, Summary } from "./year.js";
export * from "./sun.js";
