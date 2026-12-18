// The home format, as in docs/home-twin-plan.md, cut down to what milestone 1 needs: one level,
// walls, openings in them, rooms and the place. Lengths in metres. Plan space: x to the right and
// y up on the drawing. `north` turns plan space against the compass.

export type Vec = [number, number];

export type Site = {
  lat: number;
  lon: number;
  timeZone: string;
  /** Degrees clockwise from plan +y (up on the drawing) to true north. */
  north: number;
  /** How high the skyline stands all round, in degrees. 0 is open sky down to the horizon. */
  horizon: number;
  /** What the place is called, for people. */
  name?: string;
};

export type Wall = { id: string; a: Vec; b: Vec; thickness: number; height: number };

export type OpeningKind = "window" | "balcony-door" | "door" | "opening";
export type Opening = {
  id: string;
  wall: string;
  kind: OpeningKind;
  /** From the wall's start a to the middle of the opening, along the wall. */
  offset: number;
  width: number;
  sill: number;
  head: number;
};

export type RoomKind = "living" | "bedroom" | "kitchen" | "bath" | "hall" | "other";
export type Room = { id: string; name: string; kind: RoomKind; outline: Vec[] };

export type Home = {
  format: "hometwin/0.1";
  site: Site;
  level: { height: number };
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
};

export const KINDS: OpeningKind[] = ["window", "balcony-door", "door", "opening"];
export const ROOM_KINDS: RoomKind[] = ["living", "bedroom", "kitchen", "bath", "hall", "other"];

/** Openings that let the sun in when they are in an outer wall. */
export const glazed = (o: Opening) => o.kind === "window" || o.kind === "balcony-door";

export const DEFAULTS: Record<OpeningKind, { width: number; sill: number; head: number }> = {
  window: { width: 1.2, sill: 0.8, head: 2.1 },
  "balcony-door": { width: 0.9, sill: 0, head: 2.1 },
  door: { width: 0.9, sill: 0, head: 2.1 },
  opening: { width: 1.2, sill: 0, head: 2.1 },
};

// ---- Plane geometry ----

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
export const length = (a: Vec) => Math.hypot(a[0], a[1]);
export const unit = (a: Vec): Vec => scale(a, 1 / (length(a) || 1));

/** Signed area: positive when the corners run counter-clockwise. */
export function signedArea(poly: Vec[]): number {
  let s = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  });
  return s / 2;
}
export const area = (poly: Vec[]) => Math.abs(signedArea(poly));

export function centroid(poly: Vec[]): Vec {
  const s = signedArea(poly);
  if (Math.abs(s) < 1e-9) return poly.reduce((m, p) => add(m, scale(p, 1 / poly.length)), [0, 0] as Vec);
  let cx = 0, cy = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const c = a[0] * b[1] - b[0] * a[1];
    cx += (a[0] + b[0]) * c;
    cy += (a[1] + b[1]) * c;
  });
  return [cx / (6 * s), cy / (6 * s)];
}

export function inside(p: Vec, poly: Vec[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** The part of `subject` (any simple polygon) inside `clip` (convex, either way round). */
export function clipConvex(subject: Vec[], clip: Vec[]): Vec[] {
  const turn = Math.sign(signedArea(clip)) || 1;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i]!, b = clip[(i + 1) % clip.length]!;
    const side = (p: Vec) => turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const next: Vec[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length]!;
      const sp = side(p), sq = side(q);
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) next.push(add(p, scale(sub(q, p), sp / (sp - sq))));
    });
    out = next;
  }
  return out;
}

/** The nearest point on the segment a–b, and how far along it is (0 to 1). */
export function nearestOnSegment(p: Vec, a: Vec, b: Vec): { at: Vec; t: number; distance: number } {
  const d = sub(b, a);
  const t = Math.min(1, Math.max(0, dot(sub(p, a), d) / (dot(d, d) || 1)));
  const at = add(a, scale(d, t));
  return { at, t, distance: length(sub(p, at)) };
}

// ---- Compass ----

/** Plan directions of true east and true north. */
export function axes(north: number): { east: Vec; northward: Vec } {
  const r = (north * Math.PI) / 180;
  return { east: [Math.cos(r), -Math.sin(r)], northward: [Math.sin(r), Math.cos(r)] };
}

