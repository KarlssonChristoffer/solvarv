// The end of the sun, for whoever holds on to it. Held, it has nothing left to hold it up and falls in on itself, as
// a star in free fall does: hardly at all for a long while, and then all at once. What is left is a hole far smaller
// than it was, and the page goes in after. Then there is a first morning: the hole gives all of it back, and the sun
// lights again.
//
// What is true in it. Without its pressure the sun would fall in on itself in 29.5 minutes, and that is the 2.3
// seconds here. Seen from outside it never gets through its own horizon: it stops just outside it, its light is
// stretched red and is gone in less than a thousandth of a second. The dark then goes out over the page no faster
// than the light did. The shadow is 2.6 times as wide as the horizon, and the disk ends 3 horizons out. What is not:
// the sun is too light to end like this, its hole would be 3 km across its radius where the sun is 696 000, so one
// part in 235 000 and not the fifth it is here at first, and nothing gives back what it has taken.
import { still } from "../src/element";
import { alone } from "../src/gl";
import type { SolvarvYear } from "../src/index";
import { pulled, type Pull } from "../src/year";
import { shoot } from "./hole-page";
import { Scene } from "./hole-scene";
import { sunOf } from "./sun";

// The beats, in seconds. The ring is alive all the way, on the page itself. The words around it are pictures from FALL.
//  0.0  the sun gives way, and the ring feels it at once: it is wound up, faster and faster, its noons are drawn in
//       towards the sun, and what happened on its days comes loose and goes down in a spiral. The words lean that way
//  1.6  until here it has to be held. Let go before, and all of it runs back
//  1.9  the weave of the ring comes undone from the inside, and its days go down as threads
//  2.3  the sun is as small as it will be seen. Its light reddens and goes out from the middle, the rim last, and what
//       is left dark is the hole. It sends a ripple out through the ring, and the dark goes out behind everything.
//       The hole is drawn in among the ring, so what is behind goes round it and what is nearer goes in front
//  2.6  the words and what else there is break loose, the nearest first, each straining and shaking before it lets go
//  3.5  the ring has tipped over into the plane of a disk, and its light becomes that disk
//  5.3  the last of the ring, and then the last corners of the page
//       The hole grows by what it takes, until it is larger than the sun was
//  8.3  quiet. The disk turns, and the light of the galaxy behind goes around it all
// 11.4  it all runs backwards. The disk burns on, smaller and smaller, until the sun has its own
//       gas about it. The threads come out of the hole and are woven into a ring again
// 13.4  the sun lights and swells to what it was, with a flash
// 13.6  and its light goes out over the page
const HOLD = 1.6, UNDONE = 1.9, FALL = 2.3, OPEN = 2.5, LET_GO = 2.6, GONE = 5.3, EMPTY = 8.3, RISE = 11.4, MORNING = 13.4, BACK = 14.6, END = 14.9;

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

/** What the sun does to its ring. */
export function live(t: number): Pull {
  if (t >= RISE) {
    const left = 1 - Math.min(1, (t - RISE) / (BACK - RISE));
    return {
      pull: 1 - ramp(t, MORNING - 0.7, BACK), wind: 7 * left ** 2.4, fall: 1 - ramp(t, RISE, MORNING + 0.1) ** 0.8, tip: 1 - ramp(t, RISE + 0.7, BACK),
      sun: 0.2 + 0.8 * ramp(t, MORNING, MORNING + 0.8), lit: ramp(t, MORNING, MORNING + 0.3) * (1 + 0.8 * (1 - ramp(t, MORNING + 0.3, BACK))),
    };
  }
  const at = Math.max(0, t), part = Math.min(1, at / FALL), start = 1 - Math.exp(-at / 0.22), on = Math.max(0, at - FALL);
  return {
    pull: 0.2 * start * (1 - part) + part ** 1.7,
    wind: 0.10 * start + 2.3 * part ** 2.5 + 2.5 * on + 0.35 * on * on,
    sun: Math.max(0.2, fall(part ** 0.8) * (1 - 0.06 * start)),
    lit: (1 + 0.25 * start + 0.5 * part ** 2) * (1 - ramp(t, FALL, FALL + 0.6)),
    fall: Math.min(1, Math.max(0, (at - UNDONE) / (GONE - UNDONE))) ** 1.25,
    tip: ramp(t, UNDONE - 0.3, GONE - 1.2),
  };
}

