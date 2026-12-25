// The secret in the ring: hold the sun down, and the light on the page runs into it. Let go and it runs back.
// Hold on for too long and there is no way back. Once it has begun the finger can slide off the sun, so that it is
// not in the way, and still hold. Two quick taps start it with nothing to hold at all.
import type { SolvarvYear } from "../src/index";

const PATIENCE = { mouse: 110, touch: 200 }; // ms. A tap is shorter, and a finger may be about to scroll
const TWICE = 400; // ms. Two presses within this are a double tap

/** Where the sun in the ring is on the screen, and its radius. The ring is fitted to its width, or to its height when that is less. */
export function sunOf(year: SolvarvYear) {
  const { x, y, width, height } = year.getBoundingClientRect();
  return { x: x + width / 2, y: y + height / 2, r: 0.135 * Math.min(width / (width < 560 ? 1.74 : 1.96), height / 1.46) };
}

export function holdSun(year: SolvarvYear) {
  let last = -TWICE; // when the sun was last tapped
  let held = false;
  const load = () => import("./hole").catch(() => null);
  const on = (e: PointerEvent, sun = sunOf(year)) => year.view === "orbit" && Math.hypot(e.clientX - sun.x, e.clientY - sun.y) <= Math.max(24, sun.r);
  // What takes time is done as the mouse comes over the sun, so that nothing has to wait once it is held.
  let over = false, leave = () => {};
  const near = (now: boolean) => {
    if (now === over) return;
    over = now;
    leave();
    if (now) void load().then((there) => { if (over && there) leave = there.warm(); });
  };
  year.addEventListener("pointermove", (e) => { if (!e.buttons) near(e.pointerType === "mouse" && on(e)); });
  year.addEventListener("pointerleave", () => near(false));
  // A finger that slides up or down would scroll the page, and the browser would take the finger away from us.
  year.addEventListener("touchmove", (t) => { if (held) t.preventDefault(); }, { passive: false });
  year.addEventListener("pointerdown", (e) => {
    if (e.button || !e.isPrimary || !on(e)) return;
    const hole = load();
    const twice = e.timeStamp - last < TWICE;
    last = twice ? -TWICE : e.timeStamp;
    // The second of two taps runs it to the end, whatever the finger does next.
    if (twice) return void hole.then((there) => there?.open(year, new AbortController().signal, e.timeStamp, true));
    const until = new AbortController(), { signal } = until;
    signal.addEventListener("abort", () => (held = false));
    const slack = e.pointerType === "mouse" ? 8 : 16; // px. A finger rolls a little. Further is a drag, and turns the ring
    for (const name of ["pointerup", "pointercancel"] as const) addEventListener(name, (u) => { if (u.pointerId === e.pointerId) until.abort(); }, { signal });
    addEventListener("pointermove", (m) => {
      if (m.pointerId !== e.pointerId) return;
      if (held) return;
      if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > slack) {
        last = -TWICE; // two flicks of the ring are not a double tap
        until.abort();
      }
      // With another button down too, letting go of this one is only a move.
      else if (!(m.buttons & 1)) until.abort();
    }, { signal });
    addEventListener("blur", () => until.abort(), { signal });
    addEventListener("keydown", (k) => { if (k.key === "Escape") until.abort(); }, { signal });
    // On a phone a long press would open a menu.
    addEventListener("contextmenu", (m) => m.preventDefault(), { signal });
    setTimeout(async () => {
      const there = await hole;
      if (there && !signal.aborted) {
        held = true;
        // The ring would follow the pointer for as long as it has hold of it.
        try { year.shadowRoot!.querySelector("[part=plot]")!.releasePointerCapture(e.pointerId); } catch { /* it had let go already */ }
        await there.open(year, signal, e.timeStamp);
      }
      until.abort();
    }, e.pointerType === "mouse" ? PATIENCE.mouse : PATIENCE.touch);
  });
}
