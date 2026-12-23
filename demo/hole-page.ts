// Makes a picture of what is on the screen, in two parts: a sheet with the backgrounds and the WebGL pictures,
// and every word and button by itself, so that each can fall on its own.

export type Piece = { x: number; y: number; w: number; h: number; u: number; v: number };
/** `unlit` is the sheet as it would be without the sun. */
export type Shot = { sheet: HTMLCanvasElement; unlit: HTMLCanvasElement; things: HTMLCanvasElement; pieces: Piece[] };

import { sunless } from "../src/year";
import type { SolvarvYear } from "../src/index";

type Pen = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
type Thing = Box & { draw: ((pen: Pen) => void)[] };

const PAD = 5;
const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
/** After everything the page draws in a frame, as it was asked for last. */
const lateInFrame = () => new Promise<void>((done) => setTimeout(() => requestAnimationFrame(() => done())));
const visible = (b: Box) => b.w > 0 && b.h > 0 && b.x < innerWidth && b.y < innerHeight && b.x + b.w > 0 && b.y + b.h > 0;
const boxOf = (r: DOMRect): Box => ({ x: r.x, y: r.y, w: r.width, h: r.height });
const overlap = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
};

/** If the middle of the one is in the other. */
const holds = (b: Box, t: Box) => Math.abs(t.x + t.w / 2 - b.x - b.w / 2) < b.w / 2 && Math.abs(t.y + t.h / 2 - b.y - b.h / 2) < b.h / 2;

function canvas(w: number, h: number, pixels = false): Pen {
  return Object.assign(document.createElement("canvas"), { width: Math.ceil(w), height: Math.ceil(h) }).getContext("2d", { willReadFrequently: pixels })!;
}

function canvasesIn(root: ParentNode): HTMLCanvasElement[] {
  return [...root.querySelectorAll("*")].flatMap((e) => e.shadowRoot ? canvasesIn(e.shadowRoot) : e instanceof HTMLCanvasElement ? [e] : []);
}

/** A WebGL canvas can only be copied in the frame it was drawn, and not all of them draw every frame. */
async function copies(within: ParentNode, but: Element): Promise<Map<Element, HTMLCanvasElement>> {
  const left = new Set(canvasesIn(within).filter((c) => !but.contains(c) && c.width && visible(boxOf(c.getBoundingClientRect()))));
  const done = new Map<Element, HTMLCanvasElement>();
  const look = canvas(24, 24, true);
  for (let i = 0; i < 12 && left.size; i++) {
    for (const c of left) ((c.getRootNode() as ShadowRoot).host as { refresh?(): void } | undefined)?.refresh?.();
    await lateInFrame();
    for (const c of left) {
      const copy = canvas(c.width, c.height);
      copy.drawImage(c, 0, 0);
      look.clearRect(0, 0, 24, 24);
      look.drawImage(copy.canvas, 0, 0, 24, 24);
      if (!look.getImageData(0, 0, 24, 24).data.some((v) => v)) continue;
      done.set(c, copy.canvas);
      left.delete(c);
    }
  }
  return done;
}

