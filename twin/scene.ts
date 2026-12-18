// The flat in 3D: walls with their openings, floors, and the true sun and moon throwing light
// through the glass. Plan space (x, y) is world (x, -z), with y up.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { area, glazed, labelPoint, place, wallLength, type Home, type Room, type RoomKind, type Vec, type Wall } from "./home.js";

export type Light = { sun: [number, number, number]; moon: [number, number, number]; moonLight: number };

const STUB = 1.0; // how high cut walls are drawn. They still throw their full shadow.
const FLOOR: Record<RoomKind, number> = {
  living: 0xc9a27c, bedroom: 0xc4a582, kitchen: 0xd9d4cb, bath: 0xbfc8cc, hall: 0xb9ab98, other: 0xc8beb0,
};
const WALL = 0xece8e1, CUT = 0x2a2c3d, SLAB = 0x1c1e2c;

const w3 = (p: Vec, y = 0) => new THREE.Vector3(p[0], y, -p[1]);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type WallView = { wall: Wall; normal: THREE.Vector2; outer: boolean; full: THREE.Group; cut: THREE.Group };

export class TwinScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.OrthographicCamera;
  readonly controls: OrbitControls;
  readonly labels: HTMLDivElement;
  private scene = new THREE.Scene();
  private built = new THREE.Group();
  private sky = new THREE.Group();
  private sun = new THREE.DirectionalLight(0xffffff, 0);
  private moon = new THREE.DirectionalLight(0x9fb4ff, 0);
  private hemi = new THREE.HemisphereLight(0xbfd3ff, 0x6b5a48, 0.3);
  /** Light bounced round the rooms: what makes a room bright that the sun does not reach. */
  private bounce = new THREE.AmbientLight(0xfff1e0, 0.2);
  private sunDisc: THREE.Mesh;
  private moonDisc: THREE.Mesh;
  private walls: WallView[] = [];
  private floors = new Map<string, THREE.Mesh>();
  private roomLabels: { room: Room; el: HTMLElement; at: Vec; size: number }[] = [];
  private centre = new THREE.Vector3();
  /** The corners of the box round the flat, for `hides`. */
  private box: THREE.Vector3[] = [];
  private radius = 8;
  private dirty = true;
  private heat: Map<string, number> | null = null;
  /** Draw every wall at full height, instead of cutting the inner ones and those in front low. */
  fullWalls = false;
  onSkyColour: (top: string, bottom: string, day: number) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    host.append(this.renderer.domElement);
    this.labels = document.createElement("div");
    this.labels.className = "labels";
    host.append(this.labels);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = 1.25;
    this.controls.minZoom = 0.4;
    this.controls.maxZoom = 6;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener("change", () => (this.dirty = true));

    for (const light of [this.sun, this.moon]) {
      light.castShadow = true;
      light.shadow.mapSize.set(2048, 2048);
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.02;
      light.shadow.radius = 2;
      this.scene.add(light, light.target);
    }
    this.moon.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.hemi, this.bounce, this.built, this.sky);

    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6ff }));
    this.scene.add(this.sunDisc, this.moonDisc);

    new ResizeObserver(() => this.resize()).observe(host);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const r = this.radius * 1.15;
    const half = aspect > 1 ? { x: r * aspect, y: r } : { x: r, y: r / aspect };
    Object.assign(this.camera, { left: -half.x, right: half.x, top: half.y, bottom: -half.y });
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Builds the flat anew. Keeps the camera where it is unless `frame` is set. */
  setHome(home: Home, frame = false) {
    this.built.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.built.clear();
    this.sky.clear();
    this.walls = [];
    this.floors.clear();
    this.labels.textContent = "";
    this.roomLabels = [];

    const pts = [...home.walls.flatMap((w) => [w.a, w.b]), ...home.rooms.flatMap((r) => r.outline)];
    const lo: Vec = pts.length ? [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))] : [0, 0];
    const hi: Vec = pts.length ? [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] : [6, 6];
    this.centre.copy(w3([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], 0));
    this.radius = Math.max(4, Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 0.6);
    this.box = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const h of [-0.3, home.level.height]) this.box.push(w3([x, y], h));
    const H = home.level.height;

    // A slab the flat floats on, and a ceiling that only throws shadow, so the sun only comes in through glass.
    const pad = 0.4;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(hi[0] - lo[0] + pad * 2, 0.3, hi[1] - lo[1] + pad * 2), new THREE.MeshStandardMaterial({ color: SLAB, roughness: 1 }));
    slab.position.copy(this.centre).setY(-0.16);
    slab.receiveShadow = true;
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(hi[0] - lo[0] + pad * 2, 0.25, hi[1] - lo[1] + pad * 2), shadowOnly);
    ceiling.position.copy(this.centre).setY(H + 0.125);
    ceiling.castShadow = true;
    this.built.add(slab, ceiling);

    for (const room of home.rooms) {
      if (room.outline.length < 3) continue;
      const shape = new THREE.Shape(room.outline.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: FLOOR[room.kind], roughness: 0.8 }));
      floor.position.y = 0.002;
      floor.receiveShadow = true;
      this.built.add(floor);
      this.floors.set(room.id, floor);
      const el = document.createElement("div");
      el.className = "label";
      el.innerHTML = `<b></b><span></span>`;
      el.querySelector("b")!.textContent = room.name;
      this.labels.append(el);
      this.roomLabels.push({ room, el, at: labelPoint(room.outline), size: area(room.outline) });
    }
    this.applyHeat();

    const placed = home.openings.map((o) => place(home, o)).filter((p) => !!p);
    for (const wall of home.walls) {
      const len = wallLength(wall);
      if (len < 0.01) continue;
      const own = placed.filter((p) => p.wall.id === wall.id).sort((a, b) => a.opening.offset - b.opening.offset);
      const angle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
      const e = wall.thickness / 2;
      // The solid parts of the wall, as (from, to, bottom, top) along it.
      const parts: [number, number, number, number][] = [];
      let at = -e;
      for (const p of own) {
        const o = p.opening;
        const a = o.offset - o.width / 2, b = o.offset + o.width / 2;
        if (a > at) parts.push([at, a, 0, wall.height]);
        if (o.sill > 0) parts.push([a, b, 0, o.sill]);
        if (o.head < wall.height) parts.push([a, b, o.head, wall.height]);
        at = Math.max(at, b);
      }
      if (len + e > at) parts.push([at, len + e, 0, wall.height]);

      const full = new THREE.Group(), cut = new THREE.Group(), caster = new THREE.Group();
      for (const [a, b, y0, y1] of parts) {
        full.add(this.piece(wall, angle, a, b, y0, y1, false));
        caster.add(this.piece(wall, angle, a, b, y0, y1, true));
        if (y0 < STUB) cut.add(this.piece(wall, angle, a, b, y0, Math.min(y1, STUB), false));
        if (y1 > STUB) cut.add(this.piece(wall, angle, a, b, Math.max(y0, STUB), y1, false, wall.thickness, ghostMaterial));
      }
      // Glass and a thin frame in each window.
      for (const p of own) {
        if (!glazed(p.opening)) continue;
        const o = p.opening;
        const glass = new THREE.Mesh(new THREE.BoxGeometry(o.width, o.head - o.sill, 0.02), glassMaterial);
        this.orient(glass, wall, angle, o.offset, (o.sill + o.head) / 2);
        full.add(glass);
        for (const [a, b, y0, y1] of frameBars(o.offset - o.width / 2, o.offset + o.width / 2, o.sill, o.head, o.kind === "window")) {
          full.add(this.piece(wall, angle, a, b, y0, y1, false, 0.06, frameMaterial));
          // The bars throw their shadow into the patch of sun, as in <solvarv-window>'s through().
          caster.add(this.piece(wall, angle, a, b, y0, y1, true, 0.06));
          if (y0 < STUB) cut.add(this.piece(wall, angle, a, b, y0, Math.min(y1, STUB), false, 0.06, frameMaterial));
        }
      }
      this.built.add(full, cut, caster);
      const dir = new THREE.Vector2(Math.cos(angle), Math.sin(angle));
      // Which way the wall faces out: the side with no room, for an outer wall.
      const mid: Vec = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
      const left: Vec = [-dir.y, dir.x];
      const probe = wall.thickness / 2 + 0.15;
      const roomL = home.rooms.some((r) => r.outline.length > 2 && insidePoly([mid[0] + left[0] * probe, mid[1] + left[1] * probe], r.outline));
      const roomR = home.rooms.some((r) => r.outline.length > 2 && insidePoly([mid[0] - left[0] * probe, mid[1] - left[1] * probe], r.outline));
      const outer = roomL !== roomR;
      const normal = roomL && !roomR ? new THREE.Vector2(-left[0], -left[1]) : new THREE.Vector2(left[0], left[1]);
      this.walls.push({ wall, normal, outer, full, cut });
    }

    this.compass(home.site.north);
    if (frame) this.frameView();
    this.resize();
    this.dirty = true;
  }

  private orient(mesh: THREE.Object3D, wall: Wall, angle: number, along: number, y: number) {
    mesh.position.set(wall.a[0] + Math.cos(angle) * along, y, -(wall.a[1] + Math.sin(angle) * along));
    mesh.rotation.y = angle;
  }

  private piece(wall: Wall, angle: number, a: number, b: number, y0: number, y1: number, caster: boolean, depth = wall.thickness, mat?: THREE.Material): THREE.Mesh {
    const geo = new THREE.BoxGeometry(Math.max(0.001, b - a), Math.max(0.001, y1 - y0), depth);
    const mesh = new THREE.Mesh(geo, caster ? shadowOnly : mat ?? wallMaterials);
    this.orient(mesh, wall, angle, (a + b) / 2, (y0 + y1) / 2);
    mesh.castShadow = caster;
    mesh.receiveShadow = !caster;
    return mesh;
  }

  /** A ring round the flat with the compass on it. */
  private compass(north: number) {
    const r = this.radius + 1.2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.02, r + 0.02, 128), new THREE.MeshBasicMaterial({ color: 0x7d83ee, transparent: true, opacity: 0.45 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(this.centre).setY(-0.3);
    this.sky.add(ring);
    const n = (north * Math.PI) / 180;
    ["N", "E", "S", "W"].forEach((letter, i) => {
      const b = n + (i * Math.PI) / 2; // north is `north` degrees clockwise from plan up
      const p = new THREE.Vector3(this.centre.x + Math.sin(b) * (r + 0.55), -0.3, this.centre.z - Math.cos(b) * (r + 0.55));
      const sprite = textSprite(letter, i === 0 ? "#f5d391" : "#a7a9c0");
      sprite.position.copy(p);
      this.sky.add(sprite);
    });
  }

  frameView() {
    const d = new THREE.Vector3(1, 1.55, 1.25).normalize().multiplyScalar(60);
    this.camera.position.copy(this.centre).add(d);
    this.camera.zoom = 1;
    this.controls.target.copy(this.centre).setY(0.8);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.dirty = true;
  }

  /** Puts the sun and the moon where they are. Directions are in plan space with up. */
  setLight({ sun, moon, moonLight }: Light) {
    const toWorld = (d: [number, number, number]) => new THREE.Vector3(d[0], d[2], -d[1]).normalize();
    const s = toWorld(sun), m = toWorld(moon);
    const reach = this.radius + 2;
    const day = smooth(-0.1, 0.12, sun[2]); // twilight to day
    const low = smooth(0, 0.35, sun[2]); // how far out of the warm low light
    const sunCol = new THREE.Color().setRGB(1, 0.62 + 0.33 * low, 0.36 + 0.55 * low);
    this.sun.color.copy(sunCol);
    this.sun.intensity = 7 * smooth(-0.01, 0.06, sun[2]);
    this.shaftLight = smooth(0, 0.05, sun[2]);
    shaftColour.copy(sunCol);
    this.sun.position.copy(this.centre).addScaledVector(s, 40);
    this.sun.target.position.copy(this.centre);
    fitShadow(this.sun, this.radius + 1);
    const moonUp = smooth(-0.02, 0.1, moon[2]) * (1 - day);
    this.moon.intensity = 0.55 * moonUp * moonLight;
    this.moon.position.copy(this.centre).addScaledVector(m, 40);
    this.moon.target.position.copy(this.centre);
    fitShadow(this.moon, this.radius + 1);
    // At night the moon and the city still light the rooms a little, so the flat stays readable.
    this.hemi.intensity = 0.35 + 0.5 * day;
    this.bounce.intensity = 0.3 + 0.38 * day;
    this.bounce.color.copy(new THREE.Color(0xc9d6ff).lerp(new THREE.Color(0xfff1e0), day));
    this.hemi.color.setRGB(0.55 + 0.2 * day, 0.62 + 0.2 * day, 0.85 + 0.1 * day);
    this.sunDisc.position.copy(this.centre).addScaledVector(s, reach);
    this.sunDisc.visible = sun[2] > -0.05;
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.copy(sunCol).lerp(new THREE.Color(0xfff6dc), low);
    this.moonDisc.position.copy(this.centre).addScaledVector(m, reach);
    this.moonDisc.visible = moon[2] > -0.05;
    // The sky behind, from deep night to a pale day, with a warm rim near sunrise and sunset.
    const night = new THREE.Color(0x07080f), dayTop = new THREE.Color(0x9fb8d8), dayLow = new THREE.Color(0xe7ecf2);
    const warm = new THREE.Color(0xf0976c);
    const glow = smooth(0.25, 0, Math.abs(sun[2])) * smooth(-0.2, 0, sun[2]);
    const top = night.clone().lerp(dayTop, day);
    const bottom = new THREE.Color(0x141626).lerp(dayLow, day).lerp(warm, glow * 0.55);
    this.onSkyColour(`#${top.getHexString()}`, `#${bottom.getHexString()}`, day);
    this.dirty = true;
  }

  private shafts = new THREE.Group();
  private shaftLight = 0;

  /** Shafts of sun from the glass to where the light lands, so window light shows even where it
   *  falls on a wall that is drawn cut, or is seen from above. Plan space with height. */
  setShafts(shafts: { from: [number, number, number][]; to: [number, number, number][] }[]) {
    for (const m of this.shafts.children) (m as THREE.Mesh).geometry.dispose();
    this.shafts.clear();
    if (!this.shafts.parent) this.scene.add(this.shafts);
    for (const { from, to } of shafts) {
      const v = [...from, ...to].map(([x, y, z]) => new THREE.Vector3(x, z, -y));
      // Four sides from the glass to where the light lands, bright at the glass and fading out, so
      // the shaft reads as light in the air, not as a solid. Where it lands, the real light shows.
      const quads = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
      const pos: number[] = [], col: number[] = [];
      const c = shaftColour;
      for (const [a, b, cc, d] of quads)
        for (const i of [a, b, cc, a, cc, d]) {
          pos.push(...v[i!]!.toArray());
          const k = (i! < 4 ? 0.16 : 0.015) * this.shaftLight;
          col.push(c.r * k, c.g * k, c.b * k);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      this.shafts.add(new THREE.Mesh(geo, shaftMaterial));
    }
    this.dirty = true;
  }

  /** Room labels: the hours of sun under each name. */
  setRoomText(text: Map<string, string>) {
    for (const { room, el } of this.roomLabels) el.querySelector("span")!.textContent = text.get(room.id) ?? "";
    this.dirty = true;
  }

  /** Tints floors from cold to warm by a share from 0 to 1, or back to their own colours with null. */
  setFullWalls(full: boolean) {
    this.fullWalls = full;
    this.dirty = true;
  }

  setHeat(heat: Map<string, number> | null) {
    this.heat = heat;
    this.applyHeat();
    this.dirty = true;
  }

  private applyHeat() {
    for (const [id, floor] of this.floors) {
      const mat = floor.material as THREE.MeshStandardMaterial;
      const share = this.heat?.get(id);
      if (share === undefined) {
        const room = this.roomLabels.find((r) => r.room.id === id)?.room;
        mat.color.setHex(FLOOR[room?.kind ?? "other"]);
      } else mat.color.copy(heatColour(share));
    }
  }

  private frame() {
    this.controls.update();
    if (!this.dirty) return;
    this.dirty = false;
    // Walls between the eye and the rooms are cut low.
    const view = new THREE.Vector2(this.camera.position.x - this.controls.target.x, -(this.camera.position.z - this.controls.target.z)).normalize();
    for (const w of this.walls) {
      // Inner walls would hide the floor of the room behind them, sun and all, so they are cut low.
      // Outer walls stand at the back, where they show their windows, and are cut in front.
      const cut = !this.fullWalls && (!w.outer || w.normal.dot(view) > 0.25);
      w.full.visible = !cut;
      w.cut.visible = cut;
    }
    // A sun or moon on the eye's side of the flat would be drawn over it, and read as a lamp inside
    // it. Then it is drawn faint, as <solvarv-window>'s hides() does.
    const outline = hull(this.box.map((p) => { const q = p.clone().project(this.camera); return new THREE.Vector2(q.x, q.y); }));
    const eye = this.camera.position.clone().sub(this.controls.target).normalize();
    for (const disc of [this.sunDisc, this.moonDisc]) {
      const q = disc.position.clone().project(this.camera);
      const front = disc.position.clone().sub(this.centre).dot(eye) > 0 && inHull(outline, new THREE.Vector2(q.x, q.y));
      const mat = disc.material as THREE.MeshBasicMaterial;
      mat.transparent = true;
      mat.opacity = front ? 0.18 : 1;
    }
    this.renderer.render(this.scene, this.camera);
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.placeLabels(size);
  }

  /** Puts each room's label over its roomiest point, then moves labels that would cover each other
   *  apart, the smaller room's the most. One that still collides loses its hours, then hides until
   *  the view has room for it. */
  private placeLabels(size: THREE.Vector2) {
    const PAD = 12, REACH = 30;
    const boxes = this.roomLabels.map((l) => {
      l.el.classList.remove("compact", "hidden");
      const p = w3(l.at, 0.1).project(this.camera);
      const x = ((p.x + 1) / 2) * size.x, y = ((1 - p.y) / 2) * size.y;
      return { l, x0: x, y0: y, x, y, w: l.el.offsetWidth + PAD, h: l.el.offsetHeight + PAD };
    });
    const order = [...boxes].sort((a, b) => b.l.size - a.l.size); // bigger rooms first
    const overlap = (a: (typeof boxes)[number], b: (typeof boxes)[number]) => ({
      x: (a.w + b.w) / 2 - Math.abs(a.x - b.x),
      y: (a.h + b.h) / 2 - Math.abs(a.y - b.y),
    });
    for (let round = 0; round < 12; round++) {
      let moved = false;
      for (let i = 0; i < order.length; i++)
        for (let j = i + 1; j < order.length; j++) {
          const a = order[i]!, b = order[j]!;
          const o = overlap(a, b);
          if (o.x <= 0 || o.y <= 0) continue;
          moved = true;
          // Apart along the axis that needs the least, the smaller room taking three quarters.
          const share = 0.75;
          if (o.y <= o.x) {
            const dir = b.y >= a.y ? 1 : -1;
            b.y += dir * o.y * share;
            a.y -= dir * o.y * (1 - share);
          } else {
            const dir = b.x >= a.x ? 1 : -1;
            b.x += dir * o.x * share;
            a.x -= dir * o.x * (1 - share);
          }
          for (const c of [a, b]) {
            c.x = c.x0 + Math.max(-REACH, Math.min(REACH, c.x - c.x0));
            c.y = c.y0 + Math.max(-REACH, Math.min(REACH, c.y - c.y0));
          }
        }
      if (!moved) break;
    }
    // What still collides gives way: the smaller room first loses its hours, then its label.
    for (const step of ["compact", "hidden"] as const)
      for (let j = order.length - 1; j > 0; j--) {
        const b = order[j]!;
        if (b.l.el.classList.contains("hidden")) continue;
        const hit = order.slice(0, j).some((a) => !a.l.el.classList.contains("hidden") && overlap(a, b).x > 0 && overlap(a, b).y > 0);
        if (!hit) continue;
        b.l.el.classList.add(step);
        if (step === "compact") b.h = b.l.el.offsetHeight + PAD;
      }
    for (const b of boxes) b.l.el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -50%)`;
  }

  /** The picture as it stands, for saving. */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }
}

const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const wallSide = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.92 });
const wallTop = new THREE.MeshStandardMaterial({ color: CUT, roughness: 1 });
// BoxGeometry faces: +x, -x, +y (the cut top), -y, +z, -z.
const wallMaterials = [wallSide, wallSide, wallTop, wallSide, wallSide, wallSide];
const glassMaterial = new THREE.MeshStandardMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false });
// Added onto what is behind, with the strength in the vertex colours: light, not a surface.
const shaftMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true, toneMapped: false });
const shaftColour = new THREE.Color(0xffd9a0);
/** The part of a cut wall above the cut, drawn faint, so light that lands high on it still shows. */
const ghostMaterial = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.92, transparent: true, opacity: 0.11, depthWrite: false });
const frameMaterial = new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.6 });

type Bar = [number, number, number, number];
/** The frame round a window, a bar down its middle when it is wide, and for a window a rail across
 *  two thirds up when it is tall, as (from, to, bottom, top). */
function frameBars(a: number, b: number, y0: number, y1: number, rail: boolean): Bar[] {
  const f = 0.05;
  const mid = (a + b) / 2;
  const r = y0 + (y1 - y0) * 0.68;
  return [
    [a, a + f, y0, y1], [b - f, b, y0, y1], [a, b, y0, y0 + f], [a, b, y1 - f, y1],
    ...(b - a > 1.1 ? [[mid - f / 2, mid + f / 2, y0, y1] as Bar] : []),
    ...(rail && y1 - y0 > 1.1 ? [[a, b, r - f * 0.4, r + f * 0.4] as Bar] : []),
  ];
}

/** The outline of the flat on the screen, for telling when a body would be drawn over it. */
function hull(points: THREE.Vector2[]): THREE.Vector2[] {
  const p = [...points].sort((u, v) => u.x - v.x || u.y - v.y);
  const cross = (o: THREE.Vector2, u: THREE.Vector2, v: THREE.Vector2) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
  const lower: THREE.Vector2[] = [], upper: THREE.Vector2[] = [];
  for (const q of p) {
    while (lower.length > 1 && cross(lower.at(-2)!, lower.at(-1)!, q) <= 0) lower.pop();
    lower.push(q);
  }
  for (const q of p.reverse()) {
    while (upper.length > 1 && cross(upper.at(-2)!, upper.at(-1)!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
const inHull = (h: THREE.Vector2[], q: THREE.Vector2) =>
  h.every((a, i) => {
    const b = h[(i + 1) % h.length]!;
    return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) >= 0;
  });

function fitShadow(light: THREE.DirectionalLight, r: number) {
  const cam = light.shadow.camera;
  Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 20, far: 60 });
  cam.updateProjectionMatrix();
}

function insidePoly(p: Vec, poly: Vec[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

function textSprite(text: string, colour: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "600 40px 'Familjen Grotesk Variable', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = colour;
  g.fillText(text, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, toneMapped: false }));
  sprite.scale.set(0.7, 0.7, 1);
  return sprite;
}

/** From no sun (a cold grey blue) through amber to full sun (a warm light yellow). */
export function heatColour(share: number): THREE.Color {
  const stops = [new THREE.Color(0x5d6688), new THREE.Color(0xc0855a), new THREE.Color(0xf2c46a), new THREE.Color(0xfff0bf)];
  const x = Math.min(1, Math.max(0, share)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return stops[i]!.clone().lerp(stops[i + 1]!, x - i);
}
