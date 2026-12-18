// The moon's ground, painted once for a context and lit by whoever shows the moon.
import { COVER, program, type GL, type Program } from "./gl.js";
import { CRATERS, PITS, ROUGH, SEA, SEAS, SOIL } from "./scene-moon.js";

// Pictures that share a program share the ground too: at full size it is 22 MB.
export const grounds = new WeakMap<Program, Survey>();

type Pass = { program: Program; target: WebGLTexture; mask: [boolean, boolean, boolean, boolean]; from: Record<string, WebGLTexture>; set: () => void };

/** Draws the ground once, for every light there will be. In steps, as Windows needs minutes to
 *  prepare one program that does it all, and a second for five small ones. The programs are
 *  prepared on the side, and the ground is painted a band of rows at a time, at most one band a
 *  frame and two on their way, so the page never waits for it. The browser tells when a band is
 *  done a little late, and the shortest wait seen so far is taken to be only that. A band that
 *  took little longer than that makes the next one twice as tall, one that took much longer half. */
export class Survey {
  readonly ground: WebGLTexture;
  #gl: GL;
  #size: number;
  #frame: WebGLFramebuffer;
  #passes: Pass[] = [];
  #sheets: WebGLTexture[] = [];
  #pass = 0;
  #row = 0;
  #band = 64;
  #flying: { fence: WebGLSync; at: number }[] = [];
  #late = Infinity; // the shortest time from a band until it was known to be done
  #sent = -Infinity;
  #done = false;

  /** `most` is how many pixels a side the ground has at most: a small moon needs few. */
  constructor(gl: GL, most = 2048) {
    this.#gl = gl;
    const size = (this.#size = Math.min(most, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number));
    this.#frame = gl.createFramebuffer()!;
    const sheet = (levels = 1) => {
      const texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, size, size);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    };
    const all: [boolean, boolean, boolean, boolean] = [true, true, true, true];

    // Twelve kinds of unevenness, four to a sheet: how fine each is, and where it is taken from.
    const rough = program(gl, COVER, ROUGH);
    const [bend, grain, wave] = [
      [[4, 0], [4, 9], [4, 18], [31, 0]], [[9, 50], [26, 0], [6, 30], [14, 0]], [[30, 3], [30, 13], [30, 23]],
    ].map((kinds) => {
      const target = sheet();
      kinds.forEach(([fine, from], i) => this.#passes.push({
        program: rough, target, from: {}, mask: [i === 0, i === 1, i === 2, i === 3],
        set: () => {
          gl.uniform2f(rough.at("uKind"), fine!, from!);
          gl.uniform1i(rough.at("uTimes"), 6);
        },
      }));
      return target;
    }) as [WebGLTexture, WebGLTexture, WebGLTexture];

    const sea = sheet();
    const seas = program(gl, COVER, SEA);
    this.#passes.push({ program: seas, target: sea, mask: all, from: { uBend: bend, uGrain: grain }, set: () => {
      gl.uniform4fv(seas.at("uSeas"), SEAS);
      gl.uniform1i(seas.at("uTimes"), SEAS.length / 4);
    } });

    const pits = sheet();
    const small = program(gl, COVER, PITS);
    this.#passes.push({ program: small, target: pits, mask: all, from: { uSea: sea }, set: () => gl.uniform2i(small.at("uTimes"), 6, 27) });

    this.ground = sheet(Math.log2(size) + 1);
    const soil = program(gl, COVER, SOIL);
    this.#passes.push({ program: soil, target: this.ground, mask: all, from: { uBend: bend, uGrain: grain, uWave: wave, uSea: sea, uPits: pits }, set: () => {
      gl.uniform4fv(soil.at("uCraters"), CRATERS.places);
      gl.uniform1fv(soil.at("uRays"), CRATERS.rays);
      gl.uniform1i(soil.at("uTimes"), CRATERS.rays.length);
    } });
    this.#sheets = [bend, grain, wave, sea, pits];
  }

  /** Paints a little more. True when the ground is finished. */
  get done() { return this.#done; }
  advance(): boolean {
    if (this.#done) return true;
    const gl = this.#gl;
    if (gl.isContextLost() || !this.#passes.every((p) => p.program.ready())) return false;
    const now = performance.now();
    while (this.#flying.length) {
      const { fence, at } = this.#flying[0]!;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) break;
      gl.deleteSync(fence);
      this.#flying.shift();
      const took = now - at;
      this.#late = Math.min(this.#late, took);
      if (took - this.#late < 6) this.#band = Math.min(this.#size, this.#band * 2);
      else if (took - this.#late > 16) this.#band = Math.max(16, this.#band / 2);
    }
    if (this.#flying.length >= 2 || now - this.#sent < 4) return false;
    this.#sent = now;
    const size = this.#size;
    const pass = this.#passes[this.#pass]!;
    const rows = Math.min(this.#band, size - this.#row);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pass.target, 0);
    gl.viewport(0, 0, size, size);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, this.#row, size, rows);
    gl.colorMask(...pass.mask);
    pass.program.use();
    pass.set();
    Object.entries(pass.from).forEach(([name, source], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform1i(pass.program.at(name), i);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    this.#row += rows;
    if (this.#row >= size) {
      this.#row = 0;
      this.#pass++;
    }
    if (this.#pass === this.#passes.length) {
      // The card paints in the order it is told, so what comes next sees the ground finished.
      for (const { fence } of this.#flying) gl.deleteSync(fence);
      this.#flying = [];
      gl.deleteFramebuffer(this.#frame);
      for (const used of this.#sheets) gl.deleteTexture(used);
      gl.bindTexture(gl.TEXTURE_2D, this.ground);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.#done = true;
      return true;
    }
    this.#flying.push({ fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, at: now });
    gl.flush();
    return false;
  }
}
