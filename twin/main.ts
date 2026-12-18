import "@fontsource-variable/familjen-grotesk";
import { DAY, clockTime, duration, isoDay, moonAge, parseDay, sunDay, wallClock, type DayNumber } from "../src/sun.js";
import { PlanEditor, type Tool } from "./editor.js";
import { compassName, readHome, sampleHome, type Home } from "./home.js";
import { TwinScene, heatColour } from "./scene.js";
import { monthTable, moonAt, patchesAt, shaftsAt, placeOf, roomDays, roomYear, sunClock, toPlan, type RoomDay, type RoomYear } from "./sunlight.js";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const STORE = "hometwin:home", TRACE = "hometwin:trace";

const CITIES: [string, number, number, string][] = [
  ["Stockholm", 59.3293, 18.0686, "Europe/Stockholm"],
  ["Göteborg", 57.7089, 11.9746, "Europe/Stockholm"],
  ["Malmö", 55.605, 13.0038, "Europe/Stockholm"],
  ["Umeå", 63.8258, 20.263, "Europe/Stockholm"],
  ["Kiruna", 67.8558, 20.2253, "Europe/Stockholm"],
  ["Oslo", 59.9139, 10.7522, "Europe/Oslo"],
  ["Helsinki", 60.1699, 24.9384, "Europe/Helsinki"],
  ["Copenhagen", 55.6761, 12.5683, "Europe/Copenhagen"],
  ["Berlin", 52.52, 13.405, "Europe/Berlin"],
  ["London", 51.5072, -0.1276, "Europe/London"],
  ["Madrid", 40.4168, -3.7038, "Europe/Madrid"],
  ["New York", 40.7128, -74.006, "America/New_York"],
  ["Singapore", 1.3521, 103.8198, "Asia/Singapore"],
  ["Sydney", -33.8688, 151.2093, "Australia/Sydney"],
];

// ---- State ----

let home: Home = loadHome();
const now = wallClock(Date.now(), home.site.timeZone);
let day: DayNumber = now.day;
let minute = now.minute;
let days: RoomDay[] = [];
let year: RoomYear | null = null;
let heatOn = false;
let playing = false;

const scene = new TwinScene($("three"));
const editor = new PlanEditor($("plan-host"), home);
scene.onSkyColour = (top, bottom, light) => {
  const stage = $("stage");
  stage.style.setProperty("--sky-top", top);
  stage.style.setProperty("--sky-low", bottom);
  stage.classList.toggle("bright", light > 0.55);
};

function loadHome(): Home {
  const fromLink = location.hash.startsWith("#h=");
  try {
    const saved = !fromLink && localStorage.getItem(STORE);
    if (saved) return readHome(saved);
  } catch {
    /* a broken save falls back to the sample */
  }
  return sampleHome();
}

// ---- Changes flow from the editor to everything else ----

let rebuild = 0;
editor.onChange = (h, done) => {
  home = h;
  if (!rebuild)
    rebuild = requestAnimationFrame(() => {
      rebuild = 0;
      scene.setHome(home);
      refreshDay();
      refreshLight();
    });
  if (done) {
    year = null;
    refreshYear();
    save();
    showSite();
  }
};
editor.onSelect = () => {
  const shown = editor.inspector($("inspector"), $("inspector-title"));
  $("inspector-panel").hidden = !shown;
  highlightRow();
  drawCalendar();
};
editor.onHint = (text) => hint(text);

function setHome(h: Home, fresh: boolean) {
  home = h;
  editor.setHome(h, fresh);
  scene.setHome(h, fresh);
  year = null;
  refreshDay();
  refreshYear();
  refreshLight();
  showSite();
  editor.onSelect(editor.selected);
  save();
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(home));
  } catch {
    /* private mode or full: the link still works */
  }
}

// ---- Time ----

