// The sun engine: where the sun and the moon stand, and what comes in through each window.
// The sun's position comes from solvarv's own maths in src/sun.ts. The turn into a window's frame
// follows `seen()` in src/window.ts (on the branch that adds <solvarv-window>), and the moon is its
// `moonSky()`.

import { DAY, HORIZON, dayStart, solarDay, type DayNumber, type Place } from "../src/sun.js";
import {
  add, area, axes, clipConvex, dot, glazed, place, scale, type Home, type Placed, type Room, type Vec,
} from "./home.js";

const RAD = Math.PI / 180;

/** A direction in the sky, as east, north and up parts of a unit vector. */
export type Sky = [east: number, north: number, up: number];

/** A body at declination δ and hour angle h (radians), seen from latitude `lat`. */
export function skyDirection(declination: number, hour: number, lat: number): Sky {
  const phi = lat * RAD;
  return [
    -Math.cos(declination) * Math.sin(hour),
    Math.sin(declination) * Math.cos(phi) - Math.cos(declination) * Math.cos(hour) * Math.sin(phi),
    Math.sin(declination) * Math.sin(phi) + Math.cos(declination) * Math.cos(hour) * Math.cos(phi),
  ];
}

export const placeOf = (home: Home): Place => ({ lat: home.site.lat, lon: home.site.lon, timeZone: home.site.timeZone });

/** The sun through a day, read off with a minute of the local clock. */
export function sunClock(day: DayNumber, home: Home): (minute: number) => Sky {
  const { declination, noon } = solarDay(day, placeOf(home));
  return (minute) => skyDirection(declination, ((minute - noon) / 1440) * 2 * Math.PI, home.site.lat);
}

/** Where the moon stands at an instant, from src/window.ts. Good to about a third of a degree. */
export function moonSky(ms: number, lon: number): { declination: number; hour: number } {
  const jd = ms / 86_400_000 + 2_440_587.5;
  const T = (jd - 2_451_545) / 36_525;
  const sin = (deg: number) => Math.sin(deg * RAD);
  const lambda = 218.32 + 481267.881 * T + 6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T)
    + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const beta = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const l = lambda * RAD, b = beta * RAD, e = 23.439 * RAD;
  const x = Math.cos(b) * Math.cos(l);
  const y = Math.cos(e) * Math.cos(b) * Math.sin(l) - Math.sin(e) * Math.sin(b);
  const z = Math.sin(e) * Math.cos(b) * Math.sin(l) + Math.cos(e) * Math.sin(b);
  const sidereal = (280.46061837 + 360.98564736629 * (jd - 2_451_545) + lon) * RAD;
  return { declination: Math.asin(z), hour: sidereal - Math.atan2(y, x) };
}

/** The moon's direction at a minute of the local clock on a day. */
export function moonAt(day: DayNumber, minute: number, home: Home): Sky {
  const ms = dayStart(day, home.site.timeZone) + minute * 60_000;
  const { declination, hour } = moonSky(ms, home.site.lon);
  return skyDirection(declination, hour, home.site.lat);
}

/** A sky direction in plan space: x, y on the plan, and up. */
export function toPlan(sky: Sky, north: number): [number, number, number] {
  const { east, northward } = axes(north);
  return [sky[0] * east[0] + sky[1] * northward[0], sky[0] * east[1] + sky[1] * northward[1], sky[2]];
}

/** How high the sun must stand to reach a window: over the skyline, and in any case over the horizon. */
export const skyline = (home: Home) => Math.sin(Math.max(HORIZON, home.site.horizon) * RAD);

/** The sun through one window: what part of the glass it reaches past the depth of the wall, and the
 *  patch of light that makes on the floor, in plan space. Null when no sun comes in. `light` points
 *  to the sun, in plan space with up. */