/** The hole as the ring knows it, for as long as there is one: at first it is as large as the sun is by then. */
export function pit(t: number, sizes: Sizes): Pull["hole"] {
  if (t < FALL - 0.06 || t > MORNING + 0.25) return undefined;
  const size = moment(t, sizes).uHole, rising = t >= RISE;
  return {
    size, bend: 1.55 * size * ramp(t, FALL, FALL + 0.9) * (1 - ramp(t, MORNING - 0.6, MORNING)),
    ripple: rising ? 0 : Math.max(0, t - FALL) * 700,
    light: rising ? ramp(t, MORNING - 0.15, MORNING + 0.2) : 1 - ramp(t, FALL - 0.04, FALL + 0.8),
  };
}

/** Everything the drawing needs to know about one moment from FALL on. Lengths are in CSS pixels. */
export function moment(t: number, { hole, full, far }: Sizes) {
  const front = t < MORNING ? -1 : 1.75 * ramp(t, MORNING + 0.15, BACK);
  const back = ramp(t, RISE, MORNING); // how much of the page the hole has given back
  const fallen = t < RISE ? t - LET_GO : 5.2 * (1 - back); // the seconds of falling that are not undone
  const grown = ramp(t, LET_GO + 0.6, EMPTY - 0.4) * (1 - ramp(t, RISE + 0.3, MORNING - 0.2));
  const mass = (hole + (full - hole) * grown) * (0.5 * ramp(t, OPEN, OPEN + 0.6) * (1 - ramp(t, MORNING - 0.5, MORNING)) + 0.5 * grown); // as a radius. It is small at first
  return {
    uTime: t,
    uFront: front, // how far out the new sunlight reaches: 0 is the star, 1 the farthest corner
    uDark: -0.6 + 2.6 * Math.min(1, Math.max(0, (t - FALL) / 1.3)), // and how far out the dark has got, at the one speed there is
    uAmbient: 0.62 - 0.42 * ramp(t, HOLD, FALL + 0.2) + 0.56 * ramp(t, FALL, OPEN + 1) - 0.6 * ramp(t, EMPTY, EMPTY + 1.5) + 0.6 * back, // what there is to see by without it
    uOut: 1 - ramp(t, MORNING, MORNING + 0.6), // the sun is out
    uHole: hole + (full - hole) * grown, // the radius of the shadow, more for all it eats
    uRing: ramp(t, GONE - 1.4, GONE) * (1 - ramp(t, RISE, RISE + 1.2)), // the ring of light. With the ring of days about, that has its own
    uSolid: t > GONE && t < RISE ? 1 : 0, // if the shadow is drawn here
    uKindle: ramp(t, FALL + 1.1, FALL + 2.2) * (1 - ramp(t, MORNING - 0.6, MORNING + 0.05)), // the light of the disk. Close to the small hole there is only the ring's own
    uVeil: ramp(t, GONE - 1.4, GONE) * (1 - ramp(t, RISE, RISE + 1.2)), // how much the disk hides of what is behind
    uBend: mass * mass * ramp(t, OPEN, OPEN + 0.5), // how much the mass bends the light that passes it
    uFeed: ramp(t, LET_GO + 0.5, GONE) * (1 - 0.15 * ramp(t, RISE - 1.7, RISE)) * (1 - ramp(t, MORNING - 0.55, MORNING + 0.1)), // how much matter there is in the disk
    uLift: 0.10 + 0.24 * ramp(t, LET_GO, RISE), // we rise a little over the disk while it turns
    uDust: ramp(t, GONE - 1.3, EMPTY - 0.8) * (1 - ramp(t, RISE + 0.2, MORNING - 0.6)), // the galaxy behind
    uWave: t < MORNING ? (t - OPEN) * 1000 : front * far, // the radius of the ripple
    uSwell: t < OPEN ? 0 : t < MORNING ? 26 * ramp(t, OPEN, OPEN + 0.2) * Math.exp(-(t - OPEN) * 1.3) : 12 * ramp(t, MORNING, MORNING + 0.25) * (1 - ramp(t, MORNING + 0.5, BACK - 0.1)),
    uThings: fallen, // seconds since the first word let go
    uSheet: fallen, // and since the page began to break
    uPage: t < RISE ? 1 - ramp(t, EMPTY, EMPTY + 0.2) : ramp(t, RISE, RISE + 0.15), // 0 when there is only space
    uStars: ramp(t, FALL - 0.3, OPEN + 1) * (1 - ramp(t, MORNING, BACK - 0.2)), // the page's own space has stars of its own
    uFlash: ramp(t, MORNING, MORNING + 0.4) * (1 - ramp(t, MORNING + 0.4, MORNING + 1.1)), // the sun lights
    uShow: 1 - ramp(t, BACK, END), // all of it against the live page
  };
}

