// The plan editor: draw walls and rooms, put windows and doors in the walls, move anything, and trace
// over a picture of a plan. Plan space has y up; the screen has y down.

import {
  DEFAULTS, KINDS, ROOM_KINDS, area, centroid, compassName, fit, inside, labelPoint, roomAround, nearestOnSegment, place, sub, uid,
  unit, wallLength, add, scale, length, type Home, type Opening, type OpeningKind, type Room, type RoomKind,
  type Vec, type Wall,
} from "./home.js";
import { faces, findRoom, interiorPoint } from "./rooms.js";

export type Tool = "select" | "wall" | "room" | "window" | "door";
type Selection = { type: "wall" | "opening" | "room"; id: string } | null;
type Trace = { src: string; x: number; y: number; width: number; opacity: number } | null;

const NS = "http://www.w3.org/2000/svg";
const SNAP_PX = 10;
const GRID = 0.05;
const ROOM_NAMES: Record<RoomKind, string> = { living: "Living room", bedroom: "Bedroom", kitchen: "Kitchen", bath: "Bathroom", hall: "Hall", other: "Room" };

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
};
const same = (a: Vec, b: Vec) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const round = (v: number, step = GRID) => Math.round(v / step) * step;
const fixed = (v: number) => Number(v.toFixed(3));

export class PlanEditor {
  readonly svg: SVGSVGElement;
  home: Home;
  tool: Tool = "select";
  selected: Selection = null;
  wallThickness = 0.12;
  trace: Trace = null;
  /** Called with every change. `done` is false while a drag is under way. */
  onChange: (home: Home, done: boolean) => void = () => {};
  onSelect: (sel: Selection) => void = () => {};
  onHint: (text: string) => void = () => {};
  /** Sun patches to draw on the floor, in plan space. */
  patches: Vec[][] = [];

  private view = { x: -1, y: 9, s: 50 };
  private undo: string[] = [];
  private redo: string[] = [];
  private draft: Vec[] = []; // points of a wall chain or room being drawn
  private hover: Vec | null = null;
  private snapped: Vec | null = null;
  private drag:
    | { kind: "pan"; from: [number, number]; view: { x: number; y: number } }
    | { kind: "point"; from: Vec; moved: boolean }
    | { kind: "wall"; id: string; start: Vec; a: Vec; b: Vec; moved: boolean }
    | { kind: "opening"; id: string; moved: boolean }
    | { kind: "room"; id: string; start: Vec; outline: Vec[]; moved: boolean }
    | null = null;
  private measuring: Vec[] | null = null;
  private fitted = false;
  /** Set once the user pans or zooms; until then the plan keeps fitting the pane. */
  private userView = false;

