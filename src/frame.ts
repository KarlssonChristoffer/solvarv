/** What is seen of a picture when one has zoomed in, and where the pictures under it keep the rest of what is read.
 *
 *  Zoomed in, only a part of the picture is drawn, anew and sharp. But the water mirrors what stands over that part, the sun
 *  shines into it from beside it, and a tree out of sight throws its shadow into it. So each picture that others read
 *  is made higher, and over what is seen it has the rest drawn small: all of the picture, and a finer one of what the water in sight mirrors.
 *
 *  Each of these is a tile: a piece of the picture and where on the sheet it lies. All places in the picture are in parts of its
 *  width and height from the lower left. */

/** What is seen: its lower left corner, and how much of the picture it is, across and up. `glass` is what the water in it mirrors, from
 *  its lower left to its upper right corner, or null without water in sight. */
/** `all` is what is seen when one has not zoomed in: all of the picture, or more than that when the camera has stepped back from a high
 *  sun, and then there is more of it to both sides and over it. */
export type Frame = { x: number; y: number; size: number; glass: [number, number, number, number] | null; all?: { x: number; y: number; size: number } };
export type Tile = {
  /** Where it lies on the sheet, in pixels: from the left, from below, width and height. */
  at: [number, number, number, number];
  /** Of the picture: its lower left corner, width and height. */
  of: [number, number, number, number];
  /** How many of its pixels go on one of a picture that is not zoomed, up and down. */
  dense: number;
};
/** `screen` is what is seen as it is on the screen, and `seen` the same on a sheet. When all of the picture is seen `whole` is that tile too. */
export type Tiles = { w: number; h: number; screen: Tile; seen: Tile; whole: Tile; glass: Tile | null };

/** Pixels between the tiles, so that the blurred copies of one do not take in another. */
const GAP = 32;
/** How high the small one of the whole picture is, of the height and at least in pixels: two rows of the far shores' picture that keep
 *  numbers have to be told apart in it. */
const WHOLE = 0.2, LEAST = 200;
/** How much room what is mirrored has, of the width and the height, and how fine it is drawn at most. The mirror image is never sharp. */
const ACROSS = 0.5, UP = 0.56, FINE = 0.3;
/** Close up the dearest things there are, the trees and the rock, fill all of what is seen. So on the sheets it is drawn a little coarser the
 *  closer one is, as large as this at 2, 4 and 8 times, or a frame would cost twice what one of the whole picture does. */
export const coarser = (zoom: number) => { const l = Math.log2(Math.max(1, zoom)); return 1 - 0.155 * l + 0.017 * l * l; };

/** Lays the tiles out for a picture of `w` by `h` pixels. */
export function tiles(w: number, h: number, frame: Frame): Tiles {
  const { x, y, size } = frame.all ?? { x: 0, y: 0, size: 1 };
  if (frame.all && frame.size === size) {
    // Nothing that is read lies outside of what is seen.
    const one: Tile = { at: [0, 0, w, h], of: [x, y, size, size], dense: 1 / size };
    return { w, h, screen: one, seen: one, whole: one, glass: null };
  }
  const part = Math.min(1, Math.max(WHOLE, LEAST * size / h)), small: [number, number] = [Math.max(1, Math.round(w * part)), Math.max(1, Math.round(h * part))];
  const over = h + GAP, room: [number, number] = [Math.round(w * ACROSS), Math.round(h * UP)];
  const screen: Tile = { at: [0, 0, w, h], of: [frame.x, frame.y, frame.size, frame.size], dense: 1 / frame.size };
  const less = coarser(1 / frame.size), seen: Tile = { at: [0, 0, Math.round(w * less), Math.round(h * less)], of: screen.of, dense: less / frame.size };
  const whole: Tile = { at: [0, over, ...small], of: [x, y, size, size], dense: small[1] / h / size };
  let glass: Tile | null = null;
  if (frame.glass) {
    const [x0, y0, x1, y1] = frame.glass, wide = x1 - x0, high = y1 - y0;
    const dense = Math.min(FINE / frame.size, room[0] / (wide * w), room[1] / (high * h));
    const at: Tile["at"] = [small[0] + GAP, over, Math.max(1, Math.round(wide * w * dense)), Math.max(1, Math.round(high * h * dense))];
    glass = { at, of: [x0, y0, wide, high], dense };
  }
  return { w: Math.max(w, small[0] + GAP + room[0]), h: over + Math.max(small[1], room[1]), screen, seen, whole, glass };
}

/** Where on the sheet a place in the picture is: how far from the corner the picture's corner would be, and how large the picture would be. */
export function placed(sheet: { w: number; h: number }, { at, of }: Tile): [number, number, number, number] {
  const wide = at[2] / of[2] / sheet.w, high = at[3] / of[3] / sheet.h;
  return [at[0] / sheet.w - of[0] * wide, at[1] / sheet.h - of[1] * high, wide, high];
}
/** The middles of a tile's outermost pixels, or as many pixels further in, which is as far out as it can be read. */
export function within(sheet: { w: number; h: number }, { at }: Tile, inset = 0.5): [number, number, number, number] {
  return [(at[0] + inset) / sheet.w, (at[1] + inset) / sheet.h, (at[0] + at[2] - inset) / sheet.w, (at[1] + at[3] - inset) / sheet.h];
}

/** For every scene that reads a picture under it. Zoomed out all of them give back the place itself.
 *  uFrame is the lower left corner of what is drawn, and its width and height less 1, so that a program nobody has told anything has the whole
 *  picture. HERE is where a picture under this one has the pixel itself or a place next to it, never outside its tile. WHOLE is where it has any place at all, only coarser: there a
 *  blurred copy lies uFar steps nearer to the sharp one. mirrored is for what the water mirrors: where to read it and how many steps nearer.
 *  uDot is how large a pixel is when one has not zoomed in, and uSheet how many of those there are across and up. */
export const FRAME = `uniform vec4 uFrame, uHere, uHereIn, uWhole, uWholeIn, uGlass, uGlassIn;
uniform vec2 uGlassFar, uSheet; uniform float uFar, uDot;
#define HERE(p) clamp(uHere.xy + (p) * uHere.zw, uHereIn.xy, uHereIn.zw)
#define WHOLE(p) clamp(uWhole.xy + (p) * uWhole.zw, uWholeIn.xy, uWholeIn.zw)
// Where a place in the picture is in all that is seen of it when one has not zoomed in, 0 to 1 across and up, and 1 if it is there at all.
vec2 onSheet(vec2 p) { return (uWhole.xy + p * uWhole.zw - uWholeIn.xy) / (uWholeIn.zw - uWholeIn.xy); }
float isSeen(vec2 p) { vec2 at = onSheet(p); return step(abs(at.x - 0.5), 0.5) * step(at.y, 1.0); }
vec3 mirrored(vec2 p) {
  vec2 u = uGlass.xy + p * uGlass.zw;
  return all(greaterThanEqual(u, uGlassIn.xy)) && all(lessThanEqual(u, uGlassIn.zw)) ? vec3(u, uGlassFar.x) : vec3(WHOLE(p), uGlassFar.y);
}
`;
