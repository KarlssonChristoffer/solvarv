// The slider that moves a picture ahead in time, and the button that takes it back to now.
import { duration } from "../src/index";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Wires `#ahead`, `#ahead-out` and `#now`. `hold` is handed the moment to show, or null for now.
 *  It returns a function that hands the moment over again, for a picture that was made later. */
export function turner(hold: (time: string | null) => void): () => void {
  const slider = $("ahead"), out = $("ahead-out"), back = $("now");
  let ahead = 0; // minutes from now
  let rewinding = 0;

  const show = () => {
    hold(ahead ? new Date(Date.now() + ahead * 60_000).toISOString() : null);
    // Short enough to keep to one line beside the button, whatever the figures are.
    out.textContent = ahead ? `+${duration(Math.max(1, ahead))}` : "Now";
    back.hidden = !ahead;
  };
  const stop = () => {
    cancelAnimationFrame(rewinding);
    rewinding = 0;
  };
  /** Back to now the way it came, slow enough to see the hours go by: under a second for a few
   *  of them, two and a half for a whole day. */
  function rewind() {
    stop();
    const from = ahead;
    const time = still.matches ? 0 : 700 + 1800 * (from / Number(slider.max));
    const start = performance.now();
    const step = (now: number) => {
      const t = time ? Math.min(1, Math.max(0, now - start) / time) : 1;
      // Off at a pace, and slowly to rest.
      ahead = t < 1 ? from * (1 - t) ** 3 : 0;
      slider.value = String(ahead);
      show();
      rewinding = t < 1 ? requestAnimationFrame(step) : 0;
    };
    rewinding = requestAnimationFrame(step);
  }

  slider.addEventListener("input", () => {
    stop();
    ahead = Number(slider.value);
    show();
  });
  back.addEventListener("click", () => {
    // The button goes away when it is done, so the slider takes over what the keys do.
    slider.focus();
    rewind();
  });
  show();
  return show;
}
