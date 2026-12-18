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
