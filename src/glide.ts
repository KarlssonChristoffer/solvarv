// Movement for the small components. Everything that moves goes through here or through CSS with the
// same curve, so that they move as one set. Without motion, all of it is there at once.
import { still } from "./element.js";

/** Starts fast and lands softly. The same curve as `EASE` in CSS. */
export const ease = (t: number) => 1 - (1 - t) ** 4;
export const EASE = "cubic-bezier(.22, 1, .36, 1)";

/** Runs `step` from 0 to 1 over some ms, already eased. Gives back a way to stop it. */
export function play(ms: number, step: (t: number) => void, done?: () => void): () => void {
  if (still() || document.hidden) {
    step(1);
    done?.();
    return () => {};
  }
  let frame = 0, start = 0;
  const go = (now: number) => {
    start ||= now;
    const t = Math.min(1, (now - start) / ms);
    step(ease(t));
    if (t < 1) frame = requestAnimationFrame(go);
    else done?.();
  };
  frame = requestAnimationFrame(go);
  return () => cancelAnimationFrame(frame);
}

/** A row of numbers that follow where they are sent, like something with weight: a new goal on the
 *  way bends the path and never jerks. `soft` is about how long it takes, in ms. */
export class Follow {
  #at: number[];
  #speed: number[];
  #goal: number[];
  #frame = 0;
  #last = 0;

  constructor(start: number[], private show: (at: number[]) => void, private soft = 220) {
    this.#at = [...start];
    this.#goal = [...start];
    this.#speed = start.map(() => 0);
  }

  get at(): readonly number[] { return this.#at; }
  get moving() { return this.#frame !== 0; }

  to(goal: number[]) {
    if (goal.length !== this.#at.length) return this.set(goal);
    this.#goal = [...goal];
    if (still() || document.hidden) return this.set(goal);
    if (!this.#frame) {
      this.#last = 0;
      this.#frame = requestAnimationFrame(this.#go);
    }
  }
  /** There at once. */
  set(goal: number[]) {
    this.stop();
    this.#at = [...goal];
    this.#goal = [...goal];
    this.#speed = goal.map(() => 0);
    this.show(this.#at);
  }
  stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  #go = (now: number) => {
    const dt = this.#last ? Math.min(0.05, (now - this.#last) / 1000) : 1 / 60;
    this.#last = now;
    // A spring damped just enough that it never swings past, solved exactly, so any frame rate is the same.
    const w = 5000 / this.soft;
    const fade = Math.exp(-w * dt);
    let quiet = true;
    this.#at = this.#at.map((x, i) => {
      const off = x - this.#goal[i]!, v = this.#speed[i]!;
      const k = (v + w * off) * dt;
      this.#speed[i] = (v - w * k) * fade;
      const next = this.#goal[i]! + (off + k) * fade;
      const size = Math.max(1, Math.abs(this.#goal[i]!));
      if (Math.abs(next - this.#goal[i]!) > size * 2e-4 || Math.abs(this.#speed[i]!) > size * 2e-3) quiet = false;
      return next;
    });
    if (quiet) {
      this.#frame = 0;
      this.#at = [...this.#goal];
      this.#speed.fill(0);
    } else this.#frame = requestAnimationFrame(this.#go);
    this.show(this.#at);
  };
}

const waiting = new WeakMap<Element, () => void>();
let watch: IntersectionObserver | undefined;
/** Calls once, the first time an element is on screen. For the way something arrives. */
export function seen(el: Element, then: () => void) {
  watch ??= new IntersectionObserver((all) => {
    for (const e of all) {
      if (!e.isIntersecting) continue;
      watch!.unobserve(e.target);
      waiting.get(e.target)?.();
      waiting.delete(e.target);
    }
  }, { threshold: 0.15 });
  waiting.set(el, then);
  watch.observe(el);
}
/** Stops waiting for it. */
export function unseen(el: Element) {
  watch?.unobserve(el);
  waiting.delete(el);
}

let running: IntersectionObserver | undefined;
/** Marks an element with `data-on` while it is on screen. Anything that moves without end in CSS runs
 *  only under `[data-on]`, so what nobody sees costs nothing. Gives back a way to stop. */
export function whileSeen(el: HTMLElement): () => void {
  running ??= new IntersectionObserver((all) => {
    for (const e of all) (e.target as HTMLElement).toggleAttribute("data-on", e.isIntersecting);
  });
  running.observe(el);
  return () => {
    running!.unobserve(el);
    el.removeAttribute("data-on");
  };
}
