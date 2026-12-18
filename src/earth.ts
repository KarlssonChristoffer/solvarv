import { still } from "./element.js";
import { size, type GL, type Program } from "./gl.js";
import { dot, face, flat, toward, underSun, type Spot, type Vec3 } from "./globe.js";
import { SolvarvPicture } from "./picture.js";
import { CLOUDS, EARTH, PAINT } from "./scene-earth.js";
import { DAY, clockTime, wallClock, warmth } from "./sun.js";

export type Person = {
  name: string;
  lat: number;
  lon: number;
  /** An IANA name, such as "Asia/Tokyo". Without one there is no time, and daylight decides if they are up. */
  timezone?: string;
};

const SIZE = 0.86; // the globe's share of the picture
const HOUR = DAY / 24;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const round = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

type Skin = { ground: WebGLTexture | null; clouds: WebGLTexture | null; map: Print | null };
// Globes that share a context share what they are painted with.
const skins = new WeakMap<Program, Skin>();

// The map is only loaded by a page that has a globe. Laid flat it is drawn in a worker, so the page
// never stops for it, or while the page is idle where there are no workers.
type Land = { width: number; pixels: Uint8ClampedArray };
let map: typeof import("./map.js") | undefined;
let asked: Promise<void> | undefined;
let laid: Land | undefined;
const laying = new Map<number, Promise<Land>>();
const side = () => (Math.min(screen.width, screen.height) >= 700 ? 4096 : 2048);
function lay(width: number): Promise<Land> {
  let job = laying.get(width);
  if (job) return job;
  job = new Promise<Land>((done, fail) => {
    const here = () => import("./map.js").then((m) => {
      const draw = () => done({ width, pixels: flat(m, width, true) });
      if ("requestIdleCallback" in window) requestIdleCallback(draw, { timeout: 1500 }); else setTimeout(draw, 200);
    }, fail);
    let worker: Worker;
    try {
      worker = new Worker(new URL("./map-worker.ts", import.meta.url), { type: "module" });
    } catch {
      return here();
    }
    worker.addEventListener("message", (e: MessageEvent<Uint8ClampedArray>) => {
      worker.terminate();
      done({ width, pixels: e.data });
    });
    worker.addEventListener("error", () => {
      worker.terminate();
      here();
    });
    worker.postMessage(width);
  });
  job.then((land) => { if (!laid || laid.width < land.width) laid = land; }, () => laying.delete(width));
  laying.set(width, job);
  return job;
}