export function beam(p: Placed, light: [number, number, number], minUp: number): { aperture: number; patch: Vec[]; corners: [number, number, number][] } | null {
  const [lx, ly, up] = light;
  if (up <= minUp || up <= 0) return null;
  const d: Vec = [lx, ly];
  const out = dot(d, p.out);
  // The same test for "the sun comes in" as <solvarv-window> settled on: out > 0.02.
  if (out <= 0.02) return null;
  const { width, sill, head } = p.opening;
  const t = p.wall.thickness;
  // The light runs through the wall as through a tunnel. At the inner face of the wall the lit part of
  // the opening is the outer opening moved by the tunnel, cut to the inner opening.
  const shiftAlong = (-t * dot(d, p.along)) / out;
  const shiftUp = (-t * up) / out;
  const a0 = Math.max(-width / 2, -width / 2 + shiftAlong);
  const a1 = Math.min(width / 2, width / 2 + shiftAlong);
  const z0 = Math.max(sill, sill + shiftUp);
  const z1 = Math.min(head, head + shiftUp);
  if (a1 - a0 < 0.005 || z1 - z0 < 0.005) return null;
  // Seen along the light, the lit part of the glass is smaller by how slanting the light comes in.
  const aperture = (a1 - a0) * (z1 - z0) * out;
  const inner = add(p.middle, scale(p.out, -t / 2));
  // Down along the light from each corner, to the floor.
  const toFloor = (a: number, z: number): Vec => {
    const at = add(inner, scale(p.along, a));
    return [at[0] - (lx * z) / up, at[1] - (ly * z) / up];
  };
  const glass = ([a, z]: [number, number]): [number, number, number] => {
    const at = add(inner, scale(p.along, a));
    return [at[0], at[1], z];
  };
  const corners = ([[a0, z0], [a1, z0], [a1, z1], [a0, z1]] as [number, number][]).map(glass);
  return { aperture, patch: [toFloor(a0, z0), toFloor(a1, z0), toFloor(a1, z1), toFloor(a0, z1)], corners };
}

export type Shaft = { from: [number, number, number][]; to: [number, number, number][] };

/** The light through a window as a shaft: from the lit part of the glass to where each corner of it
 *  lands. A corner's ray runs on through doors and other openings, as the light does, and stops at
 *  the first solid wall or the floor. Plan space, with height as the third number. */
export function shaft(home: Home, b: { corners: [number, number, number][] }, light: [number, number, number]): Shaft {
  const [lx, ly, up] = light;
  const d: Vec = [-lx, -ly];
  // Both faces of every wall, with the openings in it.
  const faces = home.walls.flatMap((w) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (len < 1e-6) return [];
    const u: Vec = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const n: Vec = [-u[1] * w.thickness / 2, u[0] * w.thickness / 2];
    const ext = scale(u, w.thickness / 2);
    const holes = home.openings.filter((o) => o.wall === w.id);
    return [1, -1].map((side) => ({ a: add(add(w.a, scale(ext, -1)), scale(n, side)), u, len: len + w.thickness, start: -w.thickness / 2, holes, height: w.height }));
  });
  const to = b.corners.map(([x, y, z]): [number, number, number] => {
    let s = z / up; // down to the floor
    for (const f of faces) {
      const e = scale(f.u, f.len);
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((f.a[0] - x) * e[1] - (f.a[1] - y) * e[0]) / den;
      const k = ((f.a[0] - x) * d[1] - (f.a[1] - y) * d[0]) / den;
      if (t <= 0.02 || t >= s || k < 0 || k > 1) continue;
      const h = z - up * t;
      if (h >= f.height) continue; // over the wall
      const along = f.start + k * f.len;
      const through = f.holes.some((o) => Math.abs(along - o.offset) <= o.width / 2 && h >= o.sill && h <= o.head);
      if (!through) s = t;
    }
    return [x - lx * s, y - ly * s, Math.max(0, z - up * s)];
  });
  return { from: b.corners, to };
}

