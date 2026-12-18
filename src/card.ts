// A picture of the light at a moment, as SVG text: for the image a link shows when it is shared.
// Runs anywhere, also on a server. Turn it into a PNG with any SVG tool, such as resvg or sharp, so
// it is drawn with gradients and paths only: no filters, no CSS, nothing that moves.
import type { RGB } from "./element.js";
import { moonArt, moonPath, skyAt } from "./sky.js";
import { DAY, altitudes, clockTime, lightAt, sunDay, wallClock, type Place } from "./sun.js";
import { blend, fromHex, toHex, tones } from "./tone.js";

export type CardOptions = Partial<Place> & {
  /** The moment: a date and time, ms or a Date. */
  time: string | number | Date;
  /** The big text, such as the title of the post. Without it the words about the light are the big text. */
  title?: string;
  /** The name of the place, written before the date. */
  where?: string;
  /** "en" if left out. */
  locale?: string;
  width?: number;
  height?: number;
  font?: string;
  /** Written "#rrggbb" or "#rgb". `ground` is the land in front, `ink` the text where it can be read on the sky. */
  colours?: Partial<{ night: string; dusk: string; day: string; ground: string; ink: string }>;
};

const COLOURS = { night: "#7d83ee", dusk: "#f0976c", day: "#f5d391", ground: "#0b0d18", ink: "#f1f1f6" };

// What XML cannot hold at all is left out: one such letter and no tool would read the picture.
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const f = (n: number) => +n.toFixed(1);
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** From 0 at `a` to 1 at `b`, soft at both ends. */
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The longest a title and the name of a place are read. More than this is never shown: the title has three lines. */
const LONGEST = { title: 600, where: 200 };
/** The largest side of a card, in pixels. */
const WIDEST = 16384;

/** A number that was handed in, also as text: "1200" from an address is 1200. */
function readNumber(name: string, value: unknown, fallback: number, low: number, high: number): number {
  if (value === undefined || value === null) return fallback;
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!(n >= low && n <= high)) throw new Error(`solvarv: the ${name} ${JSON.stringify(String(value).slice(0, 40))} cannot be used, it is a number from ${low} to ${high}`);
  return n;
}
/** Text that was handed in, no longer than it can be shown. */
const readText = (value: unknown, most: number) => (value === undefined || value === null ? undefined : String(value).slice(0, most));

function readColour(name: string, text: string): RGB {
  const m = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(String(text).trim());
  if (!m) throw new Error(`solvarv: the colour ${name} "${String(text)}" cannot be read, write it as #rrggbb`);
  return fromHex(`#${m[1]!.length === 3 ? m[1]!.replace(/./g, "$&$&") : m[1]}`);
}

const luminance = (c: RGB) => c.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i]! * ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0);
function contrast(a: RGB, b: RGB): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// How wide letters are, in parts of the size. A server does not know which font the picture gets, so
// these are from the widest of the usual ones, Verdana and DejaVu in bold. Others leave some air.
const WIDE: [RegExp, number][] = [
  [/^[\u0300-\u036f\u200b-\u200f\ufe00-\ufe0f]/, 0],
  [/^[\p{Extended_Pictographic}\p{Regional_Indicator}]/u, 1.4],
  [/^[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff01-\uff60\uffe0-\uffe6\u{20000}-\u{3ffff}]/u, 1.02],
  [/^[%‰]/, 1.3],
  [/^[WЖЮЩШФЫ—…™]/, 1.14],
  [/^[mwMÆŒæœ@жшщюыф]/, 1.07],
  [/^[ijlıìíîï.,'’‘|·\s]/, 0.39],
  [/^[ftrI()[\]{}:;!\-]/, 0.55],
  [/^[szceJ?]/, 0.67],
  [/^[a-zß-ÿ0-9]/, 0.72],
  [/^\p{Lu}/u, 0.86],
];
const letters = new Intl.Segmenter("en", { granularity: "grapheme" });
const split = (text: string) => Array.from(letters.segment(text), (s) => s.segment);
const widthOf = (text: string) => split(text).reduce((sum, g) => {
  // An accented letter is as wide as the letter. Signs built of many, as in Hindi, may be wider.
  const base = g.normalize("NFD");
  const more = /^[\u0900-\u0dff]/.test(base) ? (g.length - 1) * 0.3 : 0;
  return sum + (WIDE.find(([r]) => r.test(base))?.[1] ?? 0.88) + more;
}, 0);

type Piece = { text: string; width: number; space: boolean };
/** Text in the pieces a line may be broken between: words, and the single letters of Chinese and Japanese. */
function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    // Not before a closing sign or a small kana, and not after an opening one.
    const parts = word.match(/[「『（【〈《]*[\u3040-\u30ff\u3400-\u9fff](?:[、。，．」』）】〉》！？・ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ…]+)?|[^\u3040-\u30ff\u3400-\u9fff「『（【〈《]+|[「『（【〈《]+/g) ?? [word];
    parts.forEach((part, i) => out.push({ text: part, width: widthOf(part), space: i === 0 && out.length > 0 }));
  }
  return out;
}

