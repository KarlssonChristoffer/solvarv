// Where the northern lights are. They lie in a ring around the magnetic pole, and a stronger storm
// moves the ring toward the equator. How far is the usual rule of thumb: two degrees for each Kp.
const RAD = Math.PI / 180;
const POLE = { lat: 80.7, lon: -72.7 }; // the pole of a magnet through the middle of the Earth

/** Degrees from the magnetic equator. Good to a few degrees. */
export function magneticLatitude(lat: number, lon: number): number {
  const s = Math.sin(lat * RAD) * Math.sin(POLE.lat * RAD) + Math.cos(lat * RAD) * Math.cos(POLE.lat * RAD) * Math.cos((lon - POLE.lon) * RAD);
  return Math.asin(Math.min(1, Math.max(-1, s))) / RAD;
}

export type Aurora = {
  /** The way to look. */
  facing: "north" | "south";
  /** Kilometres along the ground to the middle of the ring that way. Less than 0 is behind. */
  away: number;
  /** If they stand right above. */
  above: boolean;
  /** Half the width of the ring, in kilometres. */
  wide: number;
  /** About the Kp it takes to see them low in the sky from there. 0 when they are there most nights. */
  needs: number;
};

const LOW = 66.5, STEP = 2.05; // the edge toward the equator at Kp 0, and how far it moves for each step
const SEEN = 2; // they can be seen this many degrees from under the ring, and a bit more with luck
const INSIDE = 2.5; // so far in under it that they surely stand above, as the magnetic latitude is rough

export function auroraAt(lat: number, lon: number, kp: number): Aurora {
  const magnetic = magneticLatitude(lat, lon);
  const here = Math.abs(magnetic);
  const width = 3 + kp * 1.7; // it grows toward the pole as well, but less
  const ahead = LOW - STEP * kp + width / 2 - here; // in degrees toward the nearest pole
  const toPole = ahead > -1;
  return {
    facing: toPole === magnetic >= 0 ? "north" : "south",
    away: (toPole ? ahead : -ahead) * 111,
    above: ahead < width / 2 - INSIDE && ahead > -width / 2,
    wide: (width / 2) * 111,
    needs: Math.max(0, (LOW - SEEN - here) / STEP),
  };
}

export type AuroraSight = Aurora & {
  kp: number;
  /** If the sky is dark enough. */
  dark: boolean;
  /** If they can be seen from there, when it is clear. */
  seen: boolean;
};

/** The shapes the lights take, as they are named: a quiet `arc` with no rays, a `band` that has
 *  begun to fold and show rays, tall rayed `curtains`, a `corona` where the rays stand right above
 *  and seem to meet, and dim `patches` that pulse. */
export type AuroraForm = "arc" | "band" | "curtains" | "corona" | "patches";

export type AuroraShape = {
  form: AuroraForm;
  /** How much they are drawn out into rays, 0 to 1. */
  rays: number;
  /** How much they fold, 0 to 1. */
  folds: number;
  /** How much of them is pulsing patches, 0 to 1. */
  patches: number;
};

const ramp = (from: number, to: number, v: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
const ease = (v: number) => v * v * (3 - 2 * v);

/** What shape the lights have. A night goes through it over and over, each round some three hours:
 *  a long quiet while with still arcs, then a breakup, when the arc nearest the equator flares, folds
 *  and shoots up rays for some twenty minutes, then a slow fading into dim patches that pulse. A weak
 *  storm stays quiet nearly all night and a strong one is never still. The breakup belongs to the
 *  hours round midnight and the patches to the morning. `hours` is hours after the middle of the
 *  night, `night` any number that tells the nights apart. When each round begins is made up. */
export function auroraForm(kp: number, hours: number, night: number, above = false): AuroraShape {
  const drive = ramp(1, 7, kp);
  const start = Math.sin((Math.floor(night) % 9973) * 12.9898 + 8) * 43758.5453;
  const round = (((hours / 3.2 + start) % 1) + 1) % 1;
  // The breakup comes on in minutes and dies down over half an hour.
  const breakup = ease(ramp(0.56, 0.6, round)) * (1 - ease(ramp(0.66, 0.82, round))) * (0.55 + 0.45 * ramp(-5, -1.5, hours)) * ramp(0.5, 2.5, kp);
  const fading = ease(ramp(0.72, 0.86, round)) * (1 - ease(ramp(0.9, 1, round)));
  const rays = Math.min(1, 0.75 * drive * drive + breakup * (0.55 + 0.45 * drive));
  const folds = Math.min(1, 0.12 + 0.55 * drive + 0.6 * breakup);
  const patches = fading * (0.35 + 0.65 * ramp(-2, 3, hours)) * ramp(1.5, 4, kp) * (1 - 0.6 * ramp(6, 8.5, kp));
  const form = patches > 0.45 ? "patches" : rays > 0.6 ? (above ? "corona" : "curtains") : rays > 0.22 ? "band" : "arc";
  return { form, rays, folds, patches };
}
