// What stands on every page of the site: the navigation, the bar along the bottom of a phone and the footer. The
// pages ask for them with a mark, <!--nav-->, <!--tabbar--> and <!--footer-->, and vite.config.ts puts them there,
// in dev and in the build. The looks are in base.css. A page added to PAGES is built too.

const GITHUB = "https://github.com/KarlssonChristoffer/solvarv";
const icon = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`;

/** The pages in their order. `id` is also the folder of the page. */
export const PAGES = [
  { id: "year", name: "Year", icon: `<ellipse cx="12" cy="12" rx="9" ry="6"/><circle cx="12" cy="12" r="1.5"/>` },
  { id: "day", name: "Day", icon: `<circle cx="12" cy="13" r="4"/><path d="M12 4v2M5 13H3M21 13h-2M6.3 7.3l1.4 1.4M17.7 7.3l-1.4 1.4M4 20h16"/>` },
  { id: "space", name: "Space", icon: `<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.2 3.5 5 3.5 8s-1 5.8-3.5 8c-2.5-2.2-3.5-5-3.5-8s1-5.8 3.5-8z"/>` },
  { id: "clock", name: "Clock", icon: `<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>` },
  { id: "lines", name: "Lines", icon: `<path d="M4 7h16M4 12h16M4 17h10"/>` },
];

/** Where the parts of the old long page are now. Links to them are out in the world. */
export const OLD: Record<string, string> = {
  "year-part": "year/",
  "year-set": "year/#year-set",
  "day-part": "day/",
  "aurora-part": "day/#lights",
  "around-part": "space/",
  "earth-part": "space/",
  "moon-part": "space/#moon",
  "colour-part": "year/#colours",
  "use-part": "year/#small",
};

/** The page a file is, by its folder: "home" for the first page, "" for one that is not in the site. */
const pageOf = (path: string) => {
  const folder = /(?:^|\/)([^/]*)\/index\.html$/.exec(`/${path}`)?.[1] ?? "";
  return folder === "" ? "home" : PAGES.some((p) => p.id === folder) ? folder : "";
};

/** Fills the marks in a page. `path` is the page's file, counted from the top of the site. */
export function fillPage(html: string, path: string): string {
  const here = pageOf(path);
  if (!here) return html;
  const top = here === "home" ? "./" : "../";
  const link = ({ id, name }: (typeof PAGES)[number], inside: string, more = "") =>
    `<a${more} href="${top}${id}/"${id === here ? ' aria-current="page"' : ""}>${inside}${name}</a>`;
  const marks: Record<string, string> = {
    nav: `<nav class="site" aria-label="solvarv">
      <strong><a href="${top}"${here === "home" ? ' aria-current="page"' : ""}>solvarv</a></strong>
      ${PAGES.map((p) => link(p, "", ' class="page"')).join("\n      ")}
      <a class="get" href="${top}#install">Install</a>
      <a class="gh" href="${GITHUB}" aria-label="GitHub" title="GitHub"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg></a>
    </nav>`,
    tabbar: `<nav class="tabbar" aria-label="Pages">
      ${PAGES.map((p) => link(p, icon(p.icon))).join("\n      ")}
    </nav>`,
    footer: `<footer><strong>solvarv</strong> <span>Swedish for one lap around the sun.</span> <span class="out"><a href="${GITHUB}">GitHub</a> <a href="https://www.npmjs.com/package/solvarv">npm</a></span></footer>`,
    // Before anything is drawn, so that nobody sees the first page on the way.
    "old-links": `<script>
      (() => {
        const moved = new Map(${JSON.stringify(Object.entries(OLD))});
        const go = () => { const to = moved.get(location.hash.slice(1)); if (to) location.replace("./" + to); };
        addEventListener("hashchange", go);
        go();
      })();
    </script>`,
  };
  return html.replace(/<!--([\w-]+)-->/g, (all, mark: string) => marks[mark] ?? all);
}
