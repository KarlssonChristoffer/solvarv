// The page of the clock: one clock, the place it shows chosen in the headline, and what it shows said in words.
import "@fontsource-variable/familjen-grotesk";
import "../src/index";
import "./clock-element";
import type { SolvarvClock } from "./clock-element";
import { cloudAt, duration, moonAt, overhead, skyAt, visitorPlace } from "../src/index";
import { sunAhead, type Turn } from "../src/clock";
import { wallClock } from "../src/sun";
import { codeSheets, refreshCode } from "./code";
import { AROUND } from "./places";

type Spot = { name: string; lat: number; lon: number; zone: string };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const RAD = Math.PI / 180;
const clock = document.querySelector<SolvarvClock>("#clock")!;
const where = $<HTMLButtonElement>("where"), whereName = $("where-name"), list = $("places");
const field = $<HTMLInputElement>("place"), found = $("found");
const out = $("ahead-out"), back = $("now"), reading = $("reading");

// Where the visitor is comes from the time zone of their browser: nothing is asked, and nothing is sent.
const here = visitorPlace();
const known = AROUND.find((c) => c.zone === here.timeZone);
const home: Spot = known ?? { name: here.timeZone.split("/").pop()!.replaceAll("_", " "), lat: here.lat, lon: here.lon, zone: here.timeZone };
// It opens on the visitor's own sky, which is the one they can check by looking out.
let at: Spot = home;
/** The last place that was looked up by name, kept in the list. */
let looked: Spot | null = null;

function show() {
  for (const [k, v] of [["lat", at.lat], ["lon", at.lon], ["timezone", at.zone]] as const) clock.setAttribute(k, String(v));
  whereName.textContent = at.name;
  document.title = `solvarv: the sky over ${at.name}`;
  refreshCode();
  read();
}

// The clock on the wrist further down is the same clock: it follows this one's place and time.
const worn = document.querySelector<SolvarvClock>("#worn");
if (worn) {
  const follow = () => {
    for (const name of ["lat", "lon", "timezone", "time"]) {
      const value = clock.getAttribute(name);
      if (value === null) worn.removeAttribute(name);
      else worn.setAttribute(name, value);
    }
  };
  new MutationObserver(follow).observe(clock, { attributes: true, attributeFilter: ["lat", "lon", "timezone", "time"] });
  follow();
}

// ---- The place, chosen in the headline ----
let asked = 0, wait = 0;
type Hit = { name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string };

