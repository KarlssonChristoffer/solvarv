// The colours of the small components. Night, dusk and day are three inks, chosen to be read as text
// and lines. A sky needs more: deep night, violet before the sun, gold after it. They are all worked
// out from the three, in a space where equal steps look equal, so any set of colours stays in tune.
// Runs anywhere, also on a server.
import type { RGB } from "./element.js";

type Lch = { l: number; c: number; h: number };

const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toLch([r, g, b]: RGB): Lch {
  const [x, y, z] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const k = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, k), h: Math.atan2(k, a) };
}

function toLinear({ l, c, h }: Lch): number[] {
  const a = c * Math.cos(h), b = c * Math.sin(h);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

/** Back to red, green and blue. What no screen can show loses colour, not light. */
function toRgb(p: Lch): RGB {
  const fits = (v: number) => v > -0.0005 && v < 1.0005;
  let out = toLinear(p);
  if (!out.every(fits)) {
    // Closed in on from both sides, so colours next to each other stay next to each other.
    let low = 0, high = p.c;
    for (let i = 0; i < 14; i++) {
      const c = (low + high) / 2;
      if (toLinear({ ...p, c }).every(fits)) low = c;
      else high = c;
    }
    out = toLinear({ ...p, c: low });
  }
  return out.map((v) => gamma(Math.min(1, Math.max(0, v)))) as RGB;
}

/** Between two colours, the short way round the colour wheel, so blue and orange meet in rose, not in grey. */
function between(a: Lch, b: Lch, t: number): Lch {
  // A grey has no hue of its own, so it takes the other's.
  const ha = a.c < 0.015 ? b.h : a.h, hb = b.c < 0.015 ? a.h : b.h;
  const turn = Math.atan2(Math.sin(hb - ha), Math.cos(hb - ha));
  return { l: a.l + (b.l - a.l) * t, c: a.c + (b.c - a.c) * t, h: ha + turn * t };
}

/** Two colours mixed so that the steps between look even. */
export const blend = (a: RGB, b: RGB, t: number): RGB => toRgb(between(toLch(a), toLch(b), Math.min(1, Math.max(0, t))));

export const toHex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const fromHex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

const NAMES = ["deep", "night", "violet", "dusk", "gold", "day"] as const;
/** How light the sky is, 0 to 1, where each of them is the whole colour. */
const AT = [0, 0.2, 0.4, 0.56, 0.76, 1];

export type Tones = Record<(typeof NAMES)[number], RGB> & {
  /** True when they are drawn on something dark. */
  dark: boolean;
  /** The disc of the sun, and what shines round it. */
  sun: RGB; glow: RGB;
  /** The lit side of the moon, its seas, and the side in shadow. */
  moon: RGB; sea: RGB; shade: RGB;
  star: RGB;
  /** Northern lights: the green, and the violet over it. The same in every set, as in the sky. */
  aurora: RGB; crown: RGB;
  /** The colour of the sky at a light of 0 to 1, as `lightAt` gives it. */
  sky(light: number): RGB;
};

const made = new Map<string, Tones>();

/** All the colours of a set. `surface` is what it is drawn on: on a light page the skies are lighter. */
export function tones(inks: { night: RGB; dusk: RGB; day: RGB; surface: RGB }): Tones {
  const key = [inks.night, inks.dusk, inks.day, inks.surface].join();
  const had = made.get(key);
  if (had) return had;
  const dark = toLch(inks.surface).l < 0.6;
  const n = toLch(inks.night), k = toLch(inks.dusk), d = toLch(inks.day);
  /** An ink with its own hue, set to a lightness, and its colour as strong as `c` at most. */
  const at = (p: Lch, l: number, c: number): Lch => ({ l, c: Math.min(p.c, c), h: p.h });
  const v = between(n, k, 0.42), g = between(k, d, 0.55);
  // The way between two strong colours is as strong as they are, but never neon. Greys stay grey.
  v.c = Math.min(0.145, Math.max(v.c, Math.min(n.c, k.c) * 0.95));
  const stops: Lch[] = dark
    ? [at(n, 0.27, 0.085), at(n, 0.43, 0.14), { ...v, l: 0.58 }, at(k, 0.74, 0.15), at(g, 0.83, 0.125), at(d, 0.905, 0.085)]
    : [at(n, 0.4, 0.13), at(n, 0.56, 0.15), { ...v, l: 0.69 }, at(k, 0.78, 0.135), at(g, 0.87, 0.11), at(d, 0.945, 0.07)];
  const sky = (light: number): RGB => {
    const x = Math.min(1, Math.max(0, light));
    let i = 1;
    while (i < AT.length - 1 && x > AT[i]!) i++;
    return toRgb(between(stops[i - 1]!, stops[i]!, (x - AT[i - 1]!) / (AT[i]! - AT[i - 1]!)));
  };
  const all: Tones = {
    ...(Object.fromEntries(NAMES.map((name, i) => [name, toRgb(stops[i]!)])) as Record<(typeof NAMES)[number], RGB>),
    dark, sky,
    sun: toRgb({ l: 0.985, c: 0.035, h: d.h }),
    glow: toRgb(at(g, 0.88, 0.13)),
    moon: toRgb({ l: 0.955, c: 0.018, h: d.h }),
    sea: toRgb({ l: 0.86, c: 0.012, h: n.h }),
    shade: toRgb(at(n, dark ? 0.34 : 0.36, 0.06)),
    star: toRgb({ l: 0.94, c: 0.03, h: n.h }),
    aurora: [72, 226, 160], crown: [164, 112, 236],
  };
  if (made.size > 60) made.clear();
  made.set(key, all);
  return all;
}

/** The tones as CSS variables, `--t-deep` to `--t-crown`, for the style of an element in the shadow tree. */
export function toneVars(t: Tones): string {
  const names = [...NAMES, "sun", "glow", "moon", "sea", "shade", "star", "aurora", "crown"] as const;
  return names.map((name) => `--t-${name}:rgb(${t[name].map(Math.round).join(" ")})`).join(";");
}
