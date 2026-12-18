// A colour picker of our own, so the colours are picked on the page and not in the system's dialog.
// Each swatch button keeps its colour in a hidden input next to it and sends "input" when it changes.

type HSV = [number, number, number];

const SUGGESTED = [
  "#7d83ee", "#5c9dff", "#5ad1e6", "#62d4a0", "#b4e06a", "#f5d391",
  "#ffb454", "#f0976c", "#ff6f61", "#ef6fb0", "#b07cf0", "#e8e6f2",
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function toHsv(hex: string): HSV {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function toHex([h, s, v]: HSV): string {
  const f = (k: number) => { const x = (k + h / 60) % 6; return v - v * s * clamp(Math.min(x, 4 - x), 0, 1); };
  return "#" + [f(5), f(3), f(1)].map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
}
const readHex = (text: string) => {
  const t = text.trim().replace(/^#?/, "#").toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  if (/^#[0-9a-f]{3}$/.test(t)) return "#" + [...t.slice(1)].map((c) => c + c).join("");
  return null;
};

let open: { swatch: HTMLButtonElement; input: HTMLInputElement } | null = null;
let hsv: HSV = [0, 0, 1];
const box = document.createElement("div");
box.className = "picker";
box.setAttribute("role", "dialog");
box.hidden = true;
box.innerHTML = `
  <div class="picker-field" tabindex="0" role="slider" aria-label="Saturation and brightness"><i class="picker-knob"></i></div>
  <input class="picker-hue" type="range" min="0" max="359" step="1" aria-label="Hue" />
  <div class="picker-row"><i class="picker-now"></i><input class="picker-hex" type="text" spellcheck="false" maxlength="7" aria-label="Hex colour" /></div>
  <div class="picker-suggest">${SUGGESTED.map((c) => `<button type="button" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join("")}</div>`;
const field = box.querySelector<HTMLElement>(".picker-field")!;
const knob = box.querySelector<HTMLElement>(".picker-knob")!;
const hue = box.querySelector<HTMLInputElement>(".picker-hue")!;
const hex = box.querySelector<HTMLInputElement>(".picker-hex")!;
const now = box.querySelector<HTMLElement>(".picker-now")!;

/** Draws the picker from `hsv`, and when `send` is set gives the colour to the input. */
function render(send: boolean, typed = false) {
  const colour = toHex(hsv);
  field.style.setProperty("--hue", `hsl(${hsv[0]} 100% 50%)`);
  knob.style.left = `${hsv[1] * 100}%`;
  knob.style.top = `${(1 - hsv[2]) * 100}%`;
  knob.style.background = colour;
  field.setAttribute("aria-valuetext", `saturation ${Math.round(hsv[1] * 100)}%, brightness ${Math.round(hsv[2] * 100)}%`);
  hue.value = String(Math.round(hsv[0]));
  now.style.background = colour;
  if (!typed) hex.value = colour;
  for (const b of box.querySelectorAll<HTMLElement>(".picker-suggest button")) b.ariaPressed = String(b.dataset.c === colour);
  if (send && open && open.input.value !== colour) {
    open.input.value = colour;
    open.swatch.style.setProperty("--c", colour);
    open.input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function place() {
  if (!open) return;
  const r = open.swatch.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  // Beside the colours if there is room, so it covers none of the other settings.
  const side = open.swatch.closest("fieldset")?.getBoundingClientRect();
  if (side && side.right + 16 + w < innerWidth - 8) {
    box.style.left = `${side.right + 16}px`;
    box.style.top = `${clamp(r.top + r.height / 2 - h / 2, 8, innerHeight - h - 8)}px`;
    return;
  }
  const below = r.bottom + 10 + h < innerHeight;
  box.style.left = `${clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8)}px`;
  box.style.top = `${below ? r.bottom + 10 : Math.max(8, r.top - h - 10)}px`;
}

function close(focus = false) {
  if (!open) return;
  open.swatch.ariaExpanded = "false";
  if (focus) open.swatch.focus();
  open = null;
  box.hidden = true;
}

function show(swatch: HTMLButtonElement, input: HTMLInputElement) {
  if (open?.swatch === swatch) return close();
  close();
  open = { swatch, input };
  swatch.ariaExpanded = "true";
  box.setAttribute("aria-label", swatch.getAttribute("aria-label") ?? "Colour");
  // Inside the part, so it takes the part's light or dark look.
  swatch.closest("section, form")!.append(box);
  hsv = toHsv(input.value);
  box.hidden = false;
  render(false);
  place();
  field.focus();
}

// Dragging on the field sets saturation across and brightness up.
function fromPointer(e: PointerEvent) {
  const r = field.getBoundingClientRect();
  hsv = [hsv[0], clamp((e.clientX - r.left) / r.width, 0, 1), 1 - clamp((e.clientY - r.top) / r.height, 0, 1)];
  render(true);
}
field.addEventListener("pointerdown", (e) => { field.setPointerCapture(e.pointerId); fromPointer(e); });
field.addEventListener("pointermove", (e) => { if (field.hasPointerCapture(e.pointerId)) fromPointer(e); });
field.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 0.1 : 0.02;
  const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
  const m = move[e.key];
  if (!m) return;
  e.preventDefault();
  hsv = [hsv[0], clamp(hsv[1] + m[0], 0, 1), clamp(hsv[2] + m[1], 0, 1)];
  render(true);
});
hue.addEventListener("input", () => { hsv = [Number(hue.value), hsv[1], hsv[2]]; render(true); });
hex.addEventListener("input", () => {
  const c = readHex(hex.value);
  if (c) { hsv = toHsv(c); render(true, true); }
});
hex.addEventListener("change", () => render(false));
box.querySelector(".picker-suggest")!.addEventListener("click", (e) => {
  const c = (e.target as HTMLElement).closest<HTMLElement>("[data-c]")?.dataset.c;
  if (c) { hsv = toHsv(c); render(true); }
});
box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(true); } });
document.addEventListener("pointerdown", (e) => {
  if (open && !box.contains(e.target as Node) && !open.swatch.contains(e.target as Node)) close();
});
addEventListener("resize", place);
addEventListener("scroll", place, { passive: true });

/** Makes every `.swatch[data-ink]` open the picker for the input it names. */
export function pickers() {
  for (const swatch of document.querySelectorAll<HTMLButtonElement>(".swatch[data-ink]")) {
    swatch.ariaHasPopup = "dialog";
    swatch.ariaExpanded = "false";
    swatch.addEventListener("click", () => show(swatch, document.getElementById(swatch.dataset.ink!) as HTMLInputElement));
  }
  paintSwatches();
}
/** Call after an input's colour was set from script. */
export function paintSwatches() {
  for (const swatch of document.querySelectorAll<HTMLElement>(".swatch[data-ink]")) {
    swatch.style.setProperty("--c", (document.getElementById(swatch.dataset.ink!) as HTMLInputElement).value);
  }
  if (open) { hsv = toHsv(open.input.value); render(false); }
}