const SPACE = 0.39;
/** Fills lines up to a width. What is wider than a whole line is cut in two, or gives null if it may not be. */
function fill(all: Piece[], width: number, cut: boolean): string[] | null {
  const lines: string[] = [];
  let line = "", used = 0;
  const end = () => {
    if (line) lines.push(line);
    line = "";
    used = 0;
  };
  for (const p of all) {
    const gap = line && p.space ? SPACE : 0;
    if (used + gap + p.width <= width) {
      line += (gap ? " " : "") + p.text;
      used += gap + p.width;
      continue;
    }
    end();
    if (p.width <= width) {
      line = p.text;
      used = p.width;
      continue;
    }
    if (!cut) return null;
    for (const g of split(p.text)) {
      const w = widthOf(g), letter = /^\p{L}/u.test(g);
      // A word that is cut gets a hyphen, and there is always room kept for it.
      if (line && used + w + (letter ? 0.55 : 0) > width) {
        if (letter && /\p{L}$/u.test(line)) line += "-";
        end();
      }
      line += g;
      used += w;
    }
  }
  end();
  return lines;
}

/** Cuts a line so that it ends with "…" within a width, after a whole word when there is one. */
function shorten(text: string, width: number, always = false): string {
  if (!always && widthOf(text) <= width) return text;
  // One pass over the letters: a long text is not measured again for each letter that is cut.
  let kept = "", used = 1.14;
  for (const g of split(text)) {
    used += widthOf(g);
    if (used > width) break;
    kept += g;
  }
  const whole = kept.length < text.length && !/^\s/.test(text.slice(kept.length)) ? kept.replace(/\s+\S*$/, "") : kept;
  return `${(whole.length > kept.length * 0.5 ? whole : kept).replace(/[\s\p{P}]+$/u, "")}…`;
}

/** A title as large as it can be in at most `most` lines, with lines of about the same length. */
function setTitle(text: string, width: number, height: number, large: number, small: number, most: number): { lines: string[]; size: number } {
  const all = pieces(text);
  for (let size = large; ; size = Math.max(small, size * 0.96)) {
    // Also when the size is no number at all, so that it always ends.
    const last = !(size > small);
    const room = width / size;
    const lines = fill(all, room, last);
    const count = Math.max(1, Math.min(most, Math.floor(height / (size * LEADING) + 0.01)));
    if (lines && lines.length <= count) {
      // The narrowest width that still gives as many lines is the one where they are most alike.
      let low = room * 0.4, high = room, best = lines;
      for (let i = 0; i < 12; i++) {
        const mid = (low + high) / 2, tried = fill(all, mid, false);
        if (tried && tried.length <= lines.length) {
          best = tried;
          high = mid;
        } else low = mid;
      }
      return { lines: best, size };
    }
    if (last) {
      const kept = lines!.slice(0, count);
      kept[count - 1] = shorten(kept[count - 1]!, room, true);
      return { lines: kept, size };
    }
  }
}
const LEADING = 1.1;

