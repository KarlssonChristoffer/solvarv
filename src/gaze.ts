/** Turns from -0.5 to 0.5: the short way round. */
const half = (turns: number) => turns - Math.round(turns);

/** The way a camera looks, in turns, and the one way it has of turning to look at something else.
 *
 *  It looks at one thing at a time. What it looks at may move, and then it follows. When it is given
 *  another thing it makes one turn there from where it is looking just then, the short way round:
 *  slowly off, or on from the speed it already has, and slowly in. What is left of the turn is kept as
 *  how far off the thing it still is, so nothing that is swapped or stopped can make it jump. */
export class Gaze {
  /** The way it looks. It goes on past a whole turn. */
  look = NaN;
  /** The thing it looks at, and the way that is. */
  #key = "";
  #way = NaN;
  /** The same way as it is followed, a little behind while it moves. */
  #at = NaN;
  /** How far off that it looks, and how fast that changes, in turns a second. */
  #off = 0;
  #pace = 0;
  /** The turn it is on: how far off it was and how fast it went when it set out, and how long it has taken and takes, in seconds. */
  #turn: { from: number; pace: number; at: number; long: number } | null = null;
  #speed = 0;
  #grabbed = false;
  #again = false;
  /** If it was stopped by hand on its way, and looks beside the thing it follows. */
  stopped = false;
  /** How much of the last turn is done, 0 to 1. */
  get done(): number { return this.#turn ? 1 - Math.min(1, Math.abs(this.#off / (this.#turn.from || 1))) : 1; }
  get turning(): boolean { return this.#turn !== null; }

  /** How much further on it looks if it is to stop softly, as a head does. */
  get coast(): number { return this.#speed * 0.36; }

  /** A hand takes hold: it stops where it is, and stays so far to the side of what it follows. */
  grab() { this.#grabbed = true; }
  /** It may go on to what it looks at, after a hand has stopped it. */
  resume() { this.#again = true; }

  /** `passed` seconds go by while it looks at `key`, which is `way`. `fixed` says that it stands still.
   *  `along` is the side to go round, 1 or -1, when both are about as long. `close` keeps closer to what moves. True while there is more to come. */
  step(passed: number, key: string, way: number, { fixed = false, close = false, quiet = false, along = 0 } = {}): boolean {
    if (quiet || Number.isNaN(this.look)) {
      this.look = this.#at = way;
      this.stopped = false;
      this.#key = key;
      this.#way = way;
      this.#off = this.#pace = this.#speed = 0;
      this.#turn = null;
      this.#grabbed = this.#again = false;
      return false;
    }
    // The same way under another name, as when a sun that was waited for is there, is no turn.
    const other = key !== this.#key && Math.abs(half(way - this.#way)) > 0.002;
    this.#key = key;
    this.#way = way;
    if (this.#grabbed) {
      // Only out of a turn, or off something it no longer looks at. Else it goes on following.
      if (this.#turn || this.stopped || other) {
        const off = half(this.look - way);
        this.stopped = Math.abs(off) > 0.01;
        this.#beside(this.stopped ? off : 0);
      }
      this.#pace = 0;
      this.#turn = null;
      this.#again = false;
    } else if (other || (this.#again && this.stopped)) this.#set(half(this.look - way), fixed ? this.#speed : this.#pace, along);
    this.#grabbed = this.#again = false;

    const turn = this.#turn;
    if (turn) {
      // After a picture that took long it goes on from where it was, and does not skip what was not seen.
      const time = Math.min(passed, 1 / 30);
      const u = (turn.at = Math.min(1, turn.at + time / turn.long)), v = turn.pace * turn.long;
      const was = this.#off;
      // The curve of the fifth power that leaves with that speed and comes to rest without a jerk.
      this.#off = u >= 1 ? 0 : (1 - u) ** 3 * (turn.from * (1 + 3 * u + 6 * u * u) + v * (u + 3 * u * u));
      if (time > 0) this.#pace = (this.#off - was) / time;
      if (u >= 1) {
        this.#turn = null;
        this.#pace = 0;
      }
    }
    const left = half(way - this.#at);
    this.#at += Math.abs(left) < 1e-4 ? left : left * (1 - Math.exp(-passed * (close ? 60 : 12)));
    const before = this.look;
    this.look = this.#at + this.#off;
    if (passed > 0) this.#speed = (this.look - before) / passed;
    // After many turns it starts again from near 0: the land is the same, and only what drifts jumps.
    if (Math.abs(this.look) > 16) {
      const round = Math.round(this.look);
      this.look -= round;
      this.#at -= round;
    }
    return this.#turn !== null || Math.abs(left) >= 1e-4;
  }
  /** It is so far off what it follows, and looks where it did. */
  #beside(off: number) {
    this.#off = off;
    this.#at = this.look - off;
  }
  #set(from: number, pace: number, along: number) {
    // Right behind, both ways round are as short.
    if (Math.abs(from) > 0.45 && along && Math.sign(from) === along) from -= along;
    this.stopped = false;
    this.#beside(from);
    // Unhurried, and longer the further round it is, so the land never streaks past.
    let long = 0.9 + 2.3 * Math.min(1, Math.abs(from) * 2);
    // Already on its way there it comes in without going past.
    if (pace * from < 0) {
      long = Math.max(0.35, Math.min(long, (2.5 * Math.abs(from)) / Math.abs(pace)));
      pace = Math.sign(pace) * Math.min(Math.abs(pace), (2.5 * Math.abs(from)) / long);
    }
    this.#turn = { from, pace, at: 0, long };
    this.#pace = pace;
  }
}
