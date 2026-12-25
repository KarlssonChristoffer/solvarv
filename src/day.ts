import { css, still } from "./element.js";
import { Gaze, Peek, type Peeking } from "./gaze.js";
import { DEGREE, ROUND, SHORE, Tilt, around, sunUpAt, tiltFor, upAt } from "./tilt.js";
import { lightOf, sunHigh } from "./light.js";
import { linger } from "./linger.js";
import { Feed, stormNow, type Weather } from "./live.js";
import { lean, slid } from "./head.js";
import type { Frame } from "./frame.js";
import { size, turn, type GL, type Program } from "./gl.js";
import { grounds, Survey } from "./ground.js";
import { Trees } from "./trees.js";
import { COLUMNS, cover, crests, peaksAt, ROWS } from "./peaks.js";
import { rise } from "./rise.js";
import { moonAt, moonLight } from "./luna.js";
import { SolvarvPicture } from "./picture.js";
import { auroraAt, auroraForm, type AuroraSight } from "./oval.js";
import { airAt, airOf, between, dice, swims, swum, type Air } from "./air.js";
import { GOOSE, SWIFT, birdsAt } from "./birds.js";
import { CYGNET, DIVER, FOX, SWAN, foxAt, swimmersAt } from "./swimmers.js";
import { SWIMS } from "./scene-swim.js";
import { BACK, BANK, BLAZE, BUGS, CAMP, FALLING, FAR, FLOCK, FROZEN, GROUND, GROVE, HEAPS, HEAVENS, HILLS, HOMEFRONT, HOMELAND, HOMEWOOD, INLET, LAKE, LANDSCAPE, LEDGE, LIGHTS, LIT, MARSH, NEAR, PINED, SKERRIES, SONGS, STONE, STORM, SUNNY, TUFTS, WILD, WOOD } from "./scene-day.js";
import { ISLES_AT, ISLES_REACH } from "./scene-islets.js";
import { FEN_AT, FEN_REACH, NEST, SNAG, STAND } from "./scene-fen.js";
import { BRINK_AT, BRINK_REACH, EYE, F as FLAT, PINE } from "./scene-brink.js";
import { HIGH, sunlit } from "./scene-sun.js";
import { BEE, BUTTERFLY, DRAGONFLY, GLOW, MOTH, insectsAt } from "./insects.js";
import { WILDS } from "./scene-wild.js";
import { BULLFINCH, CHAFFINCH, CROW, OWL, PECKER, POINT_DEEP, SQUIRREL, TIT, wildlifeAt } from "./wildlife.js";
import { FLAKES } from "./scene-fall.js";
import { DAY, altitudes, clockTime, duration, isoDay, parseDay, solarDay, summerTime, sunDay, wallClock, warmth, type SunDay } from "./sun.js";

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
/** The same as the shader's smoothstep, of what `ramp` gives. */
const ease = (t: number) => t * t * (3 - 2 * t);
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
/** The grown trees of each context, painted once, and where they are kept in it. */
const groves = new WeakMap<GL, Trees>();
const TREES_UNIT = 1;
/** The mountains' ground, worked out once for the page, and the contexts that have it. It lies on a texture unit of its own, over those the
 *  pictures use, and stays there. */
const PEAKS_UNIT = 30;
let ground: Uint8Array | null = null, skyline: Float32Array[] | null = null, rising = false;
const raised = new WeakMap<GL, WebGLTexture>();
/** Begins on it at once. */
function begin() {
  if (rising) return;
  rising = true;
  rise((pixels) => { ground = pixels; skyline = crests(pixels); });
}
/** True when it is there for this context. */
function raise(gl: GL): boolean {
  const had = raised.get(gl);
  if (had && gl.isTexture(had)) return true;
  begin();
  if (!ground) return false;
  const texture = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + PEAKS_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, COLUMNS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, ground);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  raised.set(gl, texture);
  return true;
}
/** The way to the near point's foot, in turns, as in the scene. */
const CAPE = 0.336;
/** From where to where round the headland has anything to draw, in turns from north, and so its pines and grass in front, and the camp with
 *  all that grows round it. Measured over the year, with a little to spare for the wind. */
const HOME = [-0.27, 0.285] as const, FRONT = [-0.225, 0.183] as const, CAMPS = [-0.175, 0.198] as const;
/** How much further those reach when the eye has moved all the way to one side. */
const SWAYS = 0.0125;
/** How many minutes a drag the width of the picture moves the time: under half a day, so it is calm to steer. */
const DRAG = 600;
/** The nearest way round from one way to another, in turns, -0.5 to 0.5. */
const half = (turns: number) => turns - Math.round(turns);
/** What the camera looks at. */
type Subject = "sun" | "moon" | "lights" | "rainbow";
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
/** How much of the lake is frozen by the season, 0 to 1, that far from the equator. */
const iced = (warm: number, north: number) => ramp(0.55, 1, -warm) * ramp(48, 58, north);
/** Back and forth from 0 to 1 over `days`. */
const sway = (day: number, days: number) => Math.abs((((day / days) % 1) + 1) % 1 * 2 - 1);
/** The programs that are not built in the way that is faster on Windows (`strict` in gl.ts). Numbers are rounded another way in that, and in these what is
 *  drawn by chance would be seen to change: the cracks in the bark, the colour of each blade, the sparks. The last three gain nothing by it. */
const STEADY = new Set([HOMEFRONT, TUFTS, BLAZE, SONGS, BUGS, LIGHTS]);
/** The programs that have been told what stands on the shores. */
const planted = new WeakSet<Program>();
/** Birds are drawn this much lower than they fly, so that they are seen while the camera looks level. */
const LOWER = 0.54;
/** As many birds as the picture can draw at once. */
const BIRDS = 16;

/** What the time on show is, sent with `solvarv-time`. */
export type DayTime = {
  /** The minute of the day on the wall, 0 to 1439. */
  minute: number;
  /** If it is running through the day by itself. */
  playing: boolean;
  /** If it was dragged or played to, and not asked for with `time`. */
  held: boolean;
};

/** The animals the picture can have. A skein is of geese or of cranes, which look alike that far off. */
export type Animal = "skein" | "swift" | "gull" | "raven" | "osprey" | "swan" | "cygnet" | "diver" | "goldeneye" | "fox" | "squirrel" | "tit" | "bullfinch"
  | "chaffinch" | "crow" | "owl" | "woodpecker" | "butterfly" | "moth" | "dragonfly" | "bee" | "glow-worm";
/** An animal in the picture: where its middle is, in parts of the width and height of what is seen, from the top left, and how far out
 *  from there it reaches, in parts of that height. */