/** A soft curve through points, as an SVG path. */
function curve(p: [number, number][]): string {
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 1; i < p.length; i++) {
    const a = p[Math.max(0, i - 2)]!, b = p[i - 1]!, c = p[i]!, e = p[Math.min(p.length - 1, i + 1)]!;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}

const stop = (at: number, c: RGB, opacity = 1) => `<stop offset="${+at.toFixed(3)}" stop-color="${toHex(c)}"${opacity < 1 ? ` stop-opacity="${+opacity.toFixed(3)}"` : ""}/>`;

/** Stops for a run of colours, only as many as it takes to look the same. */
function stops(colour: (t: number) => RGB, steps: number): string {
  const all = Array.from({ length: steps + 1 }, (_, i) => colour(i / steps));
  let out = stop(0, all[0]!);
  for (let from = 0; from < steps;) {
    let to = from + 1;
    const fits = (end: number) => {
      for (let i = from + 1; i < end; i++) {
        const t = (i - from) / (end - from);
        if (all[i]!.some((v, k) => Math.abs(all[from]![k]! + (all[end]![k]! - all[from]![k]!) * t - v) > 3)) return false;
      }
      return true;
    };
    while (to < steps && fits(to + 1)) to++;
    out += stop(to / steps, all[to]!);
    from = to;
  }
  return out;
}

