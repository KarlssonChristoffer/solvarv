// What the address of the day page asks for: /day/?date=2026-06-21&time=04:30, and #lights for the northern lights.
import { clockTime, dayStart, isoDay, parseDay, wallClock, type DayNumber } from "../src/sun";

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

/** When it is this day and minute on the wall there, in ms. Counted from midnight it is an hour off for a part of the days the clocks change. */
export function moment(day: DayNumber, minute: number, zone: string): number {
  const ms = dayStart(day, zone) + minute * 60_000, there = wallClock(ms, zone);
  return ms + ((day - there.day) * 1440 + minute - there.minute) * 60_000;
}
