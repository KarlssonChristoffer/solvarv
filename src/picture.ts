import { SolvarvElement, still } from "./element.js";
import { Asked, COVER, Loop, context, contexts, drew, fit, forget, holding, occupied, leave, measure, program, setInks, settled, size, turn, veil, type GL, type Program } from "./gl.js";
import { placed, tiles, within, type Frame, type Tile } from "./frame.js";
import { DAY, moonAge, solarDay, warmth } from "./sun.js";

const OWN = 6;
type Brush = { gl: GL; program: Program };

// The first pictures on a page draw straight to the screen. The rest share one context and copy
// from it, as a browser takes back the oldest when there are too many.
let shared: { gl: GL; programs: Map<string, Program> } | null = null;
let tried = -Infinity;
// A picture that one scene is drawn to each frame, for another to read.
const UNDER_UNIT = 3;
type Sheet = { frame: WebGLFramebuffer; texture: WebGLTexture; blank: WebGLTexture; w: number; h: number; fine: boolean };
// Each picture has its own, also where pictures share a context, so that one of another size does
// not make them again each frame.
const sheets = new WeakMap<object, { gl: GL; all: Sheet[] }>();
/** The sheet a picture has for the scene at a place in the row. Its texture unit is left as the one in use. */
function sheetOf(owner: object, gl: GL, i: number, mips: boolean, unit = UNDER_UNIT + i): Sheet {
  let had = sheets.get(owner);
  if (!had || had.gl !== gl) {
    if (had) release(owner);
    sheets.set(owner, (had = { gl, all: [] }));
    const mine = had;
    gl.canvas.addEventListener("webglcontextlost", () => { if (sheets.get(owner) === mine) sheets.delete(owner); }, { once: true });
  }
  const all = had.all;
  gl.activeTexture(gl.TEXTURE0 + unit);
  if (all[i]) return all[i]!;
  const make = (black: boolean) => {
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (black) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const small = mips && !black ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR;
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, small], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    return texture;
  };
  // Finer than the screen shows where the graphics card can, so nothing is lost on the way to it.
  const fine = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
  return (all[i] = { frame: gl.createFramebuffer()!, texture: make(false), blank: make(true), w: 0, h: 0, fine });
}
/** Gives back what a picture's sheets hold on the graphics card. They are made again when needed. */
function release(owner: object) {
  const had = sheets.get(owner);
  sheets.delete(owner);
  if (!had || had.gl.isContextLost()) return;
  for (const sheet of had.all) {
    had.gl.deleteTexture(sheet.texture);
    had.gl.deleteTexture(sheet.blank);
    had.gl.deleteFramebuffer(sheet.frame);
  }
}
/** Makes a sheet as large as the picture and draws to it from here on. Its texture is the one bound. */
function drawTo(gl: GL, sheet: Sheet, w: number, h: number) {
  gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
  if (sheet.w === w && sheet.h === h) return;
  [sheet.w, sheet.h] = [w, h];
  for (let tries = 0; tries < 2; tries++) {
    if (sheet.fine) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.texture, 0);
    if (!sheet.fine || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return;
    sheet.fine = false;
  }
}
function prepare(gl: GL, scene: string, before: string[]): Program {
  const p = program(gl, COVER, scene);
  p.before = before.map((s) => program(gl, COVER, s));
  return p;
}
function borrow(scene: string, before: string[]): Brush | null {
  if (!shared || shared.gl.isContextLost()) {
    if (performance.now() - tried < 1000) return null;
    tried = performance.now();
    const gl = context(document.createElement("canvas"));
    shared = gl && { gl, programs: new Map() };
    if (!shared) return null;
  }
  const { gl, programs } = shared;
  if (!programs.has(scene)) programs.set(scene, prepare(gl, scene, before));
  return { gl, program: programs.get(scene)! };
}

/** A component that is one picture of the sky at one minute of one day.
 *
 * @attr {boolean} calm - Stands still until it is touched.
 * @csspart canvas - The WebGL picture.
 */
export abstract class SolvarvPicture extends SolvarvElement {
  static override observedAttributes = [...SolvarvElement.observedAttributes, "calm"];