/** The same numbers every time, so that a card is the same text every time. */
function numbers(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Between the values of a table at the sun's height. */
function table(x: number, rows: [number, number, number][], column: 1 | 2): number {
  let i = 1;
  while (i < rows.length - 1 && x > rows[i]![0]) i++;
  const a = rows[i - 1]!, b = rows[i]!;
  return a[column] + (b[column] - a[column]) * clamp((x - a[0]) / (b[0] - a[0]));
}
// The sun's height, and how light the sky is then: overhead, and at the horizon under the sun.
const DARK_SKY: [number, number, number][] = [[-18, 0, 0.21], [-12, 0.01, 0.34], [-8, 0.03, 0.56], [-5, 0.06, 0.74], [-1, 0.12, 0.84], [2, 0.16, 0.88]];
/** Above this height the sky behind the text is light and the text dark. There is no height where it is
 *  between the two: neither could be read on it. */
const LIGHT_FROM = 2;

/** The sky at a moment as a picture: its light, the sun on its path or the moon as it is lit, and the
 *  light of the whole day along the bottom. 1200 by 630 unless told otherwise, which is what most sites show. */
export function dayCard(o: CardOptions): string {
  const ms = o.time instanceof Date ? o.time.getTime() : typeof o.time === "number" ? o.time : Date.parse(o.time);
  if (!Number.isFinite(ms)) throw new Error(`solvarv: the time ${String(o.time)} cannot be read`);
  // All of it may come straight from the address of a page, so nothing is taken as it is.
  const place: Place = { lat: readNumber("lat", o.lat, 59.33, -90, 90), lon: readNumber("lon", o.lon, 18.07, -360, 360), timeZone: o.timeZone ?? "Europe/Stockholm" };
  const W = readNumber("width", o.width, 1200, 1, WIDEST), H = readNumber("height", o.height, 630, 1, WIDEST);
  const title0 = readText(o.title, LONGEST.title), where0 = readText(o.where, LONGEST.where);
  const titled = title0?.trim(), where = where0?.trim();
  const given = o.colours ?? {};
  const colour = (name: keyof typeof COLOURS) => readColour(name, given[name] ?? COLOURS[name]);
  const ground = colour("ground"), ink = colour("ink");
  const t = tones({ night: colour("night"), dusk: colour("dusk"), day: colour("day"), surface: ground });
  const font = String(o.font ?? "system-ui, -apple-system, 'Segoe UI', sans-serif").slice(0, 300);

  const { day, minute } = wallClock(ms, place.timeZone);
  const heights = altitudes(day, place, 96);
  const sky = skyAt(ms, place);
  const alt = sky.altitude;

  // Several cards in one page share their ids, so each has its own, the same every time.
  const seed = hash(JSON.stringify([ms, place, W, H, given, font, title0, where0, o.locale]));
  const id = (name: string) => `sv${seed.toString(36)}${name}`;

  // The measures follow the area, so that a square and a banner have text of the same weight.
  const U = Math.sqrt(W * H);
  const beside = W / H >= 1.3; // the text beside the light, else over it
  const pad = U * 0.065;
  const small = U * 0.0245, marker = small * 0.66, bar = small * 0.6;
  const barY = H - Math.min(pad, H * 0.065) - small * 1.45 - marker;
  const front = barY - marker - Math.min(small * 1.7, H * 0.055);
  const horizon = front - H * 0.1;
  const sunR = Math.min(U * 0.045, H * 0.07);

  // The text has its own part of the card, and the sun and the moon never leave theirs.
  const textRight = beside ? W * 0.63 : W - pad;
  const textTop = Math.min(pad * 1.05, H * 0.1);
  const textRoom = (beside ? horizon - H * 0.075 : H * 0.42) - textTop;
  const big = titled || sky.text.replace(/^./, (c) => c.toUpperCase());
  const date = new Intl.DateTimeFormat(o.locale ?? "en", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(day * DAY);
  const wide = textRight - pad;
  const sub = U * 0.031, subLead = sub * 1.42;
  const words = titled ? `${sky.time} · ${sky.text}` : sky.time;
  const wideSub = (line: string) => widthOf(line) * 0.9; // not bold, so narrower
  const under = [words, ...(where && wideSub(`${where} · ${date}`) * sub * 0.9 > wide ? [where, date] : [[where, date].filter(Boolean).join(" · ")])];
  const gap = sub * 0.75;
  const title = setTitle(big, wide, textRoom - gap - under.length * subLead, U * 0.085, U * 0.046, 3);
  type Line = { text: string; y: number; size: number; right: number; bottom: number };
  const lines: Line[] = [];
  const write = (text: string, y: number, size: number) => lines.push({ text, y, size, right: pad + widthOf(text) * size, bottom: y + size * 0.25 });
  title.lines.forEach((text, i) => write(text, textTop + title.size * (0.78 + i * LEADING), title.size));
  const subTop = textTop + title.size * (0.78 + (title.lines.length - 1) * LEADING) + gap;
  under.forEach((text, i) => {
    const size = Math.max(sub * 0.8, Math.min(sub, wide / wideSub(text)));
    write(shorten(text, wide / size / 0.9), subTop + (i + 0.85) * subLead, size);
  });
  const textBottom = lines[lines.length - 1]!.bottom;

  // Where the sun is: across is the clock, up is its height, with 90 degrees at the top.
  const x0 = beside ? textRight + sunR * 1.4 : pad + sunR, x1 = W - sunR - (beside ? W * 0.02 : pad);
  const top = beside ? Math.min(pad + sunR, horizon * 0.5) : textBottom + sunR * 1.6;
  const x = (m: number) => x0 + (m / 1440) * (x1 - x0);
  const y = (a: number) => horizon - (a / 90) * (horizon - top);
  const sun = { x: x(minute), y: y(alt) };

  // The sky runs from overhead down to the horizon, and leans toward the light, so that the side with
  // the sun is further on than the side with the text.
  const bright = alt > LIGHT_FROM;
  const lean = beside ? H * 0.2 : H * 0.05;
  const slope = lean / W, far = (horizon + lean) / (1 + slope * slope);
  const along = (px: number, py: number) => (py + slope * px) / (horizon + lean);
  const behind = Math.max(...lines.map((l) => along(Math.min(W, l.right), l.bottom)));
  const high = ramp(alt, 3, 32);
  let skyAlong: (s: number) => RGB;
  let text: RGB;
  if (bright) {
    const run = [
      blend(blend(t.violet, t.star, 0.6), blend(t.star, t.night, 0.36), high),
      blend(blend(t.dusk, t.star, 0.55), blend(t.star, t.night, 0.12), high),
      blend(blend(t.gold, t.sun, 0.15), blend(t.day, t.sun, 0.5), high),
      blend(t.gold, t.day, high),
    ];
    const at = [0, 0.5, 0.85, 1];
    skyAlong = (s) => {
      const i = s < at[1]! ? 0 : s < at[2]! ? 1 : 2;
      return run[i]!.map((v, k) => v + (run[i + 1]![k]! - v) * clamp((s - at[i]!) / (at[i + 1]! - at[i]!))) as RGB;
    };
    const reads = (c: RGB) => run.every((r) => contrast(c, r) >= 4.6);
    text = [...(given.ink ? [ink] : []), blend(t.deep, ground, t.dark ? 0.35 : 0), t.deep].find(reads) ?? [0, 0, 0];
  } else {
    text = contrast(ink, t.sky(table(alt, DARK_SKY, 1))) >= 6 ? ink : t.sun;
    const up = table(alt, DARK_SKY, 1), down = table(alt, DARK_SKY, 2);
    // As light as the sky may be behind the last of the text. Below it, it is free to glow.
    let most = up;
    while (most < down && contrast(text, t.sky(most + 0.01)) >= 4.9) most += 0.01;
    const bend = Math.max(1.35, most < down ? Math.log((most - up) / (down - up) || 1e-3) / Math.log(Math.min(0.97, behind)) : 0);
    skyAlong = (s) => t.sky(up + (down - up) * clamp(s) ** bend);
  }
  const low = skyAlong(1);
  const quiet = [0.28, 0.2, 0.12].map((k) => blend(text, skyAlong(behind), k)).find((c) => [0, behind / 2, behind].every((s) => contrast(c, skyAlong(s)) >= 4.9)) ?? text;

  // The land takes the colour of the air before it: the further away, the more.
  const dayness = ramp(alt, -8, 12);
  const near = given.ground ? ground : blend(ground, blend(t.deep, t.night, 0.25), 0.2 + 0.7 * dayness);
  const air = blend(low, skyAlong(0.2), 0.75 * high); // a clear day is blue far away, a low sun is not
  const ridge = (k: number) => blend(air, near, k);
  const land = (name: string, crest: RGB, foot: RGB, from: number, to: number, points: [number, number][]) => {
    const line = points.map(([px, up]) => [px * W, from - up * H] as [number, number]);
    return [
      `<linearGradient id="${id(name)}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f(Math.min(...line.map((p) => p[1])))}" y2="${f(to)}">${stop(0, crest)}${stop(1, foot)}</linearGradient>`,
      `<path d="${curve(line)}V${f(to + 2)}H${f(line[0]![0])}Z" fill="url(#${id(name)})"/>`,
    ] as const;
  };
  const tall = beside ? 1 : 0.35;
  const hills = [
    land("a", ridge(0.2), ridge(0.06), horizon, horizon, [[-0.02, 0.045 * tall], [0.09, 0.062 * tall], [0.2, 0.034 * tall], [0.31, 0.047 * tall], [0.43, 0.018 * tall], [0.54, 0.006], [0.61, 0]]),
    land("b", ridge(0.46), ridge(0.2), horizon, front + H * 0.05, [[-0.02, 0.012 * tall], [0.1, -0.008], [0.2, 0.014 * tall], [0.32, -0.022], [0.45, -0.05], [0.56, -0.075], [0.66, -0.1]]),
    land("c", ridge(0.72), ridge(0.5), front, H, [[-0.02, 0.026], [0.12, 0.034], [0.28, 0.012], [0.45, 0.008], [0.62, 0.004], [0.78, 0.018], [0.9, 0.04], [1.02, 0.05]]),
    land("d", near, near, front, H, [[-0.02, -0.004], [0.14, 0.006], [0.34, -0.012], [0.55, -0.004], [0.76, -0.016], [0.9, 0], [1.02, 0.012]]),
  ];

  let defs = "", light = "", shine = "";
  const radial = (name: string, cx: number, cy: number, rx: number, ry: number, inner: string) => {
    defs += `<radialGradient id="${id(name)}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${f(cx)} ${f(cy)}) scale(${f(rx)} ${f(ry)})">${inner}</radialGradient>`;
    return `<rect width="${W}" height="${f(horizon)}" fill="url(#${id(name)})"/>`;
  };
  /** Light on the water, as short waves: wide and strong at the horizon under it, and lost nearer. */
  const random = numbers(seed);
  const waves = (cx: number, r: number, c: RGB, strength: number) => {
    let d = "";
    const step = H * 0.011;
    for (let i = 0; horizon + step * (i + 0.6) < front; i++) {
      const half = r * (0.9 - i * 0.06) * (0.4 + 0.6 * random()), off = (random() - 0.5) * r * 0.6, at = f(horizon + step * (i + 0.6));
      d += `M${f(cx + off - half)} ${at}h${f(half * 2)}`;
      // A short one that has come loose, on the other side.
      if (i % 2) d += `M${f(cx - Math.sign(off) * r * (0.75 + 0.4 * random()))} ${at}h${f(r * 0.12)}`;
    }
    return `<path d="${d}" stroke="${toHex(c)}" stroke-width="${f(H * 0.0042)}" stroke-linecap="round" opacity="${f(strength * 10) / 10}"/>`;
  };

  const south = place.lat < 0;
  const dusk = ramp(alt, -13, -3);
  if (!bright && dusk > 0) {
    // The afterglow: low and wide under the text, and higher over the sun, where there is no text.
    const k = dusk * 0.85;
    light += radial("w", sun.x, horizon, W * 0.75, Math.max(H * 0.06, (horizon - textBottom) * 0.95), stop(0, t.glow, k) + stop(0.4, t.gold, k * 0.5) + stop(1, t.dusk, 0));
    const reach = beside ? Math.max(sunR * 2, sun.x - textRight) : horizon - textBottom;
    light += radial("v", sun.x, horizon, reach, beside ? horizon * 0.62 : reach * 0.95, stop(0, t.glow, k * 0.7) + stop(0.45, t.dusk, k * 0.35) + stop(1, t.dusk, 0));
  }
  if (alt > -6) {
    // The way of the sun over the horizon that day.
    let path = "";
    heights.forEach((a, i) => { if (a > -4) path += `${path && heights[i - 1]! > -4 ? "L" : "M"}${f(x(i * 15))} ${f(y(a))}`; });
    if (path) light += `<path d="${path}" fill="none" stroke="${toHex(bright ? text : t.sun)}" stroke-opacity="${bright ? 0.3 : 0.4}" stroke-width="${f(U * 0.0022)}" stroke-linejoin="round"/>`;
  }
  if (alt > -0.833) {
    const reach = sunR * (bright ? 5.5 : 3.4);
    // High up the light is white: gold over a blue sky would only make it grey.
    const warm = blend(t.gold, blend(t.day, t.sun, 0.45), high);
    light += radial("g", sun.x, sun.y, reach, reach, stop(0, t.sun, 0.95) + stop(0.2, blend(t.sun, warm, 0.5), 0.85) + stop(0.42, warm, 0.42) + stop(1, warm, 0));
    light += `<circle cx="${f(sun.x)}" cy="${f(sun.y)}" r="${f(sunR)}" fill="${toHex(t.sun)}"/>`;
    shine = waves(sun.x, sunR * 1.5, t.sun, 0.85 - 0.35 * high);
  } else if (!bright && alt > -6) shine = waves(sun.x, sunR * 2.4, t.glow, 0.6 * dusk);

  if (alt < -3) {
    const r = beside ? Math.min(U * 0.105, horizon * 0.31) : Math.min(U * 0.105, (horizon - textBottom) * 0.3);
    const moon = { x: beside ? (textRight + W) / 2 + r * 0.1 : W * 0.7, y: beside ? Math.max(textTop + r * 1.02, horizon * 0.45) : (textBottom + horizon) / 2 };
    // The moon comes as the last light of the sun goes, so that it does not stand over the afterglow.
    const full = ramp(alt, -6, -10);
    // Stars where the sky is dark, fewer by a bright moon, and none behind the text.
    const count = Math.round(130 * ramp(alt, -3, -12) * (1 - 0.45 * sky.moon.lit) * clamp((W * horizon) / 610000, 0.4, 1.2));
    const sizes = ["", "", ""];
    for (let i = 0; i < count; i++) {
      const px = random() * W, py = random() ** 1.25 * horizon * 0.93, kind = i % 12 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      const hidden = lines.some((l) => px < l.right + sub * 0.6 && py < l.bottom + sub * 0.4 && py > l.y - l.size * 1.1) || (full && Math.hypot(px - moon.x, py - moon.y) < r * 1.25);
      if (!hidden) sizes[kind] += `M${f(px)} ${f(py)}h.01`;
    }
    light += sizes.map((d, i) => (d ? `<path d="${d}" stroke="${toHex(t.star)}" stroke-width="${f(U * [0.0025, 0.0036, 0.0055][i]!)}" stroke-linecap="round" opacity="${[0.55, 0.8, 1][i]}"/>` : "")).join("");
    if (full) {
      const lit = sky.moon.lit;
      light += radial("h", moon.x, moon.y, r * 2.5, r * 2.5, stop(0.38, t.moon, (0.06 + 0.3 * lit) * full) + stop(0.55, t.star, (0.02 + 0.12 * lit) * full) + stop(1, t.star, 0));
      // A ball and not a plate: the light falls off toward the edge.
      defs += `<radialGradient id="${id("m")}">${stop(0.55, t.shade, 0)}${stop(1, t.shade, 0.32)}</radialGradient>`;
      // As large as here the moon needs more than its seas: softer shores, and a few bright craters.
      const moonFace = (lit: number) => {
        if (lit < 0.03 || r < 30) return "";
        const turn = south ? -1 : 1;
        const spots = (list: number[][], fill: string, o: number) => `<g fill="${fill}" opacity="${o}">${list.map(([a, b, c]) => `<circle cx="${f(a! * r * turn)}" cy="${f(b! * r * turn)}" r="${f(c! * r)}"/>`).join("")}</g>`;
        defs += `<clipPath id="${id("k")}"><path d="${moonPath(sky.moon.age, r, south)}"/></clipPath><radialGradient id="${id("e")}">${stop(0, t.sea, 1)}${stop(0.45, t.sea, 0.75)}${stop(1, t.sea, 0)}</radialGradient>`;
        return `<g clip-path="url(#${id("k")})">${spots([[-0.42, -0.14, 0.5], [0.08, -0.3, 0.42], [0.36, -0.02, 0.36], [-0.24, 0.32, 0.36], [0.62, -0.34, 0.16], [0.1, -0.74, 0.22]], `url(#${id("e")})`, 1)}${spots([[-0.42, -0.36, 0.1], [-0.24, 0.06, 0.07], [0.06, -0.12, 0.07], [0.1, 0.7, 0.07], [-0.62, 0.14, 0.04], [0.44, 0.42, 0.05], [0.28, 0.56, 0.035], [-0.3, 0.64, 0.04]], toHex(t.moon), 0.8)}</g>`;
      };
      // The dark side is nearly the sky. At new moon the whole of it is only just to be seen.
      const shade = blend(t.shade, skyAlong(along(moon.x, moon.y)), 0.6);
      const seen = clamp(0.5 + lit * 9) * full;
      light += `<g transform="translate(${f(moon.x)} ${f(moon.y)})"${seen < 1 ? ` opacity="${f(seen * 10) / 10}"` : ""}>${moonArt(sky.moon.age, r, { moon: toHex(t.moon), sea: toHex(t.sea), shade: toHex(shade) }, south)}${moonFace(lit)}<circle r="${f(r * 1.01)}" fill="url(#${id("m")})"${lit < 0.03 ? ` stroke="${toHex(t.star)}" stroke-opacity=".35"` : ""}/></g>`;
      shine = waves(moon.x, r * 0.8, t.moon, (0.06 + 0.5 * lit) * full);
    }
  }

  // The day from midnight to midnight, with its sunrise and sunset, and the moment on it.
  const left = pad, right = W - pad;
  const over = (m: number) => left + (m / 1440) * (right - left);
  const onLand = [...(given.ink ? [ink] : []), ink, t.sun, t.deep].find((c) => contrast(c, near) >= 4.6) ?? (luminance(near) > 0.18 ? [0, 0, 0] as RGB : [255, 255, 255] as RGB);
  const { sunrise, sunset } = sunDay(day, place, heights);
  const label = small * 0.71 * 5 + small * 0.9; // "00:00" and its arrow
  const marks = [{ m: sunrise, rise: true }, { m: sunset, rise: false }].filter((e) => e.m !== null)
    .map((e) => ({ m: e.m!, rise: e.rise, x: clamp(over(e.m!), left + label / 2, right - label / 2) })).sort((a, b) => a.m - b.m);
  if (marks.length === 2) {
    const [a, b] = marks as [typeof marks[0], typeof marks[0]];
    const room = label + small * 0.8;
    if (b.x - a.x < room) {
      a.x = clamp((a.x + b.x - room) / 2, left + label / 2, right - label / 2 - room);
      b.x = a.x + room;
    }
  }
  const textY = barY + marker + small * 1.3;
  const times = marks.map((e) => {
    const s = small * 0.3, ax = e.x - label / 2 + s, ay = textY - small * 0.36, way = e.rise ? -1 : 1;
    return `<path d="M${f(ax - s)} ${f(ay - way * s * 0.6)}h${f(s * 2)}L${f(ax)} ${f(ay + way * s * 0.8)}Z"/><text x="${f(ax + s * 2)}" y="${f(textY)}">${clockTime(e.m)}</text>`;
  }).join("");
  const now = { x: clamp(over(minute), left + bar / 2, right - bar / 2), c: t.sky(0.08 + 0.92 * lightAt(alt)) };

  defs += `<linearGradient id="${id("s")}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(slope * far)}" y2="${f(far)}">${stops(skyAlong, 24)}</linearGradient>`;
  defs += `<linearGradient id="${id("r")}" gradientUnits="userSpaceOnUse" x1="${f(left)}" x2="${f(right)}" y1="0" y2="0">${stops((k) => t.sky(0.08 + 0.92 * lightAt(heights[Math.round(k * 96)]!)), 96)}</linearGradient>`;
  defs += `<linearGradient id="${id("q")}" x1="0" x2="0" y1="0" y2="1">${stop(0, blend(low, skyAlong(0.7), 0.35))}${stop(1, blend(skyAlong(0.45), near, 0.4))}</linearGradient>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(font)}">
<defs>${defs}${hills.map((h) => h[0]).join("")}</defs>
<rect width="${W}" height="${H}" fill="url(#${id("s")})"/>
${light}
${hills[0]![1]}
<rect y="${f(horizon)}" width="${W}" height="${f(H - horizon)}" fill="url(#${id("q")})"/>
${shine}
${hills.slice(1).map((h) => h[1]).join("\n")}
<rect x="${f(left)}" y="${f(barY - bar / 2)}" width="${f(right - left)}" height="${f(bar)}" rx="${f(bar / 2)}" fill="url(#${id("r")})" stroke="${toHex(onLand)}" stroke-opacity=".2"/>
<circle cx="${f(now.x)}" cy="${f(barY)}" r="${f(marker * 0.86)}" fill="${toHex(now.c)}" stroke="${toHex(onLand)}" stroke-width="${f(marker * 0.3)}"/>
<g fill="${toHex(onLand)}" font-size="${f(small)}" font-weight="500">${times}</g>
${lines.map((l, i) => `<text x="${f(pad)}" y="${f(l.y)}" font-size="${f(l.size)}" font-weight="${i < title.lines.length ? 650 : 500}" fill="${toHex(i <= title.lines.length ? text : quiet)}">${esc(l.text)}</text>`).join("\n")}
</svg>`;
}
