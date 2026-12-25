import type { OutputAsset, OutputChunk } from "rolldown";
// @ts-expect-error: the types of Node are not installed
import { createServer } from "node:net";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

/** Takes comments and spaces out of the shaders, which the minifier sees as plain text. The marks of the
 *  headland's two halves, `//<back` and `//back>`, look like comments but stay: scene-day.ts splits by them. */
export const glsl = {
  name: "glsl",
  apply: "build" as const,
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/src[\\/](scene-\w+|gl|ring)\.ts$/.test(id)) return;
    return code.replace(/`[^`]*`/g, (text) => !/\b(vec[234]|float)\b/.test(text) ? text : text
      .replace(/\/\/(?!<(?:back|front)\s*$|(?:back|front)>).*$/gm, "")
      .split("\n").map((l) => l.trim()).filter((l, i) => l || !i)
      .map((l) => (l.startsWith("#") || l.startsWith("`#") ? l : l.replace(/\s*([=+\-*/<>,;{}()?:&|])\s*/g, "$1")))
      .join("\n"));
  },
};

/** In the first demo page the styles are in the page itself, and the font is asked for at once. On a slow
 *  line each saves a trip to the server before the page can be shown. The other pages keep theirs as files.
 *  A script that is fetched later asks for the styles it shares with the page. They would come in once more, after the
 *  ones for phones, and win over them, so it asks for a script it needs anyway in their place. */
export const page = {
  name: "page",
  apply: "build" as const,
  enforce: "post" as const,
  // Last of all: the lists of what a script needs are written at the end.
  generateBundle: { order: "post" as const, handler(_: unknown, bundle: Record<string, { type: string; fileName: string }>) {
    const html = bundle["index.html"] as OutputAsset | undefined;
    if (!html) return;
    let text = String(html.source);
    for (const [name, file] of Object.entries(bundle)) {
      if (!name.endsWith(".css") || file.type !== "asset") continue;
      const link = new RegExp(`<link rel="stylesheet"[^>]*href="\\./${name}"[^>]*>`);
      if (!link.test(text)) continue;
      const css = String((file as OutputAsset).source).replace(/url\(\.\//g, "url(./assets/");
      text = text.replace(link, () => `<style>${css}</style>`);
      for (const f of Object.values(bundle)) {
        if (f.type !== "chunk") continue;
        const chunk = f as unknown as OutputChunk;
        chunk.code = chunk.code.replace(/m\.f=\[([^\]]*)\]/, (all, list: string) => {
          const files = list.split(","), script = files.find((x) => /\.js["'`]$/.test(x));
          return script ? `m.f=[${files.map((x) => (x.includes(name.replace(/^assets\//, "")) ? script : x))}]` : all;
        });
      }
      // Another page may still ask for the same file.
      const shared = Object.entries(bundle).some(([n, f]) => n !== "index.html" && n.endsWith(".html") && String((f as OutputAsset).source).includes(name));
      if (!shared) delete bundle[name];
    }
    const font = Object.keys(bundle).find((n) => /latin-wght-normal-[\w-]+\.woff2$/.test(n));
    if (font) text = text.replace("</title>", `</title>\n    <link rel="preload" href="./${font}" as="font" type="font/woff2" crossorigin />`);
    html.source = text;
  } },
};

/** On Windows the dev server answers on ::1 only. Firefox tries 127.0.0.1 first, and waits two seconds
 *  there before it goes on. This answers on the other one too. Neither can be reached from outside. */
const both: Plugin = {
  name: "both-loopbacks",
  apply: "serve",
  configureServer({ httpServer }) {
    httpServer?.once("listening", () => {
      const { address, port } = httpServer.address() as { address: string; port: number };
      const other = address === "::1" ? "127.0.0.1" : address === "127.0.0.1" ? "::1" : null;
      if (!other) return;
      const door = createServer((socket: unknown) => httpServer.emit("connection", socket));
      door.on("error", () => {}); // taken, or there is no such address here
      door.listen(port, other);
      httpServer.once("close", () => door.close());
    });
  },
};

// `vite build` makes the package in dist/. `vite build --mode demo` makes the demo page in site/.
export default defineConfig(({ mode, command }) => ({
  // The still pictures in public/ are for the site, not for the package.
  publicDir: mode === "demo" || command === "serve" ? "public" : false,
  plugins: mode === "demo" ? [glsl, page] : [glsl, both],
  test: { exclude: [...configDefaults.exclude, ".checkpoints/**", ".swarm/**"] },
  ...(mode === "demo"
    ? { base: "./", build: { outDir: "site", rollupOptions: { input: ["index.html", "clock/index.html", "lines/index.html"] } } }
    // A page that uses the package has its files in a folder of its own, so the workers are looked for beside the script.
    : { base: "./", build: { lib: { entry: { solvarv: "src/index.ts", sun: "src/sun.ts", card: "src/card.ts" }, formats: ["es"] } } }),
}));
