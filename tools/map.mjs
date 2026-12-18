// Writes src/map.ts from three files of Natural Earth (public domain, naturalearthdata.com):
//   node tools/map.mjs <folder with ne_50m_land, ne_50m_lakes and ne_50m_populated_places_simple .geojson>
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const folder = process.argv[2];
const read = (name) => JSON.parse(readFileSync(`${folder}/${name}.geojson`, "utf8")).features;
const STEP = 0.1; // degrees
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Drops the points that a straight line would do without. East to west shrinks toward the poles, so it counts for less. */
function simplify(ring, slack) {
  const keep = new Uint8Array(ring.length);
  const walk = (a, b) => {
    const squeeze = Math.max(0.15, Math.cos((ring[a][1] * Math.PI) / 180));
    const [dx, dy] = [(ring[b][0] - ring[a][0]) * squeeze, ring[b][1] - ring[a][1]];
    const long = dx * dx + dy * dy;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = [(ring[i][0] - ring[a][0]) * squeeze, ring[i][1] - ring[a][1]];
      const t = long ? Math.max(0, Math.min(1, (x * dx + y * dy) / long)) : 0;
      const off = Math.hypot(x - t * dx, y - t * dy);
      if (off > worst) [worst, at] = [off, i];
    }
    if (worst > slack) { keep[at] = 1; walk(a, at); walk(at, b); }
  };
  // A ring starts and ends at one point, so it is cut at the point farthest from it.
  let far = 0;
  const away = (p) => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]);
  ring.forEach((p, i) => { if (away(p) > away(ring[far])) far = i; });
  keep[0] = keep[far] = 1;
  walk(0, far);
  walk(far, ring.length - 1);
  return ring.filter((_, i) => keep[i]);
}
const size = (ring) => Math.abs(ring.reduce((s, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return s + (p[0] * q[1] - q[0] * p[1]) / 2;
}, 0)) * Math.cos((ring[0][1] * Math.PI) / 180);

function code(n) {
  let v = n < 0 ? -n * 2 - 1 : n * 2, out = "";
  for (; v > 31; v >>= 5) out += LETTERS[32 + (v & 31)];
  return out + LETTERS[v];
}
let points = 0;
function pack(rings) {
  let out = "", x = 0, y = 0;
  for (const ring of rings) {
    const grid = ring.map((p) => p.map((v) => Math.round(v / STEP))).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    if (grid.length < 3) continue;
    points += grid.length;
    out += code(grid.length);
    for (const [a, b] of grid) { out += code(a - x) + code(b - y); [x, y] = [a, b]; }
  }
  return out;
}
const rings = (features, least, slack) => features
  .flatMap(({ geometry: g }) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat())
  .filter((r) => size(r) > least).map((r) => simplify(r, slack));

const land = pack(rings(read("ne_50m_land"), 0.04, 0.09));
const lakes = pack(rings(read("ne_50m_lakes"), 0.12, 0.07));
// A city is a place and a size from 1 to 9: 50,000 people to 30 million.
const cities = read("ne_50m_populated_places_simple").map(({ properties: p }) => [p.longitude, p.latitude, p.pop_max])
  .filter((c) => c[2] >= 50_000).sort((a, b) => a[0] - b[0]);
let lights = "", x = 0, y = 0;
for (const [lon, lat, people] of cities) {
  const at = [lon, lat].map((v) => Math.round(v / STEP));
  lights += code(at[0] - x) + code(at[1] - y) + code(Math.max(1, Math.min(9, Math.round(Math.log2(people / 50_000)))));
  [x, y] = at;
}
const file = `// Made by tools/map.mjs from Natural Earth (public domain). Steps of ${STEP} degrees, each from the one before.
export const LAND = "${land}";
export const LAKES = "${lakes}";
export const CITIES = "${lights}";
`;
writeFileSync(new URL("../src/map.ts", import.meta.url), file);
console.log({ points, cities: cities.length, kB: file.length / 1000, gzip: gzipSync(file).length / 1000 });
