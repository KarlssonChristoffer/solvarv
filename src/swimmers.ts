/** What swims on the lake in the day view: a pair of whooper swans, with their young behind them in summer, a diver that goes
 *  under and comes up somewhere else, and a few goldeneyes. As with the animals in the trees each is worked out from the clock alone, so the
 *  same moment always has the same birds in the same places. */

const TAU = 2 * Math.PI;
const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
const ease = (from: number, to: number, v: number) => { const k = clamp((v - from) / (to - from)); return k * k * (3 - 2 * k); };
const dice = (n: number, salt: number) => { const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };

export const SWAN = 0, CYGNET = 1, DIVER = 2, GOLDENEYE = 3, FOX = 5;
export interface Swimmer {
  /** The way to it, in turns from north through east, and how far under the horizon the water is there, which is how near it is. */
  turn: number; deep: number;
  /** The way it swims as one sees it, in radians: 0 is to the right, a quarter turn is away from one. */
  heading: number;
  kind: number;
  /** How far its neck is down in the water, 0 to 1, or for a diver on its way under how far it has gone. */
  down: number;
  /** How fast it swims, in metres a second. */
  pace: number;
  /** For a diver, how many seconds ago it broke the water, going under or coming up. The others never do: theirs is 99 and more, another
   *  number for each, by which it keeps its own time when it turns its head or shakes itself. */
  since: number;
  show: number;
}
export interface SwimSky {
  /** How much of the lake is frozen, 0 to 1. */
  ice: number;
  /** The season, -1 in the coldest weeks to 1 in the warmest. */
  warm: number;
  /** The wind, 0 to 1. */
  wind: number;
  /** How far from the equator, in degrees. */
  north: number;
}

/** Each keeps to a stretch of open water: the way to the middle of it, how many metres away that is, how far they go to each side and
 *  toward and from one, and how many seconds once round takes. None of them reaches the islets, the shore at one's feet or the near point. */
export const WATERS = {
  swans: { turn: 0.722, away: 25, wide: 9, deep: 6, lap: 190 },
  diver: { turn: 0.655, away: 25.5, wide: 7, deep: 3, lap: 230 },
  goldeneyes: { turn: 0.468, away: 17, wide: 5.5, deep: 3.4, lap: 150 },
};
type Water = (typeof WATERS)["swans"];
/** A place on the lake, as metres to the right of and past the middle of a stretch of water. */
const place = (w: Water, right: number, past: number) => {
  const z = w.away + past, r = Math.hypot(right, z);
  return { turn: w.turn + Math.atan2(right, z) / TAU, deep: 1.73 / r };
};
/** Where on its round one is: a loop that is never quite the same, wider here and narrower there. */
function round(w: Water, seconds: number): [number, number] {
  const u = (seconds / w.lap) * TAU, slow = (seconds / (w.lap * 5.3)) * TAU;
  return [w.wide * (0.86 * Math.sin(u) + 0.14 * Math.sin(2 * u + slow)), w.deep * (0.8 * Math.cos(u) + 0.2 * Math.sin(2 * u - 0.7 * slow))];
}
/** When the first was where one is that swims so many metres behind it. They keep that far apart also where all of them slow down. */
function when(w: Water, seconds: number, metres: number): number {
  let t = seconds, [x, z] = round(w, t);
  for (let left = metres, i = 0; i < 400; i++) {
    const [x2, z2] = round(w, t - 0.25), step = Math.hypot(x2 - x, z2 - z);
    if (step >= left) return t - (0.25 * left) / step;
    left -= step; t -= 0.25; x = x2; z = z2;
  }
  return t;
}
/** One that swims a number of metres behind the first on its round, and that many metres further out. */
function on(w: Water, seconds: number, behind: number, aside: number): Pick<Swimmer, "turn" | "deep" | "heading" | "pace"> {
  const t = when(w, seconds, behind), [x, z] = round(w, t), [x2, z2] = round(w, t + 0.5), dx = (x2 - x) * 2, dz = (z2 - z) * 2, pace = Math.hypot(dx, dz);
  const at = place(w, x, z + aside), angle = Math.atan2(x, w.away + z);
  // Seen from where one stands: straight away from one is up in the picture, whichever way that is.
  return { ...at, heading: Math.atan2(dz, dx) + angle, pace };
}
/** How far a swan has its neck down just now: it feeds for a while, and looks up in between. */
function feeds(seconds: number, salt: number): number {
  const t = seconds / 23 + salt * 0.37, n = Math.floor(t), f = (t - n) * 23;
  return dice(n, salt) < 0.45 ? ease(2, 3.4, f) * (1 - ease(9 + 7 * dice(n, salt + 9), 10.6 + 7 * dice(n, salt + 9), f)) : 0;
}
/** The diver's time: so long on the water and so long under it, in seconds. */
export const UP = 38, UNDER = 24;

/** The way the fox takes over the ice, from the spruce island to the reeds, in metres to the right of and ahead of due south, and how that
 *  line winds, which the program with its prints reads too: metres to the side, s metres along it. */
