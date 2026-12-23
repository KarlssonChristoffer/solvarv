// The end of the sun, for whoever holds on to it. Held, it has nothing left to hold it up and falls in on itself, as
// a star in free fall does: hardly at all for a long while, and then all at once. What is left is a hole far smaller
// than it was, and the page goes in after. Then there is a first morning: the hole gives all of it back, and the sun
// lights again.
//
// What is true in it. Without its pressure the sun would fall in on itself in 29.5 minutes, and that is the 2.5
// seconds here. Seen from outside it never gets through its own horizon: it stops just outside it, its light is
// stretched red and is gone in less than a thousandth of a second. The dark then goes out over the page no faster
// than the light did. The shadow is 2.6 times as wide as the horizon, and the disk ends 3 horizons out. What is not:
// the sun is too light to end like this, its hole would be 3 km across its radius where the sun is 696 000, so one
// part in 235 000 and not the third it is here, and nothing gives back what it has taken.
import { still } from "../src/element";
import { alone } from "../src/gl";
import type { SolvarvYear } from "../src/index";
import { shoot } from "./hole-page";
import { Scene } from "./hole-scene";
import { sunOf } from "./sun";

// The beats, in seconds. The page is a photograph from 0 to BACK, and the live one after that.
//  0.0  the sun's corona gives a little, and the light streams in. It begins to fall in on itself
//  1.8  until here it has to be held, and it is two thirds of what it was. Let go before, and it swells back
//  2.3  it is as small as it will be seen. Its light reddens and goes out, and a thin ring of light is left
//  2.4  the dark goes out from it over the page, with the last red light at its front
//  2.85 a ripple goes out through the page, and the page bends around the ring
//  3.15 the page breaks up and goes in, the nearest first: the ring, then words, buttons and shards of the pictures,
//       each straining and shaking before it lets go. Their light builds the disk
//  5.8  the last corners of the page
//       The hole grows by what it takes, until it is larger than the sun was
//  8.3  quiet. The disk turns, and the light of the galaxy behind goes around it all. Then the disk burns out
// 11.4  it all runs backwards. The page comes out of the hole again and is put together from the corners in
// 13.4  the sun lights and swells to what it was, with a flash
// 13.6  and its light goes out over the page
const HOLD = 1.8, FALL = 2.5, OPEN = 2.85, LET_GO = 3.15, EMPTY = 8.3, RISE = 11.4, MORNING = 13.4, BACK = 14.6, END = 14.9;

type Sun = ReturnType<typeof sunOf>;
/** Radii: the sun, the hole it becomes and the hole when it has had all of the page. `far` is to the farthest corner. */
type Sizes = { sun: number; hole: number; full: number; far: number };

/** How large a star in free fall is, of what it was, when this part of its fall has passed. A cycloid. */
function fall(part: number): number {
  let low = 0, high = Math.PI;
  for (let i = 0; i < 24; i++) {
    const eta = (low + high) / 2;
    if (eta + Math.sin(eta) < Math.PI * part) low = eta;
    else high = eta;
  }
  return (1 + Math.cos(low)) / 2;
}

