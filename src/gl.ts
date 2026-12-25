// The little that is needed to draw with the graphics card, and the sky the components share.
import type { Inks, RGB } from "./element.js";
import { FULL, Pacer, REST } from "./pace.js";

export type GL = WebGL2RenderingContext;
export type Program = {
  use(): void;
  at(name: string): WebGLUniformLocation | null;
  /** If it can be used without holding up the page. The browser prepares it on the side where it can. */
  ready(): boolean;
  /** Programs that paint something once for this one. */
  before: Program[];
};

type Held = { gl: GL; knob: WEBGL_lose_context | null; given: boolean };
const held = new WeakMap<Element, Held>();
const meters = new WeakMap<HTMLCanvasElement, Meter>();
let live = 0;

/** How many pictures on the page have a context of their own. A browser allows about 16, some phones 8. */
export const contexts = () => live;

const most = new WeakMap<GL, number>();
/** How many samples a point can have. It is asked for with the context: later the answer would wait for the programs that are being
 *  built, and the page with it. */
export function samples(gl: GL): number {
  if (!most.has(gl)) most.set(gl, (gl.getParameter(gl.MAX_SAMPLES) as number) || 0);
  return most.get(gl)!;
}

export function context(canvas: HTMLCanvasElement): GL | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  const host = (canvas.getRootNode() as ShadowRoot).host;
  if (gl && !meters.has(canvas)) {
    measure(canvas, gl);
    samples(gl);
    serial ||= !gl.getExtension("KHR_parallel_shader_compile");
    if (host) {
      veil(host, canvas);
      held.set(host, { gl, knob: gl.getExtension("WEBGL_lose_context"), given: false });
      live++;
    }
  }
  return gl;
}

/** The canvas is no longer drawn with a context of its own. */
export function forget(host: Element) {
  if (held.delete(host)) live--;
}

/** What a component taken off the page holds is handed back, so that the next one can have it. */
function give(host: Element) {
  const h = held.get(host);
  if (!h?.knob || h.given || host.isConnected) return;
  h.given = true;
  live--;
  h.knob.loseContext();
}
function take(host: Element) {
  const h = held.get(host);
  if (!h?.given) return;
  h.given = false;
  live++;
  h.knob!.restoreContext();
}

/**
 * Programs still on their way through the graphics card, from every picture on the page. They all
 * share one queue there, so a question from one picture waits behind another's program. Nothing is
 * asked while any of these is still in that queue.
 */
const queued: { gl: GL; fence: WebGLSync }[] = [];
let made = -Infinity;
/** If the graphics card was at work on programs a moment ago. How long a picture took then says nothing about the picture. */
const disturbed = () => {
  if (queued.length) made = performance.now();
  return serial && performance.now() - made < 400;
};

