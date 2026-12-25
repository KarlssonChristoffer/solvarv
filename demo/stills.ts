// Stands in until the ready-made pictures of the day are there: without an address the day page shows no picture first.
import type { DayNumber } from "../src/sun";

/** The address of the ready-made picture nearest to a day at a place. `minute` is null for the time it is now. */
export const stillFor = (_place: { lat: number; lon: number; timeZone: string }, _day: DayNumber, _minute: number | null, _tall: boolean): string => "";