function row(spot: Spot, more = "") {
  const b = Object.assign(document.createElement("button"), { type: "button", role: "option" });
  b.ariaSelected = String(spot.name === at.name && spot.zone === at.zone);
  b.append(spot.name, ...(more ? [Object.assign(document.createElement("small"), { textContent: `, ${more}` })] : []));
  b.addEventListener("click", () => pick(spot));
  return b;
}
/** The places it comes with: the visitor's own first, then a few far apart. */
function standing() {
  const rest = AROUND.filter((c) => c !== home);
  found.replaceChildren(row(home, "where you are"), ...(looked ? [row(looked)] : []), ...rest.map((c) => row(c)));
}
function close(focus = false) {
  if (list.hidden) return;
  list.hidden = true;
  where.ariaExpanded = "false";
  clearTimeout(wait);
  asked++;
  if (focus) where.focus();
}
function open() {
  field.value = "";
  standing();
  list.hidden = false;
  where.ariaExpanded = "true";
  // A finger wants the list, not a keyboard over it.
  if (matchMedia("(pointer: fine)").matches) field.focus();
}
function pick(spot: Spot) {
  at = spot;
  if (spot !== home && !AROUND.includes(spot as (typeof AROUND)[number])) looked = spot;
  // A new place is seen as it is now.
  clock.removeAttribute("time");
  close(true);
  told();
  show();
}
async function find(name: string) {
  const mine = ++asked;
  let hits: Hit[] | null = null;
  try {
    const answer = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=en&format=json`);
    hits = answer.ok ? ((await answer.json()) as { results?: Hit[] }).results ?? [] : null;
  } catch {
    hits = null;
  }
  if (mine !== asked) return;
  const usable = (hits ?? []).filter((h) => h.timezone);
  if (!usable.length) return found.replaceChildren(Object.assign(document.createElement("p"), { textContent: hits ? "No place by that name" : "Could not look it up just now" }));
  found.replaceChildren(...usable.map((h) => row(
    { name: h.name, lat: +h.latitude.toFixed(2), lon: +h.longitude.toFixed(2), zone: h.timezone! },
    [h.admin1, h.country].filter((part) => part && part !== h.name).join(", "),
  )));
}
where.addEventListener("click", () => (list.hidden ? open() : close()));
field.addEventListener("input", () => {
  clearTimeout(wait);
  asked++;
  const name = field.value.trim();
  if (name.length < 2) return standing();
  wait = setTimeout(() => void find(name), 250);
});
list.addEventListener("keydown", (e) => {
  const rows = [...found.querySelectorAll("button")], i = rows.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === "Escape") close(true);
  else if (e.key === "ArrowDown") rows[Math.min(rows.length - 1, i + 1)]?.focus();
  else if (e.key === "ArrowUp") (rows[i - 1] ?? field).focus();
  else if (e.key === "Enter" && e.target === field && rows[0]) rows[0].click();
  else return;
  e.preventDefault();
});
document.addEventListener("pointerdown", (e) => {
  if (!(e.target as Element).closest(".head")) close();
});

// ---- What the clock shows, in words ----
const SIDES = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const PARTS = { day: "Day", dawn: "Dawn", dusk: "Dusk", night: "Night" };
function read() {
  const ms = clock.moment, place = { lat: at.lat, lon: at.lon, timeZone: at.zone };
  const { day, minute } = wallClock(ms, at.zone);
  const ahead = sunAhead(day, minute, place);
  const said = [PARTS[skyAt(ms, place).part], ahead[0]!.toUpperCase() + ahead.slice(1)];
  const moon = moonAt(ms);
  const o = overhead(0, Math.sin(moon.over.lat * RAD), Math.cos(moon.over.lat * RAD), (at.lon - moon.over.lon) * RAD, at.lat);
  if (o.up <= 0) said.push("Moon down");
  else {
    const side = o.up > 0.96 ? "overhead" : `in the ${SIDES[Math.round((((Math.atan2(o.east, o.north) / RAD) % 360) + 360) / 45) % 8]}`;
    said.push(`Moon ${side}, ${Math.round(moon.lit * 100)}% lit`);
  }
  const weather = clock.weather;
  if (weather && Math.abs(ms - Date.now()) < 2 * 86_400_000) {
    const cloud = cloudAt(weather, ms);
    said.push(cloud < 0.15 ? "Clear" : cloud < 0.5 ? "Some cloud" : cloud < 0.88 ? "Mostly cloudy" : "Overcast");
  }
  const text = `${said.join(". ")}.`;
  if (reading.textContent !== text) reading.textContent = text;
}
setInterval(read, 1000);

// ---- The day, turned by the sun on the rim ----
function told() {
  const held = Date.parse(clock.getAttribute("time") ?? "");
  const off = Number.isFinite(held) ? Math.round((held - Date.now()) / 60_000) : 0;
  const far = Math.abs(off), days = Math.floor(far / 1440);
  const long = days ? `${days} d ${far % 1440 ? duration(far % 1440) : ""}`.trim() : duration(far);
  out.textContent = !off ? "Right now" : `${long} ${off < 0 ? "back" : "ahead"}`;
  back.hidden = !off;
}
clock.addEventListener("solvarv-turn", (e) => {
  const { time } = (e as CustomEvent<Turn>).detail;
  // The clock stays where it was put, as the page hands the time back to it.
  if (time) clock.setAttribute("time", time);
  else clock.removeAttribute("time");
  told();
  read();
});
back.addEventListener("click", () => {
  clock.removeAttribute("time");
  told();
  read();
  clock.shadowRoot?.querySelector<HTMLElement>("[part=face]")?.focus();
});

// On a phone, what the parts of the clock are waits behind More.
const more = $<HTMLButtonElement>("more");
more.addEventListener("click", () => {
  const open = more.parentElement!.classList.toggle("unfolded");
  more.ariaExpanded = String(open);
  more.textContent = open ? "Less" : "More";
});

// The clock is no part of the npm package, so its code takes it from the source.
codeSheets({
  clock: () => `<!-- Next to this page: git clone https://github.com/KarlssonChristoffer/solvarv -->
<solvarv-clock lat="${at.lat}" lon="${at.lon}" timezone="${at.zone}" live></solvarv-clock>

<style>
  solvarv-clock { max-width: 360px; }
</style>

<script type="module">
  import { SolvarvClock } from "./solvarv/src/clock";

  customElements.define("solvarv-clock", SolvarvClock);
</script>`,
});

told();
show();