/** If the sun has been held for long enough: until there is no way back, or for as long as that takes on a page that stutters. */
export const enough = (t: number, held: number) => t >= HOLD || held >= HOLD * 1000;

const SPACE = "rgb(7 8 15)";
/** What is seen under the drawing: the page, only its ring, or nothing, with the page at work under a cover or at rest. */
type Seen = "page" | "ring" | "covered" | "nothing";
/** What a show is given. `hand` is aborted when the sun is let go. */
type Run = { layer: HTMLElement; year: SolvarvYear; at: Sun; hand: AbortSignal; since: number; sure: boolean; see(what: Seen): void; over(): boolean };
let running: Run | null = null;

/** Runs for as long as the sun is held, `since` when, and to the end once it has been held for long enough. */
export async function open(year: SolvarvYear, hand: AbortSignal, since: number, sure = false): Promise<void> {
  // The second of two taps can come while the first is still running back.
  if (running) return void (running.sure ||= sure);
  const layer = document.createElement("div");
  layer.ariaHidden = "true";
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;touch-action:none;cursor:default;user-select:none;-webkit-user-select:none;color:#a7a9c0";
  // The ring is told that the finger has left, or it would turn when the finger slides off the sun, and take the end
  // of this for a tap.
  year.shadowRoot!.querySelector("[part=plot]")!.dispatchEvent(new PointerEvent("pointercancel"));
  const ring = year.shadowRoot!.querySelector("canvas")!;
  const parts = [...document.body.children].filter((e) => e.matches("main, nav")).map((e) => ({ e, style: e.getAttribute("style") }));
  let seen: Seen = "page";
  const see = (what: Seen) => {
    if (what === seen) return;
    seen = what;
    for (const { e, style } of parts) {
      if (what === "ring" || what === "nothing") e.setAttribute("style", `${style ?? ""};${what === "ring" ? "visibility:hidden" : "clip-path:inset(50%)"}`);
      else if (style === null) e.removeAttribute("style");
      else e.setAttribute("style", style);
    }
    ring.style.visibility = what === "ring" ? "visible" : "";
    layer.style.background = what === "page" || what === "ring" ? "" : SPACE;
  };
  const ground = document.documentElement.style.background;
  const events = new AbortController(), free = alone();
  let over = false, stop = () => {};
  const stopped = new Promise<void>((done) => {
    stop = () => {
      if (over) return;
      over = true;
      see("page");
      layer.animate({ opacity: 0 }, { duration: 260, fill: "forwards" }).finished.finally(done);
    };
  });
  guard(layer, events.signal, stop);
  document.body.append(layer);
  const run: Run = { layer, year, at: sunOf(year), hand, since, sure, see, over: () => over };
  running = run;
  try {
    const playing = still() ? calm(run) : show(run).catch((error) => {
      console.warn(error);
      see("page");
      return calm(run);
    });
    await Promise.race([playing, stopped]);
    if (over) await stopped;
  } finally {
    over = true;
    see("page");
    events.abort();
    free();
    layer.remove();
    pulled.delete(year);
    document.documentElement.style.background = ground;
    running = null;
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

// To make the drawing stops everything for a moment the first time, so it is made when the pointer comes near the sun,
// and kept for a while.
type Stage = { canvas: HTMLCanvasElement; scene: Scene };
let kept: Stage | null = null, keeping = 0;
const KEEP = 60_000; // ms

function make(): Stage {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  return { canvas, scene: new Scene(canvas) };
}
function keep(it: Stage) {
  clearTimeout(keeping);
  kept = it;
  keeping = window.setTimeout(() => { it.scene.end(); kept = null; }, KEEP);
}
/** Makes ready for a show that may come. Until what it returns is called, or for ten seconds, the rest of the page makes
 *  nothing new, as that would hold up the ring. */
export function warm(): () => void {
  if (still() || running) return () => {};
  const free = alone();
  setTimeout(free, 10_000);
  try { keep(kept && !kept.scene.lost ? kept : make()); } catch { /* without WebGL 2 there is a plainer one */ }
  return free;
}
/** The canvas and the drawing on it. It may not be ready to draw yet. */
function stage(at: Sun): Stage {
  clearTimeout(keeping);
  const it = kept && !kept.scene.lost ? kept : make();
  kept = null;
  it.scene.aim(at);
  return it;
}
const sizesOf = (at: Sun, scene: Scene): Sizes => ({ sun: at.r, hole: holeSize(at.r), full: fullSize(at.r), far: scene.far });

/** The words around the ring, which lean towards the sun as it falls. Returns what moves them, and with nothing puts them back. */
function leaning(at: Sun, year: Element): (t?: number) => void {
  const all = [...document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3, p, a, button, span, li)")].filter((e) => {
    if (year.contains(e) || getComputedStyle(e).display === "inline" || ![...e.childNodes].some((n) => n instanceof Text && n.data.trim())) return false;
    const b = e.getBoundingClientRect();
    return b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
  });
  const parts = all.filter((e) => !all.some((o) => o !== e && o.contains(e))).map((e, i) => {
    const b = e.getBoundingClientRect(), x = at.x - b.x - b.width / 2, y = at.y - b.y - b.height / 2, far = Math.hypot(x, y) || 1;
    return { e, was: e.style.translate, x: x / far, y: y / far, near: 1 / (1 + (far / (at.r * 7)) ** 2), i };
  });
  return (t) => {
    const { pull } = live(t ?? 0);
    for (const { e, was, x, y, near, i } of parts) {
      if (t === undefined) { e.style.translate = was; continue; }
      const lean = pull * (6 + 46 * near), shake = 2.2 * pull * pull * (0.4 + near);
      e.style.translate = `${(x * lean + shake * Math.sin(t * 61 + i * 2.1)).toFixed(2)}px ${(y * lean + shake * Math.sin(t * 53 + i * 4.7)).toFixed(2)}px`;
    }
  };
}

