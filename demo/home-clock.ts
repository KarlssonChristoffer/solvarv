// The clock on the landing page. It comes last, as it is the one picture there that is drawn live by the graphics card, and it is laid over
// the plain dial when it can be seen. Where it cannot be made the dial stays.
import { SolvarvClock } from "../src/clock";
import { define } from "../src/element";
import { $ } from "./base";
import type { Shown } from "./home";

export function wind(follow: (show: (now: Shown) => void) => void) {
  define("solvarv-clock", SolvarvClock);
  const clock = document.createElement("solvarv-clock") as SolvarvClock, dial = $("dial");
  clock.setAttribute("live", "");
  clock.setAttribute("flare", "0.4");
  clock.inert = true;
  follow(({ place, ms, held }) => {
    for (const [k, v] of [["lat", place.lat], ["lon", place.lon], ["timezone", place.timeZone]] as const) if (clock.getAttribute(k) !== String(v)) clock.setAttribute(k, String(v));
    if (held) clock.setAttribute("time", new Date(ms).toISOString());
    else clock.removeAttribute("time");
  });
  dial.append(clock);
  const look = (tries: number) => {
    // Its own figures are in the glass once it has been drawn.
    if (clock.shadowRoot?.querySelector(".face.glass")) dial.classList.add("runs");
    else if (tries) setTimeout(() => look(tries - 1), 200);
    else clock.remove();
  };
  look(100);
}
