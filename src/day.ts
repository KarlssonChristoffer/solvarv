import { css, still } from "./element.js";
import { Feed, stormNow, type Weather } from "./live.js";
import { size, turn, type GL, type Program } from "./gl.js";
import { grounds, Survey } from "./ground.js";
import { moonAt, moonLight } from "./luna.js";
import { SolvarvPicture } from "./picture.js";
import { auroraAt, auroraForm, type AuroraSight } from "./oval.js";
import { airAt, airOf, between, dice, type Air } from "./air.js";
import { birdsAt } from "./birds.js";
import { BACK, CAMP, FALLING, FAR, FLOCK, GROVE, HEAVENS, HOMEFRONT, HOMELAND, LANDSCAPE, LIGHTS, NEAR } from "./scene-day.js";
import { FLAKES } from "./scene-fall.js";
import { DAY, altitudes, clockTime, duration, isoDay, parseDay, solarDay, summerTime, sunDay, wallClock, warmth, type SunDay } from "./sun.js";

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
/** Days in a year, on average. */
const YEAR = 365.2425;
/** How many days are taken together for the weather while the days go by fast, where each lies,
 *  -1 to 1 across them, and how much it counts: the middle most, so a day comes and goes gently. */
const AROUND = 15;
const TENT = (() => {
  const all = Array.from({ length: AROUND }, (_, i) => (i / (AROUND - 1)) * 2 - 1);
  const total = all.reduce((sum, at) => sum + 1 - Math.abs(at) * 0.94, 0);
  return all.map((at) => [at, (1 - Math.abs(at) * 0.94) / total] as const);
})();
/** The sun's height at a minute, between the heights a day's curve has every quarter of an hour, so
 *  what goes by it moves on smoothly instead of a step every quarter. */
const heightAt = (curve: Float32Array, minute: number) => {
  const at = (Math.min(1440, Math.max(0, minute)) / 1440) * (curve.length - 1);
  const i = Math.min(curve.length - 2, Math.floor(at));
  return curve[i]! + (curve[i + 1]! - curve[i]!) * (at - i);
};

const surveys = new WeakMap<GL, Survey>();
/** Picture heights once round the horizon, as `ROUND` in the scene: how wide the camera sees. */
const ROUND = 6.4;
/** How far round from north the headland and its trees reach, in turns, as in the scene. */
const HOME_REACH = 0.29;
/** How many minutes a drag the width of the picture moves the time: under half a day, so it is calm to steer. */
const DRAG = 600;
/** How long the camera takes at least to turn a part of the way round, in seconds: unhurried, so the land never streaks past. */
const unhurried = (turns: number) => 0.9 + 3.6 * Math.abs(turns);
/** Slowly off, quickest halfway and slowly in, 0 to 1. */
const smooth = (w: number) => w * w * w * (w * (6 * w - 15) + 10);
/** How long a trip to a date that many days off takes, in seconds: longer the further it is. */
const tripFor = (days: number) => Math.min(2.6, Math.max(0.45, 0.14 * Math.sqrt(days)));
/** From 0 to 1, setting off as fast as `lead` says, 0 from rest, and coming gently to rest without going past. */
const along = (t: number, lead: number) => (t >= 1 ? 1 : lead * t * (1 - t) ** 2 + t * t * (3 - 2 * t));
/** The nearest way round from one way to another, in turns, -0.5 to 0.5. */
const half = (turns: number) => turns - Math.round(turns);
/** A date more days off than this is a trip there, and not followed closely. */
const FAR_OFF = 10;
/** How long a day takes to roll by on the way to one near it, in seconds, and how much of the wind of all those hours the clouds take. */
const ROLL = 1.8, STREAM = 0.3;
/** In how many parts the way round is timed, and how much longer dusk and dawn take there than the day and the night,
 *  most of all while the sun sets or rises, when the clouds lose or catch its light. */
const PARTS = 96, LINGER = 2.5;
/** The way to something in the sky, 0 to 1 round from north through east, from its hour angle in
 *  radians (0 when it is highest) and its declination, seen from latitude `lat` in radians. */
const bearing = (hour: number, declination: number, lat: number) =>
  (((0.5 + Math.atan2(Math.sin(hour), Math.sin(lat) * Math.cos(hour) - Math.cos(lat) * Math.tan(declination)) / (2 * Math.PI)) % 1) + 1) % 1;
/** Back and forth from 0 to 1 over `days`. */
const sway = (day: number, days: number) => Math.abs((((day / days) % 1) + 1) % 1 * 2 - 1);
/** As many birds as the picture can draw at once. */
const BIRDS = 16;

/** What the camera looks at on a date at a minute: the way it faces, in turns, how far it is turned to the moon and
 *  the way round to that from the sun, and if it looks at the northern lights, 0 or 1. */
type View = { facing: number; moon: number; way: number; lights: number };

/** What the time on show is, sent with `solvarv-time`. */
export type DayTime = {
  /** The minute of the day on the wall, 0 to 1439. */
  minute: number;
  /** If it is running through the day by itself. */
  playing: boolean;
  /** If it was dragged or played to, and not asked for with `time`. */
  held: boolean;
};

/** One day as a landscape, seen by a camera that turns to follow the sun. Across is the way one
 *  looks, with north, east, south and west where they are, so the sun rises, stands and sets where it
 *  really does that day at that place: in winter the camera hardly turns, at midsummer it goes most
 *  of the way round. Drag across it to set the time, and it stays there. A mouse that moves over it
 *  moves the eye a little, as a head moves, so what is near slides in front of what is far. When it is dark the northern
 *  lights stand where a storm of strength `kp` puts them. Birds fly by day: skeins of geese in spring
 *  and autumn, swifts on summer evenings, and a gull or a raven now and then. It is drawn in winter time all year, so that
 *  the light does not jump when the clocks change. Times that are written out are those on the wall.
 *
 * @tag solvarv-day
 *
 * @attr {string} date - The day, such as `2026-12-14`. Default today at the place.
 * @attr {string} time - `17:30`, or `noon` for when the sun is highest. Default a little before sunset.
 * @attr {boolean} now - Follows the clock.
 * @attr {boolean} live - Today gets the clouds, the rain or snow, the wind and the snow on the ground that are there now, from Open-Meteo, and the storm NOAA measured last.
 * @attr {string} kp - Strength of the solar storm, 0 to 9, or `live` for the one NOAA measured last. Default made up from the date.
 * @attr {number} ceiling - How high in the picture the midsummer sun goes, 0.5 to 0.97. Default 0.93.
 *
 * @cssprop [--solvarv-height=auto] - Height of the picture. Without it, the width sets it.
 * @cssprop [--solvarv-radius=14px] - Corner radius.
 *
 * @fires solvarv-weather - When it has new weather to draw, with the weather in `event.detail`.
 * @fires {CustomEvent<DayTime>} solvarv-time - The time on show changed.
 * @fires {CustomEvent<AuroraSight>} solvarv-aurora - What can be seen of the northern lights changed. `detail` is `sight`.
 *
 * @csspart scene - The picture and its text.
 * @csspart times - Sunrise and sunset.
 * @csspart time - The time pointed at.
 * @csspart moon-path - The moon's way across the sky, drawn while the picture is turned to the moon.
 * @csspart moon - The moon's name under it, then.
 * @csspart sun - The sun's name at the edge it is behind, then.
 */
