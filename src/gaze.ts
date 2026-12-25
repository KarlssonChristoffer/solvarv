import { HIGHEST } from "./tilt.js";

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
  /** If someone else has turned it since it last looked at something by itself. */
  #led = false;
  /** If it was stopped by hand on its way, and looks beside the thing it follows. */
  stopped = false;
  /** How much of the last turn is done, 0 to 1. */
  get done(): number { return this.#turn ? 1 - Math.min(1, Math.abs(this.#off / (this.#turn.from || 1))) : 1; }
  get turning(): boolean { return this.#turn !== null; }

  /** How much further on it looks if it is to stop softly, as a head does. */
  get coast(): number { return this.#speed * 0.36; }

  /** How fast it turns, in turns a second. */
  get speed(): number { return this.#speed; }

  /** A hand takes hold: it stops where it is, and stays so far to the side of what it follows. */
  grab() { this.#grabbed = true; }
  /** It may go on to what it looks at, after a hand has stopped it. */
  resume() { this.#again = true; }

  /** Someone else turns it: it looks that way, and that fast on. */
  led(look: number, speed: number) {
    this.look = this.#at = look;
    this.#speed = this.#pace = speed;
    this.#off = 0;
    this.#turn = null;
    this.stopped = this.#grabbed = this.#again = false;
    this.#led = true;
  }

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
      this.#grabbed = this.#again = this.#led = false;
      return false;
    }
    // The same way under another name, as when a sun that was waited for is there, is no turn.
    const other = key !== this.#key && Math.abs(half(way - this.#way)) > 0.002;
    this.#key = key;
    this.#way = way;
    if (this.#led) {
      // Back to what it looks at from wherever it was left, at the speed it had.
      this.#led = this.#grabbed = this.#again = false;
      if (Math.abs(half(this.look - way)) > 1e-4 || Math.abs(this.#speed) > 1e-3) this.#set(half(this.look - way), this.#speed, along);
    } else if (this.#grabbed) {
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

/** Where a look round is: which way in turns from north through east, 0 to 1, how high up its middle is, in picture heights from the water at
 *  one's feet, where the horizon is at 0.36 and straight up is at 1.96, and how many times larger things are, 1 to `NEAREST`. */
export type Peeking = { turn: number; up: number; zoom: number };
/** How far in one can zoom. */
export const NEAREST = 8;
/** How hard the look is drawn to where it was asked to be, a second, and to a place far round, and how fast it turns there at most and
 *  gathers speed, in turns a second. */
const DRAWN = 11, FAR_DRAWN = 3, FASTEST = 0.24, GATHERS = 0.45;
/** A turn asked for that is further than this in one go is a way to go and not a hand that pulls. */
const FAR_ROUND = 0.08;

/** A look round while the time is held: it goes softly to where it was asked to be, and never past it.
 *
 *  The turn, the height and how much of the picture is seen (one over the zoom) are drawn along by the same spring. So a
 *  place that is asked to stay under the pointer while one zooms stays there all the way, and not only at the end. */
export class Peek {
  /** If one looks round now. When it ends the zoom still goes softly out. */
  on = false;
  /** Which way it looks, in turns that go on past a whole one. Not a number until the camera has looked some way. */
  turn = NaN;
  /** How high the middle of what is seen is, in picture heights, and how much of a picture height is seen, across and up. */
  up = 0.5;
  size = 1;
  /** How fast it turns, in turns a second. */
  speed = 0;
  #paces = [0, 0];
  #to = { turn: NaN, up: 0.5, size: 1 };
  #far = false;
  /** How high the middle is when the camera looks by itself. */
  #home = 0.5;

  /** Asks for another place. What is left out stays as it was asked for last. A value that is no number is left out. */
  ask(to: Partial<Peeking>) {
    const fine = (v: number | undefined): v is number => v !== undefined && Number.isFinite(Number(v));
    if (fine(to.turn)) {
      const was = Number.isNaN(this.#to.turn) ? this.turn : this.#to.turn;
      // The short way round from where it is on its way to, so it never turns back at north.
      this.#to.turn = Number.isNaN(was) ? Number(to.turn) : was + half(Number(to.turn) - was);
      if (Math.abs(this.#to.turn - was) > FAR_ROUND) this.#far = true;
    }
    if (fine(to.zoom)) this.#to.size = 1 / Math.min(NEAREST, Math.max(1, Number(to.zoom)));
    if (fine(to.up)) this.#to.up = Number(to.up);
    this.#to.up = this.#inside(this.#to.up, this.#to.size);
  }
  /** Begins, from the way the camera looks and the speed it turns with. */
  begin(look: number, speed: number) {
    this.on = true;
    this.turn = look;
    this.speed = speed;
    // A camera that was turning comes softly to rest a little further on.
    this.#to.turn = look + speed / DRAWN;
    this.#far = false;
    this.#to.up = this.#inside(this.up, this.size);
    this.#to.size = this.size;
  }
  /** Ends: it zooms out, and the turn is the camera's again. */
  end() {
    this.on = this.#far = false;
    this.#to = { turn: NaN, up: this.#home, size: 1 };
  }
  /** The camera tilts by itself, with the middle of what it sees so high. While one looks round it does not matter. On the way back it is gone along with. */
  tilts(home: number) {
    if (!this.on) {
      this.up += home - this.#home;
      this.#to.up = home;
    }
    this.#home = home;
  }
  /** The camera has a way to look, which it did not have when this began. */
  from(look: number) {
    if (!Number.isNaN(this.turn)) return;
    this.turn = look;
    if (Number.isNaN(this.#to.turn)) this.#to.turn = look;
    else this.#to.turn = look + half(this.#to.turn - look);
  }
  /** `passed` seconds go by. `quiet` goes there at once. True while there is more to come. */
  step(passed: number, quiet: boolean): boolean {
    const to = this.#to;
    if (quiet) {
      if (this.on) this.turn = to.turn;
      this.up = to.up;
      this.size = to.size;
      this.speed = this.#paces[0] = this.#paces[1] = 0;
      this.#far = false;
      return false;
    }
    // In short steps, so a slow frame cannot make it overshoot.
    for (let t = Math.min(passed, 0.1); t > 1e-9; t -= 1 / 240) {
      const h = Math.min(t, 1 / 240);
      if (this.on) {
        const left = to.turn - this.turn;
        if (this.#far && Math.abs(left) < 0.004) this.#far = false;
        const k = this.#far ? FAR_DRAWN : DRAWN;
        let gain = k * k * left - 2 * k * this.speed;
        if (this.#far && gain * left > 0) gain = Math.sign(gain) * Math.min(Math.abs(gain), GATHERS);
        this.speed += gain * h;
        if (this.#far) this.speed = Math.sign(this.speed) * Math.min(Math.abs(this.speed), Math.max(FASTEST, Math.abs(this.speed) - GATHERS * h));
        this.turn += this.speed * h;
      }
      this.#paces[0]! += (DRAWN * DRAWN * (to.up - this.up) - 2 * DRAWN * this.#paces[0]!) * h;
      this.up += this.#paces[0]! * h;
      this.#paces[1]! += (DRAWN * DRAWN * (to.size - this.size) - 2 * DRAWN * this.#paces[1]!) * h;
      this.size += this.#paces[1]! * h;
    }
    // They come to rest together, so that the place under the pointer does not slip at the end.
    const gap = Math.max(Math.abs(to.size - this.size), Math.abs(to.up - this.up), this.on ? Math.abs(to.turn - this.turn) : 0);
    const pace = Math.max(Math.abs(this.#paces[0]!), Math.abs(this.#paces[1]!), this.on ? Math.abs(this.speed) : 0);
    const more = gap > 2e-6 || pace > 2e-5;
    if (!more) {
      this.size = to.size;
      this.up = to.up;
      if (this.on) {
        this.turn = to.turn;
        this.speed = 0;
      }
      this.#paces = [0, 0];
    }
    this.size = Math.min(1, Math.max(1 / NEAREST, this.size));
    // The frame never leaves the picture, on the way there either.
    this.up = this.#inside(this.up, this.size);
    if (this.on) {
      // After many turns it starts again from near 0, as the camera does.
      if (Math.abs(this.turn) > 16) {
        const round = Math.round(this.turn);
        this.turn -= round;
        to.turn -= round;
      }
    }
    return more;
  }
  /** The nearest place for the middle of what is seen that keeps all of it between the water at one's feet and straight up, or as far up as
   *  the camera looks by itself. */
  #inside(up: number, size: number): number { return Math.min(Math.max(HIGHEST, this.#home + 0.5) - size / 2, Math.max(size / 2, up)); }
  /** Where it is, as those who ask are told. */
  get at(): Peeking {
    const turn = Number.isNaN(this.turn) ? this.#to.turn || 0 : this.turn;
    return { turn: ((turn % 1) + 1) % 1, up: this.up, zoom: 1 / this.size };
  }
}