const clear = (colour: string) => /^rgba\(.*, 0\)$|^transparent$|\/ 0\)$/.test(colour);
/** The background, or the first colour of a gradient. */
const fillOf = (s: CSSStyleDeclaration) => s.backgroundImage.match(/gradient\((?:[^,(]+deg, )?((?:rgb|color|oklab)a?\([^)]*\))/)?.[1] ?? s.backgroundColor;

function shape(pen: Pen, b: Box, radius: string) {
  pen.beginPath();
  if (pen.roundRect) pen.roundRect(b.x, b.y, b.w, b.h, Math.min(parseFloat(radius) * (radius.endsWith("%") ? b.w / 100 : 1) || 0, b.w / 2, b.h / 2));
  else pen.rect(b.x, b.y, b.w, b.h);
}

function drawBox(pen: Pen, b: Box, s: CSSStyleDeclaration, alpha: number) {
  pen.globalAlpha = alpha;
  shape(pen, b, s.borderRadius);
  pen.fillStyle = fillOf(s);
  pen.fill();
  const line = parseFloat(s.borderTopWidth);
  if (!line || s.borderTopStyle === "none") return;
  shape(pen, { x: b.x + line / 2, y: b.y + line / 2, w: b.w - line, h: b.h - line }, s.borderRadius);
  pen.strokeStyle = s.borderTopColor;
  pen.lineWidth = line;
  pen.stroke();
}

function drawText(pen: Pen, text: string, b: Box, s: CSSStyleDeclaration, alpha: number) {
  pen.globalAlpha = alpha;
  pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  if ("letterSpacing" in pen) pen.letterSpacing = s.letterSpacing === "normal" ? "0px" : s.letterSpacing;
  pen.fillStyle = s.color;
  const m = pen.measureText(text);
  pen.save();
  pen.translate(b.x, b.y + (b.h - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
  // Figures of equal width are a little wider than the ones a canvas has.
  if (b.w && m.width) pen.scale(b.w / m.width, 1);
  pen.fillText(text, 0, 0);
  pen.restore();
}

/** What the browser draws by itself: sliders, ticks, colours, the text in fields and the arrow of a list. */
function drawControl(pen: Pen, el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, b: Box, s: CSSStyleDeclaration, alpha: number) {
  pen.globalAlpha = alpha;
  const middle = b.y + b.h / 2, accent = s.accentColor === "auto" ? s.color : s.accentColor;
  const bar = (x: number, y: number, w: number, h: number, colour: string, radius = "99px") => {
    shape(pen, { x, y, w, h }, radius);
    pen.fillStyle = colour;
    pen.fill();
  };
  if (el instanceof HTMLInputElement) {
    if (el.type === "color") return bar(b.x, b.y, b.w, b.h, el.value, "12px");
    if (el.type !== "range") return bar(b.x, b.y, b.w, b.h, el.checked ? accent : "#8b8d9c", "3px");
    const share = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min) || 1);
    if (s.appearance === "none") return bar(b.x + share * (b.w - 5), b.y - 8, 5, b.h + 16, "#fff");
    bar(b.x, middle - 3, b.w, 6, "#8b8d9c");
    bar(b.x, middle - 3, 8 + share * (b.w - 16), 6, accent);
    return bar(b.x + share * (b.w - 16), middle - 8, 16, 16, accent);
  }
  const list = el instanceof HTMLSelectElement, size = parseFloat(s.lineHeight) || 24;
  const top = list ? middle - size / 2 : b.y + parseFloat(s.paddingTop) - el.scrollTop, left = b.x + parseFloat(s.paddingLeft) + (list ? 4 : 0);
  const lines = list ? [el.selectedOptions[0]?.text ?? ""] : (el.value || el.placeholder).split("\n");
  lines.forEach((text, i) => drawText(pen, text, { x: left, y: top + size * i, w: 0, h: size }, s, alpha));
  if (list) drawText(pen, "\u2304", { x: b.x + b.w - 16, y: middle - size / 2 - 3, w: 0, h: size }, s, alpha);
}

/** What is on the screen but for `cover`, and the year on it also without its sun. When that is `out` already, one picture does for both. */
export async function shoot(sharp: number, year: SolvarvYear, cover: Element, out: boolean): Promise<Shot> {
  const pictures = await copies(document, cover);
  let dark = pictures;
  if (!out) {
    sunless.add(year);
    try { dark = await copies(year.shadowRoot!, cover); } finally { sunless.delete(year); }
  }
  await frame();
  const screen: Box = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  const back = canvas(screen.w * sharp, screen.h * sharp);
  back.scale(sharp, sharp);
  const unlit = out ? back : canvas(screen.w * sharp, screen.h * sharp);
  if (!out) unlit.scale(sharp, sharp);
  const both = out ? [back] : [back, unlit];
  // The page's own background is left out, as it is space already.
  const space = getComputedStyle(document.documentElement).backgroundColor;
  let things: Thing[] = [];

  const add = (b: Box, draw: Thing["draw"][0]): Thing => {
    const thing = { x: b.x - PAD, y: b.y - PAD, w: b.w + PAD * 2, h: b.h + PAD * 2, draw: [draw] };
    things.push(thing);
    return thing;
  };

  const words = (node: Text, clip: Box, alpha: number, within?: Thing) => {
    const s = getComputedStyle(node.parentElement ?? (node.getRootNode() as ShadowRoot).host);
    const range = document.createRange();
    for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const b = boxOf(range.getBoundingClientRect());
      if (!visible(overlap(b, clip))) continue;
      const draw = (pen: Pen) => drawText(pen, word, b, s, alpha);
      if (within) within.draw.push(draw);
      else add(b, draw);
    }
  };

  const walk = (el: Element, clip: Box, seen: number, within?: Thing) => {
    if (el === cover) return;
    const s = getComputedStyle(el);
    const flat = s.display !== "contents";
    const b = boxOf(el.getBoundingClientRect());
    const alpha = seen * Number(s.opacity);
    if (s.display === "none" || alpha < 0.02 || (flat && b.w && b.h && !visible(b))) return;
    if (flat && el.checkVisibility && !el.checkVisibility()) return;
    const control = el.matches("input, select, textarea");
    if (flat && s.visibility === "visible" && visible(overlap(b, clip))) {
      const picture = pictures.get(el), small = b.w * b.h < screen.w * screen.h * 0.05;
      const own = el instanceof HTMLInputElement; // these are drawn by the browser, and by drawControl
      const fill = fillOf(s), boxed = !own && !clear(fill) || (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none");
      if (picture && small) add(b, (pen) => {
        pen.globalAlpha = alpha;
        pen.drawImage(picture, b.x, b.y, b.w, b.h);
      });
      else if (picture) for (const pen of both) {
        pen.save();
        pen.beginPath();
        pen.rect(clip.x, clip.y, clip.w, clip.h);
        pen.clip();
        pen.globalAlpha = alpha;
        pen.drawImage((pen === unlit && dark.get(el)) || picture, b.x, b.y, b.w, b.h);
        pen.restore();
      } else if (boxed || control) {
        const draw = (pen: Pen) => { if (boxed) drawBox(pen, b, s, alpha); };
        if (within) within.draw.push(draw);
        else if (control || small) within = add(b, draw);
        else {
          // A solid box hides what was painted before it, as when text passes under the ring on a phone.
          if (/^rgb\(/.test(fill)) things = things.filter((t) => !holds(b, t));
          if (fill === space) both.forEach((pen) => pen.clearRect(b.x, b.y, b.w, b.h));
          else both.forEach(draw);
        }
      }
      if (control) within!.draw.push((pen) => drawControl(pen, el as HTMLInputElement, b, s, alpha));
    }
    if (control) return;
    const inner = flat && s.overflowX !== "visible" ? overlap(b, clip) : clip;
    const layer = (n: Node) => (n instanceof Element && Number(getComputedStyle(n).zIndex)) || 0;
    const inside = [...(el.shadowRoot ?? el).childNodes].map((n) => [layer(n), n] as const).sort((a, c) => a[0] - c[0]);
    for (const [, n] of inside) {
      if (n instanceof Element) walk(n, inner, alpha, within);
      else if (n instanceof Text && s.visibility === "visible") words(n, inner, alpha, within);
    }
  };
  walk(document.body, screen, 1);
  await frame();
  return { sheet: back.canvas, unlit: unlit.canvas, ...pack(things, sharp) };
}

/** Lays the pieces out side by side on one canvas, so that none has a bit of its neighbour in it. */
function pack(things: Thing[], sharp: number) {
  const wide = Math.max(innerWidth + 2 * PAD, 1024);
  let u = 0, v = 0, row = 0;
  const pieces = things.sort((a, b) => b.h - a.h).map((t) => {
    if (u + t.w > wide) { u = 0; v += row; row = 0; }
    const place = { x: t.x, y: t.y, w: t.w, h: t.h, u, v };
    u += Math.ceil(t.w) + 1;
    row = Math.max(row, Math.ceil(t.h) + 1);
    return place;
  });
  const pen = canvas(wide * sharp, Math.max(1, v + row) * sharp);
  things.forEach((t, i) => {
    const p = pieces[i]!;
    pen.setTransform(sharp, 0, 0, sharp, (p.u - t.x) * sharp, (p.v - t.y) * sharp);
    for (const draw of t.draw) draw(pen);
  });
  return { things: pen.canvas, pieces };
}
