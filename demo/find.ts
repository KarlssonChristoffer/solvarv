// Finding a place: a field that suggests the visitor's own location, the places they chose before, a few to try,
// and anywhere else by name from Open-Meteo's list of places.

export type Spot = { name: string; lat: number; lon: number; zone: string; why?: string };

export const MINE = "My location";
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const KEPT = "solvarv-place";
const RECENT = "solvarv-recent";
const same = (a: Spot, b: Spot) => a.name === b.name && Math.abs(a.lat - b.lat) < 0.2 && Math.abs(a.lon - b.lon) < 0.2;

/** The places chosen before this one, newest first. */
function recent(): Spot[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT) ?? "[]") as Spot[];
    return Array.isArray(list) ? list.filter((p) => p && Number.isFinite(p.lat) && p.zone) : [];
  } catch { return []; }
}

/** Places with this name, the largest first. Nothing is sent until something is typed. */
async function lookUp(name: string, count = 8): Promise<(Spot & { more: string })[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=${count}&language=en&format=json`;
  const answer = await fetch(url, { signal: AbortSignal.timeout(8000), referrerPolicy: "no-referrer", credentials: "omit" });
  if (!answer.ok) throw new Error(`${answer.status}`);
  const { results = [] } = (await answer.json()) as { results?: { name: string; latitude: number; longitude: number; timezone?: string; admin1?: string; country?: string }[] };
  return results.filter((r) => r.timezone).map((r) => ({
    name: r.name, lat: r.latitude, lon: r.longitude, zone: r.timezone!,
    more: [r.admin1, r.country].filter((s) => s && s !== r.name).join(", "),
  }));
}

/** Where the visitor is, if the browser may say. Their own time zone goes with it. */
function locate(): Promise<Spot> {
  return new Promise((done, fail) => navigator.geolocation.getCurrentPosition(
    (p) => done({ name: MINE, lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100, zone: ZONE }),
    fail, { maximumAge: 3_600_000, timeout: 10_000 },
  ));
}

/** The place chosen on the last visit, if any. */
export function keptPlace(): Spot | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Spot | null;
    if (kept && Number.isFinite(kept.lat) && Number.isFinite(kept.lon) && kept.zone) return kept;
  } catch { /* nothing kept */ }
  return null;
}

/** One of the demo's own places in the visitor's time zone, if one is. */
export const zonePlace = (own: Spot[]) => own.find((p) => p.zone === ZONE) ?? null;

/** A closer guess, which takes a moment: the visitor's location if the browser already may say it,
 *  else the largest place named like the visitor's time zone. */
export async function betterPlace(own: Spot[]): Promise<Spot | null> {
  try {
    if ((await navigator.permissions?.query({ name: "geolocation" }))?.state === "granted") return await locate();
  } catch { /* not allowed */ }
  if (zonePlace(own)) return null;
  const city = ZONE.split("/").pop()!.replace(/_/g, " ");
  try {
    const found = (await lookUp(city, 5)).find((p) => p.zone === ZONE);
    if (found) return { name: found.name, lat: found.lat, lon: found.lon, zone: found.zone };
  } catch { /* offline */ }
  return null;
}

/** Remembers the place for the next visit. */
export function keep(place: Spot) {
  const { why: _, ...spot } = place;
  try {
    localStorage.setItem(KEPT, JSON.stringify(spot));
    localStorage.setItem(RECENT, JSON.stringify([spot, ...recent().filter((p) => !same(p, spot))].slice(0, 4)));
  } catch { /* private mode */ }
}

/** Makes every `.find` a place search. `pick` gets the chosen place; `show` puts a place's name in all of them. */
export function finders(own: Spot[], pick: (place: Spot) => void) {
  const boxes = [...document.querySelectorAll<HTMLElement>(".find")];
  let n = 0;
  for (const box of boxes) {
    const field = box.querySelector("input")!;
    const list = box.querySelector<HTMLElement>("[role=listbox]")!;
    list.id ||= `places-${n++}`;
    field.setAttribute("aria-controls", list.id);
    let shown: { spot: Spot | null; more: string }[] = [];
    let at = -1;
    let asked = 0;
    let soon: ReturnType<typeof setTimeout>;
    let before = "";

    const open = (on: boolean) => {
      list.hidden = !on;
      field.setAttribute("aria-expanded", String(on));
      if (!on) at = -1;
    };
    const mark = (i: number) => {
      at = i;
      list.querySelectorAll("[role=option]").forEach((o, j) => o.setAttribute("aria-selected", String(j === i)));
      const o = list.children[i] as HTMLElement | undefined;
      if (o) field.setAttribute("aria-activedescendant", o.id);
      else field.removeAttribute("aria-activedescendant");
      o?.scrollIntoView({ block: "nearest" });
    };
    const draw = (rows: typeof shown, note = "") => {
      shown = rows;
      list.replaceChildren(...rows.map((r, i) => {
        const li = document.createElement("li");
        li.role = "option";
        li.id = `${list.id}-${i}`;
        li.textContent = r.spot?.name ?? MINE;
        if (r.more) li.append(Object.assign(document.createElement("small"), { textContent: r.more }));
        li.addEventListener("pointerdown", (e) => e.preventDefault());
        li.addEventListener("click", () => choose(i));
        return li;
      }));
      if (note) list.append(Object.assign(document.createElement("li"), { className: "note", textContent: note }));
      mark(rows.length ? 0 : -1);
      open(true);
    };
    // Before anything is typed: the visitor's location, the last places they chose, and a few to try.
    const ours = () => {
      const current = keptPlace();
      const last = recent().filter((p) => !current || !same(p, current)).slice(0, 2);
      const tries = own.filter((p) => p.why && !last.some((l) => same(l, p)) && !(current && same(p, current)));
      return [
        ...("geolocation" in navigator ? [{ spot: null, more: "Asks the browser" }] : []),
        ...last.map((spot) => ({ spot, more: "Chosen before" })),
        ...tries.map((spot) => ({ spot, more: spot.why! })),
      ];
    };
    const choose = async (i: number) => {
      const row = shown[i];
      if (!row) return;
      open(false);
      if (row.spot) return done(row.spot);
      field.value = "Finding you…";
      try {
        done(await locate());
      } catch {
        field.value = before;
        draw(ours(), "The browser would not say where you are.");
      }
    };
    const done = (spot: Spot) => {
      before = spot.name;
      keep(spot);
      pick(spot);
      field.blur();
    };
    const search = () => {
      clearTimeout(soon);
      const q = field.value.trim();
      if (q.length < 2) return draw(ours());
      const lower = q.toLowerCase();
      const near = own.filter((p) => p.name.toLowerCase().startsWith(lower)).map((spot) => ({ spot, more: "" }));
      draw(near, near.length ? "" : "Looking…");
      const ask = ++asked;
      soon = setTimeout(async () => {
        try {
          const found = (await lookUp(q)).filter((f) => !near.some((p) => p.spot.name === f.name && Math.abs(p.spot.lat - f.lat) < 0.2));
          if (ask !== asked) return;
          const rows = [...near, ...found.map(({ more, ...spot }) => ({ spot, more }))];
          draw(rows, rows.length ? "" : "No place by that name.");
        } catch {
          if (ask === asked) draw(near, "The list of places could not be reached.");
        }
      }, 250);
    };

    field.addEventListener("focus", () => {
      before = field.value;
      field.select();
      draw(ours());
    });
    field.addEventListener("input", search);
    // Leaving without choosing puts back the place that is shown.
    field.addEventListener("blur", () => {
      open(false);
      field.value = before;
    });
    field.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) return draw(ours());
        const count = shown.length;
        if (count) mark((at + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (at >= 0) choose(at);
      } else if (e.key === "Escape") {
        field.value = before;
        open(false);
        field.blur();
      }
    });
    open(false);
  }
  return {
    show(place: Spot) {
      for (const box of boxes) box.querySelector("input")!.value = place.name;
    },
  };
}
