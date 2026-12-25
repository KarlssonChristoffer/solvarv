// @ts-expect-error: the types of Node are not installed
import { readFileSync } from "node:fs";
// @ts-expect-error: the types of Node are not installed
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { expect, test } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const pages = { "README.md": read("README.md"), "index.html": read("index.html") };
const COUNTS: Record<string, number> = { nineteen: 19, twenty: 20, "twenty-one": 21, "twenty-two": 22, "twenty-three": 23, "twenty-four": 24, "twenty-five": 25 };

// Both said 103 kB long after the package had grown to twice that.
test("the size that is stated is the size of the package", { timeout: 30_000 }, async () => {
  const made = await build({ logLevel: "silent", build: { write: false } });
  const { output } = (Array.isArray(made) ? made[0] : made) as unknown as { output: { fileName: string; code?: string; imports?: string[] }[] };
  // With the files it always brings.
  const main = output.find((o) => o.fileName === "solvarv.js")!, files = [main, ...output.filter((o) => main.imports!.includes(o.fileName))];
  const kB = files.reduce((sum, o) => sum + gzipSync(o.code!).length, 0) / 1000;
  for (const [file, text] of Object.entries(pages)) {
    const said = /about (\d+) kB gzipped/i.exec(text);
    expect(said, file).not.toBeNull();
    expect(Math.abs(Number(said![1]) - kB) / kB, `${file} says ${said![1]} kB, the package is ${kB.toFixed(0)} kB`).toBeLessThan(0.03);
  }
});

test("the number of components that is stated is the number there are", () => {
  const there = read("src/index.ts").match(/\bdefine\("solvarv-/g)!.length;
  for (const [file, text] of Object.entries(pages)) {
    const said = [...text.matchAll(/([a-z-]+) web components/gi)].map((m) => COUNTS[m[1]!.toLowerCase()]);
    expect(said.length, file).toBeGreaterThan(0);
    for (const n of said) expect(n, file).toBe(there);
  }
});
