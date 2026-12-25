import { Peaks } from "./peaks.js";

/** So many milliseconds the worker has before the page begins on it too: its file may be slow to come, or never come. */
export const PATIENCE = 4000;

/** Works the mountains' ground out in a worker, as the page itself stands still while the graphics card's programs are built. Where a
 *  worker is not allowed, can't start or doesn't answer, the page does it itself, a few milliseconds at a time. Whoever is first is
 *  listened to. */
export function rise(done: (pixels: Uint8Array) => void) {
  let worker: Worker | undefined, own: Peaks | undefined, over = false;
  const end = (pixels: Uint8Array) => {
    if (over) return;
    over = true;
    worker?.terminate();
    done(pixels);
  };
  const here = () => {
    if (own || over) return;
    const all = (own = new Peaks()), go = () => {
      if (over) return;
      if (all.advance(5)) end(all.pixels); else setTimeout(go, 3);
    };
    setTimeout(go);
  };
  try {
    worker = new Worker(new URL("./peaks-worker.ts", import.meta.url), { type: "module" });
  } catch {
    return here();
  }
  worker.addEventListener("message", (e: MessageEvent<Uint8Array>) => end(e.data));
  worker.addEventListener("error", here);
  setTimeout(here, PATIENCE);
}