function clear(): boolean {
  for (let i = queued.length - 1; i >= 0; i--) {
    const { gl, fence } = queued[i]!;
    if (!gl.isContextLost() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    if (!gl.isContextLost()) gl.deleteSync(fence);
    queued.splice(i, 1);
  }
  return true;
}

// ---- Taking turns ----
//
// Firefox prepares programs one at a time, on the one thread that also shows every WebGL canvas. A
// canvas that is drawn, or shown for the first time, while a program is on its way holds up the whole
// page until that program is done, and so does asking for a new context. With no canvas touched the
// same work costs the page nothing. So there the pictures hold still from just before a program is
// prepared until it is done, and the components are made one at a time.

/** If this browser prepares programs one at a time. Known once there has been a context. */
let serial = false;
/** The canvas of a component that is not shown yet, and if there is something on it. */
const veiled = new WeakMap<Element, { canvas: HTMLCanvasElement; done: boolean }>();
const turns = new Map<Element, () => void>();
/** Pictures on screen that move, and if they are in a hurry. */
const movers = new Map<Element, boolean>();
let painted = -Infinity, hushed = -Infinity, granted = 0, rested = 0, pumping = 0;

/** If programs are prepared one at a time here, so that each one made is a wait. */
export const oneAtATime = () => serial;
/** If a program is being prepared. */
export const preparing = () => serial && !clear();
/** If nothing may be drawn now, as a program is being prepared or is about to be. */
export const holding = () => serial && (performance.now() < hushed || !clear());
/** Which scenes may be asked for. Nothing is while a program is being prepared, but a frame that is on its way by then goes on with those
 *  it has: the first asking for a new scene in the middle of a frame starts one, and all that came after it in that frame was
 *  once left out, so the picture stood without it until the new program was done. */
export class Asked {
  #had = new Set<string>();
  /** If a frame is on its way. */
  drawing = false;
  may(scene: string, held: boolean): boolean { return !held || (this.drawing && this.#had.has(scene)); }
  /** Notes if the scene can be drawn with. */
  was(scene: string, ready: boolean): boolean {
    if (ready) this.#had.add(scene); else this.#had.delete(scene);
    return ready;
  }
}
/** Call after drawing outside of a Loop. */
export const drew = () => { painted = performance.now(); };
/** If making something new now would be seen as a pause in a picture that moves. */
export const disturbs = () => serial && movers.size > 0;

/** Calls `then` in the frame after the one where all that has been drawn so far is there. */
export function onceDrawn(gl: GL, then: () => void) {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), start = performance.now();
  gl.flush();
  const look = () => {
    if (sync && !gl.isContextLost() && performance.now() - start < 5000 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return void requestAnimationFrame(look);
    gl.deleteSync(sync);
    requestAnimationFrame(then);
  };
  requestAnimationFrame(look);
}

/** Asks every picture to hold still. True when the last one drawn has had time to get to the screen. */
export function hush(): boolean {
  if (!serial) return true;
  const now = performance.now();
  hushed = now + 60;
  return now - painted > 45;
}

/** Runs what makes a context or programs for a component, at once where that holds up nothing, or
 *  else when it is its turn. What is on screen goes first. The rest waits while something on screen
 *  is in a hurry, such as the year as it opens, though not for ever. */
export function turn(host: Element, make: () => void) {
  if (!serial) return make();
  if (!turns.size) granted = performance.now();
  turns.set(host, make);
  pumping ||= requestAnimationFrame(pump);
}
/** Nobody gets a turn while something fills the screen and moves, as each turn would be a pause in it. Returns what
 *  ends that. */
export function alone(): () => void {
  let over = false;
  shows++;
  return () => {
    if (!over) shows--;
    over = true;
  };
}
let shows = 0;
/** If something fills the screen now and making a program would be a pause in it. */
export const occupied = () => serial && shows > 0;
/** The component is off the page and no longer waits for its turn. */
export const leave = (host: Element) => { turns.delete(host); };

function pump() {
  pumping = turns.size ? requestAnimationFrame(pump) : 0;
  if (!pumping) return;
  if (preparing() || shows) {
    rested = 0;
    return;
  }
  // Some frames in between, for what has just been made to be drawn.
  if (++rested < 4) return;
  const away = (el: Element) => { const { top, bottom } = el.getBoundingClientRect(); return Math.max(0, top - innerHeight, -bottom); };
  const [[next, far]] = [...turns.keys()].map((el) => [el, away(el)] as const).sort((a, b) => a[1] - b[1]) as [[Element, number]];
  if (far && [...movers.values()].some(Boolean) && performance.now() - granted < 15_000) return;
  if (!hush()) return;
  const make = turns.get(next)!;
  turns.delete(next);
  rested = 0;
  granted = performance.now();
  make();
}

/** Keeps a new canvas out of sight until it has been drawn while it is on screen. */
export function veil(host: Element, canvas: HTMLCanvasElement) {
  if (!serial) return;
  canvas.style.visibility = "hidden";
  veiled.set(host, { canvas, done: false });
}
function unveil(host: Element) {
  const v = veiled.get(host);
  if (!v?.done) return;
  veiled.delete(host);
  v.canvas.style.visibility = "";
}

// Firefox waits for the graphics card when a canvas has been flushed often, so many programs share one.
const toFlush = new Set<GL>();
function flushSoon(gl: GL) {
  if (!toFlush.size) queueMicrotask(() => {
    for (const g of toFlush) g.flush();
    toFlush.clear();
  });
  toFlush.add(gl);
}

/**
 * On Windows the browser hands shaders to Direct3D, whose compiler writes out every loop with a fixed
 * count once for each turn, and every function once for each place it is called. For the larger
 * scenes that took one to two seconds per program. Firefox prepares programs one at a time and not on
 * the side, so the whole page waited. A count the compiler cannot know, here a uniform that is never
 * set and so is 0, keeps each loop a loop. Only loops of the plain form `for (int i = A; i < B;` are
 * changed; the pictures are the same.
 */
export function looped(source: string): string {
  let changed = false;
  const out = source.replace(/for\s*\(\s*int\s+(\w+)\s*=\s*(-?\d+)\s*;\s*\1\s*<\s*(-?\d+)\s*;/g, (_, v: string, from: string, to: string) => {
    changed = true;
    return `for (int ${v} = ${from}; ${v} < ${to} + uLoopZero;`;
  });
  // highp in both stages: a uniform the vertex and fragment shader share must agree on precision.
  return changed ? `uniform highp int uLoopZero;\n${out}` : source;
}

/**
 * Direct3D's compiler takes a fifth to a half less time when it is told to keep to the rules for numbers that are not
 * numbers, as it then leaves out its slowest rearranging. The browser tells it so for a shader that asks if a value is one.
 * This asks that of a uniform that is never set, and is 0. The picture is the same but for how the last decimals are rounded. The
 * graphics card then takes 10 to 30 % longer to draw with the program, so it is only for those that are slow to build.
 */
export function strict(source: string): string {
  let found = false;
  const out = source.replace(/\bvoid\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (main) => {
    found = true;
    return `${main} if (isnan(uNever)) return;`;
  });
  return found ? `uniform highp float uNever;\n${out}` : source;
}

// The texture unit of the noise grid, above those the pictures use for their own. One program reads at most 16 textures,
// but there are at least 32 units to keep them on.
const HASH_UNIT = 31;
const SIDE = 256;
let grid: Uint8Array | undefined;
const grids = new WeakSet<GL>();

/** The same numbers as `hash` in the shaders gives, as near as the graphics card works them out. */
function corners(): Uint8Array {
  if (grid) return grid;
  const f = Math.fround, fract = (x: number) => f(x - Math.floor(x));
  const hash = (x: number, y: number) => {
    let a = fract(f(x * f(123.34))), b = fract(f(y * f(456.21)));
    const d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32))));
    a = f(a + d);
    b = f(b + d);
    return fract(f(a * b));
  };
  const one = new Float32Array(SIDE * SIDE);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) one[y * SIDE + x] = hash(x, y);
  grid = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const x1 = (x + 1) % SIDE, y1 = ((y + 1) % SIDE) * SIDE;
    for (const v of [one[y * SIDE + x]!, one[y * SIDE + x1]!, one[y1 + x]!, one[y1 + x1]!]) grid[i++] = Math.round(v * 255);
  }
  return grid;
}
/** Puts the noise grid where the programs of this context look for it. It stays there. */
function lay(gl: GL) {
  if (grids.has(gl)) return;
  grids.add(gl);
  gl.canvas.addEventListener("webglcontextlost", () => grids.delete(gl), { once: true });
  gl.activeTexture(gl.TEXTURE0 + HASH_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SIDE, SIDE, 0, gl.RGBA, gl.UNSIGNED_BYTE, corners());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
}

