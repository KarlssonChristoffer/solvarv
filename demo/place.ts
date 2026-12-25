// The place a page is about. It is kept in the browser, so it is the same on the next page and the next visit.
import type { Place } from "../src/sun";
import { betterPlace, finders, keptPlace, zonePlace, type Spot } from "./find";
import { PLACES } from "./places";

/** Where a page starts: the place chosen last, else the visitor's own as near as can be told at once. */
export const firstPlace = (): Spot => keptPlace() ?? likelyPlace();
/** The same without asking what was chosen last, as the first question to the browser's storage can take Firefox seconds. */
export const likelyPlace = (): Spot => zonePlace(PLACES) ?? PLACES[0]!;
export const placeOf = ({ lat, lon, zone }: Spot): Place => ({ lat, lon, timeZone: zone });

/** Follows the place, and wires the place searches of the page to it. `changed` is called when it is another. */
export function followPlace(changed: (to: Spot) => void) {
  let home = firstPlace(), at = home, chosen = keptPlace() !== null;
  const set = (to: Spot) => {
    at = to;
    boxes.show(to);
    changed(to);
  };
  const boxes = finders(PLACES, (to) => {
    chosen = true;
    set(to);
  });
  boxes.show(at);
  // A closer guess may come a moment later, unless they have chosen one by then.
  if (!chosen) void betterPlace(PLACES).then((better) => {
    if (better && !chosen) set((home = better));
  });
  // A page the browser had put away and brings back may be behind the one it was chosen on.
  addEventListener("pageshow", (e) => {
    const kept = e.persisted ? keptPlace() : null;
    if (!kept || (kept.name === at.name && kept.lat === at.lat && kept.lon === at.lon)) return;
    chosen = true;
    set(kept);
  });
  return {
    get at() { return at; },
    /** Back to where the page started. */
    reset: () => set(home),
  };
}
