// The landing page: everything there is, smaller, at one place and one moment. This first script is small: it puts the ready-made pictures in
// their places, and then fetches home-live.ts with the components. The place and the moment are kept here, and both follow them.
import { DAY, clockTime, dayStart, lightAt, moonAge, sunAltitude, wallClock, type Place } from "../src/sun";
import { moonName } from "../src/luna";
import { skyEnds } from "../src/sky";
import { fromHex, toHex, tones } from "../src/tone";
import { askFor } from "./asked";
import { $, still } from "./base";
import { codeSheets, type Tabs } from "./code";
import type { Spot } from "./find";
import { earthFor, earthSide, lakeFor, lakeName, moonFor, ringFor, roundFor } from "./home-pictures";
import { firstPlace, followPlace, likelyPlace, placeOf } from "./place";
import { stillFor } from "./stills";

export type Shown = { spot: Spot; place: Place; /** The moment shown, in ms. */ ms: number; /** If it is one that was chosen, and not now. */ held: boolean; /** While a hand or the film moves the time. */ moving: boolean };

let spot = likelyPlace(), held: { day: number; minute: number } | null = null, moving = false;
const followers: ((now: Shown) => void)[] = [];
const shown = (): Shown => {
  const place = placeOf(spot);
  return { spot, place, ms: held ? dayStart(held.day, place.timeZone) + held.minute * 60_000 : Date.now(), held: !!held, moving };
};
/** Calls it now, and each time the place or the moment is another. */
export function follow(show: (now: Shown) => void) {
  followers.push(show);
  show(shown());
}

// ---- The ready-made pictures ----

/** Puts a picture in a box. The one before it stays until the new one can be shown, and only the last one asked for is. */
function put(box: HTMLElement, src: string, alt: string) {
  if (box.dataset.src === src) return;
  const first = !box.dataset.src, img = Object.assign(new Image(), { src, alt, decoding: "async" });
  box.dataset.src = src;
  if (first) return box.replaceChildren(img);
  void img.decode().catch(() => {}).then(() => {
    if (box.dataset.src !== src || !img.naturalWidth) return;
    const old = [...box.children];
    box.append(img);
    const gone = () => old.forEach((o) => o.remove());
    if (still.matches || moving) gone();
    else img.animate({ opacity: [0, 1] }, 350).finished.then(gone, gone);
  });
}
const WORDS: Record<string, string> = { lights: "at night, with northern lights", moon: "at night, with the moon up", low: "on a day in the south", noon: "at noon", night: "at night" };
const SIDES = { america: "North America", south: "South America", europe: "Europe and Africa", asia: "Asia", pacific: "Australia and the Pacific" };
function pictures({ place, ms }: Shown) {
  const { day } = wallClock(ms, place.timeZone), phone = innerWidth < 640;
  const [season, part] = lakeName(place, ms).split("-") as [string, string];
  put($("p-lake"), lakeFor(place, ms), `A lake with trees around it ${WORDS[part] ?? `in the ${part}`.replace(/the (dawn|sunrise|sunset|dusk)/, "$1 light")}${season === "south" ? "" : `, in ${season}`}`);
  put($("p-ring"), ringFor(place, ms), "A year as a ring around the sun, blue where it is day and dark where it is night, with a spark for each thing done");
  put($("p-earth"), earthFor(place, ms), `The Earth from the side of ${SIDES[earthSide(place).name as keyof typeof SIDES]}, with day and night on it`);
  put($("p-moon"), moonFor(ms), `The moon as it is lit then: ${moonName(moonAge(ms)).toLowerCase()}`);
  $("p-moon").classList.toggle("south", place.lat < 0);
  // The lights have a season too, but no light one.
  const cold = Math.cos(((day - 15) / 365.25) * 2 * Math.PI) * (place.lat < 0 ? -1 : 1) > 0.1 ? "winter" : "autumn";
  put($("p-lights"), stillFor({ lat: 67.86, lon: 20.23, timeZone: "Europe/Stockholm" }, Date.parse(cold === "winter" ? "2027-01-08" : "2026-10-09") / DAY, 1360, phone), "Green northern lights over the same lake");
  put($("p-round"), roundFor(place, ms), "The whole way round the lake in one strip, from north by east, south and west to north");
}

// ---- The place and the moment, over the pictures ----