/** A plan direction as a compass bearing, degrees from north toward east. */
export function bearing(dir: Vec, north: number): number {
  const { east, northward } = axes(north);
  const deg = (Math.atan2(dot(dir, east), dot(dir, northward)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassName = (deg: number) => POINTS[Math.round(deg / 22.5) % 16]!;

// ---- What the walls and openings mean ----

export type Placed = {
  opening: Opening;
  wall: Wall;
  /** Along the wall, a to b. */
  along: Vec;
  /** The wall's normal pointing out of the room the opening serves (out of the home for an outer wall). */
  out: Vec;
  /** The middle of the opening on the wall's centre line. */
  middle: Vec;
  /** The room on the inner side, and the one on the outer side if the wall is between two rooms. */
  room: Room | null;
  beyond: Room | null;
  /** True when nothing but outdoors is on the outer side, so the sun can come in. */
  outer: boolean;
  /** Compass bearing of `out`. */
  facing: number;
};

export function roomAt(home: Home, p: Vec): Room | null {
  return home.rooms.find((r) => inside(p, r.outline)) ?? null;
}

export function place(home: Home, opening: Opening): Placed | null {
  const wall = home.walls.find((w) => w.id === opening.wall);
  if (!wall) return null;
  const along = unit(sub(wall.b, wall.a));
  const left: Vec = [-along[1], along[0]];
  const middle = add(wall.a, scale(along, opening.offset));
  const probe = wall.thickness / 2 + 0.15;
  const l = roomAt(home, add(middle, scale(left, probe)));
  const r = roomAt(home, add(middle, scale(left, -probe)));
  // The opening serves the room on one side and looks out of the other. With rooms on both sides it
  // is an inner opening; with none on either, guess that left is in.
  let out: Vec, room: Room | null, beyond: Room | null;
  if (l && !r) [out, room, beyond] = [scale(left, -1), l, null];
  else if (r && !l) [out, room, beyond] = [left, r, null];
  else [out, room, beyond] = [scale(left, -1), l, r];
  return { opening, wall, along, out, middle, room, beyond, outer: !(l && r) && !!room, facing: bearing(out, home.site.north) };
}

export const wallLength = (w: Wall) => length(sub(w.b, w.a));

export function uid(prefix: string, taken: { id: string }[]): string {
  let n = taken.length + 1;
  while (taken.some((t) => t.id === `${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/** Puts an opening back inside its wall, and its sill under its head. */
export function fit(opening: Opening, wall: Wall): Opening {
  const len = wallLength(wall);
  const width = Math.min(Math.max(0.3, opening.width), Math.max(0.3, len - 0.1));
  const offset = Math.min(Math.max(width / 2 + 0.05, opening.offset), len - width / 2 - 0.05);
  const head = Math.min(Math.max(0.3, opening.head), wall.height - 0.05);
  const sill = Math.min(Math.max(0, opening.sill), head - 0.2);
  return { ...opening, width, offset, sill, head };
}

/** Reads a home from JSON and makes sure it has what the rest expects. Throws with a reason if not. */
export function readHome(text: string): Home {
  const h = JSON.parse(text) as Partial<Home>;
  if (!h || typeof h !== "object" || !h.site || !Array.isArray(h.walls) || !Array.isArray(h.rooms))
    throw new Error("This is not a home file: it needs site, walls and rooms.");
  const site = h.site;
  if (![site.lat, site.lon, site.north].every((n) => typeof n === "number" && Number.isFinite(n)))
    throw new Error("The site needs lat, lon and north as numbers.");
  return {
    format: "hometwin/0.1",
    site: { ...site, horizon: typeof site.horizon === "number" ? site.horizon : 0, timeZone: site.timeZone || "UTC" },
    level: { height: h.level?.height ?? 2.6 },
    walls: h.walls,
    openings: Array.isArray(h.openings) ? h.openings : [],
    rooms: h.rooms,
  };
}

// ---- A flat to start from ----

/** A three-room flat on the third floor in Stockholm, about 72 m². Plan up looks south-south-west. */
export function sampleHome(): Home {
  const H = 2.6;
  const ext = (id: string, a: Vec, b: Vec): Wall => ({ id, a, b, thickness: 0.35, height: H });
  const int = (id: string, a: Vec, b: Vec): Wall => ({ id, a, b, thickness: 0.12, height: H });
  const win = (id: string, wall: string, offset: number, width = 1.2): Opening => ({ id, wall, kind: "window", offset, width, sill: 0.8, head: 2.1 });
  const door = (id: string, wall: string, offset: number, kind: OpeningKind = "door", width = 0.9): Opening => ({ id, wall, kind, offset, width, sill: 0, head: 2.1 });
  return {
    format: "hometwin/0.1",
    site: { lat: 59.3155, lon: 18.0714, timeZone: "Europe/Stockholm", north: 160, horizon: 0, name: "Södermalm, Stockholm" },
    level: { height: H },
    walls: [
      ext("w1", [0, 0], [10.4, 0]),
      ext("w2", [10.4, 0], [10.4, 7.2]),
      ext("w3", [10.4, 7.2], [0, 7.2]),
      ext("w4", [0, 7.2], [0, 0]),
      int("w5", [0, 3.4], [5.4, 3.4]),
      int("w6", [5.4, 2.2], [5.4, 7.2]),
      int("w7", [5.4, 4.2], [10.4, 4.2]),
      int("w8", [3, 0], [3, 3.4]),
      int("w9", [7.2, 0], [7.2, 4.2]),
      int("w10", [5.4, 2.2], [7.2, 2.2]),
    ],
    openings: [
      // The long side, up on the plan.
      win("o1", "w3", 2.2, 1.4), // kitchen
      win("o2", "w3", 4.0, 1.2), // kitchen
      door("o3", "w3", 6.9, "balcony-door"), // living
      win("o4", "w3", 8.6, 1.6), // living
      // The ends.
      win("o5", "w4", 1.8, 1.2), // living
      win("o6", "w4", 5.4, 1.2), // bedroom
      win("o7", "w2", 5.7, 1.2), // kitchen
      win("o8", "w2", 1.9, 1.4), // bedroom 2
      // The courtyard side.
      win("o9", "w1", 8.8, 1.2), // bedroom 2
      door("o10", "w1", 4.2, "door", 1.0), // front door
      // Inside.
      door("o11", "w5", 4.4),
      door("o12", "w8", 2.4),
      door("o13", "w9", 1.0),
      door("o14", "w10", 0.9, "door", 0.8),
      door("o15", "w6", 3.6, "opening", 1.4),
    ],
    rooms: [
      { id: "r1", name: "Living room", kind: "living", outline: [[0, 3.4], [5.4, 3.4], [5.4, 7.2], [0, 7.2]] },
      { id: "r2", name: "Kitchen", kind: "kitchen", outline: [[5.4, 4.2], [10.4, 4.2], [10.4, 7.2], [5.4, 7.2]] },
      { id: "r3", name: "Bedroom", kind: "bedroom", outline: [[0, 0], [3, 0], [3, 3.4], [0, 3.4]] },
      { id: "r4", name: "Hall", kind: "hall", outline: [[3, 0], [7.2, 0], [7.2, 2.2], [5.4, 2.2], [5.4, 3.4], [3, 3.4]] },
      { id: "r5", name: "Bathroom", kind: "bath", outline: [[5.4, 2.2], [7.2, 2.2], [7.2, 4.2], [5.4, 4.2]] },
      { id: "r6", name: "Bedroom 2", kind: "bedroom", outline: [[7.2, 0], [10.4, 0], [10.4, 4.2], [7.2, 4.2]] },
    ],
  };
}

/** How far a point is from the nearest edge of a polygon. */
function edgeDistance(p: Vec, poly: Vec[]): number {
  let d = Infinity;
  poly.forEach((a, i) => (d = Math.min(d, nearestOnSegment(p, a, poly[(i + 1) % poly.length]!).distance)));
  return d;
}

/** Where a room's name fits best: the point inside it farthest from its walls. In an L-shaped room
 *  that is in the wider leg, not at the middle, which can sit by a corner or outside. */
export function labelPoint(poly: Vec[]): Vec {
  if (poly.length < 3) return poly[0] ?? [0, 0];
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  let lo: Vec = [Math.min(...xs), Math.min(...ys)];
  let hi: Vec = [Math.max(...xs), Math.max(...ys)];
  let best = centroid(poly);
  let bestD = inside(best, poly) ? edgeDistance(best, poly) : -1;
  // A coarse grid, then finer grids round the best point so far.
  for (let round = 0; round < 4; round++) {
    const n = 16;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const p: Vec = [lo[0] + ((hi[0] - lo[0]) * i) / n, lo[1] + ((hi[1] - lo[1]) * j) / n];
        if (!inside(p, poly)) continue;
        const d = edgeDistance(p, poly);
        if (d > bestD) [best, bestD] = [p, d];
      }
    const w = (hi[0] - lo[0]) / 8, h = (hi[1] - lo[1]) / 8;
    lo = [best[0] - w, best[1] - h];
    hi = [best[0] + w, best[1] + h];
  }
  return best;
}

/** How much room a label has at a point: the stretch inside the polygon across and up through it. */
export function roomAround(p: Vec, poly: Vec[]): { across: number; up: number } {
  const span = (axis: 0 | 1) => {
    const other = axis === 0 ? 1 : 0;
    const hits: number[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      if (a[other] > p[other] !== b[other] > p[other])
        hits.push(a[axis] + ((p[other] - a[other]) / (b[other] - a[other])) * (b[axis] - a[axis]));
    });
    const before = Math.max(...hits.filter((h) => h <= p[axis]), -Infinity);
    const after = Math.min(...hits.filter((h) => h >= p[axis]), Infinity);
    return Number.isFinite(before) && Number.isFinite(after) ? after - before : 0;
  };
  return { across: span(0), up: span(1) };
}