function refreshLight() {
  const sun = sunClock(day, home)(minute);
  const moon = moonAt(day, minute, home);
  const ms = (day * DAY) + minute * 60_000;
  const age = moonAge(ms);
  const lit = (1 - Math.cos(age * 2 * Math.PI)) / 2;
  scene.setLight({ sun: toPlan(sun, home.site.north), moon: toPlan(moon, home.site.north), moonLight: lit });
  editor.patches = patchesAt(home, toPlan(sun, home.site.north)).map((p) => p.patch);
  scene.setShafts(shaftsAt(home, toPlan(sun, home.site.north)));
  editor.render();
  const alt = (Math.asin(sun[2]) * 180) / Math.PI;
  const az = ((Math.atan2(sun[0], sun[1]) * 180) / Math.PI + 360) % 360;
  const moonAlt = (Math.asin(moon[2]) * 180) / Math.PI;
  $("clock").innerHTML = "";
  const big = document.createElement("b");
  big.textContent = clockTime(minute);
  const small = document.createElement("span");
  small.textContent = alt > -0.833
    ? `Sun ${Math.round(alt)}° high in the ${compassName(az)}`
    : moonAlt > 0
      ? `Night. Moon ${Math.round(moonAlt)}° up, ${Math.round(lit * 100)} % lit`
      : alt > -6 ? "Twilight" : "Night";
  $("clock").append(big, small);
  ($("time") as HTMLInputElement).value = String(minute);
  drawRoomBars();
}