const holeSize = (sun: number) => Math.max(8, sun * 0.2); // far too large still, but one that was true could not be seen
const fullSize = (sun: number) => Math.max(1.25 * holeSize(sun), Math.min(innerWidth * 0.13, innerHeight * 0.13));
const sharpest = () => Math.min(2, devicePixelRatio || 1, Math.sqrt(6e6 / (innerWidth * innerHeight)));

async function show(run: Run): Promise<void> {
  const { layer, at, year, hand, see, over } = run;
  const lean = leaning(at, year);
  const { canvas, scene } = stage(at);
  const root = document.documentElement.style, sizes = sizesOf(at, scene);
  const line = words(at, sizes.full), paper = paperOf(year);
  const light = (paper.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((sum, v) => sum + Number(v), 0) > 380;
  const act = (at: number) => pulled.set(year, { ...live(at), hole: pit(at, sizes) });
  let t = 0, waited = 0, letGo = Infinity, scale = sharpest(), slow = 0;
  hand.addEventListener("abort", () => (letGo = performance.now()), { once: true });
  // The pictures of the words are taken twice: as they lean when the sun goes out, and as they are when they come back.
  const jobs: (() => void)[] = [];
  type Step = "no" | "asked" | "done";
  let failed: unknown, first = "no" as Step, again = "no" as Step;
  const take = async (done: () => void) => {
    const shot = await shoot(scale, year, layer);
    jobs.push(() => scene.setSheet(shot), () => scene.setThings(shot, scale), done);
  };
  const fail = (error: unknown) => { failed = error; };
  try {
    await frames((_, passed) => {
      if (failed) throw failed;
      if (over()) return false;
      if (enough(t, Math.min(performance.now(), letGo) - run.since)) run.sure = true;
      t += (Math.min(passed, 60) / 1000) * (run.sure || !hand.aborted ? 1 : -2.5);
      if (t < 0) return false;
      if (scene.lost) throw new Error("solvarv: the graphics were lost");
      // Not ready to go on, it stays at the brink. That is seldom seen.
      if (!scene.ready && t > UNDONE) {
        t = UNDONE;
        if ((waited += passed) > 6000) throw new Error("solvarv: the graphics took too long");
      }
      if (first === "no" && t > FALL - 0.12 && run.sure) {
        first = "asked";
        jobs.push(() => scene.sharpness(scale));
        take(() => {
          first = "done";
          layer.append(canvas, line);
        }).catch(fail);
      }
      if (first !== "done") {
        // The words hold still for their picture. The ring does not.
        if (first === "no") lean(t);
        t = Math.min(t, OPEN);
      }
      if (t > EMPTY + 0.3 && again === "no") {
        again = "asked";
        lean();
        see("covered");
        act(END);
        // The names around the ring are put in their places first.
        requestAnimationFrame(() => requestAnimationFrame(() => take(() => { again = "done"; }).catch(fail)));
      }
      if (again === "asked") t = Math.min(t, RISE - 0.05);
      jobs.shift()?.(); // one heavy job a frame
      if (first !== "done") {
        act(t);
        return true;
      }
      if (again !== "asked") {
        see(t >= BACK ? "page" : t > GONE && t < RISE ? "nothing" : "ring");
        act(t);
      }
      const m = moment(t, sizes);
      root.background = t >= BACK ? "" : night(at, scene.far, m, paper);
      slow = passed > 21 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && scale > 0.6) {
        scene.sharpness((scale *= 0.75));
        slow = 0;
      }
      scene.draw(m, sizes.sun, light);
      line.style.opacity = String(ramp(t, EMPTY + 0.4, EMPTY + 1.1) * (1 - ramp(t, RISE - 0.5, RISE)));
      return t < END;
    });
  } finally {
    lean();
    // One that was let go in time may soon be held again.
    if (!canvas.isConnected && !kept) keep({ canvas, scene });
    else scene.end();
  }
}

