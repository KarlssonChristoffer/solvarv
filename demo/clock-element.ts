// The clock is no part of the npm package: it is made for the faces of real watches. The demo pages
// register it themselves.
import { SolvarvClock } from "../src/clock";
import { define } from "../src/element";

define("solvarv-clock", SolvarvClock);

declare global {
  interface HTMLElementTagNameMap {
    "solvarv-clock": SolvarvClock;
  }
}

export { SolvarvClock };
