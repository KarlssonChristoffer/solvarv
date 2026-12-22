#!/usr/bin/env node
// Looks at the pages as a phone and as a desktop screen see them, in headless Firefox. It takes a
// picture of each part and checks what a picture can hide: controls that are cut off, too low to press
// or not there at all.
//
//   node tools/phone.mjs                      the checks, at every width; exit 1 if one fails
//   node tools/phone.mjs --out <folder>       the pictures too
//   node tools/phone.mjs --widths 320,1440 --pages main,lines,clock
//
// It closes the browser and the server it started.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer as freePort } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const OUT = option("out", "") && resolve(option("out", ""));
const WIDTHS = option("widths", "320,375,430,768,1440").split(",").map(Number);
const HEIGHTS = { 320: 640, 375: 812, 430: 932, 768: 1024, 1440: 900 };
const PAGES = { main: "/", lines: "/lines/", clock: "/clock/" };
const WANTED = option("pages", Object.keys(PAGES).join(",")).split(",");
const PARTS = { main: ["year-part", "year-set", "day-part", "around-part", "colour-part", "use-part", "install"], lines: [], clock: [] };
const FIREFOX = process.env.FIREFOX ?? [
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "C:/Program Files (x86)/Mozilla Firefox/firefox.exe",
  "/Applications/Firefox.app/Contents/MacOS/firefox",
].find((p) => existsSync(p)) ?? "firefox";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = () => new Promise((ok, no) => {
  const s = freePort().once("error", no).listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
function kill(child) {
  if (!child?.pid || child.exitCode !== null) return;
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL");
  }
}
const cleanups = [];
async function cleanUp() {
  while (cleanups.length) {
    try { await cleanups.pop()(); } catch {}
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => cleanUp().then(() => process.exit(2)));

/** Run in the page. Says what is wrong with what can be seen now. */
const CHECK = `(phone) => {
  const bad = [];
  const seen = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height > 0;
  const name = (el) => el.id || el.getAttribute("aria-label") || el.textContent.trim().slice(0, 30) || el.tagName;
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 1) bad.push("the page scrolls sideways by " + wide + " px");
  if (!phone) {
    for (const el of document.querySelectorAll(".tabbar")) if (seen(el)) bad.push("the bottom bar shows on a wide screen");
    return bad;
  }
  for (const a of document.querySelectorAll("header nav a, main > * > nav a, .clock-page > nav a")) {
    if (!seen(a) || a.closest(".places-list")) continue;
    const r = a.getBoundingClientRect(), n = a.closest("nav").getBoundingClientRect();
    if (r.right > Math.min(innerWidth, n.right) + 1 || r.left < Math.max(0, n.left) - 1) bad.push("header link cut off: " + name(a));
  }
  const tabs = [...document.querySelectorAll(".tabbar a")].filter(seen);
  if (tabs.length !== 5) bad.push("the bottom bar has " + tabs.length + " links, not 5");
  for (const a of tabs) if (Math.abs(a.getBoundingClientRect().bottom - innerHeight) > 48) bad.push("bottom bar not at the bottom: " + name(a));
  // Links inside running text are read, not aimed at, so only controls are held to the size.
  for (const el of document.querySelectorAll("button, select, summary, a.button, a.get, .tabbar a")) {
    if (!seen(el) || el.closest(".lift, .places-list, dialog:not([open])")) continue;
    const h = el.getBoundingClientRect().height;
    if (h < 43.5) bad.push("too low to press (" + Math.round(h) + " px): " + name(el));
  }
  return bad;
}`;

/** What a phone does when it is used. Each line is run in a freshly loaded page and says what is wrong, or nothing. */
const USE_MAIN = {
  "the line saying what this is, is not on the first screen": `
    const r = document.querySelector(".lead p, .hero p").getBoundingClientRect();
    return r.top < 0 || r.bottom > innerHeight - bar();`,
  "the row under the ring is not on the first screen": `
    return $("view-row").getBoundingClientRect().bottom > innerHeight - bar() + 1;`,
  "the page snaps things under the bar": `
    return parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) !== bar();`,
  "a page key is taken from a touch layout": `
    return !document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "PageUp", bubbles: true, cancelable: true }));`,
  "the lit place in the bar is not said as current": `
    return document.querySelector(".tabbar [aria-current]")?.getAttribute("aria-current") !== "true";`,
  "an arrow key empties the settings": `
    document.querySelector(".panel-open").click(); await wait(400);
    $("tab-style").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); await wait(100);
    return ![...document.querySelectorAll("[role=tab]")].some((t) => t.ariaSelected === "true" && t.checkVisibility());`,
  "the bar stays dark on a light page": `
    document.querySelector(".panel-open").click(); await wait(600);
    $("light").click(); await wait(400);
    return !document.documentElement.classList.contains("on-paper");`,
  "closing the table loses the place": `
    document.querySelector(".panel-open").click(); await wait(400);
    $("open-table").click(); await wait(400);
    $("year-table").close(); await wait(200);
    return !document.activeElement.classList.contains("panel-open");`,
  "the code is not in a panel on the bar": `
    document.querySelector("[data-get=year]").click(); await wait(600);
    const r = document.querySelector("dialog[open]").getBoundingClientRect();
    return Math.abs(r.bottom - (innerHeight - bar())) > 2 || r.width < innerWidth - 2;`,
  "the place search runs off the day view": `
    $("day-part").scrollIntoView({ behavior: "instant" }); await wait(1500);
    $("w-place").click(); await wait(400);
    return $("place-pick").getBoundingClientRect().right > $("lake").getBoundingClientRect().right - 4;`,
  "text shows through the message on the day view": `
    $("day-part").scrollIntoView({ behavior: "instant" }); await wait(1500);
    $("go-lights").click(); await wait(2500);
    return /rgba/.test(getComputedStyle($("lights-note")).backgroundColor);`,
  "the play button does not say how to stop": `
    $("day-part").scrollIntoView({ behavior: "instant" }); await wait(1500);
    $("b-day").click(); await wait(400);
    return !/Stop/.test($("b-day").textContent);`,
  "the slider's time is cut off": `
    $("earth-part").scrollIntoView({ behavior: "instant" }); await wait(2000);
    $("ahead").value = "1435"; $("ahead").dispatchEvent(new Event("input", { bubbles: true })); await wait(300);
    const o = $("ahead-out"), r = o.getBoundingClientRect();
    return r.right > innerWidth - 2 || o.scrollWidth > o.clientWidth + 1;`,
  "More under the Earth shrinks the moon": `
    // Read when the flight there is over: two readings a second apart that agree.
    const size = async () => {
      $("moon-part").scrollIntoView({ behavior: "instant" });
      let last = 0;
      for (let i = 0; i < 12; i++) { await wait(1000); const w = $("moon").getBoundingClientRect().width; if (i > 1 && Math.abs(w - last) < .5) return w; last = w; }
      return last;
    };
    const before = await size();
    $("earth-part").scrollIntoView({ behavior: "instant" }); await wait(2000);
    document.querySelector('.scene[data-scene="0"] .fold-toggle').click(); await wait(300);
    return Math.abs(await size() - before) > 2;`,
  "the page holds on to each part instead of snapping gently": `
    return /mandatory/.test(getComputedStyle(document.documentElement).scrollSnapType);`,
  "a sighting of the lights is not shown": `
    $("day-part").scrollIntoView({ behavior: "instant" }); await wait(1500);
    $("day").dispatchEvent(new CustomEvent("solvarv-aurora", { detail: { seen: true, above: true, facing: "north", needs: 3, dark: true }, bubbles: true })); await wait(100);
    return !$("lights-say").checkVisibility();`,
  "finding the moon drops the focus": `
    $("earth-part").scrollIntoView({ behavior: "instant" }); await wait(2000);
    const scene = document.querySelector('.scene[data-scene="0"]');
    scene.querySelector(".fold-toggle").click(); await wait(300);
    $("find-moon").focus(); $("find-moon").click(); await wait(400);
    return document.activeElement !== scene.querySelector(".fold-toggle");`,
  "the play button is said as pressed Stop": `
    $("day-part").scrollIntoView({ behavior: "instant" }); await wait(1500);
    $("b-day").click(); await wait(400);
    return $("b-day").hasAttribute("aria-pressed");`,
  "finding the moon leaves the Earth small": `
    $("earth-part").scrollIntoView({ behavior: "instant" }); await wait(2000);
    const scene = document.querySelector('.scene[data-scene="0"]');
    scene.querySelector(".fold-toggle").click(); await wait(300);
    $("find-moon").click(); await wait(400);
    return scene.classList.contains("unfolded");`,
};
const USE = {
  main: USE_MAIN,
  lines: {
    "the bar stays dark under a light set of colours": `
      document.querySelector('#looks [data-tint="paper"]').click(); await wait(400);
      return getComputedStyle(document.querySelector(".tabbar a:not([aria-current])")).color !== "rgb(85, 88, 107)";`,
  },
  clock: {
    "More does not show what the parts of the clock are": `
      const key = document.querySelector(".clock-text .key");
      const before = key.checkVisibility();
      $("more").click(); await wait(200);
      return before || !key.checkVisibility() || $("more").ariaExpanded !== "true";`,
  },
};
async function behaviour(checks, run, fail, reload) {
  for (const [what, body] of Object.entries(checks)) {
    await reload();
    const bad = await run(`
      const $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const bar = () => document.querySelector(".tabbar").offsetHeight;
      ${body}`);
    if (bad) fail(what);
  }
}

async function main() {
  if (OUT) mkdirSync(OUT, { recursive: true });
  const { createServer } = await import("vite");
  const at = await port();
  const server = await createServer({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "error", clearScreen: false, server: { port: at, strictPort: true, host: "127.0.0.1", hmr: false, watch: null } });
  await server.listen();
  cleanups.push(() => server.close());

  const profile = mkdtempSync(join(tmpdir(), "solvarv-phone-ff-"));
  writeFileSync(join(profile, "user.js"), [
    'user_pref("remote.active-protocols", 1);',
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
  ].join("\n"));
  const debug = await port();
  const child = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(debug)], { stdio: "ignore", detached: process.platform !== "win32" });
  cleanups.push(async () => {
    kill(child);
    await sleep(800);
    rmSync(profile, { recursive: true, force: true });
  });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(500);
    try {
      ws = await new Promise((ok, no) => {
        const w = new WebSocket(`ws://127.0.0.1:${debug}/session`);
        w.onopen = () => ok(w);
        w.onerror = no;
      });
    } catch {}
  }
  if (!ws) throw new Error(`Firefox did not start (${FIREFOX})`);
  cleanups.push(() => ws.close());
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waits.get(d.id)?.(d);
  };
  const send = (method, params = {}, limit = 60000) => Promise.race([
    new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }),
    sleep(limit).then(() => { throw new Error(`${method} took longer than ${limit / 1000} s`); }),
  ]);
  await send("session.new", { capabilities: {} });
  const context = (await send("browsingContext.getTree", {})).result.contexts[0].context;
  const run = async (expression) => {
    const r = await send("script.evaluate", { expression: `(async () => { ${expression} })().then(JSON.stringify)`, target: { context }, awaitPromise: true });
    if (r.error || r.result?.type === "exception") throw new Error(r.result?.exceptionDetails?.text ?? r.message);
    return JSON.parse(r.result.result.value ?? "null");
  };
  const shoot = async (file) => {
    if (!OUT) return;
    const data = (await send("browsingContext.captureScreenshot", { context, origin: "viewport" })).result?.data;
    if (!data) throw new Error(`no picture of ${file}`);
    writeFileSync(join(OUT, `${file}.png`), Buffer.from(data, "base64"));
  };

  const failures = new Set();
  for (const width of WIDTHS) {
    const phone = width < 640 || (width < 960 && (HEIGHTS[width] ?? 800) > width);
    await send("browsingContext.setViewport", { context, viewport: { width, height: HEIGHTS[width] ?? 800 } });
    for (const page of WANTED) {
      await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${at}${PAGES[page]}`, wait: "complete" });
      // Set again after the page is there: before the first one, Firefox does not take it.
      await send("browsingContext.setViewport", { context, viewport: { width, height: HEIGHTS[width] ?? 800 } });
      const got = await run(`return innerWidth;`);
      if (got !== width) throw new Error(`the screen is ${got} px wide, not ${width}`);
      await sleep(5000);
      const note = (where, list) => { for (const b of list) failures.add(`${width} ${page} ${where}: ${b}`); };
      const check = async (where) => note(where, await run(`return (${CHECK})(${phone});`));
      const parts = PARTS[page].length ? PARTS[page] : ["top", "1", "2", "3", "4", "5"];
      for (const part of parts) {
        const there = await run(`
          const el = document.getElementById(${JSON.stringify(part)});
          if (el) el.scrollIntoView({ behavior: "instant" });
          else if (${JSON.stringify(part)} !== "top") {
            const y = Number(${JSON.stringify(part)}) * innerHeight * .9;
            if (y > document.documentElement.scrollHeight - innerHeight * .2) return false;
            scrollTo({ top: y, behavior: "instant" });
          }
          return true;`);
        if (!there) break;
        await sleep(PARTS[page].length ? 3000 : 800);
        await check(part);
        await shoot(`${width}-${page}-${part}`);
      }
      const use = () => behaviour(USE[page], run, (what) => failures.add(`${width} ${page}: ${what}`), async () => {
        await send("browsingContext.navigate", { context, url: "about:blank", wait: "complete" });
        await send("browsingContext.navigate", { context, url: `http://127.0.0.1:${at}${PAGES[page]}`, wait: "complete" });
        await sleep(2500);
      });
      if (page !== "main") {
        if (phone) await use();
        continue;
      }
      const table = await run(`
        document.getElementById("open-table").click();
        await new Promise((r) => setTimeout(r, 400));
        const h = document.querySelector("#year-table table").getBoundingClientRect().height;
        return h;`);
      if (table < 100) note("table", ["the table does not show"]);
      await shoot(`${width}-${page}-table`);
      await run(`document.getElementById("year-table").close(); return true;`);
      if (phone) {
        // The day before and the day after are in one row, low enough for a thumb and clear of the bar.
        const steps = await run(`
          document.getElementById("day-part").scrollIntoView({ behavior: "instant" });
          await new Promise((r) => setTimeout(r, 1500));
          const [a, b] = ["s-back", "s-on"].map((id) => document.getElementById(id).getBoundingClientRect());
          return { apart: Math.abs(a.top - b.top), low: a.top / innerHeight, under: a.bottom - (innerHeight - document.querySelector(".tabbar").offsetHeight) };`);
        if (steps.apart > 4 || steps.low < .6 || steps.under > 1) note("day-part", ["the day steps are not one row within reach: " + JSON.stringify(steps)]);
      }
      if (phone) await use();
    }
  }
  for (const f of failures) console.log(f);
  console.log(failures.size ? `${failures.size} problems` : "all checks pass");
  return failures.size ? 1 : 0;
}

main().then(async (code) => {
  await cleanUp();
  process.exit(code);
}, async (error) => {
  console.error(error);
  await cleanUp();
  process.exit(2);
});
