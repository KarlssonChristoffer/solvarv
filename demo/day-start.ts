// The first script of the day page, and a small one: it says what the picture is to show, puts the ready-made picture
// nearest to that in its place, and then fetches the large script that draws the live one.
import { clockTime, isoDay, wallClock } from "../src/sun";
import { askedFor } from "./asked";
import { firstPlace, placeOf } from "./place";
import { stillFor } from "./stills";

const day = document.getElementById("day")!, place = placeOf(firstPlace()), asked = askedFor(location.search);
const tall = innerWidth <= innerHeight;
for (const [name, value] of Object.entries({
  lat: place.lat, lon: place.lon, timezone: place.timeZone,
  date: asked.day === null ? null : isoDay(asked.day),
  time: asked.minute === null ? null : clockTime(asked.minute),
})) if (value !== null) day.setAttribute(name, String(value));

const address = stillFor(place, asked.day ?? wallClock(Date.now(), place.timeZone).day, asked.minute, tall);
if (address) day.append(Object.assign(document.createElement("img"), { slot: "still", alt: "", fetchPriority: "high", src: address }));

void import("./day");
