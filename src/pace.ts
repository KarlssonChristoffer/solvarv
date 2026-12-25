// How sharp a picture can afford to be. Late frames alone prove nothing: the screen may be slow to
// save power, or the page busy with something else. The picture only gives way when frames are late
// and the graphics card was at work on it for most of the wait.

/** The share of full sharpness at each step. Each step down is about 30 % less to paint. */
export const STEPS = [1, 0.84, 0.71, 0.6, 0.5];
/** Sixty pictures a second are enough, also on a screen that can show more. */
export const FULL = 1000 / 60;
/** A quiet sky gets thirty. */
export const REST = 1000 / 30;

const PAUSE = 250; // a longer frame counts for no more time than this
const FRAMES = 24;
const FEWEST = 5;
const WARM = 800;
const WAIT = 8_000;
const LONGEST = 1_024_000;
const REGRET = 300_000;

export type Pace = {
  step: number;
  /** How long there has been room for the next step up, and how long that must last, in ms. */
  room: number;
  wait: number;
  /** Time since the last step up. */
  raised: number;
};
export const START: Pace = { step: 0, room: 0, wait: WAIT, raised: Infinity };

/** The decision, from what was typical over a while: the time between frames, the time the graphics
 *  card worked on one, the time a frame was meant to take, and how long that while was. All in ms. */
export function judge(was: Pace, gap: number, work: number, goal: number, span: number): Pace {
  const raised = was.raised + span;
  const cost = (step: number) => work * (STEPS[step]! / STEPS[was.step]!) ** 2;
  if (gap > goal * 1.25 && work > gap * 0.6) {
    if (was.step === STEPS.length - 1) return { ...was, room: 0, raised };
    const next = was.step + 1;
    // A step up that did not last is tried again later and later, so it never goes back and forth.
    const wait = was.raised < REGRET ? Math.min(LONGEST, was.wait * 2) : was.wait;
    return { step: cost(next) > goal && next < STEPS.length - 1 ? next + 1 : next, room: 0, wait, raised: Infinity };
  }
  const room = was.step && gap < goal * 1.25 && cost(was.step - 1) < goal * 0.7 ? was.room + span : 0;
  return room < was.wait ? { ...was, room, raised } : { step: was.step - 1, room: 0, wait: was.wait, raised: 0 };
}

const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!;

/** Gathers frames until there are enough to judge by. One slow frame never counts for anything. */
export class Pacer {
  #pace = START;
  #age = 0;
  #span = 0;
  #gaps: number[] = [];
  #goals: number[] = [];
  #works: number[] = [];

  get share() { return STEPS[this.#pace.step]!; }

  /** The graphics card was at work on a frame for at least this long. */
  worked(ms: number) { this.#works.push(ms); }

  frame(gap: number, goal: number) {
    if (gap <= 0) return;
    const span = Math.min(PAUSE, gap);
    // The first moments are spent on building, not on drawing.
    if ((this.#age += span) < WARM) return this.#clear();
    this.#gaps.push(gap);
    this.#goals.push(goal);
    this.#span += span;
    if (this.#works.length < 3 || this.#gaps.length < FEWEST || (this.#gaps.length < FRAMES && this.#span < 600)) return;
    this.#pace = judge(this.#pace, middle(this.#gaps), middle(this.#works), middle(this.#goals), this.#span);
    this.#clear();
  }
  #clear() {
    this.#gaps = [];
    this.#goals = [];
    this.#works = [];
    this.#span = 0;
  }
}

// ---- What is built when ----
//
// A picture is drawn by many programs, and where a browser builds them one at a time each is a pause of up to a second or two in
// everything that moves. So the first picture waits for no more than what it shows, and the rest is built while nothing goes on.

/** A part of a picture that has no program yet. `need`: the picture is not whole without it. `idle`: it is not in sight just now.
 *  `passing`: nobody misses it, as it comes and goes by itself, as birds do, or is a sliver at the edge. */
export type Part = { need?: boolean; idle?: boolean; passing?: boolean };
/** What goes on, with times in ms. */
export type Moment = {
  /** If the first picture has been drawn, and if a still picture lies over it, so that nobody sees it stand still. */
  opened: boolean;
  covered: boolean;
  /** If building disturbs nothing: nothing on the page moves, or the browser builds on the side. */
  free: boolean;
  /** Since something was last on its way somewhere, such as the sun or the camera. */
  rest: number;
  /** Since a program was last being built. */
  since: number;
  /** How long that one took. */
  took: number;
  /** For how long a part that is in sight has been missing. */
  lacked: number;
};
/** If the first picture is to wait for a part. */
export const waitsFor = (part: Part) => !!part.need && !part.idle && !part.passing;

/** What nobody waits for is built this many times as long after the last one as that one took, so that a picture left alone goes on
 *  nearly all of the time, whether the computer is fast or slow. */
const REPOSE = 6;

/** Which of the missing parts to build now, or -1 for none yet. */
export function nextPart(parts: readonly Part[], at: Moment): number {
  if (!at.opened) return parts.findIndex(waitsFor);
  const first = parts.findIndex(waitsFor);
  // Some frames are drawn between two of them, so that the picture goes on in small steps and does not stop.
  if (first >= 0) return at.free || at.covered || at.since >= 250 ? first : -1;
  const whole = parts.findIndex((p) => !p.idle && !p.passing);
  // The still picture does not lie on for what nobody misses.
  if (at.covered && whole < 0) return -1;
  // It can come a moment late, but not in the middle of a sunset, unless that goes on and on.
  if (whole >= 0) return at.free || at.covered || (at.since >= 250 && (at.rest >= 300 || at.lacked >= 3000)) ? whole : -1;
  if (!at.free && (at.since < Math.max(900, at.took * REPOSE) || at.rest < 1200)) return -1;
  // First what the picture is not whole without when the camera turns that way, then what flies past, then what may never come.
  const needed = parts.findIndex((p) => p.need), passing = parts.findIndex((p) => !p.idle);
  return needed >= 0 ? needed : passing >= 0 ? passing : parts.length ? 0 : -1;
}
