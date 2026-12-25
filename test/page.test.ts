// @ts-expect-error: the types of Node are not installed
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { build } from "vite";
import { beforeAll, expect, test } from "vitest";
import { askedFor, askFor } from "../demo/asked";
import { OLD, PAGES } from "../demo/nav";
import { parseDay } from "../src/sun";
import { page } from "../vite.config";

const FILES = ["index.html", ...PAGES.map((p) => `${p.id}/index.html`)];
/** The site as it is built: each file and what is in it. */
const site = new Map<string, string>();
beforeAll(async () => {
  const made = await build({ mode: "demo", logLevel: "silent", build: { write: false } });
  for (const f of (made as unknown as { output: { fileName: string; code?: string; source?: string }[] }).output) site.set(f.fileName, String(f.code ?? f.source));
}, 60_000);
/** Where a link in a file of the site leads: the file, and the place in it. */
function target(from: string, href: string) {
  const url = new URL(href, `https://solvarv.xyz/${from}`);
  return { file: `${url.pathname.slice(1)}${url.pathname.endsWith("/") ? "index.html" : ""}`, place: url.hash.slice(1) };
}
const links = (html: string) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]!);

test("what is fetched later does not bring the page's styles in once more, after the page's own", () => {
  const bundle = {
    "index.html": { type: "asset", fileName: "index.html", source: '<title>x</title><link rel="stylesheet" crossorigin href="./assets/base.css"><link rel="stylesheet" crossorigin href="./assets/home.css">' },
    "clock/index.html": { type: "asset", fileName: "clock/index.html", source: '<title>x</title><link rel="stylesheet" href="../assets/base.css">' },
    "assets/base.css": { type: "asset", fileName: "assets/base.css", source: "a{color:red;src:url(./f.woff2)}" },
    "assets/home.css": { type: "asset", fileName: "assets/home.css", source: "a{color:blue}" },
    "assets/index.js": { type: "chunk", fileName: "assets/index.js", code: 'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./hole.js","./base.js","./base.css","./own.css"])))=>i.map(i=>d[i])\nload(()=>import("./hole.js"),__vite__mapDeps([0,1,2,3]))' },
  };
  page.generateBundle.handler(null, bundle);
  expect(String(bundle["index.html"].source)).toContain("<style>a{color:red;src:url(./assets/f.woff2)}</style><style>a{color:blue}</style>");
  expect(String(bundle["clock/index.html"].source)).toContain("<style>a{color:red;src:url(../assets/f.woff2)}</style>");
  // The places in the list are asked for by number, so none may go.
  expect(bundle["assets/index.js"].code).toContain('m.f=["./hole.js","./base.js","./hole.js","./own.css"]');
  expect(Object.keys(bundle)).not.toContain("assets/base.css");
});

test("every page is in the build, and finds all its files", () => {
  expect([...site.keys()].filter((f) => f.endsWith(".html")).sort()).toEqual([...FILES].sort());
  for (const file of FILES) {
    const html = site.get(file)!, asked = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"|url\(([^)]*assets\/[^)]+)\)/g)].map((m) => m[1] ?? m[2]!);
    expect(asked.length, file).toBeGreaterThan(2);
    for (const a of asked) expect(site.has(target(file, a).file), `${file} asks for ${a}`).toBe(true);
    expect(html, file).not.toMatch(/<!--(nav|tabbar|footer|old-links)-->/);
    expect(html, file).not.toContain('rel="stylesheet"');
  }
});

test("a page's own styles come after the shared ones", () => {
  for (const { id } of PAGES) {
    const styles = [...site.get(`${id}/index.html`)!.matchAll(/<style>([^]*?)<\/style>/g)].map((m) => m[1]!);
    expect(styles.length, id).toBe(2);
    expect(styles[0], id).toContain(".tabbar");
    expect(styles[1], id).not.toContain(".tabbar{");
  }
});