function refreshDay() {
  days = roomDays(home, day);
  const sd = sunDay(day, placeOf(home));
  const rows = $("rooms");
  rows.textContent = "";
  const text = new Map<string, string>();
  const heat = new Map<string, number>();
  for (const d of days) {
    const tr = document.createElement("tr");
    tr.dataset.room = d.room.id;
    const name = document.createElement("td");
    name.textContent = d.room.name;
    const sun = document.createElement("td");
    sun.className = "num";
    sun.textContent = d.windows ? (d.minutes ? duration(d.minutes) : "none") : "no window";
    const bar = document.createElement("td");
    bar.className = "day-col";
    bar.append(Object.assign(document.createElement("canvas"), { className: "daybar" }));
    const yr = document.createElement("td");
    yr.append(Object.assign(document.createElement("canvas"), { className: "yearbar" }));
    tr.append(name, sun, bar, yr);
    tr.title = d.spans.length ? d.spans.map(([a, b]) => `${clockTime(a)}–${clockTime(b)}`).join(", ") : "No direct sun this day";
    tr.addEventListener("click", () => editor.select({ type: "room", id: d.room.id }));
    rows.append(tr);
    text.set(d.room.id, d.windows ? (d.minutes ? `${duration(d.minutes)} sun` : "no sun") : "");
    heat.set(d.room.id, sd.daylight ? d.minutes / sd.daylight : 0);
  }
  scene.setRoomText(text);
  scene.setHeat(heatOn ? heat : null);
  $("rooms-day").textContent = new Date(day * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const daylight = sd.daylight >= 1440 ? "Midnight sun" : sd.daylight <= 0 ? "Polar night" : `Day ${duration(sd.daylight)}, ${clockTime(sd.sunrise ?? 0)}–${clockTime(sd.sunset ?? 0)}`;
  $("rooms-note").textContent = `${daylight}. Direct sun through the glass, past the depth of the wall${home.site.horizon ? ` and over a ${home.site.horizon}° skyline` : ", open sky"}. Hover a row for the times.`;
  ($("date") as HTMLInputElement).value = isoDay(day);
  drawStrip();
  highlightRow();
  drawYearBars();
}

function refreshYear() {
  const y = new Date(day * DAY).getUTCFullYear();
  if (!year || new Date(year.days[0]! * DAY).getUTCFullYear() !== y) year = roomYear(home, y);
  drawYearBars();
}

function highlightRow() {
  const sel = editor.selected;
  for (const tr of $("rooms").querySelectorAll("tr")) tr.classList.toggle("selected", sel?.type === "room" && tr.dataset.room === sel.id);
}

function canvasFor(c: HTMLCanvasElement) {
  const r = c.getBoundingClientRect();
  const k = devicePixelRatio || 1;
  c.width = Math.max(1, Math.round(r.width * k));
  c.height = Math.max(1, Math.round(r.height * k));
  const g = c.getContext("2d")!;
  g.scale(k, k);
  return { g, w: r.width, h: r.height };
}

function drawRoomBars() {
  $("rooms").querySelectorAll<HTMLCanvasElement>("canvas.daybar").forEach((c, i) => {
    const d = days[i];
    if (!d) return;
    const { g, w, h } = canvasFor(c);
    g.fillStyle = "rgba(167,169,192,0.14)";
    g.fillRect(0, h / 2 - 3, w, 6);
    g.fillStyle = "#f5c46a";
    for (const [a, b] of d.spans) g.fillRect((a / 1440) * w, h / 2 - 5, Math.max(1, ((b - a) / 1440) * w), 10);
    g.fillStyle = "rgba(243,242,248,0.85)";
    g.fillRect((minute / 1440) * w - 0.5, 1, 1, h - 2);
  });
  drawCalendar();
}

/** The room the year chart shows: the selected one, or the one with the most sun. */
function calendarRoom(): number {
  const sel = editor.selected;
  if (sel?.type === "room") {
    const i = home.rooms.findIndex((r) => r.id === sel.id);
    if (i >= 0) return i;
  }
  if (!year) return -1;
  let best = -1, most = -1;
  year.minutes.forEach((m, i) => {
    const t = m.reduce((a, b) => a + b, 0);
    if (t > most) [best, most] = [i, t];
  });
  return best;
}

/** Week by week across, hour by hour down: when the sun is in the room through the year. */
function drawCalendar() {
  const c = $("cal") as HTMLCanvasElement;
  const i = calendarRoom();
  const room = home.rooms[i];
  c.closest("section")!.hidden = !room || !year;
  if (!room || !year) return;
  $("cal-room").textContent = room.name.toLowerCase();
  const total = (year.minutes[i] ?? []).reduce((a, b) => a + b, 0) * 7 / 60;
  $("cal-total").textContent = total ? `about ${Math.round(total / 10) * 10} h of sun a year` : "no direct sun all year";
  const { g, w, h } = canvasFor(c);
  const left = 20, bottom = 14, pw = w - left, ph = h - bottom;
  const cw = pw / year.days.length;
  const y = (m: number) => (m / 1440) * ph;
  year.days.forEach((d, k) => {
    const x = left + k * cw;
    g.fillStyle = "#0d0f1c";
    g.fillRect(x, 0, cw + 0.5, ph);
    const sd = sunDay(d, placeOf(home));
    g.fillStyle = "#2b3150";
    if (sd.daylight >= 1440) g.fillRect(x, 0, cw + 0.5, ph);
    else if (sd.sunrise !== null && sd.sunset !== null) {
      if (sd.sunset > sd.sunrise) g.fillRect(x, y(sd.sunrise), cw + 0.5, y(sd.sunset - sd.sunrise));
      else {
        g.fillRect(x, 0, cw + 0.5, y(sd.sunset));
        g.fillRect(x, y(sd.sunrise), cw + 0.5, ph - y(sd.sunrise));
      }
    }
    g.fillStyle = "#f5c46a";
    for (const [a, b] of year!.spans[i]?.[k] ?? []) g.fillRect(x, y(a), cw + 0.5, Math.max(1, y(b - a)));
  });
  // Where we are: this week and this minute.
  const week = Math.min(51, Math.max(0, Math.floor((day - year.days[0]! + 3) / 7)));
  g.strokeStyle = "rgba(243,242,248,0.9)";
  g.lineWidth = 1;
  g.strokeRect(left + week * cw + 0.5, 0.5, cw, ph - 1);
  g.fillStyle = "rgba(243,242,248,0.35)";
  g.fillRect(left, y(minute) - 0.5, pw, 1);
  g.fillStyle = "#a7a9c0";
  g.font = "10px 'Familjen Grotesk Variable', sans-serif";
  g.textAlign = "right";
  for (const hr of [6, 12, 18]) g.fillText(String(hr).padStart(2, "0"), left - 4, y(hr * 60) + 3);
  g.textAlign = "center";
  "JFMAMJJASOND".split("").forEach((m, k) => g.fillText(m, left + ((k + 0.5) / 12) * pw, h - 2));
}

function drawYearBars() {
  if (!year) return;
  const thisWeek = Math.min(51, Math.max(0, Math.floor((day - year.days[0]! + 3) / 7)));
  $("rooms").querySelectorAll<HTMLCanvasElement>("canvas.yearbar").forEach((c, i) => {
    const mins = year!.minutes[i];
    if (!mins) return;
    const { g, w, h } = canvasFor(c);
    const bw = w / mins.length;
    mins.forEach((m, k) => {
      const v = Math.min(1, m / 900);
      g.fillStyle = k === thisWeek ? "#f3f2f8" : `#${heatColour(Math.min(1, m / 720)).getHexString()}`;
      const bh = Math.max(1, v * (h - 2));
      g.fillRect(k * bw, h - bh, Math.max(1, bw - 0.6), bh);
    });
  });
}

/** The day under the time slider: dark at night, light by day, with the hours marked. */
function drawStrip() {
  const c = $("strip") as HTMLCanvasElement;
  const { g, w, h } = canvasFor(c);
  const sun = sunClock(day, home);
  const steps = 288;
  for (let i = 0; i < steps; i++) {
    const up = sun(((i + 0.5) / steps) * 1440)[2];
    const day = Math.min(1, Math.max(0, (up + 0.1) / 0.3));
    const warm = Math.max(0, 1 - Math.abs(up) / 0.15) * (up > -0.15 ? 1 : 0);
    const r = 20 + day * 150 + warm * 90, gg = 22 + day * 160 + warm * 40, b = 40 + day * 170 - warm * 30;
    g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
    g.fillRect((i / steps) * w, 0, w / steps + 1, h);
  }
  g.fillStyle = "rgba(7,8,15,0.55)";
  g.font = "11px 'Familjen Grotesk Variable', sans-serif";
  for (let hr = 3; hr < 24; hr += 3) {
    const x = (hr / 24) * w;
    g.fillRect(x - 0.5, h - 6, 1, 6);
    g.fillText(String(hr).padStart(2, "0"), x + 3, h - 3);
  }
}

// ---- Place ----

const city = $("city") as HTMLSelectElement;
city.add(new Option("Custom place", ""));
for (const [name] of CITIES) city.add(new Option(name, name));
city.addEventListener("change", () => {
  const c = CITIES.find(([n]) => n === city.value);
  if (c) editor.edit((h) => Object.assign(h.site, { lat: c[1], lon: c[2], timeZone: c[3], name: c[0] }));
});
const numberInput = (id: string, set: (v: number) => void) =>
  $(id).addEventListener("change", (e) => {
    const v = Number((e.target as HTMLInputElement).value);
    if (Number.isFinite(v)) editor.edit(() => set(v));
  });
numberInput("lat", (v) => (editor.home.site.lat = Math.max(-89.9, Math.min(89.9, v))));
numberInput("lon", (v) => (editor.home.site.lon = ((v + 540) % 360) - 180));
numberInput("north", (v) => (editor.home.site.north = ((v % 360) + 360) % 360));
$("tz").addEventListener("change", (e) => {
  const tz = (e.target as HTMLInputElement).value.trim();
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    editor.edit((h) => (h.site.timeZone = tz));
  } catch {
    (e.target as HTMLInputElement).value = home.site.timeZone;
  }
});
const horizon = $("horizon") as HTMLInputElement;
let sliding = false;
horizon.addEventListener("input", () => {
  if (!sliding) editor.checkpoint();
  sliding = true;
  home.site.horizon = Number(horizon.value);
  $("horizon-out").textContent = home.site.horizon ? `${horizon.value}°` : "open";
  editor.onChange(home, false);
});
horizon.addEventListener("change", () => {
  sliding = false;
  editor.onChange(home, true);
});

