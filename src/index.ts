import { SolvarvAurora } from "./aurora.js";
import { SolvarvAuroraChip } from "./chip.js";
import { SolvarvClock } from "./clock.js";
import { SolvarvDay } from "./day.js";
import { SolvarvDaylight } from "./daylight.js";
import { define } from "./element.js";
import { SolvarvEarth } from "./earth.js";
import { SolvarvFavicon } from "./favicon.js";
import { SolvarvGolden, SolvarvMoonChip, SolvarvNoon, SolvarvShadow, SolvarvSince, SolvarvSolstice, SolvarvZoneChip } from "./lines.js";
import { SolvarvMonth } from "./month.js";
import { SolvarvMoon } from "./moon.js";
import { SolvarvTeam } from "./team.js";
import { SolvarvTheme } from "./theme.js";
import { SolvarvGap, SolvarvStarsChip, SolvarvSunsetChip, SolvarvUv, SolvarvWeatherChip, SolvarvWind } from "./weather.js";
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
define("solvarv-weather-chip", SolvarvWeatherChip);
define("solvarv-gap", SolvarvGap);
define("solvarv-sunset-chip", SolvarvSunsetChip);
define("solvarv-stars-chip", SolvarvStarsChip);
define("solvarv-uv", SolvarvUv);
define("solvarv-wind", SolvarvWind);
define("solvarv-moon-chip", SolvarvMoonChip);
define("solvarv-golden", SolvarvGolden);
define("solvarv-shadow", SolvarvShadow);
define("solvarv-solstice", SolvarvSolstice);
define("solvarv-since", SolvarvSince);
define("solvarv-zone-chip", SolvarvZoneChip);
define("solvarv-noon", SolvarvNoon);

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
    "solvarv-weather-chip": SolvarvWeatherChip;
    "solvarv-gap": SolvarvGap;
    "solvarv-sunset-chip": SolvarvSunsetChip;
    "solvarv-stars-chip": SolvarvStarsChip;
    "solvarv-uv": SolvarvUv;
    "solvarv-wind": SolvarvWind;
    "solvarv-moon-chip": SolvarvMoonChip;
    "solvarv-golden": SolvarvGolden;
    "solvarv-shadow": SolvarvShadow;
    "solvarv-solstice": SolvarvSolstice;
    "solvarv-since": SolvarvSince;
    "solvarv-zone-chip": SolvarvZoneChip;
    "solvarv-noon": SolvarvNoon;
  }
}

export {
  SolvarvAurora, SolvarvAuroraChip, SolvarvClock, SolvarvDay, SolvarvDaylight, SolvarvEarth, SolvarvFavicon,
  SolvarvGap, SolvarvMonth, SolvarvMoon, SolvarvStarsChip, SolvarvSunsetChip, SolvarvTeam, SolvarvTheme, SolvarvUv,
  SolvarvWeatherChip, SolvarvWhen, SolvarvWind, SolvarvYear,
  SolvarvGolden, SolvarvMoonChip, SolvarvNoon, SolvarvShadow, SolvarvSince, SolvarvSolstice, SolvarvZoneChip,
};
export type { AuroraChance } from "./chip.js";
export { change, daylightOn, type Daylight } from "./daylight.js";
export { goldenHour, lightSince, moonNow, shadowAt, solarNoon, solsticeAhead, type GoldenHour, type LightSince, type MoonNow, type Shadow, type SolarNoon, type SolsticeAhead, type Span } from "./almanac.js";
export type { ZoneTime } from "./lines.js";
export type { MonthDay } from "./month.js";
export type { Overlap } from "./team.js";
export { moonPath, nextSolstice, skyAt, skyGlyph, visitorPlace, zonePlace, type Sky, type SkyPart } from "./sky.js";
export { pageTones, weatherWord, type PageTones } from "./theme.js";
export type { AuroraSight } from "./aurora.js";
export type { DayTime } from "./day.js";
export { cloudAt, stormNow, weatherFrom, weatherNow, type Hour, type Weather, type WeatherSource } from "./live.js";
export { clearUv, nextSun, starNight, sideOf, sunGap, sunsetLook, uvDay, uvLevel, windOf, type StarNight, type SunGap, type SunsetLook, type UvDay, type UvLevel, type Wind } from "./outlook.js";
export { auroraAt, type Aurora } from "./oval.js";
export type { Person } from "./earth.js";
export type { MoonPhase } from "./moon.js";
export { moonAt, moonHeight, moonName, nextMoon, type Moon } from "./luna.js";
export type { Moment, Selection, Summary } from "./year.js";
export * from "./sun.js";
