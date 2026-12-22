import { build } from "vite";
import { expect, test } from "vitest";
import * as asWritten from "../src/scene-day.js";
import { glsl } from "../vite.config.js";

/** What of a shader the graphics card reads: no comments and no spaces. */
const bare = (text: string) => text.replace(/\/\/.*$/gm, "").replace(/\s+/g, "");

// The published build takes comments out of the shaders. Once it took the marks between the headland's
// two halves with them, and the headland did not build on the site although it did in every other test.
test("the published build draws the same day as the source", async () => {
  const made = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [glsl],
    build: { write: false, minify: false, lib: { entry: "src/scene-day.ts", formats: ["es"], fileName: "day" } },
  });
  const [{ output }] = made as unknown as [{ output: { code: string }[] }];
  const published = await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(output[0]!.code)}`) as Record<string, unknown>;
  const shaders = Object.entries(asWritten).filter((e): e is [string, string] => typeof e[1] === "string");
  expect(shaders.length).toBeGreaterThan(10);
  for (const [name, text] of shaders) expect(bare(published[name] as string) === bare(text), name).toBe(true);
});