  #canvas!: HTMLCanvasElement;
  #own: { gl: GL; programs: Map<string, Program> } | null = null;
  #pen: CanvasRenderingContext2D | null = null; // when it draws with the shared context
  #penGl: GL | null = null;
  #works = false;
  #loop?: Loop;
  #now = 0;
  #lost = 0;
  #prepared: Program | null = null; // the program that `prepare` has finished for
  #opened = false;
  readonly #asked = new Asked();
  #warming = 0;
  #make: (() => void) | null = null; // what makes its graphics, until it has had its turn

  protected abstract readonly scene: string;
  protected abstract readonly sharpest: number;
  /** Scenes that are painted once, for this one to use. */
  protected readonly paints: string[] = [];
  /** If it moves by itself, such as clouds and water. */
  protected readonly lively: boolean = true;
  /** Sees to what moves. Returns the day and minute to show, and if it is on its way somewhere. */
  protected abstract step(passed: number, first: boolean): { day: number; minute: number; moving: boolean };
  /** The part of the picture that is seen when one has zoomed in, or null for all of it. */
  protected framed(): Frame | null { return null; }
  /** Values only this picture has. */
  protected extra(_gl: GL, _p: Program) {}
  /** Paints what the picture needs before it can be drawn, a little at a time. True when it is done.
   *  It is called once a frame from when the component is on the page, also while it is out of sight. */
  protected prepare(_gl: GL, _p: Program): boolean { return true; }
  /** Scenes that are drawn first each frame, in this order and as large as the picture. The picture's
   *  own scene and the later ones read each under the name `as`. Without a scene, what they read is
   *  black. One that is needed is waited for, and one with `mips` can be read blurred. One that is
   *  `idle` is not drawn this frame and reads black, but its program is kept ready. `glass` is for what the water mirrors.
   *  What stands in front in the same picture can be drawn by programs of their own, `more`, so that none takes long to build: light and cover, each laid over
   *  what is there. */
  protected under(): { as: string; scene: string | null; more?: string[]; need?: boolean; mips?: boolean; idle?: boolean; glass?: boolean }[] { return []; }
  /** Scenes that are drawn last, in this order. Each reads the picture so far under the name `as`, and with `mips`
   *  it can read it blurred. The first picture waits for one that is needed, and one that is `idle` is only kept ready. All but the last one drawn are told with `uOver` to leave the finishing to those after. */
  protected over(): { as: string; scene: string; need?: boolean; mips?: boolean; idle?: boolean }[] { return []; }

  protected get works() { return this.#works; }
  /** True while the picture is where it can be seen, false while it gets ready out of sight. */
  protected get onShow(): boolean { return !!this.#loop?.seen; }
  protected wake() { this.#loop?.wake(); }

  protected override ready() {
    this.#canvas = this.root.querySelector("canvas")!;
    // Where it has to wait for its turn, another picture has been made before, so this one will work too.
    this.#works = true;
    this.#ask(() => {
      this.#works = false;
      try {
        if (contexts() >= OWN) this.#share();
        else this.#build();
      } catch (error) {
        console.warn(error);
      }
      this.#canvas.hidden = !this.#works;
    });
  }
  #ask(make: () => void) {
    this.#make = () => {
      this.#make = null;
      make();
    };
    turn(this, this.#make);
  }