/** If the wait for a program is worth shortening at the price of drawing a little slower: only where the page waits for each one, and only Windows
 *  has the compiler that `strict` helps. */
const hurries = () => serial && /Windows/.test(globalThis.navigator?.userAgent ?? "");

/** `hurried`: it is to be ready soon rather than drawn with as fast as can be, where that makes a difference. */
export function program(gl: GL, vertex: string, fragment: string, hurried = false): Program {
  // A lost context makes nothing. The picture is built again when it comes back.
  if (gl.isContextLost()) return { use() {}, at: () => null, ready: () => true, before: [] };
  const hashed = fragment.includes("uHash") || vertex.includes("uHash");
  if (hashed) lay(gl);
  const p = gl.createProgram()!;
  // Nothing is asked about a shader here. Each question waits until the graphics card has done all
  // it was given, and that would undo preparing the programs on the side, for every picture on the page.
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([kind, source]) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n${looped(hurried && hurries() && kind === gl.FRAGMENT_SHADER ? strict(source) : source)}`);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    return shader;
  });
  gl.linkProgram(p);
  const side = gl.getExtension("KHR_parallel_shader_compile");
  // Any question about the program waits until the graphics card has got to it, and the card may be
  // busy preparing this one or another for a long while. Whether it has passed this fence can be
  // known without waiting, so the program is asked about only once it has.
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (fence) queued.push({ gl, fence });
  // Firefox on Windows hears of a fence behind a program a whole second late, however small the program is, unless a query comes
  // after it. Nobody reads this one.
  const nudge = gl.createQuery();
  if (nudge) {
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, nudge);
    gl.endQuery(gl.ANY_SAMPLES_PASSED);
    gl.deleteQuery(nudge);
  }
  made = performance.now();
  flushSoon(gl);
  let checked = false;
  const check = () => {
    if (checked || gl.isContextLost()) return;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const broken = shaders.find((s) => !gl.getShaderParameter(s, gl.COMPILE_STATUS));
      throw new Error(`solvarv: ${broken ? gl.getShaderInfoLog(broken) : gl.getProgramInfoLog(p)}`);
    }
    checked = true;
  };
  const places = new Map<string, WebGLUniformLocation | null>();
  // Each question to the graphics card waits for all it was asked to do before, so it is asked seldom.
  let asked = -Infinity;
  let placed = false;
  return {
    before: [],
    use() {
      check();
      gl.useProgram(p);
      if (hashed && !placed) {
        placed = true;
        gl.uniform1i(this.at("uHash"), HASH_UNIT);
      }
    },
    ready() {
      if (checked) return true;
      if (!clear()) return false;
      if (side && !gl.isContextLost()) {
        const now = performance.now();
        if (now - asked < 60) return false;
        asked = now;
        if (!gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)) return false;
      }
      check();
      // Where every value goes, all at once, rather than one question at a time while drawing.
      if (checked) {
        const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
        for (let i = 0; i < count; i++) {
          const name = gl.getActiveUniform(p, i)?.name.replace(/\[0\]$/, "");
          if (name && !places.has(name)) places.set(name, gl.getUniformLocation(p, name));
        }
      }
      return true;
    },
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name));
      return places.get(name)!;
    },
  };
}

/** One triangle that covers everything. vAt is the place in the picture, 0 to 1 across and up. uFrame is which part of the picture it covers:
 *  its lower left corner, and its width and height less 1, so where nothing is said it is all of it. */
export const COVER = `uniform vec4 uFrame; out vec2 vAt;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vAt = p + (uFrame.xy + p * uFrame.zw); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export const INKS = `uniform vec3 uNight, uDusk, uDay, uInk, uSurface; uniform float uDark;`;

export function setInks(gl: GL, p: Program, inks: Inks) {
  const put = (name: string, c: RGB) => gl.uniform3f(p.at(name), c[0] / 255, c[1] / 255, c[2] / 255);
  put("uNight", inks.night);
  put("uDusk", inks.dusk);
  put("uDay", inks.day);
  put("uInk", inks.ink);
  put("uSurface", inks.surface);
  gl.uniform1f(p.at("uDark"), isDark(inks) ? 1 : 0);
}
export const isDark = (inks: Inks) => inks.surface[0] + inks.surface[1] * 2 + inks.surface[2] < 510;

/**
 * Smooth noise reads its four corners from a small texture in one go. Worked out in the shader, each
 * `noise` was written out in full wherever it is used, and that made the programs slow to prepare.
 * The pattern comes around again every 256 steps.
 */
export const NOISE = `
uniform sampler2D uHash;  // for each corner of a 256 by 256 grid: its value and those to the right, above and both
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  vec4 h = texelFetch(uHash, ivec2(i) & 255, 0);
  vec2 m = mix(h.xz, h.yw, f.x);
  return mix(m.x, m.y, f.y);
}
// A slow clock for what drifts through the noise. It goes once round the noise's 256 squares in
// 128 000 s, so k whole steps of 0.002 a second end where they began and nothing jumps as it starts over.
uniform float uDrift;
float slowly(float k) { return mod(uDrift * k, 256.0); }
// The same for what goes faster: once round in 25 600 s, so in whole steps of 0.01 a second.
uniform float uPace;
float steadily(float k) { return mod(uPace * k, 256.0); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;

/** For a picture with uTime, after that is declared. */
export const SWING = `// What swings to and fro keeps its own pace, w, rounded to whole swings an hour. That is when uTime
// starts over, so the swing goes on unbroken. The pace changes by less than 0.001 radians a second.
float inTime(float w) { return uTime * floor(w * 572.9578 + 0.5) / 572.9578; }`;

/** The sky with the sun at a height: the colour straight up and the colour at the horizon. */
export const SKY = `
vec3 zenith(float a) {
  vec3 c = mix(uNight * 0.035 + vec3(0.004, 0.006, 0.02), uNight * 0.10, smoothstep(-20.0, -10.0, a));
  c = mix(c, mix(uNight, uDusk, 0.10) * 0.42, smoothstep(-15.0, -1.0, a));
  c = mix(c, uNight * 0.72 + vec3(0.02, 0.06, 0.04), smoothstep(-1.0, 9.0, a));
  return mix(c, mix(uNight, vec3(0.36, 0.72, 1.0), 0.6) * 0.86, smoothstep(8.0, 40.0, a));
}
vec3 rim(float a) {
  vec3 c = mix(uNight * 0.12, uNight * 0.34, smoothstep(-18.0, -9.0, a));
  c = mix(c, mix(uNight, uDusk, 0.62) * 0.92, smoothstep(-13.0, -4.0, a));
  c = mix(c, uDusk * vec3(1.12, 0.98, 0.86), smoothstep(-5.0, 0.0, a));
  c = mix(c, mix(uDusk, uDay, 0.75) * 1.04, smoothstep(0.0, 8.0, a));
  return mix(c, mix(uDay, vec3(0.86, 0.95, 1.0), 0.62), smoothstep(8.0, 34.0, a));
}`;

/** What every picture of one day is given: where the sun is at a minute, and that date's moon and season. */
export const SUN = `
uniform float uMoon;   // the moon's age: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
uniform float uWarm;   // the season: -1 in the coldest weeks, 1 in the warmest, near 0 at the equator
uniform float uSeed;   // a whole number that is different for each date
uniform vec2 uLat, uDec; uniform float uNoon;
const float TAU = 6.2831853;
float sunAt(float minute) {
  return degrees(asin(clamp(uLat.x * uDec.x + uLat.y * uDec.y * cos((minute - uNoon) / 1440.0 * TAU), -1.0, 1.0)));
}
float stars(vec2 p, float size, float time) {
  vec2 g = p * size, i = floor(g), f = fract(g) - 0.5;
  float h = hash(i);
  vec2 off = (vec2(hash(i + 3.1), hash(i + 7.7)) - 0.5) * 0.7;
  float d = length(f - off);
  float on = step(0.86, h);
  return on * (1.0 - smoothstep(0.02, 0.085 + 0.06 * (h - 0.86) * 7.0, d)) * (0.55 + 0.45 * sin(time * (0.6 + 2.0 * hash(i + 1.3)) + h * 90.0));
}`;

// The frame being drawn: when it began and how long it was meant to take.
const frame = { now: 0, goal: FULL };

/** Runs a drawing every frame while it is on screen, and only as long as the drawing asks for more.
 *  A drawing that answers "slow" has nothing in a hurry and gets about 30 frames a second, until
 *  something calls `wake`. One that answers "unseen" is called as seldom, and has not touched its canvas. While the graphics are lost it waits, or draws `anyway`. */
export class Loop {
  #frame = 0;
  #seen = false;
  #asked = false;
  #slow = false;
  #last = 0;
  #anyway: boolean;
  #target: Element;
  #watch: IntersectionObserver;
  #draw: (now: number) => boolean | "slow" | "unseen";

  constructor(target: Element, draw: (now: number) => boolean | "slow" | "unseen", anyway = false) {
    this.#anyway = anyway;
    this.#draw = draw;
    this.#target = target;
    this.#watch = new IntersectionObserver((entries) => {
      this.#seen = entries.at(-1)!.isIntersecting;
      if (!this.#seen) movers.delete(target);
      if (this.#seen && (this.#asked || veiled.get(target)?.done)) this.#next();
    });
    this.#watch.observe(target);
    setTimeout(take, 30, target);
  }
  get seen() { return this.#seen; }

  wake() {
    this.#slow = false;
    this.#next();
  }
  #next() {
    this.#asked = true;
    if (this.#frame || !this.#seen) return;
    this.#frame = requestAnimationFrame((now) => {
      this.#frame = 0;
      if (holding()) return this.#next();
      if (!this.#anyway && held.get(this.#target)?.gl.isContextLost()) return this.#next();
      // A little early is on time, or a screen that is out of step would wait a whole frame more.
      if (this.#slow && now - this.#last < REST - 4) return this.#next();
      this.#asked = false;
      this.#last = now;
      Object.assign(frame, { now, goal: this.#slow ? REST : FULL });
      const more = this.#draw(now);
      if (more !== "unseen") {
        drew();
        unveil(this.#target);
      }
      this.#slow = more === "slow" || more === "unseen";
      if (more && this.#seen) movers.set(this.#target, !this.#slow);
      else movers.delete(this.#target);
      if (more) this.#next();
    });
  }
  end() {
    this.#watch.disconnect();
    movers.delete(this.#target);
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#seen = false;
    setTimeout(give, 2000, this.#target);
  }
}

/** Times the graphics card on what is drawn to one canvas. */
class Meter {
  readonly pacer = new Pacer();
  #gl: GL;
  #last = 0;
  #turn = 0;
  #busy = false;

  constructor(gl: GL) { this.#gl = gl; }
  get lost() { return this.#gl.isContextLost(); }

  /** Call before drawing. Every third frame is timed, or every one when they are slow, from the end of this task until it is painted. */
  begin() {
    if (frame.now === this.#last) return;
    const gap = frame.now - this.#last;
    this.#last = frame.now;
    if (disturbed()) return;
    this.pacer.frame(gap, frame.goal);
    if (this.#busy || (this.#turn++ % 3 && gap < 50)) return;
    this.#busy = true;
    queueMicrotask(() => {
      const gl = this.#gl;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const start = performance.now();
      // Counts up to the last look that found it unfinished: a page too busy to look is not a slow picture.
      let worked = 0;
      const look = () => {
        const took = performance.now() - start;
        if (sync && !gl.isContextLost() && took < 1000 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          worked = took;
          setTimeout(look, 1);
          return;
        }
        gl.deleteSync(sync);
        this.#busy = false;
        if (!disturbed()) this.pacer.worked(worked);
      };
      setTimeout(look, 1);
    });
  }
}

/** Lets `fit` lower a canvas's sharpness by how long `gl` takes to paint it. */
export function measure(canvas: HTMLCanvasElement, gl: GL) { meters.set(canvas, new Meter(gl)); }

const MOST_PIXELS = 9e6; // a whole 4K screen

// The size of a box as the browser last laid it out. Asking the box itself each frame makes the
// browser lay out the page again whenever something on it has changed since the last frame.
type Box = { width: number; height: number };
const boxes = new WeakMap<Element, Box>();
let watcher: ResizeObserver | undefined;
/** The CSS size of an element, without making the browser lay out the page. */
export function size(el: Element): Box {
  let box = boxes.get(el);
  if (!box) {
    box = { width: el.clientWidth, height: el.clientHeight };
    boxes.set(el, box);
    watcher ??= new ResizeObserver((entries) => {
      for (const e of entries) {
        const b = boxes.get(e.target);
        const s = e.contentBoxSize?.[0];
        if (!b) continue;
        b.width = s ? s.inlineSize : e.contentRect.width;
        b.height = s ? s.blockSize : e.contentRect.height;
      }
    });
    watcher.observe(el);
  }
  return box;
}

// The size each canvas asked for last, and the canvases that are not yet the size they should be.
const asked = new WeakMap<HTMLCanvasElement, string>();
const unsettled = new WeakSet<HTMLCanvasElement>();
const near = (has: number, wants: number) => has > 1 && has >= wants * 0.85 && has <= wants * 1.18;

/** Sizes a canvas to its box in device pixels, or fewer when the device cannot keep up.
 *  Call it once a frame, before drawing. Returns canvas pixels for each CSS pixel.
 *  A new size takes the browser a while to make, so while the box keeps changing size, as it does
 *  in a transition, the canvas keeps the size it has unless that is far off. The picture is
 *  stretched a little meanwhile, and made at the new size when the box has come to rest. */
export function fit(canvas: HTMLCanvasElement, most = 2): number {
  const v = veiled.get((canvas.getRootNode() as ShadowRoot).host);
  if (v?.canvas === canvas) v.done = true;
  const { width: clientWidth, height: clientHeight } = size(canvas);
  const meter = meters.get(canvas);
  if (meter && !meter.lost) meter.begin();
  const scale = Math.min(most, devicePixelRatio || 1, Math.sqrt(MOST_PIXELS / Math.max(1, clientWidth * clientHeight))) * (meter?.pacer.share ?? 1);
  const w = Math.max(1, Math.round(clientWidth * scale));
  const h = Math.max(1, Math.round(clientHeight * scale));
  const wants = `${w}x${h}`;
  const moving = asked.get(canvas) !== wants;
  asked.set(canvas, wants);
  unsettled.delete(canvas);
  if (canvas.width === w && canvas.height === h) return scale;
  if (moving && near(canvas.width, w) && near(canvas.height, h)) {
    unsettled.add(canvas);
    return canvas.width / Math.max(1, clientWidth);
  }
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return scale;
}

/** If the canvas has the size it should have. When not, it needs another frame once its box is still. */
export const settled = (canvas: HTMLCanvasElement) => !unsettled.has(canvas);
