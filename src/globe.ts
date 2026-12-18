import { sunAltitude } from "./sun.js";

const RAD = Math.PI / 180;
export type Spot = { lat: number; lon: number };
export type Vec3 = [number, number, number];

/** Where the sun stands straight overhead at a moment. */
export function underSun(ms: number): Spot {
  const [a, b] = [0, 90].map((lon) => Math.sin(sunAltitude(ms, 0, lon) * RAD)) as [number, number];
  return { lat: sunAltitude(ms, 90, 0), lon: Math.atan2(b, a) / RAD };
}

/** A place as a direction from the middle of the Earth: x toward 0 N 0 E, y toward 0 N 90 E, z toward the north pole. */
export function toward({ lat, lon }: Spot): Vec3 {
  const [a, b] = [lat * RAD, lon * RAD];
  return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
}

/** What is right, up and toward us when a place is in the middle of the picture and north is up. */
export function face(middle: Spot): [Vec3, Vec3, Vec3] {
  const [a, b] = [middle.lat * RAD, middle.lon * RAD];
  return [[-Math.sin(b), Math.cos(b), 0], [-Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a)], toward(middle)];
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** The numbers in a packed string from map.ts. */
export function unpack(text: string): number[] {
  const out: number[] = [];
  let value = 0, shift = 0;
  for (const letter of text) {
    const v = LETTERS.indexOf(letter);
    value |= (v & 31) << shift;
    shift += 5;
    if (v > 31) continue;
    out.push(value & 1 ? -(value + 1) / 2 : value / 2);
    value = shift = 0;
  }
  return out;
}

function trace(pen: CanvasRenderingContext2D, text: string, scale: number) {
  const all = unpack(text);
  let x = 0, y = 0;
  pen.beginPath();
  for (let i = 0; i < all.length;) {
    const count = all[i++]!;
    for (let k = 0; k < count; k++) {
      x += all[i++]!;
      y += all[i++]!;
      pen[k ? "lineTo" : "moveTo"]((x / 10 + 180) * scale, (90 - y / 10) * scale);
    }
    pen.closePath();
  }
}

/** The whole Earth laid flat as pixels, four bytes each: land in red, the lights of the cities in green.
 *  North is at the top, or at the bottom when `upside`, as a texture wants it. Works in a worker too. */
export function flat(map: { LAND: string; LAKES: string; CITIES: string }, width: number, upside = false): Uint8ClampedArray {
  const height = width / 2;
  const canvas = typeof document === "undefined" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
  const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
  if (upside) pen.setTransform(1, 0, 0, -1, 0, height);
  const scale = width / 360;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, width, width / 2);
  pen.fillStyle = "#f00";
  trace(pen, map.LAND, scale);
  pen.fill("evenodd");
  pen.fillStyle = "#000";
  trace(pen, map.LAKES, scale);
  pen.fill("evenodd");

  pen.globalCompositeOperation = "lighter";
  const all = unpack(map.CITIES);
  const cities: { x: number; y: number; size: number; wide: number }[] = [];
  for (let i = 0, lon = 0, lat = 0; i < all.length;) {
    lon += all[i++]!;
    lat += all[i++]!;
    cities.push({ x: (lon / 10 + 180) * scale, y: (90 - lat / 10) * scale, size: all[i++]!, wide: 1 / Math.max(0.2, Math.cos((lat / 10) * RAD)) });
  }
  let seed = 7;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lamp = (x: number, y: number, r: number, wide: number, strength: number) => {
    pen.fillStyle = `rgb(0 ${Math.round(255 * strength)} 0)`;
    pen.beginPath();
    pen.ellipse(x, y, r * wide, r, 0, 0, 7);
    pen.fill();
  };
  const unit = width / 4096;
  cities.forEach((c, i) => {
    lamp(c.x, c.y, (0.9 + c.size * 0.42) * unit, c.wide, 0.75);
    lamp(c.x, c.y, (2 + c.size * 0.95) * unit, c.wide, 0.16);
    // The suburbs, and the roads to the nearest cities. These are made up.
    for (let k = 0; k < 8 + c.size * 9; k++) {
      const turn = dice() * 7, far = dice() ** 1.8 * (9 + c.size * 5) * unit;
      lamp(c.x + Math.cos(turn) * far * c.wide, c.y + Math.sin(turn) * far, (0.45 + dice() * 0.6) * unit, c.wide, 0.16 + dice() * 0.42);
    }
    // They are sorted from west to east, so the near ones are near in the list.
    for (let k = i + 1, roads = 0; k < cities.length && roads < 3 && cities[k]!.x - c.x < 5 * scale; k++) {
      const to = cities[k]!, long = Math.hypot((to.x - c.x) / c.wide, to.y - c.y);
      if (long > 5 * scale) continue;
      roads++;
      for (let d = 0; d < long; d += 3.2 * unit) {
        const t = d / long;
        if (dice() < 0.6) lamp(c.x + (to.x - c.x) * t + (dice() - 0.5) * 3 * unit, c.y + (to.y - c.y) * t + (dice() - 0.5) * 3 * unit, 0.55 * unit, c.wide, 0.1 + dice() * 0.16);
      }
    }
  });
  return pen.getImageData(0, 0, width, height).data;
}