  #build() {
    const canvas = this.#canvas;
    const build = () => {
      const gl = context(canvas);
      this.#own = gl && { gl, programs: new Map([[this.scene, prepare(gl, this.scene, this.paints)]]) };
    };
    build();
    this.#works = !!this.#own;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.wake();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      if (this.#pen) return;
      this.#own = null;
      this.#ask(() => {
        build();
        this.wake();
      });
    });
  }
  #share() {
    // A canvas that has been used for WebGL cannot draw flat. Start over with a new one.
    const fresh = this.#canvas.cloneNode() as HTMLCanvasElement;
    this.#canvas.replaceWith(fresh);
    this.#canvas = fresh;
    this.#own = null;
    // One that has worked keeps trying until the graphics are back.
    this.#works ||= !!borrow(this.scene, this.paints);
    fresh.style.visibility = "";
    if (this.#works) {
      this.#pen = fresh.getContext("2d");
      veil(this, fresh);
    }
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#now = this.#lost = 0;
    if (this.#make) turn(this, this.#make);
    this.#loop = new Loop(this, (now) => this.#frame(now), true);
    this.#warm();
  }
  override disconnectedCallback() {
    this.#loop?.end();
    leave(this);
    cancelAnimationFrame(this.#warming);
    this.#warming = 0;
    release(this);
    super.disconnectedCallback();
  }

  /** Gets ready while the component is still out of sight, so that it is there when it is scrolled to. */
  #warm = () => {
    this.#warming = 0;
    if (!this.isConnected || !this.#works) return;
    const brush = this.#brush();
    if (!this.#make && !holding() && brush && !brush.gl.isContextLost() && this.#ready() && this.#prepare(brush) && this.#finished() && this.#under().every((layer) => !layer.need || layer.program)) {
      // The first picture with a program costs the graphics card the most. Out of sight it costs no frame that is seen.
      if (this.inks && !this.#loop?.seen) {
        this.#frame(performance.now());
        drew();
      }
      return this.wake();
    }
    this.#warming = requestAnimationFrame(this.#warm);
  };
  /** True when all that is needed over the picture is ready. */
  #finished() { return this.over().every((one) => !one.need || this.has(one.scene, true)); }
  #prepare({ gl, program }: Brush): boolean {
    if (this.#prepared === program) return true;
    if (!this.prepare(gl, program)) return false;
    this.#prepared = program;
    return true;
  }

  /** The context and the program for a scene, its own or the shared one. A scene that has no program yet gets one. */
  #brush(scene = this.scene, bare = false): Brush | null {
    const paints = bare ? [] : this.paints;
    if (this.#pen) return borrow(scene, paints);
    const own = this.#own;
    if (!own) return null;
    if (!own.programs.has(scene)) own.programs.set(scene, prepare(own.gl, scene, paints));
    return { gl: own.gl, program: own.programs.get(scene)! };
  }
  /** If another scene than the one in use can be drawn with. The first asking starts its preparing,
   *  on the side, and the picture goes on with the scene it has. */
  protected has(scene: string, bare = false): boolean {
    if (this.#make || !this.#asked.may(scene, holding()) || (occupied() && !this.#own?.programs.has(scene))) return false;
    try {
      const p = this.#brush(scene, bare)?.program;
      return this.#asked.was(scene, !!p && [p, ...p.before].every((one) => one.ready()));
    } catch (error) {
      console.warn(error);
      return this.#asked.was(scene, false);
    }
  }

  /** The scenes under the picture, each with its program once that can be drawn with. */
  #under() {
    // What rests and is not needed yet is not asked for until the first picture is up, which it would hold up.
    const later = (layer: { need?: boolean }) => !this.#opened && !layer.need;
    return this.under().map((layer) => {
      // All of them are asked for, also when the first is not there yet, and none is drawn without the others.
      const parts = layer.scene && !later(layer) ? [layer.scene, ...(layer.more ?? [])].map((one) => (this.has(one, true) ? this.#brush(one, true)!.program : null)) : [];
      const [program = null, ...rest] = parts.every((one) => one) ? (parts as Program[]) : [];
      return { ...layer, program, rest };
    });
  }

  /** While its programs are being prepared there is nothing to show, but the page can be used. */
  #ready(): boolean {
    const p = this.#brush()?.program;
    if (!p) return true;
    try {
      return [p, ...p.before].every((one) => one.ready());
    } catch (error) {
      console.warn(error);
      this.#own = this.#pen = null;
      this.#works = false;
      this.#canvas.hidden = true;
      return true;
    }
  }

  #frame(now: number): boolean | "slow" {
    this.#asked.drawing = true;
    try { return this.#show(now); } finally { this.#asked.drawing = false; }
  }
  #show(now: number): boolean | "slow" {
    const host = size(this);
    if (!this.inks || !host.width || !host.height) return false;
    if (this.#make || !this.#ready()) return "slow";
    const first = !this.#now;
    const passed = first ? 0 : Math.min(0.1, (now - this.#now) / 1000);
    this.#now = now;
    const { day, minute, moving } = this.step(passed, first);
    const quiet = still() || this.hasAttribute("calm");
    const more = moving || (!quiet && this.lively && "slow");
    const canvas = this.#canvas;
    const pen = this.#pen;
    const brush = this.#brush();
    if (!brush) return this.#works ? "slow" : moving;
    const { gl, program: p } = brush;
    if (gl.isContextLost()) {
      // It mostly comes back at once. When it does not, another picture needed it more.
      this.#lost ||= now;
      if (now - this.#lost > 1500) {
        forget(this);
        this.#share();
      }
      return "slow";
    }
    this.#lost = 0;
    if (!this.#prepare(brush)) return true;
    // Only the first picture waits for what is laid over it. Later on it comes when it is ready. It is asked for before
    // the scenes under the picture, or it would come after those that the picture does not wait for.
    const waits = !this.#opened && !this.#finished();
    const layers = this.#under();
    if (waits || layers.some((layer) => layer.need && !layer.program)) return "slow";
    this.#opened = true;
    if (pen && this.#penGl !== gl) measure(canvas, (this.#penGl = gl));
    const scale = fit(canvas, this.sharpest);
    const { width: w, height: h } = canvas;
    if (pen) {
      const own = gl.canvas as HTMLCanvasElement;
      if (own.width < w) own.width = w;
      if (own.height < h) own.height = h;
    }
    const { declination, noon } = solarDay(day, this.place);
    const lat = (this.lat * Math.PI) / 180;
    gl.viewport(0, 0, w, h);
    const whole = Math.round(day);
    const box = size(canvas);
    // Zoomed in, the pictures under this one have more on them than what is seen, for what is read from outside it.
    const frame = this.framed(), plan = frame && tiles(w, h, frame), sheetW = plan ? plan.w : w, sheetH = plan ? plan.h : h;
    // A CSS pixel, or a canvas pixel when those are larger.
    const dot = 1 / Math.max(1, box.height * Math.min(1, scale));
    /** Tells the program in use which tile it draws, and draws it. Without one that is all of the picture. */
    const paint = (p: Program, tile: Tile | null) => {
      const all = [0, 0, 1, 1] as const, sheet = { w: sheetW, h: sheetH }, put = (name: string, v: readonly number[]) => gl.uniform4f(p.at(name), v[0]!, v[1]!, v[2]!, v[3]!);
      const whole = plan?.whole ?? null, glass = plan && (tile === plan.seen || tile === plan.screen) ? plan.glass : null, over = whole ? placed(sheet, whole) : all;
      const on = plan && tile === plan.screen ? plan.seen : tile;
      const steps = (from: Tile, to: Tile) => Math.log2(from.dense / to.dense);
      if (tile) gl.viewport(...tile.at);
      put("uFrame", tile ? [tile.of[0], tile.of[1], tile.of[2] - 1, tile.of[3] - 1] : [0, 0, 0, 0]);
      put("uHere", on ? placed(sheet, on) : all);
      put("uHereIn", on ? within(sheet, on) : all);
      put("uWhole", over);
      put("uWholeIn", whole ? within(sheet, whole) : all);
      // Without a mirror image of its own the water in sight has the small picture's. The small picture has only itself.
      put("uGlass", glass ? placed(sheet, glass) : over);
      put("uGlassIn", glass ? within(sheet, glass, 2) : plan ? [2, 2, 2, 2] : [-9, -9, 9, 9]);
      gl.uniform2f(p.at("uGlassFar"), tile && glass ? steps(tile, glass) : 0, tile && whole ? steps(tile, whole) : 0);
      gl.uniform1f(p.at("uFar"), whole ? -Math.log2(whole.dense) : 0);
      gl.uniform2f(p.at("uAcross"), w, h);
      gl.uniform1f(p.at("uDot"), dot);
      gl.uniform1f(p.at("uPixel"), tile ? dot / tile.dense : dot);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    /** Draws a scene to a sheet: the picture, or when one has zoomed in each part of it that is read. */
    const fill = (p: Program, glass: boolean) => {
      if (!plan) return paint(p, null);
      if (plan.whole !== plan.seen) paint(p, plan.whole);
      if (glass && plan.glass) paint(p, plan.glass);
      paint(p, plan.seen);
      gl.viewport(0, 0, w, h);
    };
    const set = (p: Program) => {
      p.use();
      setInks(gl, p, this.inks!);
      gl.uniform2f(p.at("uLat"), Math.sin(lat), Math.cos(lat));
      gl.uniform2f(p.at("uDec"), Math.sin(declination), Math.cos(declination));
      gl.uniform1f(p.at("uNoon"), noon);
      gl.uniform1f(p.at("uMinute"), minute);
      gl.uniform1f(p.at("uMoon"), moonAge(whole * DAY + minute * 60_000));
      gl.uniform1f(p.at("uWarm"), warmth(day, this.lat));
      gl.uniform1f(p.at("uSeed"), ((whole % 997) + 997) % 997);
      const seconds = quiet ? 20 : now / 1000;
      gl.uniform1f(p.at("uTime"), seconds % 3600);
      gl.uniform1f(p.at("uDrift"), (seconds % 128_000) * 0.002);
      gl.uniform1f(p.at("uPace"), (seconds % 25_600) * 0.01);
      gl.uniform1f(p.at("uWide"), box.width / Math.max(1, box.height));
      this.extra(gl, p);
    };
    // A scene under the picture has its program built on the side the first time. Until then the
    // picture reads black for it.
    layers.forEach((layer, i) => {
      const sheet = sheetOf(this, gl, i, !!layer.mips);
      if (layer.program && !layer.idle) {
        drawTo(gl, sheet, sheetW, sheetH);
        gl.bindTexture(gl.TEXTURE_2D, sheet.blank);
        gl.activeTexture(gl.TEXTURE0);
        for (const part of [layer.program, ...layer.rest]) {
          set(part);
          layers.slice(0, i).forEach((under, j) => gl.uniform1i(part.at(under.as), UNDER_UNIT + j));
          if (part !== layer.program) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          }
          fill(part, !!layer.glass);
        }
        gl.disable(gl.BLEND);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE0 + UNDER_UNIT + i);
        gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
        if (layer.mips) gl.generateMipmap(gl.TEXTURE_2D);
      } else gl.bindTexture(gl.TEXTURE_2D, sheet.blank);
      gl.activeTexture(gl.TEXTURE0);
    });
    // What is laid over the picture reads what is under it from a sheet, one after the other, all in the same place
    // on the graphics card, which has no more of them to spare.
    const over = this.over().filter((one) => !one.idle), spare = UNDER_UNIT + layers.length;
    const last = over.flatMap((one) => (this.has(one.scene, true) ? [{ ...one, program: this.#brush(one.scene, true)!.program }] : []));
    const onto = last.map((_, i) => sheetOf(this, gl, layers.length + i, true, spare));
    const draw = (p: Program, i: number) => {
      const under = onto[i - 1], next = onto[i];
      if (next) {
        gl.activeTexture(gl.TEXTURE0 + spare);
        drawTo(gl, next, sheetW, sheetH);
        gl.bindTexture(gl.TEXTURE_2D, next.blank);
      } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (under) {
        gl.activeTexture(gl.TEXTURE0 + spare);
        gl.bindTexture(gl.TEXTURE_2D, under.texture);
        // Smaller and smaller copies of it, for what spreads a bright place out.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, last[i - 1]!.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        if (last[i - 1]!.mips) gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.activeTexture(gl.TEXTURE0);
      set(p);
      layers.forEach((layer, j) => gl.uniform1i(p.at(layer.as), UNDER_UNIT + j));
      if (under) gl.uniform1i(p.at(last[i - 1]!.as), spare);
      gl.uniform1f(p.at("uOver"), next ? 1 : 0);
      if (next) fill(p, false);
      else paint(p, plan && plan.screen);
    };
    draw(p, 0);
    last.forEach((one, i) => draw(one.program, i + 1));
    if (pen) {
      pen.globalCompositeOperation = "copy";
      pen.drawImage(gl.canvas, 0, gl.canvas.height - h, w, h, 0, 0, w, h);
    }
    // A canvas that is waiting for its box to come to rest gets another frame.
    return more || ((layers.some((layer) => layer.scene && !layer.program) || last.length < over.length || !settled(canvas)) && "slow");
  }
}
