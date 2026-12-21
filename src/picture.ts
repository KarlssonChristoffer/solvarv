import { SolvarvElement, still } from "./element.js";
import { COVER, Loop, context, contexts, drew, fit, forget, holding, leave, measure, program, setInks, settled, size, turn, veil, type GL, type Program } from "./gl.js";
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
function sheetOf(owner: object, gl: GL, i: number, mips: boolean): Sheet {
  let had = sheets.get(owner);
  if (!had || had.gl !== gl) {
    if (had) release(owner);
    sheets.set(owner, (had = { gl, all: [] }));
    const mine = had;
    gl.canvas.addEventListener("webglcontextlost", () => { if (sheets.get(owner) === mine) sheets.delete(owner); }, { once: true });
  }
  const all = had.all;
  gl.activeTexture(gl.TEXTURE0 + UNDER_UNIT + i);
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

/** The picture that was kept, laid over the one that is drawn: `uLeft` of it, and as far to the side
 *  as the camera has turned since, so what stands still in both stays in one place. Where the camera
 *  has turned past its edge there is none of it. */
const THROUGH = `uniform sampler2D uKept; uniform float uLeft, uAside;
in vec2 vAt; out vec4 oColour;
void main() {
  float x = vAt.x + uAside, soft = min(0.06, abs(uAside));
  float on = soft > 0.0 ? uLeft * smoothstep(0.0, soft, min(x, 1.0 - x)) : uLeft;
  oColour = vec4(texture(uKept, vec2(x, vAt.y)).rgb * on, on);
}`;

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
  #warming = 0;
  #keep = false;
  #hasKept = false;
  #make: (() => void) | null = null; // what makes its graphics, until it has had its turn

  protected abstract readonly scene: string;
  protected abstract readonly sharpest: number;
  /** Scenes that are painted once, for this one to use. */
  protected readonly paints: string[] = [];
  /** If it moves by itself, such as clouds and water. */
  protected readonly lively: boolean = true;
  /** Sees to what moves. Returns the day and minute to show, and if it is on its way somewhere. */
  protected abstract step(passed: number, first: boolean): { day: number; minute: number; moving: boolean };
  /** Values only this picture has. */
  protected extra(_gl: GL, _p: Program) {}
  /** Paints what the picture needs before it can be drawn, a little at a time. True when it is done.
   *  It is called once a frame from when the component is on the page, also while it is out of sight. */
  protected prepare(_gl: GL, _p: Program): boolean { return true; }
  /** Scenes that are drawn first each frame, in this order and as large as the picture. The picture's
   *  own scene and the later ones read each under the name `as`. Without a scene, what they read is
   *  black. One that is needed is waited for, and one with `mips` can be read blurred. One that is
   *  `idle` is not drawn this frame and reads black, but its program is kept ready. */
  protected under(): { as: string; scene: string | null; need?: boolean; mips?: boolean; idle?: boolean }[] { return []; }
  /** A scene that is drawn last, over the picture, which it reads under the name `as`. The picture's
   *  own scene is told of it with `uOver`, and leaves the finishing to it. */
  protected over(): { as: string; scene: string } | null { return null; }

  /** How much is left of the picture that was kept with `keep`, 1 to 0, which lies over the one that is
   *  drawn, and how far the camera has turned since, in parts of the picture's width. */
  protected kept(): { left: number; aside: number } | null { return null; }
  /** Keeps the picture as it is once this frame is drawn. `hasKept` is true from then on. */
  protected keep() { this.#keep = true; }
  protected get hasKept() { return this.#hasKept && !this.#keep; }
  /** If a picture can be kept and laid over the next. The first asking starts the preparing of what does it. */
  protected canKeep(): boolean { return this.has(THROUGH, true); }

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
    this.#hasKept = false;
    super.disconnectedCallback();
  }

  /** Gets ready while the component is still out of sight, so that it is there when it is scrolled to. */
  #warm = () => {
    this.#warming = 0;
    if (!this.isConnected || !this.#works) return;
    const brush = this.#brush();
    if (!this.#make && !holding() && brush && !brush.gl.isContextLost() && this.#ready() && this.#prepare(brush) && this.#under().every((layer) => !layer.need || layer.program)) {
      // The first picture with a program costs the graphics card the most. Out of sight it costs no frame that is seen.
      if (this.inks && !this.#loop?.seen) {
        this.#frame(performance.now());
        drew();
      }
      return this.wake();
    }
    this.#warming = requestAnimationFrame(this.#warm);
  };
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
    if (this.#make || holding()) return false;
    try {
      const p = this.#brush(scene, bare)?.program;
      return !!p && [p, ...p.before].every((one) => one.ready());
    } catch (error) {
      console.warn(error);
      return false;
    }
  }

  /** The scenes under the picture, each with its program once that can be drawn with. */
  #under() {
    return this.under().map((layer) => ({ ...layer, program: layer.scene && this.has(layer.scene, true) ? this.#brush(layer.scene, true)!.program : null }));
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
      this.#hasKept = false;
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
    const layers = this.#under();
    if (layers.some((layer) => layer.need && !layer.program)) return "slow";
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
      // A CSS pixel, or a canvas pixel when those are larger.
      gl.uniform1f(p.at("uPixel"), 1 / Math.max(1, box.height * Math.min(1, scale)));
      gl.uniform1f(p.at("uWide"), box.width / Math.max(1, box.height));
      this.extra(gl, p);
    };
    // A scene under the picture has its program built on the side the first time. Until then the
    // picture reads black for it.
    layers.forEach((layer, i) => {
      const sheet = sheetOf(this, gl, i, !!layer.mips);
      if (layer.program && !layer.idle) {
        drawTo(gl, sheet, w, h);
        gl.bindTexture(gl.TEXTURE_2D, sheet.blank);
        gl.activeTexture(gl.TEXTURE0);
        set(layer.program);
        layers.slice(0, i).forEach((under, j) => gl.uniform1i(layer.program!.at(under.as), UNDER_UNIT + j));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE0 + UNDER_UNIT + i);
        gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
        if (layer.mips) gl.generateMipmap(gl.TEXTURE_2D);
      } else gl.bindTexture(gl.TEXTURE_2D, sheet.blank);
      gl.activeTexture(gl.TEXTURE0);
    });
    const over = this.over();
    const last = over && this.has(over.scene, true) ? this.#brush(over.scene, true)!.program : null;
    const full = last && sheetOf(this, gl, layers.length, false);
    if (full) {
      drawTo(gl, full, w, h);
      gl.bindTexture(gl.TEXTURE_2D, full.blank);
      gl.activeTexture(gl.TEXTURE0);
    }
    set(p);
    layers.forEach((layer, i) => gl.uniform1i(p.at(layer.as), UNDER_UNIT + i));
    gl.uniform1f(p.at("uOver"), last ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (last && full) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0 + UNDER_UNIT + layers.length);
      gl.bindTexture(gl.TEXTURE_2D, full.texture);
      gl.activeTexture(gl.TEXTURE0);
      set(last);
      gl.uniform1i(last.at(over!.as), UNDER_UNIT + layers.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const kept = this.kept();
    if (this.#hasKept && kept && kept.left > 0) {
      const through = this.#brush(THROUGH, true)!.program;
      const sheet = sheetOf(this, gl, layers.length + 1, false);
      gl.bindTexture(gl.TEXTURE_2D, sheet.texture);
      gl.activeTexture(gl.TEXTURE0);
      through.use();
      gl.uniform1i(through.at("uKept"), UNDER_UNIT + layers.length + 1);
      gl.uniform1f(through.at("uLeft"), kept.left);
      gl.uniform1f(through.at("uAside"), kept.aside);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    }
    if (this.#keep) {
      this.#keep = false;
      this.#hasKept = true;
      gl.bindTexture(gl.TEXTURE_2D, sheetOf(this, gl, layers.length + 1, false).texture);
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
      gl.activeTexture(gl.TEXTURE0);
    }
    if (pen) {
      pen.globalCompositeOperation = "copy";
      pen.drawImage(gl.canvas, 0, gl.canvas.height - h, w, h, 0, 0, w, h);
    }
    // A canvas that is waiting for its box to come to rest gets another frame.
    return more || ((layers.some((layer) => layer.scene && !layer.program) || (over && !last) || !settled(canvas)) && "slow");
  }
}
