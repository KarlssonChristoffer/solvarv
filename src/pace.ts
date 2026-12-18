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
