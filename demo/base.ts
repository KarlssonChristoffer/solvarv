// What the scripts of all pages share. Each page has a script of its own, year.ts, day.ts and so on, and registers
// only the components it shows, so that nobody loads the lake to see the clock. The styles are base.css, the
// navigation and the footer nav.ts, the place shared between pages place.ts, and the code sheets code.ts.
import { define } from "../src/element";
import { SolvarvFavicon } from "../src/favicon";

define("solvarv-favicon", SolvarvFavicon);

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const all = (query: string) => [...document.querySelectorAll<HTMLElement>(query)];
export const still = matchMedia("(prefers-reduced-motion: reduce)");
/** The same screens as the phone's part of base.css. */
export const phone = matchMedia("(max-width: 639px), (max-width: 959px) and (orientation: portrait)");

/** On a phone the pictures come first: the notes marked `.fold` wait behind one button for each group of them. */
export function foldNotes() {
  const last = new Map<HTMLElement, HTMLElement>();
  for (const note of all(".fold")) last.set(note.closest<HTMLElement>("[data-folds]") ?? note.parentElement!, note);
  for (const [group, note] of last) {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "fold-toggle", textContent: "More", ariaExpanded: "false" });
    button.addEventListener("click", () => {
      const open = group.classList.toggle("unfolded");
      button.ariaExpanded = String(open);
      button.textContent = open ? "Less" : "More";
    });
    note.after(button);
  }
}
