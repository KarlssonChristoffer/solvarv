// The page of the clock: one clock, the places to set it to, and a slider that moves its day ahead.
import "@fontsource-variable/familjen-grotesk";
import "../src/index";
import type { SolvarvClock } from "../src/index";
import { codeSheets, refreshCode } from "./code";
import { AROUND } from "./places";
import { turner } from "./turn";

const clock = document.querySelector<SolvarvClock>("#clock")!;
let at = AROUND[0]!;
function show() {
  for (const [k, v] of [["lat", at.lat], ["lon", at.lon], ["timezone", at.zone]] as const) clock.setAttribute(k, String(v));
  for (const b of document.querySelectorAll<HTMLElement>("[data-clock]")) b.ariaPressed = String(b.dataset.clock === at.name);
  refreshCode();
}
document.getElementById("clock-places")!.append(...AROUND.map((c) => {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: c.name });
  b.dataset.clock = c.name;
  b.addEventListener("click", () => {
    at = c;
    show();
  });
  return b;
}));

turner((time) => {
  if (time) clock.setAttribute("time", time);
  else clock.removeAttribute("time");
});
codeSheets({
  clock: () => ({ tag: "solvarv-clock", attributes: [["lat", String(at.lat)], ["lon", String(at.lon)], ["timezone", at.zone]], css: ["width: 320px;"] }),
});
show();
