// Works out the mountains' ground away from the page, so that neither waits for the other.
import { Peaks } from "./peaks.js";

const peaks = new Peaks();
peaks.advance();
postMessage(peaks.pixels, { transfer: [peaks.pixels.buffer] });