/** Every shaft of sun at one minute. */
export function shaftsAt(home: Home, light: [number, number, number]): Shaft[] {
  const minUp = skyline(home);
  const found: Shaft[] = [];
  for (const room of home.rooms)
    for (const w of windowsOf(home, room)) {
      const b = beam(w, light, minUp);
      if (b) found.push(shaft(home, b, light));
    }
  return found;
}

/** The windows that can let the sun into a room. */
export function windowsOf(home: Home, room: Room): Placed[] {
  return home.openings
    .filter(glazed)
    .map((o) => place(home, o))
    .filter((p): p is Placed => !!p && p.outer && p.room?.id === room.id);
}

export type RoomDay = {
  room: Room;
  /** Minutes of the local clock with direct sun through at least one window. */
  spans: [number, number][];
  minutes: number;
  /** Square metre hours of sunlit floor: how much sun lands, not just when. */
  floorHours: number;
  /** The most floor that is sunlit at once, in square metres. */
  peak: number;
  windows: number;
};

const STEP = 5; // minutes

/** Every room's sun for a day. */
export function roomDays(home: Home, day: DayNumber, step = STEP): RoomDay[] {
  const sun = sunClock(day, home);
  const minUp = skyline(home);
  const lights: ([number, number, number] | null)[] = [];
  for (let m = step / 2; m < 1440; m += step) {
    const s = sun(m);
    lights.push(s[2] > minUp ? toPlan(s, home.site.north) : null);
  }
  return home.rooms.map((room) => {
    const windows = windowsOf(home, room);
    const spans: [number, number][] = [];
    let floor = 0, peak = 0, from: number | null = null;
    lights.forEach((light, i) => {
      let lit = false, here = 0;
      if (light)
        for (const w of windows) {
          const b = beam(w, light, minUp);
          if (!b) continue;
          lit = true;
          here += area(clipConvex(room.outline, b.patch));
        }
      floor += (here * step) / 60;
      peak = Math.max(peak, here);
      const m = i * step;
      if (lit && from === null) from = m;
      if (!lit && from !== null) {
        spans.push([from, m]);
        from = null;
      }
    });
    if (from !== null) spans.push([from, 1440]);
    return { room, spans, minutes: spans.reduce((s, [a, b]) => s + b - a, 0), floorHours: floor, peak, windows: windows.length };
  });
}

export type RoomYear = {
  /** One day in the middle of each week. */
  days: DayNumber[];
  /** Per room, then per week: minutes of sun, and when. */
  minutes: number[][];
  spans: [number, number][][][];
};

/** The sun in each room for one day in each week of the year. */
export function roomYear(home: Home, year: number): RoomYear {
  const first = Math.floor(Date.UTC(year, 0, 1) / DAY);
  const days = Array.from({ length: 52 }, (_, i) => first + 3 + i * 7);
  const minutes = home.rooms.map(() => [] as number[]);
  const spans = home.rooms.map(() => [] as [number, number][][]);
  for (const day of days)
    roomDays(home, day, 10).forEach((r, i) => {
      minutes[i]!.push(r.minutes);
      spans[i]!.push(r.spans);
    });
  return { days, minutes, spans };
}

/** Hours of sun in each room on the 21st of each month: the table for a listing. */
export function monthTable(home: Home, year: number): { months: DayNumber[]; hours: number[][] } {
  const months = Array.from({ length: 12 }, (_, m) => Math.floor(Date.UTC(year, m, 21) / DAY));
  const hours = home.rooms.map(() => [] as number[]);
  for (const day of months) roomDays(home, day).forEach((r, i) => hours[i]!.push(r.minutes / 60));
  return { months, hours };
}

/** The sun's patches in every room at one minute, for drawing and checking. */
export function patchesAt(home: Home, light: [number, number, number]): { room: Room; patch: Vec[] }[] {
  const minUp = skyline(home);
  const found: { room: Room; patch: Vec[] }[] = [];
  for (const room of home.rooms)
    for (const w of windowsOf(home, room)) {
      const b = beam(w, light, minUp);
      if (b) found.push({ room, patch: clipConvex(room.outline, b.patch) });
    }
  return found;
}
