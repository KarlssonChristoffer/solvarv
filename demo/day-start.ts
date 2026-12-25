// The first script of the day page, and a small one: it says what the picture is to show, writes the headline, puts
// the ready-made picture nearest to that in its place, and then fetches the large script that draws the live one.
import { clockTime, isoDay, wallClock } from "../src/sun";
import { askedFor } from "./asked";
import { firstPlace, placeOf } from "./place";
import { stillFor } from "./stills";

const day = document.getElementById("day")!, spot = firstPlace(), place = placeOf(spot), asked = askedFor(location.search);
const tall = innerWidth <= innerHeight;
for (const [name, value] of Object.entries({
  lat: place.lat, lon: place.lon, timezone: place.timeZone,
  date: asked.day === null ? null : isoDay(asked.day),
  time: asked.minute === null ? null : clockTime(asked.minute),
})) if (value !== null) day.setAttribute(name, String(value));

const now = wallClock(Date.now(), place.timeZone), shown = asked.day ?? now.day;

// The headline is there from the start. The large script takes it over.
const date = new Date(shown * 86_400_000);
for (const [id, word] of Object.entries({
  "w-month": date.toLocaleDateString("en", { month: "long", timeZone: "UTC" }),
  "w-day": String(date.getUTCDate()),
  "w-time": clockTime(asked.minute ?? Math.floor(now.minute)),
  "w-place": spot.name,
})) document.getElementById(id)!.textContent = word;

const address = stillFor(place, shown, asked.minute, tall);
if (address) day.append(Object.assign(document.createElement("img"), { slot: "still", alt: "", fetchPriority: "high", src: address }));

void import("./day");
