// The page of the lines and panels: sixteen in plain HTML and SVG, and the colours to try them in.
import { dayCard } from "../src/card";
import { SolvarvAuroraChip } from "../src/chip";
import { SolvarvDaylight } from "../src/daylight";
import { define } from "../src/element";
import { SolvarvGolden, SolvarvMoonChip, SolvarvZoneChip } from "../src/lines";
import { SolvarvMonth } from "../src/month";
import { SolvarvTeam } from "../src/team";
import { SolvarvTheme } from "../src/theme";
import { fromHex, toHex, tones } from "../src/tone";
import { SolvarvGap, SolvarvStarsChip, SolvarvSunsetChip, SolvarvUv, SolvarvWeatherChip, SolvarvWind } from "../src/weather";
import { SolvarvWhen } from "../src/when";
import { $ } from "./base";
import { codeSheets, refreshCode, type Piece } from "./code";
import { tintSite } from "./dim";
import { PLACES } from "./places";

for (const [tag, element] of Object.entries({
  when: SolvarvWhen, theme: SolvarvTheme, team: SolvarvTeam, daylight: SolvarvDaylight, month: SolvarvMonth, "aurora-chip": SolvarvAuroraChip,
  "weather-chip": SolvarvWeatherChip, gap: SolvarvGap, "sunset-chip": SolvarvSunsetChip, "stars-chip": SolvarvStarsChip, uv: SolvarvUv, wind: SolvarvWind,
  "moon-chip": SolvarvMoonChip, golden: SolvarvGolden, "zone-chip": SolvarvZoneChip,
})) define(`solvarv-${tag}`, element);

const HOME = PLACES[0]!;
const where = (): [string, string][] => [["lat", String(HOME.lat)], ["lon", String(HOME.lon)], ["timezone", HOME.zone]];

const HOUR = 3_600_000;
const LOG: [number, string][] = [
  [-0.6 * HOUR, "Fix the moon's shadow south of the equator"],
  [-7.2 * HOUR, "Label days of polar night"],
  [-27.5 * HOUR, "Shrink the coastline map"],
  [-52.3 * HOUR, "Turn the clock the short way round"],
  [-131 * HOUR, "First draft of the team view"],
];
const DARK = { night: "#7d83ee", dusk: "#f0976c", day: "#f5d391" };
/** The sets of colours to try on all of them. The same three inks stand in lines.css. */
const LOOKS: Record<string, { name: string; dark: boolean; ground: string; inks: { night: string; dusk: string; day: string } }> = {
  dusk: { name: "Dusk", dark: true, ground: "#0f111c", inks: DARK },
  paper: { name: "Paper", dark: false, ground: "#ffffff", inks: { night: "#5157bd", dusk: "#bf5a2c", day: "#8f6508" } },
  kelp: { name: "Kelp", dark: true, ground: "#071c17", inks: { night: "#2fb89a", dusk: "#d8e04a", day: "#f6f7d8" } },
  rowan: { name: "Rowan", dark: false, ground: "#f8fafb", inks: { night: "#1f3fc4", dusk: "#e2331f", day: "#e08a00" } },
  frost: { name: "Frost", dark: true, ground: "#0e1b29", inks: { night: "#4f8fe0", dusk: "#e58fb8", day: "#d9f0ff" } },
  // Three for dashboards and tools at work: greys, one blue, and corners that are less round.
  slate: { name: "Slate", dark: true, ground: "#16191e", inks: { night: "#5f8fe6", dusk: "#c4a27a", day: "#e9edf2" } },
  steel: { name: "Steel", dark: false, ground: "#ffffff", inks: { night: "#1c4fb8", dusk: "#0e7f86", day: "#5d6b7e" } },
  ink: { name: "Ink", dark: false, ground: "#ffffff", inks: { night: "#23272e", dusk: "#5c626c", day: "#8a9099" } },
};
/** The first of those for work. A line stands before it. */
const AT_WORK = "slate";
let colours = "dusk";
/** The chosen colours as CSS, for the code. The standard ones need only the scheme. */
const lookCss = () => {
  const { dark, inks } = LOOKS[colours]!;
  const own = colours === "dusk" || colours === "paper" ? [] : [`--solvarv-night: ${inks.night};`, `--solvarv-dusk: ${inks.dusk};`, `--solvarv-day: ${inks.day};`];
  return [`color-scheme: ${dark ? "dark" : "light"};`, ...own];
};
for (const [key, { name, inks, ground }] of Object.entries(LOOKS)) {
  const t = tones({ night: fromHex(inks.night), dusk: fromHex(inks.dusk), day: fromHex(inks.day), surface: fromHex(ground) });
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: name });
  const swatch = document.createElement("i");
  swatch.style.background = `linear-gradient(90deg, ${Array.from({ length: 9 }, (_, i) => toHex(t.sky(i / 8))).join()})`;
  b.prepend(swatch);
  b.dataset.tint = key;
  if (key === AT_WORK) $("looks").append(Object.assign(document.createElement("span"), { className: "looks-rule", ariaHidden: "true" }));
  b.addEventListener("click", () => recolour(key));
  $("looks").append(b);
}
function recolour(key: string) {
  colours = key;
  $("pieces").dataset.tint = key;
  for (const b of $("looks").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.tint === key));
  // The page around takes the ground of the set: the strips a phone paints, and what shows past the ends.
  const ground = getComputedStyle($("pieces")).getPropertyValue("--space").trim();
  const root = document.documentElement;
  root.style.background = ground;
  root.style.colorScheme = LOOKS[key]!.dark ? "dark" : "light";
  // The bar along the bottom of a phone stands outside the part that is tinted.
  root.classList.toggle("on-paper", !LOOKS[key]!.dark);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = ground;
  tintSite(LOOKS[key]!.inks);
  showCard();
  refreshCode();
}