const hour = $<HTMLInputElement>("hour"), date = $<HTMLInputElement>("date");
const t = tones({ night: fromHex("#7d83ee"), dusk: fromHex("#f0976c"), day: fromHex("#f5d391"), surface: fromHex("#07080f") });
const yearStart = () => Date.UTC(new Date(wallClock(shown().ms, placeOf(spot).timeZone).day * DAY).getUTCFullYear(), 0, 1) / DAY;
/** The light along a line of moments, each a pixel wide. */
function strip(canvas: HTMLCanvasElement, at: (i: number) => number, place: Place) {
  const pen = canvas.getContext("2d")!, image = pen.createImageData(canvas.width, 1);
  for (let i = 0; i < canvas.width; i++) image.data.set([...t.sky(lightAt(sunAltitude(at(i), place.lat, place.lon))), 255], i * 4);
  pen.putImageData(image, 0, 0);
}
let drawn = "";
function controls({ spot, place, ms }: Shown) {
  const { day, minute } = wallClock(ms, place.timeZone), first = yearStart();
  $("place-name").textContent = spot.name === "My location" ? "you" : spot.name;
  hour.value = String(Math.floor(minute));
  date.value = String(Math.min(364, day - first));
  const time = clockTime(Math.floor(minute)), words = new Date(day * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  $("hour-out").textContent = time;
  $("date-out").textContent = words;
  // The clock before the live one is there: the time, and the sky behind it.
  $("dial-time").textContent = time;
  const [top, low] = skyEnds(sunAltitude(ms, place.lat, place.lon)).map((v) => toHex(t.sky(v)));
  $("dial").style.setProperty("--top", top!);
  $("dial").style.setProperty("--low", low!);
  hour.setAttribute("aria-valuetext", time);
  date.setAttribute("aria-valuetext", words);
  $<HTMLButtonElement>("now").disabled = !held;
  $<HTMLAnchorElement>("to-day").href = `./day/${held ? askFor(day, Math.floor(minute)) : ""}`;
  // The day has this date's light, and the year the light at this time of day.
  const key = `${place.lat},${place.lon},${day},${Math.floor(minute / 10)}`;
  if (key === drawn) return;
  drawn = key;
  const midnight = dayStart(day, place.timeZone);
  strip($<HTMLCanvasElement>("day-light"), (i) => midnight + i * 300_000, place);
  // The rim goes round with noon at the top.
  $("dial").style.setProperty("--rim", `conic-gradient(from 180deg, ${Array.from({ length: 49 }, (_, i) => toHex(t.sky(lightAt(sunAltitude(midnight + i * 1_800_000, place.lat, place.lon))))).join()})`);
  strip($<HTMLCanvasElement>("year-light"), (i) => ms + (first + i - day) * DAY, place);
}

let asked = 0;
/** Shows the place and the moment as they are now, once a frame at most. */
function show() {
  asked ||= requestAnimationFrame(() => {
    asked = 0;
    const now = shown();
    for (const f of followers) f(now);
  });
}
const hold = (day: number, minute: number) => {
  held = { day, minute };
  show();
};
const at = () => wallClock(shown().ms, placeOf(spot).timeZone);
hour.addEventListener("input", () => { stop(); hold(at().day, Number(hour.value)); });
date.addEventListener("input", () => { stop(); hold(yearStart() + Number(date.value), at().minute); });
for (const line of [hour, date]) {
  line.addEventListener("pointerdown", () => { moving = true; });
  for (const type of ["pointerup", "pointercancel"]) line.addEventListener(type, () => { moving = false; show(); });
}
$("now").addEventListener("click", () => {
  stop();
  held = null;
  // It cannot be pressed again, so what it changed takes the keys.
  hour.focus({ preventScroll: true });
  show();
});

// The film of a day: once round, from the time it is to the same time again.
let film = 0;
const play = $("play");
function stop() {
  if (!film) return;
  cancelAnimationFrame(film);
  film = 0;
  moving = false;
  play.textContent = "Play the day";
}
play.addEventListener("click", () => {
  if (film) { stop(); return show(); }
  const was = held, { day, minute } = at(), began = performance.now();
  play.textContent = "Stop";
  moving = true;
  const step = (now: number) => {
    const part = Math.max(0, now - began) / 16_000;
    if (part >= 1) {
      stop();
      held = was;
      return show();
    }
    hold(day, Math.floor(minute + part * 1440) % 1440);
    film = requestAnimationFrame(step);
  };
  film = requestAnimationFrame(step);
});
play.hidden = still.matches;

// ---- Start ----

follow(pictures);
follow(controls);
// With the clock, as each new minute begins.
const tick = () => setTimeout(() => { if (!held) show(); tick(); }, 60_050 - (Date.now() % 60_000));
tick();

/** What to hand to the one that writes the code. The README comes with the package, so it is the one for the version that was installed. */
const PROMPT = `Add solvarv to this project. It is an npm package of web components that show time against the light outside: a year as a ring around the sun, a day over a lake, the moon, the Earth, and small lines for timestamps, daylight and weather. They can be seen at https://solvarv.xyz

1. Run npm install solvarv
2. Read node_modules/solvarv/README.md before you write anything. It has every tag, attribute, event and CSS property. Do not guess them.
3. Import "solvarv" once, where the page's scripts start. In React 19, import "solvarv/react" instead, for the types.
4. Ask me which component I want and where, unless I have said so. Give it my place with lat, lon and timezone.
5. Set the --solvarv-* colours so that it fits the page it is on.`;
let byHand = false;
const HOW: Tabs = { label: "How to add it", names: ["Prompt", "npm"], at: () => Number(byHand), pick: (i) => (byHand = i === 1) };
codeSheets({ install: () => (byHand ? "npm install solvarv\n\n// in your page\nimport \"solvarv\";" : PROMPT) }, { install: HOW });

// First the lake, then all that is small, and only then which place was chosen before: the first question to the browser's storage can hold up
// Firefox for seconds in a new browser, and by then there is all of the page to look at.
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
const seen = async () => {
  await $("p-lake").querySelector("img")!.decode().catch(() => {});
  await painted();
  performance.mark("still-seen");
};
void Promise.race([seen(), wait(2500)]).then(() => import("./home-live")).then(({ start }) => {
  start(follow);
  return Promise.race([painted(), wait(500)]);
}).then(() => {
  performance.mark("small-seen");
  spot = firstPlace();
  followPlace((to) => {
    spot = to;
    show();
  });
  show();
});