export type Found = { kind: Animal; x: number; y: number; size: number };
const COATS: Record<number, Animal> = { [TIT]: "tit", [BULLFINCH]: "bullfinch", [CHAFFINCH]: "chaffinch", [CROW]: "crow" };
const INSECTS: Record<number, Animal> = { [BUTTERFLY]: "butterfly", [DRAGONFLY]: "dragonfly", [BEE]: "bee", [GLOW]: "glow-worm" };
/** Which way the osprey sits on its nest, how high over the horizon, and how far out from its middle it reaches, in picture heights. */
const OSPREY = (() => {
  const { x, z } = SNAG, far = Math.hypot(x, z), across = NEST.at[0] + 0.12, high = NEST.at[1] + 0.22 + 0.2;
  return { turn: FEN_AT + (Math.atan2(x, z) + across / far) / (2 * Math.PI), up: (FLAT * (high - EYE)) / far, size: (FLAT * 0.36) / far, deep: (FLAT * EYE) / far };
})();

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
 * @attr {number} ceiling - How high in the picture the sun and the moon go at most, 0.5 to 0.97. When they climb higher the camera tilts up after them. Default 0.93.
 *
 * @slot still - An `<img>` to show at once, over all of the picture. It fades away when the live picture has been drawn with all that is in sight, or at the first press after it has been drawn at all, and stays where that cannot be.
 *
 * @cssprop [--solvarv-height=auto] - Height of the picture. Without it, the width sets it.
 * @cssprop [--solvarv-radius=14px] - Corner radius.
 *
 * @fires solvarv-weather - When it has new weather to draw, with the weather in `event.detail`.
 * @fires {CustomEvent<DayTime>} solvarv-time - The time on show changed.
 * @fires {CustomEvent<AuroraSight>} solvarv-aurora - What can be seen of the northern lights changed. `detail` is `sight`.
 * @fires {CustomEvent<Peeking | null>} solvarv-peek - Where one looks changed while one looks around. `detail` is `peeking`, and null when it ends.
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
  /** Each is a small program, or a few that draw in front of one another in the same picture, as the graphics card takes far longer to build one large
   *  one. The sky is six pictures, each with what stands nearer than the one before it: the sky itself, the low clouds, a thunderhead on the
   *  days that have one, all of them together, the mountains, and the far shore with its trees worked out just before it. Then comes what stands
   *  nearer: the point, the shore to the west with its rock on its own, the headland to the north, the camp there and what grows round it, the birds and the
   *  animals while any are in sight, the islets and the marsh. The last is the lake, with all that it mirrors. */
  protected override under(): ReturnType<SolvarvPicture["under"]> {
    // The storm drawn, which is on its way to the one asked for, decides, so the lights fade and do not go out at once.
    const kp = Math.max(this.kp, this.#oval?.kp ?? 0);
    const { needs } = auroraAt(this.lat, this.lon, kp);
    const night = Number.isNaN(this.#altitude) ? this.sight.dark : this.#altitude < -4;
    // Too weak to be seen from here, or in a sky that is still light, they are no more than a hint at the horizon: the still picture does not lie on for that.
    const seen = kp >= needs && (Number.isNaN(this.#altitude) ? this.sight.dark : this.#altitude < -8);
    const wide = this.#aspect(), point = this.#across(CAPE) * wide, k = Math.min(1.2, Math.max(0.8, wide * 0.55));
    // What lies outside of the picture is not drawn. The first picture does not wait for what has no more than a sliver at the edge, up to 3 %
    // of the width.
    const sways = SWAYS * Math.abs(this.#eye[0]);
    const sight = (from: number, to: number) => {
      const inside = 0.5 + (((to - from) / 2 + sways) * ROUND) / wide - Math.abs(this.#across((from + to) / 2) - 0.5);
      return { idle: inside < -0.005, passing: inside < 0.03 };
    };
    const round = (at: number, reach: number) => sight(at - reach, at + reach), camp = sight(...CAMPS);
    return [
      // Made ready by day already, or the picture would stand still for it in the middle of the sunset.
      { as: "uGlow", scene: needs <= 9 && kp > needs - 1.2 ? LIGHTS : null, idle: !night, passing: !seen, glass: true, soft: 0.6 },
      { as: "uBack", scene: BACK, need: true, glass: true },
      // The low clouds, which a clear day does not have: its first picture does not wait for them.
      { as: "uHeap", scene: HEAPS, need: this.#deck[0]! > 0.03, idle: !(this.#deck[0]! > 0.03), glass: true },
      // Only a day with a thunderhead has this one built. The picture waits for it when it opens on such a day, not when one is on its way.
      { as: "uStorm", scene: this.#kind[1]! > 0.01 ? STORM : null, need: this.#kind[1]! > 0.5, glass: true },
      { as: "uClear", scene: HEAVENS, need: true, glass: true },
      { as: "uHills", scene: HILLS, need: true, glass: true },
      { as: "uWood", scene: WOOD, need: true, glass: true },
      { as: "uSky", scene: FAR, need: true, mips: true, glass: true },
      // The near point reaches so far to each side of its foot, and a little further as the eye moves.
      { as: "uNear", scene: NEAR, more: [BANK], need: true, glass: true, idle: point > wide + 0.65 * k + 0.02 || point < -0.5 * k - 0.02 },
      // The shore at one's feet to the west-south-west comes a moment after the first picture. The headland reads it, so as not to
      // lay its own shallows and stones over the rock there.
      { as: "uStone", scene: STONE, ...round(BRINK_AT, BRINK_REACH), group: "west", whole: true },
      { as: "uBrink", scene: LEDGE, more: [PINED], ...round(BRINK_AT, BRINK_REACH), group: "west" },
      // The headland is to the north, and is not drawn while one looks away from it.
      { as: "uFloor", scene: GROUND, need: true, ...sight(...HOME), glass: true, group: "home", whole: true },
      { as: "uHome", scene: HOMELAND, need: true, ...sight(...HOME), glass: true, group: "home" },
      // Its pines and grass are a picture of their own, so that neither program takes long to build.
      { as: "uFront", scene: HOMEWOOD, more: [HOMEFRONT], need: true, ...sight(...FRONT), glass: true, group: "home" },
      // The camp on it, and what grows round it, come a moment after the rest, the first time: the
      // picture does not wait for them. The camp's fire lights the headland, so it reads the two before it.
      { as: "uCamp", scene: LIT, more: [CAMP], ...camp },
      { as: "uBlaze", scene: BLAZE, ...camp },
      { as: "uInlet", scene: INLET, ...camp },
      { as: "uGrove", scene: GROVE, ...camp },
      { as: "uFowl", scene: this.#iced ? (this.#rush > 0.02 && !this.#stocked ? null : FROZEN) : this.#birds + this.#swims ? FLOCK : null, glass: true, passing: !this.#iced },
      { as: "uWild", scene: this.#wilds ? WILD : null, more: [SONGS, BUGS], passing: true },
      // The islets to the south come a moment after the first picture, and are not drawn while one looks away from them.
      { as: "uIsles", scene: SKERRIES, ...round(ISLES_AT, ISLES_REACH) },
      // And the marsh to the east.
      { as: "uFen", scene: MARSH, more: [TUFTS], ...round(FEN_AT, FEN_REACH) },
      // The sky and the lake, which mirrors what is in the ones before it. The picture lays the shores that are near over it.
      { as: "uLake", scene: LAKE, need: true },
    ];
  }
  /** Fog, rain, snow and lightning are laid over the picture on the days that have them, and the sun's light in the air by day. */
  protected override over() {
    const { air } = this.#around(this.weather, this.#now, 0);
    const now = (i: number, of: number[], goal: number[]) => Math.max(of[i]!, goal[i]!) > 0.003;
    const falls = now(1, this.#kind, air.kind) || now(0, this.#fall, air.fall) || now(1, this.#fall, air.fall) || now(3, this.#kind, air.kind);
    const sunny = sunlit(this.#altitude, this.#deck[0]!);
    // The rays are in the fog and the snowfall, not behind them.
    return [...(falls ? [{ as: "uScene", scene: FALLING }] : []), { as: "uScene", scene: SUNNY, need: true, idle: !sunny, mips: !(this.#altitude >= HIGH) }];
  }
  protected override hurries(scene: string) { return !STEADY.has(scene); }
  /** Rain, birds and the northern lights are made ready in a quiet moment, one at a time, and not when a day rolls by that has the
   *  first of them: the picture stands still while a program is built. */
  protected override later(): string[] {
    if (this.#stocked) return [];
    const { needs } = auroraAt(this.lat, this.lon, this.kp);
    return [FALLING, FLOCK, ...(Math.abs(this.lat) < 50 ? [] : [FROZEN]), WILD, SONGS, BUGS, ...(needs > 9 ? [] : [LIGHTS])];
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
  #gl: GL | null = null;
  /** The way the camera faces, in turns from north through east, and how it turns. */
  #gaze = new Gaze();
  get #look() { return this.#gaze.look; }
  /** The look round with the time held, and what was told of it last. */
  #peek = new Peek();
  /** How far off the camera stands from what it looks at, and how far that is to be. */
  #tilt = new Tilt();
  #tilted = 0;
  #peeked = "";
  /** The minute the time stands still at while one looks around, as `#held` has it, and the day it was then at the place.
   *  What the time did before is kept beside it, and goes on afterwards. */
  #still: number | null = null;
  #calendar: number | null = null;
  /** How much shows of what is written on the picture, 0 to 1: none while one looks around. */
  #written = 1;
  /** The time that is held just now, by a look round or else by hand, and how fast it plays, which it does not while one looks around. */
  get #stays() { return this.#still ?? this.#held; }
  get #plays() { return this.#peek.on ? 0 : this.#playing; }
  /** What it looks at. */
  #subject: Subject = "sun";
  /** If a hand has had hold of the time since the camera was last free: then it stays where it was left,
   *  and does not go looking for the moon, the northern lights or a rainbow by itself. */
  #hand = false;
  /** How far the time has been taken by hand since the camera was stopped beside the sun, in minutes. */
  #taken = 0;
  #clockWas = NaN;
  /** If it is on its way to where the sun will be, and not after the sun, and the way it waits while the moon races. */
  #aimed = false;
  #aim: number | null = null;
  #races = false;
  /** The minute on the wall that whoever leads the time will end at, on the date that is asked for. */
  #ahead: number | null = null;
  /** The date that is on, if it is not the one that is asked for yet, and if the time runs on to it, 1, or back, -1. */
  #aheadDay = NaN;
  #run = 0;
  /** How far to the side of the middle the sun is held, in parts of the picture's width. */
  #lean = 0;
  #leaning = 0;
  /** How far the eye has moved with the pointer, -1 to 1 to the right and up, and where it is on its way to. */
  #head = [0, 0];
  #headTo = [0, 0];
  /** The same as it is drawn: zoomed in the eye moves less, so what is near goes no faster over the screen. */
  get #eye(): [number, number] { return [this.#head[0]! * this.#peek.size, this.#head[1]! * this.#peek.size]; }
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
  /** How far the camera has turned from the sun to the moon, 0 to 1, what that was when the turn began, and if the moon is up in the dark. */
  #over = 0;
  #overWas = 0;
  #bound = false;
  /** How much of a rainbow there is, and for how long the weather has been right for one. */
  #bow = 0;
  #bowFor = 0;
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
  /** If the date before was asked for only just before it, as when an arrow is held. */
  #many = false;
  /** If what other days and nights need is there. */
  #stocked = false;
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
  /** Those that swim on the lake. */
  #swim_ = [new Float32Array(SWIMS * 4), new Float32Array(SWIMS * 4), new Float32Array(SWIMS)] as const;
  #swims = 0;
  /** If the lake is frozen, and has what lies on the ice instead of them. */
  #iced = false;
  /** The animals in the trees, four numbers of each in each. */
  #wild = ["uWildA", "uWildB", "uWildC", "uWildD"].map((name) => ({ name, of: new Float32Array(WILDS * 4) }));
  #wilds = 0;
  /** What they are and where, across and up in the whole picture in its heights, and how far out each reaches. */
  #found: { kind: Animal; x: number; y: number; size: number }[] = [];

  /** "2026-12-14". Without it: today at the place. */
  get date(): string {
    const day = parseDay(this.getAttribute("date") ?? "");
    return isoDay(Number.isFinite(day) ? day : this.#calendar ?? wallClock(Date.now(), this.timezone).day);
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
  get #today() { return parseDay(this.date) === (this.#calendar ?? wallClock(Date.now(), this.timezone).day); }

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
    const x = this.#across(bearing(((this.#shown - noon) / 1440) * 2 * Math.PI, declination, (this.lat * Math.PI) / 180)), up = this.#sunUp();
    return { ...this.#seen(x, 1 - sunUpAt(up)), altitude: up, lean: this.#leaning };
  }

  /** Which way the sun crosses the sky at this place on this day, 1 to the right and -1 to the left, or the moon while the
   *  sun is down and the picture is turned to it. In the tropics that changes over the year: it goes to the right where it passes to the south. */
  get heading(): 1 | -1 {
    if (Number.isNaN(this.#minute) || Number.isNaN(this.#day)) return this.lat < 0 ? -1 : 1;
    const { declination } = this.#over > 0.5 && this.#altitude < 0 ? this.#moonAt() : this.#path();
    return (this.lat * Math.PI) / 180 < declination ? -1 : 1;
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
    return { altitude: up, age, lit, ...this.#seen(this.#across(turns), 1 - upAt(up)), turned: this.#over };
  }
  /** The moon at a minute of the day on show. It stands where the sun will be in as many months as the moon is weeks past new. */
  #moonAt(shown = this.#along, day = this.#day, noon = this.#path().noon) {
    const { age, lit } = moonAt(day * DAY + shown * 60_000);
    const { declination } = solarDay(Math.round(day + age * 365.25), this.place);
    const lat = (this.lat * Math.PI) / 180;
    const hour = ((shown - noon) / 1440 - age) * 2 * Math.PI;
    const up = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour)) * (180 / Math.PI);
    const peak = Math.asin(Math.min(1, Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination))) * (180 / Math.PI);
    return { age, lit, up, peak, hour: hour / (2 * Math.PI), declination, turns: bearing(hour, declination, lat) };
  }

  /** What there is to see at a moment with the sun at `altitude`: how much the moon is worth turning to, 0 to 1, which
   *  way it stands, and if the northern lights show and on which side of the sky, in turns. Where they stand right above,
   *  that is the side of the pole, so a storm that only grows does not turn the camera right round. */
  #sights(altitude: number, day: number, minute: number, noon: number, declination: number) {
    if (!this.seeksMoon || Number.isNaN(altitude) || Number.isNaN(day)) return { moon: 0, up: 0, turns: 0, lights: false, side: 0 };
    const { up, peak, hour, declination: high } = this.#moonAt(minute, day, noon);
    // Only on a night when it is worth it: one that gets properly dark, with a moon that climbs clear of
    // the horizon, and not in the light nights of summer.
    const deep = -(90 - Math.abs(this.lat + (declination * 180) / Math.PI));
    const night = ramp(-11, -13, deep) * ramp(5, 9, peak);
    const today = Math.round(day) === wallClock(Date.now(), this.timezone).day;
    const kp = this.#kpAt(day + (minute + summerTime(Math.round(day), this.timezone)) / 1440 - 0.5, today);
    // Behind a closed cover of clouds there are none to look at. Only weather that is known closes it.
    const closed = ((this.#feed.own ?? (today ? this.#feed.read() : null))?.cloud ?? 0) > 0.9;
    const { needs, above, facing } = auroraAt(this.lat, this.lon, kp);
    // One that goes by overhead is not chased round, as the sun is not.
    const lat = (this.lat * Math.PI) / 180, way = around((at) => bearing(at * 2 * Math.PI, high, lat), hour, peak);
    return { moon: ramp(-5, -11, altitude) * ramp(1, 5, up) * night, up, turns: way, lights: altitude < -8 && kp >= needs && !closed, side: (above ? this.lat < 0 : facing === "south") ? 0.5 : 0 };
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

  /** Looks around with the time held. `turn` is the way to look, 0 to 1 round from north through east, `up` how high
   *  the middle of what is seen is, in picture heights: 0.5 has the water at the foot of the picture and the horizon at 0.36, and 1.6 is as far up as one can look. `zoom` is how many times
   *  larger it is, 1 to 8. What is left out stays as it is, and `{}` holds the time and looks where it did. It glides
   *  there, the short way round, and at once for someone who wants less motion. The time stands still at the moment on show, also if it followed the clock
   *  or was playing, and the camera follows nothing, while the water, the fire, the clouds and the animals go on. `null` ends it: it zooms out,
   *  the camera goes softly back to what it looked at, and the time goes on as before. A time that is set meanwhile is gone to then. */
  peek(to: { turn?: number; up?: number; zoom?: number } | null) {
    const peek = this.#peek;
    if (to === null) {
      if (!peek.on) return;
      peek.end();
      this.#still = this.#calendar = null;
    } else {
      if (!peek.on) {
        peek.begin(this.#look, this.#gaze.speed);
        this.#calendar = wallClock(Date.now(), this.timezone).day;
        this.#pulled = false;
        // A day that rolls by goes on to the time it was on its way to.
        if (this.#roll) this.#still = this.#roll.end;
        else if (!Number.isNaN(this.#minute)) {
          this.#still = this.#minute = this.#shown;
          this.#pace = 0;
        }
      }
      peek.ask(to);
    }
    this.wake();
  }
  /** Where one looks now, on the way to where `peek` was asked to go too, or null when one does not look around. */
  get peeking(): Peeking | null { return this.#peek.on ? this.#peek.at : null; }
  /** The animal at a place in the picture, in parts of the width and height of what is seen from the top left, or null. Near one is enough, as they are small and move. */
  within(x: number, y: number): Found | null {
    if (Number.isNaN(this.#look)) return null;
    const wide = this.#aspect(), size = this.#part.size;
    let best: Found | null = null, nearest = Infinity;
    for (const one of this.#found) {
      const at = this.#seen(one.x / wide, 1 - one.y), reach = one.size / size;
      const off = Math.hypot((at.x - x) * wide, at.y - y);
      // Of two that lie over each other it is the one whose middle is nearer, for how large it is.
      if (off > reach + 0.012 || off / (reach + 0.012) >= nearest) continue;
      nearest = off / (reach + 0.012);
      best = { kind: one.kind, ...at, size: reach };
    }
    return best;
  }
  /** What is seen, and what the water in it mirrors. */
  protected override framed(): Frame | null {
    const { x, y, size } = this.#part;
    if (size === 1 && y === 0) return null;
    // Round a part of it is what the camera sees by itself, or what is nearest to that with the part in it.
    const all = { x: 0, y: Math.min(y, Math.max(y + size - 1, this.#tilt.low || 0)), size: 1 };
    if (size === 1) return { ...all, glass: null, all };
    // How far under the horizon the water in sight is, from the farthest to the nearest.
    const far = Math.max(0, 0.36 - y - size), near = 0.36 - y;
    if (near <= 0) return { x, y, size, glass: null, all };
    // A wave mirrors a little to every side of what still water does. Close under the far shore, and before the near point, the
    // mirror image is that of what stands a little lower than the water is deep.
    const wide = this.#aspect(), point = Math.abs((this.#across(CAPE) - x) * wide) < 0.8 || Math.abs((this.#across(CAPE) - x - size) * wide) < 0.8;
    const low = 0.36 + far * 1.05 - (point || far < 0.12 ? 0.078 : 0.01) - 0.04 * size, high = 0.36 + near * 1.2 + 0.08 * size;
    return { x, y, size, glass: [x - 0.08 * size, low, x + 1.08 * size, high], all };
  }
  /** What is seen: its lower left corner in the picture, and how much of it, across and up. */
  get #part() {
    const { size, up } = this.#peek, y = up - size / 2;
    return { x: 0.5 - size / 2, y: Math.abs(y) < 1e-9 ? 0 : y, size };
  }
  /** Where a place in the whole picture is in what is seen of it, both in parts from the top left. */
  #seen(x: number, y: number): { x: number; y: number } {
    const { size, y: low } = this.#part;
    return size === 1 && low === 0 ? { x, y } : { x: 0.5 + (x - 0.5) / size, y: 1 - (1 - y - low) / size };
  }

  /** Runs through the day from the time on show, once around in `seconds`, `rounds` times, slowest
   *  while the sun comes up and goes down. It ends at
   *  the time it began and stays there. `Infinity` rounds go on until `pause`, or until it is touched. */
  play(seconds = 9, rounds = 1) {
    if (still()) return;
    if (Number.isNaN(this.#minute)) this.#minute = 0;
    this.#minute = this.#shown;
    this.#held = this.#ahead = null;
    this.#pulled = false;
    this.#gaze.resume();
    this.#left = rounds * 1440;
    this.#playing = 1440 / seconds;
    this.wake();
  }
  /** Stops where it is, and stays there. */
  pause() {
    if (!this.#playing) return;
    this.#playing = 0;
    this.#hand = true;
    this.#minute = this.#held = this.#shown;
    this.wake();
  }
  /** Lets the camera choose for itself what to look at again: the northern lights, else the moon, once it is dark, and
   *  else the sun. After the time has been taken by hand it stays where it was left until this is called.
   *  `minute` is where on the wall the time is about to be led on the date that is asked for, so
   *  that it sets off at once for what will be there: on `day` if that is another date, and with `by` minutes to
   *  run there, back if below 0. If that is right behind, it goes round on the side the sun goes. */
  look(minute?: number, day?: number, by = 0) {
    this.#hand = false;
    this.#ahead = minute ?? null;
    this.#aheadDay = day ?? NaN;
    this.#run = Math.sign(by);
    this.#gaze.resume();
    this.wake();
  }
  /** Holds the time at `minute` on the wall, which may be a fraction, as a drag across the picture
   *  does. While `pulled` it keeps up closely, for a control that is being turned by hand, and the
   *  camera stays with what it looks at; `"led"` keeps up as closely with a page that moves the time by
   *  itself, and leaves the camera free. Without it, it glides there. With
   *  no minute it stops where it is, also if it was playing or still gliding, which is the way to take
   *  hold before pulling. */
  hold(minute?: number, pulled: boolean | "led" = false) {
    if (Number.isNaN(this.#minute)) return;
    const led = pulled === "led", to = this.#ahead;
    if (pulled && !led) this.#take();
    this.#pulled = !!pulled;
    if (minute === undefined) {
      this.#minute = this.#shown;
      this.#pace = 0;
      return this.#hold(this.#shown);
    }
    // Where the date does not glide there but jumps, it is the date that is asked for that says if it is summer time.
    const ahead = summerTime(still() || !this.opened ? parseDay(this.date) : Math.round(this.#day), this.timezone);
    this.#hold((((minute - ahead) % 1440) + 1440) % 1440);
    // It comes to rest where it was led to: that is still the same way there.
    if (led || (!pulled && to !== null && Math.abs(minute - to) < 0.5)) this.#ahead = to;
  }
  /** A hand takes hold of the time, and the camera stops in it. */
  #take() {
    if (this.#pulled && this.#hand) return;
    this.#hand = true;
    this.#taken = 0;
    this.#gaze.grab();
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    // A time that is asked for goes before the one that was dragged to.
    if ((name === "time" || name === "now") && value !== null) {
      this.#held = this.#ahead = null;
      this.#playing = 0;
      this.#hand = false;
    }
    // Without a date it is today, which may be another day there.
    if (this.#calendar !== null && (name === "date" || name === "timezone")) this.#calendar = wallClock(Date.now(), this.timezone).day;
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
    begin();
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
      // The day is pulled along like a strip, and the sun goes the way the hand does: a grab takes hold of the time on show wherever it lands,
      // and the time moves as far as the pointer does, a picture's width for DRAG minutes. Let go
      // while moving and it runs on a little and comes to rest. A finger has to move sideways a
      // little first, so a page scrolled by touch does not change the time.
      let grip: { id: number; x: number; y: number; from: number; way: number; on: boolean; touch: boolean; trail: [number, number][] } | null = null;
      const minutes = (dx: number) => (dx / Math.max(1, scene.getBoundingClientRect().width)) * DRAG;
      const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
      scene.addEventListener("pointerdown", (e) => {
        if (e.button || Number.isNaN(this.#minute) || this.#peek.on) return;
        // It stops where it is, also if it was playing or still running on from a throw.
        this.#minute = this.#shown;
        this.#pace = 0;
        this.#hold(this.#shown);
        grip = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.#shown, way: this.heading, on: false, touch: e.pointerType !== "mouse", trail: [[e.timeStamp, e.clientX]] };
        scene.setPointerCapture?.(e.pointerId);
        scene.classList.add("held");
        this.#take();
        this.#pulled = true;
      });
      scene.addEventListener("pointermove", (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        // A look round began with the hand on the picture: the time is let go of.
        if (this.#peek.on) return release(false);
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
        this.#hold(wrap(grip.from + grip.way * minutes(dx)));
      });
      const release = (thrown: boolean) => {
        if (grip?.on && thrown && !still()) {
          const [t0, x0] = grip.trail[0]!, [t1, x1] = grip.trail[grip.trail.length - 1]!;
          // How fast it moved just before it was let go, in minutes a second, and it runs on a quarter of a second of that.
          const speed = t1 - t0 > 10 && performance.now() - t1 < 80 ? (grip.way * minutes(x1 - x0)) / ((t1 - t0) / 1000) : 0;
          if (Math.abs(speed) > 20) this.#hold(wrap((this.#held ?? this.#shown) + Math.max(-90, Math.min(90, speed * 0.25))));
        }
        grip = null;
        this.#pulled = false;
        scene.classList.remove("held");
      };
      scene.addEventListener("pointerup", () => release(true));
      for (const type of ["pointercancel", "lostpointercapture"]) scene.addEventListener(type, () => release(false));
      scene.addEventListener("keydown", (e) => {
        if (this.#peek.on) return;
        const by = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -120, PageUp: 120 }[e.key];
        const to = e.key === "Home" ? 0 : e.key === "End" ? 1439 : by === undefined ? null : (this.#held ?? this.#shown) + by;
        if (to === null) return;
        e.preventDefault();
        if (!this.#hand) this.#take();
        this.#hold(Math.min(1439, Math.max(0, to)));
      });
    }
  }
  #hold(minute: number) {
    this.#held = minute;
    this.#ahead = null;
    this.#playing = 0;
    this.wake();
  }

  /** The moon's ground is painted on the side, a little each frame, once the first picture is there. Until then the moon is plain. */
  #moonrise() {
    const p = this.#brush, gl = this.#gl;
    if (!p || !gl || !this.opened) return;
    // The programs of one context share one ground.
    const had = surveys.get(gl);
    if (had) grounds.set(p, had);
    else if (!grounds.has(p)) turn(this, () => {
      if (!surveys.has(gl)) surveys.set(gl, new Survey(gl, 512));
      grounds.set(p, surveys.get(gl)!);
    });
  }
  /** The trees to be grown. A context that has been lost has lost them too. */
  protected override early(gl: GL): Trees {
    let grove = groves.get(gl);
    if (!grove || !gl.isTexture(grove.texture)) groves.set(gl, (grove = new Trees(gl, TREES_UNIT, screen.height * devicePixelRatio > 1200 ? 1536 : 1024)));
    return grove;
  }
  protected override prepare(gl: GL, p: Program): boolean {
    this.#brush = p;
    this.#gl = gl;
    // The trees are grown one at each frame.
    const grove = this.early(gl);
    // And meanwhile the mountains rise.
    const grown = grove.grow(TREES_UNIT);
    return raise(gl) && grown;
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
    if (!quiet && !this.#plays && Math.abs(leftDay) === 1) {
      const ahead = summerTime(goalDay, this.timezone);
      const to = this.#stays ?? this.rest(sunDay(goalDay, this.#steady), ahead, goalDay);
      const comes = wall + half((to + ahead - wall) / 1440) * 1440;
      this.#passing = leftDay > 0 ? comes > 1439.999 : comes < 0;
    }
    this.#rolls(passed, goalDay, quiet);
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
        const long = Math.min(2.6, Math.max(0.45, 0.14 * Math.sqrt(Math.abs(leftDay))));
        // No faster off than it can come to rest from without going past, and never the other way first.
        const lead = Math.min(3, Math.max(0, (this.#speed * long) / leftDay));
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
    let goal = this.#stays ?? this.rest(sun, ahead, day);
    const part = this.#day - Math.floor(this.#day);
    if (this.#stays === null && part > 0) {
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
    if (this.#plays) {
      const by = Math.min(this.#left, this.#playing * linger(curve, heightAt(curve, ((this.#minute % 1440) + 1440) % 1440)) * passed);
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
    if (this.#peek.on && this.#still === null) this.#still = this.#shown;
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
    // The lean comes on gently, so a sun that is held does not chase the hand.
    if (quiet || Math.abs(this.#lean - this.#leaning) < 0.0005) this.#leaning = this.#lean;
    else {
      this.#leaning += (this.#lean - this.#leaning) * (1 - Math.exp(-passed * 5));
      moving = true;
    }
    // The eye goes with the pointer as a head does: at once, but not in jerks.
    for (let i = 0; i < 2; i++) {
      const [at, speed] = quiet ? [0, 0] : lean(this.#head[i]!, this.#headSpeed[i]!, this.#headTo[i]!, Math.min(passed, 0.1));
      this.#head[i] = at;
      this.#headSpeed[i] = speed;
      if (speed || (!quiet && at !== this.#headTo[i])) moving = true;
    }
    // What there is to look at now, and where whatever is under way will end: a trip or a day that rolls
    // by ends on its date, and a time that is led somewhere at the minute it is led to.
    const wayAt = (minute: number, at: { noon: number; declination: number }) => bearing(((minute - at.noon) / 1440) * 2 * Math.PI, at.declination, lat);
    const sunny = (day: number, minute: number, at: { noon: number; declination: number } = solarDay(day, this.#steady)) =>
      this.facing(around((hour) => bearing(hour * 2 * Math.PI, at.declination, lat), (minute - at.noon) / 1440, 90 - Math.abs(this.lat - (at.declination * 180) / Math.PI)));
    const under = trip || roll, leads = this.#ahead !== null && !this.#plays;
    const endDay = leads && !Number.isNaN(this.#aheadDay) ? this.#aheadDay : goalDay;
    const last = leads ? (this.#ahead! - summerTime(endDay, this.timezone) + 1440) % 1440 : roll ? roll.end : trip ? this.#stays ?? this.rest(sunDay(goalDay, this.#steady), summerTime(goalDay, this.timezone), goalDay) : goal;
    const toSun = sunny(day, this.#shown, { noon, declination });
    const now = this.#sights(heightAt(curve, this.#shown), this.#day, this.#along, noon, declination);
    const then_ = solarDay(endDay, this.#steady);
    const then = under || leads ? this.#sights(heightAt(altitudes(endDay, this.#steady, 96), last), endDay, last, then_.noon, then_.declination) : now;
    this.#bound = now.moon > 0.5;
    // A rainbow is nothing one goes to. It stands opposite the sun when rain falls and a low sun is
    // out, which is behind the one who looks. So once, when a shower in the sun has lasted a moment,
    // the camera looks round at it for a while and turns back, if it is free to.
    const rainy = Number.isNaN(this.#deck[0]!) || Number.isNaN(this.#altitude) ? 0
      : ramp(0.03, 0.15, this.#fall[0]!) * (1 - ramp(0.55, 0.85, this.#deck[0]!)) * ramp(1, 5, this.#altitude) * (1 - ramp(34, 40, this.#altitude)) * (1 - this.#kind[3]!);
    if (quiet) this.#bow = rainy;
    else if (Math.abs(rainy - this.#bow) > 0.002) {
      this.#bow += (rainy - this.#bow) * (1 - Math.exp(-passed * 0.8));
      moving = true;
    }
    const looks = this.#peek.on && !Number.isNaN(this.#look);
    const free = !looks && this.seeksMoon && !this.#hand && !under && !leads && !this.#plays;
    if (rainy < 0.1) this.#bowFor = 0;
    else if (rainy > 0.4 && free && this.#bowFor < 30) {
      this.#bowFor += passed;
      moving = true;
    }
    // It looks at one thing. Free, that is the northern lights before the moon and the moon before the sun,
    // so it is not left standing behind the one who looks once the night is dark. In a hand it stays with
    // what it had for as long as that is there, and then goes to the sun.
    const was = this.#subject;
    const best = (at: typeof now): Subject => (at.lights ? "lights" : at.moon > (was === "moon" ? 0.02 : 0.5) ? "moon" : "sun");
    // While the days go by one after the other the moon races round the sky. The camera does not chase it, but waits.
    // A press on the arrow by the date may be the first of many, so it also waits to see if another day is asked for.
    const more = this.#since < 0.5 && (!!roll || this.#many);
    const races = (this.#races = more || (!under && !this.#passing && (this.#day !== goalDay || (this.#races && this.#rushing))));
    if (looks) { /* Someone looks around, and it is nothing the camera chose. */ }
    else if (!this.seeksMoon || this.#plays) this.#subject = "sun";
    else if (Number.isNaN(this.#shown) || (races && !quiet)) { /* It stays with what it has. */ }
    else if (this.#hand) {
      if (was === "rainbow" || (was === "moon" && then.moon < 0.02) || (was === "lights" && !then.lights)) this.#subject = "sun";
    } else if (best(then) === "sun") this.#subject = !quiet && free && rainy > 0.4 && this.#bowFor > 2.5 && this.#bowFor < 22 ? "rainbow" : "sun";
    // On the way into a dark that is not there yet it stays with the sun, so its setting is seen.
    else if (!leads) this.#subject = best(then);
    else if (!under) this.#subject = best(now);
    const subject = this.#subject;
    if (leads && !under && goalDay === endDay && this.#stays !== null && Math.abs(this.#shown - last) < 0.01) this.#ahead = null;
    if (subject !== was) this.#overWas = this.#over;
    // Stopped beside a sun that is up, it goes on there once the time has been taken well on from where it was.
    if (this.#gaze.stopped && this.#hand && subject === "sun" && this.#altitude > 0) {
      const by = Math.abs(this.#shown - this.#clockWas);
      this.#taken += Math.min(by, 1440 - by) || 0;
      if (this.#taken > 45) this.#gaze.resume();
    } else this.#taken = 0;
    this.#clockWas = this.#shown;
    // It tilts up to what is high in the sky. While the moon races round it stays where it is, and a rainbow reaches 42 degrees up from right opposite the sun.
    const shows = this.#sunUp(), high = subject === "sun" ? sunUpAt(shows) : subject === "moon" ? upAt(now.up) : subject === "rainbow" ? upAt(42 - shows) : 0;
    if (!(subject === "moon" && races && !quiet)) this.#tilted = tiltFor(high, this.#ceiling);
    if (this.#tilt.step(passed, subject, this.#tilted, quiet || first)) moving = true;
    this.#peek.tilts(this.#tilt.low + 0.5);
    // How far round the picture is from one side to the other, in turns, and how far to the side the camera looks for the lean.
    const across = this.#aspect() / ROUND, aside = this.#leaning * across;
    // Where that is. A turn goes to where it will be when what is under way is over, and not after it on its way there.
    let toward = 0, key: string = subject, fixed = false;
    if (subject === "sun") {
      fixed = !!roll || (!this.#plays && !!(trip || leads) && (was !== "sun" || this.#aimed));
      if (fixed) key += `,${endDay},${leads ? this.#ahead : ""}`;
      this.#aimed = fixed;
      toward = fixed ? sunny(endDay, last) : toSun;
      // A sun overhead is not let out of a narrow picture.
      const real = this.facing(fixed ? wayAt(last, solarDay(endDay, this.#steady)) : wayAt(this.#shown, { noon, declination })), room = Math.max(0, 0.42 - Math.abs(this.#leaning)) * across;
      toward = real + Math.min(room, Math.max(-room, half(toward - real)));
    } else if (subject === "moon") {
      fixed = !!under || races;
      if (races || (under && leads)) {
        // Whoever turns the head stops it softly: a little further on.
        if (this.#aim === null || quiet) this.#aim = Number.isNaN(this.#look) ? now.turns : this.#look + this.#gaze.coast;
        toward = this.#aim + aside;
        key += ",still";
      } else {
        toward = then.turns;
        if (fixed) key += `,${goalDay}`;
      }
    } else if (subject === "lights") {
      toward = (then.lights ? then : now).side;
      key += toward;
      fixed = true;
    } else toward = toSun + 0.5;
    if (!key.endsWith("still")) this.#aim = null;
    if (subject !== "sun") this.#aimed = false;
    const peek = this.#peek;
    const glides = peek.step(passed, quiet && !first);
    if (glides) moving = true;
    if (looks) this.#gaze.led(peek.turn, peek.speed);
    else if (this.#gaze.step(passed, key, toward - aside, { fixed, close: this.#pulled, quiet, along: this.#run * (this.lat * Math.PI / 180 < declination ? -1 : 1) })) moving = true;
    if (peek.on && !looks) {
      // It was asked for before the first picture.
      peek.from(this.#look);
      peek.step(0, true);
      this.#gaze.led(peek.turn, 0);
    }
    // What is written on the picture goes out while one looks around, and comes back when all of it is seen again.
    const written = peek.on || peek.size < 0.98 ? 0 : 1;
    if (quiet || Math.abs(written - this.#written) < 0.01) this.#written = written;
    else {
      this.#written += (written - this.#written) * (1 - Math.exp(-passed * 7));
      moving = true;
    }
    const onMoon = subject === "moon" ? 1 : 0;
    if (!peek.on) this.#over = this.#gaze.turning && this.#overWas !== onMoon ? this.#overWas + (onMoon - this.#overWas) * this.#gaze.done : onMoon;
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
    const run = passed * swims(this.#fall[2]!) * (1 + 2 * this.#rush), going = 2 * Math.PI * air.toward;
    this.#swim = quiet ? [20, 20] : [swum(this.#swim[0]! + run * Math.sin(going)), swum(this.#swim[1]! + run * Math.cos(going))];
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

    const at = this.peeking, peeked = at ? `${at.turn.toFixed(5)},${at.up.toFixed(4)},${at.zoom.toFixed(3)},${glides}` : "";
    if (peeked !== this.#peeked) {
      this.#peeked = peeked;
      this.dispatchEvent(new CustomEvent<Peeking | null>("solvarv-peek", { detail: at, bubbles: true, composed: true }));
    }

    this.#label(day, sun, curve, ahead);
    if (!this.works) this.#plain(curve);
    if (!this.#stocked && this.opened) this.#stocked = this.stocked(this.later());
    if (!first) this.#moonrise();
    if (roll && roll.at >= 1) this.#roll = null;
    return { day: this.#day, minute: this.#shown, moving };
  }

  /** Sees to a day that rolls by. */
  #rolls(passed: number, goalDay: number, quiet: boolean) {
    const asked = goalDay !== this.#dated;
    // An arrow that is held takes the days too fast to have a sun each. Then they go by as in a year that is played.
    const fast = asked && this.#since < 0.2;
    if (asked) this.#many = this.#since < 0.5;
    if (asked) this.#since = Number.isNaN(this.#dated) ? Infinity : 0;
    else this.#since += passed;
    this.#dated = goalDay;
    const roll = this.#roll;
    if (quiet || this.#plays || this.#pulled || this.#trip || !this.onShow || Number.isNaN(this.#minute) || (roll && Math.abs(goalDay - roll.day) > FAR_OFF)) {
      this.#roll = null;
      return;
    }
    const ahead = summerTime(goalDay, this.timezone);
    const end = this.#stays ?? this.rest(sunDay(goalDay, this.#steady), ahead, goalDay);
    const wall = (((end + ahead) % 1440) + 1440) % 1440;
    if (roll) {
      // Where the time that is asked for changes on the way, it ends there.
      roll.to += half((end - roll.end) / 1440) * 1440;
      roll.end = end;
    }
    if (!asked) {
      this.#rollOn(passed);
      return;
    }
    if (fast) {
      // The first of a run of dates had only just set off: it goes back. Else the sun goes on to its place.
      if (roll && Math.abs(half((roll.now - roll.end) / 1440)) * 1440 < 120 && roll.come < 0.5) this.#roll = null;
      else if (roll) {
        roll.free = true;
        roll.day = goalDay;
      }
      this.#rollOn(passed);
      return;
    }
    const left = goalDay - this.#day;
    if ((this.#passing && !roll) || !Number.isInteger(this.#day) || Math.abs(left) > FAR_OFF || (!left && !roll)) {
      this.#rollOn(passed);
      return;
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
    const air = {
      sun: this.#altitude,
      falling: Math.max(this.#fall[0]!, this.#fall[1]!), wind: this.#fall[2]!, fog: this.#kind[3]!, thunder: this.#kind[1]!,
      // The snow on the ground is the one the picture shows.
      frost: Number.isNaN(this.#white) ? this.#frost(day) : this.#white,
    };
    const birds = birdsAt(seconds, { ...air, day, lat: this.lat });
    const box = size(this.root.querySelector(".scene")!);
    const wide = box.width / Math.max(1, box.height);
    const found = this.#found;
    found.length = 0;
    const find = (kind: Animal | undefined, x: number, y: number, size: number, show: number) => { if (kind && show > 0.3) found.push({ kind, x, y, size }); };
    let n = 0;
    for (const bird of birds) {
      const across = 0.5 + (half(bird.turn - this.#look) * ROUND) / Math.max(0.1, wide);
      const span = (bird.span * ROUND) / (2 * Math.PI);
      // While the days go by fast there are none: they would come and go with every day.
      const show = bird.show * (1 - this.#rush);
      if (n === BIRDS || show < 0.004 || Math.abs(across - 0.5) > 0.5 + span / wide) continue;
      const high = upAt(bird.up * LOWER);
      this.#bird.set([across, high, span, bird.lift], n * 4);
      find(bird.kind === GOOSE ? "skein" : bird.kind === SWIFT ? "swift" : bird.pale > 0.45 ? "gull" : "raven", across * wide, high, span / 2, show);
      this.#wing.set([Math.cos(bird.lean), Math.sin(bird.lean), bird.kind + bird.pale * 0.499, show], n * 4);
      n++;
    }
    this.#birds = n;

    // And the animals in the trees. What is near moves aside as the eye does, as the trees themselves do.
    const north = Math.abs(this.lat), warm = warmth(day + this.#past, this.lat < 0 ? -90 : 90);
    const moved = (deep: number) => slid(...this.#eye, deep);
    const x = (at: number, deep: number) => this.#across(at / ROUND) * wide + moved(deep)[0];
    let m = 0;
    const trees = (1 - ramp(70, 74, north)) * ramp(35, 37, north);
    // And those that swim on the lake.
    let s = 0;
    const lake = { ice: Math.max(iced(warm, north), ramp(78, 84, north)), warm, wind: this.#fall[2]!, north };
    this.#iced = lake.ice > 0.5;
    for (const one of this.#iced ? foxAt(seconds, lake) : swimmersAt(seconds, lake)) {
      const metre = one.deep / 1.7, across = x(one.turn * ROUND, one.deep), show = one.show * (1 - this.#rush);
      if (s === SWIMS || show < 0.004 || Math.abs(across - wide / 2) > wide / 2 + 9 * metre) continue;
      this.#swim_[0].set([across, 0.36 - one.deep + moved(one.deep)[1], metre, one.heading], s * 4);
      this.#swim_[1].set([one.kind, one.down, one.pace, show], s * 4);
      this.#swim_[2][s++] = one.since;
      const duck = one.kind >= DIVER && one.kind !== FOX, small = one.kind === CYGNET ? 0.45 : duck ? 0.5 : 0.9;
      // A diver that is under the water is nowhere to be seen.
      if (one.kind !== DIVER || one.down < 0.98) find(one.kind === SWAN ? "swan" : one.kind === CYGNET ? "cygnet" : one.kind === DIVER ? "diver" : one.kind === FOX ? "fox" : "goldeneye", across, 0.36 - one.deep + moved(one.deep)[1] + small * 0.45 * metre, small * metre, show);
    }
    this.#swims = s;
    for (const one of [...wildlifeAt(seconds, { ...air, trees, point: Math.min(1.2, Math.max(0.8, wide * 0.55)) }), ...insectsAt(seconds, { ...air, trees, warm })]) {
      const across = x(one.x, one.deep), show = one.show * (1 - this.#rush);
      if (m === WILDS || show < 0.004 || Math.abs(across - wide / 2) > wide / 2 + one.size) continue;
      // The trees on the point take the wind by where they are in the picture, and the others by where they stand.
      const gust = one.deep === POINT_DEEP ? x(one.gust, one.deep) : one.gust - this.#look * ROUND;
      this.#wild[0]!.of.set([across, one.y + moved(one.deep)[1], one.size, one.turn], m * 4);
      this.#wild[1]!.of.set([one.kind, one.back, one.limb, one.mood], m * 4);
      this.#wild[2]!.of.set([one.sway, gust, one.own, show], m * 4);
      this.#wild[3]!.of.set([one.hidden?.aside ?? 0, one.hidden?.half ?? (one.among ? -one.deep : 0), one.look, one.coat], m * 4);
      m++;
      find(one.kind === SQUIRREL ? "squirrel" : one.kind === OWL ? "owl" : one.kind === PECKER ? "woodpecker" : one.kind === BUTTERFLY && one.coat === MOTH ? "moth" : INSECTS[one.kind] ?? COATS[one.coat], across, one.y + moved(one.deep)[1], one.size * 0.6, show);
    }
    this.#wilds = m;
    // The osprey is part of the marsh, and sits on its nest from spring to autumn, as there.
    if (warmth(day, this.lat) > -0.05 && lake.ice < 0.1) find("osprey", x(OSPREY.turn * ROUND, OSPREY.deep), 0.36 + OSPREY.up + moved(OSPREY.deep)[1], OSPREY.size, 1);
  }

  /** How white the ground is on a day when no weather is known, 0 to 1: winter far enough from the equator. */
  #frost(day: number): number {
    const north = Math.abs(this.lat);
    return Math.max(ramp(0.35, 0.8, -warmth(day, this.lat < 0 ? -90 : 90)) * ramp(38, 46, north), ramp(74, 80, north));
  }

  /** How much of the sky is covered on a day when no weather is known, 0 to 1. */
  protected clouds(day: number): number { return dice(day, 1); }

  /** How high up in what is seen the sun goes at most. Text at the top needs it lower. */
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
  /** How high the sun stands at a minute of the date on show, in degrees, as the picture has it. */
  #sunUp(minute = this.#shown): number {
    const { noon, declination } = this.#path(), lat = (this.lat * Math.PI) / 180, hour = ((minute - noon) / 1440) * 2 * Math.PI;
    return Math.asin(Math.min(1, Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour))) * (180 / Math.PI);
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

  protected override extra(gl: GL, p: Program) {
    gl.uniform1f(p.at("uPath"), this.path * this.#written);
    const { kp, away, wide } = this.#oval!;
    const oval = [away, wide, 0.3 + (kp / 9) * 0.8, Math.exp(-Math.max(0, Math.abs(away) - wide) / 420)];
    gl.uniform4fv(p.at("uOval"), oval);

    // On its way between two dates the sun stands between their two paths.
    const day = this.#day;
    const { noon, declination: sun } = this.#path();
    gl.uniform2f(p.at("uDec"), Math.sin(sun), Math.cos(sun));
    gl.uniform1f(p.at("uNoon"), noon);
    gl.uniform1f(p.at("uLook"), this.#look * ROUND);
    gl.uniform2f(p.at("uHead"), ...this.#eye);

    const north = Math.abs(this.lat);
    // Where in the year it is: `warm` is 1 in July and -1 in January, `turn` 1 in October and -1 in April.
    const pole = this.lat < 0 ? -90 : 90;
    const season = day + this.#past;
    const warm = warmth(season, pole);
    const turn = warmth(season - 91.3, pole);
    const mild = ramp(24, 40, north);
    const snow = this.#white;
    const bare = mild * (turn > 0 ? ramp(0.1, 0.45, -warm) : ramp(-0.3, 0.05, -warm));
    const year = [snow, mild * ramp(0.72, 0.95, turn), bare, mild * ramp(0.45, 0.8, -turn)];
    gl.uniform4fv(p.at("uYear"), year);
    const ice = iced(warm, north);
    // From too far off their tops would still stand over the horizon, but the air there puts them out.
    const { needs } = auroraAt(this.lat, this.lon, kp);
    const reach = needs > 9 ? 0 : ramp(needs - 1.2, needs, kp);
    const land = [Math.max(ice, ramp(78, 84, north)), 1 - ramp(70, 74, north), reach * this.#glow, 1 - ramp(35, 37, north)];
    gl.uniform4fv(p.at("uLand"), land);
    // No two nights have the lights in the same places.
    gl.uniform4f(p.at("uShape"), this.#form[0]!, this.#form[1]!, this.#form[2]!, dice(this.#night, 9));
    const air = [this.#cloud, this.#spot[0]!, this.#spot[1]!, this.#veil];
    gl.uniform4fv(p.at("uAir"), air);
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
    // What stands on the shores never moves, and a program keeps it.
    if (!planted.has(p)) {
      planted.add(p);
      for (const [name, of] of Object.entries({ ...PINE, uTuft: STAND.uTuft, uLimb: STAND.uLimb })) if (p.at(name)) gl.uniform4fv(p.at(name), of);
      if (p.at("uGirth")) gl.uniform2fv(p.at("uGirth"), STAND.uGirth);
    }
    gl.uniform1f(p.at("uSwims"), this.#swims);
    if (this.#swims) {
      gl.uniform4fv(p.at("uSwimA"), this.#swim_[0]);
      gl.uniform4fv(p.at("uSwimB"), this.#swim_[1]);
      gl.uniform1fv(p.at("uSwimC"), this.#swim_[2]);
    }
    gl.uniform1f(p.at("uWilds"), this.#wilds);
    if (this.#wilds) for (const { name, of } of this.#wild) gl.uniform4fv(p.at(name), of);

    // The moon stands where the sun will be in as many months as the moon is weeks past new.
    const moon = moonAt(day * DAY + this.#along * 60_000);
    const { age, lit: full } = moon;
    const { declination } = solarDay(Math.round(day + age * 365.25), this.place);
    const lat = (this.lat * Math.PI) / 180;
    const hour = ((this.#along - noon) / 1440 - age) * 2 * Math.PI;
    const up = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour)) * (180 / Math.PI);
    const across = this.#across(bearing(hour, declination, lat));
    const shines = full * ramp(-1, 8, up) * (1 - this.#rush) * (1 - this.#cloud * 0.5);
    gl.uniform4f(p.at("uLuna"), across, upAt(up), shines, age);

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
    gl.activeTexture(gl.TEXTURE0 + TREES_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, groves.get(gl)?.texture ?? null);
    gl.uniform1i(p.at("uTrees"), TREES_UNIT);
    gl.uniform1i(p.at("uPeaks"), PEAKS_UNIT);
    const tall = peaksAt(this.lat);
    gl.uniform4f(p.at("uPeak"), tall[0], tall[1], tall[2], tall[3]);
    gl.uniform1f(p.at("uRise"), tall[4]);
    // What they cover of the sun and of the moon, each as large as it is drawn low down.
    const way = ((this.#shown - noon) / 1440) * 2 * Math.PI, high = Math.asin(Math.sin(lat) * Math.sin(sun) + Math.cos(lat) * Math.cos(sun) * Math.cos(way)) * (180 / Math.PI);
    const none = { part: 0, x: 0, y: 0, behind: 0 }, half = 0.034 - 0.007 * ease(ramp(0, 20, high));
    const shut = skyline && high > -3 ? cover(skyline, tall, bearing(way, sun, lat), (high + 0.833) * DEGREE - 0.014 * (1 - ease(ramp(-0.833, 1, high))), half, half / (1.22 - 0.22 * ease(ramp(0, 5, high)))) : none;
    const dim = skyline && up > -3 ? cover(skyline, tall, bearing(hour, declination, lat), up * DEGREE, 0.031, 0.031) : none;
    gl.uniform4f(p.at("uShut"), shut.part, shut.x, shut.y, dim.behind);
    gl.uniform1f(p.at("uAgainst"), shut.behind);
    // The light of the hour, and where the sun is drawn.
    const sunAcross = this.#across(bearing(way, sun, lat));
    gl.uniform2f(p.at("uSun"), sunAcross, sunHigh(high));
    const { uHigh, uLow, uKey, uAmb, uLeaf, uHour, uVeil } = lightOf({ inks: this.inks, up: high, moon: shines, against: shut.behind, year, air, land, oval, fall: this.#fall, deck: this.#deck });
    for (const [name, value] of Object.entries({ uHigh, uLow, uKey, uAmb, uLeaf })) gl.uniform3fv(p.at(name), value);
    gl.uniform4fv(p.at("uHour"), uHour);
    gl.uniform2fv(p.at("uVeil"), uVeil);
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
    // It all goes with what is seen of the picture, and out while one looks around.
    const written = this.#written, faded = written < 1 ? written.toFixed(2) : "";
    const down_ = (y: number) => this.#seen(0, y / h).y * h;
    // The times stand at the shore, and wait near the lower edge when the camera looks up and the shore is under it. A page may have buttons at the edge itself.
    const shore = Math.min(down_(h * 0.64), Math.max(h * 0.64, h - 112));
    const put = (el: HTMLElement, x: number, y: number) => {
      el.style.transform = `translate(${Math.min(w - el.offsetWidth - 10, Math.max(10, x - el.offsetWidth / 2)).toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    // Each time stands under where the sun rises or sets. When that is out of the picture, the time
    // waits at its edge with an arrow that way.
    const { noon, declination } = this.#path();
    const lat = (this.lat * Math.PI) / 180;
    const sunAt = (minute: number) => this.#seen(this.#across(bearing(((minute - noon) / 1440) * 2 * Math.PI, declination, lat)), 0).x * w;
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
    put(rise, a, shore + 10);
    put(set, b, shore + 10 + (together ? 20 : 0));
    for (const el of [rise, set]) if (el.style.opacity !== faded) el.style.opacity = faded;

    const altitude = heightAt(curve, this.#shown);
    at.textContent = clock(this.#shown);
    at.classList.toggle("on", this.#held !== null || this.#playing > 0 || this.hasAttribute("now") || this.hasAttribute("time"));
    const shows = at.classList.contains("on") ? faded : "";
    if (at.style.opacity !== shows) at.style.opacity = shows;
    const y = down_(h * (1 - sunUpAt(this.#sunUp())));
    const disc = (h * 0.034) / this.#part.size;
    // Over the sun, or under it when there is no room above.
    put(at, sunAt(this.#shown), y < disc + 34 ? y + disc + 10 : Math.min(shore - 52, y - disc - 26));

    // Turned to the moon, the picture says so: the moon has its name and its way across the sky drawn,
    // as the sun has by day, and the sun's name waits at the edge it is behind.
    const lunar = this.root.querySelector<SVGElement>(".lunar"), named = this.root.querySelector<HTMLElement>(".moon"), sunward = this.root.querySelector<HTMLElement>(".sunward");
    if (lunar && named && sunward) {
      const over = this.#over, bound = this.#bound;
      // Not while the days go by fast: the moon and its way would race round the sky.
      const calm = 1 - this.#rush;
      lunar.style.opacity = (over * this.path * calm * written).toFixed(2);
      sunward.style.opacity = (over * written).toFixed(2);
      named.style.opacity = (over * calm * written).toFixed(2);
      if (over > 0.01 || bound) {
        const from = Math.round(this.#along / 10) * 10 - 420;
        const key = [Math.round(this.#day * 40), from, this.lat, this.lon].join();
        if (key !== this.#tracked) {
          this.#tracked = key;
          this.#track = Array.from({ length: 85 }, (_, i) => this.#moonAt(from + i * 10));
        }
        const high = (up: number) => down_(h * (1 - upAt(up))), aside = (turns: number) => this.#seen(this.#across(turns), 0).x * w;
        let d = "", last = NaN;
        for (const { up, turns } of this.#track) {
          const x = aside(turns);
          // Only while it is up, and not across the picture where it goes round behind.
          if (up < 0 || x < -w || x > 2 * w) { last = NaN; continue; }
          d += `${Number.isNaN(last) || Math.abs(x - last) > w ? "M" : "L"}${x.toFixed(1)} ${high(up).toFixed(1)}`;
          last = x;
        }
        const line = lunar.querySelector("path")!;
        if (line.getAttribute("d") !== d) line.setAttribute("d", d);
        const moon = this.#moonAt();
        const mx = aside(moon.turns);
        // The line goes behind the moon, not across its face.
        const hole = lunar.querySelector("circle")!;
        hole.setAttribute("cx", mx.toFixed(1));
        hole.setAttribute("cy", high(moon.up).toFixed(1));
        hole.setAttribute("r", ((h * 0.046) / this.#part.size).toFixed(1));
        // While the picture is on the sun and the moon is up in the dark, the moon's name waits at the
        // edge it is behind, fainter while the time is held, and goes with the picture when it turns there.
        const out = mx < 0 || mx > w, name = mx < 0 ? "\u2039 Moon" : mx > w ? "Moon \u203a" : "Moon";
        if (named.textContent !== name) named.textContent = name;
        put(named, mx, high(moon.up) + (h * 0.055) / this.#part.size + 8);
        named.style.opacity = ((bound ? Math.max(over, this.#pulled ? 0.55 : 0.9) : out ? 0 : over) * calm * written).toFixed(2);
        const sx = sunAt(this.#shown), text = sx < 0 ? "‹ Sun" : sx > w ? "Sun ›" : "Sun";
        if (sunward.textContent !== text) sunward.textContent = text;
        put(sunward, sx, shore - 30);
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
    // It cannot tilt up to a high sun, so all of the day is drawn as much lower as its highest one needs.
    const most = sunUpAt(Math.max(0, ...curve)) - SHORE, fits = Math.min(1, (this.#ceiling - SHORE) / most);
    const y = (altitude: number) => 100 - 100 * (SHORE + (sunUpAt(altitude) - SHORE) * fits);
    const path = [...curve].map((a, i) => `${i * 15} ${y(a).toFixed(2)}`).join("L");
    const scene = this.root.querySelector(".scene")!;
    // It may only turn out after a while that there are no graphics.
    if (!scene.querySelector(".plain")) scene.insertAdjacentHTML("afterbegin", `<svg class="plain" viewBox="0 0 1440 100" preserveAspectRatio="none"></svg>`);
    scene.querySelector(".plain")!.innerHTML = `<rect width="1440" height="100" fill="${css(this.inks.night, 0.18)}"/>
      <path d="M${path}L1440 64L0 64Z" fill="${css(this.inks.day, 0.35)}"/>
      <rect y="64" width="1440" height="36" fill="${css(this.inks.surface)}"/>
      <rect x="${this.#shown}" width="2" height="64" fill="${css(this.inks.ink)}"/>`;
  }
}
