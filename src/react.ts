// Types for JSX in React 19, which hands lists and functions to custom elements by itself.
import type { DetailedHTMLProps, HTMLAttributes } from "react";
import type {
  AuroraChance, AuroraSight, DayTime, MonthDay, MoonPhase, Person, Sky, SolvarvAurora, SolvarvAuroraChip, SolvarvClock, SolvarvDay,
  SolvarvDaylight, SolvarvEarth, SolvarvFavicon, SolvarvGap, SolvarvMonth, SolvarvMoon, SolvarvStarsChip, SolvarvSunsetChip, SolvarvTeam,
  SolvarvTheme, SolvarvUv, SolvarvWeatherChip, SolvarvWhen, SolvarvWind, SolvarvYear, StarNight, SunGap, SunsetLook, UvDay, Weather, Wind,
  GoldenHour, LightSince, MoonNow, Shadow, SolarNoon, SolsticeAhead, SolvarvGolden, SolvarvMoonChip, SolvarvNoon, SolvarvShadow, SolvarvSince, SolvarvSolstice, SolvarvZoneChip, ZoneTime,
} from "./index.js";
import type { Moment, Selection } from "./year.js";

type Props<E, P> = DetailedHTMLProps<HTMLAttributes<E>, E> & { lat?: number; lon?: number; timezone?: string } & P;

/** What the small weather lines share. */
type Pill = { live?: boolean; weather?: Partial<Weather> | null; time?: string };

type YearProps = {
  moments?: Iterable<Moment>;
  from?: string;
  to?: string;
  view?: "orbit" | "sky" | "cells";
  selected?: string;
  for?: string;
  field?: number;
  dot?: number;
  spin?: number;
  calm?: boolean;
  unit?: string;
  describe?: (s: Selection) => string;
  "onsolvarv-select"?: (e: CustomEvent<Selection>) => void;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "solvarv-year": Props<SolvarvYear, YearProps>;
      "solvarv-day": Props<SolvarvDay, { date?: string; time?: string; now?: boolean; live?: boolean; kp?: number | "live"; weather?: Partial<Weather> | null; ceiling?: number; calm?: boolean; "onsolvarv-weather"?: (e: CustomEvent<Weather>) => void; "onsolvarv-time"?: (e: CustomEvent<DayTime>) => void; "onsolvarv-aurora"?: (e: CustomEvent<AuroraSight>) => void }>;
      "solvarv-clock": Props<SolvarvClock, { time?: string; calm?: boolean }>;
      "solvarv-earth": Props<SolvarvEarth, { people?: Person[]; time?: string; spin?: number; awake?: string; calm?: boolean }>;
      "solvarv-aurora": Props<SolvarvAurora, { kp?: number; live?: boolean; time?: string; calm?: boolean; "onsolvarv-aurora"?: (e: CustomEvent<AuroraSight>) => void }>;
      "solvarv-when": Props<SolvarvWhen, { time?: string; words?: boolean }>;
      "solvarv-theme": Props<SolvarvTheme, { scheme?: "" | "night" | "dusk"; glide?: boolean; live?: boolean; weather?: Partial<Weather> | null; time?: string; "onsolvarv-sun"?: (e: CustomEvent<Sky>) => void; "onsolvarv-weather"?: (e: CustomEvent<Weather>) => void }>;
      "solvarv-team": Props<SolvarvTeam, { people?: Person[]; hours?: string; date?: string }>;
      "solvarv-daylight": Props<SolvarvDaylight, { date?: string }>;
      "solvarv-month": Props<SolvarvMonth, { month?: string; selected?: string; "onsolvarv-select"?: (e: CustomEvent<MonthDay>) => void }>;
      "solvarv-favicon": Props<SolvarvFavicon, { time?: string }>;
      "solvarv-aurora-chip": Props<SolvarvAuroraChip, { kp?: number; live?: boolean; weather?: Partial<Weather> | null; time?: string; "onsolvarv-chance"?: (e: CustomEvent<AuroraChance>) => void }>;
      "solvarv-weather-chip": Props<SolvarvWeatherChip, Pill & { "onsolvarv-weather"?: (e: CustomEvent<Weather>) => void }>;
      "solvarv-gap": Props<SolvarvGap, Pill & { "onsolvarv-gap"?: (e: CustomEvent<SunGap>) => void }>;
      "solvarv-sunset-chip": Props<SolvarvSunsetChip, Pill & { "onsolvarv-sunset"?: (e: CustomEvent<SunsetLook>) => void }>;
      "solvarv-stars-chip": Props<SolvarvStarsChip, Pill & { "onsolvarv-stars"?: (e: CustomEvent<StarNight>) => void }>;
      "solvarv-uv": Props<SolvarvUv, Pill & { "onsolvarv-uv"?: (e: CustomEvent<UvDay>) => void }>;
      "solvarv-wind": Props<SolvarvWind, Pill & { unit?: "ms" | "kmh" | "mph" | "kn"; "onsolvarv-wind"?: (e: CustomEvent<Wind>) => void }>;
      "solvarv-moon-chip": Props<SolvarvMoonChip, { time?: string; "onsolvarv-phase"?: (e: CustomEvent<MoonNow>) => void }>;
      "solvarv-golden": Props<SolvarvGolden, { time?: string; "onsolvarv-golden"?: (e: CustomEvent<GoldenHour>) => void }>;
      "solvarv-shadow": Props<SolvarvShadow, { time?: string; height?: number; "onsolvarv-shadow"?: (e: CustomEvent<Shadow>) => void }>;
      "solvarv-solstice": Props<SolvarvSolstice, { time?: string; "onsolvarv-solstice"?: (e: CustomEvent<SolsticeAhead>) => void }>;
      "solvarv-since": Props<SolvarvSince, { time?: string; "onsolvarv-since"?: (e: CustomEvent<LightSince>) => void }>;
      "solvarv-zone-chip": Props<SolvarvZoneChip, { time?: string; name?: string; from?: string; "onsolvarv-zone"?: (e: CustomEvent<ZoneTime>) => void }>;
      "solvarv-noon": Props<SolvarvNoon, { time?: string; "onsolvarv-noon"?: (e: CustomEvent<SolarNoon>) => void }>;
      "solvarv-moon": Props<SolvarvMoon, { time?: string; view?: "moon" | "year"; calm?: boolean; "onsolvarv-moon"?: (e: CustomEvent<MoonPhase>) => void }>;
    }
  }
}

export * from "./index.js";