function showSite() {
  const s = home.site;
  ($("lat") as HTMLInputElement).value = String(s.lat);
  ($("lon") as HTMLInputElement).value = String(s.lon);
  ($("tz") as HTMLInputElement).value = s.timeZone;
  ($("north") as HTMLInputElement).value = String(Math.round(s.north));
  horizon.value = String(s.horizon);
  $("horizon-out").textContent = s.horizon ? `${s.horizon}°` : "open";
  const match = CITIES.find(([, lat, lon]) => Math.abs(lat - s.lat) < 0.2 && Math.abs(lon - s.lon) < 0.2);
  city.value = match ? match[0] : "";
  if (!match && city.options[0]) city.options[0].text = s.name ? s.name : "Custom place";
  drawDial();
}

/** The north dial: an arrow to drag round to where north is on the plan. */
const dial = $("dial") as unknown as SVGSVGElement;
function drawDial() {
  const n = home.site.north;
  dial.setAttribute("aria-valuenow", String(Math.round(n)));
  dial.innerHTML = `<circle r="44" class="face"/>
    ${Array.from({ length: 12 }, (_, i) => `<line class="tick" x1="0" y1="-44" x2="0" y2="${i % 3 ? -39 : -35}" transform="rotate(${i * 30})"/>`).join("")}
    <text class="up" y="-27">plan up</text>
    <g transform="rotate(${n})"><path class="arrow" d="M0,-40 L9,8 L0,1 L-9,8 Z"/><text class="n" y="-46" transform="rotate(${-n} 0 -46)">N</text></g>`;
}
let dialDrag = false;
const dialAngle = (e: PointerEvent) => {
  const r = dial.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
  const deg = (Math.atan2(x, -y) * 180) / Math.PI;
  return Math.round(((deg + 360) % 360) / (e.shiftKey ? 1 : 5)) * (e.shiftKey ? 1 : 5) % 360;
};
dial.addEventListener("pointerdown", (e) => {
  dialDrag = true;
  dial.setPointerCapture(e.pointerId);
  editor.checkpoint();
  home.site.north = dialAngle(e);
  editor.onChange(home, false);
  drawDial();
});
dial.addEventListener("pointermove", (e) => {
  if (!dialDrag) return;
  home.site.north = dialAngle(e);
  ($("north") as HTMLInputElement).value = String(home.site.north);
  editor.onChange(home, false);
  drawDial();
});
dial.addEventListener("pointerup", () => {
  if (!dialDrag) return;
  dialDrag = false;
  editor.onChange(home, true);
});
dial.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 15 : 1;
  const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? step : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : 0;
  if (!d) return;
  e.preventDefault();
  editor.edit((h) => (h.site.north = (h.site.north + d + 360) % 360));
});