test("no page but the day and the year loads the lake, and the day page starts with a small script", () => {
  const needs = (file: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const m of site.get(file)!.matchAll(/(?:import|from)\s*["'`]\.\/([\w-]+\.js)["'`]/g)) needs(`assets/${m[1]}`, seen);
    return seen;
  };
  const size = (id: string) => {
    const file = id ? `${id}/index.html` : "index.html", script = /<script type="module"[^>]*src="([^"]+)"/.exec(site.get(file)!)![1]!;
    return [...needs(target(file, script).file)].reduce((n, f) => n + site.get(f)!.length, 0) / 1000;
  };
  for (const id of ["", "space", "clock", "lines"]) expect(size(id), `kB for ${id || "the first page"}`).toBeLessThan(200);
  expect(size("day"), "kB before the ready-made picture is put in").toBeLessThan(25);
  expect(site.get("day/index.html")).toMatch(/<link rel="modulepreload"[^>]*href="\.\.\/assets\/day-[^>]*fetchpriority="low"/);
});

test("the navigation is the same on every page, with the page one is on marked", () => {
  const navs = FILES.map((file) => {
    const html = site.get(file)!, all = html.match(/<nav\b[^]*?<\/nav>/g)!;
    expect(all.length, file).toBe(2);
    // The same but for the mark, and for how far up the top of the site is.
    for (const nav of all) {
      const here = [...nav.matchAll(/href="([^"]+)" aria-current="page"/g)].map((m) => target(file, m[1]!).file);
      expect(here, file).toEqual(file === "index.html" && nav.includes("tabbar") ? [] : [file]);
    }
    return all.map((nav) => nav.replace(/ aria-current="page"/g, "").replace(/href="([^"]+)"/g, (_, h: string) => `href="${new URL(h, `https://solvarv.xyz/${file}`)}"`));
  });
  for (const nav of navs) expect(nav).toEqual(navs[0]);
  const names = [...navs[0]![0]!.matchAll(/<a\b[^>]*>(\w+)<\/a>/g)].map((m) => m[1]);
  expect(names).toEqual(["solvarv", "Day", "Year", "Space", "Clock", "Lines", "Install"]);
  expect([...navs[0]![1]!.matchAll(/<\/svg>(\w+)<\/a>/g)].map((m) => m[1])).toEqual(["Day", "Year", "Space", "Clock", "Lines"]);
});

/** The places a page's script knows by the address, as they are no element's id. */
const SCRIPTED: Record<string, string[]> = { "day/index.html": ["lights"], "space/index.html": ["moon"] };
function leads(from: string, href: string) {
  const { file, place } = target(from, href), html = site.get(file);
  expect(html, `${from} links to ${href}`).toBeDefined();
  if (place && !SCRIPTED[file]?.includes(place)) expect(html, `${from} links to ${href}`).toContain(` id="${place}"`);
}

test("every link inside the site leads somewhere", () => {
  for (const file of FILES) {
    const own = links(site.get(file)!).filter((h) => !/^https?:/.test(h));
    expect(own.length, file).toBeGreaterThan(10);
    for (const h of own) {
      expect(h, `${file}: relative, as the site can lie in a folder`).toMatch(/^\.\.?\//);
      leads(file, h);
    }
  }
});

test("a link to a part of the old long page leads to where that part is now", () => {
  const script = /<script>([^]*?)<\/script>/.exec(site.get("index.html")!)![1]!;
  const go = (hash: string) => {
    let to = null as string | null;
    const location = { hash, replace: (there: string) => { to = there; } };
    new Function("location", "addEventListener", script)(location, () => {});
    return to;
  };
  for (const old of ["day-part", "aurora-part", "around-part", "earth-part", "moon-part", "year-set", "colour-part"]) expect(Object.keys(OLD)).toContain(old);
  for (const old of Object.keys(OLD)) {
    expect(go(`#${old}`), old).toBe(`./${OLD[old]}`);
    leads("index.html", go(`#${old}`)!);
  }
  expect(go("#aurora-part")).toBe("./day/#lights");
  expect(go("#moon-part")).toBe("./space/#moon");
  for (const stays of ["", "#install", "#constructor", "#__proto__"]) expect(go(stays), stays).toBeNull();
});

test("every element a page's script asks for by its id is in the page", () => {
  const scripts: Record<string, string[]> = { "year/index.html": ["year"], "day/index.html": ["day-start", "day", "lake"], "space/index.html": ["space", "turn"], "clock/index.html": ["clock"], "lines/index.html": ["lines", "dim"] };
  for (const [file, names] of Object.entries(scripts)) for (const name of names) {
    for (const [, id] of readFileSync(`demo/${name}.ts`, "utf8").matchAll(/(?:\$(?:<\w+>)?|getElementById)\("([\w-]+)"\)/g)) expect(site.get(file), `${name}.ts asks for #${id}`).toContain(` id="${id}"`);
  }
});

test("the address of the day page says which day and time to show, and the ring writes it the same way", () => {
  expect(askedFor("?date=2026-06-21&time=04:30")).toEqual({ day: parseDay("2026-06-21"), minute: 270 });
  expect(askedFor("?date=2026-06-21")).toEqual({ day: parseDay("2026-06-21"), minute: null });
  expect(askedFor("?time=0:05")).toEqual({ day: null, minute: 5 });
  for (const none of ["", "?date=", "?date=2026-02-31", "?date=yesterday&time=25:00", "?date=2026-06-21x&time=12:60", "?time=noon"]) expect(askedFor(none), none).toEqual({ day: null, minute: null });
  const day = parseDay("2024-02-29");
  expect(askedFor(askFor(day))).toEqual({ day, minute: null });
  expect(askedFor(askFor(day, 65))).toEqual({ day, minute: 65 });
});

test("the script that copies the site to the server takes all that was built, also the pictures", () => {
  const copy = /scp .*$/m.exec(readFileSync("tools/deploy.ps1", "utf8"))![0];
  expect(copy).toContain("Get-ChildItem site |");
});

test("each file in demo is used", () => {
  const files: string[] = readdirSync("demo"), text = [...FILES, "vite.config.ts"].map((f) => readFileSync(f, "utf8")).join() + files.filter((f) => /ts$/.test(f)).map((f) => readFileSync(`demo/${f}`, "utf8")).join();
  for (const f of files) expect(text.includes(`demo/${f}`) || text.includes(`"./${f.replace(/\.ts$/, "")}"`) || text.includes(`"./demo/${f}"`), f).toBe(true);
  expect(existsSync("demo/demo.ts")).toBe(false);
});
