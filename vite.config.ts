import type { OutputAsset, OutputChunk } from "rolldown";
// @ts-expect-error: the types of Node are not installed
import { createServer } from "node:net";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import { fillPage, PAGES } from "./demo/nav.ts";

/** Takes comments and spaces out of the shaders, which the minifier sees as plain text. The marks of the
 *  parts of a scene, such as `//<front` and `//front>`, look like comments but stay: `part` in parts.ts goes by them. */
export const glsl = {
  name: "glsl",
  apply: "build" as const,
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/src[\\/](scene-\w+|gl|ring)\.ts$/.test(id)) return;
    return code.replace(/`[^`]*`/g, (text) => !/\b(vec[234]|float)\b/.test(text) ? text : text
      .replace(/\/\/(?!<[\w,]+\s*$|[\w,]+>\s*$).*$/gm, "")
      .split("\n").map((l) => l.trim()).filter((l, i) => l || !i)
      .map((l) => (l.startsWith("#") || l.startsWith("`#") ? l : l.replace(/\s*([=+\-*/<>,;{}()?:&|])\s*/g, "$1")))
      .join("\n"));
  },
};

/** Puts the navigation, the bar at the bottom and the footer in the pages, from demo/nav.ts. */
const shared: Plugin = {
  name: "shared",
  transformIndexHtml: { order: "pre", handler: (html, { path }) => fillPage(html, path) },
};

/** The pages of the site have their styles in themselves, and the font is asked for at once. On a slow line each saves
 *  a trip to the server before the page can be shown. The day page's first script is a small one, so the large one it
 *  asks for is asked for by the page too, after what is seen first.
 *  A script that is fetched later asks for the styles it shares with the page. They would come in once more, after the
 *  page's own, and win over them, so it asks for a script it needs anyway in their place. */
export const page = {
  name: "page",
  apply: "build" as const,
  enforce: "post" as const,
  // Last of all: the lists of what a script needs are written at the end.
  generateBundle: { order: "post" as const, handler(_: unknown, bundle: Record<string, { type: string; fileName: string }>) {
    const chunks = Object.values(bundle).filter((f) => f.type === "chunk") as unknown as OutputChunk[];
    const font = Object.keys(bundle).find((n) => /latin-wght-normal-[\w-]+\.woff2$/.test(n));
    const inside = new Set<string>();
    for (const [name, file] of Object.entries(bundle)) {
      if (!name.endsWith(".html")) continue;
      const html = file as OutputAsset, top = "../".repeat(name.split("/").length - 1) || "./";
      const styled = String(html.source).replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (link, href: string) => {
        const sheet = href.slice(top.length), css = bundle[sheet];
        if (!css) return link;
        inside.add(sheet);
        return `<style>${String((css as OutputAsset).source).replace(/url\(\.\//g, `url(${top}assets/`)}</style>`;
      });
      const first = name === "day/index.html" ? chunks.find((c) => c.isEntry && styled.includes(c.fileName)) : undefined;
      const large = new Set(first?.dynamicImports);
      // A set grows while it is gone through, so what they in turn need comes too.
      for (const n of large) for (const needed of chunks.find((c) => c.fileName === n)?.imports ?? []) large.add(needed);
      html.source = styled.replace("</title>", [
        "</title>",
        ...(font ? [`<link rel="preload" href="${top}${font}" as="font" type="font/woff2" crossorigin />`] : []),
        ...[...large].filter((n) => !styled.includes(n)).map((n) => `<link rel="modulepreload" crossorigin href="${top}${n}" fetchpriority="low" />`),
      ].join("\n    "));
    }
    for (const chunk of chunks) chunk.code = chunk.code.replace(/m\.f=\[([^\]]*)\]/, (all, list: string) => {
      const files = list.split(","), script = files.find((x) => /\.js["'`]$/.test(x));
      return script ? `m.f=[${files.map((x) => ([...inside].some((n) => x.includes(n.replace(/^assets\//, ""))) ? script : x))}]` : all;
    });
    for (const sheet of inside) delete bundle[sheet];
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

// `vite build` makes the package in dist/. `vite build --mode demo` makes the site in site/.
export default defineConfig(({ mode, command }) => ({
  // The still pictures in public/ are for the site, not for the package.
  publicDir: mode === "demo" || command === "serve" ? "public" : false,
  plugins: mode === "demo" ? [glsl, shared, page] : [glsl, shared, both],
  test: { exclude: [...configDefaults.exclude, ".checkpoints/**", ".swarm/**"] },
  ...(mode === "demo"
    ? { base: "./", build: { outDir: "site", rollupOptions: { input: ["index.html", ...PAGES.map((p) => `${p.id}/index.html`)] } } }
    // A page that uses the package has its files in a folder of its own, so the workers are looked for beside the script.
    : { base: "./", build: { lib: { entry: { solvarv: "src/index.ts", sun: "src/sun.ts", card: "src/card.ts" }, formats: ["es"] } } }),
}));