const ramp = (t: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** Everything the drawing needs to know about one moment. Lengths are in CSS pixels. */
export function moment(t: number, { sun, hole, full, far }: Sizes) {
  const out = 1 - ramp(t, MORNING, MORNING + 0.6); // 1 until the sun lights again
  const small = hole / sun, fallen_ = Math.max(small, fall(Math.min(1, Math.max(0, t) / FALL) ** 0.8));
  const shrunk = 1 - (1 - fallen_) * out; // how large the sun is, of what it was
  const front = t < MORNING ? -1 : 1.75 * ramp(t, MORNING + 0.15, BACK);
  const back = ramp(t, RISE, MORNING); // how much of the page the hole has given back
  const fallen = t < RISE ? t - LET_GO : 5.2 * (1 - back); // the seconds of falling that are not undone
  const grown = ramp(t, LET_GO + 0.6, EMPTY - 0.4) * (1 - ramp(t, RISE + 0.3, MORNING - 0.2));
  const mass = (hole + (full - hole) * grown) * (0.5 * ramp(t, OPEN, OPEN + 0.6) * (1 - ramp(t, MORNING - 0.5, MORNING)) + 0.5 * grown); // as a radius. It is small at first
  return {
    uTime: t,
    uFront: front, // how far out the new sunlight reaches: 0 is the star, 1 the farthest corner
    uDark: -0.6 + 2.6 * Math.min(1, Math.max(0, (t - FALL + 0.1) / 1.3)), // and how far out the dark has got, at the one speed there is
    uAmbient: 0.62 - 0.42 * ramp(t, HOLD, FALL + 0.2) + 0.56 * ramp(t, FALL, OPEN + 1) - 0.6 * ramp(t, EMPTY, EMPTY + 1.5) + 0.6 * back, // what there is to see by without it
    uStream: ramp(t, 0.05, 0.7) * (1 - ramp(t, 1.6, FALL)), // light running in towards the sun
    uDent: (1 - Math.exp(-t / 0.07)) * out, // the corona gives at the first touch
    uShrink: shrunk,
    uCool: ramp(t, FALL - 0.32, FALL + 0.1) * out, // its light is stretched red, and then there is none
    uOut: ramp(t, HOLD, FALL) * out, // its corona is out
    uHole: sun * shrunk + (full - hole) * grown, // the radius of the shadow: the sun's own edge, and more for all it eats
    uRing: ramp(t, FALL - 0.33, FALL - 0.03) * (1 - ramp(t, MORNING + 0.1, MORNING + 0.5)), // the ring of light
    uBend: mass * mass * ramp(t, OPEN, OPEN + 0.5), // how much the mass bends the light that passes it
    uFeed: ramp(t, LET_GO + 0.3, LET_GO + 2.4) * (1 - ramp(t, RISE - 1.7, RISE - 0.3)) + 0.85 * ramp(t, RISE, RISE + 0.5) * (1 - ramp(t, MORNING - 0.9, MORNING - 0.15)), // how much matter there is in the disk
    uLift: 0.10 + 0.24 * ramp(t, LET_GO, RISE), // we rise a little over the disk while it turns
    uDust: ramp(t, LET_GO + 0.8, EMPTY - 0.8) * (1 - ramp(t, RISE + 0.2, MORNING - 0.6)), // the galaxy behind
    uWave: t < MORNING ? (t - OPEN) * 1000 : front * far, // the radius of the ripple
    uSwell: t < OPEN ? 0 : t < MORNING ? 26 * ramp(t, OPEN, OPEN + 0.2) * Math.exp(-(t - OPEN) * 1.3) : 12 * ramp(t, MORNING, MORNING + 0.25) * (1 - ramp(t, MORNING + 0.5, BACK - 0.1)),
    uThings: fallen, // seconds since the first word let go
    uSheet: fallen, // and since the page began to break
    uPage: t < RISE ? 1 - ramp(t, EMPTY, EMPTY + 0.2) : ramp(t, RISE, RISE + 0.15), // 0 when there is only space
    uStars: ramp(t, FALL - 0.3, OPEN + 1) * (1 - ramp(t, MORNING, BACK - 0.2)), // the page's own space has stars of its own
    uFlash: ramp(t, MORNING, MORNING + 0.4) * (1 - ramp(t, MORNING + 0.4, MORNING + 1.1)), // the sun lights
    uShow: ramp(t, 0, 0.25) * (1 - ramp(t, BACK, END)), // all of it against the live page
  };
}

/** If the sun has been held for long enough: until it is two thirds of what it was, or for `held` ms, as long as that takes. */
export const enough = (t: number, held: number) => t >= HOLD || held >= HOLD * 1000;
const PATIENCE = 3000; // ms. How long after it was let go it may still begin

/** What a show is given. `hand` is aborted when the sun is let go. */
type Run = { layer: HTMLElement; year: SolvarvYear; at: Sun; hand: AbortSignal; sure: boolean; rest(on: boolean): void; over(): boolean };
let running = false;

/** Runs for as long as the sun is held, and to the end once it has been held for long enough. */
export async function open(year: SolvarvYear, hand: AbortSignal, sure = false): Promise<void> {
  if (running) return;
  running = true;
  const layer = document.createElement("div");
  layer.ariaHidden = "true";
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;touch-action:none;cursor:default;user-select:none;-webkit-user-select:none;color:#a7a9c0";
  const main = document.querySelector("main")!;
  const style = main.getAttribute("style");
  // The ring is told that the finger has left, or it would turn when the finger slides off the sun, and take the end
  // of this for a tap.
  year.shadowRoot!.querySelector("[part=plot]")!.dispatchEvent(new PointerEvent("pointercancel"));
  // Nothing under the layer is drawn while it cannot be seen.
  let resting = false;
  const rest = (on: boolean) => {
    if (on === resting) return;
    resting = on;
    if (on) main.setAttribute("style", `${style ?? ""};clip-path:inset(50%)`);
    else if (style === null) main.removeAttribute("style");
    else main.setAttribute("style", style);
  };
  const events = new AbortController(), free = alone();
  let over = false, stop = () => {};
  const stopped = new Promise<void>((done) => {
    stop = () => {
      if (over) return;
      over = true;
      rest(false);
      layer.animate({ opacity: 0 }, { duration: 260, fill: "forwards" }).finished.finally(done);
    };
  });
  guard(layer, events.signal, stop);
  document.body.append(layer);
  // The ring stands still meanwhile, so that it is where it was when it comes back.
  const turning = !year.hasAttribute("calm");
  year.toggleAttribute("calm", true);
  const run: Run = { layer, year, at: sunOf(year), hand, sure, rest, over: () => over };
  try {
    const playing = still() ? calm(run) : show(run).catch((error) => {
      console.warn(error);
      rest(false);
      return calm(run);
    });
    await Promise.race([playing, stopped]);
    if (over) await stopped;
  } finally {
    over = true;
    rest(false);
    events.abort();
    free();
    layer.remove();
    if (turning) year.removeAttribute("calm");
    running = false;
  }
}

/** The page stays where it is, and nothing on it can be pressed. Escape and a new window size end the show. */
function guard(layer: HTMLElement, signal: AbortSignal, stop: () => void) {
  const { scrollX: left, scrollY: top } = window;
  const hold = { signal, capture: true, passive: false };
  for (const name of ["wheel", "touchmove", "contextmenu"]) addEventListener(name, (e) => e.preventDefault(), hold);
  layer.addEventListener("mousedown", (e) => e.preventDefault()); // the focus stays where it is
  for (const name of ["keydown", "keyup"] as const) addEventListener(name, (e) => {
    if (e.key === "Escape") stop();
    else if (((e.ctrlKey || e.metaKey || e.altKey) && e.key.toLowerCase() !== "a") || /^F\d/.test(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
  }, hold);
  addEventListener("scroll", () => scrollTo({ left, top, behavior: "instant" }), { signal });
  addEventListener("resize", stop, { signal });
}

/** Calls back every frame with the seconds since the first, until it answers no. A hidden tab takes no time. */
function frames(draw: (t: number, passed: number) => boolean): Promise<void> {
  return new Promise((done, fail) => {
    let last = 0, t = 0;
    const next = (now: number) => {
      const passed = last ? now - last : 0;
      last = now;
      t += Math.min(passed, 60) / 1000;
      try {
        if (draw(t, passed)) requestAnimationFrame(next);
        else done();
      } catch (error) { fail(error); }
    };
    requestAnimationFrame(next);
  });
}

/** The canvas, the drawing on it and how large things are. */
async function stage(at: Sun, over: () => boolean) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const scene = new Scene(canvas, at);
  await frames(() => !over() && !scene.ready);
  return { canvas, scene, sizes: { sun: at.r, hole: holeSize(at.r), full: fullSize(at.r), far: scene.far } };
}

const holeSize = (sun: number) => Math.max(8, sun * 0.3); // far too large still, but one that was true could not be seen
const fullSize = (sun: number) => Math.max(1.25 * holeSize(sun), Math.min(innerWidth * 0.13, innerHeight * 0.13));
const sharpest = () => Math.min(2, devicePixelRatio || 1, Math.sqrt(3e6 / (innerWidth * innerHeight)));

async function show({ layer, at, year, hand, sure, rest, over }: Run): Promise<void> {
  // Getting ready takes a while the first time, longest while the rest of the page is being made, and that was held too.
  const since = performance.now();
  let letGo = Infinity;
  if (hand.aborted) letGo = since;
  else hand.addEventListener("abort", () => (letGo = performance.now()), { once: true });
  // Let go too soon, or too long ago, nobody is waiting for it, and the page must not be held up.
  const gone = () => over() || (!sure && letGo < Infinity && (!enough(0, letGo - since) || performance.now() - letGo > PATIENCE));
  const { canvas, scene, sizes } = await stage(at, gone);
  try {
    if (gone()) return;
    let scale = sharpest(), slow = 0;
    const shot = await shoot(scale, year);
    // One heavy job a frame, before anything moves.
    const jobs = [() => scene.setSheet(shot), () => scene.setUnlit(shot), () => scene.setThings(shot, sharpest()), () => scene.sharpness(scale)];
    await frames(() => !over() && (jobs.shift()?.(), jobs.length > 0));
    const line = words(at, sizes.full);
    layer.append(canvas, line);
    let t = 0;
    await frames((_, passed) => {
      if (enough(t, Math.min(performance.now(), letGo) - since)) sure = true;
      t += (Math.min(passed, 60) / 1000) * (sure || !hand.aborted ? 1 : -2);
      if (over() || t < 0) return false;
      if (scene.lost) throw new Error("solvarv: the graphics were lost");
      slow = passed > 21 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && scale > 0.6) {
        scene.sharpness((scale *= 0.75));
        slow = 0;
      }
      scene.draw(moment(t, sizes), sizes.sun);
      rest(t > 0.27 && t < BACK - 0.06);
      line.style.opacity = String(ramp(t, EMPTY + 0.4, EMPTY + 1.1) * (1 - ramp(t, RISE - 0.5, RISE)));
      return t < END;
    });
  } finally {
    scene.end();
  }
}

/** One dry line. Light needs 8 minutes and 19 seconds to get here, and so does the news that it has stopped. */
function words(at: Sun, hole: number): HTMLElement {
  const line = document.createElement("p");
  const wide = Math.min(innerWidth - 32, 460), below = at.y + hole * 2.7;
  line.textContent = "On Earth it would be eight minutes before anyone noticed.";
  line.style.cssText = `position:absolute;margin:0;opacity:0;width:${wide}px;text-align:center;left:${Math.min(innerWidth - wide - 16, Math.max(16, at.x - wide / 2))}px;top:${below < innerHeight - 70 ? below : at.y - hole * 2.7 - 50}px`;
  return line;
}

/** For those who want less motion: a still hole that fades in and out. Without WebGL 2 it is a plainer one. */
async function calm({ layer, at, hand, sure, over }: Run): Promise<void> {
  await frames((t) => !sure && !hand.aborted && !over() && t < HOLD);
  if (hand.aborted || over()) return;
  const r = holeSize(at.r), line = words(at, fullSize(at.r));
  let scene: Scene | undefined;
  layer.style.opacity = "0";
  try {
    const made = await stage(at, over);
    scene = made.scene;
    scene.sharpness(sharpest());
    scene.draw({ ...moment(EMPTY - 0.2, made.sizes), uPage: 0 }, 0);
    layer.replaceChildren(made.canvas, line);
  } catch {
    layer.replaceChildren(line);
    layer.style.background = `radial-gradient(circle at ${at.x}px ${at.y}px, #000 ${r}px, #fbe9c8 ${r + 1}px, #f5d391 ${r + 2.5}px, #5c3e34 ${r + 5}px, #141626 ${r * 1.5}px, #07080f ${r * 3}px)`;
  }
  await frames((t) => {
    layer.style.opacity = String(ramp(t, 0, 0.9) * (1 - ramp(t, 4.6, 5.5)));
    line.style.opacity = String(ramp(t, 1.2, 2));
    return t < 5.5 && !over();
  });
  scene?.end();
}