  constructor(private host: HTMLElement, home: Home) {
    this.home = structuredClone(home);
    this.svg = el("svg", { class: "plan" });
    host.append(this.svg);
    let size = "";
    new ResizeObserver(() => {
      const now = `${host.clientWidth}x${host.clientHeight}`;
      if (!this.fitted || (!this.userView && now !== size)) this.fitView();
      size = now;
      this.render();
    }).observe(host);
    this.svg.addEventListener("pointerdown", (e) => this.down(e));
    this.svg.addEventListener("pointermove", (e) => this.move(e));
    this.svg.addEventListener("pointerup", (e) => this.up(e));
    this.svg.addEventListener("pointerleave", () => {
      this.hover = null;
      this.render();
    });
    this.svg.addEventListener("dblclick", () => this.finishDraft());
    this.svg.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    this.svg.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (this.draft.length) this.finishDraft();
    });
  }

  // ---- Outside calls ----

  setHome(home: Home, fresh = false) {
    this.home = structuredClone(home);
    if (fresh) {
      this.userView = false;
      this.undo = [];
      this.redo = [];
      this.selected = null;
      this.fitView();
    }
    if (this.selected && !this.find(this.selected)) this.select(null);
    this.render();
  }

  setTool(tool: Tool) {
    this.tool = tool;
    this.draft = [];
    this.measuring = null;
    this.svg.dataset.tool = tool;
    this.hint();
    this.render();
  }

  setTrace(trace: Trace) {
    this.trace = trace;
    this.render();
  }

  /** Starts measuring a known length on the traced plan, to set its scale. */
  measure() {
    this.measuring = [];
    this.onHint("Click the two ends of a length you know on the plan, such as a wall with its size written.");
    this.render();
  }

  /** Scales the traced picture so the last measured line is `metres` long. */
  setMeasured(metres: number) {
    const m = this.measuring;
    if (!this.trace || !m || m.length < 2 || !(metres > 0)) return;
    const k = metres / length(sub(m[1]!, m[0]!));
    // Scale about the first point, so it stays where it is.
    const t = this.trace;
    this.trace = { ...t, x: m[0]![0] + (t.x - m[0]![0]) * k, y: m[0]![1] + (t.y - m[0]![1]) * k, width: t.width * k };
    this.measuring = null;
    this.fitView();
    this.hint();
  }

  undoStep() {
    const last = this.undo.pop();
    if (!last) return;
    this.redo.push(JSON.stringify(this.home));
    this.home = JSON.parse(last) as Home;
    this.afterHistory();
  }
  redoStep() {
    const next = this.redo.pop();
    if (!next) return;
    this.undo.push(JSON.stringify(this.home));
    this.home = JSON.parse(next) as Home;
    this.afterHistory();
  }
  private afterHistory() {
    if (this.selected && !this.find(this.selected)) this.select(null);
    this.render();
    this.onChange(this.home, true);
    this.onSelect(this.selected);
  }

  /** Rooms whose outline is the space their walls make, with a point inside each: they follow
   *  their walls when the walls change. Taken before each change. */
  private followers = new Map<string, Vec>();

  /** Takes a note of the home before a change, for undo. */
  checkpoint() {
    const spaces = faces(this.home.walls);
    this.followers.clear();
    for (const r of this.home.rooms) {
      if (r.outline.length < 3) continue;
      const seed = interiorPoint(r.outline);
      const face = spaces.filter((f) => inside(seed, f)).sort((a, b) => area(a) - area(b))[0];
      if (face && Math.abs(area(face) - area(r.outline)) < 0.02) this.followers.set(r.id, seed);
    }
    this.undo.push(JSON.stringify(this.home));
    if (this.undo.length > 200) this.undo.shift();
    this.redo = [];
  }

  /** Changes made from outside the drawing, such as the inspector. */
  edit(change: (home: Home) => void, newRooms = false) {
    this.checkpoint();
    change(this.home);
    this.refit();
    this.syncRooms(newRooms);
    this.render();
    this.onChange(this.home, true);
  }

  deleteSelected() {
    const sel = this.selected;
    if (!sel) return;
    this.selected = null;
    this.edit((h) => {
      if (sel.type === "wall") {
        h.walls = h.walls.filter((w) => w.id !== sel.id);
        h.openings = h.openings.filter((o) => o.wall !== sel.id);
      } else if (sel.type === "opening") h.openings = h.openings.filter((o) => o.id !== sel.id);
      else h.rooms = h.rooms.filter((r) => r.id !== sel.id);
    });
    this.select(null);
  }

  key(e: KeyboardEvent): boolean {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      if (e.shiftKey) this.redoStep();
      else this.undoStep();
      return true;
    }
    if (mod && e.key.toLowerCase() === "y") {
      this.redoStep();
      return true;
    }
    if (mod) return false;
    if (e.key === "Escape") {
      if (this.draft.length >= 2 && this.tool === "wall") this.finishDraft();
      else {
        this.draft = [];
        this.measuring = null;
        if (this.tool !== "select") this.setTool("select");
        else this.select(null);
      }
      this.render();
      return true;
    }
    if (e.key === "Enter") {
      this.finishDraft();
      return true;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && this.selected) {
      this.deleteSelected();
      return true;
    }
    const tools: Record<string, Tool> = { v: "select", w: "wall", r: "room", n: "window", d: "door" };
    const t = tools[e.key.toLowerCase()];
    if (t) {
      this.setTool(t);
      return true;
    }
    return false;
  }

  select(sel: Selection) {
    this.selected = sel;
    this.render();
    this.onSelect(sel);
  }

  fitView() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const pts = [...this.home.walls.flatMap((x) => [x.a, x.b]), ...this.home.rooms.flatMap((r) => r.outline)];
    if (this.trace) {
      const ratio = this.traceRatio();
      pts.push([this.trace.x, this.trace.y], [this.trace.x + this.trace.width, this.trace.y - this.trace.width * ratio]);
    }
    if (!pts.length) pts.push([0, 0], [10, 8]);
    const lo: Vec = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
    const hi: Vec = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const margin = 36;
    const s = Math.min((w - margin * 2) / Math.max(1, hi[0] - lo[0]), (h - margin * 2) / Math.max(1, hi[1] - lo[1]));
    this.view = { s, x: (lo[0] + hi[0]) / 2 - w / 2 / s, y: (lo[1] + hi[1]) / 2 + h / 2 / s };
    this.fitted = true;
    this.render();
  }

  // ---- Space ----

  private screen = (p: Vec): [number, number] => [(p[0] - this.view.x) * this.view.s, (this.view.y - p[1]) * this.view.s];
  private plan = (x: number, y: number): Vec => [x / this.view.s + this.view.x, this.view.y - y / this.view.s];
  private at(e: PointerEvent | WheelEvent | MouseEvent): Vec {
    const r = this.svg.getBoundingClientRect();
    return this.plan(e.clientX - r.left, e.clientY - r.top);
  }
  private traceRatio() {
    const img = this.traceImage;
    return img && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.75;
  }
  private traceImage: HTMLImageElement | null = null;

  /** Every corner something can snap to. */
  private corners(): Vec[] {
    return [...this.home.walls.flatMap((w) => [w.a, w.b]), ...this.home.rooms.flatMap((r) => r.outline)];
  }

  /** Where a point lands: on a corner near it, along the last point's axis, or on the grid. */
  private snap(p: Vec, free: boolean, from?: Vec): Vec {
    this.snapped = null;
    if (free) return p;
    const reach = SNAP_PX / this.view.s;
    let best: Vec | null = null, bestD = reach;
    for (const c of [...this.corners(), ...this.draft]) {
      const d = length(sub(c, p));
      if (d < bestD) [best, bestD] = [c, d];
    }
    if (best) {
      this.snapped = best;
      return [...best] as Vec;
    }
    // Onto the centre line of a wall.
    for (const w of this.home.walls) {
      const n = nearestOnSegment(p, w.a, w.b);
      if (n.distance < reach * 0.8) {
        this.snapped = n.at;
        return [fixed(n.at[0]), fixed(n.at[1])];
      }
    }
    let q: Vec = [round(p[0]), round(p[1])];
    if (from) {
      const d = sub(p, from);
      const ang = Math.abs(Math.atan2(d[1], d[0]));
      if (Math.abs(d[1]) < Math.tan((6 * Math.PI) / 180) * Math.abs(d[0]) || ang < 0.1) q = [q[0], from[1]];
      else if (Math.abs(d[0]) < Math.tan((6 * Math.PI) / 180) * Math.abs(d[1])) q = [from[0], q[1]];
      // Line up with any corner on the other axis.
      for (const c of [...this.corners(), ...this.draft]) {
        if (Math.abs(c[0] - q[0]) < reach * 0.6 && q[0] !== from[0]) q = [c[0], q[1]];
        if (Math.abs(c[1] - q[1]) < reach * 0.6 && q[1] !== from[1]) q = [q[0], c[1]];
      }
    }
    return q;
  }

  // ---- What is under the pointer ----

  private pick(p: Vec): Selection {
    const tol = 6 / this.view.s;
    for (const o of this.home.openings) {
      const pl = place(this.home, o);
      if (!pl) continue;
      const along = pl.along;
      const d = sub(p, pl.middle);
      const u = d[0] * along[0] + d[1] * along[1];
      const v = Math.abs(d[0] * -along[1] + d[1] * along[0]);
      if (Math.abs(u) <= o.width / 2 && v <= pl.wall.thickness / 2 + tol) return { type: "opening", id: o.id };
    }
    for (const w of this.home.walls) if (nearestOnSegment(p, w.a, w.b).distance <= w.thickness / 2 + tol) return { type: "wall", id: w.id };
    // The smallest room the point is in, so rooms inside rooms can be picked.
    const rooms = this.home.rooms.filter((r) => r.outline.length > 2 && inside(p, r.outline)).sort((a, b) => area(a.outline) - area(b.outline));
    return rooms[0] ? { type: "room", id: rooms[0].id } : null;
  }

  private nearestWall(p: Vec): { wall: Wall; t: number; at: Vec } | null {
    const reach = 14 / this.view.s;
    let best: { wall: Wall; t: number; at: Vec } | null = null, bestD = Infinity;
    for (const w of this.home.walls) {
      const n = nearestOnSegment(p, w.a, w.b);
      if (n.distance < Math.max(reach, w.thickness / 2 + 4 / this.view.s) && n.distance < bestD) [best, bestD] = [{ wall: w, t: n.t, at: n.at }, n.distance];
    }
    return best;
  }

  private find(sel: NonNullable<Selection>) {
    if (sel.type === "wall") return this.home.walls.find((w) => w.id === sel.id);
    if (sel.type === "opening") return this.home.openings.find((o) => o.id === sel.id);
    return this.home.rooms.find((r) => r.id === sel.id);
  }

  /** Moves a corner and everything that shares it. */
  private moveCorner(from: Vec, to: Vec) {
    for (const w of this.home.walls) {
      if (same(w.a, from)) w.a = [...to] as Vec;
      if (same(w.b, from)) w.b = [...to] as Vec;
    }
    for (const r of this.home.rooms) r.outline = r.outline.map((c) => (same(c, from) ? ([...to] as Vec) : c));
  }

  /** Keeps openings in their walls after a wall changed. */
  private refit() {
    this.home.openings = this.home.openings
      .map((o) => {
        const w = this.home.walls.find((x) => x.id === o.wall);
        return w ? fit(o, w) : null;
      })
      .filter((o): o is Opening => !!o);
  }

  // ---- Pointer ----

  private down(e: PointerEvent) {
    if (e.button === 2) return;
    this.userView = true;
    this.svg.setPointerCapture(e.pointerId);
    const raw = this.at(e);
    const panning = e.button === 1 || (e.button === 0 && e.altKey);
    if (panning) {
      this.drag = { kind: "pan", from: [e.clientX, e.clientY], view: { ...this.view } };
      return;
    }
    if (this.measuring) {
      this.measuring.push(raw);
      if (this.measuring.length === 2) this.onHint("measure");
      this.render();
      return;
    }
    const free = e.shiftKey;
    switch (this.tool) {
      case "wall": {
        const p = this.snap(raw, free, this.draft.at(-1));
        if (this.draft.length && same(p, this.draft.at(-1)!)) return this.finishDraft();
        // Clicking the first point again closes the loop.
        if (this.draft.length > 2 && same(p, this.draft[0]!)) {
          this.draft.push(p);
          return this.finishDraft();
        }
        this.draft.push(p);
        this.hint();
        this.render();
        return;
      }
      case "room": {
        const p = this.snap(raw, free, this.draft.at(-1));
        if (!this.draft.length) {
          // A click inside walls that close round a space makes a room of it at once.
          const found = findRoom(this.home.walls, raw);
          if (found && !this.home.rooms.some((r) => inside(centroid(found), r.outline) && Math.abs(area(r.outline) - area(found)) < 0.05)) {
            this.addRoom(found);
            return;
          }
        }
        if (this.draft.length > 2 && same(p, this.draft[0]!)) return this.finishDraft();
        this.draft.push(p);
        this.hint();
        this.render();
        return;
      }
      case "window":
      case "door": {
        const near = this.nearestWall(raw);
        if (!near) {
          this.onHint("Click on a wall to put it there.");
          return;
        }
        const kind: OpeningKind = this.tool === "door" ? "door" : "window";
        const len = wallLength(near.wall);
        let opening: Opening = { id: uid("o", this.home.openings), wall: near.wall.id, kind, offset: near.t * len, ...DEFAULTS[kind] };
        // A door in an outer wall next to a window is most likely to a balcony.
        if (kind === "door") {
          const p = place({ ...this.home, openings: [opening] }, opening);
          if (p?.outer && this.home.openings.some((o) => o.wall === near.wall.id && o.kind === "window")) opening = { ...opening, kind: "balcony-door" };
        }
        this.edit((h) => h.openings.push(fit(opening, near.wall)));
        this.select({ type: "opening", id: opening.id });
        return;
      }
      case "select": {
        // A corner handle of what is selected comes first.
        const handle = this.handleAt(raw);
        if (handle) {
          this.checkpoint();
          this.drag = { kind: "point", from: handle, moved: false };
          return;
        }
        const sel = this.pick(raw);
        this.select(sel);
        if (!sel) {
          this.drag = { kind: "pan", from: [e.clientX, e.clientY], view: { ...this.view } };
          return;
        }
        this.checkpoint();
        if (sel.type === "wall") {
          const w = this.find(sel) as Wall;
          this.drag = { kind: "wall", id: w.id, start: raw, a: [...w.a] as Vec, b: [...w.b] as Vec, moved: false };
        } else if (sel.type === "opening") this.drag = { kind: "opening", id: sel.id, moved: false };
        else {
          const r = this.find(sel) as Room;
          this.drag = { kind: "room", id: r.id, start: raw, outline: r.outline.map((c) => [...c] as Vec), moved: false };
        }
      }
    }
  }

  /** The corner handle under the pointer, of the wall or room that is selected. */
  private handleAt(p: Vec): Vec | null {
    const sel = this.selected;
    if (!sel || sel.type === "opening") return null;
    const item = this.find(sel);
    if (!item) return null;
    const pts = sel.type === "wall" ? [(item as Wall).a, (item as Wall).b] : (item as Room).outline;
    const reach = 8 / this.view.s;
    return pts.find((c) => length(sub(c, p)) < reach) ?? null;
  }

  private move(e: PointerEvent) {
    const raw = this.at(e);
    const free = e.shiftKey;
    const d = this.drag;
    if (!d) {
      this.hover = this.tool === "wall" || this.tool === "room" ? this.snap(raw, free, this.draft.at(-1)) : raw;
      if (this.measuring) this.hover = raw;
      this.render();
      return;
    }
    if (d.kind === "pan") {
      this.userView = true;
      this.view.x = d.view.x - (e.clientX - d.from[0]) / this.view.s;
      this.view.y = d.view.y + (e.clientY - d.from[1]) / this.view.s;
      this.render();
      return;
    }
    if (d.kind === "point") {
      const to = this.snap(raw, free);
      if (same(to, d.from)) return;
      this.moveCorner(d.from, to);
      d.from = to;
      d.moved = true;
    } else if (d.kind === "wall") {
      const delta: Vec = [round(raw[0] - d.start[0]), round(raw[1] - d.start[1])];
      const w = this.home.walls.find((x) => x.id === d.id)!;
      const na = add(d.a, delta), nb = add(d.b, delta);
      if (same(na, w.a)) return;
      const [oa, ob] = [w.a, w.b];
      this.moveCorner(oa, na);
      this.moveCorner(ob, nb);
      d.moved = true;
    } else if (d.kind === "opening") {
      const o = this.home.openings.find((x) => x.id === d.id)!;
      const w = this.home.walls.find((x) => x.id === o.wall)!;
      const n = nearestOnSegment(raw, w.a, w.b);
      Object.assign(o, fit({ ...o, offset: round(n.t * wallLength(w)) }, w));
      d.moved = true;
    } else if (d.kind === "room") {
      const delta: Vec = [round(raw[0] - d.start[0]), round(raw[1] - d.start[1])];
      const r = this.home.rooms.find((x) => x.id === d.id)!;
      r.outline = d.outline.map((c) => add(c, delta));
      d.moved = true;
    }
    this.refit();
    this.render();
    this.onChange(this.home, false);
  }

  private up(e: PointerEvent) {
    if (this.svg.hasPointerCapture(e.pointerId)) this.svg.releasePointerCapture(e.pointerId);
    const d = this.drag;
    this.drag = null;
    if (!d || d.kind === "pan") return;
    if (!d.moved) this.undo.pop(); // a click, not a change
    else {
      this.syncRooms(false);
      this.refit();
      this.onChange(this.home, true);
      this.onSelect(this.selected);
    }
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    this.userView = true;
    const before = this.at(e);
    const k = Math.exp(-e.deltaY * 0.0015);
    this.view.s = Math.min(400, Math.max(8, this.view.s * k));
    const after = this.at(e);
    this.view.x += before[0] - after[0];
    this.view.y += before[1] - after[1];
    this.render();
  }

  // ---- Drawing walls and rooms ----

  private finishDraft() {
    const pts = this.draft;
    this.draft = [];
    if (this.tool === "wall" && pts.length >= 2) {
      this.edit((h) => {
        for (let i = 1; i < pts.length; i++) {
          if (same(pts[i - 1]!, pts[i]!)) continue;
          h.walls.push({ id: uid("w", h.walls), a: pts[i - 1]!, b: pts[i]!, thickness: this.wallThickness, height: h.level.height });
        }
      }, true);
    } else if (this.tool === "room" && pts.length >= 3) {
      const ring = same(pts[0]!, pts.at(-1)!) ? pts.slice(0, -1) : pts;
      if (ring.length >= 3 && area(ring) > 0.2) this.addRoom(ring);
    }
    this.hint();
    this.render();
  }

  /** Lets rooms follow their walls after a change. A room a new wall cuts in two keeps the part
   *  round its own middle; with `newRooms`, every space the walls close that has no room yet gets one. */
  private syncRooms(newRooms: boolean) {
    const spaces = faces(this.home.walls);
    const smallest = (p: Vec) => spaces.filter((f) => inside(p, f)).sort((a, b) => area(a) - area(b))[0];
    const next = new Map<Room, Vec[]>();
    for (const r of this.home.rooms) {
      const seed = this.followers.get(r.id);
      const face = seed && smallest(seed);
      if (face) next.set(r, face); // with no face, its walls opened up: it keeps its outline
    }
    // Rooms that now share one space, after the wall between them went, stay as they were drawn:
    // which of them the space should be is for the user to say, not to guess.
    for (const [r, face] of next) if ([...next.values()].filter((f) => f === face).length === 1) r.outline = face;
    if (newRooms)
      for (const f of spaces) {
        if (area(f) < 0.5) continue;
        const p = interiorPoint(f);
        if (smallest(p) !== f) continue; // a space with a smaller one at its middle is drawn by that one
        if (this.home.rooms.some((r) => r.outline.length > 2 && inside(p, r.outline))) continue;
        const n = this.home.rooms.length + 1;
        this.home.rooms.push({ id: uid("r", this.home.rooms), name: `${ROOM_NAMES.other} ${n}`, kind: "other", outline: f });
      }
    this.followers.clear();
  }

  private addRoom(outline: Vec[]) {
    const kind: RoomKind = "other";
    const n = this.home.rooms.length + 1;
    const room: Room = { id: uid("r", this.home.rooms), name: `${ROOM_NAMES[kind]} ${n}`, kind, outline };
    this.edit((h) => h.rooms.push(room));
    this.select({ type: "room", id: room.id });
  }

  private hint() {
    const hints: Record<Tool, string> = {
      select: "Click to select. Drag to move: corners, walls, windows along their wall. Drag empty space to pan, scroll to zoom.",
      wall: this.draft.length
        ? "Click the next corner. Double-click, Enter or right-click to stop. Click the first corner to close. Shift: no snapping."
        : "Click where the wall starts. Corners snap to other corners, to the grid and to straight lines.",
      room: this.draft.length
        ? "Click the next corner. Click the first corner or press Enter to close the room."
        : "Click inside walls that close round a space to make it a room, or click its corners one by one.",
      window: "Click on a wall to put a window there. Then drag it along the wall and set its size on the right.",
      door: "Click on a wall to put a door there. In an outer wall next to windows it becomes a balcony door.",
    };
    this.onHint(hints[this.tool]);
  }

  // ---- Drawing ----

  render() {
    const svg = this.svg;
    const { clientWidth: W, clientHeight: H } = this.host;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.textContent = "";
    const s = this.view.s;
    const S = this.screen;
    const pts = (ps: Vec[]) => ps.map((p) => S(p).join(",")).join(" ");

    // The traced plan underneath.
    if (this.trace) {
      const t = this.trace;
      if (!this.traceImage || this.traceImage.src !== t.src) {
        this.traceImage = new Image();
        this.traceImage.onload = () => this.render();
        this.traceImage.src = t.src;
      }
      const [x, y] = S([t.x, t.y]);
      el("image", { href: t.src, x, y, width: t.width * s, height: t.width * s * this.traceRatio(), opacity: t.opacity, preserveAspectRatio: "none" }, svg);
    }

    // The grid: a line each metre.
    const grid = el("g", { class: "grid" }, svg);
    const [x0, y1] = this.plan(0, 0), [x1, y0] = this.plan(W, H);
    if (s > 14)
      for (let x = Math.ceil(x0); x <= x1; x++) el("line", { x1: S([x, 0])[0], x2: S([x, 0])[0], y1: 0, y2: H }, grid);
    if (s > 14)
      for (let y = Math.ceil(y0); y <= y1; y++) el("line", { y1: S([0, y])[1], y2: S([0, y])[1], x1: 0, x2: W }, grid);

    // Rooms, with the sun's patches on their floors.
    const rooms = el("g", { class: "rooms" }, svg);
    for (const r of this.home.rooms) {
      if (r.outline.length < 3) continue;
      const sel = this.selected?.type === "room" && this.selected.id === r.id;
      el("polygon", { points: pts(r.outline), class: `room ${r.kind}${sel ? " selected" : ""}` }, rooms);
    }
    const sun = el("g", { class: "patches" }, svg);
    for (const p of this.patches) if (p.length > 2) el("polygon", { points: pts(p) }, sun);
    for (const r of this.home.rooms) {
      if (r.outline.length < 3) continue;
      // At the roomiest point, as large as the room allows: smaller in a narrow room, and without
      // the area where there is no height for a second line.
      const at = this.labelAt(r.outline);
      const free = roomAround(at, r.outline);
      // Less the walls' half thickness on each side and a little air.
      const across = (free.across - 0.3) * s - 6, up = (free.up - 0.3) * s - 4;
      const nameSize = Math.min(12.5, (12.5 * across) / textWidth(r.name, 12.5, 600));
      if (nameSize < 7.5 || up < nameSize + 2) continue; // no room for a name at all at this zoom
      const areaText = `${area(r.outline).toFixed(1)} m²`;
      const areaSize = Math.min(11, nameSize * 0.88, (11 * across) / textWidth(areaText, 11, 400));
      const two = up >= nameSize + areaSize + 6 && areaSize >= 7;
      const [cx, cy] = S(at);
      const top = two ? cy - (areaSize + 2) / 2 : cy;
      const t = el("text", { x: cx, y: top + nameSize * 0.35, class: "room-name", "font-size": nameSize.toFixed(1) }, svg);
      t.textContent = r.name;
      if (two) {
        const a = el("text", { x: cx, y: top + nameSize * 0.35 + areaSize + 3, class: "room-area", "font-size": areaSize.toFixed(1) }, svg);
        a.textContent = areaText;
      }
    }

    // Walls, then the openings cut out of them.
    const walls = el("g", { class: "walls" }, svg);
    for (const w of this.home.walls) {
      const len = wallLength(w);
      if (len < 1e-6) continue;
      const u = unit(sub(w.b, w.a));
      const n: Vec = [-u[1] * w.thickness / 2, u[0] * w.thickness / 2];
      const e = scale(u, w.thickness / 2);
      const a = sub(w.a, e), b = add(w.b, e);
      const sel = this.selected?.type === "wall" && this.selected.id === w.id;
      el("polygon", { points: pts([add(a, n), add(b, n), sub(b, n), sub(a, n)]), class: `wall${sel ? " selected" : ""}` }, walls);
    }
    const openings = el("g", { class: "openings" }, svg);
    for (const o of this.home.openings) {
      const p = place(this.home, o);
      if (!p) continue;
      const half = scale(p.along, o.width / 2);
      const n: Vec = scale([-p.along[1], p.along[0]], p.wall.thickness / 2 + 0.01);
      const a = sub(p.middle, half), b = add(p.middle, half);
      const sel = this.selected?.type === "opening" && this.selected.id === o.id;
      const g = el("g", { class: `opening ${o.kind}${sel ? " selected" : ""}${p.outer ? " outer" : ""}` }, openings);
      el("polygon", { points: pts([add(a, n), add(b, n), sub(b, n), sub(a, n)]), class: "gap" }, g);
      if (o.kind === "window" || o.kind === "balcony-door") {
        const g1 = scale(n, 0.25);
        el("line", { x1: S(add(a, g1))[0], y1: S(add(a, g1))[1], x2: S(add(b, g1))[0], y2: S(add(b, g1))[1], class: "pane" }, g);
        el("line", { x1: S(sub(a, g1))[0], y1: S(sub(a, g1))[1], x2: S(sub(b, g1))[0], y2: S(sub(b, g1))[1], class: "pane" }, g);
      }
      if (o.kind === "door" || o.kind === "balcony-door") {
        // The leaf swings into the room the door serves.
        const inward = scale(p.out, -1);
        const hinge = a;
        const tip = add(hinge, scale(inward, o.width));
        const [hx, hy] = S(hinge), [tx, ty] = S(tip), [bx, by] = S(b);
        const r = o.width * s;
        const cross = (tx - hx) * (by - hy) - (ty - hy) * (bx - hx);
        el("line", { x1: hx, y1: hy, x2: tx, y2: ty, class: "leaf" }, g);
        el("path", { d: `M${tx},${ty} A${r},${r} 0 0 ${cross > 0 ? 1 : 0} ${bx},${by}`, class: "swing" }, g);
      }
      if (p.outer && (o.kind === "window" || o.kind === "balcony-door")) {
        // A small arrow out of the window, with where it looks.
        const tipAt = add(p.middle, scale(p.out, p.wall.thickness / 2 + 0.45));
        const [mx, my] = S(add(p.middle, scale(p.out, p.wall.thickness / 2 + 0.08)));
        const [qx, qy] = S(tipAt);
        el("line", { x1: mx, y1: my, x2: qx, y2: qy, class: "facing" }, g);
        if (s > 26) {
          const lab = el("text", { x: S(add(tipAt, scale(p.out, 0.25)))[0], y: S(add(tipAt, scale(p.out, 0.25)))[1] + 4, class: "facing-label" }, g);
          lab.textContent = compassName(p.facing);
        }
      }
    }

    // Corner handles of what is selected.
    // Whatever is selected may have just gone, by a delete or an undo.
    if (this.selected && !this.find(this.selected)) this.selected = null;
    const sel = this.selected;
    const selItem = sel && this.find(sel);
    if (sel && selItem && sel.type !== "opening") {
      const item = selItem;
      const handles = sel.type === "wall" ? [(item as Wall).a, (item as Wall).b] : (item as Room | undefined)?.outline ?? [];
      for (const c of handles) {
        const [x, y] = S(c);
        el("circle", { cx: x, cy: y, r: 5, class: "handle" }, svg);
      }
      if (sel.type === "wall" && item) {
        const w = item as Wall;
        const mid = S([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]);
        const lab = el("text", { x: mid[0], y: mid[1] - 10, class: "dimension" }, svg);
        lab.textContent = `${wallLength(w).toFixed(2)} m`;
      }
    }

    // What is being drawn.
    if (this.draft.length) {
      const chain = this.hover ? [...this.draft, this.hover] : this.draft;
      el("polyline", { points: pts(chain), class: `draft ${this.tool}` }, svg);
      for (const c of this.draft) {
        const [x, y] = S(c);
        el("circle", { cx: x, cy: y, r: 3.5, class: "draft-point" }, svg);
      }
      const last = this.draft.at(-1)!;
      if (this.hover) {
        const len = length(sub(this.hover, last));
        const [x, y] = S(this.hover);
        const t = el("text", { x: x + 12, y: y - 10, class: "dimension left" }, svg);
        t.textContent = `${len.toFixed(2)} m`;
      }
    }
    if (this.snapped && (this.tool === "wall" || this.tool === "room" || this.drag?.kind === "point")) {
      const [x, y] = S(this.snapped);
      el("circle", { cx: x, cy: y, r: 8, class: "snap" }, svg);
    }
    if (this.hover && (this.tool === "window" || this.tool === "door") && !this.drag) {
      const near = this.nearestWall(this.hover);
      if (near) {
        const kind = this.tool === "door" ? "door" : "window";
        const u = unit(sub(near.wall.b, near.wall.a));
        const half = scale(u, DEFAULTS[kind].width / 2);
        const a = S(sub(near.at, half)), b = S(add(near.at, half));
        el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "ghost" }, svg);
      }
    }
    if (this.measuring) {
      const chain = [...this.measuring, ...(this.hover && this.measuring.length < 2 ? [this.hover] : [])];
      if (chain.length) el("polyline", { points: pts(chain), class: "measure" }, svg);
    }

    // North on the plan, in the corner.
    const n = (this.home.site.north * Math.PI) / 180;
    const g = el("g", { class: "north", transform: `translate(${W - 34},${34})` }, svg);
    el("circle", { r: 20 }, g);
    const arrow = el("g", { transform: `rotate(${(n * 180) / Math.PI})` }, g);
    el("path", { d: "M0,-15 L5,4 L0,0 L-5,4 Z" }, arrow);
    const label = el("text", { x: Math.sin(n) * 29, y: -Math.cos(n) * 29 + 4 }, g);
    label.textContent = "N";
  }

  private labelCache = new Map<string, Vec>();
  /** labelPoint, kept while the room's outline stays the same. */
  private labelAt(outline: Vec[]): Vec {
    const key = outline.map((p) => p.join(",")).join(";");
    let at = this.labelCache.get(key);
    if (!at) {
      if (this.labelCache.size > 500) this.labelCache.clear();
      this.labelCache.set(key, (at = labelPoint(outline)));
    }
    return at;
  }

  // ---- The inspector on the side ----

  inspector(box: HTMLElement, title: HTMLElement): boolean {
    box.textContent = "";
    const sel = this.selected;
    const item = sel && this.find(sel);
    if (!sel || !item) return false;
    const field = (label: string, value: number, set: (v: number) => void, opts: { step?: number; min?: number; unit?: string } = {}) => {
      const row = document.createElement("label");
      row.className = "row";
      row.append(label + " ");
      const input = document.createElement("input");
      input.type = "number";
      input.step = String(opts.step ?? 0.05);
      if (opts.min !== undefined) input.min = String(opts.min);
      input.value = String(Number(value.toFixed(3)));
      input.addEventListener("change", () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) this.edit(() => set(v));
        this.refit();
        this.inspector(box, title);
      });
      row.append(input, ` ${opts.unit ?? "m"}`);
      box.append(row);
    };
    const select = <T extends string>(label: string, value: T, options: readonly T[], names: (v: T) => string, set: (v: T) => void) => {
      const row = document.createElement("label");
      row.className = "row";
      row.append(label + " ");
      const s = document.createElement("select");
      for (const o of options) s.add(new Option(names(o), o, false, o === value));
      s.addEventListener("change", () => {
        this.edit(() => set(s.value as T));
        this.inspector(box, title);
      });
      row.append(s);
      box.append(row);
    };
    const note = (text: string) => {
      const p = document.createElement("p");
      p.className = "soft";
      p.textContent = text;
      box.append(p);
    };
    if (sel.type === "wall") {
      const w = item as Wall;
      title.textContent = "Wall";
      field("Length", wallLength(w), (v) => {
        if (v <= 0.05) return;
        const u = unit(sub(w.b, w.a));
        this.moveCorner(w.b, add(w.a, scale(u, v)));
      });
      field("Thickness", w.thickness, (v) => (w.thickness = Math.min(1, Math.max(0.05, v))), { step: 0.01 });
      field("Height", w.height, (v) => (w.height = Math.min(6, Math.max(1, v))));
    } else if (sel.type === "opening") {
      const o = item as Opening;
      const p = place(this.home, o);
      const names: Record<OpeningKind, string> = { window: "Window", "balcony-door": "Balcony door", door: "Door", opening: "Open gap" };
      title.textContent = names[o.kind];
      select("Kind", o.kind, KINDS, (k) => names[k], (k) => {
        o.kind = k;
        Object.assign(o, { sill: DEFAULTS[k].sill, head: Math.max(o.head, DEFAULTS[k].head) });
      });
      field("Width", o.width, (v) => (o.width = v));
      field("Sill", o.sill, (v) => (o.sill = v));
      field("Top", o.head, (v) => (o.head = v));
      if (p) {
        if (p.outer && p.room) note(`Looks ${compassName(p.facing)}, ${Math.round(p.facing)}° from north, out of the ${p.room.name.toLowerCase()}.`);
        else if (p.room && p.beyond) note(`Between the ${p.room.name.toLowerCase()} and the ${p.beyond.name.toLowerCase()}.`);
        else note("Draw the room it belongs to, so the sun knows which side is inside.");
      }
    } else {
      const r = item as Room;
      title.textContent = "Room";
      const row = document.createElement("label");
      row.className = "row";
      row.append("Name ");
      const input = document.createElement("input");
      input.type = "text";
      input.value = r.name;
      input.addEventListener("change", () => this.edit(() => (r.name = input.value.trim() || r.name)));
      row.append(input);
      box.append(row);
      select("Kind", r.kind, ROOM_KINDS, (k) => ROOM_NAMES[k], (k) => {
        const generic = Object.values(ROOM_NAMES).some((n) => r.name.startsWith(n));
        r.kind = k;
        if (generic) r.name = ROOM_NAMES[k];
      });
      note(`${area(r.outline).toFixed(1)} m², ${r.outline.length} corners.`);
    }
    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "Delete";
    del.addEventListener("click", () => this.deleteSelected());
    box.append(del);
    return true;
  }
}

let measurer: CanvasRenderingContext2D | null = null;
/** How wide a text is in the plan's font, in pixels. */
function textWidth(text: string, size: number, weight: number): number {
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return text.length * size * 0.55;
  measurer.font = `${weight} ${size}px 'Familjen Grotesk Variable', sans-serif`;
  return measurer.measureText(text).width;
}