function fillLog() {
  const write = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: HOME.zone });
  $("log").innerHTML = LOG.map(([ago, text]) => {
    const at = new Date(Math.round((Date.now() + ago) / 60_000) * 60_000);
    return `<li><solvarv-when time="${at.toISOString()}"><time datetime="${at.toISOString()}">${write.format(at)}</time></solvarv-when><span>${text}</span></li>`;
  }).join("");
}

/** The moments the picture can show, all real ones this year. */
const thisYear = new Date().getUTCFullYear();
const MOMENTS: [string, () => number, string][] = [
  ["Night", () => Date.parse(`${thisYear}-12-24T22:10:00+01:00`), "Turn the clock the short way round"],
  ["Dusk", () => Date.parse(`${thisYear}-10-04T18:40:00+02:00`), "Label days of polar night"],
  ["Day", () => Date.parse(`${thisYear}-06-21T15:30:00+02:00`), "Shrink the coastline map"],
  ["Now", () => Date.now(), LOG[0]![1]],
];
let shot = 0;
function showCard() {
  const [, time, title] = MOMENTS[shot]!;
  // The last picture stays under the new one while it fades in.
  const box = $("card");
  while (box.childElementCount > 1) box.firstElementChild!.remove();
  box.insertAdjacentHTML("beforeend", dayCard({ time: time(), title, where: HOME.name, font: "'Familjen Grotesk Variable', system-ui, sans-serif", colours: colours === "paper" || colours === "dusk" ? {} : LOOKS[colours]!.inks }));
  [...$("card-set").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === shot)));
}
MOMENTS.forEach(([name], i) => {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: name });
  b.addEventListener("click", () => {
    shot = i;
    showCard();
  });
  $("card-set").append(b);
});

