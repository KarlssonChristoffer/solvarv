import type { Weather } from "../src/live";
import { weatherWord } from "../src/theme";

/** If the clouds are so many that nothing in the sky is seen through them. The camera goes by the same. */
export const covered = (w: Weather | null) => (w?.cloud ?? 0) > 0.9;
/** Fog in the sense of the weather service: one sees less than a kilometre. */
export const foggy = (w: Weather | null) => !!w && (w.code === 45 || w.code === 48 || w.visibility < 1000);

/** What it is like out, in a word. Fog goes before clouds, as it is what one sees. */
export function outside(w: Weather): string {
  const word = weatherWord(w);
  if (word === "rain" || word === "snow") return word;
  return foggy(w) ? "foggy" : word === "cloudy" ? "cloudy" : w.cloud < 0.2 ? "clear" : "some clouds";
}
