// The first script of the day page, and a small one: it says what the picture is to show, writes the headline, puts
// the ready-made picture nearest to that in its place, and then fetches the large script that draws the live one.
import { auroraAt } from "../src/oval";
import { clockTime, isoDay, wallClock } from "../src/sun";
import { askedFor } from "./asked";
import type { Spot } from "./find";
import { firstPlace, likelyPlace, placeOf } from "./place";
import { lightsFor, stillFor } from "./stills";

const day = document.getElementById("day")!, asked = askedFor(location.search), tall = innerWidth <= innerHeight;
const picture = Object.assign(document.createElement("img"), { slot: "still", alt: "", fetchPriority: "high" });

function show(spot: Spot) {
  const place = placeOf(spot);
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

  // The address that asks for the northern lights gets the picture with them, where they can be seen.
  const lights = location.hash === "#lights" && auroraAt(place.lat, place.lon, 9).needs <= 9;
  const address = lights ? lightsFor(place, shown, tall) : stillFor(place, shown, asked.minute, tall);
  if (picture.src !== address) picture.src = address;
}

const likely = likelyPlace();
show(likely);
day.append(picture);

// Two things hold up the whole page in Firefox, also a picture that is on its way: the first question to the browser's storage, which in a new
// browser took seconds, and the first WebGL context. Both wait until the still picture is on the screen, though not for long on a slow line.
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const seen = async () => {
  await picture.decode().catch(() => {});
  // By the second frame the first one, with the picture in it, has been painted.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  performance.mark("still-seen");
};
void Promise.race([seen(), wait(2500)]).then(() => {
  const chosen = firstPlace();
  if (chosen.lat !== likely.lat || chosen.lon !== likely.lon || chosen.name !== likely.name) show(chosen);
  return import("./day");
});