export class SolvarvDay extends SolvarvPicture {
  static override observedAttributes = [...SolvarvPicture.observedAttributes, "date", "time", "now", "ceiling", "live", "kp"];
  protected readonly scene = LANDSCAPE;
  /** The sky is three pictures of its own under this one, the far shores in the last, the near point a fourth, the headland to the north two more (its ground and forest, and its pines and grass in front), the camp there and what grows round it two, the northern lights one on the nights that have them, and the birds one more while any are in sight. */
  protected override under() {
    // The storm drawn, which is on its way to the one asked for, decides, so the lights fade and do not go out at once.
    const kp = Math.max(this.kp, this.#oval?.kp ?? 0);
    const { needs } = auroraAt(this.lat, this.lon, kp);
    const night = Number.isNaN(this.#altitude) ? this.sight.dark : this.#altitude < -4;
    const away = Math.abs(this.#across(0) - 0.5) > 0.55 + (HOME_REACH * ROUND) / this.#aspect();
    return [
      { as: "uGlow", scene: night && needs <= 9 && kp > needs - 1.2 ? LIGHTS : null },
      { as: "uBack", scene: BACK, need: true },
      { as: "uClear", scene: HEAVENS, need: true },
      { as: "uSky", scene: FAR, need: true, mips: true },
      { as: "uNear", scene: NEAR, need: true },
      // The headland is to the north, and is not drawn while one looks away from it.
      { as: "uHome", scene: HOMELAND, need: true, idle: away },
      // Its pines and grass are a picture of their own, so that neither program takes long to build.
      { as: "uFront", scene: HOMEFRONT, need: true, idle: away },
      // The camp on it, and what grows round it, come a moment after the rest, the first time: the
      // picture does not wait for them. The camp's fire lights the headland, so it reads the two before it.
      { as: "uCamp", scene: CAMP, idle: away },
      { as: "uGrove", scene: GROVE, idle: away },
      { as: "uFowl", scene: this.#birds ? FLOCK : null },
    ];
  }
  /** Fog, rain, snow and lightning are laid over the picture on the days that have them. */
  protected override over() {
    const { air } = this.#around(this.weather, this.#now, 0);
    const now = (i: number, of: number[], goal: number[]) => Math.max(of[i]!, goal[i]!) > 0.003;
    const falls = now(1, this.#kind, air.kind) || now(0, this.#fall, air.fall) || now(1, this.#fall, air.fall) || now(3, this.#kind, air.kind);
    return falls ? { as: "uScene", scene: FALLING } : null;
  }
  protected readonly sharpest: number = 1.5;
  /** How much of the sun's path is drawn, 0 to 1. */
  protected readonly path: number = 1;
  /** If the time can be set by dragging and with the keys. */
  protected readonly touch: boolean = true;
  /** If the camera turns to the moon when the night is dark and the moon is up. */
  protected readonly seeksMoon: boolean = true;

  #day = NaN;
  #minute = NaN;
  #pace = 0;
  #held: number | null = null;
  /** If a pointer is pulling the time along just now: then the time keeps up with it more closely. */
  #pulled = false;
  #playing = 0;
  #said = "";
  #cloud = NaN;
  #rush = 0;
  #feed = new Feed(this);
  /** The last picture was drawn out of sight. */
  #hid = true;
  /** How white the ground is drawn, 0 to 1. */
  #white = NaN;
  #told: Weather | null = null;
  /** How white the ground is where the weather is known, 0 to 1, once it is. */
  #snow = NaN;
  #fall = [0, 0, 0.3, -1]; // rain, falling snow and wind, 0 to 1, and which way the wind goes across the picture
  #deck = [NaN, 0, 0]; // low, middle and high clouds, 0 to 1
  #kind = [0, 0, 0, 0]; // towering heaps, a thunderhead, small clouds in rows and fog, 0 to 1
  #drift = 0;
  /** How far the hours on show have carried the low clouds and the high ones, and changed their shapes. */
  #roam = [0, 0, 0];
  #hourWas = NaN;
  #swim = [0, 0]; // how far the wind has carried the waves, east and north
  #gusts = [0, 0, 0]; // how far sideways the gusts in what falls, the curtains of rain and the swirls of snow have gone, each round the noise's 256 squares
  #blown = 0; // how far the wind has carried the snowflakes sideways
  #waves = [0, 0, 0, 0]; // how far the swell, the waves, the small waves on them and the gusts over the land have run, each round the noise's 256 squares. The picture reads the first and the last: its waves lie on the lake and follow #swim
  #left = 0;
  #storm: number | null = null;
  #asked = false;
  #oval: { kp: number; away: number; wide: number } | null = null;
  #altitude = NaN;
  #sent = "";
  #timed = "";
  #brush: Program | null = null;
  /** The way the camera faces, in turns from north through east. It goes on past a whole turn. */
  #look = NaN;
  /** How far to the side of the middle the sun is held, in parts of the picture's width. */
  #lean = 0;
  #leaning = 0;
  /** How far the eye has moved with the pointer, -1 to 1 to the right and up, and where it is on its way to. */
  #head = [0, 0];
  #headTo = [0, 0];
  /** How fast the eye is moving, in the same measure a second. */
  #headSpeed = [0, 0];
  /** Follows a mouse over the picture, wherever on the page it is listened for, as other things may lie over the picture. */
  #follow = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !this.touch) return;
    const box = this.root.querySelector(".scene")?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return;
    const x = ((e.clientX - box.left) / box.width) * 2 - 1, y = 1 - ((e.clientY - box.top) / box.height) * 2;
    const to = Math.abs(x) > 1 || Math.abs(y) > 1 || still() ? [0, 0] : [x, y];
    if (to[0] === this.#headTo[0] && to[1] === this.#headTo[1]) return;
    this.#headTo = to;
    this.wake();
  };
  #leave = () => {
    if (!this.#headTo[0] && !this.#headTo[1]) return;
    this.#headTo = [0, 0];
    this.wake();
  };
  /** While the time is pulled by hand: 1 to stay on the moon, 0 to stay on the sun, -1 when it is not pulled. */
  #kept = -1;
  /** How far the camera has turned from the sun to the moon, 0 to 1. */
  #moonward = 0;
  /** The same as the eye has it: slowly off, quickest halfway and slowly in, so the turn never starts or ends with a jerk. */
  get #over() { return smooth(this.#moonward); }
  /** How long ago the time was let go of, in seconds, and if the picture is bound for the moon: there already, on its way, or about to turn. */
  #rested = Infinity;
  #bound = false;
  /** How much the northern lights hold the camera, 0 to 1, and the side the moon was last turned to by. */
  #lit = 0;
  /** How far the camera has turned to the northern lights, 0 to 1. */
  #north = 0;
  /** How much of a rainbow there is, for how long the weather has been right for one, and how far the camera has turned to look at it. */
  #bow = 0;
  #bowFor = 0;
  #glance = 0;
  #side = 0;
  /** The moon's way across the sky round the time on show, a point every ten minutes, and what it was worked out for. */
  #track: { up: number; turns: number }[] = [];
  #tracked = "";
  /** How fast the date goes by, in days a second: evened out, and as it was in the last frame. */
  #rate = 0;
  #speed = 0;
  /** The time is on its way over midnight to the next date, or the one before, and the date on show changes when it is there. */
  #passing = false;
  /** How many days the sun's path is still behind the date, after midnight was passed. */
  #lag = 0;
  /** How many days further on the weather is than the date and the time say. Where the time starts over
   *  at midnight on the same date, as in a day that is played round, the weather does not jump with it:
   *  it finds its way back to the date's own. */
  #astray = 0;
  /** A trip to a date far off: where it began and ends, how far through its time it is, 0 to 1, how
   *  long it takes in seconds, how fast it set off, and the weather it set off in. */
  #trip: { from: number; to: number; at: number; long: number; lead: number; cloud: number; fall: number[]; deck: number[]; kind: number[] } | null = null;
  /** A day that rolls by, on the way to a date near this one: the sun goes once round, out of the picture
   *  on the one side and in again on the other, the clouds stream by, and when it is back in its place
   *  the next day is there. The camera stays. It has the date it goes to, the minutes it goes from and
   *  to and is at, how far through its time it is, 0 to 1, how far it has come, how long it takes in seconds, how
   *  fast it set off and goes, in minutes a second, how much of its time each part of the way is over
   *  by, as the sun is slower through dusk and dawn, so their light is seen, the moments and the days of the sun's path it goes between, where it ends, and the
   *  weather it set off in. Once it is `free`, as when more dates follow fast, only the sun goes on. */
  #roll: { day: number; from: number; to: number; now: number; at: number; come: number; long: number; lead: number; pace: number; by: number[]; began: number; ends: number; sun: number; end: number; free: boolean;
    cloud: number; fall: number[]; deck: number[]; kind: number[]; white: number } | null = null;
  /** The date that was asked for last, and for how long, in seconds. */
  #dated = NaN;
  #since = Infinity;
  /** How long nothing has been on its way anywhere, in seconds, and if what other days and nights need is there. */
  #idle = 0;
  #stocked = false;
  /** Where the camera is on its way to, and how far that was off when the day began to roll, in turns. */
  #facing = NaN;
  #swing = 0;
  /** A turn of the camera to what there is to look at on a date and at a minute it is on its way to. It is one
   *  turn, one way, from where it faces to where it ends, whatever the sun, the moon and the northern lights do
   *  meanwhile. It has the way it ends facing, how far from that it set off, how far it was turned to the moon and
   *  to the lights then and will be, how far through its time it is, 0 to 1, how long it takes in seconds, how fast
   *  it set off, and for how long it has waited for the date and the time to be there too. */
  #turning: { day: number; minute: number; view: View; swing: number; moon: number; north: number; at: number; long: number; lead: number; late: number } | null = null;
  /** What is left of a turn that was broken off, or that what it looked at moved away from: it is made good gently. */
  #rest = { from: 0, at: 1, long: 1, lead: 0 };
  /** How fast the camera turns, in turns a second. */
  #turnPace = 0;
  /** A day rolled by, or a turn was made, in the last frame, and the side the northern lights were looked for on. */
  #busy = false;
  #lightSide = NaN;
  /** The way round from the sun to the moon that the camera goes by, in turns. */
  #way = NaN;
  /** Where in the nights it is, in days from a noon, and the day and the time from noon it was worked out from last. */
  #nightAt = NaN;
  #was = [NaN, NaN];
  /** Where the clouds are, as two numbers for the sky, how fast that moves, and how much they are
   *  blurred into a veil, 0 to 1, while they move far. */
  #spot = [NaN, NaN];
  #spotPace = [0, 0];
  #veil = 0;
  /** How far from their day's own places the clouds are left, and if the days have carried them. */
  #shift = [0, 0];
  #carried = false;
  /** If the date has gone by fast, so its own night is to come when it is at rest. */
  #settle = false;
  /** How long the date has been at rest or nearly, in seconds. */
  #calm = Infinity;
  /** If the days go by fast, or did a moment ago: a drag that turns back is not a rest. */
  get #rushing() { return this.#calm < 0.3; }
  /** The night whose northern lights are drawn, how much of them shows while one night gives way
   *  to the next, 0 to 1, and their shape: rays, folds and patches. */
  #night = NaN;
  #glow = 1;
  #form = [0, 0, 0];
  /** The birds in the picture, as the scene takes them, and how many. */
  #bird = new Float32Array(BIRDS * 4);
  #wing = new Float32Array(BIRDS * 4);
  #birds = 0;

  /** "2026-12-14". Without it: today at the place. */
  get date(): string {
    const day = parseDay(this.getAttribute("date") ?? "");
    return isoDay(Number.isFinite(day) ? day : wallClock(Date.now(), this.timezone).day);
  }
  set date(v: string | null) {
    if (v === null) this.removeAttribute("date");
    else this.setAttribute("date", v);
  }

  /** The weather it draws: clouds, rain, falling snow, wind, and snow on the ground. Set it to your own, `{ cloud: 0.8, rain: 2 }`,
   *  and every date is drawn with it. With `live` it is what Open-Meteo says, and only today is drawn
   *  with it. Null when the weather is made up from the date. */
  get weather(): Weather | null { return this.#feed.own ?? (this.#today ? this.#feed.read() : null); }
  set weather(w: Partial<Weather> | null) { this.#feed.own = w; }
  get #today() { return parseDay(this.date) === wallClock(Date.now(), this.timezone).day; }

  /** How strong the storm is, 0 to 9: `kp` if that is a number, what NOAA measured last if it is
   *  `live`, or today with `live`. Else it is made up from the date, as the clouds are. */
  get kp(): number { return this.#kpAt(this.#now, this.#today); }
  #kpAt(moment: number, today: boolean): number {
    const raw = this.getAttribute("kp")?.trim();
    if (raw && raw !== "live") {
      const set = this.number("kp", NaN, 9);
      if (!Number.isNaN(set)) return Math.max(0, set);
    }
    if (raw === "live" || (this.hasAttribute("live") && today)) {
      const got = this.measured();
      if (got !== null) return got;
    }
    return between(moment, (day) => this.madeUp(day));
  }
  set kp(v: number | string | null) {
    if (v === null) this.removeAttribute("kp");
    else this.setAttribute("kp", String(v));
  }
  /** Most nights are quiet, and a few have a storm. */
  protected madeUp(day: number): number { return 5.5 * dice(day, 2) ** 2; }
  /** The storm NOAA measured last, asked for once. Null until it has answered. */
  protected measured(): number | null {
    if (!this.#asked) {
      this.#asked = true;
      stormNow().then((kp) => {
        this.#storm = kp;
        this.refresh();
      }, (error) => console.warn(error));
    }
    return this.#storm;
  }

  /** Where the northern lights are, seen from here, and if the sky is dark enough for them at the time on show. */
  get sight(): AuroraSight {
    let altitude = this.#altitude;
    if (Number.isNaN(altitude)) {
      const day = parseDay(this.date);
      const curve = altitudes(day, this.#steady, 96);
      altitude = heightAt(curve, this.rest(sunDay(day, this.#steady, curve), summerTime(day, this.timezone), day));
    }
    const kp = this.kp;
    const where = auroraAt(this.lat, this.lon, kp);
    const dark = altitude < -8;
    return { ...where, kp, dark, seen: dark && kp >= where.needs };
  }

  /** The minute of the day on show, as on the wall. Null before it has been drawn. */
  get minute(): number | null {
    if (Number.isNaN(this.#minute)) return null;
    return Math.round(this.#shown + summerTime(Math.round(this.#day), this.timezone)) % 1440;
  }
  /** The day on show, as a number of days. On its way to a new `date` it is between two days. Null before it has been drawn. */
  get day(): number | null {
    const roll = this.#roll;
    if (roll && !roll.free) return roll.sun + (roll.day - roll.sun) * roll.come;
    return Number.isNaN(this.#day) ? null : this.#day;
  }
  /** If it is running through the day by itself. */
  get playing(): boolean { return this.#playing > 0; }
  /** Where the sun is in the picture, in parts of its width and height from the top left, and how
   *  high it stands in degrees. `lean` is how far to the side the picture is leaning just now, on its
   *  way to the `lean` that was set. Null before it has been drawn. */
  get sunSpot(): { x: number; y: number; altitude: number; lean: number } | null {
    if (Number.isNaN(this.#minute) || Number.isNaN(this.#look) || Number.isNaN(this.#altitude)) return null;
    const { noon, declination } = this.#path();
    const x = this.#across(bearing(((this.#shown - noon) / 1440) * 2 * Math.PI, declination, (this.lat * Math.PI) / 180));
    return { x, y: 1 - (0.36 + ((this.#altitude + 0.833) / this.#top) * (this.#ceiling - 0.36)), altitude: this.#altitude, lean: this.#leaning };
  }

  /** The moon as the picture has it: how high it stands in degrees, how far it is through its month
   *  from new moon, 0 to 1, and how much of it is lit, 0 to 1. `minute` is on the wall of the day on
   *  show and may run on past midnight; without it, the time on show. `x` and `y` are where it is in
   *  the picture, in parts of its width and height from the top left, and `turned` is how far the
   *  picture has turned to it, 0 to 1. Null before it has been drawn. */
  moon(minute?: number): { altitude: number; age: number; lit: number; x: number; y: number; turned: number } | null {
    if (Number.isNaN(this.#minute) || Number.isNaN(this.#day) || Number.isNaN(this.#look)) return null;
    const shown = minute === undefined ? this.#along : minute - summerTime(Math.round(this.#day), this.timezone);
    const { up, age, lit, turns } = this.#moonAt(shown);
    return { altitude: up, age, lit, x: this.#across(turns), y: 1 - (0.36 + (up / this.#top) * (this.#ceiling - 0.36)), turned: this.#over };
  }
  /** The moon at a minute of the day on show. It stands where the sun will be in as many months as the moon is weeks past new. */
  #moonAt(shown = this.#along, day = this.#day, noon = this.#path().noon) {
    const { age, lit } = moonAt(day * DAY + shown * 60_000);
    const { declination } = solarDay(Math.round(day + age * 365.25), this.place);
    const lat = (this.lat * Math.PI) / 180;
    const hour = ((shown - noon) / 1440 - age) * 2 * Math.PI;
    const up = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour)) * (180 / Math.PI);
    const peak = Math.asin(Math.min(1, Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination))) * (180 / Math.PI);
    return { age, lit, up, peak, turns: bearing(hour, declination, lat) };
  }

  /** How far to the side of the middle of the picture the sun stands, in parts of its width: 0 in
   *  the middle, 0.3 well to the right. The camera turns to put it there, so a sun that is held can
   *  go with the hand that holds it. */
  get lean(): number { return this.#lean; }
  set lean(to: number) {
    const lean = Math.min(0.45, Math.max(-0.45, Number(to) || 0));
    if (lean === this.#lean) return;
    this.#lean = lean;
    this.wake();
  }

  /** Runs through the day from the time on show, once around in `seconds`, `rounds` times. It ends at
   *  the time it began and stays there. `Infinity` rounds go on until `pause`, or until it is touched. */
  play(seconds = 9, rounds = 1) {
    if (still()) return;
    if (Number.isNaN(this.#minute)) this.#minute = 0;
    this.#minute = this.#shown;
    this.#held = null;
    this.#left = rounds * 1440;
    this.#playing = 1440 / seconds;
    this.wake();
  }
  /** Stops where it is, and stays there. */
  pause() {
    if (!this.#playing) return;
    this.#playing = 0;
    this.#minute = this.#held = this.#shown;
    this.wake();
  }
  /** Holds the time at `minute` on the wall, which may be a fraction, as a drag across the picture
   *  does. While `pulled` it keeps up closely, for a control that is being turned by hand; without
   *  it, it glides there. With no minute it stops where it is, also if it was playing or still
   *  gliding, which is the way to take hold before pulling. */
  hold(minute?: number, pulled = false) {
    if (Number.isNaN(this.#minute)) return;
    this.#pulled = pulled;
    if (minute === undefined) {
      this.#minute = this.#shown;
      this.#pace = 0;
      return this.#hold(this.#shown);
    }
    const ahead = summerTime(Math.round(this.#day), this.timezone);
    this.#hold((((minute - ahead) % 1440) + 1440) % 1440);
  }

  /** Turns the camera to what there is to look at on a day at `minute` on the wall, the sun, the moon or the
   *  northern lights, in one turn that goes one way. For a control that is about to take the date and then the
   *  time there: `by` is how many minutes the time will run, back if below 0, and `seconds` how long it takes
   *  to. Without this the camera follows what it looks at all the way, and turns again for each new thing.
   *  With no day it lets go of such a turn. */
  turnTo(day?: number, minute = 0, by = 0, seconds = 0) {
    this.#turning = null;
    if (day === undefined || still() || Number.isNaN(this.#look) || Number.isNaN(this.#day)) return;
    this.#turn(day, minute - summerTime(day, this.timezone), by, seconds);
    this.wake();
  }
  /** The same, with the minute counted from midnight in winter time. */
  #turn(day: number, minute: number, by: number, seconds: number) {
    const view = this.#viewAt(day, minute), aside = (this.#leaning * this.#aspect()) / ROUND;
    let swing = half(this.#look + aside - view.facing);
    // When it ends about behind, both ways round are as short. Then it goes round on the side the sun goes.
    if (Math.abs(swing) > 0.3) {
      const { noon, declination } = solarDay(day, this.#steady), lat = (this.lat * Math.PI) / 180;
      let sun = 0;
      for (let i = 0, was = NaN; i <= 24; i++) {
        const at = bearing(((minute + by * (i / 24 - 1) - noon) / 1440) * 2 * Math.PI, declination, lat);
        if (i) sun += half(at - was);
        was = at;
      }
      if (Math.abs(sun) > 0.05 && Math.sign(sun) === Math.sign(swing)) swing -= Math.sign(swing);
    }
    const left = Math.abs(day - this.#day);
    const long = Math.max(unhurried(swing), (left > FAR_OFF ? tripFor(left) : left > 0.5 ? ROLL : 0) + seconds);
    this.#turning = { day, minute, view, swing, moon: this.#moonward, north: this.#north, at: 0, long, lead: swing ? Math.min(3, Math.max(0, (-this.#turnPace * long) / swing)) : 0, late: 0 };
    this.#rest.at = 1;
  }
  /** What the camera looks at on a date once it is at rest at a minute, counted from midnight in winter time. */
  #viewAt(day: number, minute: number): View {
    const { noon, declination } = solarDay(day, this.#steady), lat = (this.lat * Math.PI) / 180;
    const sun = this.facing(bearing(((minute - noon) / 1440) * 2 * Math.PI, declination, lat));
    if (!this.seeksMoon) return { facing: sun, moon: 0, way: 0, lights: 0 };
    const altitude = heightAt(altitudes(day, this.#steady, 96), (minute + 1440) % 1440);
    const kp = this.#kpAt(day + (minute + summerTime(day, this.timezone)) / 1440 - 0.5, day === wallClock(Date.now(), this.timezone).day);
    const lights = auroraAt(this.lat, this.lon, kp);
    if (altitude < -8 && kp >= lights.needs) return { facing: this.#sideOf(lights), moon: 0, way: 0, lights: 1 };
    const at = this.#moonAt(minute, day, noon), way = half(at.turns - sun), moon = this.#moonPull(at, altitude, declination);
    return { facing: sun + way * smooth(moon), moon, way, lights: 0 };
  }
  /** The side of the sky the northern lights are looked for on, in turns: the one they are on, and where they
   *  stand right above, that of the pole. There a storm that only grows does not turn the camera right round. */
  #sideOf(lights: { facing: string; above: boolean }): number { return (lights.above ? this.lat < 0 : lights.facing === "south") ? 0.5 : 0; }
  /** How much the moon draws the camera, 0 to 1, with the sun at a height in degrees and that far north.
   *  Only on a night when it can turn all the way: one that gets properly dark, with a moon that
   *  climbs clear of the horizon. In the light nights of summer, and for a moon that only skims
   *  the horizon, it would stop halfway with neither of them in the picture. */
  #moonPull(moon: { up: number; peak: number }, altitude: number, declination: number): number {
    const deep = -(90 - Math.abs(this.lat + (declination * 180) / Math.PI));
    return ramp(-5, -11, altitude) * ramp(1, 5, moon.up) * ramp(-11, -13, deep) * ramp(5, 9, moon.peak);
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    // A time that is asked for goes before the one that was dragged to.
    if ((name === "time" || name === "now") && value !== null) {
      this.#held = null;
      this.#playing = 0;
    }
    super.attributeChangedCallback(name, old, value);
  }

  override disconnectedCallback() {
    this.#feed.stop();
    removeEventListener("pointermove", this.#follow);
    document.documentElement.removeEventListener("pointerleave", this.#leave);
    removeEventListener("blur", this.#leave);
    super.disconnectedCallback();
  }

  override connectedCallback() {
    this.adopt("date", "weather");
    super.connectedCallback();
    // The weather is asked for at once, while the picture may still be out of sight, so that the
    // first picture shown is in today's weather and not in a made-up one that then changes.
    this.#feed.read();
    addEventListener("pointermove", this.#follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.#leave);
    addEventListener("blur", this.#leave);
  }

  protected template() {
    return `<style>
      .scene { position: relative; width: 100%; height: var(--solvarv-height, auto); aspect-ratio: 2.1; overflow: hidden; border-radius: var(--solvarv-radius, 14px); outline: none; cursor: grab; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; background: var(--_surface); }
      .scene.held { cursor: grabbing; }
      .scene:focus-visible { outline: 2px solid var(--_ink); outline-offset: 4px; }
      canvas, svg { position: absolute; inset: 0; width: 100%; height: 100%; }
      .scene span { position: absolute; left: 0; top: 0; white-space: nowrap; color: #fff; font-size: 15px; line-height: 18px; font-weight: 600; text-shadow: 0 0 2px rgb(10 10 35 / .8), 0 1px 4px rgb(10 10 35 / .7), 0 0 14px rgb(10 10 35 / .75); pointer-events: none; }
      .lunar { pointer-events: none; }
      .lunar, .moon, .sunward { opacity: 0; }
      .moon { transition: opacity .25s; }
      .at { opacity: 0; transition: opacity .2s; }
      .at.on { opacity: 1; }
    </style>
    <div class="scene" part="scene" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="1439"><canvas part="canvas"></canvas><svg class="lunar" part="moon-path" aria-hidden="true"><mask id="clear" maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="30000" height="30000"><rect x="-10000" y="-10000" width="30000" height="30000" fill="#fff"/><circle fill="#000"/></mask><path mask="url(#clear)" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0.1 7"/></svg><span class="edge" part="times"></span><span class="edge" part="times"></span><span class="at" part="time"></span><span class="moon" part="moon" aria-hidden="true">Moon</span><span class="sunward" part="sun" aria-hidden="true"></span></div>`;
  }

  protected override ready() {
    super.ready();
    const scene = this.root.querySelector<HTMLElement>(".scene")!;
    if (this.touch) {
      // The day is pulled along like a strip: a grab takes hold of the time on show wherever it lands,
      // and the time moves as far as the pointer does, a picture's width for DRAG minutes. Let go
      // while moving and it runs on a little and comes to rest. A finger has to move sideways a
      // little first, so a page scrolled by touch does not change the time.
      let grip: { id: number; x: number; y: number; from: number; on: boolean; touch: boolean; trail: [number, number][] } | null = null;
      const minutes = (dx: number) => (dx / Math.max(1, scene.getBoundingClientRect().width)) * DRAG;
      const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
      scene.addEventListener("pointerdown", (e) => {
        if (e.button || Number.isNaN(this.#minute)) return;
        this.#turning = null;
        // It stops where it is, also if it was playing or still running on from a throw.
        this.#minute = this.#shown;
        this.#pace = 0;
        this.#hold(this.#shown);
        grip = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.#shown, on: false, touch: e.pointerType !== "mouse", trail: [[e.timeStamp, e.clientX]] };
        scene.setPointerCapture?.(e.pointerId);
        scene.classList.add("held");
        this.#pulled = true;
      });
      scene.addEventListener("pointermove", (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        const dx = e.clientX - grip.x;
        if (!grip.on) {
          if (Math.abs(dx) < (grip.touch ? 8 : 2) || (grip.touch && Math.abs(dx) < Math.abs(e.clientY - grip.y))) return;
          // From where it started to count, so the time does not leap by the dead zone.
          grip.on = true;
          grip.x = e.clientX;
          return;
        }
        grip.trail.push([e.timeStamp, e.clientX]);
        while (grip.trail.length > 2 && e.timeStamp - grip.trail[0]![0] > 90) grip.trail.shift();
        this.#hold(wrap(grip.from + minutes(dx)));
      });
      const release = (thrown: boolean) => {
        if (grip?.on && thrown && !still()) {
          const [t0, x0] = grip.trail[0]!, [t1, x1] = grip.trail[grip.trail.length - 1]!;
          // How fast it moved just before it was let go, in minutes a second, and it runs on a quarter of a second of that.
          const speed = t1 - t0 > 10 && performance.now() - t1 < 80 ? minutes(x1 - x0) / ((t1 - t0) / 1000) : 0;
          if (Math.abs(speed) > 20) this.#hold(wrap((this.#held ?? this.#shown) + Math.max(-90, Math.min(90, speed * 0.25))));
        }
        grip = null;
        this.#pulled = false;
        scene.classList.remove("held");
      };
      scene.addEventListener("pointerup", () => release(true));
      for (const type of ["pointercancel", "lostpointercapture"]) scene.addEventListener(type, () => release(false));
      scene.addEventListener("keydown", (e) => {
        const by = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -120, PageUp: 120 }[e.key];
        const to = e.key === "Home" ? 0 : e.key === "End" ? 1439 : by === undefined ? null : (this.#held ?? this.#shown) + by;
        if (to === null) return;
        e.preventDefault();
        this.#hold(Math.min(1439, Math.max(0, to)));
      });
    }
    if (!this.works) scene.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 1440 100" preserveAspectRatio="none"></svg>`);
  }
  #hold(minute: number) {
    this.#held = minute;
    this.#playing = 0;
    this.wake();
  }

  /** The moon's ground is painted on the side, a little each frame. Until it is there the moon is plain. */
  protected override prepare(gl: GL, p: Program): boolean {
    this.#brush = p;
    // The programs of one context share one ground.
    const had = surveys.get(gl);
    if (had) grounds.set(p, had);
    else if (!grounds.has(p)) turn(this, () => {
      if (!surveys.has(gl)) surveys.set(gl, new Survey(gl, 512));
      grounds.set(p, surveys.get(gl)!);
    });
    return true;
  }

  protected draw() {
    // Whoever listens is told again, as what it is asked to show may have changed.
    this.#sent = "";
    this.wake();
  }

  /** The way the camera faces when the sun stands `sun`, both in turns from north through east. */
  protected facing(sun: number): number { return sun; }

  /** The time to show when nobody is pointing: as asked, or when the light is at its best. */
  protected rest(sun: SunDay, ahead: number, day = Math.round(this.#day)): number {
    if (this.getAttribute("time") === "noon") return solarDay(day, this.#steady).noon;
    const asked = /^(\d{1,2}):(\d{2})$/.exec(this.getAttribute("time") ?? "");
    if (asked) return (Number(asked[1]) * 60 + Number(asked[2]) - ahead + 1440) % 1440;
    if (this.hasAttribute("now")) return (wallClock(Date.now(), this.timezone).minute - ahead + 1440) % 1440;
    if (sun.sunset !== null && sun.sunset > 60) return Math.max(sun.sunset - 46, (sun.sunrise !== null && sun.sunrise < sun.sunset ? (sun.sunrise + sun.sunset) / 2 : 0));
    return sun.daylight ? 1330 : 735;
  }

  protected step(passed: number, first: boolean) {
    const quiet = still() || first;
    const goalDay = parseDay(this.date);
    let leftDay = goalDay - this.#day;
    // Whole years on or back, as when a year that is played through starts over, keep the season:
    // the picture does not run back through the whole year to get there.
    if (!quiet && Number.isFinite(leftDay) && Math.abs(leftDay) > 300) {
      const years = Math.round(leftDay / YEAR) * YEAR;
      // The clouds stay where they are, though the day they are counted from is another.
      const was = this.#places(this.#day);
      this.#day += years;
      leftDay -= years;
      this.#places(this.#day).forEach((now, i) => (this.#shift[i]! += was[i]! - now));
    }
    // Where the time that is asked for is on the other side of midnight, and so is the date, it is the
    // same moment that moves on, and not another day. The date on show then waits for the time to pass
    // midnight and changes with it, so whatever goes by the two together goes on and does not jump.
    const wall = Number.isNaN(this.#minute) || Number.isNaN(this.#day) ? NaN : this.#clock;
    this.#passing = false;
    if (!quiet && !this.#playing && Math.abs(leftDay) === 1) {
      const ahead = summerTime(goalDay, this.timezone);
      const to = this.#held ?? this.rest(sunDay(goalDay, this.#steady), ahead, goalDay);
      const comes = wall + half((to + ahead - wall) / 1440) * 1440;
      this.#passing = leftDay > 0 ? comes > 1439.999 : comes < 0;
    }
    const jump = this.#rolls(passed, goalDay, quiet);
    const roll = this.#roll, whole = roll && !roll.free ? roll : null;
    // The date changes when the sun has passed midnight.
    if (roll) {
      const comes = wall + roll.to - roll.now;
      this.#passing = comes < -0.001 || comes > 1439.999;
    }
    const before = this.#day;
    // A date next to the one on show is followed closely. To one far off it is a trip, and the picture
    // knows where it ends: it sets off gently, goes one way all the time and comes gently to rest,
    // longer the further it is, and the weather goes from that of the one date to that of the other
    // on the way. A trip that is sent somewhere else goes on from the speed it has.
    let trip = this.#trip;
    if (trip && (quiet || trip.to !== goalDay)) trip = this.#trip = null;
    if (quiet || Number.isNaN(this.#day)) this.#day = goalDay;
    else if (!this.#passing) {
      if (!trip && Math.abs(leftDay) > FAR_OFF) {
        const long = tripFor(Math.abs(leftDay));
        // No faster off than it can come to rest from without going past, and never the other way first.
        const lead = Math.min(3, Math.max(0, (this.#speed * long) / leftDay));
        // The camera knows too where it ends, and does not let go of what it looks at only to turn back to it.
        if (!this.#turning) this.#turn(goalDay, this.#held ?? this.rest(sunDay(goalDay, this.#steady), summerTime(goalDay, this.timezone), goalDay), 0, 0);
        trip = this.#trip = { from: this.#day, to: goalDay, at: 0, long, lead, cloud: this.#cloud, fall: [...this.#fall], deck: [...this.#deck], kind: [...this.#kind] };
      }
      if (trip) {
        const t = (trip.at = Math.min(1, trip.at + passed / trip.long));
        this.#day = t >= 1 ? goalDay : trip.from + (trip.to - trip.from) * (trip.lead * t * (1 - t) ** 2 + t * t * (3 - 2 * t));
      } else this.#day = Math.abs(leftDay) < 0.3 ? goalDay : this.#day + leftDay * (1 - Math.exp(-passed * 11));
    }
    /** How far the trip has come, 0 to 1. */
    const come = trip ? (trip.at >= 1 ? 1 : Math.min(1, Math.max(0, (this.#day - trip.from) / (trip.to - trip.from)))) : 1;
    if (trip && trip.at >= 1) this.#trip = null;
    const turning = this.#turnOn(passed, goalDay, quiet);
    // How fast the days go by, in days a second.
    const moved = Number.isFinite(before) ? this.#day - before : 0;
    if (quiet) this.#rate = this.#speed = 0;
    else if (passed > 0) {
      this.#speed = moved / passed;
      this.#rate += (this.#speed - this.#rate) * (1 - Math.exp(-passed * 8));
    }
    if (Math.abs(this.#rate) < 0.02) this.#rate = 0;
    this.#calm = quiet ? Infinity : Math.abs(this.#rate) > 0.5 ? 0 : this.#calm + passed;
    const day = Math.round(this.#day);
    const ahead = summerTime(day, this.timezone);
    const curve = altitudes(day, this.#steady, 96);
    const sun = sunDay(day, this.#steady, curve);

    // On its way between two dates the time to rest at is between theirs, so it does not step from day to day.
    let goal = this.#held ?? this.rest(sun, ahead, day);
    const part = this.#day - Math.floor(this.#day);
    if (this.#held === null && part > 0) {
      const at = (d: number) => this.rest(sunDay(d, this.#steady, altitudes(d, this.#steady, 96)), summerTime(d, this.timezone), d);
      const from = at(Math.floor(this.#day));
      goal = (from + half((at(Math.ceil(this.#day)) - from) / 1440) * 1440 * part + 1440) % 1440;
    }
    let moving = this.#day !== goalDay || this.#rate !== 0 || this.#rushing || !!roll;
    // Days that go by fast put out what would flicker from one day to the next: the thunderhead, which
    // is built anew each day, and the moon, which races through its phases and round the sky. They go
    // out at once and come back in a moment.
    const rush = ramp(2, 10, Math.abs(this.#rate));
    if (quiet || rush >= this.#rush || this.#rush - rush < 0.002) this.#rush = rush;
    else {
      this.#rush += (rush - this.#rush) * (1 - Math.exp(-passed * 3));
      moving = true;
    }
    const ground = this.#brush && grounds.get(this.#brush);
    if (ground && !ground.advance()) moving = true;
    if (this.#playing) {
      const by = Math.min(this.#left, this.#playing * passed);
      this.#minute += by;
      this.#left -= by;
      moving = true;
      this.#pace = 0;
      // It stays where it ends, which is where it began.
      if (this.#left <= 0) {
        this.#playing = 0;
        this.#minute = this.#held = this.#shown;
      }
    } else if (roll) {
      this.#minute = ((roll.now % 1440) + 1440) % 1440;
      this.#pace = 0;
    } else {
      // The short way round the clock, through midnight if that is nearer, never back through noon.
      if (!Number.isNaN(this.#minute)) this.#minute = goal - (((goal - this.#minute) % 1440) + 2160) % 1440 + 720;
      const left = goal - this.#minute;
      // A spring that starts gently and does not overshoot, so a jump of hours shows its dusk.
      if (quiet || Number.isNaN(this.#minute) || (Math.abs(left) < 0.5 && Math.abs(this.#pace) < 5)) {
        this.#minute = goal;
        this.#pace = 0;
      } else {
        // Pulled by hand it follows closely, so it feels held, and only softens the pointer's jitter.
        // In short steps, so a slow frame cannot make it overshoot.
        const k = this.#pulled ? 3 : 1;
        for (let t = Math.min(passed, 0.05); t > 0; t -= 1 / 120) {
          const h = Math.min(t, 1 / 120);
          this.#pace += (64 * k * k * (goal - this.#minute) - 16 * k * this.#pace) * h;
          this.#minute += this.#pace * h;
        }
        moving = true;
      }
    }
    if (quiet || Number.isNaN(wall)) this.#lag = this.#astray = 0;
    else {
      this.#lag = Math.abs(this.#lag) < 0.002 ? 0 : this.#lag * Math.exp(-passed * 11);
      this.#astray -= Math.sign(this.#astray) * Math.min(Math.abs(this.#astray), passed / 3);
      // Midnight was passed: 1 on into the next day, -1 back into the one before.
      const over = -Math.round((this.#clock - wall) / 1440);
      if (over && this.#passing) {
        const was = this.#places(this.#day);
        this.#day = goalDay;
        this.#lag -= roll ? leftDay : over;
        // The night is the same one, and the clouds stay where they are.
        this.#was[0]! += over;
        this.#places(this.#day).forEach((now, i) => (this.#shift[i]! += was[i]! - now));
        this.#passing = false;
      } else this.#astray += over;
      // The sun's path and the season go evenly from the one date to the other.
      if (whole) {
        this.#lag = whole.sun + (whole.day - whole.sun) * whole.come - this.#day;
        this.#astray = 0;
        this.#astray = whole.began + (whole.ends - whole.began) * whole.come - this.#day - this.#past;
      }
      if (this.#lag || this.#astray) moving = true;
    }
    // The camera turns to follow the sun, the short way round, and only quickly where the sun swings
    // round fast, as it does high up in the tropics.
    const { noon, declination } = this.#path();
    const lat = (this.lat * Math.PI) / 180;
    const box = size(this.root.querySelector(".scene")!);
    // The lean comes on gently, so a sun that is held does not chase the hand.
    if (quiet || Math.abs(this.#lean - this.#leaning) < 0.0005) this.#leaning = this.#lean;
    else {
      this.#leaning += (this.#lean - this.#leaning) * (1 - Math.exp(-passed * 5));
      moving = true;
    }
    // The eye goes with the pointer as a head does: at once, but not in jerks. A head has weight, so
    // it gathers speed and loses it again, also when the pointer comes in over the edge of the picture
    // or leaves it and the eye has far to go: a spring that just does not swing past, worked out
    // exactly for the time that has passed, so it goes the same at any frame rate.
    for (let i = 0; i < 2; i++) {
      const left = this.#headTo[i]! - this.#head[i]!, speed = this.#headSpeed[i]!;
      if (quiet || (Math.abs(left) < 0.002 && Math.abs(speed) < 0.02)) {
        this.#head[i] = quiet ? 0 : this.#headTo[i]!;
        this.#headSpeed[i] = 0;
      } else {
        const stiff = 11, dt = Math.min(passed, 0.1), pull = speed - stiff * left, fade = Math.exp(-stiff * dt);
        this.#head[i] = this.#headTo[i]! + (-left + pull * dt) * fade;
        this.#headSpeed[i] = (speed - pull * stiff * dt) * fade;
        moving = true;
      }
    }
    const aside = (this.#leaning * Math.max(0.1, box.width / Math.max(1, box.height))) / ROUND;
    // While a day rolls by the camera is turned to where the sun will be when it is over.
    const ends = roll && solarDay(roll.day, this.#steady);
    const toSun = this.facing(ends ? bearing(((roll!.end - ends.noon) / 1440) * 2 * Math.PI, ends.declination, lat) : bearing(((this.#shown - noon) / 1440) * 2 * Math.PI, declination, lat));
    // Once the night is dark the camera turns to the moon, if it is up, so it is not left standing
    // behind the one who looks. The northern lights go before it, and so does a year going by.
    // How far it has turned is a matter of the time alone, so running the time through dusk pans the
    // picture evenly from the one to the other and back, and the same time always has the same view.
    // Only the northern lights coming and going take their own while.
    let wish = 0, toMoon = toSun;
    // A day that is played through follows the sun all the way round, as the days of a year going by do.
    const lights = roll || turning ? this.#lit : this.seeksMoon && (this.sight.seen || this.#playing > 0) ? 1 : 0;
    // With the sun already faced there is nothing to ease out of, so the moon cannot pull at it meanwhile.
    this.#lit = quiet || (lights && this.#moonward < 0.01) ? lights : this.#lit + (lights - this.#lit) * (1 - Math.exp(-passed * 1.2));
    if (Math.abs(lights - this.#lit) < 0.002) this.#lit = lights;
    else moving = true;
    if (this.seeksMoon && !Number.isNaN(this.#altitude) && !Number.isNaN(this.#day)) {
      const moon = ends ? this.#moonAt(roll!.end, roll!.day, ends.noon) : this.#moonAt();
      toMoon = moon.turns;
      wish = this.#moonPull(moon, this.#altitude, declination) * (1 - this.#rush) * (1 - this.#lit);
    }
    // Where it is bound once it is free to turn: the name of the moon waits at the edge it is behind,
    // so the turn is expected when it comes.
    this.#bound = (turning ? turning.view.moon : wish) > 0.5;
    // A time that is pulled along by hand never turns the picture to the moon: it stays as it was taken,
    // on the sun, or on the moon for as long as that lasts, and then on the sun for the rest of the pull.
    if (!this.#pulled) this.#kept = -1;
    else {
      if (this.#kept < 0) this.#kept = this.#moonward > 0.5 ? 1 : 0;
      if (wish < 0.02) this.#kept = 0;
      wish = Math.min(wish, this.#kept);
    }
    // On the way to a date far off it does not set out for a moon that is only passed.
    if (trip) wish = Math.min(wish, this.#moonward);
    if (roll || turning) wish = this.#moonward;
    // Let go of, it waits a moment before it turns to the moon, so the turn is not a jolt from the
    // hand that let go, and a hand that takes hold again at once has not set it off.
    this.#rested = quiet ? Infinity : this.#pulled ? 0 : this.#rested + passed;
    if (this.#rested < 0.55 && wish > this.#moonward) {
      wish = this.#moonward;
      moving = true;
    }
    // The short way round to the moon. Right behind, it keeps to the side it last went, so it does not flip.
    let round = half(toMoon - toSun);
    if (Math.abs(round) > 0.42 && this.#side && Math.sign(round) !== this.#side) round += this.#side;
    else if (round) this.#side = Math.sign(round);
    // While the days go by fast the moon races round the sky, many times in a trip of months. The
    // camera does not chase it: it keeps the way round it had, and turns back to the sun from there.
    // Otherwise it follows the moon's way round at a pace, so that it never flips.
    if (quiet || jump || Number.isNaN(this.#way) || this.#moonward === 0) this.#way = round;
    else {
      const most = passed * 0.6 * (1 - this.#rush);
      this.#way += Math.max(-most, Math.min(most, round - this.#way));
      if (this.#way !== round && this.#rush < 1) moving = true;
    }
    round = this.#way;
    // It turns as one turns to look at something: unhurried, and longer the further round it is, so a
    // moon right behind is three seconds and more away and the land never streaks past. Back to the
    // sun it is quicker, as the sun is what the hand holds.
    const far = Math.min(1, Math.abs(round) * 2);
    const most = quiet ? 1 : passed / (wish > this.#moonward ? 1.3 + 3.1 * far : 0.7 + 0.9 * far);
    const goal_ = wish;
    this.#moonward += Math.max(-most, Math.min(most, wish - this.#moonward));
    if (this.#moonward !== goal_) moving = true;
    const over = this.#over;
    // The northern lights are looked at: while they show, the camera turns to the side of the sky they
    // are on, as unhurried as it turns to the moon, and back when they are gone. Not while the time is
    // pulled along by hand, when it stays as it was taken, nor through a day or a year that is played.
    const sight_ = this.sight;
    const north = roll || turning ? this.#north : this.seeksMoon && sight_.seen && this.#playing <= 0 && !trip ? 1 : 0;
    if (quiet) this.#north = north;
    else if (!this.#pulled && this.#north !== north) {
      this.#north += Math.max(-passed / 2.6, Math.min(passed / 2.6, north - this.#north));
      moving = true;
    }
    // A rainbow is nothing one goes to. It stands opposite the sun when rain falls and a low sun is
    // out, which is behind the one who looks. So once, when a shower in the sun has lasted a moment,
    // the camera looks round at it for a while and turns back, unless the time is in the hand.
    const rainy = Number.isNaN(this.#deck[0]!) || Number.isNaN(this.#altitude) ? 0
      : ramp(0.03, 0.15, this.#fall[0]!) * (1 - ramp(0.55, 0.85, this.#deck[0]!)) * ramp(1, 5, this.#altitude) * (1 - ramp(34, 40, this.#altitude)) * (1 - this.#kind[3]!);
    if (quiet) this.#bow = rainy;
    else if (Math.abs(rainy - this.#bow) > 0.002) {
      this.#bow += (rainy - this.#bow) * (1 - Math.exp(-passed * 0.8));
      moving = true;
    }
    const free = this.seeksMoon && !this.#pulled && !trip && !roll && !turning && this.#playing <= 0;
    if (rainy < 0.1) this.#bowFor = 0;
    else if (rainy > 0.4 && free && this.#bowFor < 30) {
      this.#bowFor += passed;
      moving = true;
    }
    const look = !quiet && free && rainy > 0.4 && this.#bowFor > 2.5 && this.#bowFor < 22 ? 1 : 0;
    if (quiet) this.#glance = 0;
    else if (this.#glance !== look) {
      const most = passed / (this.#pulled ? 0.8 : 3.4);
      this.#glance += Math.max(-most, Math.min(most, look - this.#glance));
      moving = true;
    }
    const lightSide = this.#sideOf(sight_), toLights = half(lightSide - toSun);
    let facing = toSun + round * over + toLights * smooth(this.#north) + 0.5 * smooth(this.#glance) - aside;
    // The camera keeps still, but for what the sun or the moon stands further on the day after.
    if (jump && !Number.isNaN(this.#facing)) this.#swing = half(this.#facing - facing);
    const rest = this.#rest, broken = this.#busy && !roll && !turning, turnedSide = this.#north > 0 && lightSide !== this.#lightSide;
    this.#busy = !!roll || !!turning;
    this.#lightSide = lightSide;
    if (turning) facing = turning.view.facing + turning.swing * (1 - along(turning.at, turning.lead)) - aside;
    else if (roll) facing += this.#swing * (1 - roll.come);
    // Let go of on the way, or with the lights gone over to the other side of the sky, it turns from where
    // it is to what there is to look at now, and is not there at once.
    else if (!quiet && (broken || turnedSide) && !Number.isNaN(this.#facing)) {
      const from = half(this.#facing - facing), long = unhurried(from);
      this.#rest = { from, at: 0, long, lead: from ? Math.min(3, Math.max(0, (-this.#turnPace * long) / from)) : 0 };
      facing += from;
    } else if (quiet) rest.at = 1;
    else if (rest.at < 1) {
      rest.at = Math.min(1, rest.at + passed / rest.long);
      facing += rest.from * (1 - along(rest.at, rest.lead));
      moving = true;
    }
    this.#facing = facing;
    const looked = this.#look;
    const turned = half(facing - this.#look);
    if (quiet || Number.isNaN(this.#look)) this.#look = facing;
    else if (Math.abs(turned) < 1e-4) this.#look += turned;
    else {
      // While the time is pulled along by hand the camera keeps close, so what it follows stays in its place.
      this.#look += turned * (1 - Math.exp(-passed * (this.#pulled ? 60 : 12)));
      moving = true;
    }
    this.#turnPace = quiet || passed <= 0 || Number.isNaN(looked) ? 0 : (this.#look - looked) / passed;
    // After many turns it starts again from near 0: the land is the same, and only what drifts jumps.
    if (Math.abs(this.#look) > 16) this.#look -= Math.round(this.#look);
    // Clouds and the speed of the days follow slowly, so a year run through does not flicker. While
    // the days go by fast, each frame has the weather of the days round it taken together, more of
    // them the faster they go, so it changes smoothly from one frame to the next as it would in a
    // film of many days, and not from one day to the next.
    const weather = this.weather;
    // On a trip it is the weather of where it ends, and at rest that of the day alone.
    const wide = trip || roll || this.#day === goalDay ? 0 : Math.min(20, Math.abs(this.#rate) * 0.5);
    // The weather goes by the moment and not by the date: a day's own is at its noon, and it is halfway to the next day's at midnight.
    const about = whole ? whole.ends : (trip ? trip.to : this.#day) + this.#past;
    // The weather of today is drawn for the days next to it too, so that the time can run past
    // midnight and nothing changes. Further off it gives way, over a few days, to the weather made
    // up from the date, so a date that comes to today does not arrive in one weather and then
    // change to another.
    const today = wallClock(Date.now(), this.timezone).day;
    const off = Math.abs(about - today);
    // Far from today it is not asked for.
    const live = this.#feed.own ?? (off < 4 ? this.#feed.read() : null);
    const real = this.#feed.own ? 1 : live ? 1 - ramp(1.2, 4, off) : 0;
    const made = real < 1 ? this.#around(null, about, wide) : null;
    const known = real > 0 ? this.#around(live, about, wide) : null;
    const blend = (a: number[], b: number[]) => a.map((v, i) => v + (b[i]! - v) * real);
    const { cloud, air } = !made ? known! : !known ? made : {
      cloud: made.cloud + (known.cloud - made.cloud) * real,
      air: { ...(real > 0.5 ? known.air : made.air), fall: blend(made.air.fall, known.air.fall), deck: blend(made.air.deck, known.air.deck), kind: blend(made.air.kind, known.air.kind) },
    };
    // Five centimetres of snow hide the ground. The ground is that of the date on show, also on a
    // trip, so no snow lies through a summer that is passed on the way. A winter with less snow today
    // than is made up for the date has less all through: the made-up snow of the days and months
    // round today is as much thinner, so the ground does not turn white on the way out of a day with
    // little snow, or on the way in to it. Snow the season would not have lies only round today.
    const near = Math.abs((whole ? whole.ends : this.#day + this.#past) - today);
    const here = this.#feed.own ?? (near < 4 ? this.#feed.read() : null);
    // Weather set by hand that says nothing of the snow leaves the ground as the season has it.
    if (here) this.#snow = here.given.includes("snow") ? ramp(0.004, 0.05, here.snow) : NaN;
    const frost = this.#frost(whole ? whole.ends : this.#day + this.#past);
    let white = frost;
    if (this.#feed.own) white = Number.isNaN(this.#snow) ? frost : this.#snow;
    else if (!Number.isNaN(this.#snow) && this.hasAttribute("live")) {
      const usual = this.#frost(today);
      const thin = usual > 0 ? Math.min(1, this.#snow / usual) : 1;
      white = frost * (1 + (thin - 1) * (1 - ramp(60, 150, near))) + Math.max(0, this.#snow - usual) * (1 - ramp(1.2, 4, near));
    }
    if (whole) this.#white = whole.white + (white - whole.white) * whole.come;
    else if (quiet || Number.isNaN(this.#white) || Math.abs(white - this.#white) < 0.002) this.#white = white;
    else {
      this.#white += (white - this.#white) * (1 - Math.exp(-passed * 2.5));
      moving = true;
    }
    if (weather !== this.#told) {
      this.#told = weather;
      if (weather) this.dispatchEvent(new CustomEvent<Weather>("solvarv-weather", { detail: weather, bubbles: true, composed: true }));
    }
    // While the days go by fast the weather follows more slowly still, so the uneven steps of the date do not ripple through it.
    // Out of sight the weather is there at once: what comes in before the picture is scrolled to is not seen arriving.
    const hid = this.#hid || !this.onShow;
    this.#hid = !this.onShow;
    const ease = quiet || Number.isNaN(this.#cloud) || hid ? 1 : 1 - Math.exp((-passed * 4) / (1 + 3 * this.#rush));
    if (turning) moving = true;
    if (this.#clouds(passed, quiet)) moving = true;
    if (ease === 1) this.#cloud = cloud;
    // Which way the wind goes across the picture follows the way the camera faces as it turns.
    air.fall[3] = Math.sin(2 * Math.PI * (air.toward - this.#look));
    if (ease === 1 || Number.isNaN(this.#deck[0]!)) [this.#fall, this.#deck, this.#kind] = [air.fall, air.deck, air.kind];
    // On a trip each part of the weather is as far from what it set off as, to what it ends as, as the date has come.
    // A short trip is over too soon for that, and there the weather follows in its own time.
    const way_ = whole ?? (trip && trip.long >= 1.2 ? trip : null), far_ = whole ? whole.come : come;
    const set = way_ && ease < 1 ? [way_.fall, way_.deck, way_.kind] : null;
    ([[this.#fall, air.fall], [this.#deck, air.deck], [this.#kind, air.kind]] as [number[], number[]][]).forEach(([is, goal], k) => goal.forEach((to, i) => {
      if (set) is[i] = set[k]![i]! + (to - set[k]![i]!) * far_;
      else {
        if (Math.abs(to - is[i]!) > 0.004) moving = true;
        is[i]! += (to - is[i]!) * ease;
      }
    }));
    // The clouds and the waves go with the wind, faster the harder it blows, and faster while the days
    // go by, as in a film of a long time.
    this.#drift = quiet ? 20 : this.#drift - passed * this.#fall[3]! * (0.4 + 2 * this.#fall[2]!) * (1 + 2 * this.#rush);
    // The waves are added up as they run, so they neither jump when the shaders' clock starts over
    // nor race when the wind changes. They come round with the noise, unseen.
    const gale = this.#fall[2]!, lull = quiet || this.hasAttribute("calm");
    [0.2, 0.25 + 0.45 * gale, 0.3 + 0.8 * gale, (this.#fall[3]! < 0 ? -1 : 1) * (0.3 + 0.6 * gale)].forEach((pace, i) => (this.#waves[i] = lull ? 20 * pace : (this.#waves[i]! + passed * pace) % 256));
    // What falls goes sideways with the wind in the same way.
    const side = this.#fall[3]!;
    [side * (0.3 + gale), side * (0.04 + 0.25 * gale), side * 0.35].forEach((pace, i) => (this.#gusts[i] = lull ? 20 * pace : (this.#gusts[i]! + passed * pace) % 256));
    this.#blown = lull ? 100 * side * gale : this.#blown + passed * side * gale * 5;
    // The waves on the lake go the way the wind does over the land, whichever way the camera faces.
    const run = passed * (0.012 + 0.05 * this.#fall[2]!) * (1 + 2 * this.#rush), going = 2 * Math.PI * air.toward;
    this.#swim = quiet ? [20, 20] : [(this.#swim[0]! + run * Math.sin(going) + 4096) % 4096, (this.#swim[1]! + run * Math.cos(going) + 4096) % 4096];
    // The clouds of an afternoon are not those of the morning. As the hours on show go by, by
    // themselves or by hand, the clouds travel with the wind, the high ones in a wind of their own,
    // and change shape on the way. Run back, they go back.
    let hours = 0;
    if (!quiet && !Number.isNaN(this.#hourWas)) {
      let by = this.#shown - this.#hourWas;
      by -= Math.round(by / 1440) * 1440;
      if (Math.abs(by) < 240) hours = (by / 60) * (roll ? STREAM : 1);
    }
    this.#hourWas = this.#shown;
    const blow = 0.3 + 1.4 * this.#fall[2]!, way = -this.#fall[3]!;
    this.#roam[0]! += way * blow * hours * 0.45;
    this.#roam[1]! += (way * 0.6 + 0.3) * blow * hours * 0.28;
    this.#roam[2]! += hours * 0.5 + (quiet ? 0 : passed * 0.012);
    if (set) this.#cloud = way_!.cloud + (cloud - way_!.cloud) * far_;
    else this.#cloud += (cloud - this.#cloud) * ease;
    if (Math.abs(cloud - this.#cloud) > 0.004) moving = true;

    // The ring of the lights moves to where a new storm puts it, and does not jump there. A storm made
    // up from the date is, like the weather, that of the days round it while they go by fast.
    this.#altitude = heightAt(curve, this.#shown);
    const sight = this.sight;
    let kp = sight.kp;
    const storm = (day: number) => this.madeUp(day);
    if (wide >= 0.05 && kp === between(this.#now, storm)) {
      kp = 0;
      for (const [at, w] of TENT) kp += between(about + wide * at, storm) * w;
    }
    const ring = { ...auroraAt(this.lat, this.lon, kp), kp };
    if (quiet || !this.#oval) this.#oval = { kp, away: ring.away, wide: ring.wide };
    else for (const k of ["kp", "away", "wide"] as const) {
      const left = ring[k] - this.#oval[k];
      if (Math.abs(left) < 0.01) this.#oval[k] = ring[k];
      else {
        this.#oval[k] += left * (1 - Math.exp((-passed * 3) / (1 + 3 * this.#rush)));
        moving = true;
      }
    }
    if (this.#lights(passed, quiet, noon)) moving = true;
    this.#fly(quiet);
    const sent = `${sight.kp.toFixed(1)},${sight.dark},${sight.seen},${sight.above},${sight.facing},${Math.ceil(sight.needs)}`;
    if (sent !== this.#sent) {
      this.#sent = sent;
      this.dispatchEvent(new CustomEvent<AuroraSight>("solvarv-aurora", { detail: sight, bubbles: true, composed: true }));
    }
    const timed = `${this.minute},${this.playing},${this.#held !== null}`;
    if (timed !== this.#timed) {
      this.#timed = timed;
      this.dispatchEvent(new CustomEvent<DayTime>("solvarv-time", { detail: { minute: this.minute!, playing: this.playing, held: this.#held !== null }, bubbles: true, composed: true }));
    }

    this.#label(day, sun, curve, ahead);
    if (!this.works) this.#plain(curve);
    // Rain, birds and the northern lights are made ready in a quiet moment, one at a time, and not when
    // a day rolls by that has the first of them: the picture stands still while a program is built.
    this.#idle = moving || quiet || !this.onShow ? 0 : this.#idle + passed;
    if (!this.#stocked && this.#idle > 1.5) this.#stocked = this.has(FALLING, true) && this.has(FLOCK, true) && (sight.needs > 9 || this.has(LIGHTS, true));
    if (roll && roll.at >= 1) this.#roll = null;
    return { day: this.#day, minute: this.#shown, moving };
  }

  /** The camera goes on with its one turn for as long as has passed, if it is on one. It is over once the
   *  date and the time are there too, and then all that draws the camera is as it is where it ends. */
  #turnOn(passed: number, goalDay: number, quiet: boolean) {
    const to = this.#turning;
    if (!to) return null;
    // The time may have to pass midnight at the end, and then the date waits at the one next to it.
    if (quiet || this.#playing || Math.abs(goalDay - to.day) > 1) return (this.#turning = null);
    to.at = Math.min(1, to.at + passed / to.long);
    const come = along(to.at, to.lead), { view } = to;
    this.#moonward = to.moon + (view.moon - to.moon) * come;
    this.#north = to.north + (view.lights - to.north) * come;
    if (to.at < 1) return to;
    const there = goalDay === to.day && this.#day === to.day && !this.#trip && !this.#roll && !this.#pulled && Math.abs(half((this.#shown - to.minute) / 1440)) * 1440 < 2;
    to.late += passed;
    if (!there && to.late < 3) return to;
    this.#lit = view.lights;
    this.#way = view.way;
    if (view.way) this.#side = Math.sign(view.way);
    return (this.#turning = null);
  }

  /** Sees to a day that rolls by. True in the frame where one sets off, or is sent somewhere else. */
  #rolls(passed: number, goalDay: number, quiet: boolean): boolean {
    const asked = goalDay !== this.#dated;
    // An arrow that is held takes the days too fast to have a sun each. Then they go by as in a year that is played.
    const fast = asked && this.#since < 0.2;
    if (asked) this.#since = Number.isNaN(this.#dated) ? Infinity : 0;
    else this.#since += passed;
    this.#dated = goalDay;
    const roll = this.#roll;
    if (quiet || this.#playing || this.#pulled || this.#trip || !this.onShow || Number.isNaN(this.#minute) || (roll && Math.abs(goalDay - roll.day) > FAR_OFF)) {
      this.#roll = null;
      return false;
    }
    const ahead = summerTime(goalDay, this.timezone);
    const end = this.#held ?? this.rest(sunDay(goalDay, this.#steady), ahead, goalDay);
    const wall = (((end + ahead) % 1440) + 1440) % 1440;
    if (roll) {
      // Where the time that is asked for changes on the way, it ends there.
      roll.to += half((end - roll.end) / 1440) * 1440;
      roll.end = end;
    }
    if (!asked) {
      this.#rollOn(passed);
      return false;
    }
    if (fast) {
      // The first of a run of dates had only just set off: it goes back. Else the sun goes on to its place.
      if (roll && Math.abs(half((roll.now - roll.end) / 1440)) * 1440 < 120 && roll.come < 0.5) this.#roll = null;
      else if (roll) {
        roll.free = true;
        roll.day = goalDay;
      }
      this.#rollOn(passed);
      return false;
    }
    const left = goalDay - this.#day;
    if ((this.#passing && !roll) || !Number.isInteger(this.#day) || Math.abs(left) > FAR_OFF || (!left && !roll)) {
      this.#rollOn(passed);
      return false;
    }
    // To its place on the date it is still on, and once round from there, on or back.
    const to = this.#minute + wall - this.#clock + 1440 * Math.sign(left);
    const pace = roll ? roll.pace : 0, way = to - this.#minute;
    const curve = altitudes(goalDay, this.#steady, 96), by = [0];
    for (let i = 0; i < PARTS; i++) {
      const up = heightAt(curve, (((this.#minute + (way * (i + 0.5)) / PARTS) % 1440) + 1440) % 1440);
      by.push(by[i]! + 1 + LINGER * (ramp(-13, -5, up) * (1 - ramp(3, 12, up)) + 2 * ramp(-5, -2, up) * (1 - ramp(0, 3, up))));
    }
    const all = by[PARTS]!;
    by.forEach((v, i) => (by[i] = v / all));
    // It goes on at the speed it has, and never past where it is going.
    const first = way / PARTS / by[1]!;
    const long = Math.min(ROLL * Math.min(1.25, Math.max(0.5, Math.sqrt(Math.abs(way) / 1440))), pace * way > 0 ? (3 * first) / pace : Infinity);
    this.#roll = {
      day: goalDay, from: this.#minute, to, now: this.#minute, at: 0, come: 0, long, lead: way ? Math.max(0, (pace * long) / first) : 0, pace, by, free: false, end,
      began: this.#day + this.#past, ends: goalDay + wall / 1440 - 0.5, sun: this.#day + this.#lag,
      cloud: this.#cloud, fall: [...this.#fall], deck: [...this.#deck], kind: [...this.#kind], white: this.#white,
    };
    this.#rollOn(passed);
    return true;
  }
  /** The sun goes on along its way round for as long as has passed. */
  #rollOn(passed: number) {
    const roll = this.#roll;
    if (!roll) return;
    roll.at = Math.min(1, roll.at + passed / roll.long);
    const t = roll.at, was = roll.now;
    roll.come = t >= 1 ? 1 : roll.lead * t * (1 - t) ** 2 + t * t * (3 - 2 * t);
    let i = 1;
    while (i < PARTS && roll.by[i]! < roll.come) i++;
    const part = (i - 1 + (roll.come - roll.by[i - 1]!) / (roll.by[i]! - roll.by[i - 1]!)) / PARTS;
    roll.now = roll.from + (roll.to - roll.from) * part;
    if (passed > 0) roll.pace = (roll.now - was) / passed;
  }

  /** The weather drawn for a moment, in days where a whole number is the noon of that day: that
   *  moment's, or with `wide` that of the days round it, as many to each side, taken together. */
  #around(weather: Weather | null, day: number, wide: number): { cloud: number; air: Air } {
    const south = this.lat < 0;
    // Weather that is known is the same whatever the day.
    if (weather) return { cloud: weather.cloud, air: airOf(weather, weather.cloud, day, south) };
    const many = wide < 0.05 ? 1 : AROUND;
    let cloud = 0;
    let air: Air | null = null;
    const sum = { fall: [0, 0, 0], deck: [0, 0, 0], kind: [0, 0, 0, 0] };
    for (let i = 0; i < many; i++) {
      const [d, w] = many === 1 ? [day, 1] : [day + wide * TENT[i]![0], TENT[i]![1]];
      const at = airAt(d, (n) => this.clouds(n), south, (n) => this.#frost(n));
      air = at.air;
      cloud += at.cloud * w;
      for (const k of ["fall", "deck", "kind"] as const) sum[k].forEach((_, j) => (sum[k][j]! += air![k][j]! * w));
    }
    return { cloud, air: { ...air!, fall: [...sum.fall, air!.fall[3]!], deck: sum.deck, kind: sum.kind } };
  }

  /** A day's own places for the clouds. */
  #places(day: number): number[] { return [sway(day, 365) * 60, sway(day, 97) * 7]; }

  /** Sees to where the clouds are. Each day has them in its own places. While the days go by fast they
   *  stay where they are, go with the wind and come and go as the weather changes, and do not race
   *  from one day's places to the next. When the date comes to rest a few days on they move to its
   *  places, a little blurred on the way. After a longer way they stay as they are. True while they move. */
  #clouds(passed: number, quiet: boolean): boolean {
    if (quiet || Number.isNaN(this.#spot[0]!)) this.#shift = [0, 0];
    const to = this.#places(this.#day).map((at, i) => at + this.#shift[i]!);
    if (quiet || Number.isNaN(this.#spot[0]!)) {
      this.#carried = false;
      this.#spot = to;
      this.#spotPace = [0, 0];
      this.#veil = 0;
      return false;
    }
    const rushing = this.#rushing;
    if (rushing) {
      this.#spotPace = [0, 0];
      this.#carried = true;
    } else if (this.#carried) {
      // Carried far from the places of the date it came to, they stay where they are: the sky is not
      // veiled and built anew when the date is there, and from here on they move as the days do.
      this.#carried = false;
      if (Math.hypot(to[0]! - this.#spot[0]!, to[1]! - this.#spot[1]!) > 2.5) for (let i = 0; i < 2; i++) {
        this.#shift[i]! += this.#spot[i]! - to[i]!;
        to[i] = this.#spot[i]!;
      }
    }
    // A spring that starts gently and does not overshoot, in short steps so a slow frame cannot make it.
    else for (let t = Math.min(passed, 0.05); t > 0; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      for (let i = 0; i < 2; i++) {
        this.#spotPace[i]! += (16 * (to[i]! - this.#spot[i]!) - 8 * this.#spotPace[i]!) * h;
        this.#spot[i]! += this.#spotPace[i]! * h;
      }
    }
    let gap = Math.hypot(to[0]! - this.#spot[0]!, to[1]! - this.#spot[1]!);
    if (!rushing && gap < 0.002 && Math.hypot(this.#spotPace[0]!, this.#spotPace[1]!) < 0.01) {
      this.#spot = to;
      this.#spotPace = [0, 0];
      gap = 0;
    }
    const veil = rushing ? 0 : ramp(0.3, 2.5, gap);
    this.#veil += (veil - this.#veil) * (1 - Math.exp(-passed * 8));
    if (Math.abs(veil - this.#veil) < 0.002) this.#veil = veil;
    return gap > 0 || this.#veil > 0;
  }

  /** Sees to which night's northern lights are drawn, and to their shape. True while they are on their way. */
  #lights(passed: number, quiet: boolean, noon: number): boolean {
    const fromNoon = (this.#along - noon) / 1440;
    // Where in the nights it is, in days. It goes on with the time, also past midnight when a day is
    // played round and round, so the lights carry on into the next night and do not jump back to the
    // night before. A night ends at noon.
    if (quiet || Number.isNaN(this.#nightAt)) this.#nightAt = this.#day + fromNoon;
    else this.#nightAt += this.#day - this.#was[0]! + half(fromNoon - this.#was[1]!);
    this.#was = [this.#day, fromNoon];
    // While the days go by fast the lights stay those of one night, and move on as they do, only
    // stronger or weaker with the storm. When the date comes to rest, its own night comes.
    const rushing = this.#rushing;
    if (rushing) this.#settle = true;
    else if (this.#settle) {
      this.#settle = false;
      this.#nightAt = this.#day + fromNoon;
    }
    const kp = this.#oval!.kp;
    const { needs, above } = auroraAt(this.lat, this.lon, kp);
    const want = Math.floor(this.#nightAt);
    if (quiet || Number.isNaN(this.#night)) {
      this.#night = want;
      this.#glow = 1;
    } else if (want !== this.#night && !rushing) {
      // No two nights have the lights in the same places, so one night's fade before the next one's come.
      const seen = this.#altitude < -4.5 && needs <= 9 && kp > needs - 1.2;
      this.#glow = seen ? Math.max(0, this.#glow - passed / 0.35) : 0;
      if (this.#glow === 0) this.#night = want;
    } else this.#glow = Math.min(1, this.#glow + passed / 0.5);
    // Their shape follows the hour of the night, counted from when the sun is lowest, and goes from
    // one shape to the next in a moment, not at once.
    const hours = ((((this.#shown - noon) / 60) % 24) + 24) % 24 - 12;
    const shape = auroraForm(kp, hours, this.#night, above);
    const k = quiet ? 1 : 1 - Math.exp(-passed * 4);
    let on = this.#glow < 1 || want !== this.#night;
    [shape.rays, shape.folds, shape.patches].forEach((to, i) => {
      if (Math.abs(to - this.#form[i]!) > 0.002) on = true;
      this.#form[i]! += (to - this.#form[i]!) * k;
    });
    return on;
  }

  /** Sees to the birds: which are in the air now, and where in the picture each is. They fly by the
   *  clock, whatever time the picture shows, as the waves and the clouds do. A picture that stands
   *  still has those of one moment, another for each date. */
  #fly(quiet: boolean) {
    const day = this.#day;
    const seconds = quiet ? 60 + ((((Math.round(day) % 1000) + 1000) % 1000) * 211) : Date.now() / 1000;
    const birds = birdsAt(seconds, {
      day, lat: this.lat, sun: this.#altitude,
      falling: Math.max(this.#fall[0]!, this.#fall[1]!), wind: this.#fall[2]!, fog: this.#kind[3]!, thunder: this.#kind[1]!,
      // The snow on the ground is the one the picture shows.
      frost: Number.isNaN(this.#white) ? this.#frost(day) : this.#white,
    });
    const box = size(this.root.querySelector(".scene")!);
    const wide = box.width / Math.max(1, box.height);
    let n = 0;
    for (const bird of birds) {
      const across = 0.5 + (half(bird.turn - this.#look) * ROUND) / Math.max(0.1, wide);
      const span = (bird.span * ROUND) / (2 * Math.PI);
      // While the days go by fast there are none: they would come and go with every day.
      const show = bird.show * (1 - this.#rush);
      if (n === BIRDS || show < 0.004 || Math.abs(across - 0.5) > 0.5 + span / wide) continue;
      this.#bird.set([across, 0.36 + (bird.up / this.#top) * (this.#ceiling - 0.36), span, bird.lift], n * 4);
      this.#wing.set([Math.cos(bird.lean), Math.sin(bird.lean), bird.kind + bird.pale * 0.499, show], n * 4);
      n++;
    }
    this.#birds = n;
  }

  /** How white the ground is on a day when no weather is known, 0 to 1: winter far enough from the equator. */
  #frost(day: number): number {
    const north = Math.abs(this.lat);
    return Math.max(ramp(0.35, 0.8, -warmth(day, this.lat < 0 ? -90 : 90)) * ramp(38, 46, north), ramp(74, 80, north));
  }

  /** How much of the sky is covered on a day when no weather is known, 0 to 1. */
  protected clouds(day: number): number { return dice(day, 1); }

  /** How high up in the picture the highest sun of the year goes. Text at the top needs it lower. */
  get #ceiling() { return Math.min(0.97, Math.max(0.5, this.number("ceiling", 0.93))); }
  get #steady() { return { ...this.place, steady: true }; }
  /** When the sun is highest and how far north it stands, on the date on show, which may be between two days. */
  #path(): { noon: number; declination: number } {
    const day = this.#day + this.#lag;
    const early = solarDay(Math.floor(day), this.#steady);
    const late = solarDay(Math.ceil(day), this.#steady);
    const part = day - Math.floor(day);
    return { noon: early.noon + (late.noon - early.noon) * part, declination: early.declination + (late.declination - early.declination) * part };
  }
  /** Where across the picture, 0 to 1, a thing stands that is that way, the nearest way round. */
  #across(turns: number): number {
    return 0.5 + (half(turns - this.#look) * ROUND) / this.#aspect();
  }
  /** How many times wider than high the picture is. */
  #aspect(): number {
    const box = size(this.root.querySelector(".scene")!);
    return Math.max(0.1, box.width / Math.max(1, box.height));
  }
  /** The minute on show. It runs below 0 for a moment after a day has been played through. */
  get #shown() { return (this.#minute + 1440) % 1440; }
  /** The minute on show as on the wall, with its fraction. */
  get #clock() { return (this.#shown + summerTime(Math.round(this.#day), this.timezone)) % 1440; }
  /** The minute on show counted from midnight of the day on the wall. In summer time the first hour of a day is below 0. */
  get #along() { return this.#clock - summerTime(Math.round(this.#day), this.timezone); }
  /** How far the weather is from the noon of the date on show, in days. */
  get #past() { return Number.isNaN(this.#minute) || Number.isNaN(this.#day) ? 0 : this.#clock / 1440 - 0.5 + this.#astray; }
  /** The moment that is asked for, in days where a whole number is the noon of that day. */
  get #now() { return this.#roll && !this.#roll.free ? this.#roll.ends : (this.#passing ? this.#day : parseDay(this.date)) + this.#past; }

  /** The highest sun the place ever has sets the scale, the same for every date. */
  get #top() { return Math.max(20, 90 - Math.max(0, Math.abs(this.lat) - 23.44)); }
  protected override extra(gl: GL, p: Program) {
    gl.uniform1f(p.at("uTop"), this.#top);
    gl.uniform1f(p.at("uPath"), this.path);
    const { kp, away, wide } = this.#oval!;
    gl.uniform4f(p.at("uOval"), away, wide, 0.3 + (kp / 9) * 0.8, Math.exp(-Math.max(0, Math.abs(away) - wide) / 420));
    gl.uniform1f(p.at("uCeil"), this.#ceiling);

    // On its way between two dates the sun stands between their two paths.
    const day = this.#day;
    const { noon, declination: sun } = this.#path();
    gl.uniform2f(p.at("uDec"), Math.sin(sun), Math.cos(sun));
    gl.uniform1f(p.at("uNoon"), noon);
    gl.uniform1f(p.at("uLook"), this.#look * ROUND);
    gl.uniform2f(p.at("uHead"), this.#head[0]!, this.#head[1]!);

    const north = Math.abs(this.lat);
    // Where in the year it is: `warm` is 1 in July and -1 in January, `turn` 1 in October and -1 in April.
    const pole = this.lat < 0 ? -90 : 90;
    const season = day + this.#past;
    const warm = warmth(season, pole);
    const turn = warmth(season - 91.3, pole);
    const mild = ramp(24, 40, north);
    const snow = this.#white;
    const bare = mild * (turn > 0 ? ramp(0.1, 0.45, -warm) : ramp(-0.3, 0.05, -warm));
    gl.uniform4f(p.at("uYear"), snow, mild * ramp(0.72, 0.95, turn), bare, mild * ramp(0.45, 0.8, -turn));
    const ice = ramp(0.55, 1, -warm) * ramp(48, 58, north);
    // From too far off their tops would still stand over the horizon, but the air there puts them out.
    const { needs } = auroraAt(this.lat, this.lon, kp);
    const reach = needs > 9 ? 0 : ramp(needs - 1.2, needs, kp);
    gl.uniform4f(p.at("uLand"), Math.max(ice, ramp(78, 84, north)), 1 - ramp(70, 74, north), reach * this.#glow, 1 - ramp(35, 37, north));
    // No two nights have the lights in the same places.
    gl.uniform4f(p.at("uShape"), this.#form[0]!, this.#form[1]!, this.#form[2]!, dice(this.#night, 9));
    gl.uniform4f(p.at("uAir"), this.#cloud, this.#spot[0]!, this.#spot[1]!, this.#veil);
    gl.uniform4f(p.at("uFall"), this.#fall[0]!, this.#fall[1]!, this.#fall[2]!, this.#fall[3]!);
    gl.uniform4f(p.at("uKind"), this.#kind[0]!, this.#kind[1]! * (1 - this.#rush), this.#kind[2]!, this.#kind[3]!);
    gl.uniform4f(p.at("uRoam"), this.#roam[0]!, this.#roam[1]!, this.#roam[2]!, this.#bow);
    gl.uniform4f(p.at("uDeck"), this.#deck[0]!, this.#deck[1]!, this.#deck[2]!, this.#drift);
    gl.uniform2f(p.at("uWave"), this.#swim[0]!, this.#swim[1]!);
    gl.uniform3f(p.at("uGusts"), this.#gusts[0]!, this.#gusts[1]!, this.#gusts[2]!);
    // The flakes at each depth are of their own size and fall at their own pace, and go sideways by that.
    gl.uniform1fv(p.at("uFlakes"), FLAKES.map(({ cells, fall }) => (this.#blown * fall * cells) % 256));
    gl.uniform4f(p.at("uWaves"), this.#waves[0]!, this.#waves[1]!, this.#waves[2]!, this.#waves[3]!);
    gl.uniform1f(p.at("uBirds"), this.#birds);
    if (this.#birds) {
      gl.uniform4fv(p.at("uBird"), this.#bird);
      gl.uniform4fv(p.at("uWing"), this.#wing);
    }

    // The moon stands where the sun will be in as many months as the moon is weeks past new.
    const moon = moonAt(day * DAY + this.#along * 60_000);
    const { age, lit: full } = moon;
    const { declination } = solarDay(Math.round(day + age * 365.25), this.place);
    const lat = (this.lat * Math.PI) / 180;
    const hour = ((this.#along - noon) / 1440 - age) * 2 * Math.PI;
    const up = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour)) * (180 / Math.PI);
    const across = this.#across(bearing(hour, declination, lat));
    gl.uniform4f(p.at("uLuna"), across, 0.36 + (up / this.#top) * (this.#ceiling - 0.36), full * ramp(-1, 8, up) * (1 - this.#rush) * (1 - this.#cloud * 0.5), age);

    // It leans as it does in the sky there: north is up only when it stands in the south.
    const lean = Math.atan2(Math.sin(hour), Math.tan(lat) * Math.cos(declination) - Math.sin(declination) * Math.cos(hour));
    const light = moonLight(moon, -lean);
    // The moon is in the sky's program, and the ground is painted for the picture's own.
    const ground = surveys.get(gl) ?? grounds.get(p);
    gl.uniform4f(p.at("uLunar"), ...light.sun, ground?.done ? 1 : 0);
    gl.uniformMatrix3fv(p.at("uTurn"), false, light.turn);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, ground?.done ? ground.ground : null);
    gl.uniform1i(p.at("uGround"), 2);
    gl.activeTexture(gl.TEXTURE0);
  }

  #label(day: number, sun: SunDay, curve: Float32Array, ahead: number) {
    const clock = (minute: number) => clockTime((minute + ahead) % 1440);
    const scene = this.root.querySelector<HTMLElement>(".scene")!;
    const [rise, set] = this.root.querySelectorAll<HTMLElement>(".edge") as unknown as [HTMLElement?, HTMLElement?];
    const at = this.root.querySelector<HTMLElement>(".at");
    // A picture without the times written on it says what it shows by itself.
    if (!rise || !set || !at) return;
    const w = scene.clientWidth;
    const h = scene.clientHeight;
    const put = (el: HTMLElement, x: number, y: number) => {
      el.style.transform = `translate(${Math.min(w - el.offsetWidth - 10, Math.max(10, x - el.offsetWidth / 2)).toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    // Each time stands under where the sun rises or sets. When that is out of the picture, the time
    // waits at its edge with an arrow that way.
    const { noon, declination } = this.#path();
    const lat = (this.lat * Math.PI) / 180;
    const sunAt = (minute: number) => this.#across(bearing(((minute - noon) / 1440) * 2 * Math.PI, declination, lat)) * w;
    const mark = (minute: number | null) => {
      if (minute === null) return { x: 0, text: "" };
      const x = sunAt(minute);
      const text = clock(minute);
      return { x, text: x < 0 ? `‹ ${text}` : x > w ? `${text} ›` : text };
    };
    const up = mark(sun.sunrise);
    const down = mark(sun.sunset);
    rise.textContent = up.text;
    set.textContent = down.text;
    // The two times need room between them.
    let a = up.x;
    let b = down.x;
    if (sun.sunrise !== null && sun.sunset !== null && Math.abs(b - a) < 58) {
      const push = ((58 - Math.abs(b - a)) / 2) * (b < a ? -1 : 1);
      a -= push;
      b += push;
    }
    // Both behind the same edge, they stand one over the other there.
    const together = (up.x < 0 && down.x < 0) || (up.x > w && down.x > w);
    put(rise, a, h * 0.64 + 10);
    put(set, b, h * 0.64 + 10 + (together ? 20 : 0));

    const altitude = heightAt(curve, this.#shown);
    at.textContent = clock(this.#shown);
    at.classList.toggle("on", this.#held !== null || this.#playing > 0 || this.hasAttribute("now") || this.hasAttribute("time"));
    const y = h * (1 - (0.36 + ((altitude + 0.833) / this.#top) * (this.#ceiling - 0.36)));
    const disc = h * 0.034;
    // Over the sun, or under it when there is no room above.
    put(at, sunAt(this.#shown), y < disc + 34 ? y + disc + 10 : Math.min(h * 0.64 - 52, y - disc - 26));

    // Turned to the moon, the picture says so: the moon has its name and its way across the sky drawn,
    // as the sun has by day, and the sun's name waits at the edge it is behind.
    const lunar = this.root.querySelector<SVGElement>(".lunar"), named = this.root.querySelector<HTMLElement>(".moon"), sunward = this.root.querySelector<HTMLElement>(".sunward");
    if (lunar && named && sunward) {
      const over = this.#over, bound = this.#bound;
      // Not while the days go by fast: the moon and its way would race round the sky.
      const calm = 1 - this.#rush;
      lunar.style.opacity = (over * this.path * calm).toFixed(2);
      sunward.style.opacity = over.toFixed(2);
      named.style.opacity = (over * calm).toFixed(2);
      if (over > 0.01 || bound) {
        const from = Math.round(this.#along / 10) * 10 - 420;
        const key = [Math.round(this.#day * 40), from, this.lat, this.lon].join();
        if (key !== this.#tracked) {
          this.#tracked = key;
          this.#track = Array.from({ length: 85 }, (_, i) => this.#moonAt(from + i * 10));
        }
        const high = (up: number) => h * (1 - (0.36 + (up / this.#top) * (this.#ceiling - 0.36)));
        let d = "", last = NaN;
        for (const { up, turns } of this.#track) {
          const x = this.#across(turns) * w;
          // Only while it is up, and not across the picture where it goes round behind.
          if (up < 0 || x < -w || x > 2 * w) { last = NaN; continue; }
          d += `${Number.isNaN(last) || Math.abs(x - last) > w ? "M" : "L"}${x.toFixed(1)} ${high(up).toFixed(1)}`;
          last = x;
        }
        const line = lunar.querySelector("path")!;
        if (line.getAttribute("d") !== d) line.setAttribute("d", d);
        const moon = this.#moonAt();
        const mx = this.#across(moon.turns) * w;
        // The line goes behind the moon, not across its face.
        const hole = lunar.querySelector("circle")!;
        hole.setAttribute("cx", mx.toFixed(1));
        hole.setAttribute("cy", high(moon.up).toFixed(1));
        hole.setAttribute("r", (h * 0.034).toFixed(1));
        // While the picture is on the sun and the moon is up in the dark, the moon's name waits at the
        // edge it is behind, fainter while the time is held, and goes with the picture when it turns there.
        const out = mx < 0 || mx > w, name = mx < 0 ? "\u2039 Moon" : mx > w ? "Moon \u203a" : "Moon";
        if (named.textContent !== name) named.textContent = name;
        put(named, mx, high(moon.up) + h * 0.05 + 8);
        named.style.opacity = ((bound ? Math.max(over, this.#pulled ? 0.55 : 0.9) : out ? 0 : over) * calm).toFixed(2);
        const sx = sunAt(this.#shown), text = sx < 0 ? "‹ Sun" : sx > w ? "Sun ›" : "Sun";
        if (sunward.textContent !== text) sunward.textContent = text;
        put(sunward, sx, h * 0.64 - 30);
      }
    }

    const light = sun.daylight === 0 ? "the sun does not rise" : sun.daylight >= 1439 ? "the sun does not set" : `${duration(sun.daylight)} of sun`;
    const said = `${isoDay(day)}: ${light}${sun.sunrise === null ? "" : `, sunrise ${clock(sun.sunrise)}`}${sun.sunset === null ? "" : `, sunset ${clock(sun.sunset)}`}`;
    if (said !== this.#said) scene.setAttribute("aria-label", (this.#said = said));
    scene.setAttribute("aria-valuenow", String(Math.round(this.#shown)));
    scene.setAttribute("aria-valuetext", `${clock(this.#shown)}, the sun is ${altitude > -0.833 ? "up" : "down"}`);
  }

  /** Without WebGL: the sun's path over a dark lake. */
  #plain(curve: Float32Array) {
    const y = (altitude: number) => 100 - (36 + ((altitude + 0.833) / this.#top) * (this.#ceiling - 0.36) * 100);
    const path = [...curve].map((a, i) => `${i * 15} ${y(a).toFixed(2)}`).join("L");
    this.root.querySelector("svg")!.innerHTML = `<rect width="1440" height="100" fill="${css(this.inks.night, 0.18)}"/>
      <path d="M${path}L1440 64L0 64Z" fill="${css(this.inks.day, 0.35)}"/>
      <rect y="64" width="1440" height="36" fill="${css(this.inks.surface)}"/>
      <rect x="${this.#shown}" width="2" height="64" fill="${css(this.inks.ink)}"/>`;
  }
}