export const FOX_WAY = { from: [-30, 24] as const, to: [9.5, 9.5] as const, winds: "(1.1 * sin(s * 0.21) + 0.35 * sin(s * 0.67 + 1.0))" };
const winds = (s: number) => 1.1 * Math.sin(s * 0.21) + 0.35 * Math.sin(s * 0.67 + 1);
/** How often it comes by, how long it takes over it, and how fast it trots: seconds, and metres a second. */
export const FOX_EVERY = 150;
const TROT = 1.35, STEP = 0.72;
/** The fox, if it is on the ice at that moment. It goes there one time and back the next, and stops twice on the way to listen and to dig. */
export function foxAt(seconds: number, sky: SwimSky): Swimmer[] {
  const show = ease(0.55, 0.7, sky.ice) * (1 - ease(0.7, 1, sky.wind));
  if (show <= 0) return [];
  const [ax, az] = FOX_WAY.from, [bx, bz] = FOX_WAY.to, long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long;
  const n = Math.floor(seconds / FOX_EVERY), t = seconds - n * FOX_EVERY, back = ((n % 2) + 2) % 2 === 1;
  let went = 0, left = t, down = 0, still = 0;
  // It trots, stands still with its nose in the snow, and goes on.
  for (const [until, wait] of [[0.3 + 0.12 * dice(n, 3), 6], [0.62 + 0.12 * dice(n, 4), 9], [1, 0]] as const) {
    const metres = until * long - went, takes = metres / TROT;
    if (left < takes) { went += left * TROT; left = 0; break; }
    went += metres; left -= takes;
    if (left < wait) { down = ease(0.4, 1.2, left) * (1 - ease(wait - 1, wait - 0.2, left)); still = 1; left = 0; break; }
    left -= wait;
  }
  if (left > 0) return [];
  const place_ = (s: number) => { const w = winds(s); return [ax + dx * s + dz * w, az + dz * s - dx * w] as const; };
  const s = back ? long - went : went, [x, z] = place_(s), [x2, z2] = place_(s + (back ? -0.1 : 0.1)), r = Math.hypot(x, z);
  // Its legs go by how far it has come, so its feet do not slide. since is that way in steps, and pace turns it into a swing.
  return [{ turn: 0.5 + Math.atan2(x, z) / TAU, deep: 1.73 / r, heading: Math.atan2(z2 - z, x2 - x) + Math.atan2(x, z), kind: FOX, down, pace: still ? 0 : TAU / STEP, since: went % STEP, show: show * ease(0, 1.5, went) * (1 - ease(long - 1.5, long, went)) }];
}

/** Those on the lake at a moment, the farthest first, as those near one are drawn over them. */
export function swimmersAt(seconds: number, sky: SwimSky): Swimmer[] {
  // They live by the lakes of the north, and are there as long as the water is open.
  const open = (1 - ease(0.02, 0.3, sky.ice)) * ease(44, 50, sky.north), all: Swimmer[] = [];
  if (open <= 0) return all;
  const w = WATERS.swans, young = ease(0.42, 0.55, sky.warm);
  all.push({ ...on(w, seconds, 0, 0), kind: SWAN, down: feeds(seconds, 1), since: 99, show: open });
  for (let i = 0; i < 4 && young > 0; i++) all.push({ ...on(w, seconds, 1.45 + 0.72 * i, 0.3 * Math.sin(i * 2.4 + seconds * 0.05)), kind: CYGNET, down: 0.7 * feeds(seconds, 20 + i), since: 101 + i, show: open * young });
  all.push({ ...on(w, seconds, young > 0 ? 5.1 : 2.4, young > 0 ? -0.4 : 1.2), kind: SWAN, down: feeds(seconds, 5), since: 100, show: open });
  const summer = ease(0.1, 0.3, sky.warm);
  if (summer > 0) {
    const t = ((seconds % (UP + UNDER)) + UP + UNDER) % (UP + UNDER), at = on(WATERS.diver, seconds, 0, 0);
    // It goes under head first in a second, and comes up like a cork.
    const down = Math.max(ease(UP - 0.9, UP, t), 1 - ease(0, 0.5, t));
    if (t < UP) all.push({ ...at, kind: DIVER, down, since: t, show: summer * open });
    else if (t < UP + 9) {
      // Where it went the rings go on for a while.
      const gone = on(WATERS.diver, seconds - (t - UP), 0, 0);
      all.push({ ...gone, pace: 0, kind: DIVER, down: 1, since: t - UP, show: summer * open });
    }
  }
  for (let i = 0; i < 3; i++) all.push({ ...on(WATERS.goldeneyes, seconds, i * 1.5, 0.9 * Math.sin(i * 2.1 + seconds * 0.021)), kind: GOLDENEYE + (i === 1 ? 0.5 : 0), down: 0, since: 105 + i, show: open * (1 - ease(0.4, 0.9, sky.wind)) });
  return all.sort((a, b) => a.deep - b.deep);
}
