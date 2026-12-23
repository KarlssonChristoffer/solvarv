/** The head of the one who looks at the day view. It goes with the pointer, and what is near slides aside
 *  as it does. The shaders have the same two numbers, in `asideOf` and `HEAD_UP` in scene-day.ts. */

/** How far a thing that stands `deep` under the horizon slides, for the head all the way to one side and all
 *  the way up, as parts of `deep`. */
export const ASIDE = 0.22, UP = 0.065;
/** How hard the head is drawn to where the pointer is, a second. */
const STIFF = 11;

/** How far across and up a thing is moved in the picture that stands `deep` under the horizon, in picture
 *  heights, with the head at `aside` and `up`, each -1 to 1. A thing in the air goes as the ground under it. */
export const slid = (aside: number, up: number, deep: number): [across: number, up: number] => [-aside * ASIDE * deep, -up * UP * deep];

/** Where the head is and how fast it goes after `passed` seconds more on its way to `to`, one way at a time.
 *  It has weight, so it gathers speed and loses it again, also when the pointer comes in over the edge of the
 *  picture and there is far to go: a spring that just does not swing past, worked out exactly for the time
 *  that has passed, so it goes the same at any frame rate. */
export function lean(at: number, speed: number, to: number, passed: number): [at: number, speed: number] {
  const left = to - at;
  if (Math.abs(left) < 0.002 && Math.abs(speed) < 0.02) return [to, 0];
  const pull = speed - STIFF * left, fade = Math.exp(-STIFF * passed);
  return [to + (pull * passed - left) * fade, (speed - pull * STIFF * passed) * fade];
}