// ---- Time controls ----

const time = $("time") as HTMLInputElement;
time.addEventListener("input", () => {
  minute = Number(time.value);
  refreshLight();
});
$("date").addEventListener("change", (e) => {
  const d = parseDay((e.target as HTMLInputElement).value);
  if (Number.isNaN(d)) return;
  setDay(d);
});
function setDay(d: DayNumber) {
  day = d;
  refreshDay();
  refreshYear();
  refreshLight();
}
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-day]"))
  b.addEventListener("click", () => {
    const which = b.dataset.day!;
    if (which === "today") {
      const t = wallClock(Date.now(), home.site.timeZone);
      minute = t.minute;
      return setDay(t.day);
    }
    const y = new Date(day * DAY).getUTCFullYear();
    // In the south the seasons turn round, so midsummer is in December there.
    const south = home.site.lat < 0 && which !== "03-20";
    const md = south ? (which === "06-21" ? "12-21" : "06-21") : which;
    setDay(parseDay(`${y}-${md}`));
  });
const play = $("play");
let last = 0;
play.addEventListener("click", () => {
  playing = !playing;
  play.textContent = playing ? "❚❚" : "▶";
  play.setAttribute("aria-label", playing ? "Pause" : "Play the day");
  last = performance.now();
  if (playing) requestAnimationFrame(tick);
});
function tick(t: number) {
  if (!playing) return;
  const dt = Math.min(100, t - last);
  last = t;
  minute = (minute + dt * 0.12) % 1440; // a day in 12 seconds
  refreshLight();
  requestAnimationFrame(tick);
}

