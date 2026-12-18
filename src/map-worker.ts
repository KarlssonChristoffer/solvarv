// Lays the map flat away from the page, so that the page does not stop while it is drawn.
import { flat } from "./globe.js";
import * as map from "./map.js";

addEventListener("message", (e: MessageEvent<number>) => {
  const pixels = flat(map, e.data, true);
  postMessage(pixels, { transfer: [pixels.buffer] });
});