/** The colour behind the ring. A part of the page can have its own. */
export function paperOf(e: Element): string {
  const colour = getComputedStyle(e).backgroundColor;
  return /, 0\)$|transparent/.test(colour) && e.parentElement ? paperOf(e.parentElement) : colour;
}

/** The dark behind everything goes out from the sun, and so does the morning. */
export function night(at: Sun, far: number, { uDark, uFront }: { uDark: number; uFront: number }, paper: string): string {
  const morning = uFront >= 0, edge = far * (morning ? uFront * 1.3 - 0.3 : (uDark + 0.6) * 0.62 - 0.3);
  const ends = `${edge.toFixed(0)}px, ${morning ? SPACE : "transparent"} ${(edge + 0.3 * far).toFixed(0)}px`;
  return `radial-gradient(circle at ${at.x}px ${at.y}px, ${morning ? "transparent" : SPACE} ${ends}) ${paper}`;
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
async function calm(run: Run): Promise<void> {
  const { layer, at, hand, over } = run;
  await frames((t) => !run.sure && !hand.aborted && !over() && t < HOLD);
  if ((hand.aborted && !run.sure) || over()) return;
  const r = holeSize(at.r), line = words(at, fullSize(at.r));
  let scene: Scene | undefined;
  layer.style.opacity = "0";
  try {
    const made = stage(at);
    scene = made.scene;
    await frames(() => !over() && !made.scene.ready);
    scene.sharpness(sharpest());
    scene.draw({ ...moment(EMPTY - 0.2, sizesOf(at, scene)), uPage: 0 }, 0, false);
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