// ---- Views, tools and files ----

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-view]"))
  b.addEventListener("click", () => {
    const main = $("main");
    main.className = b.dataset.view!;
    for (const o of document.querySelectorAll("[data-view]")) o.setAttribute("aria-pressed", String(o === b));
    requestAnimationFrame(() => {
      editor.fitView();
      drawRoomBars();
      drawYearBars();
    });
  });
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-tool]"))
  b.addEventListener("click", () => editor.setTool(b.dataset.tool as Tool));
const origSetTool = editor.setTool.bind(editor);
editor.setTool = (t: Tool) => {
  origSetTool(t);
  for (const o of document.querySelectorAll("[data-tool]")) o.setAttribute("aria-pressed", String((o as HTMLElement).dataset.tool === t));
};
$("heat").addEventListener("click", () => {
  heatOn = !heatOn;
  $("heat").setAttribute("aria-pressed", String(heatOn));
  refreshDay();
});
$("reset-view").addEventListener("click", () => scene.frameView());
$("walls").addEventListener("click", () => {
  scene.setFullWalls(!scene.fullWalls);
  $("walls").setAttribute("aria-pressed", String(scene.fullWalls));
});
$("report").addEventListener("click", () => {
  const y = new Date(day * DAY).getUTCFullYear();
  const t = monthTable(home, y);
  const yr = year ?? roomYear(home, y);
  const s = home.site;
  const cell = (v: string) => (/[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    `# Hours of direct sun per room on the 21st of each month, ${y}`,
    `# ${s.name ?? "Place"}: ${s.lat}, ${s.lon}. North ${s.north}° from plan up. Skyline ${s.horizon ? `${s.horizon}°` : "open (neighbours not counted)"}.`,
    ["Room", ...t.months.map((d) => new Date(d * DAY).toLocaleString("en-GB", { month: "short", timeZone: "UTC" })), "Year (h)"].join(","),
    ...home.rooms.map((r, i) => [cell(r.name), ...t.hours[i]!.map((v) => v.toFixed(1)), String(Math.round(((yr.minutes[i] ?? []).reduce((a, b) => a + b, 0) * 7) / 60))].join(",")),
  ];
  const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `sun-per-room-${y}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
});

$("new").addEventListener("click", () => {
  if (home.walls.length && !confirm("Start a new plan? The one you have is replaced. Save it first if you want to keep it.")) return;
  setHome({ ...home, walls: [], openings: [], rooms: [] }, true);
  editor.setTool("wall");
});
$("sample").addEventListener("click", () => {
  if (home.walls.length && !confirm("Load the sample flat? The plan you have is replaced.")) return;
  setHome(sampleHome(), true);
});
$("save").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(home, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "home.json" });
  a.click();
  URL.revokeObjectURL(a.href);
});
$("open").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    setHome(readHome(await f.text()), true);
  } catch (err) {
    toast(`Could not open ${f.name}: ${(err as Error).message}`);
  }
  (e.target as HTMLInputElement).value = "";
});
$("share").addEventListener("click", async () => {
  const link = `${location.origin}${location.pathname}#h=${await pack(JSON.stringify(home))}`;
  history.replaceState(null, "", link);
  try {
    await navigator.clipboard.writeText(link);
    flash($("share"), "Link copied");
  } catch {
    flash($("share"), "Link in the address bar");
  }
});

/** A short message at the top of the page that goes away by itself. */
function toast(text: string) {
  const t = Object.assign(document.createElement("div"), { className: "toast", textContent: text, role: "status" });
  document.body.append(t);
  setTimeout(() => t.remove(), 5000);
}

function flash(b: HTMLElement, text: string) {
  const was = b.textContent;
  b.textContent = text;
  setTimeout(() => (b.textContent = was), 1600);
}

async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function unpack(code: string): Promise<string> {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

// ---- Tracing a picture of a plan ----

$("trace").addEventListener("click", () => $("trace-file").click());
$("trace-file").addEventListener("change", (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const src = String(reader.result);
    editor.setTrace({ src, x: 0, y: 10, width: 14, opacity: 0.55 });
    try {
      localStorage.setItem(TRACE, JSON.stringify(editor.trace));
    } catch {
      /* too big to keep: fine for this visit */
    }
    editor.fitView();
    editor.measure();
  };
  reader.readAsDataURL(f);
  (e.target as HTMLInputElement).value = "";
});
try {
  const t = localStorage.getItem(TRACE);
  if (t) editor.setTrace(JSON.parse(t));
} catch {
  /* no trace */
}

function hint(text: string) {
  const h = $("hint");
  h.textContent = "";
  if (text === "measure") {
    const label = document.createElement("label");
    label.append("That line is ");
    const input = Object.assign(document.createElement("input"), { type: "number", step: "0.01", min: "0.1", placeholder: "3.40" });
    label.append(input, " m long ");
    const ok = Object.assign(document.createElement("button"), { type: "button", textContent: "Set scale", className: "strong" });
    ok.addEventListener("click", () => {
      editor.setMeasured(Number(input.value));
      saveTrace();
    });
    input.addEventListener("keydown", (e) => e.key === "Enter" && ok.click());
    h.append(label, ok);
    input.focus();
    return;
  }
  h.append(text);
  if (editor.trace) {
    const opacity = Object.assign(document.createElement("input"), { type: "range", min: "0.1", max: "1", step: "0.05", value: String(editor.trace.opacity), title: "How strong the traced plan shows" });
    opacity.addEventListener("input", () => {
      editor.setTrace({ ...editor.trace!, opacity: Number(opacity.value) });
      saveTrace();
    });
    const rescale = Object.assign(document.createElement("button"), { type: "button", textContent: "Scale" });
    rescale.addEventListener("click", () => editor.measure());
    const drop = Object.assign(document.createElement("button"), { type: "button", textContent: "Hide plan" });
    drop.addEventListener("click", () => {
      editor.setTrace(null);
      localStorage.removeItem(TRACE);
      hint("");
    });
    const box = document.createElement("span");
    box.className = "trace-tools";
    box.append("Traced plan ", opacity, rescale, drop);
    h.append(box);
  }
}
function saveTrace() {
  try {
    if (editor.trace) localStorage.setItem(TRACE, JSON.stringify(editor.trace));
  } catch {
    /* too big */
  }
}

document.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("input, select, textarea, [role=slider]")) return;
  if (e.key === " " && !e.ctrlKey) {
    e.preventDefault();
    play.click();
    return;
  }
  if (editor.key(e)) e.preventDefault();
});
addEventListener("resize", () => {
  drawStrip();
  drawRoomBars();
  drawYearBars();
});

// ---- Start ----

/** Opens the plan in a shared link (#h=…), then takes the link out of the address. */
async function openLink(): Promise<boolean> {
  if (!location.hash.startsWith("#h=")) return false;
  let opened = false;
  try {
    home = readHome(await unpack(location.hash.slice(3)));
    opened = true;
  } catch {
    toast("The link could not be read, so the plan you had is shown instead.");
  }
  // From here on the plan lives in this browser; a reload must not bring the link's version back.
  history.replaceState(null, "", location.pathname);
  return opened;
}
addEventListener("hashchange", async () => {
  if (await openLink()) setHome(home, true);
});

(async () => {
  await openLink();
  setHome(home, true);
  editor.setTool("select");
  // Debug handle for checking in the console.
  (window as unknown as { twin: unknown }).twin = { get home() { return home; }, scene, editor, setDay, setMinute: (m: number) => { minute = m; refreshLight(); } };
})();
