// The small site whose colours follow the light of an hour. It wears the colours itself, so the
// page around it keeps its own.
import { still } from "../src/element";
import { moonArt, skyAt } from "../src/sky";
import { DAY, dayStart, solarDay, sunAltitude, wallClock, type Place } from "../src/sun";
import { pageTones, wear } from "../src/theme";
import { fromHex } from "../src/tone";

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const PLACE: Place = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" };
let inks = { night: fromHex("#7d83ee"), dusk: fromHex("#f0976c"), day: fromHex("#f5d391") };
const site = $("dim-site"), hour = $<HTMLInputElement>("dim-hour"), button = $("dim-play");
const sun = site.querySelector<HTMLElement>(".dim-sun")!, moon = $<SVGElement>("dim-moon");
const now = wallClock(Date.now(), PLACE.timeZone);
const start = dayStart(now.day, PLACE.timeZone);
const noon = solarDay(now.day, PLACE).noon;

/** We look south: what crosses the sky is highest in the middle. */
function stand(el: HTMLElement | SVGElement, minute: number, highest: number, altitude: number) {
  const hours = ((((minute - highest) / 60 + 12) % 24) + 24) % 24 - 12;
  el.style.setProperty("--x", (0.5 + 0.5 * Math.tanh(hours / 6)).toFixed(4));
  // Low heights get more room, so that a winter sun climbs too.
  el.style.setProperty("--y", (altitude > 0 ? 1 - Math.exp(-altitude / 16) : altitude / 16).toFixed(4));
}

/** The moon stands about where the sun will stand as much later in the year as the moon is ahead of it. */
function moonHeight(ms: number, age: number) {
  return sunAltitude(ms + (Math.round(age * 365.24) - age) * DAY, PLACE.lat, PLACE.lon);
}

let frame = 0;
function show(minute: number) {
  const ms = start + minute * 60_000;
  const sky = skyAt(ms, PLACE);
  wear(site, pageTones(sky.altitude, inks), frame ? 420 : 700);
  site.style.setProperty("--sun-light", sky.light.toFixed(3));
  stand(sun, minute, noon, sky.altitude);
  stand(moon, minute, noon + sky.moon.age * 1440, moonHeight(ms, sky.moon.age));
  $("dim-time").textContent = sky.time;
  $("dim-words").textContent = sky.text;
  hour.setAttribute("aria-valuetext", `${sky.time}, ${sky.text}`);
}

const white = "color-mix(in oklab, var(--sun-horizon) 8%, white)";
moon.innerHTML = moonArt(skyAt(start + DAY / 2, PLACE).moon.age, 10, { moon: white, sea: `color-mix(in oklab, var(--sun-sky) 22%, white)`, shade: "color-mix(in oklab, var(--sun-sky) 62%, var(--sun-horizon))" });
// The same stars each time, more of them higher up.
const dice = (n: number) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
$("dim-stars").innerHTML = Array.from({ length: 60 }, (_, i) => {
  const high = dice(i + 100) ** 1.4, size = 0.5 + dice(i + 200) ** 3 * 0.9;
  return `<circle cx="${(dice(i) * 100).toFixed(1)}%" cy="${(3 + high * 74).toFixed(1)}%" r="${size.toFixed(2)}" opacity="${((1 - high * 0.7) * (0.5 + size / 3)).toFixed(2)}"/>`;
}).join("");

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  button.textContent = "Play the day";
}
/** Once from now round to now again. The hours go by at an even pace. */
function run() {
  const from = Number(hour.value), began = performance.now();
  button.textContent = "Stop";
  const step = (at: number) => {
    const t = Math.min(1, Math.max(0, at - began) / 14_000);
    const minute = (from + t * 1440) % 1440;
    hour.value = String(Math.floor(minute));
    show(minute);
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  frame = requestAnimationFrame(step);
}

button.addEventListener("click", () => (frame ? stop() : run()));
// Without motion there is no film to play. The slider does the same, one step at a time.
button.hidden = still();
hour.addEventListener("input", () => {
  stop();
  show(Number(hour.value));
});
hour.value = String(Math.floor(now.minute));
show(Number(hour.value));

/** Other colours for the site. */
export function tintSite(next: { night: string; dusk: string; day: string }) {
  inks = { night: fromHex(next.night), dusk: fromHex(next.dusk), day: fromHex(next.day) };
  show(Number(hour.value));
}
