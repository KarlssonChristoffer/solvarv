// What the address of the day page asks for: /day/?date=2026-06-21&time=04:30, and #lights for the northern lights.
import { clockTime, isoDay, parseDay, type DayNumber } from "../src/sun";

/** The date and the minute in an address's `?...`. What is not there, or is no date or time, is null. */
export function askedFor(search: string): { day: DayNumber | null; minute: number | null } {
  const query = new URLSearchParams(search), date = query.get("date") ?? "";
  const day = parseDay(date), time = /^(\d{1,2}):(\d\d)$/.exec(query.get("time") ?? "");
  const minute = time ? Number(time[1]) * 60 + Number(time[2]) : NaN;
  return {
    // "2026-02-31" is read as a day in March, and is none.
    day: Number.isFinite(day) && isoDay(day) === date ? day : null,
    minute: Number(time?.[1]) < 24 && Number(time?.[2]) < 60 ? minute : null,
  };
}

/** The other way: what to put after the day page's address for a day, and a time if there is one. */
export const askFor = (day: DayNumber, minute: number | null = null) =>
  `?date=${isoDay(day)}${minute === null ? "" : `&time=${clockTime(minute)}`}`;
