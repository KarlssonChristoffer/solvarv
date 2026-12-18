// The page of the clock: one clock, the places to set it to, and the day turned by its own sun.
import "@fontsource-variable/familjen-grotesk";
import "../src/index";
import { duration, visitorPlace, type SolvarvClock, type Turn } from "../src/index";
import { codeSheets, refreshCode } from "./code";
import { AROUND } from "./places";

type Spot = { name: string; lat: number; lon: number; zone: string };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const clock = document.querySelector<SolvarvClock>("#clock")!;
const places = $("clock-places"), title = $("clock-title");
let at: Spot = AROUND[0]!;

function show() {
  for (const [k, v] of [["lat", at.lat], ["lon", at.lon], ["timezone", at.zone]] as const) clock.setAttribute(k, String(v));
  for (const b of places.querySelectorAll<HTMLElement>(":scope > button")) b.ariaPressed = String(b.dataset.clock === at.name);
  title.textContent = `The sky over ${at.name}`;
  refreshCode();
}
function chip(spot: Spot, text = spot.name) {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
  b.dataset.clock = spot.name;
  b.addEventListener("click", () => {
    at = spot;
    show();
  });
  return b;
}
// Where the visitor is comes from the time zone of their browser: nothing is asked, and nothing is sent.
const here = visitorPlace();
const home: Spot = { name: here.timeZone.split("/").pop()!.replaceAll("_", " "), lat: here.lat, lon: here.lon, zone: here.timeZone };
const finder = places.querySelector(".find")!;
// It opens on the visitor's own sky, which is the one they can check by looking out.
const known = AROUND.find((c) => c.zone === home.zone);
at = known ?? home;
finder.before(...(known ? [] : [chip(home, `${home.name}, where you are`)]), ...AROUND.map((c) => chip(c)));

// ---- Any other place, looked up by name ----
const field = $<HTMLInputElement>("place"), found = $("found");
let asked = 0, wait = 0, extra: HTMLElement | null = null;
type Hit = { name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string };

function close() {
  found.hidden = true;
  found.replaceChildren();
  field.ariaExpanded = "false";
}
function open(...rows: Node[]) {
  found.replaceChildren(...rows);
  found.hidden = false;
  field.ariaExpanded = "true";
}
function pick(hit: Hit) {
  at = { name: hit.name, lat: +hit.latitude.toFixed(2), lon: +hit.longitude.toFixed(2), zone: hit.timezone! };
  extra?.remove();
  finder.before((extra = chip(at)));
  field.value = "";
  close();
  show();
  extra.focus();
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
  if (!usable.length) return open(Object.assign(document.createElement("p"), { textContent: hits ? "No place by that name." : "Could not look it up just now." }));
  open(...usable.map((h) => {
    const b = Object.assign(document.createElement("button"), { type: "button", role: "option" });
    const where = [h.admin1, h.country].filter((part) => part && part !== h.name).join(", ");
    b.append(h.name, ...(where ? [Object.assign(document.createElement("small"), { textContent: `, ${where}` })] : []));
    b.addEventListener("click", () => pick(h));
    return b;
  }));
}
field.addEventListener("input", () => {
  clearTimeout(wait);
  asked++;
  const name = field.value.trim();
  if (name.length < 2) return close();
  wait = setTimeout(() => void find(name), 250);
});
field.addEventListener("keydown", (e) => {
  const first = found.querySelector("button");
  if (e.key === "Escape") close();
  else if (e.key === "ArrowDown" && first) first.focus();
  else if (e.key === "Enter" && first) first.click();
  else return;
  e.preventDefault();
});
found.addEventListener("keydown", (e) => {
  const rows = [...found.querySelectorAll("button")], i = rows.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === "Escape") {
    close();
    field.focus();
  } else if (e.key === "ArrowDown") rows[Math.min(rows.length - 1, i + 1)]?.focus();
  else if (e.key === "ArrowUp") (rows[i - 1] ?? field).focus();
  else return;
  e.preventDefault();
});
document.addEventListener("pointerdown", (e) => {
  if (!(e.target as Element).closest(".find")) close();
});

// ---- The day, turned by the sun on the rim ----
const out = $("ahead-out"), back = $("now");
function told() {
  const held = Date.parse(clock.getAttribute("time") ?? "");
  const off = Number.isFinite(held) ? Math.round((held - Date.now()) / 60_000) : 0;
  const far = Math.abs(off), days = Math.floor(far / 1440);
  // Short enough to keep to one line beside the button, whatever the figures are.
  out.textContent = !off ? "Pull the sun round the rim" : `${off < 0 ? "−" : "+"}${days ? `${days} d ${far % 1440 ? duration(far % 1440) : ""}`.trim() : duration(far)}`;
  back.hidden = !off;
}
clock.addEventListener("solvarv-turn", (e) => {
  const { time } = (e as CustomEvent<Turn>).detail;
  // The clock stays where it was put, as the page hands the time back to it.
  if (time) clock.setAttribute("time", time);
  else clock.removeAttribute("time");
  told();
});
back.addEventListener("click", () => {
  clock.removeAttribute("time");
  told();
  clock.shadowRoot?.querySelector<HTMLElement>("[part=face]")?.focus();
});

codeSheets({
  clock: () => ({ tag: "solvarv-clock", attributes: [["lat", String(at.lat)], ["lon", String(at.lon)], ["timezone", at.zone], ["live", ""]], css: ["width: 320px;"] }),
});
told();
show();
