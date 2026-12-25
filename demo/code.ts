// The code sheets: a [data-code] box is filled with code and a button that copies it, and a [data-get] button opens a
// sheet with its code, under its data-title and data-note. A page calls codeSheets once with what each of its keys gives,
// and refreshCode when that has changed.
export type Lang = "html" | "react" | "svelte";
export type Piece = { tag: string; attributes: [string, string][]; css: string[]; moments?: boolean; people?: boolean };

const LANGS: Record<Lang, string> = { html: "HTML", react: "React", svelte: "Svelte" };
const DATES = `const dates = ["2026-12-14T23:41:07+01:00", Date.now()];`;
const PEOPLE = `const people = [
  { name: "Ada", lat: 59.33, lon: 18.07, timezone: "Europe/Stockholm" },
  { name: "Kenji", lat: 35.68, lon: 139.69, timezone: "Asia/Tokyo" },
];`;
const NUMBER = /^(lat|lon|field|dot|kp)$/;

const indent = (text: string) => text.replace(/^(?=.)/gm, "  ");
export const rule = (tag: string, lines: string[]) => `${tag} {\n${indent(lines.join("\n"))}\n}`;

function write({ tag, attributes, css, moments, people }: Piece, lang: Lang): string {
  const props = attributes.map(([k, v]) => (!v ? k : lang === "react" && NUMBER.test(k) ? `${k}={${v}}` : `${k}="${v}"`));
  const data = moments ? DATES : people ? PEOPLE : "";
  const [prop, value] = moments ? ["moments", "dates"] : ["people", "people"];
  if (data && lang !== "html") props.push(`${prop}={${value}}`);
  const open = `<${tag}\n${indent(props.join("\n"))}\n`;
  const style = css.length ? rule(tag, css) : "";
  if (lang === "react") {
    const name = tag.replace(/^solvarv-(.)/, (_, c: string) => c.toUpperCase());
    return `import "solvarv/react";\n\n${data && `${data}\n\n`}export const ${name} = () => (\n${indent(`${open}/>`)}\n);${style && `\n\n/* in your CSS */\n${style}`}`;
  }
  const load = `import "solvarv";${data && `\n${data}`}`;
  const sheet = style && `\n\n<style>\n${indent(style)}\n</style>`;
  if (lang === "svelte") return `<script>\n${indent(load)}\n</script>\n\n${open}></${tag}>${sheet}`;
  const hand = data && `\ndocument.querySelector("${tag}").${prop} = ${value};`;
  return `${open}></${tag}>\n\n<script type="module">\n${indent(load + hand)}\n</script>${sheet}`;
}

const blocks: (() => void)[] = [];
let lang: Lang = "html";

/** A choice above a box of text: its names, the one that is picked, and what picking one does. */
export type Tabs = { label: string; names: string[]; at: () => number; pick: (i: number) => void };
const LANG_TABS: Tabs = {
  label: "Language",
  names: Object.values(LANGS),
  at: () => Object.keys(LANGS).indexOf(lang),
  pick: (i) => (lang = Object.keys(LANGS)[i] as Lang),
};

/** Fills a box with code and a button that copies it. A piece is written in the language of choice, text as it is,
 *  unless it comes with a choice of its own. */
export function codeBlock(box: HTMLElement, source: () => Piece | string, tabs: Tabs | null = typeof source() === "string" ? null : LANG_TABS) {
  const text = () => {
    const s = source();
    return typeof s === "string" ? s : write(s, lang);
  };
  const head = document.createElement("div");
  head.className = "code-head";
  const buttons = (tabs?.names ?? []).map((name, i) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: name });
    b.addEventListener("click", () => {
      tabs!.pick(i);
      refreshCode();
    });
    return b;
  });
  if (buttons.length) {
    const seg = document.createElement("div");
    seg.className = "seg";
    seg.role = "group";
    seg.ariaLabel = tabs!.label;
    seg.append(...buttons);
    head.append(seg);
  }
  const copy = Object.assign(document.createElement("button"), { type: "button", className: "copy", textContent: "Copy" });
  const pre = document.createElement("pre");
  pre.tabIndex = 0;
  const code = document.createElement("code");
  pre.append(code);
  head.append(copy);
  box.append(head, pre);

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text());
      copy.textContent = "Copied";
    } catch {
      getSelection()!.selectAllChildren(code);
      copy.textContent = "Selected";
    }
    setTimeout(() => (copy.textContent = "Copy"), 1600);
  });
  const fill = () => {
    buttons.forEach((b, i) => (b.ariaPressed = String(i === tabs!.at())));
    code.replaceChildren(...text().split(/("[^"\n]*")/).map((part, i) => {
      if (i % 2 === 0) return part;
      return Object.assign(document.createElement("span"), { textContent: part });
    }));
  };
  blocks.push(fill);
  fill();
}

export const refreshCode = () => blocks.forEach((fill) => fill());

/** Fills each `[data-code]` box, and puts the code for each `[data-get]` button behind it, in a
 *  sheet made the first time it is asked for. */
export function codeSheets(code: Record<string, () => Piece | string>, tabs: Record<string, Tabs> = {}) {
  for (const box of document.querySelectorAll<HTMLElement>("[data-code]")) codeBlock(box, code[box.dataset.code!]!, tabs[box.dataset.code!]);
  const sheets = new Map<string, HTMLDialogElement>();
  for (const button of document.querySelectorAll<HTMLElement>("[data-get]")) button.addEventListener("click", () => {
    const key = button.dataset.get!;
    let d = sheets.get(key);
    if (!d) {
      d = document.createElement("dialog");
      d.className = "sheet";
      d.innerHTML = `<div class="sheet-head"><h2></h2><form method="dialog"><button>Close</button></form></div><p class="soft"></p><div class="code"></div>`;
      d.querySelector("h2")!.textContent = button.dataset.title ?? "Code";
      d.querySelector("p")!.textContent = button.dataset.note ?? "";
      d.setAttribute("aria-label", d.querySelector("h2")!.textContent!);
      // It sits in its part of the page, so it takes that part's colours.
      (button.closest(".set, .pieces, section") ?? document.body).append(d);
      codeBlock(d.querySelector(".code")!, code[key]!);
      sheets.set(key, d);
    }
    refreshCode();
    d.showModal();
  });
  // A click on the dimmed page around a sheet closes it.
  document.addEventListener("click", (e) => {
    const d = e.target;
    if (d instanceof HTMLDialogElement && d.open) {
      const box = d.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) d.close();
    }
  });
}