/** Hands the map to the graphics card a band of rows a frame, as all of it at once holds up a frame or two. */
class Print {
  readonly texture: WebGLTexture;
  #land: Land;
  #row = 0;
  #done = false;
  constructor(gl: GL, land: Land) {
    this.#land = land;
    this.texture = texture(gl);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(land.width) + 1, gl.RGBA8, land.width, land.width / 2);
  }
  /** True when all of it is there. */
  advance(gl: GL): boolean {
    if (this.#done) return true;
    const { width, pixels } = this.#land;
    const rows = Math.min(Math.max(16, Math.round(4e5 / width)), width / 2 - this.#row);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.#row, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer, this.#row * width * 4, rows * width * 4));
    this.#row += rows;
    if (this.#row < width / 2) return false;
    gl.generateMipmap(gl.TEXTURE_2D);
    this.#done = true;
    return true;
  }
}

/** The Earth as it is lit right now, with the lights of its cities. Put `people` on it to see who is up.
 *
 * @tag solvarv-earth
 *
 * @attr {string} time - A date and time to hold it still at. Default now.
 * @attr {number} spin - Degrees per second. Default 3.
 * @attr {string} awake - Waking hours for people with a time zone, such as `8-18`. Default `7-23`.
 *
 * @csspart earth - The globe.
 * @csspart people - The list of people on it.
 */
export class SolvarvEarth extends SolvarvPicture {
  static override observedAttributes = [...SolvarvPicture.observedAttributes, "time", "spin", "awake"];
  protected readonly scene = EARTH;
  protected override readonly paints = [PAINT, CLOUDS];
  protected readonly sharpest = 2;

  #people: Person[] = [];
  #spots: { at: Vec3; el: HTMLElement; person: Person }[] = [];
  #shown = NaN;
  #gliding = false;
  #run: { pace: number; until: number } | null = null;
  #middle: Spot | null = null;
  #goal: Spot | null = null;
  #speed = 0; // degrees a second, after letting go
  #drag: { x: number; y: number; at: number } | null = null;
  #inside = false;
  #ready = 0;
  #bare = 0; // frames drawn before the map came
  #landed = false; // the map is on the graphics card
  #halves = new WeakMap<HTMLElement, { key: string; size: [number, number] }>();
  #written = "";
  #tick: ReturnType<typeof setInterval> | undefined;

  /** The moment it rests on, in ms: `time` if that is set, else now. */
  get moment(): number {
    const held = Date.parse(this.getAttribute("time") ?? "");
    return Number.isFinite(held) ? held : Date.now();
  }

  get people(): Person[] { return this.#people; }
  set people(all: Person[]) {
    this.#people = [...all].filter((p) => Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon));
    this.refresh();
  }
  /** Those who are in their waking hours at the moment shown. */
  get awake(): Person[] { return this.#people.filter((p) => this.#isUp(p).up); }

  /** The place in the middle and the moment on show, also while it turns. */
  get shown(): Spot & { moment: number } {
    const moment = Number.isNaN(this.#shown) ? this.moment : this.#shown;
    return { ...(this.#middle ?? this.#home), moment };
  }

  /** Turns a place to the middle. With `glide` false it is there at once. */
  face(lat: number, lon: number, glide = true) {
    const to = { lat: clamp(lat, -85, 85), lon };
    this.#goal = glide ? to : null;
    if (!glide) this.#middle = to;
    this.#speed = 0;
    this.wake();
  }
  /** Runs through a day and a night, and ends where it began. */
  play(seconds = 12) {
    if (still() || !this.works || !(seconds > 0)) return;
    this.#run = { pace: DAY / seconds, until: this.#shown + DAY };
    this.wake();
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#tick = setInterval(() => this.wake(), 10_000);
    if (this.works) {
      lay(side()).then(() => this.wake(), () => {});
      return;
    }
    // Without WebGL the map is drawn small, here.
    asked ??= import("./map.js").then((m) => { map = m; });
    asked.then(() => this.refresh(), () => { asked = undefined; });
  }
  override disconnectedCallback() {
    clearInterval(this.#tick);
    super.disconnectedCallback();
  }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === "time" && old !== value) {
      this.#gliding = true;
      this.#run = null;
    }
    if ((name === "lat" || name === "lon") && old !== value && this.#middle) this.#goal = this.#home;
    super.attributeChangedCallback(name, old, value);
  }

  /** Where it looks to begin with: at the place it was given, though not straight at a northern one, or the pole
   *  would fill the picture. Without a place it looks where there is both day and night. */
  get #home(): Spot {
    if (this.hasAttribute("lon")) return { lat: clamp(this.lat * 0.6, -50, 50), lon: this.lon };
    const sun = underSun(Number.isNaN(this.#shown) ? this.moment : this.#shown).lon;
    const east = round(this.lon - sun) >= 0;
    return { lat: 22, lon: sun + (east ? 62 : -62) };
  }
  get #spin() { return this.number("spin", 3, 90); }

  protected template() {
    return `<style>
      :host { container-type: inline-size; }
      .earth { position: relative; aspect-ratio: 1; cursor: grab; touch-action: pan-y; outline: none; user-select: none; -webkit-user-select: none; }
      .earth:active { cursor: grabbing; }
      /* The ring goes round the globe, which is 86% of the picture. */
      .earth:focus-visible { outline: 2px solid var(--_ink); outline-offset: calc(4px - 7cqw); border-radius: 50%; }
      .plain, .plain:focus-visible { aspect-ratio: 2; cursor: auto; border-radius: 0; outline-offset: -2px; }
      canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      ul { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; pointer-events: none; overflow: hidden; }
      li { position: absolute; left: 0; top: 0; font-size: max(13px, min(16px, 2.3cqw)); line-height: 1.15; color: #fff; text-shadow: 0 0 3px #000c, 0 1px 10px #000c; white-space: nowrap; }
      li::before { content: ""; position: absolute; left: -5px; top: -5px; width: 10px; height: 10px; border-radius: 50%; background: #8f9bd6; box-shadow: 0 0 0 2px #0009; }
      li.up::before { background: #ffd98a; box-shadow: 0 0 0 2px #0009, 0 0 14px 3px #ffc860; }
      li span { position: absolute; left: 11px; translate: 0 -50%; transition: opacity .25s; }
      li.left span { left: auto; right: 11px; text-align: right; }
      li b, li i { display: block; font-style: normal; }
      li b { font-weight: 600; }
    </style>
    <div class="earth" part="earth" role="group" tabindex="0" aria-label="Globe"><canvas part="canvas"></canvas><ul part="people"></ul></div>`;
  }

  protected override ready() {
    super.ready();
    this.adopt("people");
    const earth = this.root.querySelector<HTMLElement>(".earth")!;
    if (!this.works) {
      earth.classList.add("plain");
      earth.insertAdjacentHTML("afterbegin", `<canvas class="flat" width="360" height="180"></canvas>`);
    }
    earth.addEventListener("pointerdown", (e) => {
      if (!this.#middle || !this.works) return;
      this.#drag = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      this.#goal = null;
      this.#speed = 0;
      earth.setPointerCapture(e.pointerId);
    });
    earth.addEventListener("pointermove", (e) => {
      if (!this.#drag) return;
      const degrees = 115 / (earth.clientWidth * SIZE);
      const turn = -(e.clientX - this.#drag.x) * degrees;
      const passed = Math.max(1, e.timeStamp - this.#drag.at) / 1000;
      this.#middle = { lat: clamp(this.#middle!.lat + (e.clientY - this.#drag.y) * degrees, -85, 85), lon: this.#middle!.lon + turn };
      this.#speed += (clamp(turn / passed, -400, 400) - this.#speed) * 0.35;
      this.#drag = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      this.wake();
    });
    const drop = (e: PointerEvent) => {
      // A finger that stopped before it let go throws nothing.
      if (!this.#drag || e.timeStamp - this.#drag.at > 80 || still()) this.#speed = 0;
      this.#drag = null;
      this.wake();
    };
    earth.addEventListener("pointerup", drop);
    earth.addEventListener("pointercancel", drop);
    earth.addEventListener("pointerenter", (e) => { this.#inside = e.pointerType === "mouse"; });
    earth.addEventListener("pointerleave", () => { this.#inside = false; });
    earth.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[e.key];
      const from = this.#goal ?? this.#middle;
      if (e.key === "Home") this.#goal = this.#home;
      else if (by && from) this.face(from.lat + by[0]!, from.lon + by[1]!);
      else return;
      e.preventDefault();
      this.wake();
    });
  }

  protected draw() {
    this.#written = "";
    this.#spots = this.#people.map((person) => {
      const el = document.createElement("li");
      el.innerHTML = "<span><b></b><i></i></span>";
      el.querySelector("b")!.textContent = person.name;
      return { at: toward(person), el, person };
    });
    this.root.querySelector("ul")!.replaceChildren(...this.#spots.map((s) => s.el));
    if (Number.isNaN(this.#shown) || !this.works) this.#shown = this.moment;
    this.#write();
    if (!this.works) this.#flat();
    this.wake();
  }

  protected step(passed: number, first: boolean) {
    const quiet = still() || this.hasAttribute("calm");
    const middle = (this.#middle ??= this.#home);
    const before = this.#shown;
    if (this.#run) {
      this.#shown = Math.min(this.#run.until, this.#shown + this.#run.pace * passed);
      if (this.#shown === this.#run.until) this.#run = null;
    } else {
      const left = this.moment - this.#shown;
      if (first || still() || Math.abs(left) < 20_000) this.#gliding = false;
      this.#shown = this.#gliding ? this.#shown + left * (1 - Math.exp(-passed * 5)) : this.moment;
    }
    // When time runs it is the Earth that turns, and the light that stays.
    const ran = this.#shown - before;
    if (!first && !still() && Math.abs(ran) > 1000 && Math.abs(ran) < DAY / 2) middle.lon -= (ran / HOUR) * 15;

    if (this.#goal) {
      const part = still() ? 1 : 1 - Math.exp(-passed * 5);
      const up = this.#goal.lat - middle.lat, along = round(this.#goal.lon - middle.lon);
      middle.lat += up * part;
      middle.lon += along * part;
      if (Math.hypot(up, along) < 0.05 || still()) this.#goal = null;
    } else if (!this.#drag) {
      const idle = quiet || this.#inside || this.#run ? 0 : -this.#spin;
      this.#speed = idle + (this.#speed - idle) * Math.exp(-passed * 1.6);
      if (!idle && Math.abs(this.#speed) < 0.1) this.#speed = 0;
      middle.lon += this.#speed * passed;
    }
    // The land fades in only if the globe was seen without it.
    if (!this.#landed) this.#bare++;
    else this.#ready = still() || this.#bare < 2 ? 1 : Math.min(1, this.#ready + passed * 1.6);
    this.#write();
    const moving = this.#gliding || !!this.#run || !!this.#goal || (!!laid && this.#ready < 1)
      || (quiet ? this.#speed !== 0 : Math.abs(this.#speed) > Math.abs(this.#spin) + 0.5);
    return { ...wallClock(this.#shown, "UTC"), moving };
  }

  /** The time where someone is, and if they are likely to be up. */
  #isUp({ lat, lon, timezone }: Person): { up: boolean; time: string } {
    const now = Number.isNaN(this.#shown) ? this.moment : this.#shown;
    if (timezone) {
      try {
        const { minute } = wallClock(now, timezone);
        const hours = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(this.getAttribute("awake") ?? "") ?? ["", "7", "23"];
        const [from, to] = [Number(hours[1]) * 60, Number(hours[2]) * 60];
        return { up: from < to ? minute >= from && minute < to : minute >= from || minute < to, time: clockTime(Math.floor(minute)) };
      } catch { /* An unknown time zone counts as none. */ }
    }
    return { up: dot(toward({ lat, lon }), toward(underSun(now))) > 0, time: "" };
  }

  #write() {
    const now = String(Math.floor(this.#shown / 60_000));
    if (now === this.#written) return;
    this.#written = now;
    for (const { el, person } of this.#spots) {
      const { up, time } = this.#isUp(person);
      el.classList.toggle("up", up);
      el.querySelector("i")!.textContent = time;
      el.setAttribute("aria-label", `${person.name}${time && `, ${time}`}, ${up ? "probably awake" : "probably asleep"}`);
    }
  }

  /** The ground and the clouds are painted before the first picture, one a frame. */
  protected override prepare(gl: GL, p: Program): boolean {
    let skin = skins.get(p);
    if (!skin) skins.set(p, (skin = { ground: null, clouds: null, map: null }));
    if (!skin.ground) skin.ground = bake(gl, p.before[0]!);
    else if (!skin.clouds) skin.clouds = bake(gl, p.before[1]!);
    else return true;
    return false;
  }

  protected override extra(gl: GL, p: Program) {
    const skin = skins.get(p)!;
    if (laid && !skin.map) {
      if ((gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) >= laid.width) skin.map = new Print(gl, laid);
      else lay(2048).then(() => this.wake(), () => {});
    }
    this.#landed = !!skin.map?.advance(gl);
    const axes = face(this.#middle!);
    gl.uniformMatrix3fv(p.at("uFace"), false, axes.flat());
    gl.uniform3fv(p.at("uSun"), toward(underSun(this.#shown)));
    gl.uniform1f(p.at("uSize"), SIZE);
    gl.uniform1f(p.at("uReady"), this.#landed ? this.#ready : 0);
    gl.uniform1f(p.at("uWinter"), -warmth(this.#shown / DAY, 90));
    ([["uGround", skin.ground], ["uClouds", skin.clouds], ["uMap", this.#landed ? skin.map!.texture : null]] as const).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(p.at(name), i);
    });
    gl.activeTexture(gl.TEXTURE0);
    this.#put(axes);
  }

  /** Moves the names along with the ground under them. Where two would meet, the one nearest the middle is kept. */
  #put(axes: [Vec3, Vec3, Vec3]) {
    const half = size(this).width / 2;
    const taken: number[][] = [];
    const seen = this.#spots.map(({ at, el }) => ({ el, x: dot(at, axes[0]), y: dot(at, axes[1]), z: dot(at, axes[2]) })).sort((a, b) => b.z - a.z);
    for (const { el, x, y, z } of seen) {
      const text = el.firstElementChild as HTMLElement;
      const [px, py] = [half + x * half * SIZE, half - y * half * SIZE];
      el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      el.style.opacity = String(clamp(z * 7, 0, 1));
      // Measured again only when the text has changed, as measuring makes the browser lay out the page.
      const key = text.textContent ?? "";
      let known = this.#halves.get(text);
      if (known?.key !== key) this.#halves.set(text, (known = { key, size: [text.offsetWidth + 14, text.offsetHeight] }));
      const [w, h] = known.size;
      const left = px + w > half * 2;
      el.classList.toggle("left", left);
      const box = [left ? px - w : px, py - h / 2, left ? px : px + w, py + h / 2] as const;
      const free = z > 0 && taken.every((t) => box[0] > t[2]! || box[2] < t[0]! || box[1] > t[3]! || box[3] < t[1]!);
      if (free) taken.push([...box]);
      text.style.opacity = free ? "1" : "0";
    }
  }

  /** Without WebGL: the same map laid flat, dark where it is night. */
  #flat() {
    const pen = this.root.querySelector<HTMLCanvasElement>(".flat")!.getContext("2d")!;
    const land = map && flat(map, 720);
    const image = pen.createImageData(360, 180);
    const sun = toward(underSun(this.#shown));
    for (let y = 0; y < 180; y++) for (let x = 0; x < 360; x++) {
      const light = clamp(dot(toward({ lat: 89.5 - y, lon: x - 179.5 }), sun) * 5 + 0.5, 0, 1);
      const colour = land && land[(y * 2 * 720 + x * 2) * 4]! > 127 ? [130, 150, 95] : [36, 72, 120];
      image.data.set([...colour.map((v) => v * (0.28 + 0.72 * light)), 255], (y * 360 + x) * 4);
    }
    pen.putImageData(image, 0, 0);
    const wide = size(this).width / 360;
    for (const { el, person } of this.#spots) el.style.transform = `translate(${(round(person.lon) + 180) * wide}px, ${(90 - person.lat) * wide}px)`;
  }
}

function texture(gl: GL): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/** Draws a whole globe once, laid flat. */
function bake(gl: GL, p: Program): WebGLTexture {
  const t = texture(gl);
  gl.texStorage2D(gl.TEXTURE_2D, 12, gl.RGBA8, 2048, 1024);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, 2048, 1024);
  p.use();
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(frame);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

