// @ts-expect-error: the types of Node are not installed
import { readFileSync, readdirSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { STILLS, stillFor } from "../demo/stills";
import { EARTH_DATES, EARTH_HOURS, EARTH_SIDES, MOONS, RING_ENDS, RING_LATS, earthName, lakeName, moonNumber, ringName } from "../demo/home-pictures";
import { OLD, PAGES } from "../demo/nav";

const read = (file: string): string => readFileSync(file, "utf8");
const html = read("index.html"), live = read("demo/home-live.ts");
const STOCKHOLM = { lat: 59.33, lon: 18.07, timeZone: "Europe/Stockholm" }, SYDNEY = { lat: -33.87, lon: 151.21, timeZone: "Australia/Sydney" };

test("every component there is stands on the first page, as itself or as a picture of it", () => {
  const pictures: Record<string, string> = { day: "p-lake", aurora: "p-lights", year: "p-ring", earth: "p-earth", moon: "p-moon", theme: "mini" };
  const all = [...read("src/index.ts").matchAll(/\bdefine\("solvarv-([\w-]+)"/g)].map((m) => m[1]!);
  expect(all.length).toBe(21);
  for (const name of all) {
    if (pictures[name]) expect(html, name).toContain(`id="${pictures[name]}"`);
    else expect(html.includes(`<solvarv-${name}`) || live.includes(`["${name}", "`) || live.includes(`<solvarv-${name} `), name).toBe(true);
  }
  expect(html).toContain('id="dial"');
  expect(html).toContain('id="card"');
});

test("the page has the categories of the menu, by the same names and in the same order", () => {
  const cats = [...html.matchAll(/<section class="cat [^]*?<h2 id="[\w-]+"><a[^>]* href="\.\/([\w-]+)\/">([^<]+)<svg/g)].map((m) => [m[1], m[2]]);
  expect(cats).toEqual(PAGES.map((p) => [p.id, p.name]));
  // And the small ones are in the groups of their own page.
  const groups = [...html.matchAll(/<h3><a href="\.\/lines\/#([\w-]+)">([^<]+)</g)], lines = read("lines/index.html");
  expect(groups.length).toBe(3);
  for (const [, at, name] of groups) expect(lines).toContain(`<h2 id="${at}">${name}</h2>`);
});

test("all of the picture of the northern lights leads to them", () => {
  // A link covers the nearest box that has a position, which here is the caption.
  expect(read("demo/home.css")).toMatch(/\.lights figcaption \{ position: absolute; inset: 0;/);
});

test("each piece leads to its page, and to the exact thing where it has a place of its own", () => {
  for (const to of ["./day/#lights", "./space/#moon", "./lines/#daylight", "./lines/#month", "./lines/#team", "./lines/#card", "./lines/#dim-site"]) expect(html).toContain(`href="${to}"`);
  // Those written by the script, which the test of all links does not see.
  const lines = read("lines/index.html"), places = [...live.matchAll(/\["[\w-]+", "([\w-]+)"\]/g)].map((m) => m[1]!);
  expect(places.length).toBe(10);
  for (const at of [...places, "log"]) expect(lines).toContain(`id="${at}"`);
  expect(Object.keys(OLD)).not.toContain("install");
});

test("every picture that can be asked for is there, and no other, and a visitor gets less than a megabyte", () => {
  const all = [
    ...RING_LATS.flatMap((lat) => RING_ENDS.map((_, i) => `ring-${lat}-${i}`)),
    ...EARTH_SIDES.flatMap((s) => EARTH_DATES.flatMap((_, i) => EARTH_HOURS.map((h) => `earth-${s.name}-${i}-${h}`))),
    ...Array.from({ length: MOONS }, (_, i) => `moon-${i}`),
  ];
  expect(readdirSync("public/home").sort()).toEqual(all.map((n) => `${n}.webp`).sort());
  const largest = (kind: string) => Math.max(...all.filter((n) => n.startsWith(kind)).map((n) => statSync(`public/home/${n}.webp`).size));
  const kinds = ["ring", "earth", "moon"].map(largest);
  expect(Math.max(...kinds)).toBeLessThan(100_000);
  // With the lake and the northern lights, which are never larger than 90 kB.
  expect(kinds.reduce((a, b) => a + b) + 180_000).toBeLessThan(1_000_000);
});

test("the pictures follow the place and the moment", () => {
  const at = (iso: string) => Date.parse(iso);
  expect(ringName(STOCKHOLM, at("2026-12-25T12:00:00Z"))).toBe("ring-59-0");
  expect(ringName(SYDNEY, at("2026-07-25T12:00:00Z"))).toBe("ring--34-2");
  expect(earthName(STOCKHOLM, at("2026-12-25T11:10:00Z"))).toBe("earth-europe-2-12");
  expect(earthName(SYDNEY, at("2026-06-10T23:30:00Z"))).toBe("earth-pacific-1-0");
  // Full on 22 January 2027, and new on the 7th.
  expect(Math.abs(moonNumber(at("2027-01-22T12:00:00Z")) - MOONS / 2)).toBeLessThanOrEqual(1);
  expect([0, 1, MOONS - 1]).toContain(moonNumber(at("2027-01-07T20:00:00Z")));
  // The sun of a noon in summer is too high for a picture that has the lake in it.
  expect(lakeName(STOCKHOLM, at("2027-07-01T11:00:00Z"))).toBe("summer-forenoon");
  expect(lakeName(STOCKHOLM, at("2027-01-28T11:00:00Z"))).toBe("winter-noon");
  expect(lakeName(SYDNEY, at("2027-01-05T02:00:00Z"))).toBe("south-low");
  for (const name of ["summer-forenoon", "south-low"]) expect(STILLS.map((s) => s.name)).toContain(name);
  expect(stillFor(STOCKHOLM, at("2027-01-28") / 864e5, 720, false)).toContain("winter-noon-wide");
});

test("the day view is never live here, and only the clock is drawn by the graphics card", () => {
  const scripts = readdirSync("demo").filter((f: string) => /^home.*\.ts$/.test(f)).map((f: string) => read(`demo/${f}`)).join("\n");
  expect(scripts).not.toMatch(/from "\.\.\/src\/(day|aurora|year|earth|moon|ring)"/);
  expect(html).not.toMatch(/<solvarv-(day|aurora|year|earth|moon)\b/);
});
