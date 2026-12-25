// The space page: the Earth and the moon in one space with one camera, on one screen. #moon starts at the moon.
import { SolvarvEarth } from "../src/earth";
import { define } from "../src/element";
import { SolvarvMoon } from "../src/moon";
import { $, all, foldNotes, phone, still } from "./base";
import { codeSheets, refreshCode } from "./code";
import type { Spot } from "./find";
import { fly } from "./flight";
import { followPlace } from "./place";
import { AROUND } from "./places";
import { turner } from "./turn";

define("solvarv-earth", SolvarvEarth);
define("solvarv-moon", SolvarvMoon);
const earth = $<SolvarvEarth>("earth"), moon = $<SolvarvMoon>("moon"), stage = $("stage");
earth.people = AROUND.map(({ name, lat, lon, zone }) => ({ name, lat, lon, timezone: zone }));

// ---- The moon, as it is seen from the visitor's place ----

const place = followPlace(from);
function from({ lat, lon, zone }: Spot) {
  moon.lat = lat;
  moon.lon = lon;
  moon.timezone = zone;
  $("flipped").textContent = lat < 0 ? " Seen from the south, it is the other way up." : "";
  refreshCode();
}
from(place.at);

let moons: SolvarvMoon["view"] = "moon";
function showMoon() {
  moon.view = moons;
  document.querySelector<HTMLElement>(".orb")!.dataset.view = moons;
  for (const b of all("[data-moon]")) b.ariaPressed = String(b.dataset.moon === moons);
  refreshCode();
}
for (const b of all("[data-moon]")) b.addEventListener("click", () => {
  moons = b.dataset.moon as typeof moons;
  moon.roll();
  showMoon();
});

// ---- From the one to the other ----

let scene = -1;
// Seen from the Earth it is the moon of tonight, one of them, so that is what is left behind.
const flight = fly(stage, () => {
  moon.roll();
  if (moons === "moon") return;
  moons = "moon";
  showMoon();
});
/** 0 is the Earth and 1 the moon. */
function setScene(n: number) {
  if (n === scene) return;
  stage.dataset.way = n > scene ? "down" : "up";
  flight.show(n, scene);
  scene = n;
  stage.dataset.scene = String(n);
  for (const b of all("[data-go]")) b.ariaPressed = String(Number(b.dataset.go) === n);
  for (const el of all(".around .scene")) {
    el.inert = Number(el.dataset.scene) !== n;
    el.classList.toggle("on", !el.inert);
  }
  for (const el of all(".orb .layer")) el.classList.toggle("on", Number(el.dataset.layer) === n);
}
const asked = () => setScene(location.hash === "#moon" ? 1 : 0);
addEventListener("hashchange", asked);
for (const b of all("[data-go]")) b.addEventListener("click", () => {
  // The address goes along, so that a link to it leads to what is on show.
  history.replaceState(null, "", b.dataset.go === "1" ? "#moon" : location.pathname);
  asked();
});

// ---- The Earth ----

turner((time) => {
  if (time) earth.setAttribute("time", time);
  else earth.removeAttribute("time");
});
$("play-earth").hidden = still.matches;
$("play-earth").addEventListener("click", () => earth.play());
$("find-moon").addEventListener("click", () => {
  // On a phone the button waits behind More, which shuts again so the Earth has its size for the search.
  const more = phone.matches ? document.querySelector<HTMLElement>('.scene[data-scene="0"].unfolded .fold-toggle') : null;
  more?.click();
  // The button that was pressed is folded away with the rest, so More takes the focus.
  more?.focus({ preventScroll: true });
  flight.find();
});

codeSheets({
  moon: () => ({
    tag: "solvarv-moon",
    attributes: [["lat", String(place.at.lat)], ["lon", String(place.at.lon)], ["timezone", place.at.zone], ...(moons === "year" ? [["view", "year"] as [string, string]] : [])],
    css: [moons === "year" ? "width: 100%;" : "width: 420px;"],
  }),
  earth: () => ({ tag: "solvarv-earth", attributes: [["awake", "7-23"]], css: ["width: min(100%, 640px);"], people: true }),
});
foldNotes();
asked();
