// Finds the space that walls close round a point, so one click can make a room. The walls' centre
// lines are cut where they meet or cross, loose ends are taken away, and the faces of what is left
// are walked round.

import { area, inside, nearestOnSegment, signedArea, type Vec, type Wall } from "./home.js";

const EPS = 1e-3;
type Node = { at: Vec; out: number[] }; // out: indices of neighbour nodes

function crossing(a: Vec, b: Vec, c: Vec, d: Vec): number | null {
  const r: Vec = [b[0] - a[0], b[1] - a[1]];
  const s: Vec = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > EPS && t < 1 - EPS && u > -EPS && u < 1 + EPS ? t : null;
}

/** The smallest space the walls close round a point, or null. */
export function findRoom(walls: Wall[], p: Vec): Vec[] | null {
  let best: Vec[] | null = null;
  for (const f of faces(walls)) if (inside(p, f) && (!best || area(f) < area(best))) best = f;
  return best;
}

/** A point surely inside a polygon: the middle if that is inside, else the middle of the first
 *  stretch inside along a line across the polygon at half its height. */
export function interiorPoint(poly: Vec[]): Vec {
  const n = poly.length;
  const c: Vec = [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  if (inside(c, poly)) return c;
  const ys = poly.map((p) => p[1]).sort((a, b) => a - b);
  for (const k of [0.5, 0.25, 0.75, 0.1, 0.9]) {
    const y = ys[0]! + (ys.at(-1)! - ys[0]!) * k + 1e-4;
    const xs: number[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % n]!;
      if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    xs.sort((a, b) => a - b);
    if (xs.length >= 2) return [(xs[0]! + xs[1]!) / 2, y];
  }
  return c;
}

/** Every closed space the walls make, each once, counter-clockwise. */
export function faces(walls: Wall[]): Vec[][] {
  const segs = walls.filter((w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > EPS).map((w) => [w.a, w.b] as [Vec, Vec]);
  if (segs.length < 3) return [];

  // Cut every segment where others cross it or end on it.
  const nodes: Node[] = [];
  const nodeAt = (q: Vec) => {
    let i = nodes.findIndex((n) => Math.abs(n.at[0] - q[0]) < EPS && Math.abs(n.at[1] - q[1]) < EPS);
    if (i < 0) i = nodes.push({ at: q, out: [] }) - 1;
    return i;
  };
  for (const [a, b] of segs) {
    const cuts = [0, 1];
    for (const [c, d] of segs) {
      if (c === a && d === b) continue;
      const t = crossing(a, b, c, d);
      if (t !== null) cuts.push(t);
      for (const q of [c, d]) {
        const n = nearestOnSegment(q, a, b);
        if (n.distance < EPS && n.t > EPS && n.t < 1 - EPS) cuts.push(n.t);
      }
    }
    cuts.sort((x, y) => x - y);
    let prev = nodeAt(a);
    for (const t of cuts.slice(1)) {
      const next = nodeAt([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      if (next !== prev && !nodes[prev]!.out.includes(next)) {
        nodes[prev]!.out.push(next);
        nodes[next]!.out.push(prev);
      }
      prev = next;
    }
  }

  // Take away loose ends until every corner has two walls or more.
  let pruned = true;
  while (pruned) {
    pruned = false;
    nodes.forEach((n, i) => {
      if (n.out.length === 1) {
        const j = n.out[0]!;
        nodes[j]!.out = nodes[j]!.out.filter((k) => k !== i);
        n.out = [];
        pruned = true;
      }
    });
  }

  // Walk each face with it on the left. The next edge is the first one clockwise from the way back.
  const angle = (i: number, j: number) => Math.atan2(nodes[j]!.at[1] - nodes[i]!.at[1], nodes[j]!.at[0] - nodes[i]!.at[0]);
  for (const n of nodes) n.out.sort((x, y) => angle(nodes.indexOf(n), x) - angle(nodes.indexOf(n), y));
  const seen = new Set<string>();
  const found: Vec[][] = [];
  nodes.forEach((n, i) => {
    for (const j of n.out) {
      if (seen.has(`${i}>${j}`)) continue;
      const face: Vec[] = [];
      let [u, v] = [i, j];
      for (let guard = 0; guard < 2000; guard++) {
        seen.add(`${u}>${v}`);
        face.push(nodes[u]!.at);
        const around = nodes[v]!.out;
        const back = around.indexOf(u);
        const w = around[(back - 1 + around.length) % around.length]!;
        [u, v] = [v, w];
        if (u === i && v === j) break;
      }
      const ring = simplify(face);
      if (ring.length >= 3 && signedArea(ring) > 1e-6) found.push(ring);
    }
  });
  return found;
}

/** Takes out corners that lie on a straight line. */
function simplify(ring: Vec[]): Vec[] {
  return ring.filter((b, i) => {
    const a = ring[(i - 1 + ring.length) % ring.length]!;
    const c = ring[(i + 1) % ring.length]!;
    return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-6;
  });
}
