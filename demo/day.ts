// The day page: one lake, and its time, its date, its place and its storm. day-start.ts runs before it, and has written
// on the picture where and when it is.
import { SolvarvDay } from "../src/day";
import { define } from "../src/element";
import { SolvarvMonth } from "../src/month";
import { clockTime, isoDay, wallClock } from "../src/sun";
import { askFor } from "./asked";
import { $, foldNotes } from "./base";
import { codeSheets, refreshCode } from "./code";
import { lakeControls } from "./lake";
import { followPlace, placeOf } from "./place";
import { stillFor } from "./stills";

const day = $<SolvarvDay>("day");
const tall = matchMedia("(max-aspect-ratio: 1)");
/** On a tall screen the date is in the sun's way, so there it stays lower. */
const fit = () => day.setAttribute("ceiling", tall.matches ? "0.7" : "0.86");
tall.addEventListener("change", fit);
fit();
define("solvarv-day", SolvarvDay);
define("solvarv-month", SolvarvMonth);

const place = followPlace(({ lat, lon, zone }) => {
  day.lat = lat;
  day.lon = lon;
  day.timezone = zone;
  lake.placed();
  refreshCode();
  // The place may be known better while the ready-made picture still lies there: it goes with it.
  const picture = day.querySelector<HTMLImageElement>("[slot=still]"), address = stillFor({ lat, lon, timeZone: zone }, lake.date, lake.minute, innerWidth <= innerHeight);
  if (picture && location.hash !== "#lights" && picture.src !== address) picture.src = address;
});
/** An address that asked for a date goes with what is shown, so that a reload does not take it back. */
const addressed = () => {
  if (!location.search) return;
  const { date, minute } = lake, live = minute === null && date === wallClock(Date.now(), place.at.zone).day;
  history.replaceState(history.state, "", `${location.pathname}${live ? "" : askFor(date, minute === null ? null : Math.floor(minute))}`);
};
const lake = lakeControls(day, { place: () => placeOf(place.at), name: () => place.at.name, changed: () => { refreshCode(); addressed(); } });

codeSheets({
  day: () => {
    const { date, minute, storm } = lake, { lat, lon, zone } = place.at;
    const live = date === wallClock(Date.now(), zone).day;
    const attributes: [string, string][] = [["lat", String(lat)], ["lon", String(lon)], ["timezone", zone], live ? ["live", ""] : ["date", isoDay(date)]];
    if (minute !== null) attributes.push(["time", clockTime(minute)]);
    else if (live) attributes.push(["now", ""]);
    if (storm !== null) attributes.push(["kp", storm]);
    else if (!live) attributes.push(["kp", "live"]);
    return { tag: "solvarv-day", attributes, css: ["--solvarv-height: 100svh;", "--solvarv-radius: 0;"] };
  },
});
foldNotes();

/** The address with #lights goes to where the northern lights show. */
const asked = () => { if (location.hash === "#lights") lake.lights(); };
addEventListener("hashchange", asked);
asked();