for (const el of document.querySelectorAll("#daylight, #month")) for (const [k, v] of where()) el.setAttribute(k, v);
$<SolvarvTeam>("team").people = [
  { name: "Ada", lat: 59.33, lon: 18.07, timezone: "Europe/Stockholm" },
  { name: "Kenji", lat: 35.68, lon: 139.69, timezone: "Asia/Tokyo" },
  { name: "Priya", lat: 12.97, lon: 77.59, timezone: "Asia/Kolkata" },
  { name: "Jonas", lat: 52.52, lon: 13.4, timezone: "Europe/Berlin" },
];
$("chips").innerHTML = [PLACES[1]!, HOME, PLACES[4]!].map((p) => `<li><small>${p.name}</small><solvarv-aurora-chip live lat="${p.lat}" lon="${p.lon}" timezone="${p.zone}"></solvarv-aurora-chip></li>`).join("");
const WEATHERS = [["Right now", "weather-chip"], ["The next sun", "gap"], ["The sunset", "sunset-chip"], ["The stars", "stars-chip"], ["UV index", "uv"], ["The wind", "wind"]];
$("weathers").innerHTML = WEATHERS.map(([name, tag]) => `<li><small>${name}</small><solvarv-${tag} live lat="${HOME.lat}" lon="${HOME.lon}" timezone="${HOME.zone}"></solvarv-${tag}></li>`).join("");
const home = `lat="${HOME.lat}" lon="${HOME.lon}" timezone="${HOME.zone}"`;
const LINES = [["The moon", `moon-chip ${home}`], ["Golden hour", `golden ${home}`], ["Somewhere else", `zone-chip timezone="${PLACES[6]!.zone}" lat="${PLACES[6]!.lat}" lon="${PLACES[6]!.lon}"`]];
$("lines").innerHTML = LINES.map(([name, tag]) => `<li><small>${name}</small><solvarv-${tag}></solvarv-${tag!.split(" ")[0]}></li>`).join("");
const readTheme = () => {
  const html = document.documentElement;
  if (html.dataset.sun) $("theme-read").textContent = `Right now: data-sun="${html.dataset.sun}", --sun-light: ${html.style.getPropertyValue("--sun-light")}.`;
};
document.addEventListener("solvarv-sun", readTheme);
readTheme();
fillLog();
recolour("dusk");

const CODE: Record<string, () => Piece | string> = {
  when: () => `<li>\n  <solvarv-when time="2026-12-14T23:41:07+01:00" lat="59.33" lon="18.07" timezone="Europe/Stockholm">\n    14 Dec, 23:41\n  </solvarv-when>\n  Fix the ring at the poles\n</li>\n\n<script type="module">\n  import "solvarv";\n</script>`,
  daylight: () => ({ tag: "solvarv-daylight", attributes: where(), css: lookCss() }),
  team: () => ({ tag: "solvarv-team", attributes: [["hours", "8-18"]], css: lookCss(), people: true }),
  month: () => ({ tag: "solvarv-month", attributes: where(), css: lookCss() }),
  chip: () => ({ tag: "solvarv-aurora-chip", attributes: [["lat", "67.86"], ["lon", "20.23"], ["timezone", "Europe/Stockholm"], ["live", ""]], css: lookCss() }),
  weather: () => `<solvarv-weather-chip live lat="59.33" lon="18.07" timezone="Europe/Stockholm"></solvarv-weather-chip>\n<solvarv-gap live></solvarv-gap>\n<solvarv-sunset-chip live></solvarv-sunset-chip>\n<solvarv-stars-chip live></solvarv-stars-chip>\n<solvarv-uv live></solvarv-uv>\n<solvarv-wind live unit="ms"></solvarv-wind>\n\n<script type="module">\n  import "solvarv";\n\n  // Or without live, with weather you already have:\n  document.querySelector("solvarv-wind").weather = { wind: 9, gust: 14, direction: 315 };\n</script>`,
  lines: () => `<solvarv-moon-chip lat="59.33" lon="18.07" timezone="Europe/Stockholm"></solvarv-moon-chip>\n<solvarv-golden></solvarv-golden>\n<solvarv-zone-chip timezone="Australia/Sydney"></solvarv-zone-chip>\n\n<script type="module">\n  import "solvarv";\n</script>`,
  theme: () => `<solvarv-theme scheme glide></solvarv-theme>\n<solvarv-favicon></solvarv-favicon>\n\n<style>\n  body { background: var(--sun-page); color: var(--sun-ink); }\n  header { background: linear-gradient(var(--sun-sky), var(--sun-horizon)); }\n  .card { background: var(--sun-card); color: var(--sun-soft); }\n  button { background: var(--sun-accent); color: var(--sun-page); }\n  /* data-sun is day, dawn, dusk or night */\n  html[data-sun="night"] .stars { opacity: 1; }\n</style>`,
  card: () => `import { dayCard } from "solvarv/card";\n\nconst svg = dayCard({\n  time: post.date,\n  title: post.title,\n  where: "Stockholm",\n  lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm",\n});\n// Write it as og.svg, or make a PNG of it with resvg or sharp.`,
};
codeSheets(CODE);
